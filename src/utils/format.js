export function fmtMoney(val, { unit = 'wan', privacy = false, signed = false, decimals = 1 } = {}) {
  if (privacy) return '****';
  if (val === null || val === undefined || isNaN(val)) return '-';
  const sign = signed ? (val > 0 ? '+' : val < 0 ? '-' : '') : val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (unit === 'wan') {
    if (abs >= 10000) {
      const w = abs / 10000;
      const d = w >= 1000 ? 0 : decimals;
      return `${sign}${w.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d })} 萬`;
    }
    return `${sign}$${Math.round(abs).toLocaleString('zh-TW')}`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('zh-TW')}`;
}

export function fmtExact(val, { privacy = false, signed = false } = {}) {
  return fmtMoney(val, { unit: 'full', privacy, signed });
}

export function fmtPct(val, { signed = false, decimals = 2 } = {}) {
  if (val === null || val === undefined || isNaN(val)) return '-';
  const sign = signed && val > 0 ? '+' : '';
  return `${sign}${Number(val).toFixed(decimals)}%`;
}

export function daysBetween(dateStrA, dateStrB = new Date()) {
  const a = new Date(dateStrA);
  const b = dateStrB instanceof Date ? dateStrB : new Date(dateStrB);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function monthsBetween(fromDate, toDate) {
  const a = new Date(fromDate);
  const b = new Date(toDate);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()));
}

/**
 * Scan all loaded bank ledgers for any account whose running balance will dip below $0
 * within the next `days` days (chronological simulation, catches mid-week overdrafts).
 */
export function detectOverdrafts(ledgersMap, days = 7) {
  if (!ledgersMap) return [];
  const now = new Date();
  const fmtIso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayStr = fmtIso(now);
  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const endStr = fmtIso(endDate);

  const warnings = [];
  Object.values(ledgersMap).forEach((ledger) => {
    if (!ledger || !ledger.account) return;
    let running = Number(ledger.currentBalance || 0);
    const upcoming = (ledger.entries || [])
      .filter((e) => e.date > todayStr && e.date <= endStr && e.amount !== null && e.amount > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    let minBal = running;
    let firstNegDate = '';
    let firstNegTitle = '';

    upcoming.forEach((e) => {
      running += e.type === 'deposit' ? Number(e.amount) : -Number(e.amount);
      if (running < minBal) minBal = running;
      if (running < 0 && !firstNegDate) {
        firstNegDate = e.date;
        firstNegTitle = e.title || '預約扣款';
      }
    });

    if (firstNegDate) {
      warnings.push({
        accountId: ledger.account.id,
        accountName: ledger.account.name,
        firstNegDate,
        firstNegTitle,
        minBalance: Math.round(minBal),
        shortfall: Math.abs(Math.round(minBal)),
      });
    }
  });
  return warnings;
}
