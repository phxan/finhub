import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  Sparkles,
  Scale,
  ExternalLink,
  Pencil,
  Check,
  X,
  RefreshCw,
  Loader2,
  AlertCircle,
  TrendingUp,
  Sliders,
} from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';
import { gasPost } from '../utils/gasApi';

const MIN_TISA_PER_FUND = 1000; // TISA statutory minimum per fund

export default function TisaView({ data, unit, privacy, apiUrl, authToken, syncing, onRefresh, onTisaUpdated }) {
  const tisa = data.tisa;
  const [totalBudget, setTotalBudget] = useState(tisa?.currentPlan?.total || 100000);
  const [t50Alloc, setT50Alloc] = useState(tisa?.currentPlan?.t50 || 10000);
  const [editingFundId, setEditingFundId] = useState(null);
  const [unitsInput, setUnitsInput] = useState('');
  const [vipZoomTarget, setVipZoomTarget] = useState(false); // false = 近距看波動 (預設), true = 對照 1500 萬門檻
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (tisa?.currentPlan) {
      setTotalBudget(tisa.currentPlan.total || 100000);
      setT50Alloc(tisa.currentPlan.t50 || 10000);
    }
  }, [tisa?.currentPlan?.t50, tisa?.currentPlan?.small]);

  const showNotice = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  if (!tisa || !tisa.funds || tisa.funds.length === 0) {
    if (syncing) {
      return (
        <div className="fin-card rounded-2xl p-10 text-center space-y-3">
          <Loader2 className="w-8 h-8 mx-auto animate-spin" style={{ color: 'var(--accent)' }} />
          <div className="text-base font-bold">正在同步最新 TISA 專區資料...</div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            剛更新 GAS 版本後首次載入中，請稍候 2–3 秒即自動顯示
          </p>
        </div>
      );
    }
    return (
      <div className="fin-card rounded-2xl p-8 text-center space-y-3">
        <Sparkles className="w-10 h-10 mx-auto" style={{ color: 'var(--accent)' }} />
        <div className="text-base font-bold">尚未取得 TISA 專區資料</div>
        <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          若您剛在 Apps Script 貼上最新版 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)' }}>FinHub_Sync_Engine.gs</code> 並發布為「新版本」，請點下方按鈕重新向雲端抓取最新資料（請確認是用「管理部署作業 → 編輯 → 新版本」，不是新增部署產生新網址）。
        </p>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            立即重新同步雲端資料
          </button>
        )}
      </div>
    );
  }

  const t50 = tisa.funds.find((f) => f.id === 't50') || tisa.funds[0];
  const small = tisa.funds.find((f) => f.id === 'small') || tisa.funds[1] || tisa.funds[0];

  const safeBudget = Math.max(MIN_TISA_PER_FUND * 2, Number(totalBudget) || 100000);
  const clampedT50 = Math.max(MIN_TISA_PER_FUND, Math.min(safeBudget - MIN_TISA_PER_FUND, Number(t50Alloc) || MIN_TISA_PER_FUND));
  const smallAlloc = safeBudget - clampedT50;

  // Smart Allocation Strategies
  const applyStrategy = (mode) => {
    const minEach = safeBudget >= 20000 ? 10000 : MIN_TISA_PER_FUND;
    if (mode === 'rebalance') {
      // Push total budget toward the lagging fund to restore 50/50 market value
      const targetEachAfter = (t50.mv + small.mv + safeBudget) / 2;
      const needT50 = Math.max(0, targetEachAfter - t50.mv);
      const rawT50 = Math.round(needT50 / 1000) * 1000;
      const nextT50 = Math.max(minEach, Math.min(safeBudget - minEach, rawT50));
      setT50Alloc(nextT50);
    } else if (mode === 'drawdown') {
      // Weight by deeper drawdown (跌越深加碼越多)
      const wT50 = Math.max(1, -t50.pnlPct + 5);
      const wSmall = Math.max(1, -small.pnlPct + 5);
      const ratio = wT50 / (wT50 + wSmall);
      const rawT50 = Math.round((safeBudget * ratio) / 1000) * 1000;
      setT50Alloc(Math.max(MIN_TISA_PER_FUND, Math.min(safeBudget - MIN_TISA_PER_FUND, rawT50)));
    } else if (mode === 'equal') {
      setT50Alloc(Math.round((safeBudget / 2) / 1000) * 1000);
    }
  };

  // Live post-DCA cost-averaging preview
  const preview = useMemo(() => {
    const calcAfter = (f, addAmt) => {
      const addUnits = f.nav > 0 ? addAmt / f.nav : 0;
      const newUnits = f.units + addUnits;
      const newInvested = f.invested + addAmt;
      const newAvgCost = newUnits > 0 ? newInvested / newUnits : f.avgCost;
      const newMv = f.mv + addAmt;
      return { addUnits, newUnits, newInvested, newAvgCost, newMv };
    };
    const afterT50 = calcAfter(t50, clampedT50);
    const afterSmall = calcAfter(small, smallAlloc);
    const newTotalMv = afterT50.newMv + afterSmall.newMv;
    return {
      t50: { ...afterT50, newShare: newTotalMv > 0 ? (afterT50.newMv / newTotalMv) * 100 : 50 },
      small: { ...afterSmall, newShare: newTotalMv > 0 ? (afterSmall.newMv / newTotalMv) * 100 : 50 },
    };
  }, [t50, small, clampedT50, smallAlloc]);

  const callTisaApi = async (payload, okMsg) => {
    setBusy(true);
    try {
      const json = await gasPost(apiUrl, authToken, payload);
      if (!json.ok) throw new Error(json.error || '寫入失敗');
      if (onTisaUpdated) onTisaUpdated(json.tisa, json.ctbcVip, json.ctbcLedger);
      showNotice('ok', okMsg);
      return json;
    } catch (err) {
      showNotice('err', `寫入失敗：${err.message}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUnits = async (fund) => {
    const val = Number(unitsInput);
    if (isNaN(val) || val < 0) {
      showNotice('err', '請輸入有效的庫存單位數');
      return;
    }
    const res = await callTisaApi(
      { action: 'tisa_update_units', fundId: fund.id, units: val },
      `已更新「${fund.name}」庫存單位數並寫回 TISA!${fund.unitsCell}`
    );
    if (res) setEditingFundId(null);
  };

  const handleApplyAllocation = async () => {
    await callTisaApi(
      {
        action: 'tisa_apply_allocation',
        t50Amount: clampedT50,
        smallAmount: smallAlloc,
      },
      `已套用次期分配（元大 ${fmtMoney(clampedT50, { unit: 'full' })} / 施羅德 ${fmtMoney(smallAlloc, { unit: 'full' })}）並同步更新中國信託 25 日循環規則！`
    );
  };

  const t50SharePct = tisa.totalMv > 0 ? (t50.mv / tisa.totalMv) * 100 : 50;
  const smallSharePct = 100 - t50SharePct;

  return (
    <div className="space-y-4">
      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className="text-xs font-semibold px-3.5 py-2 rounded-xl border shadow-2xl flex items-center gap-1.5 max-w-md"
            style={{
              background: 'var(--bg-sidebar)',
              color: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
              borderColor: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
            }}
          >
            {toast.type === 'err' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Row 1: Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>TISA 基金帳上總值</div>
          <div className="text-2xl font-extrabold num-mono mt-1">
            {fmtMoney(tisa.totalMv, { unit, privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            VIP 淨值目標 {fmtMoney(tisa.navTarget, { unit, privacy })} ({tisa.navProgressPct.toFixed(1)}%)
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>累積投入總成本</div>
          <div className="text-2xl font-extrabold num-mono mt-1">
            {fmtMoney(tisa.totalInvested, { unit, privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            元大 {fmtMoney(t50.invested, { unit, privacy })} ｜ 施羅德 {fmtMoney(small.invested, { unit, privacy })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>帳上未實現損益</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: tisa.totalPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(tisa.totalPnl, { unit, privacy, signed: true })}
          </div>
          <div className="text-[11px] num-mono mt-0.5 font-semibold" style={{ color: tisa.totalPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
            報酬率 {fmtPct(tisa.totalPnlPct, { signed: true })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>目前月扣設定 (連動中信 25 日)</div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--accent)' }}>
            {fmtMoney(tisa.currentPlan?.total || 100000, { unit, privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            元大 {fmtMoney(tisa.currentPlan?.t50 || 10000, { unit, privacy })} ｜ 施羅德 {fmtMoney(tisa.currentPlan?.small || 90000, { unit, privacy })}
          </div>
        </div>
      </div>

      {/* Row 2: Two Fund Detail Cards + 50/50 Balance Scale */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          { f: t50, tag: '大型市值核心 (T50)', color: '#38bdf8' },
          { f: small, tag: '中小型成長核心 (T中小)', color: '#f59e0b' },
        ].map(({ f, tag, color }) => {
          const isEditing = editingFundId === f.id;
          return (
            <div key={f.id} className="fin-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                    <span className="text-sm font-extrabold">{f.name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span>{tag}</span>
                    <span>｜</span>
                    <span className="num-mono">淨值日期：{f.navDate || '—'}</span>
                    {f.url && (
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        MoneyDJ <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>最新淨值</div>
                  <div className="text-xl font-extrabold num-mono" style={{ color }}>
                    {f.nav.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>平均成本</div>
                  <div className="font-bold num-mono mt-0.5">{f.avgCost.toFixed(2)}</div>
                  {f.quarterAvg > 0 && (
                    <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                      季均 {f.quarterAvg.toFixed(1)}
                    </div>
                  )}
                </div>
                <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>庫存單位數</span>
                    {!isEditing && (
                      <button
                        onClick={() => {
                          setEditingFundId(f.id);
                          setUnitsInput(String(f.units));
                        }}
                        className="p-0.5 rounded hover:opacity-80"
                        style={{ color: 'var(--accent)' }}
                        title="更新扣款後的最新庫存單位數（寫回 TISA 試算表）"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {!isEditing ? (
                    <div className="font-bold num-mono mt-0.5">{f.units.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}</div>
                  ) : (
                    <div className="flex items-center gap-1 mt-0.5">
                      <input
                        type="number"
                        step="0.01"
                        value={unitsInput}
                        onChange={(e) => setUnitsInput(e.target.value)}
                        className="w-full px-1.5 py-0.5 rounded border num-mono text-xs"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--accent)', color: 'var(--text-primary)' }}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleSaveUnits(f); }}
                      />
                      <button onClick={() => handleSaveUnits(f)} disabled={busy} className="p-1 rounded" style={{ background: 'var(--accent)', color: '#fff' }}>
                        <Check className="w-3 h-3" />
                      </button>
                      <button onClick={() => setEditingFundId(null)} className="p-1 rounded" style={{ background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>帳上價值 / 投入</div>
                  <div className="font-bold num-mono mt-0.5">{fmtMoney(f.mv, { unit, privacy })}</div>
                  <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                    本金 {fmtMoney(f.invested, { unit, privacy })}
                  </div>
                </div>
                <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>帳上損益 / 占比</div>
                  <div className="font-bold num-mono mt-0.5" style={{ color: f.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    {fmtPct(f.pnlPct, { signed: true })}
                  </div>
                  <div className="text-[10px] num-mono" style={{ color: f.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    {fmtMoney(f.pnl, { unit, privacy, signed: true })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 50/50 Balance Bar */}
      <div className="fin-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
          <div className="font-bold flex items-center gap-1.5">
            <Scale className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            雙基金 50 / 50 市值平衡天平
          </div>
          <span className="num-mono" style={{ color: 'var(--text-secondary)' }}>
            目前市值差額：{t50.mv >= small.mv ? '元大領先' : '施羅德領先'}{' '}
            <strong style={{ color: 'var(--warn)' }}>{fmtMoney(Math.abs(t50.mv - small.mv), { unit, privacy })}</strong>
          </span>
        </div>
        <div className="h-3 rounded-full overflow-hidden flex relative" style={{ background: 'var(--bg-elevated)' }}>
          <div style={{ width: `${t50SharePct}%`, background: '#38bdf8' }} />
          <div style={{ width: `${smallSharePct}%`, background: '#f59e0b' }} />
          <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-white/80" title="50% 平衡中線" />
        </div>
        <div className="flex items-center justify-between text-xs num-mono mt-1.5">
          <span style={{ color: '#38bdf8' }}>元大卓越50：{t50SharePct.toFixed(1)}% ({fmtMoney(t50.mv, { unit, privacy })})</span>
          <span style={{ color: '#f59e0b' }}>施羅德樂活中小：{smallSharePct.toFixed(1)}% ({fmtMoney(small.mv, { unit, privacy })})</span>
        </div>
      </div>

      {/* Row 3: Smart Next-Period Allocation Planner + Sync to CTBC 25th Recurring */}
      <div className="fin-card rounded-2xl p-4 space-y-4 border" style={{ borderColor: 'var(--border-strong)' }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Sliders className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              次期投入智慧分配器（跌得多加碼多｜TISA 每檔最低 $1,000）
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              試算完一鍵套用，即同步更新「帳務管理 → 中國信託」每月 25 號 TISA 循環扣款金額
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              { id: 'rebalance', label: '🎯 補市值缺口 (推薦)' },
              { id: 'drawdown', label: '🔥 依跌幅加權' },
              { id: 'equal', label: '⚖️ 均分 50:50' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => applyStrategy(st.id)}
                className="px-2.5 py-1 rounded-xl font-semibold border transition hover:opacity-90"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Budget Picker + Allocation Slider */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-4 space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>本月預計總扣款預算</div>
            <div className="flex flex-wrap gap-1.5">
              {[40000, 60000, 80000, 100000, 120000].map((b) => (
                <button
                  key={b}
                  onClick={() => {
                    setTotalBudget(b);
                    setT50Alloc((prev) => Math.max(MIN_TISA_PER_FUND, Math.min(b - MIN_TISA_PER_FUND, prev)));
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold num-mono transition"
                  style={{
                    background: safeBudget === b ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: safeBudget === b ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {b / 10000}萬
                </button>
              ))}
              <input
                type="number"
                step={1000}
                min={2000}
                value={totalBudget}
                onChange={(e) => setTotalBudget(Number(e.target.value))}
                className="w-24 px-2 py-1 rounded-lg border text-xs num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          <div className="lg:col-span-8 space-y-2">
            <div className="flex items-center justify-between text-xs num-mono font-bold">
              <span style={{ color: '#38bdf8' }}>
                元大卓越50：{fmtMoney(clampedT50, { unit: 'full', privacy })} ({((clampedT50 / safeBudget) * 100).toFixed(0)}%)
              </span>
              <span style={{ color: '#f59e0b' }}>
                施羅德中小：{fmtMoney(smallAlloc, { unit: 'full', privacy })} ({((smallAlloc / safeBudget) * 100).toFixed(0)}%)
              </span>
            </div>
            <input
              type="range"
              min={MIN_TISA_PER_FUND}
              max={safeBudget - MIN_TISA_PER_FUND}
              step={1000}
              value={clampedT50}
              onChange={(e) => setT50Alloc(Number(e.target.value))}
              className="w-full cursor-pointer"
              style={{ accentColor: 'var(--accent)' }}
            />
            {/* Live Cost-Averaging Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] num-mono">
              <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                <span style={{ color: '#38bdf8' }}>元大扣後預估：</span>
                均成本 {t50.avgCost.toFixed(2)} → <strong>{preview.t50.newAvgCost.toFixed(2)}</strong>
                {' ｜ '}占比 <strong>{preview.t50.newShare.toFixed(1)}%</strong>
              </div>
              <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                <span style={{ color: '#f59e0b' }}>施羅德扣後預估：</span>
                均成本 {small.avgCost.toFixed(2)} → <strong>{preview.small.newAvgCost.toFixed(2)}</strong>
                {' ｜ '}占比 <strong>{preview.small.newShare.toFixed(1)}%</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleApplyAllocation}
            disabled={busy}
            className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            套用次期分配並同步中國信託 25 日循環規則
          </button>
        </div>
      </div>

      {/* Row 3.5: CTBC VIP 1500萬 Dual-Basis Historical Progress Trend */}
      {data.ctbcVip && Array.isArray(data.ctbcVip.history) && data.ctbcVip.history.length > 0 && (
        <div className="fin-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4" style={{ color: '#d4af6a' }} />
                中信財管 VIP 1,500 萬雙口徑歷史趨勢（每日自動快照）
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                每日同步自動寫入「Ctbc_Vip_Snapshots」，長期追蹤銀行認列（含本金）與實際淨值（含市值）的收斂與達標軌跡
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-0.5 inline-block" style={{ background: '#d4af6a' }} />
                銀行認列 AUM
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-0.5 inline-block" style={{ background: '#38bdf8' }} />
                實際淨值 AUM
              </span>
              <div className="inline-flex rounded-lg p-0.5 border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <button
                  onClick={() => setVipZoomTarget(false)}
                  className="px-2 py-0.5 rounded-md text-[10px] font-semibold transition"
                  style={{
                    background: !vipZoomTarget ? 'var(--accent)' : 'transparent',
                    color: !vipZoomTarget ? 'var(--accent-fg)' : 'var(--text-secondary)',
                  }}
                >
                  看每日波動
                </button>
                <button
                  onClick={() => setVipZoomTarget(true)}
                  className="px-2 py-0.5 rounded-md text-[10px] font-semibold transition"
                  style={{
                    background: vipZoomTarget ? 'var(--accent)' : 'transparent',
                    color: vipZoomTarget ? 'var(--accent-fg)' : 'var(--text-secondary)',
                  }}
                >
                  含 1,500萬線
                </button>
              </div>
              <span className="num-mono" style={{ color: 'var(--text-muted)' }}>
                累計 {data.ctbcVip.history.length} 天
              </span>
            </div>
          </div>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.ctbcVip.history} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                  tickFormatter={(v) => String(v).slice(5)}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={
                    vipZoomTarget
                      ? ['auto', (dataMax) => Math.max(dataMax, 15500000)]
                      : [(dataMin) => Math.max(0, Math.floor((dataMin - 200000) / 100000) * 100000), (dataMax) => Math.ceil((dataMax + 200000) / 100000) * 100000]
                  }
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)}
                  width={54}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div
                        className="rounded-xl px-3 py-2 text-xs shadow-xl border space-y-1"
                        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      >
                        <div className="font-bold num-mono">{label}</div>
                        <div className="num-mono" style={{ color: '#d4af6a' }}>
                          銀行認列：{fmtMoney(d.aumByPrincipal, { unit, privacy })} ({((d.aumByPrincipal / 15000000) * 100).toFixed(1)}%)
                        </div>
                        <div className="num-mono" style={{ color: '#38bdf8' }}>
                          實際淨值：{fmtMoney(d.aumByNav, { unit, privacy })} ({((d.aumByNav / 15000000) * 100).toFixed(1)}%)
                        </div>
                        <div className="text-[10px] num-mono pt-0.5 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                          基金市值 {fmtMoney(d.fundMv, { unit: 'wan', privacy })} · 房貸40% {fmtMoney(d.loan40Pct, { unit: 'wan', privacy })} · 現金 {fmtMoney(d.ctbcCash, { unit: 'wan', privacy })}
                        </div>
                      </div>
                    );
                  }}
                />
                {vipZoomTarget && (
                  <ReferenceLine
                    y={15000000}
                    stroke="#d4af6a"
                    strokeDasharray="4 4"
                    label={{ value: '1,500萬 VIP', position: 'insideTopRight', fill: '#d4af6a', fontSize: 10 }}
                  />
                )}
                <Line type="monotone" dataKey="aumByPrincipal" stroke="#d4af6a" strokeWidth={2.4} dot={{ r: 3 }} name="銀行認列" />
                <Line type="monotone" dataKey="aumByNav" stroke="#38bdf8" strokeWidth={2.2} dot={{ r: 3 }} name="實際淨值" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Row 4: 2026-2034 VIP Roadmap Chart + Contribution History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {tisa.roadmap?.length > 0 && (
          <div className="fin-card rounded-2xl p-4 xl:col-span-7">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                50 歲前達成 1,500 萬 VIP 淨值路線圖 (年化 8% 推估)
              </div>
              <span className="text-xs num-mono" style={{ color: 'var(--text-muted)' }}>
                目標淨值 {fmtMoney(tisa.navTarget, { unit, privacy })}
              </span>
            </div>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tisa.roadmap} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                    tickFormatter={(v) => String(v).slice(0, 7)}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)}
                    width={52}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div
                          className="rounded-xl px-3 py-2 text-xs shadow-xl border space-y-0.5"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <div className="font-bold mb-1">{label}</div>
                          <div className="num-mono" style={{ color: 'var(--accent)' }}>
                            現況推估淨值：{fmtMoney(d.projNav, { unit, privacy })}
                          </div>
                          <div className="num-mono" style={{ color: 'var(--text-secondary)' }}>
                            計畫目標淨值：{fmtMoney(d.targetNav, { unit, privacy })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine
                    y={tisa.navTarget}
                    stroke="var(--warn)"
                    strokeDasharray="4 4"
                    label={{ value: 'VIP 門檻', position: 'insideTopRight', fill: 'var(--warn)', fontSize: 10 }}
                  />
                  <Line type="monotone" dataKey="targetNav" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.8} dot={false} name="目標淨值" />
                  <Line type="monotone" dataKey="projNav" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3 }} name="現況推估" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="fin-card rounded-2xl p-4 xl:col-span-5 overflow-x-auto">
          <div className="text-sm font-bold mb-3">TISA 投入規畫與歷史紀錄</div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                <th className="py-2 text-left">日期</th>
                <th className="py-2 text-right">元大 T50</th>
                <th className="py-2 text-right">施羅德中小</th>
                <th className="py-2 text-right">累計投入</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {(tisa.historyRows || []).map((r, idx) => (
                <tr key={idx} style={{ background: r.inTransit > 0 ? 'rgba(56, 189, 248, 0.06)' : 'transparent' }}>
                  <td className="py-2 num-mono" style={{ color: r.inTransit > 0 ? 'var(--accent)' : 'var(--text-secondary)' }}>
                    {r.date} {r.inTransit > 0 && <span className="text-[10px] ml-1">(預約)</span>}
                  </td>
                  <td className="py-2 text-right num-mono">{r.t50 > 0 ? fmtMoney(r.t50, { unit, privacy }) : '—'}</td>
                  <td className="py-2 text-right num-mono">{r.small > 0 ? fmtMoney(r.small, { unit, privacy }) : '—'}</td>
                  <td className="py-2 text-right num-mono font-semibold">{fmtMoney(r.cumTotal, { unit, privacy })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
