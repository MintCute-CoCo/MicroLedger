import {
  calculateStoreDateBoundaries,
  fetch7DayReturnedProducts,
  fetch7DayReturnsTrend,
  fetch7DaySalesTrend,
  fetchActiveCategoriesCount,
  fetchClaimsBySupplier,
  fetchInventoryCounts,
  fetchInventoryReportCurrent,
  fetchInventoryReportMovements,
  fetchOverdueClaims,
  fetchSalesReportGroups,
  fetchSalesReportReturnGroups,
  fetchSalesReportReturns,
  fetchStoreDateToday,
  fetchTodayReturnsTotals,
  fetchTodaySalesTotals,
  fetchTopSellingProducts,
  fetchTotalStockValue,
  fetchVoidedSales,
  fetchWarrantyStatusCounts,
  findStoreTimeZone,
} from './repository.js';

/**
 * Converts a fixed decimal monetary string into signed integer minor units (cents) without JS floats.
 *
 * @param {string|number|null} amount - Decimal monetary value.
 * @returns {number} Integer minor units.
 */
function toMinorUnitsSigned(amount) {
  const raw = String(amount ?? '0').trim();
  if (!raw) {
    return 0;
  }

  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const parts = unsigned.split('.');
  const wholeDigits = parts[0] || '0';
  const fracDigits = (parts[1] || '').padEnd(2, '0').slice(0, 2);

  const minor = Number(wholeDigits) * 100 + Number(fracDigits);
  return isNegative ? -minor : minor;
}

/**
 * Formats signed integer minor units (cents) into a 2-decimal monetary string without JS floats.
 *
 * @param {number} amountMinor - Integer minor units.
 * @returns {string} Formatted decimal string (e.g. "125.50" or "-25.00").
 */
function fromMinorUnitsSigned(amountMinor) {
  const isNegative = amountMinor < 0;
  const absMinor = Math.abs(Math.trunc(amountMinor));
  const units = Math.floor(absMinor / 100);
  const cents = absMinor % 100;
  const formatted = `${units}.${String(cents).padStart(2, '0')}`;
  return isNegative && absMinor > 0 ? `-${formatted}` : formatted;
}

/**
 * Compiles high-level business intelligence metrics for the main system dashboard.
 * Evaluates today's sales and trailing 7-day sales trend relative to the store's configured
 * time zone, subtracting refunds attributed to `returned_at`.
 *
 * @param {Object} user - The authenticated user requesting the dashboard.
 * @returns {Promise<Object>} Formatted dashboard metrics payload.
 */
export async function dashboard(user) {
  // Step 1: Retrieve the configured store time zone (falling back to host system time zone)
  const timeZone = await findStoreTimeZone();

  // Step 2: Declare current time, apply timezone offset, and define explicit start/end boundaries
  // Explicitly declared variables without dense one-liners as required by FYP coding style
  const boundaries = calculateStoreDateBoundaries(timeZone);
  const todayDateString = boundaries.todayDateString;

  // Step 3: Query today's sales and refunds within explicit timezone boundaries
  const [totalsRecord, todayReturnsRecord] = await Promise.all([
    fetchTodaySalesTotals(timeZone, boundaries),
    fetchTodayReturnsTotals(timeZone, boundaries),
  ]);

  const grossTodayMinor = toMinorUnitsSigned(totalsRecord?.total ?? '0.00');
  const refundTodayMinor = toMinorUnitsSigned(todayReturnsRecord?.total ?? '0.00');
  const todayTotal = fromMinorUnitsSigned(grossTodayMinor - refundTodayMinor);
  const todayCount = Number(totalsRecord?.count ?? 0);

  // Step 4: Query sales and return totals grouped by date for the 7-day trailing window
  const [dailyRows, dailyReturnRows] = await Promise.all([
    fetch7DaySalesTrend(timeZone, boundaries),
    fetch7DayReturnsTrend(timeZone, boundaries),
  ]);

  const byDayMap = new Map();
  for (const row of dailyRows) {
    byDayMap.set(row.day, {
      day: row.day,
      grossMinor: toMinorUnitsSigned(row.total),
      refundMinor: 0,
      count: Number(row.count ?? 0),
    });
  }

  for (const returnRow of dailyReturnRows) {
    const existing = byDayMap.get(returnRow.day) || {
      day: returnRow.day,
      grossMinor: 0,
      refundMinor: 0,
      count: 0,
    };
    existing.refundMinor += toMinorUnitsSigned(returnRow.total);
    byDayMap.set(returnRow.day, existing);
  }

  // Step 5: Construct continuous 7-day chronological sequence ending on today
  const sevenDays = [];
  const dateParts = todayDateString.split('-');
  const anchorYear = Number(dateParts[0]);
  const anchorMonthIndex = Number(dateParts[1]) - 1;
  const anchorDay = Number(dateParts[2]);

  for (let offset = 6; offset >= 0; offset -= 1) {
    const calendarDate = new Date(Date.UTC(anchorYear, anchorMonthIndex, anchorDay));
    calendarDate.setUTCDate(calendarDate.getUTCDate() - offset);

    const dateKey = calendarDate.toISOString().slice(0, 10);
    const existingDayData = byDayMap.get(dateKey);

    if (existingDayData) {
      sevenDays.push({
        day: existingDayData.day,
        total: fromMinorUnitsSigned(existingDayData.grossMinor - existingDayData.refundMinor),
        count: existingDayData.count,
      });
    } else {
      sevenDays.push({
        day: dateKey,
        total: '0.00',
        count: 0,
      });
    }
  }

  // Step 6: Retrieve top-selling products over the 7-day window net of returned units/refunds
  const [topProductsRaw, returnedProductsRaw] = await Promise.all([
    fetchTopSellingProducts(timeZone, boundaries, 5),
    fetch7DayReturnedProducts(timeZone, boundaries),
  ]);

  const returnedByProductId = new Map();
  for (const ret of returnedProductsRaw) {
    returnedByProductId.set(String(ret.productId), {
      quantity: Number(ret.quantity ?? 0),
      refundMinor: toMinorUnitsSigned(ret.refundTotal ?? '0.00'),
    });
  }

  const netProducts = [];
  for (const row of topProductsRaw) {
    const key = String(row.productId);
    const returned = returnedByProductId.get(key) || { quantity: 0, refundMinor: 0 };
    const netQty = Number(row.quantity ?? 0) - returned.quantity;
    if (netQty <= 0) {
      continue;
    }
    const netRevenueMinor = Math.max(
      0,
      toMinorUnitsSigned(row.revenue ?? '0.00') - returned.refundMinor
    );
    netProducts.push({
      productId: key,
      name: row.name,
      quantity: netQty,
      revenue: fromMinorUnitsSigned(netRevenueMinor),
    });
  }

  netProducts.sort((a, b) => {
    if (b.quantity !== a.quantity) {
      return b.quantity - a.quantity;
    }
    return toMinorUnitsSigned(b.revenue) - toMinorUnitsSigned(a.revenue);
  });

  const topProducts = netProducts.slice(0, 5);

  // Fetch inventory counts and active categories
  const stockCounts = await fetchInventoryCounts();
  const categoryCounts = await fetchActiveCategoriesCount();

  const activeProducts = Number(stockCounts?.products ?? 0);
  const activeCategories = Number(categoryCounts?.count ?? 0);
  const totalUnits = Number(stockCounts?.units ?? 0);
  const lowStockCount = Number(stockCounts?.lowStock ?? 0);

  // Stock value is restricted strictly to administrators
  let stockValue = null;
  if (user.role === 'admin') {
    const valuation = await fetchTotalStockValue();
    stockValue = valuation?.value ?? '0.00';
  }

  const inventorySummary = {
    activeProducts,
    activeCategories,
    units: totalUnits,
    lowStockCount,
  };

  if (stockValue !== null) {
    inventorySummary.stockValue = stockValue;
  }

  return {
    today: {
      date: todayDateString,
      total: todayTotal,
      count: todayCount,
    },
    last7Days: sevenDays,
    topProducts,
    inventory: inventorySummary,
    timeZone,
  };
}

/**
 * Generates an analytical sales report aggregated by day, product, category, user, or payment method,
 * attributing refunds to `returned_at`, alongside voided sales and returns listings.
 *
 * @param {Object} filters - Validated filter parameters from salesReportSchema.
 * @returns {Promise<Object>} Aggregated grouping rows, return entries, and voided sales entries.
 */
export async function salesReport(filters) {
  const timeZone = await findStoreTimeZone();

  const [salesResult, returnsResult, voided, returnsList] = await Promise.all([
    fetchSalesReportGroups(filters, timeZone),
    fetchSalesReportReturnGroups(filters, timeZone),
    fetchVoidedSales(filters, timeZone),
    fetchSalesReportReturns(filters, timeZone),
  ]);

  const { selectedKey, groups } = salesResult;
  const mergedByKey = new Map();

  for (const row of groups) {
    const groupKey = row[selectedKey];
    mergedByKey.set(groupKey, {
      key: groupKey,
      quantity: Number(row.quantity ?? 0),
      subtotalMinor: toMinorUnitsSigned(row.subtotal),
      discountMinor: toMinorUnitsSigned(row.discount),
      grossTotalMinor: toMinorUnitsSigned(row.total),
      refundMinor: 0,
    });
  }

  for (const returnRow of returnsResult.groups) {
    const groupKey = returnRow[selectedKey];
    const entry = mergedByKey.get(groupKey) || {
      key: groupKey,
      quantity: 0,
      subtotalMinor: 0,
      discountMinor: 0,
      grossTotalMinor: 0,
      refundMinor: 0,
    };

    entry.quantity -= Number(returnRow.quantity ?? 0);
    entry.refundMinor += toMinorUnitsSigned(returnRow.refunds);
    mergedByKey.set(groupKey, entry);
  }

  const formattedGroups = Array.from(mergedByKey.values())
    .sort((a, b) => String(a.key).localeCompare(String(b.key)))
    .map((entry) => ({
      key: entry.key,
      quantity: entry.quantity,
      subtotal: fromMinorUnitsSigned(entry.subtotalMinor),
      discount: fromMinorUnitsSigned(entry.discountMinor),
      refunds: fromMinorUnitsSigned(entry.refundMinor),
      total: fromMinorUnitsSigned(entry.grossTotalMinor - entry.refundMinor),
    }));

  return {
    group: filters.group,
    groups: formattedGroups,
    voided,
    returns: returnsList,
  };
}

/**
 * Generates an analytical inventory report containing current stock balances,
 * historical ledger movements, and inventory valuation for Admin users.
 *
 * @param {Object} user - The authenticated user requesting the report.
 * @param {Object} filters - Validated inventory report filters.
 * @returns {Promise<Object>} Current product stock levels and ledger movement history.
 */
export async function inventoryReport(user, filters) {
  const timeZone = await findStoreTimeZone();
  const isAdmin = user.role === 'admin';

  // Fetch current active product stock list
  const rawCurrent = await fetchInventoryReportCurrent(filters, isAdmin);
  const current = rawCurrent.map((row) => ({
    ...row,
    id: String(row.id),
  }));

  // Fetch historical inventory ledger movements
  const movements = await fetchInventoryReportMovements(filters, timeZone);

  // Compute total inventory valuation if requested by an Admin
  let stockValue = null;
  if (isAdmin) {
    const valuation = await fetchTotalStockValue();
    stockValue = valuation?.value ?? '0.00';
  }

  const reportResult = {
    current,
    movements,
  };

  if (stockValue !== null) {
    reportResult.stockValue = stockValue;
  }

  return reportResult;
}

/**
 * Generates a warranty operations report showing claims count by status,
 * supplier claim breakdowns, and overdue supplier return tracking.
 *
 * @returns {Promise<Object>} Warranty claim metrics, overdue items, and supplier summaries.
 */
export async function warrantyReport() {
  const timeZone = await findStoreTimeZone();
  const today = await fetchStoreDateToday(timeZone);

  // Retrieve counts grouped by lifecycle status
  const rawStatuses = await fetchWarrantyStatusCounts();
  const statuses = rawStatuses.map((row) => ({
    status: row.status,
    count: Number(row.count),
  }));

  // Retrieve claims with suppliers exceeding their expected return date
  const rawOverdue = await fetchOverdueClaims(today);
  const overdue = rawOverdue.map((row) => {
    let dateString;
    if (row.expected_return_date instanceof Date) {
      dateString = row.expected_return_date.toISOString().slice(0, 10);
    } else {
      dateString = String(row.expected_return_date).slice(0, 10);
    }

    const todayMillis = new Date(`${today}T00:00:00Z`).getTime();
    const expectedMillis = new Date(`${dateString}T00:00:00Z`).getTime();
    const diffMillis = todayMillis - expectedMillis;
    const daysOverdue = Math.floor(diffMillis / 86400000);

    return {
      ...row,
      id: String(row.id),
      daysOverdue,
    };
  });

  // Retrieve claims count aggregated by supplier
  const rawBySupplier = await fetchClaimsBySupplier();
  const bySupplier = rawBySupplier.map((row) => ({
    ...row,
    supplier_id: String(row.supplier_id),
    count: Number(row.count),
  }));

  return {
    today,
    statuses,
    overdue,
    bySupplier,
  };
}
