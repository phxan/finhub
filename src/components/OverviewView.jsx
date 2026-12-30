import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  PieChart,
  Pie,
  Cell,
  LabelList,
  ReferenceDot,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  ChevronRight,
  Info,
  Wallet,
  Landmark,
  Flame,
  Layers,
} from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';
import { CHART_PALETTE } from '../themes';
import CtbcVipProgressBar from './CtbcVipProgressBar';

function MiniSparkline({ data, dataKey, color }) {
  return (
    <div className="w-20 h-9">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id={`sp-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={1.8}
            fill={`url(#sp-${dataKey})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function MaintenanceGauge({ ratio }) {
  // Semi-circle gauge from 120% to 280% with spacious interior so text never overlaps arc
  const min = 120;
  const max = 280;
  const clamped = Math.max(min, Math.min(max, ratio));
  const pct = (clamped - min) / (max - min);
  const segments = 28;
  const activeCount = Math.round(pct * segments);

  return (
    <div className="flex flex-col items-center justify-center pt-1 pb-1">
      <div className="relative w-full max-w-[260px]">
        <svg viewBox="0 0 260 136" className="w-full h-auto block">
          {Array.from({ length: segments }).map((_, i) => {
            const angle = Math.PI + (i / (segments - 1)) * Math.PI;
            const rOuter = 104;
            const rInner = 84;
            const cx = 130;
            const cy = 122;
            const x1 = cx + rInner * Math.cos(angle);
            const y1 = cy + rInner * Math.sin(angle);
            const x2 = cx + rOuter * Math.cos(angle);
            const y2 = cy + rOuter * Math.sin(angle);
            const segVal = min + (i / (segments - 1)) * (max - min);
            let segColor = 'var(--down)';
            if (segVal >= 180) segColor = 'var(--accent)';
            else if (segVal >= 167) segColor = 'var(--warn)';
            const active = i <= activeCount;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={active ? segColor : 'rgba(148,163,184,0.18)'}
                strokeWidth={5}
                strokeLinecap="round"
              />
            );
          })}
          <text x="14" y="133" fontSize="10" fill="var(--text-muted)" textAnchor="middle">140%</text>
          <text x="130" y="12" fontSize="10" fill="var(--text-muted)" textAnchor="middle">200%</text>
          <text x="246" y="133" fontSize="10" fill="var(--text-muted)" textAnchor="middle">280%</text>
        </svg>
        <div className="absolute inset-x-0 bottom-2 flex flex-col items-center pointer-events-none">
          <div className="text-2xl 2xl:text-3xl font-extrabold num-mono tracking-tight leading-none">
            {ratio.toFixed(1)}%
          </div>
        </div>
      </div>
      <div className="text-[11px] font-medium mt-1" style={{ color: 'var(--text-secondary)' }}>
        整體實際質押維持率 (安全線 180%)
      </div>
    </div>
  );
}

export default function OverviewView({
  data,
  unit,
  privacy,
  alerts = [],
  onOpenStressTest,
  onOpenDeltaModal,
  onNavigate,
}) {
  const [range, setRange] = useState('3M');
  const [chartTab, setChartTab] = useState('netWorth');
  const [donutMode, setDonutMode] = useState('assets');
  const [radarCollapsed, setRadarCollapsed] = useState(false);

  const { latest, dailyDelta, stockSummary, holdings, history, annualRealized, meta } = data;
  const warnAlerts = useMemo(() => (alerts || []).filter((a) => a.level === 'warn'), [alerts]);

  // Monthly financial review: compare latest vs ~30 days ago (or previous month end)
  const monthlyReview = useMemo(() => {
    if (!history || history.length < 2) return null;
    const latestRec = history[0];
    const latestMonth = String(latestRec.date || '').slice(0, 7);
    // Find last record of previous month, or fallback to 30 days back
    let baseRec = history.find((h) => String(h.date || '').slice(0, 7) < latestMonth);
    if (!baseRec) baseRec = history[Math.min(history.length - 1, 29)];
    const windowRecs = history.slice(0, Math.min(history.length, 30));
    const ratios = windowRecs.map((h) => h.maintenanceRatio).filter((v) => v > 0);
    const minRatio = ratios.length ? Math.min(...ratios) : latest.maintenanceRatio;
    const maxRatio = ratios.length ? Math.max(...ratios) : latest.maintenanceRatio;
    const nwDiff = (latestRec.netWorth || 0) - (baseRec.netWorth || 0);
    const nwPct = baseRec.netWorth ? (nwDiff / Math.abs(baseRec.netWorth)) * 100 : 0;
    const debtDiff = (latestRec.totalLiabilities || 0) - (baseRec.totalLiabilities || 0);
    const divDiff = (latestRec.monthlyDividend || 0) - (baseRec.monthlyDividend || 0);
    const fireDiff = (latestRec.fireRatio || 0) - (baseRec.fireRatio || 0);
    return {
      baseDate: baseRec.date,
      latestDate: latestRec.date,
      nwDiff,
      nwPct,
      debtDiff,
      divDiff,
      fireDiff,
      minRatio,
      maxRatio,
    };
  }, [history, latest.maintenanceRatio]);

  const sparkData = useMemo(() => {
    return [...history.slice(0, 14)].reverse();
  }, [history]);

  const trendData = useMemo(() => {
    const rev = [...history].reverse();
    if (range === '7D') return rev.slice(-7);
    if (range === '1M') return rev.slice(-30);
    if (range === '3M') return rev.slice(-90);
    if (range === '1Y') return rev.slice(-365);
    return rev;
  }, [history, range]);

  const netWorthExtrema = useMemo(() => {
    if (!trendData || trendData.length < 2) return { high: null, low: null, latestPt: null, fromHighPct: null, fromLowPct: null };
    let highIdx = 0;
    let lowIdx = 0;
    trendData.forEach((d, i) => {
      if ((d.netWorth ?? -Infinity) > (trendData[highIdx].netWorth ?? -Infinity)) highIdx = i;
      if ((d.netWorth ?? Infinity) < (trendData[lowIdx].netWorth ?? Infinity)) lowIdx = i;
    });
    const anchorFor = (idx) => {
      if (idx <= trendData.length * 0.16) return 'start';
      if (idx >= trendData.length * 0.84) return 'end';
      return 'middle';
    };
    const high = { ...trendData[highIdx], idx: highIdx, anchor: anchorFor(highIdx) };
    const low = { ...trendData[lowIdx], idx: lowIdx, anchor: anchorFor(lowIdx) };
    const latestPt = trendData[trendData.length - 1];
    const fromHighDiff = latestPt?.netWorth != null ? latestPt.netWorth - high.netWorth : null;
    const fromLowDiff = latestPt?.netWorth != null ? latestPt.netWorth - low.netWorth : null;
    const fromHighPct =
      high.netWorth > 0 && fromHighDiff !== null ? (fromHighDiff / high.netWorth) * 100 : null;
    const fromLowPct =
      low.netWorth > 0 && fromLowDiff !== null ? (fromLowDiff / low.netWorth) * 100 : null;
    return { high, low, latestPt, fromHighPct, fromLowPct, fromHighDiff, fromLowDiff };
  }, [trendData]);

  const donutData = useMemo(() => {
    if (donutMode === 'assets') {
      return [
        { name: '股票', value: latest.stocks },
        { name: '基金', value: latest.mutualFunds },
        { name: '現金', value: latest.cash },
        { name: '保險', value: latest.insurance },
        { name: '定投', value: latest.dcaAccount },
      ].filter((d) => d.value > 0);
    }
    if (donutMode === 'debt') {
      return [
        { name: '代操/民間', value: latest.managedFunds },
        { name: '質押', value: latest.pledge },
        { name: '房貸', value: latest.mortgage },
        { name: '信貸', value: latest.personalLoan },
      ].filter((d) => d.value > 0);
    }
    return Object.entries(latest.stockCategories || {})
      .map(([name, value]) => ({ name, value }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [donutMode, latest]);

  const donutTotal = donutData.reduce((s, d) => s + d.value, 0);
  const cashToStockPct = latest.stocks > 0 ? (latest.cash / latest.stocks) * 100 : 0;
  const cashStockSum = (latest.cash || 0) + (latest.stocks || 0);
  const cashSharePct = cashStockSum > 0 ? ((latest.cash || 0) / cashStockSum) * 100 : 0;
  const stockSharePct = cashStockSum > 0 ? ((latest.stocks || 0) / cashStockSum) * 100 : 0;

  const topMovers = useMemo(() => {
    return [...(holdings || [])]
      .sort((a, b) => Math.abs(b.todayPnl) - Math.abs(a.todayPnl))
      .slice(0, 5);
  }, [holdings]);

  // Compute actual weighted pledged maintenance ratio from Capital (477.8W) + Yuanta (460W)
  const taiexBase = Math.round(meta?.taiex?.index || 36814);
  const capRatio = latest.capitalMaintenanceRatio || 182.6;
  const yuaRatio = latest.yuantaMaintenanceRatio || 189.78;
  const actualMaintRatio = +(((capRatio * 4777825) + (yuaRatio * 4600000)) / (4777825 + 4600000)).toFixed(2);
  const currRatio = actualMaintRatio;
  const nextThreshold = currRatio > 180 ? { ratio: 180, label: '警戒 180% 大盤點位', color: 'var(--warn)' }
    : currRatio > 167 ? { ratio: 167, label: '死守 167% 大盤點位', color: 'var(--accent)' }
    : { ratio: 140, label: '斷頭 140% 大盤點位', color: 'var(--down)' };
  const nextDefensePoints = Math.round(taiexBase * (nextThreshold.ratio / currRatio));
  const nextDefenseDropPct = ((nextThreshold.ratio / currRatio) - 1) * 100;

  const currentYearStr = String(new Date().getFullYear());
  const nextYearStr = String(new Date().getFullYear() + 1);

  const annualRealizedWithTotal = useMemo(() => {
    const base = (annualRealized || []).map((item) => {
      const isCurrent = item.year === currentYearStr;
      const total = (item.dividend || 0) + (item.gain || 0);
      const achievePct = item.target > 0 ? +((total / item.target) * 100).toFixed(1) : null;
      return {
        ...item,
        label: isCurrent ? `${currentYearStr} (今年)` : item.year,
        total,
        achievePct,
        isForecast: false,
      };
    });

    // Conservative next-year forecast:
    // 1) Dividend: max(YTD realized dividend, annualized monthlyDividend) * (1 + portfolioYield * 0.80)
    //    so early-year YTD (e.g. Jan) doesn't understate full-year dividend projection
    // 2) Capital gain: median of last 3 completed years' realized gains * 0.70
    const completedRows = base.filter((r) => r.year !== currentYearStr);
    const gainSource = completedRows.length >= 3 ? completedRows.slice(-3) : base.slice(-3);
    const last3Gains = gainSource
      .map((r) => r.gain || 0)
      .sort((a, b) => a - b);
    const medianGain = last3Gains.length ? last3Gains[Math.floor(last3Gains.length / 2)] : 600000;
    const estGainNext = Math.round(medianGain * 0.7);
    const currYieldDec = (latest.portfolioYield || 6.82) / 100;
    const annualizedDiv = (latest.monthlyDividend || 141721) * 12;
    const baseDiv = Math.max(latest.realizedDividend || 0, annualizedDiv);
    const estDivNext = Math.round(baseDiv * (1 + currYieldDec * 0.8));

    base.push({
      year: nextYearStr,
      label: `${nextYearStr} (保守預估)`,
      dividend: estDivNext,
      gain: estGainNext,
      total: estDivNext + estGainNext,
      target: estDivNext + estGainNext,
      achievePct: null,
      isForecast: true,
      forecastNote: `股息：年化股息×(1+${(currYieldDec * 100).toFixed(2)}%×80%) ｜ 價差：近3年實績中位數打7折`,
    });

    return base;
  }, [annualRealized, currentYearStr, nextYearStr, latest.monthlyDividend, latest.realizedDividend, latest.portfolioYield]);

  const currentYearEntry = (annualRealized || []).find((r) => r.year === currentYearStr);
  const currentYearTarget = currentYearEntry?.target || 2350000;
  const realizedTotalCurrent = (latest.realizedDividend || 0) + (latest.realizedGain || 0);
  const goals = [
    {
      label: `${currentYearStr} 年度已實現收益目標`,
      pct: Math.min(200, Math.round((realizedTotalCurrent / currentYearTarget) * 1000) / 10),
      sub: `${fmtMoney(realizedTotalCurrent, { unit, privacy })} / ${Math.round(currentYearTarget / 10000)} 萬`,
      color: 'var(--up)',
    },
    {
      label: '財富自由度 (純月配息覆蓋支出)',
      pct: latest.fireRatio,
      sub: `${fmtMoney(latest.monthlyDividend, { unit: 'full', privacy })} / ${fmtMoney(latest.monthlyExpense, { unit: 'full', privacy })}`,
      color: 'var(--accent)',
    },
    {
      label: '現金安全緩衝 (目標 12 個月)',
      pct: Math.min(100, Math.round((latest.safetyMonths / 12) * 1000) / 10),
      sub: `目前 ${latest.safetyMonths.toFixed(1)} 個月`,
      color: 'var(--accent-2)',
    },
  ];

  const kpis = [
    {
      id: 'netWorth',
      title: '淨資產 (不含房地產)',
      icon: Wallet,
      value: fmtMoney(latest.netWorth, { unit, privacy }),
      deltaText: `${fmtMoney(dailyDelta.netWorth, { unit: 'full', privacy, signed: true })} (${fmtPct(dailyDelta.netWorthPct, { signed: true })})`,
      isPos: dailyDelta.netWorth >= 0,
      sparkKey: 'netWorth',
      clickable: true,
      hint: '點擊看今日變動歸因',
    },
    {
      id: 'totalAssets',
      title: '總資產 / 今日股票損益',
      icon: Layers,
      value: fmtMoney(latest.totalAssets, { unit, privacy }),
      deltaText: `股票今日 ${fmtMoney(stockSummary.todayPnl, { unit: 'full', privacy, signed: true })} (${fmtPct(stockSummary.todayPnlPct, { signed: true })})`,
      isPos: stockSummary.todayPnl >= 0,
      sparkKey: 'totalAssets',
    },
    {
      id: 'debt',
      title: '總負債 & 負債比',
      icon: Landmark,
      value: fmtMoney(latest.totalLiabilities, { unit, privacy }),
      deltaText: `負債比 ${latest.debtRatio.toFixed(1)}% ｜ 現金 ${fmtMoney(latest.cash, { unit, privacy })}`,
      isPos: dailyDelta.totalLiabilities <= 0,
      neutralBadge: true,
      sparkKey: 'debtRatio',
    },
    {
      id: 'cashflow',
      title: '預估月配息 & 全戶殖利率',
      icon: Flame,
      value: fmtMoney(latest.monthlyDividend, { unit: 'full', privacy }),
      deltaText: `全戶殖利率 ${(latest.portfolioYield || 6.82).toFixed(2)}% ｜ 自由度 ${latest.fireRatio.toFixed(1)}%`,
      isPos: true,
      sparkKey: 'monthlyDividend',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Today's Action Radar (auto-hides when zero urgent warnings) */}
      {warnAlerts.length > 0 && (
        <div
          className="rounded-2xl px-4 py-3 border transition"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'rgba(245, 158, 11, 0.38)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--warn)' }}>
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>今日行動雷達（{warnAlerts.length} 項待留意）</span>
            </div>
            <button
              onClick={() => setRadarCollapsed((v) => !v)}
              className="text-[11px] font-semibold hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              {radarCollapsed ? '展開' : '收合'}
            </button>
          </div>
          {!radarCollapsed && (
            <div className="flex flex-wrap gap-2 mt-2.5">
              {warnAlerts.map((a) => (
                <button
                  key={a.id}
                  onClick={a.action}
                  className="text-left px-3 py-1.5 rounded-xl text-xs border transition hover:opacity-90 flex items-center gap-1.5"
                  style={{
                    background: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  title={a.desc}
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--warn)' }} />
                  <span className="font-semibold">{a.title}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Row 1: 4 KPI Cards with Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon;
          const badgeColor = k.neutralBadge
            ? 'var(--text-secondary)'
            : k.isPos
            ? 'var(--up)'
            : 'var(--down)';
          const badgeBg = k.neutralBadge
            ? 'var(--bg-elevated)'
            : k.isPos
            ? 'var(--up-bg)'
            : 'var(--down-bg)';
          return (
            <div
              key={k.id}
              onClick={k.clickable ? onOpenDeltaModal : undefined}
              className={`fin-card rounded-2xl p-4 flex flex-col justify-between ${
                k.clickable ? 'cursor-pointer' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {k.title}
                    </div>
                    {k.hint && (
                      <div className="text-[10px] flex items-center gap-0.5" style={{ color: 'var(--accent)' }}>
                        <Info className="w-2.5 h-2.5" /> {k.hint}
                      </div>
                    )}
                  </div>
                </div>
                <MiniSparkline
                  data={sparkData}
                  dataKey={k.sparkKey}
                  color={k.neutralBadge ? 'var(--accent)' : k.isPos ? 'var(--up)' : 'var(--down)'}
                />
              </div>
              <div className="mt-3">
                <div className="text-2xl 2xl:text-3xl font-extrabold num-mono tracking-tight">{k.value}</div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold num-mono px-2 py-0.5 rounded-md"
                    style={{ color: badgeColor, background: badgeBg }}
                  >
                    {!k.neutralBadge &&
                      (k.isPos ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />)}
                    {k.deltaText}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 2: Main Trend Chart (8 cols) + Risk & Stress Test Gauge (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="fin-card rounded-2xl p-4 xl:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'netWorth', label: '淨資產走勢' },
                { id: 'assetDebt', label: '總資產 & 負債比' },
                { id: 'dividend', label: '月配息成長' },
                { id: 'realized', label: '年度已實現' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setChartTab(t.id)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold transition"
                  style={{
                    background: chartTab === t.id ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: chartTab === t.id ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {chartTab !== 'realized' && (
              <div className="flex items-center gap-1 p-0.5 rounded-lg" style={{ background: 'var(--bg-elevated)' }}>
                {['7D', '1M', '3M', '1Y', 'ALL'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRange(r)}
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold transition"
                    style={{
                      background: range === r ? 'var(--accent-soft)' : 'transparent',
                      color: range === r ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
          </div>

          {chartTab === 'netWorth' && netWorthExtrema.high && netWorthExtrema.low && netWorthExtrema.latestPt && (
            <div className="flex flex-wrap items-center gap-2 mb-2 text-[11px] num-mono">
              <span
                className="px-2 py-0.5 rounded-md font-semibold"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
              >
                最新 ({netWorthExtrema.latestPt.date.slice(5)})
              </span>
              {netWorthExtrema.fromHighPct !== null && (
                <span
                  className="px-2 py-0.5 rounded-md font-bold"
                  style={{
                    background: netWorthExtrema.fromHighPct >= -0.05 ? 'var(--accent-soft)' : 'var(--down-bg)',
                    color: netWorthExtrema.fromHighPct >= -0.05 ? 'var(--accent)' : 'var(--down)',
                  }}
                >
                  {netWorthExtrema.fromHighPct >= -0.05
                    ? `★ 創 ${range} 區間新高`
                    : `距前高 (${netWorthExtrema.high.date.slice(5)}) ${netWorthExtrema.fromHighPct.toFixed(1)}%`}
                </span>
              )}
              {netWorthExtrema.fromLowDiff !== null && (
                <span
                  className="px-2 py-0.5 rounded-md font-bold"
                  style={{
                    background: netWorthExtrema.fromLowDiff <= 0 ? 'var(--down-bg)' : 'var(--up-bg)',
                    color: netWorthExtrema.fromLowDiff <= 0 ? 'var(--down)' : 'var(--up)',
                  }}
                >
                  {netWorthExtrema.fromLowDiff <= 0
                    ? `處 ${range} 區間低點`
                    : netWorthExtrema.fromLowPct !== null
                    ? `距前低 (${netWorthExtrema.low.date.slice(5)}) +${netWorthExtrema.fromLowPct.toFixed(1)}%`
                    : `距前低 (${netWorthExtrema.low.date.slice(5)}) ${fmtMoney(netWorthExtrema.fromLowDiff, { unit, privacy, signed: true })}`}
                </span>
              )}
            </div>
          )}

          <div className="h-[270px] 2xl:h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartTab === 'netWorth' ? (
                <AreaChart data={trendData} margin={{ top: 24, right: 16, left: 0, bottom: 8 }}>
                  <defs>
                    <linearGradient id="netGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.38} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(d) => d.slice(5)} minTickGap={28} />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)}
                    width={54}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || !payload.length) return null;
                      const val = Number(payload[0]?.value ?? 0);
                      const hi = netWorthExtrema.high;
                      const lo = netWorthExtrema.low;
                      const diffHiVal = hi ? val - hi.netWorth : null;
                      const diffLoVal = lo ? val - lo.netWorth : null;
                      const diffHi = hi && hi.netWorth > 0 ? (diffHiVal / hi.netWorth) * 100 : null;
                      const diffLo = lo && lo.netWorth > 0 ? (diffLoVal / lo.netWorth) * 100 : null;
                      return (
                        <div
                          className="rounded-xl px-3 py-2 border shadow-xl text-xs space-y-1 num-mono"
                          style={{
                            background: 'var(--bg-sidebar)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <div className="font-semibold" style={{ color: 'var(--text-secondary)' }}>{label}</div>
                          <div className="font-bold">淨資產：{fmtMoney(val, { unit: 'full', privacy })}</div>
                          {diffHiVal !== null && (
                            <div className="text-[11px]" style={{ color: diffHiVal >= 0 ? 'var(--accent)' : 'var(--down)' }}>
                              距前高 ({hi.date.slice(5)})：
                              {diffHiVal >= 0
                                ? '0.0%（區間高）'
                                : diffHi !== null
                                ? `${diffHi.toFixed(1)}%`
                                : fmtMoney(diffHiVal, { unit, privacy, signed: true })}
                            </div>
                          )}
                          {diffLoVal !== null && (
                            <div className="text-[11px]" style={{ color: diffLoVal <= 0 ? 'var(--down)' : 'var(--up)' }}>
                              距前低 ({lo.date.slice(5)})：
                              {diffLoVal <= 0
                                ? '0.0%（區間低）'
                                : diffLo !== null
                                ? `+${diffLo.toFixed(1)}%`
                                : fmtMoney(diffLoVal, { unit, privacy, signed: true })}
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Area type="monotone" dataKey="netWorth" stroke="var(--accent)" strokeWidth={2.4} fill="url(#netGrad)" />
                  {netWorthExtrema.high && (
                    <ReferenceDot
                      x={netWorthExtrema.high.date}
                      y={netWorthExtrema.high.netWorth}
                      r={4.5}
                      fill="var(--up)"
                      stroke="#fff"
                      strokeWidth={1.5}
                      label={({ viewBox }) => {
                        if (!viewBox) return null;
                        const txt = privacy
                          ? '▲ 高 ****'
                          : `▲ ${fmtMoney(netWorthExtrema.high.netWorth, { unit })} (${netWorthExtrema.high.date.slice(5)})`;
                        return (
                          <text
                            x={viewBox.x}
                            y={viewBox.y - 10}
                            textAnchor={netWorthExtrema.high.anchor}
                            fill="var(--up)"
                            fontSize={11}
                            fontWeight={700}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {txt}
                          </text>
                        );
                      }}
                    />
                  )}
                  {netWorthExtrema.low && netWorthExtrema.low.date !== netWorthExtrema.high?.date && (
                    <ReferenceDot
                      x={netWorthExtrema.low.date}
                      y={netWorthExtrema.low.netWorth}
                      r={4.5}
                      fill="var(--down)"
                      stroke="#fff"
                      strokeWidth={1.5}
                      label={({ viewBox }) => {
                        if (!viewBox) return null;
                        const txt = privacy
                          ? '▼ 低 ****'
                          : `▼ ${fmtMoney(netWorthExtrema.low.netWorth, { unit })} (${netWorthExtrema.low.date.slice(5)})`;
                        return (
                          <text
                            x={viewBox.x}
                            y={viewBox.y + 18}
                            textAnchor={netWorthExtrema.low.anchor}
                            fill="var(--down)"
                            fontSize={11}
                            fontWeight={700}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {txt}
                          </text>
                        );
                      }}
                    />
                  )}
                </AreaChart>
              ) : chartTab === 'assetDebt' ? (
                <ComposedChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(d) => d.slice(5)} minTickGap={28} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)} width={56} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => `${v}%`} domain={[60, 105]} width={42} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-sidebar)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 12,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                    formatter={(v, name) => [name === '負債比' ? `${v}%` : fmtMoney(v, { unit, privacy }), name]}
                  />
                  <Area yAxisId="left" type="monotone" dataKey="totalAssets" name="總資產" stroke="var(--accent-2)" fill="var(--accent-2)" fillOpacity={0.18} strokeWidth={2} />
                  <Line yAxisId="right" type="monotone" dataKey="debtRatio" name="負債比" stroke="var(--up)" strokeWidth={2} dot={false} />
                </ComposedChart>
              ) : chartTab === 'dividend' ? (
                <AreaChart data={trendData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="divGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--up)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--up)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(d) => d.slice(5)} minTickGap={28} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)} width={50} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 12, fontSize: 12, color: 'var(--text-primary)' }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                    formatter={(v) => [fmtMoney(v, { unit: 'full', privacy }), '預估月配息']}
                  />
                  <Area type="monotone" dataKey="monthlyDividend" stroke="var(--up)" strokeWidth={2.2} fill="url(#divGrad)" />
                </AreaChart>
              ) : (
                <BarChart data={annualRealizedWithTotal} margin={{ top: 28, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)} width={52} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const row = payload[0]?.payload;
                      const tot = row?.total || 0;
                      const divPct = tot > 0 ? ((row.dividend / tot) * 100).toFixed(1) : '0.0';
                      const gainPct = tot > 0 ? ((row.gain / tot) * 100).toFixed(1) : '0.0';
                      return (
                        <div
                          className="rounded-xl px-3.5 py-2.5 text-xs shadow-xl border space-y-1.5"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <div className="font-bold pb-1 border-b flex items-center justify-between gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
                            <span>{row.label}</span>
                            <span className="num-mono">{fmtMoney(tot, { unit, privacy })}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 num-mono">
                            <span style={{ color: 'var(--up)' }}>● 價差利得</span>
                            <span>{fmtMoney(row.gain, { unit: 'full', privacy })} ({gainPct}%)</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 num-mono">
                            <span style={{ color: 'var(--accent)' }}>● 股息收入</span>
                            <span>{fmtMoney(row.dividend, { unit: 'full', privacy })} ({divPct}%)</span>
                          </div>
                          {row.year === currentYearStr && row.target > 0 && (
                            <div className="pt-1 border-t text-[11px] num-mono flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-2)' }}>
                              <span>年度目標 {Math.round(row.target / 10000)} 萬</span>
                              <span className="font-bold">達成 {row.achievePct}%</span>
                            </div>
                          )}
                          {row.isForecast && (
                            <div className="pt-1 border-t text-[10px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                              {row.forecastNote}
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="dividend" name="股息收入" stackId="a" fill="var(--accent)" radius={[0, 0, 4, 4]}>
                    {annualRealizedWithTotal.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill="var(--accent)"
                        fillOpacity={entry.isForecast ? 0.52 : 0.95}
                        stroke={entry.isForecast ? 'var(--accent)' : 'none'}
                        strokeDasharray={entry.isForecast ? '4 3' : undefined}
                      />
                    ))}
                  </Bar>
                  <Bar dataKey="gain" name="價差利得" stackId="a" fill="var(--up)" radius={[4, 4, 0, 0]}>
                    {annualRealizedWithTotal.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill="var(--up)"
                        fillOpacity={entry.isForecast ? 0.52 : 0.95}
                        stroke={entry.isForecast ? 'var(--up)' : 'none'}
                        strokeDasharray={entry.isForecast ? '4 3' : undefined}
                      />
                    ))}
                    <LabelList
                      dataKey="total"
                      position="top"
                      offset={6}
                      formatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)}
                      style={{ fill: 'var(--text-primary)', fontSize: 14, fontWeight: 800, fontFamily: 'JetBrains Mono, monospace' }}
                    />
                    <LabelList
                      dataKey="achievePct"
                      position="center"
                      content={({ x, y, width, height, value, index }) => {
                        const row = annualRealizedWithTotal[index];
                        if (!row || row.year !== currentYearStr || !value || height < 44) return null;
                        const cx = x + width / 2;
                        const cy = y + height / 2;
                        return (
                          <g>
                            <rect
                              x={cx - 58}
                              y={cy - 23}
                              width={116}
                              height={46}
                              rx={8}
                              fill="rgba(9, 13, 24, 0.9)"
                              stroke="rgba(255,255,255,0.22)"
                            />
                            <text x={cx} y={cy - 4} textAnchor="middle" fill="#f8fafc" fontSize={12} fontWeight={700}>
                              目標 {Math.round(row.target / 10000)}萬
                            </text>
                            <text x={cx} y={cy + 14} textAnchor="middle" fill="#60a5fa" fontSize={12} fontWeight={800}>
                              達成 {value}%
                            </text>
                          </g>
                        );
                      }}
                    />
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Risk & Leverage Gauge + TAIEX Stress Test Button */}
        <div className="fin-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold">風控防禦雷達</div>
              <div className="text-[10px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                加權指數 {taiexBase.toLocaleString()} 點
              </div>
            </div>
            <button
              onClick={onOpenStressTest}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition hover:opacity-90"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              大盤點位反推
            </button>
          </div>

          <MaintenanceGauge ratio={actualMaintRatio} />

          {/* 3 Maintenance Ratios: Actual Weighted Total + Capital + Yuanta */}
          <div className="grid grid-cols-3 gap-1.5 text-center my-1.5">
            {[
              { label: '整體質押', val: actualMaintRatio },
              { label: '群益證券', val: capRatio },
              { label: '元大證金', val: yuaRatio },
            ].map((m) => (
              <div key={m.label} className="rounded-lg py-1.5 px-1" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{m.label}</div>
                <div
                  className="text-xs font-bold num-mono mt-0.5"
                  style={{ color: m.val >= 180 ? 'var(--text-primary)' : m.val >= 167 ? 'var(--warn)' : 'var(--down)' }}
                >
                  {m.val.toFixed(1)}%
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{nextThreshold.label}</div>
              <div className="font-bold num-mono text-sm mt-0.5" style={{ color: nextThreshold.color }}>
                {nextDefensePoints.toLocaleString()} 點
              </div>
              <div className="text-[10px] num-mono" style={{ color: 'var(--down)' }}>
                緩衝 {fmtPct(nextDefenseDropPct, { decimals: 1 })}
              </div>
            </div>
            <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>全戶殖利率 / 借貸利差</div>
              <div className="font-bold num-mono text-sm mt-0.5" style={{ color: 'var(--up)' }}>
                +{((latest.portfolioYield || 6.82) - latest.avgLoanRate).toFixed(2)}%
              </div>
              <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                {(latest.portfolioYield || 6.82).toFixed(2)}% vs {latest.avgLoanRate.toFixed(2)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Donut Allocation (4) + Goals (4) + Today's Top Movers (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {/* Donut Card */}
        <div className="fin-card rounded-2xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold">資產負債結構</span>
            <div className="flex gap-1 p-0.5 rounded-lg" style={{ background: 'var(--bg-elevated)' }}>
              {[
                { id: 'assets', label: '資產' },
                { id: 'debt', label: '負債' },
                { id: 'stocks', label: '持股' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setDonutMode(m.id)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                  style={{
                    background: donutMode === m.id ? 'var(--accent)' : 'transparent',
                    color: donutMode === m.id ? '#fff' : 'var(--text-muted)',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-1">
            <div className="w-[140px] h-[150px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={64}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {donutData.map((_, i) => (
                      <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const item = payload[0];
                      const pct = donutTotal > 0 ? ((item.value / donutTotal) * 100).toFixed(1) : '0.0';
                      return (
                        <div
                          className="rounded-xl px-3 py-2 text-xs shadow-xl border"
                          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <div className="font-bold">{item.name}</div>
                          <div className="num-mono mt-0.5">
                            {fmtMoney(item.value, { unit, privacy })} <span style={{ color: 'var(--accent)' }}>({pct}%)</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-1.5 text-xs">
              {donutData.map((d, i) => (
                <div key={d.name} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: CHART_PALETTE[i % CHART_PALETTE.length] }} />
                    <span className="truncate" style={{ color: 'var(--text-secondary)' }}>{d.name}</span>
                  </div>
                  <span className="num-mono font-semibold shrink-0">
                    {donutTotal > 0 ? `${((d.value / donutTotal) * 100).toFixed(1)}%` : '0%'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Cash vs Stock Market Value Ratio */}
          <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>現金 / 股票市值比例</span>
              <span className="num-mono font-bold" style={{ color: 'var(--accent)' }}>
                {cashToStockPct.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden flex" style={{ background: 'var(--bg-elevated)' }}>
              <div
                className="h-full transition-all"
                style={{ width: `${Math.max(2, cashSharePct)}%`, background: '#38bdf8' }}
                title={`現金 ${cashSharePct.toFixed(1)}%`}
              />
              <div
                className="h-full transition-all"
                style={{ width: `${stockSharePct}%`, background: 'var(--accent)' }}
                title={`股票 ${stockSharePct.toFixed(1)}%`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] num-mono mt-1" style={{ color: 'var(--text-muted)' }}>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full inline-block" style={{ background: '#38bdf8' }} />
                現金 {fmtMoney(latest.cash, { unit, privacy })} ({cashSharePct.toFixed(1)}%)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--accent)' }} />
                股票 {fmtMoney(latest.stocks, { unit, privacy })} ({stockSharePct.toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>

        {/* Goals Progress Card */}
        <div className="fin-card rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-bold">核心里程碑進度</span>
            <button
              onClick={() => onNavigate('fire')}
              className="text-[11px] font-semibold flex items-center gap-0.5 hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              FIRE 模擬 <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-3">
            {goals.map((g) => (
              <div key={g.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium truncate">{g.label}</span>
                  <span className="num-mono font-bold" style={{ color: g.color }}>{g.pct}%</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, g.pct)}%`, background: g.color }}
                  />
                </div>
                <div className="text-[10px] mt-0.5 num-mono" style={{ color: 'var(--text-muted)' }}>{g.sub}</div>
              </div>
            ))}
            {data.ctbcVip && (
              <div
                onClick={() => onNavigate('fire')}
                className="mt-2 rounded-xl p-2.5 border cursor-pointer transition hover:opacity-95"
                style={{
                  background: 'linear-gradient(135deg, #171920 0%, #0e1015 60%, #201a14 100%)',
                  borderColor: 'rgba(214, 185, 140, 0.42)',
                }}
              >
                <CtbcVipProgressBar ctbcVip={data.ctbcVip} unit={unit} privacy={privacy} compact prestige />
              </div>
            )}
          </div>
        </div>

        {/* Today's Top 5 Movers */}
        <div className="fin-card rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-bold">今日損益異動 Top 5</span>
            <button
              onClick={() => onNavigate('portfolio')}
              className="text-[11px] font-semibold flex items-center gap-0.5 hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              全部 {holdings.length} 檔 <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {topMovers.map((h) => {
              const isPos = h.todayPnl >= 0;
              return (
                <div key={h.code} className="py-2 flex items-center justify-between text-xs gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="min-w-0">
                    <div className="font-bold truncate">
                      <span className="num-mono mr-1.5" style={{ color: 'var(--accent)' }}>{h.code}</span>
                      {h.name}
                    </div>
                    <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>
                      現價 {h.price.toFixed(2)} ｜ 市值 {fmtMoney(h.marketValue, { unit, privacy })}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold num-mono" style={{ color: isPos ? 'var(--up)' : 'var(--down)' }}>
                      {fmtMoney(h.todayPnl, { unit: 'full', privacy, signed: true })}
                    </div>
                    <div className="text-[10px] num-mono" style={{ color: isPos ? 'var(--up)' : 'var(--down)' }}>
                      {fmtPct(h.changePct, { signed: true })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 4: Monthly Financial Review (本月 vs 上月底復盤) */}
      {monthlyReview && (
        <div className="fin-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">月度財務復盤戰報</span>
              <span
                className="text-[11px] px-2 py-0.5 rounded-full num-mono"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
              >
                {monthlyReview.baseDate} → {monthlyReview.latestDate}
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              自動比對本月與上月底快照變化
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
              <div style={{ color: 'var(--text-muted)' }}>本月淨資產變化</div>
              <div
                className="text-base font-extrabold mt-1 num-mono"
                style={{ color: monthlyReview.nwDiff >= 0 ? 'var(--up)' : 'var(--down)' }}
              >
                {fmtMoney(monthlyReview.nwDiff, { unit, privacy, signed: true })}
              </div>
              <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {fmtPct(monthlyReview.nwPct, { signed: true })}
              </div>
            </div>

            <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
              <div style={{ color: 'var(--text-muted)' }}>本月總負債變動</div>
              <div
                className="text-base font-extrabold mt-1 num-mono"
                style={{ color: monthlyReview.debtDiff <= 0 ? 'var(--up)' : 'var(--warn)' }}
              >
                {fmtMoney(monthlyReview.debtDiff, { unit, privacy, signed: true })}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {monthlyReview.debtDiff < 0 ? '負債穩步下降中' : monthlyReview.debtDiff === 0 ? '負債持平' : '負債增加'}
              </div>
            </div>

            <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
              <div style={{ color: 'var(--text-muted)' }}>預估月配息 & FIRE</div>
              <div
                className="text-base font-extrabold mt-1 num-mono"
                style={{ color: monthlyReview.divDiff >= 0 ? 'var(--up)' : 'var(--down)' }}
              >
                {fmtMoney(monthlyReview.divDiff, { unit: 'full', privacy, signed: true })}
              </div>
              <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                自由度 {monthlyReview.fireDiff >= 0 ? '+' : ''}{monthlyReview.fireDiff.toFixed(1)}%
              </div>
            </div>

            <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
              <div style={{ color: 'var(--text-muted)' }}>近 30 日維持率區間</div>
              <div className="text-base font-extrabold mt-1 num-mono" style={{ color: 'var(--text-primary)' }}>
                {monthlyReview.minRatio.toFixed(1)}% ~ {monthlyReview.maxRatio.toFixed(1)}%
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {monthlyReview.minRatio >= 180 ? '全月穩守 180% 安全線' : '曾低於 180%，留意緩衝'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
