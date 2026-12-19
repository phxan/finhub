import React, { useMemo, useState } from 'react';
import {
  Receipt,
  AlertTriangle,
  Clock,
  CheckCircle2,
  CreditCard,
  Search,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  BellRing,
  CalendarClock,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';
import CardGoalPanel from './CardGoalPanel';

const CAT_COLORS = {
  信用卡: { bg: 'rgba(59, 130, 246, 0.16)', fg: '#60a5fa' },
  貸款: { bg: 'rgba(239, 68, 68, 0.16)', fg: '#f87171' },
  電信: { bg: 'rgba(16, 185, 129, 0.16)', fg: '#34d399' },
  生活: { bg: 'rgba(245, 158, 11, 0.16)', fg: '#fbbf24' },
  保險: { bg: 'rgba(168, 85, 247, 0.16)', fg: '#c084fc' },
  分潤: { bg: 'rgba(212, 175, 106, 0.18)', fg: '#d4af6a' },
};

export default function BillsView({
  data,
  unit,
  privacy,
  apiUrl,
  authToken,
  syncing,
  onRefresh,
  onCardGoalUpdated,
}) {
  const bills = data?.bills;
  const [subTab, setSubTab] = useState('bills'); // 'bills' | 'cardGoal'
  const [scope, setScope] = useState('upcoming'); // 'upcoming' | 'manual' | 'check' | 'billed' | 'all'
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expandedRow, setExpandedRow] = useState(null);

  const items = bills?.items || [];

  const subTabBar = (
    <div className="inline-flex p-1 rounded-xl border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
      <button
        onClick={() => setSubTab('bills')}
        className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
        style={{
          background: subTab === 'bills' ? 'var(--accent)' : 'transparent',
          color: subTab === 'bills' ? 'var(--accent-fg)' : 'var(--text-secondary)',
        }}
      >
        <Receipt size={14} />
        待繳帳單總覽
      </button>
      <button
        onClick={() => setSubTab('cardGoal')}
        className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
        style={{
          background: subTab === 'cardGoal' ? 'var(--accent)' : 'transparent',
          color: subTab === 'cardGoal' ? 'var(--accent-fg)' : 'var(--text-secondary)',
        }}
      >
        <CreditCard size={14} />
        LINE Pay 鼎極卡 36萬 & 分期
      </button>
    </div>
  );

  const stats = useMemo(() => {
    const overdue = items.filter((b) => b.daysLeft < 0);
    const due14 = items.filter((b) => b.daysLeft >= 0 && b.daysLeft <= 14);
    const due14Manual = due14.filter((b) => !b.isAutoDebit);
    const due14Amount = due14.reduce((s, b) => s + (b.amount || 0), 0);
    const due30 = items.filter((b) => b.daysLeft >= 0 && b.daysLeft <= 30);
    const due30AutoAmt = due30.filter((b) => b.isAutoDebit).reduce((s, b) => s + (b.amount || 0), 0);
    const due30ManualAmt = due30.filter((b) => !b.isAutoDebit).reduce((s, b) => s + (b.amount || 0), 0);
    const shouldCheck = items.filter((b) => b.shouldCheckBill);
    const manualAll = items.filter((b) => !b.isAutoDebit);
    const billedAll = items.filter((b) => !b.isUnbilled);
    const upcomingCount = items.filter((b) => b.daysLeft <= 30 || b.shouldCheckBill).length;

    return {
      overdue,
      due14,
      due14Manual,
      due14Amount,
      due30AutoAmt,
      due30ManualAmt,
      shouldCheck,
      manualAll,
      billedAll,
      upcomingCount,
    };
  }, [items]);

  const categories = useMemo(() => {
    const set = new Set(items.map((b) => b.category).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((b) => {
      if (scope === 'upcoming' && !(b.daysLeft <= 30 || b.shouldCheckBill)) return false;
      if (scope === 'manual' && b.isAutoDebit) return false;
      if (scope === 'check' && !b.shouldCheckBill) return false;
      if (scope === 'billed' && b.isUnbilled) return false;
      if (catFilter !== 'all' && b.category !== catFilter) return false;
      if (
        q &&
        !b.title.toLowerCase().includes(q) &&
        !b.note.toLowerCase().includes(q) &&
        !b.payMethod.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, scope, catFilter, search]);

  // Action-required highlights: manual bills due <= 14d OR bills due for statement check
  const urgentHighlights = useMemo(() => {
    return items.filter((b) => (!b.isAutoDebit && b.daysLeft <= 14) || b.shouldCheckBill);
  }, [items]);

  if (subTab === 'cardGoal') {
    return (
      <div className="space-y-4">
        {subTabBar}
        <CardGoalPanel
          data={data}
          unit={unit}
          privacy={privacy}
          apiUrl={apiUrl}
          authToken={authToken}
          syncing={syncing}
          onRefresh={onRefresh}
          onCardGoalUpdated={onCardGoalUpdated}
        />
      </div>
    );
  }

  if (!bills) {
    return (
      <div className="space-y-4">
        {subTabBar}
        <div className="fin-card p-8 text-center max-w-xl mx-auto mt-8 rounded-2xl">
          <Receipt size={36} className="mx-auto mb-3" style={{ color: 'var(--accent)' }} />
          <h3 className="text-lg font-bold mb-2">帳單待繳模組載入中</h3>
          <p className="text-sm mb-5" style={{ color: 'var(--text-secondary)' }}>
            請點擊下方按鈕重新同步雲端資料，即可載入「財務總控台（新）」的待繳帳單與出帳提醒。
          </p>
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />
              {syncing ? '同步中...' : '立即同步帳單'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {subTabBar}
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          className="fin-card rounded-2xl p-4"
          style={{
            borderColor: stats.due14Manual.length > 0 ? 'rgba(245, 158, 11, 0.5)' : undefined,
          }}
        >
          <div className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <CalendarClock size={14} style={{ color: 'var(--warn)' }} />
            14 日內即將到期
          </div>
          <div className="text-2xl font-bold mt-1 num-mono">
            {stats.due14.length} <span className="text-sm font-medium">筆</span>
          </div>
          <div className="text-xs mt-1.5 num-mono" style={{ color: 'var(--text-muted)' }}>
            已知 {fmtMoney(stats.due14Amount, { unit: 'full', privacy })} ·{' '}
            <b style={{ color: stats.due14Manual.length > 0 ? 'var(--warn)' : 'var(--down)' }}>
              {stats.due14Manual.length} 筆需手動
            </b>
          </div>
        </div>

        <div
          className="fin-card rounded-2xl p-4"
          style={{
            borderColor: stats.shouldCheck.length > 0 ? 'rgba(56, 189, 248, 0.45)' : undefined,
          }}
        >
          <div className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <BellRing size={14} style={{ color: '#38bdf8' }} />
            近期應出帳／待確認
          </div>
          <div className="text-2xl font-bold mt-1 num-mono" style={{ color: stats.shouldCheck.length > 0 ? '#38bdf8' : 'var(--down)' }}>
            {stats.shouldCheck.length} <span className="text-sm font-medium">筆</span>
          </div>
          <div className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
            已近出帳日但尚未填入本期金額
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <AlertTriangle size={14} style={{ color: stats.overdue.length > 0 ? 'var(--up)' : 'var(--down)' }} />
            已過扣款日／待核銷
          </div>
          <div className="text-2xl font-bold mt-1 num-mono" style={{ color: stats.overdue.length > 0 ? 'var(--up)' : 'var(--down)' }}>
            {stats.overdue.length} <span className="text-sm font-medium">筆</span>
          </div>
          <div className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
            確認已扣款後可請 Gemini 推進下期
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <CreditCard size={14} style={{ color: 'var(--accent)' }} />
            30 日內已知待繳
          </div>
          <div className="text-2xl font-bold mt-1 num-mono">
            {fmtMoney(stats.due30AutoAmt + stats.due30ManualAmt, { unit, privacy })}
          </div>
          <div className="text-xs mt-1.5 num-mono" style={{ color: 'var(--text-muted)' }}>
            定扣 {fmtMoney(stats.due30AutoAmt, { unit: 'wan', privacy })} · 手動 {fmtMoney(stats.due30ManualAmt, { unit: 'wan', privacy })}
          </div>
        </div>
      </div>

      {/* Urgent Attention Strip: Manual Pay <= 14d & Bills Due for Statement Check */}
      {urgentHighlights.length > 0 && (
        <div
          className="rounded-2xl p-4 border space-y-2.5"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'rgba(245, 158, 11, 0.42)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--warn)' }}>
              <BellRing size={16} />
              <span>近期優先留意：需手動繳費（14日內）與應出帳確認（共 {urgentHighlights.length} 筆）</span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              來源：財務總控台（新）／帳單待繳（唯讀同步，維持 Gemini 記帳排程）
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {urgentHighlights.map((b) => (
              <div
                key={`urg-${b.rowIndex}`}
                className="rounded-xl p-3 border flex items-start justify-between gap-2"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {!b.isAutoDebit && (
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ background: 'rgba(239, 68, 68, 0.18)', color: '#f87171' }}
                      >
                        手動繳費
                      </span>
                    )}
                    {b.shouldCheckBill && (
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ background: 'rgba(56, 189, 248, 0.18)', color: '#38bdf8' }}
                      >
                        應出帳確認
                      </span>
                    )}
                    <span className="text-xs font-bold">{b.title}</span>
                  </div>
                  <div className="text-[11px] num-mono" style={{ color: 'var(--text-secondary)' }}>
                    截止 {b.dueDate}（
                    <b style={{ color: b.daysLeft <= 5 ? '#f87171' : 'var(--warn)' }}>
                      {b.daysLeft < 0 ? `逾期 ${Math.abs(b.daysLeft)} 天` : b.daysLeft === 0 ? '今天到期' : `剩 ${b.daysLeft} 天`}
                    </b>
                    ）{b.billingLabel ? ` · 出帳 ${b.billingLabel}` : ''}
                  </div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {b.payMethod || '—'}
                  </div>
                </div>
                <div className="text-right shrink-0 num-mono">
                  {b.amount !== null ? (
                    <div className="text-sm font-bold">{fmtMoney(b.amount, { unit: 'full', privacy })}</div>
                  ) : (
                    <div className="text-xs font-semibold" style={{ color: '#38bdf8' }}>
                      待確認
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="fin-card rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'upcoming', label: `近期重點 (${stats.upcomingCount})` },
              { id: 'manual', label: `需手動繳費 (${stats.manualAll.length})` },
              { id: 'check', label: `應出帳確認 (${stats.shouldCheck.length})` },
              { id: 'billed', label: `已出帳 (${stats.billedAll.length})` },
              { id: 'all', label: `全部帳單 (${items.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setScope(tab.id)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold transition"
                style={{
                  background: scope === tab.id ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: scope === tab.id ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋帳單 / 管道 / 備註..."
                className="pl-8 pr-3 py-1.5 rounded-xl text-xs border bg-transparent outline-none w-44"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>
            {bills.sheetUrl && (
              <a
                href={bills.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border hover:opacity-90"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <ExternalLink size={13} />
                開啟試算表
              </a>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCatFilter(cat)}
              className="px-2.5 py-1 rounded-lg font-medium transition"
              style={{
                background: catFilter === cat ? 'var(--accent-soft)' : 'transparent',
                color: catFilter === cat ? 'var(--accent)' : 'var(--text-muted)',
                border: '1px solid',
                borderColor: catFilter === cat ? 'var(--border-strong)' : 'var(--border-subtle)',
              }}
            >
              {cat === 'all' ? '全部分類' : cat}
            </button>
          ))}
        </div>

        {/* Main Bills Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-2 font-medium whitespace-nowrap">截止日 / 倒數</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">分類 / 項目名稱</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">出帳日</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">本期金額</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">扣款方式</th>
                <th className="py-2 pl-2 font-medium">備註明細</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const isExp = expandedRow === b.rowIndex;
                const catStyle = CAT_COLORS[b.category] || { bg: 'var(--bg-elevated)', fg: 'var(--text-secondary)' };
                const isOverdue = b.daysLeft < 0;
                const isSoon = b.daysLeft >= 0 && b.daysLeft <= 7;
                return (
                  <React.Fragment key={b.rowIndex}>
                    <tr
                      onClick={() => setExpandedRow(isExp ? null : b.rowIndex)}
                      className="cursor-pointer transition hover:opacity-95"
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        background:
                          !b.isAutoDebit && b.daysLeft <= 14
                            ? 'linear-gradient(90deg, rgba(245, 158, 11, 0.12) 0%, transparent 100%)'
                            : isOverdue
                              ? 'linear-gradient(90deg, rgba(239, 68, 68, 0.10) 0%, transparent 100%)'
                              : b.shouldCheckBill
                                ? 'linear-gradient(90deg, rgba(56, 189, 248, 0.09) 0%, transparent 100%)'
                                : 'transparent',
                      }}
                    >
                      <td className="py-2.5 pr-2 whitespace-nowrap num-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold">{b.dueDate}</span>
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                            style={{
                              background: isOverdue
                                ? 'rgba(239, 68, 68, 0.18)'
                                : isSoon
                                  ? 'rgba(245, 158, 11, 0.2)'
                                  : 'var(--bg-elevated)',
                              color: isOverdue ? '#f87171' : isSoon ? 'var(--warn)' : 'var(--text-secondary)',
                            }}
                          >
                            {isOverdue ? `已過 ${Math.abs(b.daysLeft)}天` : b.daysLeft === 0 ? '今天' : `剩 ${b.daysLeft}天`}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                            style={{ background: catStyle.bg, color: catStyle.fg }}
                          >
                            {b.category}
                          </span>
                          <span className="font-bold">{b.title}</span>
                          {!b.isAutoDebit ? (
                            <span
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                              style={{ background: 'rgba(239, 68, 68, 0.16)', color: '#f87171' }}
                            >
                              手動
                            </span>
                          ) : (
                            <span
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                              style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                            >
                              定扣
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap num-mono" style={{ color: 'var(--text-secondary)' }}>
                        {b.billingLabel || '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap num-mono">
                        {b.amount !== null ? (
                          <div>
                            <div className="font-bold">{fmtMoney(b.amount, { unit: 'full', privacy })}</div>
                            <div className="text-[10px]" style={{ color: 'var(--down)' }}>
                              已出帳
                            </div>
                          </div>
                        ) : (
                          <span
                            className="text-[11px] font-semibold px-1.5 py-0.5 rounded"
                            style={{
                              background: b.shouldCheckBill ? 'rgba(56, 189, 248, 0.16)' : 'var(--bg-elevated)',
                              color: b.shouldCheckBill ? '#38bdf8' : 'var(--text-muted)',
                            }}
                          >
                            {b.shouldCheckBill ? '應出帳確認' : '尚未出帳'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {b.payMethod || '—'}
                      </td>
                      <td className="py-2.5 pl-2 max-w-[260px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {b.note || '—'}
                          </span>
                          {b.note && (
                            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {isExp ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExp && b.note && (
                      <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                        <td colSpan={6} className="px-4 py-2.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          <b style={{ color: 'var(--text-primary)' }}>完整備註：</b>
                          {b.note}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    <CheckCircle2 size={20} className="mx-auto mb-1.5 opacity-60" />
                    目前篩選條件下無待繳帳單
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
