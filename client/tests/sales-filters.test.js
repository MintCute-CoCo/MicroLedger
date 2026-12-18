import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SALE_PAYMENT_ITEMS,
  SALE_STATUS_ITEMS,
  UNFILTERED_SALE_VALUE,
  appendSalesFilterParams,
  toPaymentMethodParam,
  toStatusParam,
  useSalesFilters,
} from '../src/composables/sales/useSalesFilters.js';

const CLIENT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Sales History Filter Options, Query Construction & Clear All (T-180)', () => {
  it('exposes valid title/value pairs for status and payment options without object coercion', () => {
    assert.deepEqual(SALE_STATUS_ITEMS, [
      { title: 'All statuses', value: '' },
      { title: 'Completed', value: 'completed' },
      { title: 'Voided', value: 'voided' },
    ]);

    assert.deepEqual(SALE_PAYMENT_ITEMS, [
      { title: 'All payments', value: '' },
      { title: 'Cash', value: 'cash' },
      { title: 'Card', value: 'card' },
      { title: 'Bank transfer', value: 'bank_transfer' },
      { title: 'Other', value: 'other' },
    ]);

    for (const item of [...SALE_STATUS_ITEMS, ...SALE_PAYMENT_ITEMS]) {
      assert.equal(typeof item.title, 'string');
      assert.equal(typeof item.value, 'string');
      assert.ok(!item.title.includes('[object Object]'));
    }

    assert.equal(toStatusParam('Completed'), 'completed');
    assert.equal(toStatusParam('completed'), 'completed');
    assert.equal(toStatusParam('Voided'), 'voided');
    assert.equal(toStatusParam('voided'), 'voided');
    assert.equal(toStatusParam('All statuses'), undefined);
    assert.equal(toStatusParam(''), undefined);

    assert.equal(toPaymentMethodParam('Bank transfer'), 'bank_transfer');
    assert.equal(toPaymentMethodParam('bank_transfer'), 'bank_transfer');
    assert.equal(toPaymentMethodParam('Other'), 'other');
    assert.equal(toPaymentMethodParam('other'), 'other');
    assert.equal(toPaymentMethodParam('All payments'), undefined);
    assert.equal(toPaymentMethodParam(''), undefined);
  });

  it('defaults status and payment to the unfiltered sentinel and omits them from queries', () => {
    const filters = useSalesFilters({ onFilterChange: () => {} });

    assert.equal(filters.status.value, UNFILTERED_SALE_VALUE);
    assert.equal(filters.payment.value, UNFILTERED_SALE_VALUE);
    assert.deepEqual(filters.statuses, SALE_STATUS_ITEMS);
    assert.deepEqual(filters.payments, SALE_PAYMENT_ITEMS);

    const listParams = appendSalesFilterParams(
      new URLSearchParams({ page: '1', page_size: '8' }),
      filters
    );
    assert.equal(listParams.has('status'), false);
    assert.equal(listParams.has('payment_method'), false);
    assert.equal(listParams.toString(), 'page=1&page_size=8');
  });

  it('constructs identical list and export query params and never emits status= after Clear all', () => {
    const filters = useSalesFilters({ onFilterChange: () => {} });

    filters.search.value = 'Minh';
    filters.status.value = 'voided';
    filters.payment.value = 'bank_transfer';
    filters.selectedUserId.value = 3;
    filters.selectedCustomerId.value = 12;
    filters.fromDate.value = '2026-12-01';
    filters.toDate.value = '2026-12-18';
    filters.minTotal.value = '100000';
    filters.maxTotal.value = '5000000';

    const listParams = appendSalesFilterParams(new URLSearchParams({ page: '1', page_size: '8' }), filters);
    const exportParams = appendSalesFilterParams(new URLSearchParams({ format: 'xlsx' }), filters);

    for (const key of ['q', 'status', 'payment_method', 'user_id', 'customer_id', 'from_date', 'to_date', 'min_total', 'max_total']) {
      assert.equal(listParams.get(key), exportParams.get(key));
    }
    assert.equal(listParams.get('status'), 'voided');
    assert.equal(listParams.get('payment_method'), 'bank_transfer');

    // Simulate Clear all
    filters.search.value = '';
    filters.status.value = UNFILTERED_SALE_VALUE;
    filters.payment.value = UNFILTERED_SALE_VALUE;
    filters.selectedUserId.value = null;
    filters.selectedCustomerId.value = null;
    filters.fromDate.value = '';
    filters.toDate.value = '';
    filters.minTotal.value = '';
    filters.maxTotal.value = '';

    const clearedListParams = appendSalesFilterParams(new URLSearchParams({ page: '1', page_size: '8' }), filters);
    assert.equal(clearedListParams.has('status'), false);
    assert.equal(clearedListParams.has('payment_method'), false);
    assert.equal(clearedListParams.toString(), 'page=1&page_size=8');
  });

  it('guards SalesFilterToolbar.vue against treating string options as objects or showing All chips', () => {
    const toolbarSource = fs.readFileSync(
      path.join(CLIENT_ROOT, 'src/components/sales/SalesFilterToolbar.vue'),
      'utf8'
    );

    assert.doesNotMatch(toolbarSource, /props\.statuses\.map\(\s*\(s\)\s*=>\s*\(\{\s*title:\s*s\.title/);
    assert.match(toolbarSource, /toStatusParam\(props\.status\)/);
    assert.match(toolbarSource, /toPaymentMethodParam\(props\.payment\)/);
  });
});
