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
import {
  ShieldCheck,
  AlertTriangle,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  Search,
  Info,
  X,
  Check,
  CalendarClock,
  Landmark,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';
import { gasPost } from '../utils/gasApi';

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function PledgeView({
  data,
  unit,
  privacy,
  apiUrl,
  authToken,
  syncing,
  onRefresh,
  onPledgeUpdated,
}) {
  const pledge = data?.pledge;
  const [broker, setBroker] = useState('capital'); // 'capital' | 'yuanta'
  const [capFilter, setCapFilter] = useState('all'); // 'all' | 'window' | 'action'
  const [ytFilter, setYtFilter] = useState('all'); // 'all' | '借款中' | '額外擔保' | '自由庫存'
  const [showZeroCollateral, setShowZeroCollateral] = useState(false);
  const [colSearch, setColSearch] = useState('');

  // Inline collateral shares editing (Capital)
  const [editingCode, setEditingCode] = useState(null);
  const [sharesInput, setSharesInput] = useState('');

  // Modal state for Capital Loan & Yuanta Lot
  const [capModal, setCapModal] = useState(null); // null | { mode: 'add'|'edit', loan }
  const [ytModal, setYtModal] = useState(null); // null | { mode: 'add'|'edit', lot }

  // Busy & toast state
  const [busyKey, setBusyKey] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const postPledge = async (payload, label, key = 'global') => {
    if (!apiUrl || !authToken) {
      showToast('尚未連線雲端 GAS API', 'err');
      return false;
    }
    setBusyKey(key);
    try {
      const json = await gasPost(apiUrl, authToken, payload);
      if (json && json.ok) {
        if (onPledgeUpdated) onPledgeUpdated(json.pledge, json.secMetrics);
        showToast(label || '已同步至雲端試算表', 'ok');
        return true;
      }
      showToast(`寫入失敗：${json?.error || '未知錯誤'}`, 'err');
      return false;
    } catch (err) {
      showToast(`連線失敗：${String(err)}`, 'err');
      return false;
    } finally {
      setBusyKey('');
    }
  };

  if (!pledge) {
    return (
      <div className="fin-card p-8 text-center max-w-xl mx-auto mt-8">
        <ShieldCheck size={36} className="mx-auto mb-3" style={{ color: 'var(--accent)' }} />
        <h3 className="text-lg font-bold mb-2">質押管理尚未啟用</h3>
        <p className="text-sm mb-5" style={{ color: 'var(--text-secondary)' }}>
          請將最新版 <code className="px-1.5 py-0.5 rounded bg-black/30">FinHub_Sync_Engine.gs</code> 貼至 Apps Script
          並發布為「新版本」，即可啟用群益證券與元大證金雙向質押管理與 20 日到期展延提醒！
        </p>
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />
            {syncing ? '同步中...' : '立即重新載入雲端資料'}
          </button>
        )}
      </div>
    );
  }

  const cap = pledge.capital || { summary: {}, loans: [], collateral: [] };
  const yt = pledge.yuanta || { summary: {}, loans: [], lots: [] };

  // Combined KPIs
  const totalLoan = (cap.summary.totalLoan || 0) + (yt.summary.totalLoan || 0);
  const ytMonthlyInt = Math.round(((yt.summary.totalLoan || 0) * 0.0392) / 12);
  const totalMonthlyInt = (cap.summary.monthlyInterest || 0) + ytMonthlyInt;
  const weightedAvgRate = totalLoan > 0 ? +(((totalMonthlyInt * 12) / totalLoan) * 100).toFixed(2) : 0;
  const totalMaintRatio =
    totalLoan > 0
      ? +(
          ((cap.summary.maintenanceRatio || 0) * (cap.summary.totalLoan || 0) +
            (yt.summary.maintenanceRatio || 0) * (yt.summary.totalLoan || 0)) /
          totalLoan
        ).toFixed(2)
      : 0;

  // 12-Month Pledge Interest & Refinance Peak Calendar (Capital 6M/12M/18M + Yuanta 18M)
  const peak12M = useMemo(() => {
    const now = new Date();
    const months = [];
    const map = {};
    for (let i = 0; i < 12; i++) {
      const dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const row = {
        ym,
        label: `${dt.getFullYear().toString().slice(2)}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
        capInterest: 0,
        capRenewCount: 0,
        capRefiCount: 0,
        capRefiPrincipal: 0,
        ytRefiCount: 0,
        ytRefiPrincipal: 0,
        details: [],
      };
      months.push(row);
      map[ym] = row;
    }

    (cap.loans || []).forEach((l) => {
      const nextDue = String(l.nextDueDate || '').slice(0, 10);
      [
        { d: l.d6m, kind: '6M展延' },
        { d: l.d12m, kind: '12M展延' },
        { d: l.d18m, kind: '18M借新還舊' },
      ].forEach(({ d, kind }) => {
        if (!d) return;
        // 若該筆借款的「下次繳息日」已推進到 d 之後（代表該期已提前繳息展延完畢），就不重複列入未來待繳月曆
        if (nextDue && d.slice(0, 10) < nextDue) return;
        const ym = d.slice(0, 7);
        if (!map[ym]) return;
        map[ym].capInterest += l.periodInterest || 0;
        if (kind === '18M借新還舊') {
          map[ym].capRefiCount += 1;
          map[ym].capRefiPrincipal += l.amount || 0;
        } else {
          map[ym].capRenewCount += 1;
        }
        map[ym].details.push(`群益 ${kind}：${l.plan || '借款'} ${(l.amount / 10000).toFixed(1)}萬（息 $${(l.periodInterest || 0).toLocaleString()}）`);
      });
    });

    (yt.lots || []).forEach((lot) => {
      if ((lot.status === '借款中' || lot.status === '額外擔保') && lot.endDate) {
        const ym = lot.endDate.slice(0, 7);
        if (!map[ym]) return;
        map[ym].ytRefiCount += 1;
        map[ym].ytRefiPrincipal += lot.loanAmount || 0;
        map[ym].details.push(
          lot.status === '借款中'
            ? `元大 18M 到期：${lot.code} 借款 ${(lot.loanAmount / 10000).toFixed(0)}萬`
            : `元大 18M 額外擔保：${lot.code} ${lot.shares.toLocaleString()}股`
        );
      }
    });

    return months;
  }, [cap.loans, yt.lots]);

  // All 20-day urgent items across BOTH brokers
  const urgentItems = useMemo(() => {
    const items = [];
    (cap.loans || []).forEach((l) => {
      if (l.needsAction) {
        items.push({
          id: `cap-${l.rowIndex}`,
          broker: 'capital',
          brokerLabel: '群益證券',
          title: `${l.plan || '質押借款'} ${fmtMoney(l.amount, 'wan', privacy)}`,
          stage: l.stage,
          isCritical: l.isRefinanceDue || l.daysUntilDue <= 5,
          dueDate: l.nextDueDate,
          daysLeft: l.daysUntilDue,
          interest: l.periodInterest,
          loan: l,
        });
      }
    });
    (yt.lots || []).forEach((lot) => {
      const isDueSoon =
        (lot.status === '借款中' || lot.status === '額外擔保') &&
        lot.daysUntilDue !== null &&
        lot.daysUntilDue <= 20 &&
        !lot.isHandled;
      if (isDueSoon) {
        if (lot.status === '額外擔保') {
          items.push({
            id: `yt-extra-${lot.rowIndex}`,
            broker: 'yuanta',
            brokerLabel: '元大證金',
            title: `${lot.code} 額外擔保 ${lot.shares.toLocaleString()} 股`,
            stage: '18M 到期 (延押/取回)',
            isCritical: lot.daysUntilDue <= 5,
            dueDate: lot.endDate,
            daysLeft: lot.daysUntilDue,
            interest: 0,
            lot,
          });
        } else {
          items.push({
            id: `yt-loan-${lot.rowIndex}`,
            broker: 'yuanta',
            brokerLabel: '元大證金',
            title: `${lot.code} 借款 ${fmtMoney(lot.loanAmount, 'wan', privacy)}`,
            stage: '18M 到期 (還款/借新還舊)',
            isCritical: lot.daysUntilDue <= 5,
            dueDate: lot.endDate,
            daysLeft: lot.daysUntilDue,
            interest: 0,
            lot,
          });
        }
      }
    });
    return items.sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
  }, [cap.loans, yt.lots, privacy]);

  // Filtered Capital loans (sorted by daysUntilDue asc so nearest due is on top)
  const filteredCapLoans = useMemo(() => {
    let list = [...(cap.loans || [])];
    if (capFilter === 'window') list = list.filter((l) => l.inWindow);
    else if (capFilter === 'action') list = list.filter((l) => l.needsAction);
    return list.sort((a, b) => (a.daysUntilDue ?? 999) - (b.daysUntilDue ?? 999));
  }, [cap.loans, capFilter]);

  // Filtered Capital collateral
  const filteredCollateral = useMemo(() => {
    const q = colSearch.trim().toLowerCase();
    return (cap.collateral || []).filter((c) => {
      if (!showZeroCollateral && c.shares <= 0 && !q) return false;
      if (q && !c.code.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cap.collateral, showZeroCollateral, colSearch]);

  // Live preview of Capital maintenance ratio when editing a stock's shares
  const previewCapRatio = useMemo(() => {
    if (!editingCode || !cap.summary.totalLoan) return null;
    const item = (cap.collateral || []).find((c) => c.code === editingCode);
    if (!item) return null;
    const nextShares = Math.max(0, Math.round(Number(sharesInput) || 0));
    const deltaMv = (nextShares - item.shares) * item.price;
    const nextMv = (cap.summary.pledgedMv || 0) + deltaMv;
    return +((nextMv / cap.summary.totalLoan) * 100).toFixed(2);
  }, [editingCode, sharesInput, cap.collateral, cap.summary]);

  // Filtered Yuanta lots
  const filteredYtLots = useMemo(() => {
    const order = { 借款中: 0, 額外擔保: 1, 自由庫存: 2 };
    return [...(yt.lots || [])]
      .filter((l) => ytFilter === 'all' || l.status === ytFilter)
      .sort((a, b) => {
        const oa = order[a.status] ?? 9;
        const ob = order[b.status] ?? 9;
        if (oa !== ob) return oa - ob;
        return (a.daysUntilDue ?? 999) - (b.daysUntilDue ?? 999);
      });
  }, [yt.lots, ytFilter]);

  const ytCounts = useMemo(() => {
    const c = { all: 0, 借款中: 0, 額外擔保: 0, 自由庫存: 0 };
    (yt.lots || []).forEach((l) => {
      c.all++;
      if (c[l.status] !== undefined) c[l.status]++;
    });
    return c;
  }, [yt.lots]);

  // Handlers
  const handleMarkCapPaid = (loan, clear = false) => {
    const dateVal = clear ? '' : todayISO();
    postPledge(
      {
        action: 'pledge_capital_mark_paid',
        rowIndex: loan.rowIndex,
        match: { startDate: loan.startDate, amount: loan.amount },
        paidDate: dateVal,
      },
      clear ? '已清除繳息日期註記' : `已註記繳息日期 (${dateVal})`,
      `cap-paid-${loan.rowIndex}`
    );
  };

  const handleSaveCapShares = async (item) => {
    const nextShares = Math.max(0, Math.round(Number(sharesInput) || 0));
    const ok = await postPledge(
      {
        action: 'pledge_capital_update_shares',
        code: item.code,
        shares: nextShares,
      },
      `${item.code} ${item.name} 設質股數已更新為 ${nextShares.toLocaleString()} 股`,
      `cap-col-${item.code}`
    );
    if (ok) setEditingCode(null);
  };

  const handleSubmitCapModal = async (e) => {
    e.preventDefault();
    const { mode, loan, origMatch, rowIndex } = capModal;
    if (!loan.startDate || !Number(loan.amount)) {
      showToast('請填寫起息日與借款金額', 'err');
      return;
    }
    const ok =
      mode === 'add'
        ? await postPledge(
            { action: 'pledge_capital_add_loan', loan },
            '已新增群益質押借款並自動套用試算表公式',
            'cap-modal'
          )
        : await postPledge(
            { action: 'pledge_capital_update_loan', rowIndex, match: origMatch, loan },
            '已更新群益質押借款資料',
            'cap-modal'
          );
    if (ok) setCapModal(null);
  };

  const handleDeleteCapLoan = (loan) => {
    if (!window.confirm(`確定刪除群益借款「${loan.startDate} / ${loan.plan} / $${loan.amount.toLocaleString()}」？`)) {
      return;
    }
    postPledge(
      {
        action: 'pledge_capital_delete_loan',
        rowIndex: loan.rowIndex,
        match: { startDate: loan.startDate, amount: loan.amount },
      },
      '已刪除該筆群益借款',
      `cap-del-${loan.rowIndex}`
    );
  };

  const handleYuantaRepledge = (lot) => {
    const today = todayISO();
    postPledge(
      {
        action: 'pledge_yuanta_repledge',
        rowIndex: lot.rowIndex,
        match: { code: lot.code, status: lot.status, startDate: lot.startDate },
        newDate: today,
      },
      `${lot.code} 額外擔保起息日已重設為 ${today}（重計 180 天）`,
      `yt-repledge-${lot.rowIndex}`
    );
  };

  const handleYuantaMarkHandled = (lot) => {
    const today = todayISO();
    postPledge(
      {
        action: 'pledge_yuanta_update_lot',
        rowIndex: lot.rowIndex,
        match: { code: lot.code, status: lot.status, startDate: lot.startDate },
        lot: { note: `已處理 ${today}` },
      },
      `已標記 ${lot.code} 借款為「已處理 ${today}」`,
      `yt-handle-${lot.rowIndex}`
    );
  };

  const handleSubmitYtModal = async (e) => {
    e.preventDefault();
    const { mode, lot, origMatch, rowIndex } = ytModal;
    if (!lot.code || !Number(lot.shares)) {
      showToast('請填寫標的代碼與股數', 'err');
      return;
    }
    const ok =
      mode === 'add'
        ? await postPledge(
            { action: 'pledge_yuanta_add_lot', lot },
            `已新增元大證金「${lot.code} ${Number(lot.shares).toLocaleString()} 股」`,
            'yt-modal'
          )
        : await postPledge(
            { action: 'pledge_yuanta_update_lot', rowIndex, match: origMatch, lot },
            `已更新元大證金「${lot.code}」資料`,
            'yt-modal'
          );
    if (ok) setYtModal(null);
  };

  const handleDeleteYtLot = (lot) => {
    if (!window.confirm(`確定刪除元大證金「${lot.code} / ${lot.shares.toLocaleString()} 股 (${lot.status})」？`)) {
      return;
    }
    postPledge(
      {
        action: 'pledge_yuanta_delete_lot',
        rowIndex: lot.rowIndex,
        match: { code: lot.code, status: lot.status, startDate: lot.startDate },
      },
      `已刪除元大證金 ${lot.code} 明細`,
      `yt-del-${lot.rowIndex}`
    );
  };

  const ratioColor = (r) => {
    if (r <= 167) return '#ef4444';
    if (r < 180) return '#f59e0b';
    return '#10b981';
  };

  return (
    <div className="space-y-5">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="fin-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            雙券商加權維持率
          </div>
          <div className="text-2xl font-bold mt-1 num" style={{ color: ratioColor(totalMaintRatio) }}>
            {totalMaintRatio.toFixed(2)}%
          </div>
          <div className="text-xs mt-1.5 flex items-center gap-2.5 flex-wrap" style={{ color: 'var(--text-muted)' }}>
            <span>
              群益 <b style={{ color: ratioColor(cap.summary.maintenanceRatio) }}>{cap.summary.maintenanceRatio}%</b>
            </span>
            <span>·</span>
            <span>
              元大 <b style={{ color: ratioColor(yt.summary.maintenanceRatio) }}>{yt.summary.maintenanceRatio}%</b>
            </span>
          </div>
        </div>

        <div className="fin-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            質押總借款餘額
          </div>
          <div className="text-2xl font-bold mt-1 num">{fmtMoney(totalLoan, unit, privacy)}</div>
          <div className="text-xs mt-1.5 flex items-center gap-2 flex-wrap" style={{ color: 'var(--text-muted)' }}>
            <span>群益 {fmtMoney(cap.summary.totalLoan, 'wan', privacy)}</span>
            <span>·</span>
            <span>元大 {fmtMoney(yt.summary.totalLoan, 'wan', privacy)}</span>
          </div>
        </div>

        <div className="fin-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            預估每月質押利息
          </div>
          <div className="text-2xl font-bold mt-1 num">{fmtMoney(totalMonthlyInt, 'exact', privacy)}</div>
          <div className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
            加權利率 <b style={{ color: 'var(--text-primary)' }}>{weightedAvgRate}%</b>（群益 {cap.summary.avgRate}% / 元大 3.92%）
          </div>
        </div>

        <div
          className="fin-card p-4"
          style={{
            borderColor: urgentItems.length > 0 ? 'rgba(245, 158, 11, 0.55)' : undefined,
            background: urgentItems.length > 0 ? 'var(--warn-bg)' : undefined,
          }}
        >
          <div className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <CalendarClock size={14} style={{ color: urgentItems.length > 0 ? 'var(--warn)' : '#10b981' }} />
            20 日內到期 / 待處理
          </div>
          <div
            className="text-2xl font-bold mt-1 num"
            style={{ color: urgentItems.length > 0 ? 'var(--warn)' : '#10b981' }}
          >
            {urgentItems.length} 筆
          </div>
          <div className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
            {urgentItems.length > 0
              ? `最近一筆剩 ${urgentItems[0].daysLeft} 天到期`
              : '目前 20 日內無未處理到期或重押件'}
          </div>
        </div>
      </div>

      {/* Urgent 20-Day Action Banner */}
      {urgentItems.length > 0 && (
        <div
          className="rounded-2xl p-4 border space-y-2.5"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'rgba(245, 158, 11, 0.45)',
          }}
        >
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--warn)' }}>
            <AlertTriangle size={16} />
            <span>20 日內到期展延 / 借新還舊 / 180 天重押提醒（共 {urgentItems.length} 筆待處理）</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {urgentItems.map((it) => (
              <div
                key={it.id}
                className="rounded-xl p-3 flex items-center justify-between gap-3 border"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="text-[11px] font-bold px-1.5 py-0.5 rounded"
                      style={{
                        background: it.broker === 'capital' ? 'rgba(220,38,38,0.16)' : 'rgba(37,99,235,0.18)',
                        color: it.broker === 'capital' ? '#f87171' : '#60a5fa',
                      }}
                    >
                      {it.brokerLabel}
                    </span>
                    <span className="text-xs font-bold">{it.title}</span>
                    <span
                      className="text-[11px] font-semibold px-1.5 py-0.5 rounded"
                      style={{
                        background: it.isCritical ? 'rgba(239,68,68,0.18)' : 'rgba(245,158,11,0.16)',
                        color: it.isCritical ? '#f87171' : '#fbbf24',
                      }}
                    >
                      {it.stage}
                    </span>
                  </div>
                  <div className="text-xs mt-1 num" style={{ color: 'var(--text-secondary)' }}>
                    到期日 {it.dueDate}（剩{' '}
                    <b style={{ color: it.daysLeft <= 5 ? '#ef4444' : 'var(--warn)' }}>{it.daysLeft} 天</b>）
                    {it.interest > 0 && ` · 應繳息 ${fmtMoney(it.interest, 'exact', privacy)}`}
                  </div>
                </div>
                {it.broker === 'capital' ? (
                  <button
                    onClick={() => handleMarkCapPaid(it.loan, false)}
                    disabled={busyKey === `cap-paid-${it.loan.rowIndex}`}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                    style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <CheckCircle2 size={13} />
                    {busyKey === `cap-paid-${it.loan.rowIndex}` ? '處理中...' : '標記已繳息'}
                  </button>
                ) : it.lot.status === '額外擔保' ? (
                  <button
                    onClick={() => handleYuantaRepledge(it.lot)}
                    disabled={busyKey === `yt-repledge-${it.lot.rowIndex}`}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                    style={{ background: '#2563eb', color: '#fff' }}
                  >
                    <RotateCcw size={13} />
                    {busyKey === `yt-repledge-${it.lot.rowIndex}` ? '更新中...' : '已重押(今日)'}
                  </button>
                ) : (
                  <button
                    onClick={() => handleYuantaMarkHandled(it.lot)}
                    disabled={busyKey === `yt-handle-${it.lot.rowIndex}`}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                    style={{ background: '#2563eb', color: '#fff' }}
                  >
                    <CheckCircle2 size={13} />
                    標記已處理
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 12-Month Pledge Interest & Refinance Peak Chart */}
      <div className="fin-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <CalendarClock size={15} style={{ color: 'var(--accent)' }} />
              未來 12 個月質押繳息與 18M 到期高峰行事曆
            </h3>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              柱狀為群益當月應繳展延息，紅點標籤為 18M 借新還舊／元大到期筆數，提早備妥資金與額度
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'var(--accent)' }} />
              群益應繳利息
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: '#ef4444' }} />
              18M 借新還舊高峰
            </span>
          </div>
        </div>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={peak12M} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                tickFormatter={(v) => (privacy ? '***' : v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                width={44}
              />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const row = payload[0]?.payload;
                  if (!row) return null;
                  const totalRefi = row.capRefiCount + row.ytRefiCount;
                  return (
                    <div
                      className="rounded-xl p-3 text-xs shadow-xl border space-y-1.5 max-w-xs"
                      style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      <div className="font-bold pb-1 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-subtle)' }}>
                        <span>{row.ym}</span>
                        <span className="num-mono" style={{ color: 'var(--accent)' }}>
                          息 {fmtMoney(row.capInterest, { unit: 'full', privacy })}
                        </span>
                      </div>
                      <div className="text-[11px] num-mono space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                        <div>群益展延：{row.capRenewCount} 筆 · 群益 18M 借新還舊：{row.capRefiCount} 筆</div>
                        <div>元大 18M 到期：{row.ytRefiCount} 筆{row.ytRefiPrincipal > 0 ? ` (${Math.round(row.ytRefiPrincipal / 10000)}萬)` : ''}</div>
                        {totalRefi > 0 && (
                          <div className="font-bold pt-1" style={{ color: '#f87171' }}>
                            本月 18M 到期本金合計：{fmtMoney(row.capRefiPrincipal + row.ytRefiPrincipal, { unit, privacy })}
                          </div>
                        )}
                      </div>
                      {row.details.length > 0 && (
                        <div className="pt-1 border-t text-[10px] space-y-0.5 max-h-28 overflow-y-auto" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                          {row.details.slice(0, 6).map((d, i) => (
                            <div key={i}>• {d}</div>
                          ))}
                          {row.details.length > 6 && <div>…另有 {row.details.length - 6} 筆</div>}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Bar dataKey="capInterest" name="群益應繳息" fill="var(--accent)" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* Highlight peak months with 18M refinances */}
        {peak12M.some((m) => m.capRefiCount + m.ytRefiCount > 0) && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
            {peak12M
              .filter((m) => m.capRefiCount + m.ytRefiCount > 0)
              .map((m) => (
                <span
                  key={m.ym}
                  className="px-2 py-0.5 rounded-lg num-mono font-semibold"
                  style={{ background: 'rgba(239, 68, 68, 0.14)', color: '#f87171' }}
                >
                  {m.ym}：18M 到期 {m.capRefiCount + m.ytRefiCount} 筆（{fmtMoney(m.capRefiPrincipal + m.ytRefiPrincipal, { unit: 'wan', privacy })}）
                </span>
              ))}
          </div>
        )}
      </div>

      {/* Broker Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
          <button
            onClick={() => setBroker('capital')}
            className="px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition"
            style={{
              background: broker === 'capital' ? 'rgba(220, 38, 38, 0.18)' : 'transparent',
              color: broker === 'capital' ? '#f87171' : 'var(--text-secondary)',
            }}
          >
            <Landmark size={15} />
            群益證券
            <span className="text-xs num opacity-90">{cap.summary.maintenanceRatio}%</span>
          </button>
          <button
            onClick={() => setBroker('yuanta')}
            className="px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition"
            style={{
              background: broker === 'yuanta' ? 'rgba(37, 99, 235, 0.22)' : 'transparent',
              color: broker === 'yuanta' ? '#60a5fa' : 'var(--text-secondary)',
            }}
          >
            <Landmark size={15} />
            元大證金
            <span className="text-xs num opacity-90">{yt.summary.maintenanceRatio}%</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {broker === 'capital' ? (
            <button
              onClick={() =>
                setCapModal({
                  mode: 'add',
                  loan: { startDate: todayISO(), amount: 100000, rate: 2.83, plan: '給利優' },
                })
              }
              className="px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Plus size={15} />
              新增群益借款
            </button>
          ) : (
            <button
              onClick={() =>
                setYtModal({
                  mode: 'add',
                  lot: {
                    startDate: todayISO(),
                    code: '00878',
                    shares: 10000,
                    loanAmount: 500000,
                    rate: 3.92,
                    status: '借款中',
                    note: '',
                  },
                })
              }
              className="px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Plus size={15} />
              新增元大質押 / 擔保
            </button>
          )}
        </div>
      </div>

      {/* ================= CAPITAL VIEW ================= */}
      {broker === 'capital' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 7 cols: Capital Loan Table */}
          <div className="xl:col-span-7 fin-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">群益證券借款明細（共 {cap.loans.length} 筆）</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  每 6 個月到期前 20 日可只繳息展延（最多 2 次），滿 18 個月需借新還舊 · 雙向同步「質押」表
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                {[
                  { id: 'all', label: `全部 (${cap.loans.length})` },
                  { id: 'window', label: `20日窗口 (${cap.loans.filter((l) => l.inWindow).length})` },
                  { id: 'action', label: `待處理 (${cap.loans.filter((l) => l.needsAction).length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setCapFilter(f.id)}
                    className="px-2.5 py-1 rounded-lg font-medium transition"
                    style={{
                      background: capFilter === f.id ? 'var(--accent)' : 'var(--bg-elevated)',
                      color: capFilter === f.id ? 'var(--accent-fg)' : 'var(--text-secondary)',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                    <th className="py-2 pr-2 font-medium">起息日 / 方案</th>
                    <th className="py-2 px-2 font-medium text-right">借款 & 利率</th>
                    <th className="py-2 px-2 font-medium">下次繳息 / 階段</th>
                    <th className="py-2 px-2 font-medium text-right">當次應繳息</th>
                    <th className="py-2 px-2 font-medium">處理狀態 (R欄)</th>
                    <th className="py-2 pl-2 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {filteredCapLoans.map((l) => (
                    <tr
                      key={`${l.rowIndex}-${l.startDate}-${l.amount}`}
                      style={{
                        background: l.needsAction
                          ? 'rgba(245, 158, 11, 0.10)'
                          : l.inWindow && l.isHandled
                            ? 'rgba(16, 185, 129, 0.06)'
                            : undefined,
                      }}
                    >
                      <td className="py-2.5 pr-2 whitespace-nowrap">
                        <div className="font-semibold num">{l.startDate}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {l.plan || '—'} · 滿期 {l.endDate}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap num">
                        <div className="font-bold">{fmtMoney(l.amount, 'exact', privacy)}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {l.rate}% · 月息 {fmtMoney(l.monthlyInterest, 'exact', privacy)}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold num">{l.nextDueDate}</span>
                          <span
                            className="text-[11px] font-bold px-1.5 py-0.5 rounded num"
                            style={{
                              background:
                                l.daysUntilDue <= 20
                                  ? l.isHandled
                                    ? 'rgba(16,185,129,0.16)'
                                    : 'rgba(239,68,68,0.18)'
                                  : 'var(--bg-elevated)',
                              color:
                                l.daysUntilDue <= 20
                                  ? l.isHandled
                                    ? '#10b981'
                                    : '#f87171'
                                  : 'var(--text-secondary)',
                            }}
                          >
                            {l.daysUntilDue}天
                          </span>
                        </div>
                        <div
                          className="text-[11px] mt-0.5"
                          style={{ color: l.isRefinanceDue ? '#f59e0b' : 'var(--text-muted)' }}
                        >
                          {l.stage}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap num font-semibold">
                        {fmtMoney(l.periodInterest, 'exact', privacy)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {l.isHandled ? (
                          <button
                            onClick={() => handleMarkCapPaid(l, true)}
                            title="點擊清除繳息註記"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                            style={{ background: 'rgba(16,185,129,0.16)', color: '#10b981' }}
                          >
                            <CheckCircle2 size={12} />
                            已繳 {l.paidDate.slice(5)}
                          </button>
                        ) : l.inWindow ? (
                          <button
                            onClick={() => handleMarkCapPaid(l, false)}
                            disabled={busyKey === `cap-paid-${l.rowIndex}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold"
                            style={{ background: 'var(--warn)', color: '#111' }}
                          >
                            <Check size={12} />
                            標記已繳息
                          </button>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {l.windowStartDate ? `${l.windowStartDate.slice(5)} 起可展` : '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() =>
                              setCapModal({
                                mode: 'edit',
                                rowIndex: l.rowIndex,
                                origMatch: { startDate: l.startDate, amount: l.amount },
                                loan: {
                                  startDate: l.startDate,
                                  amount: l.amount,
                                  rate: l.rate,
                                  plan: l.plan,
                                  paidDate: l.paidDate,
                                },
                              })
                            }
                            className="p-1.5 rounded-lg hover:opacity-80"
                            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                            title="編輯或借新還舊"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteCapLoan(l)}
                            className="p-1.5 rounded-lg hover:opacity-80"
                            style={{ background: 'var(--bg-elevated)', color: '#f87171' }}
                            title="刪除借款"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCapLoans.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                        目前篩選條件下無借款資料
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right 5 cols: Capital Collateral Pool (Shares inline edit) */}
          <div className="xl:col-span-5 fin-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">群益已設質擔保品（股數管理）</h3>
                <p className="text-xs mt-0.5 num" style={{ color: 'var(--text-muted)' }}>
                  已設質市值 <b style={{ color: 'var(--text-primary)' }}>{fmtMoney(cap.summary.pledgedMv, 'wan', privacy)}</b>
                  {' · '}實際維持率{' '}
                  <b style={{ color: ratioColor(cap.summary.maintenanceRatio) }}>{cap.summary.maintenanceRatio}%</b>
                  （全押上限 {cap.summary.maxRatio}%）
                </p>
              </div>
              <button
                onClick={() => setShowZeroCollateral((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium"
                style={{
                  background: showZeroCollateral ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: showZeroCollateral ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                {showZeroCollateral ? '顯示全部標的' : '僅看已設質'}
              </button>
            </div>

            {previewCapRatio !== null && (
              <div
                className="rounded-xl px-3 py-2 text-xs flex items-center justify-between"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--accent)' }}
              >
                <span>設質股數異動即時試算維持率：</span>
                <span className="font-bold num">
                  {cap.summary.maintenanceRatio}% →{' '}
                  <span style={{ color: ratioColor(previewCapRatio) }}>{previewCapRatio}%</span>
                </span>
              </div>
            )}

            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={colSearch}
                onChange={(e) => setColSearch(e.target.value)}
                placeholder="搜尋代碼或股名（例：00713、00937B）..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs border bg-transparent"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0" style={{ background: 'var(--bg-card)' }}>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                    <th className="py-2 pr-2 font-medium">標的</th>
                    <th className="py-2 px-2 font-medium text-right">現價</th>
                    <th className="py-2 px-2 font-medium text-right">已設質股數</th>
                    <th className="py-2 pl-2 font-medium text-right">擔保市值</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {filteredCollateral.map((c) => {
                    const isEd = editingCode === c.code;
                    return (
                      <tr key={c.code}>
                        <td className="py-2 pr-2 whitespace-nowrap">
                          <span className="font-bold num">{c.code}</span>
                          <span className="ml-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {c.name}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right num whitespace-nowrap">{c.price.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          {isEd ? (
                            <div className="inline-flex items-center gap-1 justify-end">
                              <input
                                type="number"
                                step="1000"
                                min="0"
                                value={sharesInput}
                                onChange={(e) => setSharesInput(e.target.value)}
                                className="w-24 px-2 py-1 rounded-lg text-right text-xs num border bg-transparent"
                                style={{ borderColor: 'var(--accent)' }}
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveCapShares(c);
                                  if (e.key === 'Escape') setEditingCode(null);
                                }}
                              />
                              <button
                                onClick={() => handleSaveCapShares(c)}
                                disabled={busyKey === `cap-col-${c.code}`}
                                className="p-1 rounded-lg"
                                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                                title="儲存"
                              >
                                <Check size={13} />
                              </button>
                              <button
                                onClick={() => setEditingCode(null)}
                                className="p-1 rounded-lg"
                                style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                                title="取消"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setEditingCode(c.code);
                                setSharesInput(String(c.shares));
                              }}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg hover:opacity-80 num font-semibold"
                              style={{ background: 'var(--bg-elevated)' }}
                              title="點擊修改設質股數"
                            >
                              <span>{c.shares.toLocaleString()} 股</span>
                              <Pencil size={11} style={{ color: 'var(--text-muted)' }} />
                            </button>
                          )}
                        </td>
                        <td className="py-2 pl-2 text-right num font-semibold whitespace-nowrap">
                          {fmtMoney(c.mv, 'exact', privacy)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= YUANTA VIEW ================= */}
      {broker === 'yuanta' && (
        <div className="space-y-4">
          <div className="fin-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">元大證金批次明細（統一以股數顯示，雙向自動換算張數回寫）</h3>
                <p className="text-xs mt-0.5 num" style={{ color: 'var(--text-muted)' }}>
                  擔保總市值 <b style={{ color: 'var(--text-primary)' }}>{fmtMoney(yt.summary.collateralMv, 'wan', privacy)}</b>
                  {' · '}累計融資息 <b style={{ color: 'var(--text-primary)' }}>{fmtMoney(yt.summary.accruedInterest, 'exact', privacy)}</b>
                  {' · '}整體維持率 <b style={{ color: ratioColor(yt.summary.maintenanceRatio) }}>{yt.summary.maintenanceRatio}%</b>
                  （含自由庫存 {yt.summary.accountRatio}%）
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs flex-wrap">
                {[
                  { id: 'all', label: `全部 (${ytCounts.all})` },
                  { id: '借款中', label: `借款中 (${ytCounts['借款中']})` },
                  { id: '額外擔保', label: `額外擔保 (${ytCounts['額外擔保']})` },
                  { id: '自由庫存', label: `自由庫存 (${ytCounts['自由庫存']})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setYtFilter(f.id)}
                    className="px-2.5 py-1 rounded-lg font-medium transition"
                    style={{
                      background: ytFilter === f.id ? 'var(--accent)' : 'var(--bg-elevated)',
                      color: ytFilter === f.id ? 'var(--accent-fg)' : 'var(--text-secondary)',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                    <th className="py-2 pr-2 font-medium">狀態</th>
                    <th className="py-2 px-2 font-medium">標的 / 起息日</th>
                    <th className="py-2 px-2 font-medium text-right">股數</th>
                    <th className="py-2 px-2 font-medium text-right">現價 / 市值</th>
                    <th className="py-2 px-2 font-medium text-right">借款 & 利率</th>
                    <th className="py-2 px-2 font-medium text-right">單筆維持率</th>
                    <th className="py-2 px-2 font-medium">18M 到期倒數</th>
                    <th className="py-2 px-2 font-medium">備註</th>
                    <th className="py-2 pl-2 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {filteredYtLots.map((lot) => {
                    const stColor =
                      lot.status === '借款中'
                        ? { bg: 'rgba(37,99,235,0.18)', fg: '#60a5fa' }
                        : lot.status === '額外擔保'
                          ? { bg: 'rgba(245,158,11,0.18)', fg: '#fbbf24' }
                          : { bg: 'var(--bg-elevated)', fg: 'var(--text-secondary)' };
                    const isYtDueSoon =
                      (lot.status === '借款中' || lot.status === '額外擔保') &&
                      lot.daysUntilDue !== null &&
                      lot.daysUntilDue <= 20 &&
                      !lot.isHandled;
                    return (
                      <tr
                        key={`${lot.rowIndex}-${lot.code}-${lot.startDate}`}
                        style={{ background: isYtDueSoon ? 'rgba(245, 158, 11, 0.10)' : undefined }}
                      >
                        <td className="py-2.5 pr-2 whitespace-nowrap">
                          <span
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                            style={{ background: stColor.bg, color: stColor.fg }}
                          >
                            {lot.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="font-bold num">{lot.code}</div>
                          <div className="text-[11px] num" style={{ color: 'var(--text-muted)' }}>
                            {lot.startDate || '無起息日'}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap num">
                          <div className="font-bold">{lot.shares.toLocaleString()} 股</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            ({lot.lots} 張)
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap num">
                          <div className="font-semibold">{fmtMoney(lot.mv, 'exact', privacy)}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            @{lot.price.toFixed(2)}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap num">
                          {lot.loanAmount > 0 ? (
                            <>
                              <div className="font-bold">{fmtMoney(lot.loanAmount, 'exact', privacy)}</div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {lot.rate}%
                              </div>
                            </>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap num font-bold">
                          {lot.loanAmount > 0 ? (
                            <div>
                              <span style={{ color: ratioColor(lot.lotRatio) }}>{lot.lotRatio.toFixed(2)}%</span>
                              {lot.refinancePreview && (
                                <div
                                  className="text-[10px] font-semibold mt-0.5"
                                  style={{ color: 'var(--warn)' }}
                                  title={`借新還舊拉至 250% 預估自備款：本金差額 ${fmtMoney(lot.refinancePreview.principalPay, 'exact', privacy)} ＋ 18M 息約 ${fmtMoney(lot.refinancePreview.estInterest, 'exact', privacy)}（已於到期前 20 日自動預約至國泰世華帳本並每日隨收盤價更新）`}
                                >
                                  250%備款 {fmtMoney(lot.refinancePreview.totalCash, 'wan', privacy)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>無借款</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {lot.status === '借款中' || lot.status === '額外擔保' ? (
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold num">{lot.endDate || '—'}</span>
                                {lot.daysUntilDue !== null && (
                                  <span
                                    className="text-[11px] font-bold px-1.5 py-0.5 rounded num"
                                    style={{
                                      background: lot.daysUntilDue <= 20 ? 'rgba(239,68,68,0.18)' : 'var(--bg-elevated)',
                                      color: lot.daysUntilDue <= 20 ? '#f87171' : 'var(--text-secondary)',
                                    }}
                                  >
                                    {lot.daysUntilDue >= 0 ? `剩 ${lot.daysUntilDue}天` : `逾期 ${Math.abs(lot.daysUntilDue)}天`}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {lot.status === '額外擔保' ? '18 個月到期 (延押/取回)' : '18 個月到期 (借新還舊)'}
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 max-w-[140px] truncate" style={{ color: 'var(--text-secondary)' }}>
                          {lot.note || '—'}
                        </td>
                        <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {lot.status === '額外擔保' && (
                              <button
                                onClick={() => handleYuantaRepledge(lot)}
                                disabled={busyKey === `yt-repledge-${lot.rowIndex}`}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                                style={{ background: 'rgba(37,99,235,0.2)', color: '#60a5fa' }}
                                title="已於元大 App 重新提供擔保品，將起息日更新為今日以重計 180 天"
                              >
                                <RotateCcw size={11} />
                                重押
                              </button>
                            )}
                            <button
                              onClick={() =>
                                setYtModal({
                                  mode: 'edit',
                                  rowIndex: lot.rowIndex,
                                  origMatch: { code: lot.code, status: lot.status, startDate: lot.startDate },
                                  lot: {
                                    startDate: lot.startDate || todayISO(),
                                    code: lot.code,
                                    shares: lot.shares,
                                    loanAmount: lot.loanAmount,
                                    rate: lot.rate || 3.92,
                                    status: lot.status,
                                    note: lot.note || '',
                                  },
                                })
                              }
                              className="p-1.5 rounded-lg hover:opacity-80"
                              style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                              title="編輯明細"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              onClick={() => handleDeleteYtLot(lot)}
                              className="p-1.5 rounded-lg hover:opacity-80"
                              style={{ background: 'var(--bg-elevated)', color: '#f87171' }}
                              title="刪除明細"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Yuanta 180-day Re-pledge Operation Cheat Sheet */}
          <div className="fin-card p-4">
            <div className="flex items-center gap-2 text-xs font-bold mb-2" style={{ color: '#60a5fa' }}>
              <Info size={15} />
              <span>元大證金「無借款額外擔保」滿 180 天處理小抄</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  方式 1：原地重押（重計 180 天）
                </div>
                <p>
                  於元大 App 按【維持率】→【提升維持率】→【提供擔保品】把該股票再押一次（不額外提升維持率，但系統會重計
                  180 天），完成後點擊上方該列的「重押」按鈕同步更新日期。
                </p>
              </div>
              <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  方式 2：取回原券商（維持率充裕時）
                </div>
                <p>
                  於元大 App 按【我的庫存】→【已借款商品】→【申請取回股票】先匯回原券商（需確認整戶維持率仍安全），無需新增借款或重押。
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= CAPITAL ADD / EDIT MODAL ================= */}
      {capModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="fin-card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {capModal.mode === 'add' ? '新增群益證券質押借款' : '編輯群益質押借款 / 借新還舊'}
              </h3>
              <button onClick={() => setCapModal(null)} className="p-1 rounded-lg" style={{ color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitCapModal} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    起息日
                  </label>
                  <input
                    type="date"
                    required
                    value={capModal.loan.startDate}
                    onChange={(e) => setCapModal((m) => ({ ...m, loan: { ...m.loan, startDate: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    方案 / 備註
                  </label>
                  <input
                    type="text"
                    value={capModal.loan.plan}
                    onChange={(e) => setCapModal((m) => ({ ...m, loan: { ...m.loan, plan: e.target.value } }))}
                    placeholder="如：給利優、大福貸"
                    className="w-full px-3 py-2 rounded-xl border bg-transparent"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    借款金額 (元)
                  </label>
                  <input
                    type="number"
                    required
                    min="1000"
                    step="1000"
                    value={capModal.loan.amount}
                    onChange={(e) => setCapModal((m) => ({ ...m, loan: { ...m.loan, amount: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    年利率 (%)
                  </label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    value={capModal.loan.rate}
                    onChange={(e) => setCapModal((m) => ({ ...m, loan: { ...m.loan, rate: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              </div>
              {capModal.mode === 'edit' && (
                <div className="rounded-xl p-3 flex items-center justify-between" style={{ background: 'var(--bg-elevated)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>18 個月到期借新還舊？</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCapModal((m) => ({
                        ...m,
                        loan: { ...m.loan, startDate: todayISO(), clearPaidDate: true, paidDate: '' },
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg font-semibold"
                    style={{ background: 'rgba(245,158,11,0.2)', color: '#fbbf24' }}
                  >
                    一鍵以今日重計起息
                  </button>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCapModal(null)}
                  className="px-4 py-2 rounded-xl font-semibold"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busyKey === 'cap-modal'}
                  className="px-4 py-2 rounded-xl font-bold"
                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {busyKey === 'cap-modal' ? '寫入中...' : '確認並寫回試算表'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= YUANTA ADD / EDIT MODAL ================= */}
      {ytModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="fin-card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {ytModal.mode === 'add' ? '新增元大證金質押 / 擔保品' : '編輯元大證金批次'}
              </h3>
              <button onClick={() => setYtModal(null)} className="p-1 rounded-lg" style={{ color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitYtModal} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    狀態
                  </label>
                  <select
                    value={ytModal.lot.status}
                    onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, status: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-card)' }}
                  >
                    <option value="借款中">借款中</option>
                    <option value="額外擔保">額外擔保 (180天追蹤)</option>
                    <option value="自由庫存">自由庫存</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    標的代碼
                  </label>
                  <input
                    type="text"
                    required
                    value={ytModal.lot.code}
                    onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, code: e.target.value.trim() } }))}
                    placeholder="如：00878、00713"
                    className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    股數（自動換算張數回寫）
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1000"
                    value={ytModal.lot.shares}
                    onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, shares: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    起息日 {ytModal.lot.status === '自由庫存' && '(自由庫存免填)'}
                  </label>
                  <input
                    type="date"
                    disabled={ytModal.lot.status === '自由庫存'}
                    value={ytModal.lot.startDate}
                    onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, startDate: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent num disabled:opacity-40"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              </div>
              {ytModal.lot.status === '借款中' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      借款金額 (元)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      value={ytModal.lot.loanAmount}
                      onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, loanAmount: e.target.value } }))}
                      className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  </div>
                  <div>
                    <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      年利率 (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={ytModal.lot.rate}
                      onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, rate: e.target.value } }))}
                      className="w-full px-3 py-2 rounded-xl border bg-transparent num"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  備註（填「已處理」可暫時關閉到期警示）
                </label>
                <input
                  type="text"
                  value={ytModal.lot.note}
                  onChange={(e) => setYtModal((m) => ({ ...m, lot: { ...m.lot, note: e.target.value } }))}
                  placeholder="選填"
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setYtModal(null)}
                  className="px-4 py-2 rounded-xl font-semibold"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busyKey === 'yt-modal'}
                  className="px-4 py-2 rounded-xl font-bold"
                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {busyKey === 'yt-modal' ? '寫入中...' : '確認並寫回試算表'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border flex items-center gap-2"
          style={{
            background: toast.type === 'err' ? '#7f1d1d' : '#064e3b',
            borderColor: toast.type === 'err' ? '#ef4444' : '#10b981',
            color: '#fff',
          }}
        >
          {toast.type === 'err' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
