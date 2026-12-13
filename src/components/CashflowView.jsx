import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Wallet, CreditCard, Calendar, ArrowLeftRight, ArrowUpDown } from 'lucide-react';
import { fmtMoney } from '../utils/format';

export default function CashflowView({ data, unit, privacy }) {
  const { latest, bankAccounts, debtItems } = data;
  const [debtSortBy, setDebtSortBy] = useState('amount');
  const [debtSortDir, setDebtSortDir] = useState('desc');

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
        </div>
      </div>
    </div>
  );
}
