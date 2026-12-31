import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  ReferenceLine,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Wallet, CreditCard, Calendar, ArrowLeftRight, ArrowUpDown, TrendingDown, ShieldCheck, Coins } from 'lucide-react';
import { fmtMoney } from '../utils/format';

export default function CashflowView({ data, unit, privacy }) {
  const {
    latest,
    bankAccounts,
    debtItems,
    futureExpenses,
    loanSchedule,
    dcaReserve,
    dividendCalendar,
    bills,
    upcomingLedgerEvents,
    managedFunds,
  } = data;
  const [debtSortBy, setDebtSortBy] = useState('amount');
  const [debtSortDir, setDebtSortDir] = useState('desc');
  const [rateHikeBps, setRateHikeBps] = useState(0); // 0, 25 (1碼), 50 (2碼), 100 (4碼), 150 (6碼)
  const [show30dDetail, setShow30dDetail] = useState(false);

  // 30-Day Unified Cashflow Forecast (All 13 Bank Ledgers + Dividend Pay + Bills + Cathay DCA + Managed Funds)
  const cashflow30D = useMemo(() => {
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = [];
    const map = {};
    for (let i = 0; i < 30; i++) {
      const dt = new Date(todayMid.getTime() + i * 86400000);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const rec = {
        date: iso,
        label: iso.slice(5),
        inflow: 0,
        outflow: 0,
        net: 0,
        items: [],
        _ledgerKeys: new Set(),
      };
      days.push(rec);
      map[iso] = rec;
    }

    // 1. All 13 bank accounts' upcoming 30-day scheduled entries (交割款、TISA、房信貸、信用卡、預約配息等)
    // Exclude pure internal transfers between own bank accounts so net cashflow isn't inflated
    const INTERNAL_TRANSFER_RE = /^(中國信託|群益證券|群益一戶通|國泰世華|LINE\s*BANK|台新\s*Richart|Richart|RICHAT|永豐大戶|台北富邦|聯邦銀行|日盛銀行|台新銀行|台灣銀行|彰化銀行|中華郵局|中華郵政|口袋帳戶|元大證金)$/i;
    const hasCathayDca = { v: false };
    (upcomingLedgerEvents || []).forEach((ev) => {
      const iso = String(ev.date || '').slice(0, 10);
      const bucket = map[iso];
      if (!bucket || !ev.amount) return;
      const titleClean = String(ev.title || '').trim();
      if (INTERNAL_TRANSFER_RE.test(titleClean)) return;
      const amt = Math.round(ev.amount);
      if (ev.accountId === 'cathay' && /定期定額|定扣/.test(titleClean)) hasCathayDca.v = true;
      if (ev.type === 'deposit') {
        bucket.inflow += amt;
        bucket.items.push(`+[${ev.accountName}] ${titleClean} $${amt.toLocaleString()}`);
      } else {
        bucket.outflow += amt;
        bucket.items.push(`-[${ev.accountName}] ${titleClean} $${amt.toLocaleString()}`);
      }
      bucket._ledgerKeys.add(`${ev.type}:${amt}`);
      // Store stock code if present for dividend dedup
      const codeM = titleClean.match(/\b(00\d{2,4}[A-Z]?|\d{4})\b/);
      if (codeM) bucket._ledgerKeys.add(`code:${codeM[1]}`);
    });

    // 2. Expected dividend payouts (deduplicated against ledger entries on same day)
    (dividendCalendar?.payEvents || []).forEach((ev) => {
      const iso = String(ev.date || '').slice(0, 10);
      const bucket = map[iso];
      if (!bucket || !(ev.amount > 0)) return;
      const amt = Math.round(ev.amount);
      const code = String(ev.code || '').trim();
      if ((code && bucket._ledgerKeys.has(`code:${code}`)) || bucket._ledgerKeys.has(`deposit:${amt}`)) return;
      bucket.inflow += amt;
      bucket.items.push(`+[配息預估] ${code} ${ev.name || ''} $${amt.toLocaleString()}`);
      bucket._ledgerKeys.add(`deposit:${amt}`);
    });

    // 3. Known upcoming bills from 財務總控台（新）
    // Deduplicate against bank ledger withdrawals within ±7 days (handles holiday/weekend debit shifts like 1/1 -> 1/4 or 12/20 -> 12/21!)
    const ledgerWithdrawals = (upcomingLedgerEvents || [])
      .filter((ev) => ev.type === 'withdraw' && ev.amount > 0 && ev.date)
      .map((ev) => ({
        ms: new Date(`${String(ev.date).slice(0, 10)}T00:00:00`).getTime(),
        amt: Math.round(ev.amount),
        title: String(ev.title || '').replace(/\s+/g, ''),
      }));

    (bills?.items || []).forEach((b) => {
      const iso = String(b.payDate || b.dueDate || '').slice(0, 10);
      const bucket = map[iso];
      if (!bucket || !(b.amount > 0)) return;
      const amt = Math.round(b.amount);
      if (bucket._ledgerKeys.has(`withdraw:${amt}`)) return;
      const bMs = new Date(`${iso}T00:00:00`).getTime();
      const bTitle = String(b.title || '').replace(/\s+/g, '');
      const hasNearbyLedger = ledgerWithdrawals.some((lw) => {
        if (Math.abs(lw.ms - bMs) > 7 * 86400000) return false;
        if (lw.amt === amt) return true;
        if (bTitle && lw.title && (lw.title.includes(bTitle) || bTitle.includes(lw.title))) return true;
        if (bTitle.includes('增貸') && lw.title.includes('增貸')) return true;
        if (bTitle.includes('房貸') && !bTitle.includes('增貸') && lw.title.includes('原貸')) return true;
        return false;
      });
      if (hasNearbyLedger) return;
      bucket.outflow += amt;
      bucket.items.push(`-[帳單] ${b.title} $${amt.toLocaleString()}`);
      bucket._ledgerKeys.add(`withdraw:${amt}`);
    });

    // 4. Cathay regular DCA (monthly 10th) if not already recorded in Cathay ledger
    if (!hasCathayDca.v && dcaReserve?.monthlyBudget > 0) {
      const dcaAmt = Math.round(dcaReserve.monthlyBudget);
      days.forEach((bucket) => {
        if (bucket.date.endsWith('-10')) {
          bucket.outflow += dcaAmt;
          bucket.items.push(`-[國泰世華] 定期定額預估 (每月10日) $${dcaAmt.toLocaleString()}`);
        }
      });
    }

    // 5. Parents' Managed Funds Payouts (02/01 2%保底、05/01、11/01 半年分潤) if within 30 days
    if (managedFunds?.members) {
      const momP = managedFunds.members.mom?.principal || 0;
      const dadP = managedFunds.members.dad?.principal || 0;
      const effYield = ((latest.portfolioYield || 6.82) * 0.85) / 100;
      const ceil100 = (n) => (n > 0 ? Math.ceil(n / 100) * 100 : 0);
      days.forEach((bucket) => {
        const md = bucket.date.slice(5);
        if (md === '02-01') {
          const momAmt = ceil100(momP * 0.02);
          const dadAmt = ceil100(dadP * 0.02);
          if (momAmt > 0 && !bucket._ledgerKeys.has(`withdraw:${momAmt}`)) {
            bucket.outflow += momAmt;
            bucket.items.push(`-[台灣銀行] 媽媽 2% 保底分潤預估 $${momAmt.toLocaleString()}`);
          }
          if (dadAmt > 0 && !bucket._ledgerKeys.has(`withdraw:${dadAmt}`)) {
            bucket.outflow += dadAmt;
            bucket.items.push(`-[LINE BANK] 爸爸 2% 保底分潤預估 $${dadAmt.toLocaleString()}`);
          }
        } else if (md === '05-01' || md === '11-01') {
          const halfExtra = Math.max(0, effYield - 0.02) / 2;
          const momAmt = ceil100(momP * halfExtra);
          const dadAmt = ceil100(dadP * halfExtra);
          if (momAmt > 0 && !bucket._ledgerKeys.has(`withdraw:${momAmt}`)) {
            bucket.outflow += momAmt;
            bucket.items.push(`-[台灣銀行] 媽媽半年分潤預估 $${momAmt.toLocaleString()}`);
          }
          if (dadAmt > 0 && !bucket._ledgerKeys.has(`withdraw:${dadAmt}`)) {
            bucket.outflow += dadAmt;
            bucket.items.push(`-[LINE BANK] 爸爸半年分潤預估 $${dadAmt.toLocaleString()}`);
          }
        }
      });
    }

    let totalIn = 0;
    let totalOut = 0;
    let tightestDay = null;
    days.forEach((d) => {
      d.net = d.inflow - d.outflow;
      totalIn += d.inflow;
      totalOut += d.outflow;
      if (d.outflow > 0 && (!tightestDay || d.outflow > tightestDay.outflow)) {
        tightestDay = d;
      }
    });

    return { days, totalIn, totalOut, net30: totalIn - totalOut, tightestDay };
  }, [dividendCalendar, bills, upcomingLedgerEvents, dcaReserve, managedFunds, latest.portfolioYield]);

  const toggleDebtSort = (field) => {
    if (debtSortBy === field) setDebtSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setDebtSortBy(field);
      setDebtSortDir('desc');
    }
  };

  const exDivData = (latest.exDividendByMonth || []).map((amount, idx) => ({
    month: `${idx + 1}月`,
    amount,
  }));
  const annualExDiv = exDivData.reduce((s, d) => s + d.amount, 0);

  const expenseData = Object.entries(latest.fixedExpenses || {})
    .map(([name, amount]) => ({ name, amount }))
    .filter((d) => d.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const totalBankCash = bankAccounts.reduce((s, b) => s + b.balance, 0);
  const cashToStockPct = latest.stocks > 0 ? ((latest.cash || totalBankCash) / latest.stocks) * 100 : 0;
  const totalDebt = debtItems.reduce((s, d) => s + d.amount, 0);
  const monthlyDisposable = Math.round((latest.monthlyDividend || 0) - (latest.monthlyExpense || 0));
  const withSalarySurplus = monthlyDisposable + 42000;
  const portfolioYield = latest.portfolioYield || 6.82;
  const computedDebts = useMemo(() => {
    const list = debtItems.map((d) => ({
      ...d,
      monthlyArbitrage: Math.round((d.amount * ((portfolioYield - d.rate) / 100)) / 12),
    }));
    list.sort((a, b) => {
      if (debtSortBy === 'name') {
        return debtSortDir === 'desc' ? b.name.localeCompare(a.name, 'zh-Hant') : a.name.localeCompare(b.name, 'zh-Hant');
      }
      const diff = (a[debtSortBy] ?? 0) - (b[debtSortBy] ?? 0);
      return debtSortDir === 'desc' ? -diff : diff;
    });
    return list;
  }, [debtItems, portfolioYield, debtSortBy, debtSortDir]);
  const totalMonthlyArb = computedDebts.reduce((s, d) => s + d.monthlyArbitrage, 0);

  // Rate Hike Sensitivity (only bank/broker floating-rate debt: 房貸 + 質押 + 信貸, excluding 代操)
  const floatingDebts = useMemo(
    () => debtItems.filter((d) => d.category !== '代操'),
    [debtItems]
  );
  const floatingDebtTotal = floatingDebts.reduce((s, d) => s + d.amount, 0);
  const rateHikePct = rateHikeBps / 100; // e.g., 25 bps -> 0.25%
  const extraMonthlyInterest = Math.round((floatingDebtTotal * (rateHikePct / 100)) / 12);
  const extraAnnualInterest = extraMonthlyInterest * 12;
  const stressedMonthlyArb = totalMonthlyArb - extraMonthlyInterest;
  const stressedWithSalary = withSalarySurplus - extraMonthlyInterest;
  const stressedAvgRate = totalDebt > 0
    ? +((latest.avgLoanRate * totalDebt + rateHikePct * floatingDebtTotal) / totalDebt).toFixed(2)
    : latest.avgLoanRate;

  return (
    <div className="space-y-4">
      {/* Top 4 Cashflow Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>預估月配息 (核心+其他)</div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--up)' }}>
            {fmtMoney(latest.monthlyDividend, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            年除息合計 {fmtMoney(annualExDiv, { unit, privacy })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>月固定支出</div>
          <div className="text-2xl font-extrabold num-mono mt-1">
            {fmtMoney(latest.monthlyExpense, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            現金可支撐 {latest.safetyMonths.toFixed(1)} 個月
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>純股息月現金流盈餘</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: monthlyDisposable >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(monthlyDisposable, { unit: 'full', privacy, signed: true })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {monthlyDisposable >= 0
              ? '純股息已覆蓋月固定支出'
              : `加薪資 4.2 萬後結餘 ${fmtMoney(withSalarySurplus, { unit: 'full', privacy, signed: true })}`}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>平均借貸月套利 (全戶殖利率推估)</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: totalMonthlyArb >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(totalMonthlyArb, { unit: 'full', privacy, signed: true })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            全戶殖利率 {portfolioYield.toFixed(2)}% − 借貸 {latest.avgLoanRate.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* 30-Day Unified Cashflow Schedule (Dividend Inflow vs Known Bills Outflow) */}
      {(cashflow30D.totalIn > 0 || cashflow30D.totalOut > 0) && (
        <div className="fin-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                未來 30 天全戶現金流調度預報（全帳戶預約＋定扣＋分潤＋帳單＋配息）
              </div>
              <div className="text-[11px] mt-0.5 num-mono" style={{ color: 'var(--text-muted)' }}>
                預計入帳 <b style={{ color: 'var(--up)' }}>{fmtMoney(cashflow30D.totalIn, { unit: 'full', privacy })}</b>
                {' · '}預計支出 <b style={{ color: 'var(--down)' }}>{fmtMoney(cashflow30D.totalOut, { unit: 'full', privacy })}</b>
                {' · '}30 日淨差額{' '}
                <b style={{ color: cashflow30D.net30 >= 0 ? 'var(--up)' : 'var(--down)' }}>
                  {fmtMoney(cashflow30D.net30, { unit: 'full', privacy, signed: true })}
                </b>
                {cashflow30D.tightestDay && (
                  <span>
                    {' · '}最大單日支出 {cashflow30D.tightestDay.label}（{fmtMoney(cashflow30D.tightestDay.outflow, { unit: 'full', privacy })}）
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--up)' }} />
                入帳
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--down)' }} />
                支出
              </span>
              <button
                onClick={() => setShow30dDetail((v) => !v)}
                className="px-2 py-0.5 rounded-lg font-semibold border transition hover:opacity-90"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {show30dDetail ? '收合明細' : '展開明細'}
              </button>
            </div>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflow30D.days} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} minTickGap={16} />
                <YAxis
                  tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                  tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)}
                  width={44}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const row = payload[0]?.payload;
                    if (!row) return null;
                    return (
                      <div
                        className="rounded-xl p-3 text-xs shadow-xl border space-y-1 max-w-xs"
                        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      >
                        <div className="font-bold num-mono pb-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                          {row.date}
                        </div>
                        <div className="num-mono flex justify-between gap-4">
                          <span style={{ color: 'var(--up)' }}>預計入帳</span>
                          <b>{fmtMoney(row.inflow, { unit: 'full', privacy })}</b>
                        </div>
                        <div className="num-mono flex justify-between gap-4">
                          <span style={{ color: 'var(--down)' }}>預計支出</span>
                          <b>{fmtMoney(row.outflow, { unit: 'full', privacy })}</b>
                        </div>
                        {row.items.length > 0 && (
                          <div className="pt-1 border-t text-[10px] space-y-0.5" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                            {row.items.slice(0, 6).map((it, idx) => (
                              <div key={idx}>{it}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar dataKey="inflow" name="入帳" fill="var(--up)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="outflow" name="支出" fill="var(--down)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {show30dDetail && (() => {
            const activeDays = cashflow30D.days.filter((d) => d.items.length > 0);
            const mid = Math.ceil(activeDays.length / 2);
            const leftCol = activeDays.slice(0, mid);
            const rightCol = activeDays.slice(mid);
            const renderDayCard = (d) => (
              <div key={d.date} className="rounded-lg px-2.5 py-1.5" style={{ background: 'var(--bg-elevated)' }}>
                <div className="font-bold num-mono flex items-center justify-between mb-0.5">
                  <span>{d.date}</span>
                  <span>
                    {d.inflow > 0 && <span style={{ color: 'var(--up)' }}>+{fmtMoney(d.inflow, { unit: 'full', privacy })} </span>}
                    {d.outflow > 0 && <span style={{ color: 'var(--down)' }}>-{fmtMoney(d.outflow, { unit: 'full', privacy })}</span>}
                  </span>
                </div>
                <div className="space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {d.items.map((it, idx) => (
                    <div key={idx} className="truncate">{it}</div>
                  ))}
                </div>
              </div>
            );
            return (
              <div className="mt-3 pt-3 border-t grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] max-h-64 overflow-y-auto items-start" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="space-y-1.5">{leftCol.map(renderDayCard)}</div>
                {rightCol.length > 0 && <div className="space-y-1.5">{rightCol.map(renderDayCard)}</div>}
              </div>
            );
          })()}
        </div>
      )}

      {/* Charts Row: 1-12M Ex-Dividend + Monthly Fixed Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="fin-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Calendar className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              1–12 月預估除息日曆
            </div>
            <span className="text-xs num-mono" style={{ color: 'var(--text-secondary)' }}>
              月均 {fmtMoney(Math.round(annualExDiv / 12), { unit: 'full', privacy })}
            </span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={exDivData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)} width={46} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)' }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                  labelStyle={{ color: 'var(--text-secondary)' }}
                  formatter={(v) => [fmtMoney(v, { unit: 'full', privacy }), '預估除息']}
                />
                <Bar dataKey="amount" fill="var(--up)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <CreditCard className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              每月固定支出結構
            </div>
            <span className="text-xs num-mono" style={{ color: 'var(--text-secondary)' }}>
              合計 {fmtMoney(expenseData.reduce((s, d) => s + d.amount, 0), { unit: 'full', privacy })}
            </span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={expenseData.slice(0, 8)} layout="vertical" margin={{ left: 16, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} width={76} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)' }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                  labelStyle={{ color: 'var(--text-secondary)' }}
                  formatter={(v) => [fmtMoney(v, { unit: 'full', privacy }), '月支出']}
                />
                <Bar dataKey="amount" fill="var(--accent)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Tables: Bank Cash Accounts + Debt & Arbitrage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="fin-card rounded-2xl p-4 lg:col-span-5">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Wallet className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              銀行現金水位明細
            </div>
            <div className="flex items-center gap-2">
              <span
                className="text-[11px] num-mono px-2 py-0.5 rounded-md font-semibold"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                現金 / 股票 {cashToStockPct.toFixed(1)}%
              </span>
              <span className="text-xs font-bold num-mono">{fmtMoney(totalBankCash, { unit, privacy })}</span>
            </div>
          </div>
          <div className="space-y-2">
            {bankAccounts.map((b) => {
              const pct = totalBankCash > 0 ? (b.balance / totalBankCash) * 100 : 0;
              return (
                <div key={b.name} className="text-xs">
                  <div className="flex justify-between mb-1">
                    <span style={{ color: 'var(--text-secondary)' }}>{b.name}</span>
                    <span className="num-mono font-semibold">
                      {fmtMoney(b.balance, { unit: 'full', privacy })} <span style={{ color: 'var(--text-muted)' }}>({pct.toFixed(1)}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.max(1, pct)}%`, background: 'var(--accent-2)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4 lg:col-span-7 overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <ArrowLeftRight className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              負債利率與每月套利明細
            </div>
            <span className="text-xs font-bold num-mono" style={{ color: 'var(--up)' }}>
              月套利合計 {fmtMoney(totalMonthlyArb, { unit: 'full', privacy, signed: true })}
            </span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                <th className="py-2 text-left cursor-pointer hover:text-white select-none" onClick={() => toggleDebtSort('name')}>
                  項目 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                </th>
                <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleDebtSort('amount')}>
                  餘額 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                </th>
                <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleDebtSort('rate')}>
                  利率 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                </th>
                <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleDebtSort('monthlyPayment')}>
                  月付金 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                </th>
                <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleDebtSort('monthlyArbitrage')}>
                  預估月套利 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {computedDebts.map((d) => (
                <tr key={d.name}>
                  <td className="py-2">
                    <span className="px-1.5 py-0.5 rounded text-[10px] mr-1.5" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                      {d.category}
                    </span>
                    <span className="font-medium">{d.name}</span>
                  </td>
                  <td className="py-2 text-right num-mono">{fmtMoney(d.amount, { unit, privacy })}</td>
                  <td className="py-2 text-right num-mono">{d.rate.toFixed(2)}%</td>
                  <td className="py-2 text-right num-mono">{fmtMoney(d.monthlyPayment, { unit: 'full', privacy })}</td>
                  <td className="py-2 text-right num-mono font-bold" style={{ color: d.monthlyArbitrage >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    {fmtMoney(d.monthlyArbitrage, { unit: 'full', privacy, signed: true })}
                  </td>
                </tr>
              ))}
              <tr className="font-bold" style={{ background: 'var(--bg-elevated)' }}>
                <td className="py-2 px-1">合計</td>
                <td className="py-2 text-right num-mono">{fmtMoney(totalDebt, { unit, privacy })}</td>
                <td className="py-2 text-right num-mono">{latest.avgLoanRate.toFixed(2)}%</td>
                <td className="py-2 text-right num-mono">
                  {fmtMoney(debtItems.reduce((s, d) => s + d.monthlyPayment, 0), { unit: 'full', privacy })}
                </td>
                <td className="py-2 text-right num-mono" style={{ color: 'var(--up)' }}>
                  {fmtMoney(totalMonthlyArb, { unit: 'full', privacy, signed: true })}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Rate Hike Sensitivity Stress Test */}
          <div className="mt-4 pt-3.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <span style={{ color: 'var(--warn)' }}>⚡</span>
                央行升息敏感度試算
                <span className="font-normal text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  (僅計浮動債務 {fmtMoney(floatingDebtTotal, { unit, privacy })}，不含代操)
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {[
                  { bps: 0, label: '現行' },
                  { bps: 25, label: '+1碼' },
                  { bps: 50, label: '+2碼' },
                  { bps: 100, label: '+4碼' },
                  { bps: 150, label: '+6碼' },
                ].map((opt) => (
                  <button
                    key={opt.bps}
                    onClick={() => setRateHikeBps(opt.bps)}
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold num-mono transition"
                    style={{
                      background: rateHikeBps === opt.bps ? 'var(--accent)' : 'var(--bg-elevated)',
                      color: rateHikeBps === opt.bps ? '#fff' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>模擬升息幅度</div>
                <div className="font-bold num-mono mt-0.5" style={{ color: rateHikeBps > 0 ? 'var(--warn)' : 'var(--text-primary)' }}>
                  +{rateHikePct.toFixed(2)}%
                </div>
                <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                  均利 {stressedAvgRate.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>新增利息支出</div>
                <div className="font-bold num-mono mt-0.5" style={{ color: extraMonthlyInterest > 0 ? 'var(--down)' : 'var(--text-primary)' }}>
                  {extraMonthlyInterest > 0 ? `-${fmtMoney(extraMonthlyInterest, { unit: 'full', privacy })}` : '$0'}/月
                </div>
                <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                  年增 {fmtMoney(extraAnnualInterest, { unit, privacy })}
                </div>
              </div>
              <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>升息後預估月套利</div>
                <div className="font-bold num-mono mt-0.5" style={{ color: stressedMonthlyArb >= 0 ? 'var(--up)' : 'var(--down)' }}>
                  {fmtMoney(stressedMonthlyArb, { unit: 'full', privacy, signed: true })}
                </div>
                <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                  原 {fmtMoney(totalMonthlyArb, { unit: 'full', privacy, signed: true })}
                </div>
              </div>
              <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>加薪資 4.2萬後結餘</div>
                <div className="font-bold num-mono mt-0.5" style={{ color: stressedWithSalary >= 0 ? 'var(--up)' : 'var(--down)' }}>
                  {fmtMoney(stressedWithSalary, { unit: 'full', privacy, signed: true })}
                </div>
                <div className="text-[10px]" style={{ color: stressedWithSalary >= 0 ? 'var(--text-muted)' : 'var(--down)' }}>
                  {stressedWithSalary >= 0 ? '仍維持正現金流' : '⚠️ 現金流轉負'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Module 1: DCA Ammo Reserve Radar */}
      {dcaReserve && (
        <div className="fin-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Coins className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              定期定額彈藥庫存雷達
            </div>
            <div className="flex items-center gap-2 text-xs num-mono">
              <span style={{ color: 'var(--text-secondary)' }}>
                月定扣 {fmtMoney(dcaReserve.monthlyBudget, { unit: 'full', privacy })}
              </span>
              <span
                className="px-2 py-0.5 rounded-md font-bold"
                style={{
                  background: dcaReserve.monthsCovered < 3 ? 'var(--down-bg)' : 'var(--accent-soft)',
                  color: dcaReserve.monthsCovered < 3 ? 'var(--down)' : 'var(--accent)',
                }}
              >
                可支撐 {dcaReserve.monthsCovered.toFixed(1)} 個月
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
            <div className="lg:col-span-4 rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>國泰世華定扣專戶餘額</div>
              <div className="text-xl font-extrabold num-mono mt-0.5">
                {fmtMoney(dcaReserve.totalReserve, { unit, privacy })}
              </div>
              <div className="text-[11px] mt-2" style={{ color: 'var(--text-muted)' }}>
                僅採計國泰證券扣款帳戶資金
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="text-[11px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                扣款中標的 ({(dcaReserve.items || []).length} 檔)
              </div>
              <div className="flex flex-wrap gap-2">
                {(dcaReserve.items || []).map((it) => (
                  <div
                    key={it.code}
                    className="rounded-xl px-2.5 py-1.5 text-xs border flex items-center gap-2"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="num-mono font-bold" style={{ color: 'var(--accent)' }}>{it.code}</span>
                    <span className="truncate max-w-[96px]" style={{ color: 'var(--text-secondary)' }}>{it.name}</span>
                    <span className="num-mono font-semibold">{fmtMoney(it.monthlyAmount, { unit: 'full', privacy })}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Module 2: Future Monthly Expense Step Curve & Pressure Transitions */}
      {futureExpenses && futureExpenses.yearly?.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="fin-card rounded-2xl p-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <TrendingDown className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  未來月支出壓力階梯 ({futureExpenses.yearly[0].year}–{futureExpenses.yearly[futureExpenses.yearly.length - 1].year})
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  動態讀取「固定支出」合計欄，增刪項目自動同步
                </p>
              </div>
              <span className="text-xs num-mono" style={{ color: 'var(--warn)' }}>
                壓力峰值 {fmtMoney(futureExpenses.peakMonthly, { unit: 'full', privacy })} ({futureExpenses.peakYm})
              </span>
            </div>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={futureExpenses.yearly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--warn)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--warn)" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={({ x, y, payload }) => {
                      const row = futureExpenses.yearly.find((r) => r.year === payload.value);
                      return (
                        <g transform={`translate(${x},${y})`}>
                          <text x={0} y={0} dy={12} textAnchor="middle" fill="var(--text-secondary)" fontSize={10}>
                            {payload.value}
                          </text>
                          {row?.age > 0 && (
                            <text x={0} y={0} dy={24} textAnchor="middle" fill="var(--text-muted)" fontSize={9}>
                              {row.age}歲
                            </text>
                          )}
                        </g>
                      );
                    }}
                    height={36}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={['dataMin - 15000', 'dataMax + 10000']}
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${(v / 10000).toFixed(1)}萬`}
                    width={48}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div
                          className="rounded-xl px-3 py-2 text-xs shadow-xl border"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <div className="font-bold mb-1">
                            {d.year} 年 {d.age > 0 ? `(${d.age} 歲)` : ''}
                          </div>
                          <div className="num-mono">
                            月固定支出：<span className="font-bold" style={{ color: 'var(--warn)' }}>{fmtMoney(d.monthlyExpense, { unit: 'full', privacy })}</span>
                          </div>
                          <div className="num-mono text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            對照目前月配息：{fmtMoney((latest.monthlyDividend || 0) - d.monthlyExpense, { unit: 'full', privacy, signed: true })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  {latest.monthlyDividend > 0 && (
                    <ReferenceLine
                      y={latest.monthlyDividend}
                      stroke="var(--up)"
                      strokeDasharray="4 4"
                      label={{
                        value: `目前月息 ${(latest.monthlyDividend / 10000).toFixed(1)}萬`,
                        position: 'insideBottomRight',
                        fill: 'var(--up)',
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Area
                    type="stepAfter"
                    dataKey="monthlyExpense"
                    stroke="var(--warn)"
                    strokeWidth={2.5}
                    fill="url(#expGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="fin-card rounded-2xl p-4 lg:col-span-5 flex flex-col">
            <div className="text-sm font-bold mb-3">未來支出關鍵轉折點</div>
            <div className="space-y-2.5 overflow-y-auto max-h-[245px] pr-1">
              {(futureExpenses.transitions || []).map((t) => {
                const isRelief = t.delta < 0;
                return (
                  <div
                    key={t.ym}
                    className="rounded-xl p-2.5 border text-xs"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="num-mono font-bold">
                        {t.ym} {t.age > 0 ? <span className="font-normal" style={{ color: 'var(--text-muted)' }}>({t.age}歲)</span> : null}
                      </span>
                      <span
                        className="num-mono font-bold px-1.5 py-0.5 rounded text-[11px]"
                        style={{
                          background: isRelief ? 'var(--up-bg)' : 'var(--down-bg)',
                          color: isRelief ? 'var(--up)' : 'var(--down)',
                        }}
                      >
                        {fmtMoney(t.delta, { unit: 'full', privacy, signed: true })}/月
                      </span>
                    </div>
                    <div className="text-[11px] num-mono mt-1" style={{ color: 'var(--text-secondary)' }}>
                      {fmtMoney(t.prevTotal, { unit: 'full', privacy })} → <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{fmtMoney(t.nextTotal, { unit: 'full', privacy })}</span>
                    </div>
                    {t.drivers?.length > 0 && (
                      <div className="text-[11px] mt-1 flex flex-wrap gap-1.5" style={{ color: 'var(--text-muted)' }}>
                        {t.drivers.map((dr) => (
                          <span key={dr.name}>
                            • {dr.name} ({dr.delta > 0 ? '+' : ''}{dr.delta.toLocaleString()})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Module 3: Loan Repayment Progress & Debt Payoff Curve */}
      {loanSchedule && loanSchedule.loans?.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="fin-card rounded-2xl p-4 lg:col-span-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                房貸 & 信貸清償倒數進度
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>來源：理財表「貸」</span>
            </div>
            <div className="space-y-3">
              {loanSchedule.loans.map((l) => {
                const remY = Math.floor(l.remainingMonths / 12);
                const remM = l.remainingMonths % 12;
                const remText = remY > 0 ? `${remY}年${remM}月` : `${remM}個月`;
                return (
                  <div key={l.name} className="rounded-xl p-3 border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                      <div className="flex items-center gap-1.5 font-bold">
                        <span>{l.name}</span>
                        <span className="text-[10px] num-mono font-normal px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
                          {l.currentRate.toFixed(2)}%
                        </span>
                        {l.nextRate > 0 && Math.abs(l.nextRate - l.currentRate) >= 0.005 && (
                          <span
                            className="text-[10px] num-mono font-bold px-1.5 py-0.5 rounded"
                            style={{
                              background: l.nextRate > l.currentRate ? 'var(--warn-bg)' : 'var(--down-bg)',
                              color: l.nextRate > l.currentRate ? 'var(--warn)' : 'var(--down)',
                            }}
                            title={`來源「貸」表 ${l.nextRateYm || '下期'} 起利率調整為 ${l.nextRate.toFixed(2)}%`}
                          >
                            → {l.nextRateYm ? `${Number(l.nextRateYm.slice(5))}月 ` : '下期 '}
                            {l.nextRate.toFixed(2)}%
                          </span>
                        )}
                        {l.graceRemainingMonths > 0 && (
                          <span className="text-[10px] num-mono font-semibold px-1.5 py-0.5 rounded" style={{ background: 'rgba(245,158,11,0.16)', color: 'var(--warn)' }}>
                            寬限期剩 {l.graceRemainingMonths} 個月
                          </span>
                        )}
                      </div>
                      <span className="num-mono font-bold" style={{ color: 'var(--accent)' }}>
                        已還 {l.paidPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-card)' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(2, l.paidPct))}%`, background: l.category === '信貸' ? '#38bdf8' : 'var(--accent)' }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] num-mono mt-1.5" style={{ color: 'var(--text-muted)' }}>
                      <span>
                        餘額 {fmtMoney(l.currentBalance, { unit, privacy })} / 原貸 {fmtMoney(l.initialPrincipal, { unit, privacy })}
                      </span>
                      <span>
                        剩 {remText}（{l.payoffYm} 畢業）
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="fin-card rounded-2xl p-4 lg:col-span-6 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-bold">房貸＋信貸逐年餘額遞減曲線</div>
              <span className="text-xs num-mono" style={{ color: 'var(--text-secondary)' }}>
                年底餘額推估
              </span>
            </div>
            <div className="flex-1 min-h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={loanSchedule.yearlyBalance || []} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="mortGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.05} />
                    </linearGradient>
                    <linearGradient id="loanGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${Math.round(v / 10000)}萬`}
                    width={50}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div
                          className="rounded-xl px-3 py-2 text-xs shadow-xl border"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <div className="font-bold mb-1">{label} 年底剩餘本金</div>
                          <div className="num-mono">中信房貸：{fmtMoney(d.mortgage, { unit, privacy })}</div>
                          <div className="num-mono">富邦信貸：{fmtMoney(d.personalLoan, { unit, privacy })}</div>
                          <div className="num-mono font-bold mt-1 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}>
                            合計餘額：{fmtMoney(d.total, { unit, privacy })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area type="monotone" dataKey="mortgage" stackId="1" stroke="var(--accent)" fill="url(#mortGrad)" name="中信房貸" />
                  <Area type="monotone" dataKey="personalLoan" stackId="1" stroke="#38bdf8" fill="url(#loanGrad)" name="富邦信貸" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
