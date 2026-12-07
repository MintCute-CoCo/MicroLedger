import 'dotenv/config';
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  api,
  checkInvariant,
  closeKnex,
  createTestCategory,
  createTestProduct,
  getAdminToken,
  getKnex,
  getStaffToken,
} from './helpers.js';

describe('Partial Returns & Refunds (FR-030, AC-048..AC-053)', () => {
  after(async () => {
    await closeKnex();
  });

  it('allows Staff counter restock return, blocks Staff damaged disposition (403), and allows Admin damaged disposition (AC-048, AC-049)', async () => {
    const adminToken = await getAdminToken();
    const staffToken = await getStaffToken();
    const suffix = Date.now();
    const category = await createTestCategory(adminToken, `Return GPUs ${suffix}`);

    const product = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `GPU-RET-${suffix}`,
      name: `ASUS Dual RTX 4060 Return ${suffix}`,
      sellingPrice: '300.00',
      costPrice: '210.00',
      openingStock: 5,
      warrantyMonths: 24,
      tracksSerial: false,
    });

    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `sale-ret-${suffix}` },
      body: {
        paymentMethod: 'cash',
        discountAmount: '0.00',
        items: [{ productId: product.id, quantity: 3 }],
      },
    });
    assert.equal(saleRes.status, 201);
    const saleId = saleRes.data.id;
    const saleItemId = saleRes.data.items[0].id;

    // 1. Staff attempts damaged return -> strictly 403 AUTH_FORBIDDEN
    const staffDamagedRes = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `ret-dmg-staff-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'damaged' }],
        refundMethod: 'cash',
        reason: 'Customer dropped box outside shop',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(staffDamagedRes.status, 403);
    assert.equal(staffDamagedRes.data.code, 'AUTH_FORBIDDEN');

    // 2. Staff processes partial restock return for 1 unit
    const staffRestockRes = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `ret-restock-staff-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
        refundMethod: 'cash',
        refundReference: 'REG-01',
        reason: 'Sealed box unopened return',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(staffRestockRes.status, 201);
    assert.match(staffRestockRes.data.returnNo, /^R-\d{6}$/);
    assert.equal(staffRestockRes.data.refundAmount, '300.00');
    assert.equal(staffRestockRes.data.items[0].disposition, 'restock');

    // Idempotency replay returns 200 without duplicating return or stock
    const replayRes = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `ret-restock-staff-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
        refundMethod: 'cash',
        refundReference: 'REG-01',
        reason: 'Sealed box unopened return',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.data.id, staffRestockRes.data.id);

    // Stock: 5 - 3 + 1 = 3
    const afterRestockProd = await api(`/api/v1/products/${product.id}`, { token: adminToken });
    assert.equal(afterRestockProd.data.stockQty, 3);

    // 3. Admin marks 1 returned unit as damaged -> stock unchanged (3), no inventory_transactions row
    const adminDamagedRes = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `ret-dmg-admin-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'damaged' }],
        refundMethod: 'bank_transfer',
        refundReference: 'TXN-8821',
        reason: 'DOA bent PCIe pins',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(adminDamagedRes.status, 201);
    assert.equal(adminDamagedRes.data.refundAmount, '300.00');
    assert.equal(adminDamagedRes.data.items[0].disposition, 'damaged');

    const afterDamagedProd = await api(`/api/v1/products/${product.id}`, { token: adminToken });
    assert.equal(afterDamagedProd.data.stockQty, 3);

    // 4. Whole-sale void is now blocked with 409 SALE_HAS_RETURNS
    const voidRes = await api(`/api/v1/sales/${saleId}/void`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Attempt void after return' },
    });
    assert.equal(voidRes.status, 409);
    assert.equal(voidRes.data.code, 'SALE_HAS_RETURNS');

    // 5. Verify sale detail summarizes partial return accurately
    const saleDetail = await api(`/api/v1/sales/${saleId}`, { token: adminToken });
    assert.equal(saleDetail.status, 200);
    assert.equal(saleDetail.data.returnedTotal, '600.00');
    assert.equal(saleDetail.data.netTotal, '300.00');
    assert.equal(saleDetail.data.returnStatus, 'partially_returned');
    assert.equal(saleDetail.data.items[0].returnedQty, 2);
    assert.equal(saleDetail.data.items[0].remainingQty, 1);
    assert.equal(saleDetail.data.returns.length, 2);

    const mismatches = await checkInvariant();
    assert.equal(mismatches.length, 0);
  });

  it('reconciles prorated discount and exact rounding across sequential partial returns and enforces return cap (AC-050)', async () => {
    const adminToken = await getAdminToken();
    const suffix = Date.now() + 1;
    const category = await createTestCategory(adminToken, `Return Memory ${suffix}`);

    const ram = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `RAM-RET-${suffix}`,
      name: `Corsair Vengeance 16GB ${suffix}`,
      sellingPrice: '100000',
      costPrice: '60000',
      openingStock: 10,
      warrantyMonths: 0,
    });

    // 3 units @ 100,000 VND = 300,000 VND subtotal, 10,000 VND discount -> 290,000 VND net total
    // 1st unit floored to whole VND: floor(290,000 / 3) = 96,666 VND; remaining 2 units reconcile to 193,334 VND
    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `sale-prorate-${suffix}` },
      body: {
        paymentMethod: 'card',
        discountAmount: '10000',
        items: [{ productId: ram.id, quantity: 3 }],
      },
    });
    assert.equal(saleRes.status, 201);
    const saleId = saleRes.data.id;
    const saleItemId = saleRes.data.items[0].id;
    assert.equal(saleRes.data.total, '290000.00');

    const r1 = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `prorate-1-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
        refundMethod: 'card',
        reason: 'Customer only needs two modules',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.data.refundAmount, '96666.00');

    const r2 = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `prorate-2-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 2, disposition: 'restock' }],
        refundMethod: 'card',
        reason: 'Returned remaining modules',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(r2.status, 201);
    assert.equal(r2.data.refundAmount, '193334.00');

    const totalRefundMinor =
      Math.round(Number(r1.data.refundAmount) * 100) +
      Math.round(Number(r2.data.refundAmount) * 100);
    assert.equal(totalRefundMinor, 29000000, 'Cumulative refunds must reconcile to exact sale net total 290,000 VND');

    // Multi-line odd discount (150,000 + 150,000 - 10,001 = 289,999 VND) allocates whole VND per line
    const ssdLine = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `SSD-ALLOC-${suffix}`,
      name: `Kingston NV2 500GB ${suffix}`,
      sellingPrice: '150000',
      costPrice: '90000',
      openingStock: 5,
      warrantyMonths: 0,
    });
    const cpuLine = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `CPU-ALLOC-${suffix}`,
      name: `Intel Core i3 ${suffix}`,
      sellingPrice: '150000',
      costPrice: '110000',
      openingStock: 5,
      warrantyMonths: 0,
    });
    const oddSale = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `sale-odd-${suffix}` },
      body: {
        paymentMethod: 'cash',
        discountAmount: '10001',
        items: [
          { productId: ssdLine.id, quantity: 1 },
          { productId: cpuLine.id, quantity: 1 },
        ],
      },
    });
    assert.equal(oddSale.status, 201);
    assert.equal(oddSale.data.total, '289999.00');
    const oddDetail = await api(`/api/v1/sales/${oddSale.data.id}`, { token: adminToken });
    assert.ok(oddDetail.data.items[0].netLineTotal.endsWith('.00'));
    assert.ok(oddDetail.data.items[1].netLineTotal.endsWith('.00'));
    const sumNetVnd =
      Number.parseInt(oddDetail.data.items[0].netLineTotal, 10) +
      Number.parseInt(oddDetail.data.items[1].netLineTotal, 10);
    assert.equal(sumNetVnd, 289999);

    // Attempt 4th unit -> 409 RETURN_QUANTITY_EXCEEDED
    const exceedRes = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `prorate-exceed-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
        refundMethod: 'cash',
        reason: 'Over-return check',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(exceedRes.status, 409);
    assert.equal(exceedRes.data.code, 'RETURN_QUANTITY_EXCEEDED');

    const finalSale = await api(`/api/v1/sales/${saleId}`, { token: adminToken });
    assert.equal(finalSale.data.returnStatus, 'fully_returned');
    assert.equal(finalSale.data.netTotal, '0.00');
  });

  it('enforces serial release on restock vs non-release on damaged and blocks voided-sale/warranty-return conflicts (AC-051)', async () => {
    const adminToken = await getAdminToken();
    const suffix = Date.now() + 2;
    const category = await createTestCategory(adminToken, `Return SSDs ${suffix}`);

    const ssd = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `SSD-SER-${suffix}`,
      name: `Samsung 990 Pro 1TB ${suffix}`,
      sellingPrice: '150.00',
      costPrice: '100.00',
      openingStock: 5,
      warrantyMonths: 36,
      tracksSerial: true,
    });

    const custRes = await api('/api/v1/customers', {
      method: 'POST',
      token: adminToken,
      body: { name: `Nguyen Van An ${suffix}`, phone: `0901${String(suffix).slice(-6)}` },
    });
    assert.equal(custRes.status, 201);
    const customerId = custRes.data.customer.id;

    const snRestock = `SN-RESTOCK-${suffix}`;
    const snDamaged = `SN-DAMAGED-${suffix}`;

    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `sale-ser-${suffix}` },
      body: {
        customerId,
        paymentMethod: 'cash',
        items: [
          { productId: ssd.id, quantity: 2, serialNumbers: [snRestock, snDamaged] },
        ],
      },
    });
    assert.equal(saleRes.status, 201);
    const saleId = saleRes.data.id;
    const saleItemId = saleRes.data.items[0].id;

    // 1. Restock return snRestock -> releases serial & blocks claiming its warranty
    const retRestock = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `ret-ser-1-${suffix}` },
      body: {
        items: [
          {
            saleItemId,
            quantity: 1,
            disposition: 'restock',
            serialNumbers: [snRestock],
          },
        ],
        refundMethod: 'cash',
        reason: 'Wrong capacity bought',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(retRestock.status, 201);

    // Check warranties list: returned serial is unusable, non-returned serial is still usable
    const warrantiesRes = await api(`/api/v1/warranties?q=${encodeURIComponent(snRestock)}`, {
      token: adminToken,
    });
    assert.equal(warrantiesRes.status, 200);
    const wRestock = warrantiesRes.data.items.find((w) => w.serial_no === snRestock);
    assert.ok(wRestock);
    assert.equal(wRestock.returned, true);
    assert.equal(wRestock.usable, false);

    // Attempting to open claim on returned serial fails with 409 WARRANTY_RETURNED
    const claimBlocked = await api('/api/v1/claims', {
      method: 'POST',
      token: adminToken,
      body: {
        warrantyId: wRestock.id,
        problem: 'Attempt claim after return',
      },
    });
    assert.equal(claimBlocked.status, 409);
    assert.equal(claimBlocked.data.code, 'WARRANTY_RETURNED');

    // Resale of released serial snRestock succeeds
    const resaleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `resale-ser-${suffix}` },
      body: {
        customerId,
        paymentMethod: 'cash',
        items: [
          { productId: ssd.id, quantity: 1, serialNumbers: [snRestock] },
        ],
      },
    });
    assert.equal(resaleRes.status, 201);

    // 2. Damaged return snDamaged -> keeps serial unreleased (cannot resell)
    const retDamaged = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `ret-ser-2-${suffix}` },
      body: {
        items: [
          {
            saleItemId,
            quantity: 1,
            disposition: 'damaged',
            serialNumbers: [snDamaged],
          },
        ],
        refundMethod: 'cash',
        reason: 'Damaged controller chip',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(retDamaged.status, 201);

    // Attempting to sell damaged serial snDamaged fails with 409 SERIAL_DUPLICATE
    const damagedResale = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `resale-dmg-${suffix}` },
      body: {
        paymentMethod: 'cash',
        items: [
          { productId: ssd.id, quantity: 1, serialNumbers: [snDamaged] },
        ],
      },
    });
    assert.equal(damagedResale.status, 409);
    assert.equal(damagedResale.data.code, 'SERIAL_DUPLICATE');

    // 3. Voided sale cannot be returned (409 SALE_ALREADY_VOIDED)
    const saleToVoid = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `sale-void-ret-${suffix}` },
      body: {
        paymentMethod: 'cash',
        items: [{ productId: ssd.id, quantity: 1, serialNumbers: [`SN-VOID-${suffix}`] }],
      },
    });
    assert.equal(saleToVoid.status, 201);
    const voidedRes = await api(`/api/v1/sales/${saleToVoid.data.id}/void`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Void before any return' },
    });
    assert.equal(voidedRes.status, 200);

    const retOnVoided = await api(`/api/v1/sales/${saleToVoid.data.id}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `ret-on-void-${suffix}` },
      body: {
        items: [
          {
            saleItemId: saleToVoid.data.items[0].id,
            quantity: 1,
            disposition: 'restock',
            serialNumbers: [`SN-VOID-${suffix}`],
          },
        ],
        refundMethod: 'cash',
        reason: 'Attempt return on voided sale',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(retOnVoided.status, 409);
    assert.equal(retOnVoided.data.code, 'SALE_ALREADY_VOIDED');
  });

  it('blocks concurrent over-return on last available unit with row lock (AC-050)', async () => {
    const adminToken = await getAdminToken();
    const suffix = Date.now() + 3;
    const category = await createTestCategory(adminToken, `Concurrent Return ${suffix}`);

    const psu = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `PSU-CONC-${suffix}`,
      name: `Seasonic Focus 750W ${suffix}`,
      sellingPrice: '120.00',
      costPrice: '80.00',
      openingStock: 4,
    });

    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `conc-sale-${suffix}` },
      body: {
        paymentMethod: 'cash',
        items: [{ productId: psu.id, quantity: 1 }],
      },
    });
    assert.equal(saleRes.status, 201);
    const saleId = saleRes.data.id;
    const saleItemId = saleRes.data.items[0].id;

    const [resA, resB] = await Promise.all([
      api(`/api/v1/sales/${saleId}/returns`, {
        method: 'POST',
        token: adminToken,
        headers: { 'Idempotency-Key': `conc-ret-a-${suffix}` },
        body: {
          items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
          refundMethod: 'cash',
          reason: 'Concurrent return attempt A',
          confirmRefundRecorded: true,
        },
      }),
      api(`/api/v1/sales/${saleId}/returns`, {
        method: 'POST',
        token: adminToken,
        headers: { 'Idempotency-Key': `conc-ret-b-${suffix}` },
        body: {
          items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
          refundMethod: 'cash',
          reason: 'Concurrent return attempt B',
          confirmRefundRecorded: true,
        },
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const failed = resA.status === 409 ? resA : resB;
    assert.equal(failed.data.code, 'RETURN_QUANTITY_EXCEEDED');

    const prod = await api(`/api/v1/products/${psu.id}`, { token: adminToken });
    assert.equal(prod.data.stockQty, 4);
  });

  it('attributes refunds to returned_at in Dashboard & Sales Report, updates Customer spend, and exports formula-safe returns CSV (AC-052, AC-053)', async () => {
    const adminToken = await getAdminToken();
    const db = getKnex();
    const suffix = Date.now() + 4;
    const category = await createTestCategory(adminToken, `Report Return ${suffix}`);

    const cpu = await createTestProduct(adminToken, {
      categoryId: category.id,
      sku: `CPU-RPT-${suffix}`,
      name: `AMD Ryzen 7 7800X3D ${suffix}`,
      sellingPrice: '400.00',
      costPrice: '310.00',
      openingStock: 6,
    });

    const custRes = await api('/api/v1/customers', {
      method: 'POST',
      token: adminToken,
      body: { name: `Le Minh Hoang ${suffix}`, phone: `0912${String(suffix).slice(-6)}` },
    });
    assert.equal(custRes.status, 201);
    const customerId = custRes.data.customer.id;

    // Complete sale and backdate sold_at to 10 days ago so yesterday/old sale is separated from today's return
    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `rpt-sale-${suffix}` },
      body: {
        customerId,
        paymentMethod: 'cash',
        items: [{ productId: cpu.id, quantity: 2 }],
      },
    });
    assert.equal(saleRes.status, 201);
    const saleId = saleRes.data.id;
    const saleItemId = saleRes.data.items[0].id;

    // Capture dashboard baseline before today's return
    const dashBefore = await api('/api/v1/reports/dashboard', { token: adminToken });
    assert.equal(dashBefore.status, 200);
    const todayTotalBefore = Number(dashBefore.data.today.total);

    // Return 1 unit ($400.00) today with formula-trigger reason to test CWE-1236 neutralization
    const returnRes = await api(`/api/v1/sales/${saleId}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `rpt-ret-${suffix}` },
      body: {
        items: [{ saleItemId, quantity: 1, disposition: 'restock' }],
        refundMethod: 'cash',
        reason: '=HYPERLINK("https://evil.example","Customer refund")',
        confirmRefundRecorded: true,
      },
    });
    assert.equal(returnRes.status, 201);

    // Dashboard today's net sales must drop by exact $400.00
    const dashAfter = await api('/api/v1/reports/dashboard', { token: adminToken });
    assert.equal(dashAfter.status, 200);
    const todayTotalAfter = Number(dashAfter.data.today.total);
    assert.equal(
      Math.round((todayTotalBefore - todayTotalAfter) * 100),
      40000,
      'Dashboard today total must subtract today refund attributed to returned_at'
    );

    // Customer lifetime spend must reflect net spend ($800 - $400 = $400.00)
    const custList = await api(`/api/v1/customers?q=${encodeURIComponent(`Le Minh Hoang ${suffix}`)}`, {
      token: adminToken,
    });
    assert.equal(custList.status, 200);
    const customerRow = custList.data.items.find((c) => c.id === customerId);
    assert.ok(customerRow, `Missing customer ${customerId} in: ${JSON.stringify(custList.data)}`);
    assert.equal(customerRow.lifetimeSpend, '400.00');

    // Backdate original sale's sold_at 10 days back using superuser handle solely to test period attribution on returned_at
    await db('sales')
      .where({ id: saleId })
      .update({ sold_at: db.raw("now() - interval '10 days'") });

    const todayStr = dashAfter.data.today.date;
    const todaySalesReport = await api(
      `/api/v1/reports/sales?group=day&from_date=${todayStr}&to_date=${todayStr}`,
      { token: adminToken }
    );
    assert.equal(todaySalesReport.status, 200);
    const todayGroup = todaySalesReport.data.groups.find((g) => g.key === todayStr);
    assert.ok(todayGroup);
    assert.ok(Number(todayGroup.refunds) >= 400);
    assert.ok(todaySalesReport.data.returns.some((r) => r.return_no === returnRes.data.returnNo));

    // Export returns CSV and verify formula neutralization
    const exportCsvRes = await fetch(
      `http://localhost:${process.env.PORT || 3000}/api/v1/exports/returns?format=csv&q=${encodeURIComponent(returnRes.data.returnNo)}`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'x-test-suite': 'true',
        },
      }
    );
    assert.equal(exportCsvRes.status, 200);
    const csvText = await exportCsvRes.text();
    assert.ok(csvText.includes("'=HYPERLINK"), 'Formula trigger reason must be neutralized in CSV export');

    // Export multi-sheet sales report XLSX and verify Returns worksheet exists
    const exportXlsxRes = await fetch(
      `http://localhost:${process.env.PORT || 3000}/api/v1/exports/reports/sales?format=xlsx&group=day&from_date=${todayStr}&to_date=${todayStr}`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'x-test-suite': 'true',
        },
      }
    );
    assert.equal(exportXlsxRes.status, 200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await exportXlsxRes.arrayBuffer()));
    const returnsSheet = workbook.getWorksheet('Returns');
    assert.ok(returnsSheet, 'Sales report XLSX must include Returns worksheet');

    // Returns list endpoint works for Staff too
    const staffToken = await getStaffToken();
    const listRes = await api(`/api/v1/returns?q=${encodeURIComponent(returnRes.data.returnNo)}`, {
      token: staffToken,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.items.length, 1);
  });
});
