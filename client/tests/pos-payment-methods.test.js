import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ref } from 'vue';
import {
  getPaymentIcon,
  POS_PAYMENT_METHODS,
  toPaymentMethodValue,
} from '../src/composables/pos/usePosCheckout.js';
import {
  formatPaymentMethod,
  SALE_PAYMENT_OPTIONS,
  toPaymentMethodParam,
} from '../src/composables/sales/useSalesFilters.js';
import { useReceipt } from '../src/composables/pos/useReceipt.js';

describe('POS & Sales Payment Method Mapping (SRS §3.6)', () => {
  it('supports Cash, Card, Bank transfer, and Other in POS and Sales filters', () => {
    assert.deepEqual(POS_PAYMENT_METHODS, ['Cash', 'Card', 'Bank transfer', 'Other']);
    assert.equal(toPaymentMethodValue('Cash'), 'cash');
    assert.equal(toPaymentMethodValue('Card'), 'card');
    assert.equal(toPaymentMethodValue('Bank transfer'), 'bank_transfer');
    assert.equal(toPaymentMethodValue('Other'), 'other');
    assert.equal(getPaymentIcon('Other'), 'mdi-wallet-outline');

    assert.equal(SALE_PAYMENT_OPTIONS.includes('Other'), true);
    assert.equal(toPaymentMethodParam('Other'), 'other');
    assert.equal(formatPaymentMethod('other'), 'Other');
    assert.equal(formatPaymentMethod('bank_transfer'), 'Bank transfer');
  });

  it('formats receipt payment labels cleanly for other and bank_transfer enum values', () => {
    const otherSale = ref({
      saleNo: 'S-000010',
      paymentMethod: 'other',
      total: '150000.00',
      subtotal: '150000.00',
      discountAmount: '0.00',
      items: [],
    });
    const { receiptData: otherReceipt } = useReceipt(otherSale);
    assert.equal(otherReceipt.value.payment, 'Other');

    const bankSale = ref({
      saleNo: 'S-000011',
      paymentMethod: 'bank_transfer',
      total: '250000.00',
      subtotal: '250000.00',
      discountAmount: '0.00',
      items: [],
    });
    const { receiptData: bankReceipt } = useReceipt(bankSale);
    assert.equal(bankReceipt.value.payment, 'Bank transfer');
  });
});
