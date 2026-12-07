import 'dotenv/config';
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  api,
  BASE_URL,
  closeKnex,
  createTestProduct,
  getAdminToken,
  getKnex,
  getStaffToken,
} from './helpers.js';
import { restoreFromBackup, runBackup } from '../scripts/backup-restore.js';
import {
  detectImageFormat,
  sanitizeAndEncodeProductImage,
} from '../src/modules/products/image-storage.js';

describe('I — Product Images (FR-029, SRS-IMG-01 to 06, AC-044 to AC-047)', () => {
  after(async () => {
    await closeKnex();
  });

  it('AC-044: Admin uploads JPEG/PNG/WebP -> re-encoded WebP with EXIF stripped, visible in catalog & POS, audited; Staff forbidden', async () => {
    const adminToken = await getAdminToken();
    const staffToken = await getStaffToken();
    const db = getKnex();

    const uniqueSku = `IMG-CPU-${Date.now()}`;
    const product = await createTestProduct(adminToken, {
      sku: uniqueSku,
      name: 'AMD Ryzen 5 7600X Processor',
      sellingPrice: '5890000.00',
    });

    // Generate a valid PNG buffer via sharp with embedded EXIF metadata
    const validPngBuffer = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 3,
        background: { r: 37, g: 61, b: 144 },
      },
    })
      .withMetadata({ exif: { IFD0: { ImageDescription: 'MicroLedgerCameraTag' } } })
      .png()
      .toBuffer();

    assert.equal(detectImageFormat(validPngBuffer), 'png');

    // 1. Staff upload must be rejected with 403 AUTH_FORBIDDEN
    const staffForm = new FormData();
    staffForm.append('file', new Blob([validPngBuffer], { type: 'image/png' }), 'cpu.png');
    const staffUploadRes = await api(`/api/v1/products/${product.id}/image`, {
      method: 'POST',
      token: staffToken,
      body: staffForm,
    });
    assert.equal(staffUploadRes.status, 403);
    assert.equal(staffUploadRes.data.code, 'AUTH_FORBIDDEN');

    // 2. Admin upload succeeds and converts to <= 800px WebP without EXIF metadata
    const adminForm = new FormData();
    adminForm.append('file', new Blob([validPngBuffer], { type: 'image/png' }), 'cpu.png');
    const uploadRes = await api(`/api/v1/products/${product.id}/image`, {
      method: 'POST',
      token: adminToken,
      body: adminForm,
    });
    assert.equal(uploadRes.status, 200);
    assert.ok(uploadRes.data.imageUrl, 'Uploaded product must expose imageUrl');
    assert.ok(uploadRes.data.imageUrl.startsWith('/api/v1/products/images/'));
    assert.ok(uploadRes.data.imageUpdatedAt);

    // Verify served asset headers and sanitized WebP payload
    const assetRes = await fetch(`${BASE_URL}${uploadRes.data.imageUrl}`);
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get('content-type'), 'image/webp');
    assert.equal(assetRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(assetRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
    const servedBytes = Buffer.from(await assetRes.arrayBuffer());
    const meta = await sharp(servedBytes).metadata();
    assert.equal(meta.format, 'webp');
    assert.ok(meta.width <= 800 && meta.height <= 800, 'Normalized image should fit within 800x800');
    assert.equal(meta.exif, undefined, 'EXIF metadata must be stripped');

    // Verify catalog list and POS lookup expose imageUrl to Staff as well
    const lookupRes = await api(`/api/v1/products/lookup?q=${encodeURIComponent(uniqueSku)}`, {
      token: staffToken,
    });
    assert.equal(lookupRes.status, 200);
    const matched = lookupRes.data.items.find((item) => item.id === product.id);
    assert.equal(matched?.imageUrl, uploadRes.data.imageUrl);

    // Verify audit log recorded image upload
    const auditRow = await db('audit_logs')
      .where({ entity_type: 'product', entity_id: product.id, action: 'product.image_updated' })
      .orderBy('id', 'desc')
      .first();
    assert.ok(auditRow, 'Audit log must record product.image_updated');
  });

  it('AC-045: Disguised SVG/text file, >2MB upload, or oversized pixels are rejected without altering state', async () => {
    const adminToken = await getAdminToken();
    const product = await createTestProduct(adminToken, {
      sku: `IMG-BAD-${Date.now()}`,
      name: 'Kingston Fury Beast 16GB DDR5',
    });

    // 1. Disguised SVG uploaded as image/jpeg
    const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const svgForm = new FormData();
    svgForm.append('file', new Blob([svgPayload], { type: 'image/jpeg' }), 'fake.jpg');
    const svgRes = await api(`/api/v1/products/${product.id}/image`, {
      method: 'POST',
      token: adminToken,
      body: svgForm,
    });
    assert.equal(svgRes.status, 415);
    assert.equal(svgRes.data.code, 'IMAGE_FILE_TYPE');

    // 2. Oversized > 2 MB upload rejected with 413 IMAGE_LIMIT_EXCEEDED
    const oversizedBuffer = Buffer.alloc(2 * 1024 * 1024 + 512, 0xff);
    oversizedBuffer[0] = 0xff;
    oversizedBuffer[1] = 0xd8;
    oversizedBuffer[2] = 0xff;
    const bigForm = new FormData();
    bigForm.append('file', new Blob([oversizedBuffer], { type: 'image/jpeg' }), 'huge.jpg');
    const bigRes = await api(`/api/v1/products/${product.id}/image`, {
      method: 'POST',
      token: adminToken,
      body: bigForm,
    });
    assert.equal(bigRes.status, 413);
    assert.equal(bigRes.data.code, 'IMAGE_LIMIT_EXCEEDED');

    // 3. Oversized dimensions (> 4096 px wide) rejected in sanitizer
    const widePng = await sharp({
      create: { width: 4100, height: 10, channels: 3, background: { r: 200, g: 200, b: 200 } },
    })
      .png()
      .toBuffer();
    await assert.rejects(
      async () => {
        await sanitizeAndEncodeProductImage(widePng);
      },
      (err) => err.code === 'IMAGE_LIMIT_EXCEEDED' && err.status === 413
    );

    // Product image remains null
    const productRes = await api(`/api/v1/products/${product.id}`, { token: adminToken });
    assert.equal(productRes.data.imageUrl, null);
  });

  it('AC-046 & SRS-IMG-06: Replacement cleans up prior asset, deletion clears metadata, import preserves image, and export reports has_image', async () => {
    const adminToken = await getAdminToken();
    const staffToken = await getStaffToken();
    const categoriesRes = await api('/api/v1/categories', { token: adminToken });
    const categoryName = categoriesRes.data?.items?.[0]?.name || 'Accessories';
    const sku = `IMG-REP-${Date.now()}`;

    const product = await createTestProduct(adminToken, {
      sku,
      name: 'Logitech MX Master 3S Wireless Mouse',
      sellingPrice: '2390000.00',
    });

    const firstJpeg = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 23, g: 134, b: 109 } },
    })
      .jpeg()
      .toBuffer();
    const secondJpeg = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 196, g: 131, b: 45 } },
    })
      .jpeg()
      .toBuffer();

    const f1 = new FormData();
    f1.append('file', new Blob([firstJpeg], { type: 'image/jpeg' }), 'first.jpg');
    const firstUpload = await api(`/api/v1/products/${product.id}/image`, {
      method: 'POST',
      token: adminToken,
      body: f1,
    });
    assert.equal(firstUpload.status, 200);
    const firstUrl = firstUpload.data.imageUrl;

    // Replace with second image
    const f2 = new FormData();
    f2.append('file', new Blob([secondJpeg], { type: 'image/jpeg' }), 'second.jpg');
    const secondUpload = await api(`/api/v1/products/${product.id}/image`, {
      method: 'POST',
      token: adminToken,
      body: f2,
    });
    assert.equal(secondUpload.status, 200);
    assert.notEqual(secondUpload.data.imageUrl, firstUrl);

    // Old image URL returns 404
    const oldFetch = await fetch(`${BASE_URL}${firstUrl}`);
    assert.equal(oldFetch.status, 404);

    // Bulk import update on existing SKU must preserve imageUrl
    const csvContent = [
      'sku,name,category,selling_price,cost_price,unit',
      `${sku},Logitech MX Master 3S Graphite,${categoryName},2450000.00,1800000.00,pcs`,
    ].join('\r\n');
    const importForm = new FormData();
    importForm.append('file', new Blob([csvContent], { type: 'text/csv' }), 'update-sku.csv');
    const previewRes = await api('/api/v1/imports/preview', {
      method: 'POST',
      token: adminToken,
      body: importForm,
    });
    assert.equal(previewRes.status, 201);
    const commitRes = await api(`/api/v1/imports/${previewRes.data.id}/commit`, {
      method: 'POST',
      token: adminToken,
      body: { mode: 'all' },
    });
    assert.equal(commitRes.status, 200);

    const afterImport = await api(`/api/v1/products/${product.id}`, { token: adminToken });
    assert.equal(afterImport.data.name, 'Logitech MX Master 3S Graphite');
    assert.equal(afterImport.data.imageUrl, secondUpload.data.imageUrl);

    // Export includes has_image = Yes
    const exportRes = await api(`/api/v1/exports/products?format=csv&q=${encodeURIComponent(sku)}`, {
      token: adminToken,
    });
    assert.equal(exportRes.status, 200);
    assert.ok(exportRes.data.includes('has_image'));
    assert.ok(exportRes.data.includes('"Yes"'));

    // Staff cannot remove product image
    const staffDel = await api(`/api/v1/products/${product.id}/image`, {
      method: 'DELETE',
      token: staffToken,
    });
    assert.equal(staffDel.status, 403);

    // Admin removes product image -> clears URL and returns 404 on old asset
    const adminDel = await api(`/api/v1/products/${product.id}/image`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(adminDel.status, 200);
    assert.equal(adminDel.data.imageUrl, null);
    const removedFetch = await fetch(`${BASE_URL}${secondUpload.data.imageUrl}`);
    assert.equal(removedFetch.status, 404);
  });

  it('SRS-IMG-03: Local persistent data directory assets are included in backup and restore archives', async () => {
    const tempRoot = `./backups/test_img_backup_${Date.now()}`;
    const imagesDir = path.join(tempRoot, 'images');
    const backupOutDir = path.join(tempRoot, 'snapshots');
    const originalImagesDir = process.env.PRODUCT_IMAGES_DIR;
    process.env.PRODUCT_IMAGES_DIR = imagesDir;

    try {
      await fs.mkdir(imagesDir, { recursive: true });
      const sampleKey = 'prod_backup_test_999.webp';
      const sampleWebp = await sharp({
        create: { width: 64, height: 64, channels: 3, background: { r: 10, g: 20, b: 30 } },
      })
        .webp()
        .toBuffer();
      await fs.writeFile(path.join(imagesDir, sampleKey), sampleWebp);

      const backupRes = await runBackup(process.env.DATABASE_URL, backupOutDir);
      assert.equal(backupRes.success, true);
      assert.ok(backupRes.imageAssetsCount >= 1, 'Backup must copy WebP assets from PRODUCT_IMAGES_DIR');

      // Delete original image file to simulate persistent storage loss, then restore
      await fs.rm(path.join(imagesDir, sampleKey), { force: true });
      const restoreRes = await restoreFromBackup(backupRes.filePath, process.env.DATABASE_URL, {
        targetSchema: 'public',
        cleanTarget: true,
      });
      assert.equal(restoreRes.success, true);
      assert.ok(restoreRes.imageAssetsRestored >= 1, 'Restore must restore backed-up image assets');

      const restoredBytes = await fs.readFile(path.join(imagesDir, sampleKey));
      assert.deepEqual(restoredBytes, sampleWebp);
    } finally {
      if (originalImagesDir !== undefined) {
        process.env.PRODUCT_IMAGES_DIR = originalImagesDir;
      } else {
        delete process.env.PRODUCT_IMAGES_DIR;
      }
      await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
    }
  });
});
