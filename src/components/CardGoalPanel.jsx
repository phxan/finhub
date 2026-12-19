import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  RefreshCw,
  ExternalLink,
  Sparkles,
  CalendarRange,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';
import { gasPost } from '../utils/gasApi';

const GANTT_COLORS = [
  { bg: 'rgba(59, 130, 246, 0.28)', border: 'rgba(96, 165, 250, 0.65)', text: '#93c5fd' },
  { bg: 'rgba(16, 185, 129, 0.26)', border: 'rgba(52, 211, 153, 0.65)', text: '#6ee7b7' },
  { bg: 'rgba(212, 175, 106, 0.28)', border: 'rgba(212, 175, 106, 0.72)', text: '#fde68a' },
  { bg: 'rgba(168, 85, 247, 0.28)', border: 'rgba(192, 132, 252, 0.65)', text: '#d8b4fe' },
  { bg: 'rgba(244, 63, 94, 0.25)', border: 'rgba(251, 113, 133, 0.65)', text: '#fda4af' },
  { bg: 'rgba(14, 165, 233, 0.26)', border: 'rgba(56, 189, 248, 0.65)', text: '#7dd3fc' },
];

function addMonthsYm(ym, offset) {
  const parts = String(ym || '').split('-').map(Number);
  if (parts.length < 2 || !parts[0]) return '';
  const dt = new Date(parts[0], (parts[1] || 1) - 1 + offset, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export default function CardGoalPanel({
  data,
  unit,
  privacy,
  apiUrl,
  authToken,
  syncing,
  onRefresh,
  onCardGoalUpdated,
}) {
  const cardGoal = data?.cardGoal;
  const [includeExpected, setIncludeExpected] = useState(false); // 預設不計入明年預期大額(6萬)，方便評估提早達標！
  const [targetFinishYm, setTargetFinishYm] = useState('2027-08'); // 可選提早達標月份 (2027-05 ~ 2027-08)
  const [editingMonth, setEditingMonth] = useState(null); // { rowIndex, ym, billedAmount, expectedLarge, note }
  const [instModal, setInstModal] = useState(null); // null | { mode: 'add'|'edit', inst }
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const callCardApi = async (payload, okMsg) => {
    setBusy(true);
    try {
      const json = await gasPost(apiUrl, authToken, payload);
      if (json && json.ok) {
        if (onCardGoalUpdated && json.cardGoal) onCardGoalUpdated(json.cardGoal);
        showToast(okMsg || '已同步寫回雲端', 'ok');
        return true;
      }
      showToast(`寫入失敗：${json?.error || '未知錯誤'}`, 'err');
      return false;
    } catch (err) {
      showToast(`連線失敗：${err.message || String(err)}`, 'err');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const target = cardGoal?.target || 360000;
  const lastSettledYm = cardGoal?.lastSettledYm || '2027-01';
  const activeUnbilledYm = cardGoal?.activeUnbilledYm || '2027-02';
  const installments = cardGoal?.installments || [];

  // Active 12-month window (rows with targetSpend > 0 or ym >= 2026-09)
  const activeMonths = useMemo(() => {
    const all = cardGoal?.months || [];
    const filtered = all.filter((m) => m.ym >= '2026-09');
    return filtered.length > 0 ? filtered : all;
  }, [cardGoal]);

  // Compute installment matrix by month
  const ganttMonths = useMemo(() => {
    const start = lastSettledYm || '2027-01';
    return Array.from({ length: 12 }, (_, i) => addMonthsYm(start, i));
  }, [lastSettledYm]);

  const instSumByYm = useMemo(() => {
    const map = {};
    installments.forEach((inst) => {
      if (!inst.startYm || !inst.monthlyAmount) return;
      for (let p = 0; p < inst.totalPeriods; p++) {
        const ym = addMonthsYm(inst.startYm, p);
        if (!ym) continue;
        map[ym] = (map[ym] || 0) + inst.monthlyAmount;
      }
    });
    return map;
  }, [installments]);

  // Progress breakdown
  const progress = useMemo(() => {
    let settledSum = 0;
    let unbilledAndFutureSum = 0;
    let expectedLargeSum = 0;
    let remainingOpenMonths = 0;

    activeMonths.forEach((m) => {
      if (m.ym <= lastSettledYm) {
        settledSum += m.billedAmount || 0;
      } else {
        unbilledAndFutureSum += m.billedAmount || 0;
        remainingOpenMonths += 1;
      }
      if (m.ym > lastSettledYm) {
        expectedLargeSum += m.expectedLarge || 0;
      }
    });

    const activeExpected = includeExpected ? expectedLargeSum : 0;
    const totalCommitted = settledSum + unbilledAndFutureSum;
    const totalEffective = totalCommitted + activeExpected;
    const gapRaw = Math.max(0, target - totalCommitted);
    const gapEffective = Math.max(0, target - totalEffective);

    // 計算距離使用者選定的「目標達標月份（含該月帳單）」：嚴格只計入 <= targetFinishYm 的已出帳、分期與預期大額，排除 targetFinishYm 之後才入帳的分期！
    let committedUpToTarget = 0;
    let expectedUpToTarget = 0;
    let excludedFutureInst = 0;
    let monthsUntilTarget = 0;

    activeMonths.forEach((m) => {
      if (m.ym <= targetFinishYm) {
        committedUpToTarget += m.billedAmount || 0;
        if (m.ym > lastSettledYm) {
          monthsUntilTarget += 1;
          expectedUpToTarget += m.expectedLarge || 0;
        }
      } else {
        excludedFutureInst += m.billedAmount || 0;
      }
    });

    const effectiveUpToTarget = committedUpToTarget + (includeExpected ? expectedUpToTarget : 0);
    const gapForTarget = Math.max(0, target - effectiveUpToTarget);
    const divisor = Math.max(1, monthsUntilTarget || remainingOpenMonths);
    const avgPerTargetMonth = Math.ceil(gapForTarget / divisor);

    return {
      settledSum,
      unbilledAndFutureSum,
      expectedLargeSum,
      activeExpected,
      totalCommitted,
      totalEffective,
      committedPct: Math.min(100, (totalCommitted / target) * 100),
      effectivePct: Math.min(100, (totalEffective / target) * 100),
      settledPct: Math.min(100, (settledSum / target) * 100),
      futurePct: Math.min(100 - Math.min(100, (settledSum / target) * 100), (unbilledAndFutureSum / target) * 100),
      expectedPct: Math.min(
        100 - Math.min(100, (totalCommitted / target) * 100),
        (activeExpected / target) * 100
      ),
      gapRaw,
      gapEffective,
      gapForTarget,
      excludedFutureInst,
      remainingOpenMonths,
      monthsUntilTarget: divisor,
      avgPerTargetMonth,
    };
  }, [activeMonths, lastSettledYm, target, includeExpected, targetFinishYm]);

  const handleSaveMonthEdit = async () => {
    if (!editingMonth) return;
    const ok = await callCardApi(
      {
        action: 'card_update_month',
        rowIndex: editingMonth.rowIndex,
        billedAmount: editingMonth.billedAmount,
        expectedLarge: editingMonth.expectedLarge,
        note: editingMonth.note,
      },
      `已更新 ${editingMonth.ym} 刷卡進度並寫回「信用卡活動確認」`
    );
    if (ok) setEditingMonth(null);
  };

  const handleSubmitInstModal = async (e) => {
    e.preventDefault();
    const { inst } = instModal;
    if (!inst.name.trim() || !Number(inst.monthlyAmount) || !inst.startYm) {
      showToast('請填寫項目名稱、每期金額與起始月份', 'err');
      return;
    }
    const ok = await callCardApi(
      { action: 'card_save_installment', installment: inst },
      `已儲存分期「${inst.name}」並自動同步未來月份加總`
    );
    if (ok) setInstModal(null);
  };

  const handleDeleteInst = async (inst) => {
    if (!window.confirm(`確定刪除分期「${inst.name} ($${inst.monthlyAmount.toLocaleString()}/期)」？`)) return;
    await callCardApi(
      { action: 'card_delete_installment', installmentId: inst.id },
      `已刪除分期「${inst.name}」並同步更新未來月份`
    );
  };

  if (!cardGoal) {
    return (
      <div className="fin-card rounded-2xl p-8 text-center max-w-xl mx-auto mt-6">
        <CreditCard size={34} className="mx-auto mb-3" style={{ color: 'var(--accent)' }} />
        <h3 className="text-base font-bold mb-2">鼎極卡 36 萬進度模組載入中</h3>
        <p className="text-xs mb-4" style={{ color: 'var(--text-secondary)' }}>
          請點擊重新同步以載入「信用卡使用整理」的 36 萬進度與分期甘特圖。
        </p>
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={syncing}
            className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            立即同步
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Hero: LINE Pay 鼎極卡 36萬 Progress Card */}
      <div
        className="fin-card rounded-2xl p-5 border space-y-4"
        style={{
          background: 'linear-gradient(135deg, rgba(212, 175, 106, 0.10) 0%, var(--bg-card) 55%, rgba(16, 185, 129, 0.08) 100%)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles size={16} style={{ color: '#d4af6a' }} />
              <h3 className="text-base font-extrabold tracking-tight">
                中信 LINE Pay 鼎極卡・年度 36 萬達標戰情
              </h3>
              <span
                className="text-[11px] font-bold px-2 py-0.5 rounded-full num-mono"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {progress.committedPct.toFixed(2)}%
              </span>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              結帳週期：每月 18 日結帳（目前已出帳至 <b className="num-mono">{lastSettledYm}</b>，本期未出帳 <b className="num-mono">{activeUnbilledYm}</b>）
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {progress.expectedLargeSum > 0 && (
              <label
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer select-none"
                style={{
                  background: includeExpected ? 'rgba(168, 85, 247, 0.16)' : 'var(--bg-elevated)',
                  borderColor: includeExpected ? 'rgba(192, 132, 252, 0.55)' : 'var(--border-subtle)',
                  color: includeExpected ? '#d8b4fe' : 'var(--text-secondary)',
                }}
                title="預設不計入明年預期大額保費，方便評估是否能靠一般消費與分期提早達標"
              >
                <input
                  type="checkbox"
                  checked={includeExpected}
                  onChange={(e) => setIncludeExpected(e.target.checked)}
                  className="rounded"
                />
                <span>計入預期大額 ({fmtMoney(progress.expectedLargeSum, { unit: 'wan', privacy })})</span>
              </label>
            )}
            {cardGoal.sheetUrl && (
              <a
                href={cardGoal.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border hover:opacity-90"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <ExternalLink size={13} />
                開啟原表
              </a>
            )}
          </div>
        </div>

        {/* 3-Segment Progress Bar */}
        <div className="space-y-2">
          <div className="h-3.5 w-full rounded-full overflow-hidden flex" style={{ background: 'var(--bg-elevated)' }}>
            <div
              className="h-full transition-all"
              style={{ width: `${progress.settledPct}%`, background: '#d4af6a' }}
              title={`已出帳實際：${fmtMoney(progress.settledSum, { unit: 'full', privacy })}`}
            />
            <div
              className="h-full transition-all"
              style={{ width: `${progress.futurePct}%`, background: '#38bdf8' }}
              title={`本期未出帳＋未來已知分期：${fmtMoney(progress.unbilledAndFutureSum, { unit: 'full', privacy })}`}
            />
            {includeExpected && progress.expectedPct > 0 && (
              <div
                className="h-full transition-all"
                style={{
                  width: `${progress.expectedPct}%`,
                  background: 'repeating-linear-gradient(45deg, rgba(168,85,247,0.55), rgba(168,85,247,0.55) 6px, rgba(168,85,247,0.22) 6px, rgba(168,85,247,0.22) 12px)',
                }}
                title={`預期大額（如保費）：${fmtMoney(progress.expectedLargeSum, { unit: 'full', privacy })}`}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] num-mono">
            <div className="flex flex-wrap items-center gap-3" style={{ color: 'var(--text-secondary)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: '#d4af6a' }} />
                已出帳 <b>{fmtMoney(progress.settledSum, { unit: 'full', privacy })}</b>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: '#38bdf8' }} />
                未出帳＋分期 <b>{fmtMoney(progress.unbilledAndFutureSum, { unit: 'full', privacy })}</b>
              </span>
              {includeExpected && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: '#a855f7' }} />
                  預期大額 <b>{fmtMoney(progress.expectedLargeSum, { unit: 'full', privacy })}</b>
                </span>
              )}
            </div>
            <span style={{ color: 'var(--text-muted)' }}>目標 {fmtMoney(target, { unit: 'full', privacy })}</span>
          </div>
        </div>

        {/* 4 Summary KPI Pills + Early Achievement Target Selector */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
            <div style={{ color: 'var(--text-muted)' }}>目前帳上累計（不含預期大額）</div>
            <div className="text-lg font-extrabold num-mono mt-0.5" style={{ color: '#d4af6a' }}>
              {fmtMoney(progress.totalCommitted, { unit: 'full', privacy })}
            </div>
            <div className="text-[11px] num-mono" style={{ color: 'var(--text-secondary)' }}>
              已達成 {progress.committedPct.toFixed(2)}%
            </div>
          </div>

          <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
            <div style={{ color: 'var(--text-muted)' }}>
              {includeExpected ? '計入預期大額後剩餘缺口' : '純消費剩餘缺口（不計 6 萬）'}
            </div>
            <div className="text-lg font-extrabold num-mono mt-0.5" style={{ color: progress.gapEffective === 0 ? 'var(--up)' : 'var(--warn)' }}>
              {fmtMoney(progress.gapEffective, { unit: 'full', privacy })}
            </div>
            <div className="text-[11px] num-mono" style={{ color: 'var(--text-secondary)' }}>
              {includeExpected ? `已扣預期大額 ${fmtMoney(progress.expectedLargeSum, { unit: 'wan', privacy })}` : '不依賴明年 8 月保費'}
            </div>
          </div>

          <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
            <div className="flex items-center justify-between gap-1">
              <span style={{ color: 'var(--text-muted)' }}>提早達標試算</span>
              <select
                value={targetFinishYm}
                onChange={(e) => setTargetFinishYm(e.target.value)}
                className="text-[10px] font-bold px-1.5 py-0.5 rounded border num-mono"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <option value="2027-04">含27/04 (早4月)</option>
                <option value="2027-05">含27/05 (早3月)</option>
                <option value="2027-06">含27/06 (早2月)</option>
                <option value="2027-07">含27/07 (早1月)</option>
                <option value="2027-08">含27/08 (準時)</option>
              </select>
            </div>
            <div className="text-lg font-extrabold num-mono mt-0.5" style={{ color: '#38bdf8' }}>
              {fmtMoney(progress.avgPerTargetMonth, { unit: 'full', privacy })}
              <span className="text-xs font-medium">/月</span>
            </div>
            <div className="text-[11px] num-mono" style={{ color: 'var(--text-secondary)' }}>
              至 {targetFinishYm.slice(2)} 共 {progress.monthsUntilTarget} 期・缺口 {fmtMoney(progress.gapForTarget, { unit: 'full', privacy })}
            </div>
            {progress.excludedFutureInst > 0 && (
              <div className="text-[10px] num-mono mt-0.5" style={{ color: 'var(--warn)' }}>
                已排除 {addMonthsYm(targetFinishYm, 1).slice(2)} 後分期 {fmtMoney(progress.excludedFutureInst, { unit: 'full', privacy })}
              </div>
            )}
          </div>

          <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
            <div style={{ color: 'var(--text-muted)' }}>進行中分期（{installments.length} 筆）</div>
            <div className="text-lg font-extrabold num-mono mt-0.5">
              {fmtMoney(instSumByYm[activeUnbilledYm] || 0, { unit: 'full', privacy })}
            </div>
            <div className="text-[11px] num-mono" style={{ color: 'var(--text-secondary)' }}>
              {activeUnbilledYm} 本期基本盤分期額
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Gantt-Style Installment Matrix (第一欄項目，第二欄起每月一欄) */}
      <div className="fin-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <CalendarRange size={16} style={{ color: 'var(--accent)' }} />
              分期管理甘特圖（1 欄＝1 個月，新增／編輯自動同步未來月份）
            </h3>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              色塊橫條直覺呈現每筆分期的期數進度與結束月份（末期標示「終」）；異動時自動更新 {addMonthsYm(activeUnbilledYm, 1)} 起未來月份加總
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                callCardApi(
                  { action: 'card_sync_installments' },
                  `已重新將 ${addMonthsYm(activeUnbilledYm, 1)} 起每月分期加總同步至原表`
                )
              }
              disabled={busy}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 hover:opacity-90"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
              同步未來月份
            </button>
            <button
              onClick={() =>
                setInstModal({
                  mode: 'add',
                  inst: {
                    id: '',
                    name: '',
                    monthlyAmount: '',
                    totalPeriods: 6,
                    startYm: activeUnbilledYm,
                    note: '',
                  },
                })
              }
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Plus size={14} />
              新增分期
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <table className="w-full text-xs border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th
                  className="py-2 pr-3 text-left font-semibold sticky left-0 z-10 w-48"
                  style={{ background: 'var(--bg-sidebar)' }}
                >
                  分期項目 / 操作
                </th>
                {ganttMonths.map((ym) => {
                  const isAct = ym === activeUnbilledYm;
                  const isSet = ym <= lastSettledYm;
                  return (
                    <th
                      key={ym}
                      className="py-2 px-1 text-center font-semibold num-mono whitespace-nowrap"
                      style={{
                        color: isAct ? 'var(--accent)' : isSet ? 'var(--text-muted)' : 'var(--text-secondary)',
                      }}
                    >
                      <div>{ym.slice(2)}</div>
                      {isAct && (
                        <div className="text-[9px] font-bold" style={{ color: 'var(--accent)' }}>
                          本期未出
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {installments.map((inst, rowIdx) => {
                const pal = GANTT_COLORS[rowIdx % GANTT_COLORS.length];
                const endYm = addMonthsYm(inst.startYm, inst.totalPeriods - 1);
                return (
                  <tr key={inst.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td
                      className="py-2 pr-2 sticky left-0 z-10"
                      style={{ background: 'var(--bg-sidebar)' }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="font-bold truncate">{inst.name}</div>
                          <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                            {fmtMoney(inst.monthlyAmount, { unit: 'full', privacy })}/期 · {inst.totalPeriods}期 ({endYm.slice(2)}終)
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => setInstModal({ mode: 'edit', inst: { ...inst } })}
                            className="p-1 rounded hover:opacity-80"
                            style={{ color: 'var(--text-secondary)' }}
                            title="編輯分期"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            onClick={() => handleDeleteInst(inst)}
                            className="p-1 rounded hover:opacity-80"
                            style={{ color: '#f87171' }}
                            title="刪除分期"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </td>
                    {ganttMonths.map((ym) => {
                      // Calculate which period (1..totalPeriods) falls on `ym`
                      let periodNum = 0;
                      for (let p = 0; p < inst.totalPeriods; p++) {
                        if (addMonthsYm(inst.startYm, p) === ym) {
                          periodNum = p + 1;
                          break;
                        }
                      }
                      const isActive = periodNum > 0;
                      const isFirst = periodNum === 1;
                      const isLast = periodNum === inst.totalPeriods;
                      const isPast = ym <= lastSettledYm;

                      return (
                        <td key={ym} className="py-1.5 px-0.5 text-center align-middle">
                          {isActive ? (
                            <div
                              className="py-1 px-1 text-[10px] num-mono font-semibold leading-tight transition"
                              style={{
                                background: pal.bg,
                                borderTop: `1px solid ${pal.border}`,
                                borderBottom: `1px solid ${pal.border}`,
                                borderLeft: isFirst ? `2px solid ${pal.border}` : undefined,
                                borderRight: isLast ? `2px solid ${pal.border}` : undefined,
                                borderRadius: `${isFirst ? '6px' : '2px'} ${isLast ? '6px' : '2px'} ${isLast ? '6px' : '2px'} ${isFirst ? '6px' : '2px'}`,
                                color: pal.text,
                                opacity: isPast ? 0.55 : 1,
                              }}
                              title={`${inst.name}｜${ym} 第 ${periodNum}/${inst.totalPeriods} 期：$${inst.monthlyAmount.toLocaleString()}`}
                            >
                              <div className="flex items-center justify-center gap-0.5">
                                <span>{periodNum}/{inst.totalPeriods}</span>
                                {isLast && (
                                  <span
                                    className="px-1 rounded text-[9px] font-extrabold"
                                    style={{ background: '#ef4444', color: '#fff' }}
                                  >
                                    終
                                  </span>
                                )}
                              </div>
                              <div className="text-[9px] opacity-90">
                                {privacy ? '***' : `$${inst.monthlyAmount.toLocaleString()}`}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] opacity-20">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}

              {/* Bottom Monthly Installment Sum Row */}
              <tr className="font-extrabold" style={{ background: 'var(--bg-elevated)' }}>
                <td className="py-2.5 px-2 sticky left-0 z-10" style={{ background: 'var(--bg-elevated)' }}>
                  每月分期合計
                </td>
                {ganttMonths.map((ym) => {
                  const sum = instSumByYm[ym] || 0;
                  return (
                    <td
                      key={ym}
                      className="py-2.5 px-1 text-center num-mono text-[11px]"
                      style={{ color: sum > 0 ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      {sum > 0 ? (privacy ? '***' : `$${sum.toLocaleString()}`) : '—'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 3: 12-Month Detailed Progress Table (雙向回寫 信用卡活動確認!G5:M18) */}
      <div className="fin-card rounded-2xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold">12 個月刷卡進度明細（2026-09 ～ 2027-08）</h3>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            本期未出帳（{activeUnbilledYm}）可隨時依銀行 App 看到的累計金額手動更新；點擊鉛筆可編輯「帳單出帳」、「預期大額」與「備註」並回寫原表
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-2 font-medium">月份</th>
                <th className="py-2 px-2 font-medium">狀態</th>
                <th className="py-2 px-2 font-medium text-right">月均目標</th>
                <th className="py-2 px-2 font-medium text-right">帳單出帳 / 目前已刷</th>
                <th className="py-2 px-2 font-medium text-right">預期大額 (M欄)</th>
                <th className="py-2 px-2 font-medium">備註</th>
                <th className="py-2 pl-2 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {activeMonths.map((m) => {
                const isSettled = m.ym <= lastSettledYm;
                const isActiveUnbilled = m.ym === activeUnbilledYm;
                const instBase = instSumByYm[m.ym] || 0;
                const isEd = editingMonth && editingMonth.rowIndex === m.rowIndex;

                if (isEd) {
                  return (
                    <tr key={m.rowIndex} style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-strong)' }}>
                      <td className="py-2 pr-2 font-bold num-mono">{m.ym}</td>
                      <td className="py-2 px-2 text-[11px]" style={{ color: 'var(--accent)' }}>編輯中</td>
                      <td className="py-2 px-2 text-right num-mono" style={{ color: 'var(--text-muted)' }}>
                        {fmtMoney(m.targetSpend, { unit: 'full', privacy })}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          value={editingMonth.billedAmount}
                          onChange={(e) => setEditingMonth({ ...editingMonth, billedAmount: e.target.value })}
                          placeholder="實際/目前已刷"
                          className="w-28 px-2 py-1 rounded-lg border text-right num-mono text-xs"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleSaveMonthEdit(); }}
                          autoFocus
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          value={editingMonth.expectedLarge}
                          onChange={(e) => setEditingMonth({ ...editingMonth, expectedLarge: e.target.value })}
                          placeholder="預期大額"
                          className="w-24 px-2 py-1 rounded-lg border text-right num-mono text-xs"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleSaveMonthEdit(); }}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={editingMonth.note}
                          onChange={(e) => setEditingMonth({ ...editingMonth, note: e.target.value })}
                          placeholder="備註"
                          className="w-full min-w-[110px] px-2 py-1 rounded-lg border text-xs"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleSaveMonthEdit(); }}
                        />
                      </td>
                      <td className="py-2 pl-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={handleSaveMonthEdit}
                            disabled={busy}
                            className="p-1.5 rounded-lg"
                            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                            title="儲存並寫回"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            onClick={() => setEditingMonth(null)}
                            className="p-1.5 rounded-lg"
                            style={{ background: 'var(--bg-sidebar)', color: 'var(--text-muted)' }}
                            title="取消"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={m.rowIndex}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      background: isActiveUnbilled
                        ? 'linear-gradient(90deg, color-mix(in srgb, var(--accent) 18%, transparent) 0%, transparent 100%)'
                        : 'transparent',
                    }}
                  >
                    <td className="py-2.5 pr-2 font-bold num-mono whitespace-nowrap" style={{ color: isActiveUnbilled ? 'var(--accent)' : undefined }}>
                      {m.ym}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {isSettled ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold" style={{ background: 'rgba(212, 175, 106, 0.16)', color: '#d4af6a' }}>
                          已出帳
                        </span>
                      ) : isActiveUnbilled ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}>
                          本期未出帳
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium" style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                          未來分期推估
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right num-mono whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                      {fmtMoney(m.targetSpend, { unit: 'full', privacy })}
                    </td>
                    <td className="py-2.5 px-2 text-right num-mono whitespace-nowrap">
                      <span className="font-bold">
                        {m.billedAmount > 0 ? fmtMoney(m.billedAmount, { unit: 'full', privacy }) : '—'}
                      </span>
                      {isActiveUnbilled && instBase > 0 && (
                        <span className="ml-1.5 text-[10px]" style={{ color: '#38bdf8' }}>
                          (含分期 {fmtMoney(instBase, { unit: 'full', privacy })})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right num-mono whitespace-nowrap" style={{ color: m.expectedLarge > 0 ? '#c084fc' : 'var(--text-muted)' }}>
                      {m.expectedLarge > 0 ? fmtMoney(m.expectedLarge, { unit: 'full', privacy }) : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {m.note || '—'}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      <button
                        onClick={() =>
                          setEditingMonth({
                            rowIndex: m.rowIndex,
                            ym: m.ym,
                            billedAmount: m.billedAmount > 0 ? String(m.billedAmount) : '',
                            expectedLarge: m.expectedLarge > 0 ? String(m.expectedLarge) : '',
                            note: m.note || '',
                          })
                        }
                        className="p-1.5 rounded-lg hover:opacity-80"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                        title="編輯本月出帳 / 預期大額 / 備註"
                      >
                        <Pencil size={12} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Installment Modal */}
      {instModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="fin-card rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {instModal.mode === 'add' ? '新增信用卡分期項目' : '編輯分期項目'}
              </h3>
              <button onClick={() => setInstModal(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitInstModal} className="space-y-3 text-xs">
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>項目名稱</label>
                <input
                  type="text"
                  required
                  value={instModal.inst.name}
                  onChange={(e) => setInstModal((m) => ({ ...m, inst: { ...m.inst, name: e.target.value } }))}
                  placeholder="如：富邦人壽保費、蝦皮分期、MOMO"
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>每期金額 (元)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={instModal.inst.monthlyAmount}
                    onChange={(e) => setInstModal((m) => ({ ...m, inst: { ...m.inst, monthlyAmount: e.target.value } }))}
                    className="w-full px-2.5 py-2 rounded-xl border bg-transparent num-mono"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>總期數</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="36"
                    value={instModal.inst.totalPeriods}
                    onChange={(e) => setInstModal((m) => ({ ...m, inst: { ...m.inst, totalPeriods: e.target.value } }))}
                    className="w-full px-2.5 py-2 rounded-xl border bg-transparent num-mono"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>第 1 期出帳月</label>
                  <input
                    type="month"
                    required
                    value={instModal.inst.startYm}
                    onChange={(e) => setInstModal((m) => ({ ...m, inst: { ...m.inst, startYm: e.target.value } }))}
                    className="w-full px-2 py-2 rounded-xl border bg-transparent num-mono"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>
              {instModal.inst.startYm && Number(instModal.inst.totalPeriods) > 0 && (
                <div className="rounded-xl px-3 py-2 text-[11px] num-mono" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                  分期區間：<b>{instModal.inst.startYm}</b> ～{' '}
                  <b style={{ color: 'var(--accent)' }}>
                    {addMonthsYm(instModal.inst.startYm, Math.max(0, Number(instModal.inst.totalPeriods) - 1))}
                  </b>
                  {Number(instModal.inst.monthlyAmount) > 0 && (
                    <span>
                      {' · '}總金額 ${Math.round(Number(instModal.inst.monthlyAmount) * Number(instModal.inst.totalPeriods)).toLocaleString()}
                    </span>
                  )}
                </div>
              )}
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>備註（選填）</label>
                <input
                  type="text"
                  value={instModal.inst.note}
                  onChange={(e) => setInstModal((m) => ({ ...m, inst: { ...m.inst, note: e.target.value } }))}
                  placeholder="選填"
                  className="w-full px-3 py-2 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInstModal(null)}
                  className="px-4 py-2 rounded-xl font-semibold"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl font-bold"
                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {busy ? '同步中...' : '儲存並自動更新未來月份'}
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
          {toast.type === 'err' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
