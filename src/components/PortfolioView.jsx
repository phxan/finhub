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
import { Search, ArrowUpDown, Scale, TrendingUp } from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';

export default function PortfolioView({ data, unit, privacy }) {
  const [subTab, setSubTab] = useState('all'); // all | core | rebalance
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('全部');
  const [sortBy, setSortBy] = useState('marketValue');
  const [sortDir, setSortDir] = useState('desc');
  const [coreSortBy, setCoreSortBy] = useState('marketValue');
  const [coreSortDir, setCoreSortDir] = useState('desc');

  const { holdings, stockSummary, allocations } = data;

  const categories = useMemo(() => {
    const set = new Set(holdings.map((h) => h.category));
    return ['全部', ...Array.from(set)];
  }, [holdings]);

  const filteredHoldings = useMemo(() => {
    let list = [...holdings];
    if (catFilter !== '全部') list = list.filter((h) => h.category === catFilter);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter((h) => h.code.toLowerCase().includes(q) || h.name.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      const diff = (a[sortBy] ?? 0) - (b[sortBy] ?? 0);
      return sortDir === 'desc' ? -diff : diff;
    });
    return list;
  }, [holdings, catFilter, query, sortBy, sortDir]);

  const toggleSort = (field) => {
    if (sortBy === field) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  const toggleCoreSort = (field) => {
    if (coreSortBy === field) setCoreSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setCoreSortBy(field);
      setCoreSortDir('desc');
    }
  };

  const coreOnly = useMemo(() => allocations.filter((a) => a.code !== '9999'), [allocations]);
  const sortedCore = useMemo(() => {
    const list = [...coreOnly];
    list.sort((a, b) => {
      if (coreSortBy === 'code') {
        return coreSortDir === 'desc' ? b.code.localeCompare(a.code) : a.code.localeCompare(b.code);
      }
      const diff = (a[coreSortBy] ?? 0) - (b[coreSortBy] ?? 0);
      return coreSortDir === 'desc' ? -diff : diff;
    });
    return list;
  }, [coreOnly, coreSortBy, coreSortDir]);
  const coreTotals = useMemo(() => {
    return coreOnly.reduce(
      (acc, c) => ({
        shares: acc.shares + (c.shares || 0),
        marketValue: acc.marketValue + (c.marketValue || 0),
        pnl: acc.pnl + (c.pnl || 0),
        monthlyCashflow: acc.monthlyCashflow + (c.monthlyCashflow || 0),
      }),
      { shares: 0, marketValue: 0, pnl: 0, monthlyCashflow: 0 }
    );
  }, [coreOnly]);

  const totalInventoryLots = useMemo(() => {
    const sumShares = holdings.reduce((s, h) => s + (h.shares || 0), 0);
    return sumShares / 1000;
  }, [holdings]);

  const tdccInfo = useMemo(() => {
    const totalMv = stockSummary?.totalMarketValue || 0;
    const yuantaAccountMv = data?.pledge?.yuanta?.summary?.accountMv || 0;
    const capitalPledgedMv = data?.pledge?.capital?.summary?.pledgedMv || 0;
    const tdccMv = Math.max(0, totalMv - yuantaAccountMv - capitalPledgedMv);
    const pct = totalMv > 0 ? (tdccMv / totalMv) * 100 : 0;
    return { totalMv, yuantaAccountMv, capitalPledgedMv, tdccMv, pct };
  }, [stockSummary, data?.pledge]);

  const buyList = allocations.filter((a) => a.diffPct > 1.5);
  const trimList = allocations.filter((a) => a.diffPct < -1.5);
  const holdList = allocations.filter((a) => Math.abs(a.diffPct) <= 1.5);

  return (
    <div className="space-y-4">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>今日總損益 ({stockSummary.totalCount} 檔)</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: stockSummary.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(stockSummary.todayPnl, { unit: 'full', privacy, signed: true })}
          </div>
          <div className="text-xs num-mono mt-0.5" style={{ color: stockSummary.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
            {fmtPct(stockSummary.todayPnlPct, { signed: true })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>庫存總市值</div>
          <div className="text-2xl font-extrabold num-mono mt-1">{fmtMoney(stockSummary.totalMarketValue, { unit, privacy })}</div>
          <div className="text-xs num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            總成本 {fmtMoney(stockSummary.totalCost, { unit, privacy })}
          </div>
        </div>
        <div
          className="fin-card rounded-2xl p-4"
          title="集保市值 ＝ 庫存總市值 － 元大證金帳戶總庫存 － 群益證券已質押市值"
        >
          <div className="text-xs flex items-center justify-between gap-1" style={{ color: 'var(--text-secondary)' }}>
            <span>集保市值</span>
            <span className="num-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              佔總市值 {tdccInfo.pct.toFixed(1)}%
            </span>
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: '#38bdf8' }}>
            {fmtMoney(tdccInfo.tdccMv, { unit, privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
            扣元大 {fmtMoney(tdccInfo.yuantaAccountMv, { unit: 'wan', privacy })}・群益押 {fmtMoney(tdccInfo.capitalPledgedMv, { unit: 'wan', privacy })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>累積未實現損益</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: stockSummary.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(stockSummary.totalCumPnl, { unit, privacy, signed: true })}
          </div>
          <div className="text-xs num-mono mt-0.5" style={{ color: stockSummary.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
            報酬率 {fmtPct(stockSummary.totalCumPnlPct, { signed: true })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
            <span>庫存總張數</span>
            <span className="num-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              獲利 {stockSummary.winnersCount} / 虧損 {stockSummary.losersCount}
            </span>
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--accent)' }}>
            {totalInventoryLots.toLocaleString('zh-TW', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
            <span className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>張</span>
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            核心持股 {(coreTotals.shares / 1000).toFixed(1)} 張（佔比 {totalInventoryLots > 0 ? (((coreTotals.shares / 1000) / totalInventoryLots) * 100).toFixed(1) : '0.0'}%）
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
          {[
            { id: 'all', label: `全庫存即時明細 (${holdings.length})` },
            { id: 'core', label: `核心持股 (${coreOnly.length})` },
            { id: 'rebalance', label: '再平衡雷達' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold transition"
              style={{
                background: subTab === t.id ? 'var(--accent)' : 'transparent',
                color: subTab === t.id ? '#fff' : 'var(--text-secondary)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'all' && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋代碼或名稱..."
                className="pl-8 pr-3 py-1.5 rounded-xl text-xs outline-none border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl text-xs outline-none border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Sub-tab 1: All 43 Holdings */}
      {subTab === 'all' && (
        <div className="fin-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}>
                  <th className="py-3 px-4 font-semibold">標的</th>
                  <th className="py-3 px-3 font-semibold">類型</th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer" onClick={() => toggleSort('shares')}>股數 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right">均價 / 現價</th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer" onClick={() => toggleSort('todayPnl')}>今日損益 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer" onClick={() => toggleSort('marketValue')}>庫存市值 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer" onClick={() => toggleSort('cumPnl')}>累積損益 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-4 font-semibold text-right cursor-pointer" onClick={() => toggleSort('cumPnlPct')}>報酬率 <ArrowUpDown className="w-3 h-3 inline" /></th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredHoldings.map((h) => (
                  <tr key={h.code} className="hover:bg-white/[0.03] transition">
                    <td className="py-2.5 px-4">
                      <div className="font-bold">
                        <span className="num-mono mr-1.5" style={{ color: 'var(--accent)' }}>{h.code}</span>
                        {h.name}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>佔比 {h.weightPct.toFixed(2)}%</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                        {h.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right num-mono">{h.shares.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right num-mono">
                      <div>{h.price.toFixed(2)}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>均 {h.avgCost.toFixed(2)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right num-mono font-semibold" style={{ color: h.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                      <div>{fmtMoney(h.todayPnl, { unit: 'full', privacy, signed: true })}</div>
                      <div className="text-[10px]">{fmtPct(h.changePct, { signed: true })}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right num-mono font-semibold">{fmtMoney(h.marketValue, { unit, privacy })}</td>
                    <td className="py-2.5 px-3 text-right num-mono font-bold" style={{ color: h.cumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                      {fmtMoney(h.cumPnl, { unit: 'full', privacy, signed: true })}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span
                        className="px-2 py-0.5 rounded-md num-mono font-bold"
                        style={{
                          color: h.cumPnlPct >= 0 ? 'var(--up)' : 'var(--down)',
                          background: h.cumPnlPct >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                        }}
                      >
                        {fmtPct(h.cumPnlPct, { signed: true })}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Core 10 Holdings */}
      {subTab === 'core' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="fin-card rounded-2xl p-4">
            <div className="text-sm font-bold mb-3 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              核心持股月現金流貢獻
            </div>
            <div className="h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...coreOnly].sort((a, b) => b.monthlyCashflow - a.monthlyCashflow)} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)} />
                  <YAxis type="category" dataKey="code" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} width={58} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)' }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                    formatter={(v) => [fmtMoney(v, { unit: 'full', privacy }), '月現金流']}
                  />
                  <Bar dataKey="monthlyCashflow" fill="var(--up)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="fin-card rounded-2xl p-4 overflow-x-auto">
            <div className="text-sm font-bold mb-3">核心 10 檔明細</div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 text-left cursor-pointer hover:text-white select-none" onClick={() => toggleCoreSort('code')}>
                    標的 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                  </th>
                  <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleCoreSort('lots')}>
                    張數 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                  </th>
                  <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleCoreSort('marketValue')}>
                    市值 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                  </th>
                  <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleCoreSort('pnl')}>
                    損益 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                  </th>
                  <th className="py-2 text-right cursor-pointer hover:text-white select-none" onClick={() => toggleCoreSort('monthlyCashflow')}>
                    月現金流 <ArrowUpDown className="w-3 h-3 inline ml-0.5 opacity-70" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {sortedCore.map((c) => (
                  <tr key={c.code}>
                    <td className="py-2">
                      <span className="num-mono font-bold mr-1.5" style={{ color: 'var(--accent)' }}>{c.code}</span>
                      <span>{c.name}</span>
                    </td>
                    <td className="py-2 text-right num-mono" style={{ color: 'var(--text-secondary)' }}>
                      {((c.shares || 0) / 1000).toFixed(1)} 張
                    </td>
                    <td className="py-2 text-right num-mono">{fmtMoney(c.marketValue, { unit, privacy })}</td>
                    <td className="py-2 text-right num-mono font-semibold" style={{ color: c.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                      {fmtMoney(c.pnl, { unit: 'full', privacy, signed: true })}
                    </td>
                    <td className="py-2 text-right num-mono font-bold" style={{ color: 'var(--up)' }}>
                      {fmtMoney(c.monthlyCashflow, { unit: 'full', privacy })}
                    </td>
                  </tr>
                ))}
                <tr className="font-bold border-t-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}>
                  <td className="py-2.5 px-1">合計 ({coreOnly.length} 檔)</td>
                  <td className="py-2.5 text-right num-mono">{(coreTotals.shares / 1000).toFixed(1)} 張</td>
                  <td className="py-2.5 text-right num-mono">{fmtMoney(coreTotals.marketValue, { unit, privacy })}</td>
                  <td className="py-2.5 text-right num-mono" style={{ color: coreTotals.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    {fmtMoney(coreTotals.pnl, { unit: 'full', privacy, signed: true })}
                  </td>
                  <td className="py-2.5 text-right num-mono" style={{ color: 'var(--up)' }}>
                    {fmtMoney(coreTotals.monthlyCashflow, { unit: 'full', privacy })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Rebalancing Radar */}
      {subTab === 'rebalance' && (
        <div className="space-y-4">
          <div className="fin-card rounded-2xl p-4">
            <div className="text-sm font-bold mb-3 flex items-center gap-1.5">
              <Scale className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              實際水位 vs 目標配置比較
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={allocations} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)' }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                    formatter={(v, name) => [fmtMoney(v, { unit, privacy }), name]}
                  />
                  <Bar dataKey="targetValue" name="目標金額" fill="rgba(148,163,184,0.3)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="marketValue" name="目前市值" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="fin-card rounded-2xl p-4">
              <div className="text-xs font-bold mb-2.5" style={{ color: 'var(--up)' }}>建議提高定投加碼 (佔比落後)</div>
              <div className="space-y-2">
                {buyList.map((a) => (
                  <div key={a.code} className="rounded-xl p-2.5 flex items-center justify-between text-xs" style={{ background: 'var(--up-bg)' }}>
                    <div>
                      <span className="font-bold num-mono mr-1.5">{a.code}</span>
                      <span>{a.name}</span>
                      <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>實際 {a.actualPct}% / 目標 {a.targetPct}%</div>
                    </div>
                    <div className="text-right font-bold num-mono" style={{ color: 'var(--up)' }}>
                      {a.code === '9999' ? `補 ${fmtMoney(a.adjustUnits, { unit, privacy })}` : `補 ${a.adjustUnits} 張`}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="fin-card rounded-2xl p-4">
              <div className="text-xs font-bold mb-2.5" style={{ color: 'var(--warn)' }}>考慮適度減碼 / 暫停加碼 (超標)</div>
              <div className="space-y-2">
                {trimList.map((a) => (
                  <div key={a.code} className="rounded-xl p-2.5 flex items-center justify-between text-xs" style={{ background: 'var(--warn-bg)' }}>
                    <div>
                      <span className="font-bold num-mono mr-1.5">{a.code}</span>
                      <span>{a.name}</span>
                      <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>實際 {a.actualPct}% / 目標 {a.targetPct}%</div>
                    </div>
                    <div className="text-right font-bold num-mono" style={{ color: 'var(--warn)' }}>
                      超 {Math.abs(a.adjustUnits)} 張
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="fin-card rounded-2xl p-4">
              <div className="text-xs font-bold mb-2.5" style={{ color: 'var(--text-secondary)' }}>維持既有定投 (健康區間 ±1.5%)</div>
              <div className="space-y-2">
                {holdList.map((a) => (
                  <div key={a.code} className="rounded-xl p-2.5 flex items-center justify-between text-xs" style={{ background: 'var(--bg-elevated)' }}>
                    <div>
                      <span className="font-bold num-mono mr-1.5">{a.code}</span>
                      <span>{a.name}</span>
                    </div>
                    <span className="num-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {a.actualPct}% / {a.targetPct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
