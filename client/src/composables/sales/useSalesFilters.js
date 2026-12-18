import { getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { apiRequest } from '../../api/client.js';

/**
 * Canonical sentinel value representing an unfiltered status or payment selection.
 */
export const UNFILTERED_SALE_VALUE = '';

/**
 * Available transaction status filter labels.
 */
export const SALE_STATUS_OPTIONS = ['All statuses', 'Completed', 'Voided'];

/**
 * Structured Vuetify status filter items separating display title from API value.
 */
export const SALE_STATUS_ITEMS = [
  { title: 'All statuses', value: UNFILTERED_SALE_VALUE },
  { title: 'Completed', value: 'completed' },
  { title: 'Voided', value: 'voided' },
];

/**
 * Available payment method filter labels.
 */
export const SALE_PAYMENT_OPTIONS = ['All payments', 'Cash', 'Card', 'Bank transfer', 'Other'];

/**
 * Structured Vuetify payment filter items separating display title from API value.
 */
export const SALE_PAYMENT_ITEMS = [
  { title: 'All payments', value: UNFILTERED_SALE_VALUE },
  { title: 'Cash', value: 'cash' },
  { title: 'Card', value: 'card' },
  { title: 'Bank transfer', value: 'bank_transfer' },
  { title: 'Other', value: 'other' },
];

/**
 * Maps a database payment method key to a human-readable title.
 *
 * @param {string} method - Raw payment method key from database.
 * @returns {string} Human-friendly payment label.
 */
export function formatPaymentMethod(method) {
  const paymentMap = {
    cash: 'Cash',
    card: 'Card',
    bank_transfer: 'Bank transfer',
    other: 'Other',
  };
  return paymentMap[method] || method;
}

/**
 * Maps a UI status value or label to the supported API query enum (`completed` | `voided`).
 * Returns undefined for the unfiltered sentinel or empty values.
 *
 * @param {string|null|undefined} value - UI status value or label.
 * @returns {string|undefined} Supported API status enum or undefined.
 */
export function toStatusParam(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (normalized === 'completed' || normalized === 'voided') {
    return normalized;
  }
  return undefined;
}

/**
 * Maps a human-readable payment label or enum value to the corresponding API query param.
 * Returns undefined for the unfiltered sentinel or empty values.
 *
 * @param {string|null|undefined} label - UI payment label or enum key.
 * @returns {string|undefined} Database enum value or undefined.
 */
export function toPaymentMethodParam(label) {
  const reverseMap = {
    Cash: 'cash',
    cash: 'cash',
    Card: 'card',
    card: 'card',
    'Bank transfer': 'bank_transfer',
    bank_transfer: 'bank_transfer',
    Other: 'other',
    other: 'other',
  };
  return reverseMap[label];
}

/**
 * Appends active sales filter parameters to a URLSearchParams instance,
 * omitting any unfiltered or empty values so list and export requests stay identical.
 *
 * @param {URLSearchParams} params - Target query params object.
 * @param {Object} filterValues - Plain or ref-wrapped filter values.
 * @returns {URLSearchParams} Populated query params.
 */
export function appendSalesFilterParams(params, filterValues) {
  const read = (field) => (field && typeof field === 'object' && 'value' in field ? field.value : field);

  const searchKeyword = String(read(filterValues.search) || '').trim();
  if (searchKeyword) {
    params.set('q', searchKeyword);
  }

  const statusParam = toStatusParam(read(filterValues.status));
  if (statusParam) {
    params.set('status', statusParam);
  }

  const paymentParam = toPaymentMethodParam(read(filterValues.payment));
  if (paymentParam) {
    params.set('payment_method', paymentParam);
  }

  const userId = read(filterValues.selectedUserId);
  if (userId) {
    params.set('user_id', String(userId));
  }

  const customerId = read(filterValues.selectedCustomerId);
  if (customerId) {
    params.set('customer_id', String(customerId));
  }

  const fromDate = read(filterValues.fromDate);
  if (fromDate) {
    params.set('from_date', fromDate);
  }

  const toDate = read(filterValues.toDate);
  if (toDate) {
    params.set('to_date', toDate);
  }

  const minTotal = read(filterValues.minTotal);
  if (minTotal !== '' && minTotal !== null && minTotal !== undefined) {
    params.set('min_total', String(minTotal));
  }

  const maxTotal = read(filterValues.maxTotal);
  if (maxTotal !== '' && maxTotal !== null && maxTotal !== undefined) {
    params.set('max_total', String(maxTotal));
  }

  return params;
}

/**
 * Composable managing search queries, date ranges, monetary bounds,
 * and reference options (staff members, customers) for sales filtering.
 *
 * @param {Object} options - Configuration options.
 * @param {Function} options.onFilterChange - Callback invoked when filter inputs change.
 * @returns {Object} Reactive filter state and reference lists.
 */
export function useSalesFilters({ onFilterChange }) {
  /**
   * Text search query matching receipt number, customer name, or staff member.
   */
  const search = ref('');

  /**
   * Transaction status selection ('' = unfiltered, 'completed', 'voided').
   */
  const status = ref(UNFILTERED_SALE_VALUE);

  /**
   * Payment method selection ('' = unfiltered, 'cash', 'card', 'bank_transfer', 'other').
   */
  const payment = ref(UNFILTERED_SALE_VALUE);

  /**
   * Date range start boundary (YYYY-MM-DD).
   */
  const fromDate = ref('');

  /**
   * Date range end boundary (YYYY-MM-DD).
   */
  const toDate = ref('');

  /**
   * Minimum total transaction amount in dollars.
   */
  const minTotal = ref('');

  /**
   * Maximum total transaction amount in dollars.
   */
  const maxTotal = ref('');

  /**
   * Selected staff user identifier for filtering.
   */
  const selectedUserId = ref(null);

  /**
   * Selected customer identifier for filtering.
   */
  const selectedCustomerId = ref(null);

  /**
   * Staff user records available for filtering.
   */
  const users = ref([]);

  /**
   * Customer records available for filtering.
   */
  const customers = ref([]);

  /**
   * Autocomplete live query string for customer lookup.
   */
  const customerSearch = ref('');

  /**
   * Debounce timer for customer live lookup.
   */
  let customerTimer = null;

  /**
   * Debounce timer for multi-criteria filter updates.
   */
  let filterTimer = null;

  watch(
    [
      search,
      status,
      payment,
      fromDate,
      toDate,
      minTotal,
      maxTotal,
      selectedUserId,
      selectedCustomerId,
    ],
    () => {
      if (filterTimer) {
        clearTimeout(filterTimer);
      }
      filterTimer = setTimeout(() => {
        if (typeof onFilterChange === 'function') {
          onFilterChange();
        }
      }, 250);
    }
  );

  watch(customerSearch, (keyword) => {
    if (customerTimer) {
      clearTimeout(customerTimer);
    }

    customerTimer = setTimeout(async () => {
      try {
        const queryParams = new URLSearchParams({ page_size: '100' });
        const trimmed = keyword ? keyword.trim() : '';

        if (trimmed) {
          queryParams.set('q', trimmed);
        }

        const result = await apiRequest(`/customers?${queryParams}`);
        customers.value = result.items || [];
      } catch (error) {
        // Silently preserve previous results on lookup failure
      }
    }, 250);
  });

  /**
   * Fetches initial customer and staff reference options from backend API.
   */
  async function loadFilterReferences() {
    try {
      const [customerRes, userRes] = await Promise.all([
        apiRequest('/customers?page_size=100'),
        apiRequest('/sales/filter-users'),
      ]);

      customers.value = customerRes.items || [];
      users.value = userRes.items || [];
    } catch (error) {
      // Keep defaults if reference endpoints are unavailable
    }
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      loadFilterReferences();
    });

    onBeforeUnmount(() => {
      if (filterTimer) {
        clearTimeout(filterTimer);
      }
      if (customerTimer) {
        clearTimeout(customerTimer);
      }
    });
  }

  return {
    search,
    status,
    payment,
    fromDate,
    toDate,
    minTotal,
    maxTotal,
    selectedUserId,
    selectedCustomerId,
    users,
    customers,
    customerOptions: customers,
    customerSearch,
    statuses: SALE_STATUS_ITEMS,
    payments: SALE_PAYMENT_ITEMS,
    formatPaymentMethod,
    toStatusParam,
    toPaymentMethodParam,
    loadFilterReferences,
  };
}

