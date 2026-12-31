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
import { Search, ArrowUpDown, Scale, TrendingUp, Building2 } from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';

export default function PortfolioView({ data, unit, privacy }) {
  const [subTab, setSubTab] = useState('all'); // all | brokers | core | rebalance
  const [selectedBroker, setSelectedBroker] = useState('ALL');
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('全部');
  const [sortBy, setSortBy] = useState('marketValue');
  const [sortDir, setSortDir] = useState('desc');
  const [brokerSortBy, setBrokerSortBy] = useState('totalMarketValue');
  const [brokerSortDir, setBrokerSortDir] = useState('desc');
  const [coreSortBy, setCoreSortBy] = useState('marketValue');
  const [coreSortDir, setCoreSortDir] = useState('desc');

  const { holdings, stockSummary, allocations } = data;
  const brokerHoldings = data?.brokerHoldings || { brokers: [], positions: [] };
  const brokers = brokerHoldings.brokers || [];
  const brokerPositions = brokerHoldings.positions || [];

  const activeBrokerObj = useMemo(
    () => (selectedBroker === 'ALL' ? null : brokers.find((b) => b.name === selectedBroker) || null),
    [selectedBroker, brokers]
  );

  const activeHoldings = useMemo(() => {
    if (selectedBroker === 'ALL') return holdings;
    return brokerPositions.filter((p) => p.broker === selectedBroker);
  }, [selectedBroker, holdings, brokerPositions]);

  const activeSummary = useMemo(() => {
    if (!activeBrokerObj) return stockSummary;
    return activeBrokerObj;
  }, [activeBrokerObj, stockSummary]);

  const handleSelectBroker = (name) => {
    setSelectedBroker(name);
    setCatFilter('全部');
    if (name !== 'ALL' && subTab !== 'all') setSubTab('all');
  };

  const categories = useMemo(() => {
    const set = new Set(activeHoldings.map((h) => h.category));
    return ['全部', ...Array.from(set)];
  }, [activeHoldings]);

  const filteredHoldings = useMemo(() => {
    let list = [...activeHoldings];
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
  }, [activeHoldings, catFilter, query, sortBy, sortDir]);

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

  const toggleBrokerSort = (field) => {
    if (brokerSortBy === field) setBrokerSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setBrokerSortBy(field);
      setBrokerSortDir('desc');
    }
  };

  const sortedBrokers = useMemo(() => {
    const list = [...brokers];
    list.sort((a, b) => {
      const diff = (a[brokerSortBy] ?? 0) - (b[brokerSortBy] ?? 0);
      return brokerSortDir === 'desc' ? -diff : diff;
    });
    return list;
  }, [brokers, brokerSortBy, brokerSortDir]);

  const maxHoldingWeight = useMemo(() => {
    const m = activeHoldings.reduce((mx, h) => Math.max(mx, h.weightPct || 0), 0);
    return m > 0 ? m : 100;
  }, [activeHoldings]);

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
    const sumShares = activeHoldings.reduce((s, h) => s + (h.shares || 0), 0);
    return sumShares / 1000;
  }, [activeHoldings]);

  const totalInventoryShares = useMemo(
    () => activeHoldings.reduce((s, h) => s + (h.shares || 0), 0),
    [activeHoldings]
  );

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
      {/* Broker Switcher Pills */}
      {brokers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleSelectBroker('ALL')}
            className="px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-2 border"
            style={{
              background: selectedBroker === 'ALL' ? 'var(--accent)' : 'var(--bg-elevated)',
              borderColor: selectedBroker === 'ALL' ? 'var(--accent)' : 'var(--border-subtle)',
              color: selectedBroker === 'ALL' ? '#fff' : 'var(--text-primary)',
            }}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>全戶合計</span>
            <span
              className="num-mono text-[11px] font-semibold"
              style={{ opacity: selectedBroker === 'ALL' ? 0.92 : 0.72 }}
            >
              {fmtMoney(stockSummary.totalMarketValue, { unit, privacy })}
            </span>
          </button>
          {brokers.map((b) => {
            const active = selectedBroker === b.name;
            return (
              <button
                key={b.name}
                onClick={() => handleSelectBroker(b.name)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-2 border"
                style={{
                  background: active ? 'var(--accent)' : 'var(--bg-elevated)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? '#fff' : 'var(--text-primary)',
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: active ? '#fff' : b.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                />
                <span>{b.name}</span>
                <span
                  className="num-mono text-[11px] font-semibold"
                  style={{ opacity: active ? 0.92 : 0.72 }}
                >
                  {fmtMoney(b.totalMarketValue, { unit, privacy })}
                </span>
                <span
                  className="num-mono text-[10px]"
                  style={{ opacity: active ? 0.85 : 0.55 }}
                >
                  {b.totalCount}檔
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs flex items-center justify-between gap-1" style={{ color: 'var(--text-secondary)' }}>
            <span>今日總損益 ({activeSummary.totalCount} 檔)</span>
            {selectedBroker !== 'ALL' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold" style={{ background: 'var(--bg-elevated)', color: 'var(--accent)' }}>
                {selectedBroker}
              </span>
            )}
          </div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: activeSummary.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(activeSummary.todayPnl, { unit: 'full', privacy, signed: true })}
          </div>
          <div className="text-xs num-mono mt-0.5" style={{ color: activeSummary.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
            {fmtPct(activeSummary.todayPnlPct, { signed: true })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {selectedBroker === 'ALL' ? '庫存總市值' : `${selectedBroker} 市值`}
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1">{fmtMoney(activeSummary.totalMarketValue, { unit, privacy })}</div>
          <div className="text-xs num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            總成本 {fmtMoney(activeSummary.totalCost, { unit, privacy })}
          </div>
        </div>
        {selectedBroker === 'ALL' ? (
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
        ) : (
          <div className="fin-card rounded-2xl p-4">
            <div className="text-xs flex items-center justify-between gap-1" style={{ color: 'var(--text-secondary)' }}>
              <span>佔全戶總市值</span>
              <span className="num-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                全戶 {fmtMoney(stockSummary.totalMarketValue, { unit, privacy })}
              </span>
            </div>
            <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: '#38bdf8' }}>
              {(activeSummary.weightPct || 0).toFixed(2)}%
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden mt-2" style={{ background: 'var(--bg-elevated)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, Math.max(2, activeSummary.weightPct || 0))}%`, background: '#38bdf8' }}
              />
            </div>
          </div>
        )}
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>累積未實現損益</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: activeSummary.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(activeSummary.totalCumPnl, { unit, privacy, signed: true })}
          </div>
          <div className="text-xs num-mono mt-0.5" style={{ color: activeSummary.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
            報酬率 {fmtPct(activeSummary.totalCumPnlPct, { signed: true })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
            <span>庫存總張數</span>
            <span className="num-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              獲利 {activeSummary.winnersCount} / 虧損 {activeSummary.losersCount}
            </span>
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--accent)' }}>
            {totalInventoryLots.toLocaleString('zh-TW', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
            <span className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>張</span>
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {selectedBroker === 'ALL'
              ? `核心持股 ${(coreTotals.shares / 1000).toFixed(1)} 張（佔比 ${totalInventoryLots > 0 ? (((coreTotals.shares / 1000) / totalInventoryLots) * 100).toFixed(1) : '0.0'}%）`
              : `合計 ${totalInventoryShares.toLocaleString()} 股`}
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl flex-wrap" style={{ background: 'var(--bg-elevated)' }}>
          {(selectedBroker === 'ALL'
            ? [
                { id: 'all', label: `全庫存即時明細 (${holdings.length})` },
                ...(brokers.length > 0 ? [{ id: 'brokers', label: `各券商總覽 (${brokers.length})` }] : []),
                { id: 'core', label: `核心持股 (${coreOnly.length})` },
                { id: 'rebalance', label: '再平衡雷達' },
              ]
            : [
                { id: 'all', label: `${selectedBroker} 庫存明細 (${activeHoldings.length})` },
                { id: 'brokers', label: `各券商總覽 (${brokers.length})` },
              ]
          ).map((t) => (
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
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleSort('todayPnl')}>今日損益 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleSort('marketValue')}>庫存市值 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleSort('weightPct')}>市值佔比 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleSort('cumPnl')}>累積損益 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-4 font-semibold text-right cursor-pointer select-none" onClick={() => toggleSort('cumPnlPct')}>報酬率 <ArrowUpDown className="w-3 h-3 inline" /></th>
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
                    <td className="py-2.5 px-3 text-right num-mono">
                      <div>{h.weightPct.toFixed(2)}%</div>
                      <div className="w-16 h-1 rounded-full overflow-hidden ml-auto mt-1" style={{ background: 'var(--bg-elevated)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${h.weightPct > 0 ? Math.max(3, Math.min(100, (h.weightPct / maxHoldingWeight) * 100)) : 0}%`,
                            background: 'var(--accent)',
                          }}
                        />
                      </div>
                    </td>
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

      {/* Sub-tab 1.5: Broker Summary Comparison */}
      {subTab === 'brokers' && (
        <div className="fin-card rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Building2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              各券商損益與市值比較
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              點擊任一券商列可直接切換查看該戶明細
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}>
                  <th className="py-3 px-4 font-semibold">券商名稱</th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('totalCount')}>檔數 / 張數 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('totalCost')}>庫存成本 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('totalMarketValue')}>庫存市值 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('weightPct')}>市值佔比 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('todayPnl')}>今日損益 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('totalCumPnl')}>累積損益 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-3 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('totalCumPnlPct')}>報酬率 <ArrowUpDown className="w-3 h-3 inline" /></th>
                  <th className="py-3 px-4 font-semibold text-right cursor-pointer select-none" onClick={() => toggleBrokerSort('winnersCount')}>獲利 / 虧損 <ArrowUpDown className="w-3 h-3 inline" /></th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {sortedBrokers.map((b) => (
                  <tr
                    key={b.name}
                    onClick={() => handleSelectBroker(b.name)}
                    className="hover:bg-white/[0.04] transition cursor-pointer"
                  >
                    <td className="py-3 px-4 font-bold">
                      <span style={{ color: selectedBroker === b.name ? 'var(--accent)' : 'var(--text-primary)' }}>
                        {b.name}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right num-mono">
                      <div>{b.totalCount} 檔</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {(b.shares / 1000).toFixed(1)} 張
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right num-mono" style={{ color: 'var(--text-secondary)' }}>
                      {fmtMoney(b.totalCost, { unit, privacy })}
                    </td>
                    <td className="py-3 px-3 text-right num-mono font-semibold">
                      {fmtMoney(b.totalMarketValue, { unit, privacy })}
                    </td>
                    <td className="py-3 px-3 text-right num-mono">
                      <div>{b.weightPct.toFixed(2)}%</div>
                      <div className="w-16 h-1 rounded-full overflow-hidden ml-auto mt-1" style={{ background: 'var(--bg-elevated)' }}>
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, b.weightPct)}%`, background: 'var(--accent)' }} />
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right num-mono font-semibold" style={{ color: b.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                      <div>{fmtMoney(b.todayPnl, { unit: 'full', privacy, signed: true })}</div>
                      <div className="text-[10px]">{fmtPct(b.todayPnlPct, { signed: true })}</div>
                    </td>
                    <td className="py-3 px-3 text-right num-mono font-bold" style={{ color: b.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                      {fmtMoney(b.totalCumPnl, { unit, privacy, signed: true })}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span
                        className="px-2 py-0.5 rounded-md num-mono font-bold"
                        style={{
                          color: b.totalCumPnlPct >= 0 ? 'var(--up)' : 'var(--down)',
                          background: b.totalCumPnlPct >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                        }}
                      >
                        {fmtPct(b.totalCumPnlPct, { signed: true })}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right num-mono">
                      <span style={{ color: 'var(--up)' }}>{b.winnersCount}</span>
                      <span style={{ color: 'var(--text-muted)' }}> / </span>
                      <span style={{ color: 'var(--down)' }}>{b.losersCount}</span>
                    </td>
                  </tr>
                ))}
                <tr
                  onClick={() => handleSelectBroker('ALL')}
                  className="font-bold border-t-2 cursor-pointer hover:bg-white/[0.03] transition"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <td className="py-3 px-4">全戶合計</td>
                  <td className="py-3 px-3 text-right num-mono">
                    <div>{holdings.length} 檔（{brokerPositions.length} 部位）</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {(holdings.reduce((s, h) => s + (h.shares || 0), 0) / 1000).toFixed(1)} 張
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right num-mono">{fmtMoney(stockSummary.totalCost, { unit, privacy })}</td>
                  <td className="py-3 px-3 text-right num-mono">{fmtMoney(stockSummary.totalMarketValue, { unit, privacy })}</td>
                  <td className="py-3 px-3 text-right num-mono">100.00%</td>
                  <td className="py-3 px-3 text-right num-mono" style={{ color: stockSummary.todayPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    <div>{fmtMoney(stockSummary.todayPnl, { unit: 'full', privacy, signed: true })}</div>
                    <div className="text-[10px]">{fmtPct(stockSummary.todayPnlPct, { signed: true })}</div>
                  </td>
                  <td className="py-3 px-3 text-right num-mono" style={{ color: stockSummary.totalCumPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    {fmtMoney(stockSummary.totalCumPnl, { unit, privacy, signed: true })}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <span
                      className="px-2 py-0.5 rounded-md num-mono font-bold"
                      style={{
                        color: stockSummary.totalCumPnlPct >= 0 ? 'var(--up)' : 'var(--down)',
                        background: stockSummary.totalCumPnlPct >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                      }}
                    >
                      {fmtPct(stockSummary.totalCumPnlPct, { signed: true })}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right num-mono">
                    <span style={{ color: 'var(--up)' }}>{stockSummary.winnersCount}</span>
                    <span style={{ color: 'var(--text-muted)' }}> / </span>
                    <span style={{ color: 'var(--down)' }}>{stockSummary.losersCount}</span>
                  </td>
                </tr>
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
