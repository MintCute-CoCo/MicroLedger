<script setup>
/**
 * ReceiptSlip.vue
 *
 * Authentic 80mm printable thermal receipt slip component.
 * Assembles modular header branding, transaction metadata, itemized lines,
 * financial totals, and policy footer into a cohesive paper slip.
 *
 * PRINTING BEHAVIOR:
 * Formatted for standard 80mm thermal receipt printers and browser print to PDF.
 * Implements @media print CSS rules adhering to AI_CONTEXT.md §11 print exception.
 */
import ReceiptHeader from './ReceiptHeader.vue';
import ReceiptMeta from './ReceiptMeta.vue';
import ReceiptItems from './ReceiptItems.vue';
import ReceiptTotals from './ReceiptTotals.vue';
import { displaySettings } from '../../utils/format.js';

const props = defineProps({
  receiptData: {
    type: Object,
    required: true,
  },
});
</script>

<template>
  <div id="microledger-printable-receipt" class="receipt-slip">
    <!-- Store Profile & Branding Header -->
    <ReceiptHeader />

    <div class="receipt-divider-dashed" />

    <!-- Transaction Metadata (Sale No, Date, Staff, Customer) -->
    <ReceiptMeta :receipt-data="props.receiptData" />

    <div class="receipt-divider-dashed" />

    <!-- Itemized Lines (SKU, Qty, Price, Serials, Warranty) -->
    <ReceiptItems :items="props.receiptData.items" />

    <div class="receipt-divider-dashed" />

    <!-- Financial Summary (Subtotal, Discount, Grand Total, Tender) -->
    <ReceiptTotals :receipt-data="props.receiptData" />

    <div class="receipt-divider-dashed" />

    <!-- Policy Footer & Sequential Barcode Simulation -->
    <div class="receipt-footer text-center my-3">
      <div class="text-body-2 font-weight-bold mb-1">
        THANK YOU FOR YOUR BUSINESS!
      </div>
      <div class="text-caption text-medium-emphasis">
        {{ props.receiptData.footer || displaySettings.receipt_footer || 'Please retain this physical receipt for customer service and returns.' }}
      </div>
      <div class="text-body-2 font-weight-bold mt-2 letter-spacing-2">
        *{{ props.receiptData.saleNo }}*
      </div>
    </div>
  </div>
</template>
