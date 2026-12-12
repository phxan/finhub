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
