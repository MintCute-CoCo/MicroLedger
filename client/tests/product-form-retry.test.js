import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ref } from 'vue';
import { useProductForm } from '../src/composables/products/useProductForm.js';

describe('Product Form Image Upload Retry Recovery (T-163)', () => {
  it('preserves created product ID on image upload failure and retries via PATCH + image POST without duplicate creation', async () => {
    const calls = [];
    let imageAttempts = 0;
    let successCallbacks = 0;

    const fakeRequest = async (url, options = {}) => {
      calls.push({ url, method: options.method });
      if (url === '/products' && options.method === 'POST') {
        return {
          id: 42,
          sku: 'TEST-T163-01',
          name: 'RTX 4070 Super',
          categoryId: 1,
          unit: 'pcs',
          sellingPrice: '15000000.00',
          costPrice: '13000000.00',
          reorderLevel: 5,
          warrantyMonths: 36,
          tracksSerial: false,
          imageUrl: null,
        };
      }
      if (url === '/products/42/image' && options.method === 'POST') {
        imageAttempts += 1;
        if (imageAttempts === 1) {
          const err = new Error('Storage write timeout');
          err.status = 500;
          throw err;
        }
        return { imageUrl: '/api/v1/products/42/image?v=1' };
      }
      if (url === '/products/42' && options.method === 'PATCH') {
        return { id: 42, sku: 'TEST-T163-01', name: 'RTX 4070 Super', imageUrl: null };
      }
      throw new Error(`Unexpected request: ${options.method} ${url}`);
    };

    const form = useProductForm({
      user: ref({ role: 'admin' }),
      apiCategories: ref([{ id: 1, name: 'GPUs', isActive: true }]),
      onSuccess: async () => {
        successCallbacks += 1;
      },
      request: fakeRequest,
      notify: () => {},
    });

    form.openCreate();
    form.updateDraft({
      sku: 'TEST-T163-01',
      name: 'RTX 4070 Super',
      category: 1,
      price: '15000000',
      cost: '13000000',
      stock: '3',
    });
    form.selectedImageFile.value = new File([new Uint8Array([1, 2, 3])], 'gpu.webp', { type: 'image/webp' });

    // First save: product POST succeeds, image POST fails
    await form.saveProduct();

    assert.equal(form.editingProduct.value?.id, 42, 'Created product ID must be preserved for retry');
    assert.equal(form.createDialog.value, true, 'Dialog should stay open on image failure');
    assert.ok(form.selectedImageFile.value, 'Selected image file must remain attached for retry');
    assert.match(form.formError.value, /was saved/i);
    assert.equal(successCallbacks, 1, 'List should refresh once after product creation');

    // Second save (retry): must NOT call POST /products again; must PATCH /products/42 + POST /products/42/image
    await form.saveProduct();

    const postProductCount = calls.filter((c) => c.url === '/products' && c.method === 'POST').length;
    assert.equal(postProductCount, 1, 'Retry must never re-POST /products');
    assert.equal(
      calls.some((c) => c.url === '/products/42' && c.method === 'PATCH'),
      true,
      'Retry should update saved product via PATCH /products/42'
    );
    assert.equal(imageAttempts, 2, 'Image upload should be retried once');
    assert.equal(form.createDialog.value, false, 'Dialog should close after retry succeeds');
    assert.equal(successCallbacks, 2);
  });
});
