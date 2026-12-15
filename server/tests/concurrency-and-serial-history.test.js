import 'dotenv/config';
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  api,
  closeKnex,
  createTestProduct,
  getAdminToken,
  getKnex,
  getStaffToken,
} from './helpers.js';

async function createTestCustomer(token, overrides = {}) {
  const rand = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const res = await api('/api/v1/customers', {
    method: 'POST',
    token,
    body: {
      name: overrides.name || `Customer ${rand}`,
      phone: overrides.phone || `090${rand.slice(-7)}`,
      ...overrides,
    },
  });
  assert.equal(res.status, 201, `createTestCustomer failed: ${JSON.stringify(res.data)}`);
  return res.data.customer;
}

describe('Concurrency Serialization (T-175) & Historical Serial Preservation (T-176)', () => {
  after(async () => {
    await closeKnex();
  });

  it('T-175a: serializes concurrent claim creation and partial return via shared sale lock without partial rows', async () => {
    const adminToken = await getAdminToken();
    const staffToken = await getStaffToken();
    const db = getKnex();
    const suffix = Date.now();

    const product = await createTestProduct(adminToken, {
      openingStock: 5,
      warrantyMonths: 12,
      tracksSerial: false,
      sellingPrice: '500000',
    });
    const customer = await createTestCustomer(adminToken, {
      name: 'Nguyen Van Overlap',
      phone: `0909${String(suffix).slice(-6)}`,
    });

    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t175a-sale-${suffix}` },
      body: {
        items: [{ productId: product.id, quantity: 1 }],
        paymentMethod: 'cash',
        discountAmount: '0',
        customerId: customer.id,
      },
    });
    assert.equal(saleRes.status, 201);
    const sale = saleRes.data;
    const saleItem = sale.items[0];

    const warrantiesRes = await api(`/api/v1/warranties?q=${encodeURIComponent(sale.saleNo)}`, {
      token: staffToken,
    });
    assert.equal(warrantiesRes.status, 200);
    const warranty = warrantiesRes.data.items.find((w) => String(w.sale_no) === String(sale.saleNo));
    assert.ok(warranty, 'Sale should have a linked warranty record');

    // Hold FOR UPDATE on the sale row briefly so both HTTP requests block at the exact same
    // PostgreSQL lock barrier and then race cleanly on release.
    const trx = await db.transaction();
    let released = false;
    try {
      await trx('sales').where({ id: sale.id }).forUpdate().first();

      const claimPromise = api('/api/v1/claims', {
        method: 'POST',
        token: staffToken,
        body: {
          warrantyId: warranty.id,
          customerId: customer.id,
          problem: 'Concurrent overlap claim test',
        },
      });

      const returnPromise = api(`/api/v1/sales/${sale.id}/returns`, {
        method: 'POST',
        token: staffToken,
        headers: { 'Idempotency-Key': `t175a-ret-${suffix}` },
        body: {
          refundMethod: 'cash',
          reason: 'Concurrent overlap return test',
          confirmRefundRecorded: true,
          items: [{ saleItemId: saleItem.id, quantity: 1, disposition: 'restock' }],
        },
      });

      await new Promise((r) => setTimeout(r, 120));
      await trx.commit();
      released = true;

      const [claimRes, returnRes] = await Promise.all([claimPromise, returnPromise]);
      const statuses = [claimRes.status, returnRes.status].sort((a, b) => a - b);

      assert.deepEqual(
        statuses,
        [201, 409],
        `Exactly one of claim (${claimRes.status}) or return (${returnRes.status}) must succeed`
      );

      const claimsCountRow = await db('warranty_claims')
        .where({ warranty_id: warranty.id })
        .count('* as cnt')
        .first();
      const returnsCountRow = await db('sale_returns')
        .where({ sale_id: sale.id })
        .count('* as cnt')
        .first();
      const prodRow = await db('products').where({ id: product.id }).first('stock_qty');

      if (claimRes.status === 201) {
        assert.equal(returnRes.data.code, 'SALE_ITEM_HAS_CLAIMS');
        assert.equal(Number(claimsCountRow.cnt), 1);
        assert.equal(Number(returnsCountRow.cnt), 0, 'Rejected return must leave zero sale_returns rows');
        assert.equal(prodRow.stock_qty, 4, 'Rejected return must not increment stock');
      } else {
        assert.equal(claimRes.data.code, 'WARRANTY_RETURNED');
        assert.equal(Number(claimsCountRow.cnt), 0, 'Rejected claim must leave zero warranty_claims rows');
        assert.equal(Number(returnsCountRow.cnt), 1);
        assert.equal(prodRow.stock_qty, 5, 'Committed restock return must restore stock to 5');
      }
    } finally {
      if (!released) {
        await trx.rollback().catch(() => {});
      }
    }

    // Manual warranty (no sale_item_id) must continue working cleanly
    const manualWarrantyRes = await api('/api/v1/warranties/manual', {
      method: 'POST',
      token: adminToken,
      body: {
        productId: product.id,
        customerId: customer.id,
        warrantyMonths: 12,
      },
    });
    assert.equal(manualWarrantyRes.status, 201);
    const manualClaimRes = await api('/api/v1/claims', {
      method: 'POST',
      token: staffToken,
      body: {
        warrantyId: manualWarrantyRes.data.id,
        customerId: customer.id,
        problem: 'Manual warranty claim still works',
      },
    });
    assert.equal(manualClaimRes.status, 201);
  });

  it('T-175b: serializes concurrent claim creation and sale void via shared sale lock without partial rows', async () => {
    const adminToken = await getAdminToken();
    const staffToken = await getStaffToken();
    const db = getKnex();
    const suffix = Date.now() + 1;

    const product = await createTestProduct(adminToken, {
      openingStock: 4,
      warrantyMonths: 12,
      tracksSerial: false,
      sellingPrice: '400000',
    });
    const customer = await createTestCustomer(adminToken, {
      name: 'Tran Void Overlap',
      phone: `0918${String(suffix).slice(-6)}`,
    });

    const saleRes = await api('/api/v1/sales', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t175b-sale-${suffix}` },
      body: {
        items: [{ productId: product.id, quantity: 1 }],
        paymentMethod: 'card',
        discountAmount: '0',
        customerId: customer.id,
      },
    });
    assert.equal(saleRes.status, 201);
    const sale = saleRes.data;

    const warrantiesRes = await api(`/api/v1/warranties?q=${encodeURIComponent(sale.saleNo)}`, {
      token: staffToken,
    });
    const warranty = warrantiesRes.data.items.find((w) => String(w.sale_no) === String(sale.saleNo));
    assert.ok(warranty);

    const trx = await db.transaction();
    let released = false;
    try {
      await trx('sales').where({ id: sale.id }).forUpdate().first();

      const claimPromise = api('/api/v1/claims', {
        method: 'POST',
        token: staffToken,
        body: {
          warrantyId: warranty.id,
          customerId: customer.id,
          problem: 'Concurrent void vs claim overlap',
        },
      });

      const voidPromise = api(`/api/v1/sales/${sale.id}/void`, {
        method: 'POST',
        token: adminToken,
        body: { reason: 'Concurrent void vs claim overlap' },
      });

      await new Promise((r) => setTimeout(r, 120));
      await trx.commit();
      released = true;

      const [claimRes, voidRes] = await Promise.all([claimPromise, voidPromise]);
      const validOutcome =
        (claimRes.status === 201 && voidRes.status === 409) ||
        (claimRes.status === 409 && voidRes.status === 200);
      assert.equal(
        validOutcome,
        true,
        `Expected mutually exclusive outcome, got claim=${claimRes.status}, void=${voidRes.status}`
      );

      const claimsCountRow = await db('warranty_claims')
        .where({ warranty_id: warranty.id })
        .count('* as cnt')
        .first();
      const saleRow = await db('sales').where({ id: sale.id }).first('status');
      const prodRow = await db('products').where({ id: product.id }).first('stock_qty');

      if (claimRes.status === 201) {
        assert.equal(voidRes.data.code, 'SALE_HAS_CLAIMS');
        assert.equal(saleRow.status, 'completed');
        assert.equal(Number(claimsCountRow.cnt), 1);
        assert.equal(prodRow.stock_qty, 3);
      } else {
        assert.equal(claimRes.data.code, 'WARRANTY_VOIDED_SALE');
        assert.equal(saleRow.status, 'voided');
        assert.equal(Number(claimsCountRow.cnt), 0);
        assert.equal(prodRow.stock_qty, 4);
      }
    } finally {
      if (!released) {
        await trx.rollback().catch(() => {});
      }
    }
  });

  it('T-176: blocks tracks_serial changes in both directions after sale history while keeping historical serial/non-serial returns intact', async () => {
    const adminToken = await getAdminToken();
    const staffToken = await getStaffToken();
    const db = getKnex();
    const suffix = Date.now() + 2;

    // 1. Pre-sale product can freely toggle tracks_serial false <-> true
    const preSaleProd = await createTestProduct(adminToken, {
      openingStock: 2,
      tracksSerial: false,
      warrantyMonths: 0,
      sellingPrice: '200000',
    });
    const toggleOn = await api(`/api/v1/products/${preSaleProd.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { tracksSerial: true },
    });
    assert.equal(toggleOn.status, 200);
    assert.equal(toggleOn.data.tracksSerial, true);

    const toggleOff = await api(`/api/v1/products/${preSaleProd.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { tracksSerial: false },
    });
    assert.equal(toggleOff.status, 200);
    assert.equal(toggleOff.data.tracksSerial, false);

    // 2. Non-serial product sold -> cannot flip tracksSerial to true -> historical return works without serials
    const nonSerialSale = await api('/api/v1/sales', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t176-nonsn-${suffix}` },
      body: {
        items: [{ productId: preSaleProd.id, quantity: 2 }],
        paymentMethod: 'cash',
        discountAmount: '0',
      },
    });
    assert.equal(nonSerialSale.status, 201);

    const staffPatch = await api(`/api/v1/products/${preSaleProd.id}`, {
      method: 'PATCH',
      token: staffToken,
      body: { tracksSerial: true },
    });
    assert.equal(staffPatch.status, 403);

    const lockNonSerial = await api(`/api/v1/products/${preSaleProd.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { tracksSerial: true },
    });
    assert.equal(lockNonSerial.status, 409);
    assert.equal(lockNonSerial.data.code, 'PRODUCT_HAS_SALE_HISTORY');

    const nonSerialReturn = await api(`/api/v1/sales/${nonSerialSale.data.id}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t176-nonsn-ret-${suffix}` },
      body: {
        refundMethod: 'cash',
        reason: 'Non-serial return',
        confirmRefundRecorded: true,
        items: [{ saleItemId: nonSerialSale.data.items[0].id, quantity: 1, disposition: 'restock' }],
      },
    });
    assert.equal(nonSerialReturn.status, 201);

    // 3. Serial-tracked product sold -> cannot flip tracksSerial to false -> name edit allowed -> exact serial & claim guards remain
    const serialProd = await createTestProduct(adminToken, {
      openingStock: 2,
      tracksSerial: true,
      warrantyMonths: 12,
      sellingPrice: '1000000',
    });
    const customer = await createTestCustomer(adminToken, {
      name: 'Le Serial Customer',
      phone: `0933${String(suffix).slice(-6)}`,
    });
    const sn1 = `SN-T176-A-${suffix}`;
    const sn2 = `SN-T176-B-${suffix}`;

    const serialSale = await api('/api/v1/sales', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t176-sn-${suffix}` },
      body: {
        items: [{ productId: serialProd.id, quantity: 2, serialNumbers: [sn1, sn2] }],
        paymentMethod: 'cash',
        discountAmount: '0',
        customerId: customer.id,
      },
    });
    assert.equal(serialSale.status, 201);
    const serialItem = serialSale.data.items[0];

    const lockSerial = await api(`/api/v1/products/${serialProd.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { tracksSerial: false },
    });
    assert.equal(lockSerial.status, 409);
    assert.equal(lockSerial.data.code, 'PRODUCT_HAS_SALE_HISTORY');

    // Benign metadata update still succeeds
    const renameOk = await api(`/api/v1/products/${serialProd.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { name: `Updated Serial GPU ${suffix}` },
    });
    assert.equal(renameOk.status, 200);

    // Missing serial on return rejected
    const missingSnReturn = await api(`/api/v1/sales/${serialSale.data.id}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t176-sn-missing-${suffix}` },
      body: {
        refundMethod: 'cash',
        reason: 'Missing serial check',
        confirmRefundRecorded: true,
        items: [{ saleItemId: serialItem.id, quantity: 1, disposition: 'restock' }],
      },
    });
    assert.equal(missingSnReturn.status, 422);

    // Restock return releases sn1; damaged return keeps sn2 unreleased
    const restockSn1 = await api(`/api/v1/sales/${serialSale.data.id}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t176-sn1-restock-${suffix}` },
      body: {
        refundMethod: 'cash',
        reason: 'Restock sn1',
        confirmRefundRecorded: true,
        items: [{ saleItemId: serialItem.id, quantity: 1, disposition: 'restock', serialNumbers: [sn1] }],
      },
    });
    assert.equal(restockSn1.status, 201);

    const damagedSn2 = await api(`/api/v1/sales/${serialSale.data.id}/returns`, {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': `t176-sn2-damaged-${suffix}` },
      body: {
        refundMethod: 'cash',
        reason: 'Damaged sn2',
        confirmRefundRecorded: true,
        items: [{ saleItemId: serialItem.id, quantity: 1, disposition: 'damaged', serialNumbers: [sn2] }],
      },
    });
    assert.equal(damagedSn2.status, 201);

    const snRows = await db('sale_item_serials').where({ sale_item_id: serialItem.id });
    const rowSn1 = snRows.find((r) => r.serial_no === sn1);
    const rowSn2 = snRows.find((r) => r.serial_no === sn2);
    assert.ok(rowSn1.released_at !== null, 'Restocked serial must be released');
    assert.equal(rowSn2.released_at, null, 'Damaged serial must remain unreleased');

    // Duplicate return of sn1 rejected
    const dupReturn = await api(`/api/v1/sales/${serialSale.data.id}/returns`, {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': `t176-dup-${suffix}` },
      body: {
        refundMethod: 'cash',
        reason: 'Duplicate return check',
        confirmRefundRecorded: true,
        items: [{ saleItemId: serialItem.id, quantity: 1, disposition: 'restock', serialNumbers: [sn1] }],
      },
    });
    assert.equal(dupReturn.status, 409);

    // Stock ledger invariant holds for both products
    const invCheck = await db.raw(`
      SELECT p.id, p.stock_qty, COALESCE(SUM(it.quantity_change), 0)::int AS ledger_sum
      FROM products p
      LEFT JOIN inventory_transactions it ON it.product_id = p.id
      WHERE p.id IN (?, ?)
      GROUP BY p.id, p.stock_qty
      HAVING p.stock_qty <> COALESCE(SUM(it.quantity_change), 0)
    `, [preSaleProd.id, serialProd.id]);
    assert.equal(invCheck.rows.length, 0, 'Stock ledger invariant must hold');
  });
});
