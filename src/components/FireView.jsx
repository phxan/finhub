import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Cell,
  LabelList,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Flame, ExternalLink, Clock, AlertTriangle, CalendarCheck, Award } from 'lucide-react';
import { fmtMoney, daysBetween, monthsBetween } from '../utils/format';
import CtbcVipCard from './CtbcVipCard';

export default function FireView({ data, unit, privacy }) {
  const { latest, pension, events, ctbcVip, futureExpenses } = data;
  const rawYield = latest.portfolioYield || 6.82;
  const defaultYield = +(rawYield * 0.8).toFixed(2);
  const [simYield, setSimYield] = useState(defaultYield);
  const [monthlyInject, setMonthlyInject] = useState(0);

  // Build year -> projected monthlyExpense lookup from futureExpenses (fallback to latest.monthlyExpense)
  const expByYear = useMemo(() => {
    const map = {};
    (futureExpenses?.yearly || []).forEach((r) => {
      map[String(r.year)] = r.monthlyExpense;
    });
    return map;
  }, [futureExpenses]);

  // Dynamic 16-year compounding projection starting from current year (with user age from birthDate)
  const startYear = new Date().getFullYear();
  const endYear = startYear + 15;
  const retireYear = Number(String(pension?.retireDate || '2044-07-22').slice(0, 4)) || 2044;
  const birthYear = Number(String(pension?.birthDate || '1984-07-22').slice(0, 4)) || 1984;
  const projection = useMemo(() => {
    const rows = [];
    let portfolio = latest.stocks || 24871370;
    const debt = latest.totalLiabilities || 28253973;
    const otherAssets = (latest.totalAssets || 32652434) - portfolio;
    const r = simYield / 100;
    let lastKnownExp = latest.monthlyExpense || 162172;

    for (let y = startYear; y <= endYear; y++) {
      if (expByYear[String(y)]) lastKnownExp = expByYear[String(y)];
      const annualDiv = Math.round(portfolio * r);
      const monthlyDiv = Math.round(annualDiv / 12);
      const netWorth = Math.round(portfolio + otherAssets - debt);
      rows.push({
        year: String(y),
        age: y - birthYear,
        portfolio: Math.round(portfolio),
        netWorth,
        annualDiv,
        monthlyDiv,
        monthlyExpense: lastKnownExp,
      });
      // Reinvest dividends (net of expense gap) + monthly injection conservatively
      const reinvest = Math.max(0, annualDiv - (lastKnownExp * 12) * 0.6) + monthlyInject * 12;
      portfolio = portfolio * 1.03 + reinvest;
    }

    // Tag first crossing of major portfolio & annual dividend milestones
    const portMilestones = [30000000, 40000000, 50000000, 60000000, 70000000];
    const divMilestones = [2000000, 3000000, 4000000, 5000000];
    const hitPort = new Set();
    const hitDiv = new Set();

    return rows.map((row) => {
      let portTag = '';
      let divTag = '';
      for (const m of portMilestones) {
        if (!hitPort.has(m) && row.portfolio >= m) {
          hitPort.add(m);
          portTag = `${m / 10000}萬`;
        }
      }
      for (const m of divMilestones) {
        if (!hitDiv.has(m) && row.annualDiv >= m) {
          hitDiv.add(m);
          divTag = `年息${m / 10000}萬`;
        }
      }
      const milestoneLabel = [portTag, divTag].filter(Boolean).join(' / ');
      return { ...row, portTag, divTag, milestoneLabel };
    });
  }, [latest, simYield, monthlyInject, expByYear]);

  const milestoneChips = useMemo(() => {
    const chips = [];
    projection.forEach((r) => {
      if (r.portTag) chips.push({ year: r.year, label: `市值破 ${r.portTag}`, type: 'port' });
      if (r.divTag) chips.push({ year: r.year, label: `${r.divTag}`, type: 'div' });
    });
    return chips;
  }, [projection]);

  // Auto-merge fixed contract events with dynamically calculated portfolio/FIRE milestones
  const mergedEvents = useMemo(() => {
    // Keep fixed contract/life events; replace manually-updated "核心證券市值" rows with live auto-calculated ones
    const fixed = (events || [])
      .filter((ev) => !ev.title.includes('核心證券市值'))
      .map((ev) => ({ ...ev, auto: false }));

    const autoList = [];
    // First year monthly dividend covers that year's projected monthly fixed expense (FIRE Golden Cross)
    const fireRow = projection.find((r) => r.monthlyDiv >= r.monthlyExpense);
    if (fireRow) {
      autoList.push({
        date: `${fireRow.year}-06-30`,
        title: `財富自由達標（月配息覆蓋固定支出）`,
        note: `依殖利率 ${simYield.toFixed(2)}% 自動推算：預估月配息 ${fmtMoney(fireRow.monthlyDiv, { unit: 'full', privacy })} ≥ 當年月支出 ${fmtMoney(fireRow.monthlyExpense, { unit: 'full', privacy })}`,
        auto: true,
      });
    }
    projection.forEach((r) => {
      if (r.portTag) {
        autoList.push({
          date: `${r.year}-12-31`,
          title: `股票市值突破 ${r.portTag}`,
          note: `依目前資產與殖利率 ${simYield.toFixed(2)}% 自動推算（無需手動更新）`,
          auto: true,
        });
      }
      if (r.divTag) {
        autoList.push({
          date: `${r.year}-12-31`,
          title: `預估${r.divTag}`,
          note: `依目前資產與殖利率 ${simYield.toFixed(2)}% 自動推算（月均約 ${fmtMoney(r.monthlyDiv, { unit: 'full', privacy })}）`,
          auto: true,
        });
      }
    });

    return [...fixed, ...autoList].sort((a, b) => a.date.localeCompare(b.date));
  }, [events, projection, latest.monthlyExpense, simYield, privacy]);

  // Dynamic auto-calculation for Labor Insurance & Pension based on today!
  const today = new Date();
  const monthsToRetire = monthsBetween(today, pension.retireDate);
  const retireRemYears = Math.floor(monthsToRetire / 12);
  const retireRemMonths = monthsToRetire % 12;
  const monthsToLabor25 = monthsBetween(today, pension.labor25YearDate);
  const monthsToCompany25 = monthsBetween(today, pension.company25YearDate);
  const laborSeniorityYears = +(25 - monthsToLabor25 / 12).toFixed(1);
  const companySeniorityYears = +(25 - monthsToCompany25 / 12).toFixed(1);
  const pensionDaysSinceUpdate = daysBetween(pension.lastUpdated, today);
  const pensionNeedsUpdate = pensionDaysSinceUpdate >= 90;

  return (
    <div className="space-y-4">
      {/* Compounding Simulator */}
      <div className="fin-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              核心資產複利與 FIRE 成長模擬 ({startYear}–{endYear})
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              預設採目前全戶殖利率 ({rawYield.toFixed(2)}%) 打 8 折（{defaultYield.toFixed(2)}%）保守推估，可自由拉動調整
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--text-secondary)' }}>預期全戶殖利率</span>
              <input
                type="range"
                min={3}
                max={12}
                step={0.01}
                value={simYield}
                onChange={(e) => setSimYield(Number(e.target.value))}
                className="w-24 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span className="num-mono font-bold w-12" style={{ color: 'var(--accent)' }}>{simYield.toFixed(2)}%</span>
              {Math.abs(simYield - defaultYield) > 0.005 && (
                <button
                  onClick={() => setSimYield(defaultYield)}
                  className="text-[10px] underline hover:opacity-80"
                  style={{ color: 'var(--text-muted)' }}
                >
                  重置 {defaultYield.toFixed(2)}%
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--text-secondary)' }}>月加碼</span>
              <input
                type="range"
                min={0}
                max={150000}
                step={5000}
                value={monthlyInject}
                onChange={(e) => setMonthlyInject(Number(e.target.value))}
                className="w-24 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span className="num-mono font-bold w-16">{(monthlyInject / 10000).toFixed(1)} 萬</span>
            </div>
          </div>
        </div>

        {milestoneChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
              <Award className="w-3.5 h-3.5" style={{ color: 'var(--warn)' }} />
              預估里程碑：
            </span>
            {milestoneChips.map((c, idx) => (
              <span
                key={idx}
                className="text-[11px] font-bold num-mono px-2.5 py-0.5 rounded-full border"
                style={{
                  background: c.type === 'div' ? 'var(--up-bg)' : 'var(--warn-bg)',
                  color: c.type === 'div' ? 'var(--up)' : 'var(--warn)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {c.year} · {c.label}
              </span>
            ))}
          </div>
        )}

        <div className="h-[310px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={projection} margin={{ top: 26, right: 8, left: 0, bottom: 14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="year"
                height={38}
                tick={({ x, y, payload }) => {
                  const yr = Number(payload.value);
                  const age = yr - birthYear;
                  return (
                    <g transform={`translate(${x},${y})`}>
                      <text x={0} y={12} textAnchor="middle" fill="var(--text-secondary)" fontSize={11} fontWeight={600}>
                        {yr}
                      </text>
                      <text x={0} y={26} textAnchor="middle" fill="var(--text-muted)" fontSize={10}>
                        {age}歲
                      </text>
                    </g>
                  );
                }}
              />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)} width={66} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 10000)}萬`)} width={52} />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                content={({ active, payload, label }) => {
                  if (!active || !payload || !payload.length) return null;
                  const row = payload[0]?.payload;
                  if (!row) return null;
                  return (
                    <div
                      className="rounded-xl px-3.5 py-2.5 text-xs shadow-xl border space-y-1"
                      style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      <div className="font-bold pb-1 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-subtle)' }}>
                        <span>{label} 年（{row.age}歲）預估</span>
                        {row.milestoneLabel && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}>
                            ★ {row.milestoneLabel}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-4 num-mono">
                        <span style={{ color: 'var(--accent-2)' }}>● 預估股票市值</span>
                        <span>{fmtMoney(row.portfolio, { unit, privacy })}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 num-mono">
                        <span style={{ color: 'var(--up)' }}>● 預估月配息</span>
                        <span>{fmtMoney(row.monthlyDiv, { unit: 'full', privacy })}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 num-mono">
                        <span style={{ color: '#94a3b8' }}>┄ 當年月支出</span>
                        <span>{fmtMoney(row.monthlyExpense, { unit: 'full', privacy })}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 num-mono font-bold pt-0.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <span style={{ color: 'var(--warn)' }}>● 預估年配息</span>
                        <span>{fmtMoney(row.annualDiv, { unit, privacy })}</span>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar yAxisId="left" dataKey="portfolio" name="預估股票市值" fill="var(--accent-2)" fillOpacity={0.85} radius={[4, 4, 0, 0]}>
                {projection.map((entry, idx) => (
                  <Cell
                    key={idx}
                    fill={entry.portTag || entry.divTag ? 'var(--warn)' : 'var(--accent-2)'}
                    fillOpacity={entry.portTag || entry.divTag ? 0.95 : 0.78}
                  />
                ))}
                <LabelList
                  dataKey="milestoneLabel"
                  position="top"
                  formatter={(v) => (privacy ? '' : v)}
                  style={{ fill: 'var(--warn)', fontSize: 10, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}
                />
              </Bar>
              <Line yAxisId="right" type="monotone" dataKey="monthlyDiv" name="預估月配息" stroke="var(--up)" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line yAxisId="right" type="stepAfter" dataKey="monthlyExpense" name="月固定支出" stroke="#94a3b8" strokeWidth={1.8} strokeDasharray="5 4" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CTBC 15M Wealth Management VIP Prestige Card */}
      {ctbcVip && <CtbcVipCard ctbcVip={ctbcVip} unit={unit} privacy={privacy} />}

      {/* Labor Insurance & Pension (Auto-calculated + Reminder) + Events Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="fin-card rounded-2xl p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                勞保與勞退 (自動推算)
              </div>
              <div className="flex gap-2">
                <a
                  href={pension.bliPortalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-lg"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                >
                  勞保局 <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={pension.sourceSheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-lg"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  更新試算表 <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {pensionNeedsUpdate && (
              <div className="rounded-xl p-3 mb-4 flex items-start gap-2 text-xs" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}>
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">定時更新提醒</div>
                  <div className="opacity-90 mt-0.5">
                    勞退新制專戶上次更新為 {pension.lastUpdated}（已過 {pensionDaysSinceUpdate} 天），建議前往勞保局 e 化服務查詢最新累積金額與分紅！
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 mb-4">
              <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>60 歲退休預估月領</div>
                <div className="text-xl font-extrabold num-mono mt-0.5" style={{ color: 'var(--up)' }}>
                  {fmtMoney(pension.estimatedLaborMonthly + pension.estimatedPensionMonthly, { unit: 'full', privacy })}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  勞保 {fmtMoney(pension.estimatedLaborMonthly, { unit: 'full', privacy })} + 勞退 {fmtMoney(pension.estimatedPensionMonthly, { unit: 'full', privacy })}
                </div>
              </div>
              <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>勞退新制專戶總額</div>
                <div className="text-xl font-extrabold num-mono mt-0.5">
                  {fmtMoney(pension.pensionAccountBalance, { unit, privacy })}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  距 60 歲剩餘 {retireRemYears} 年 {retireRemMonths} 個月（{monthsToRetire} 月）
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              {[
                { label: '勞保年資滿 25 年 (2029/07)', val: laborSeniorityYears, max: 25, color: 'var(--accent)' },
                { label: '現職公司年資滿 25 年 (2033/05)', val: companySeniorityYears, max: 25, color: 'var(--accent-2)' },
                { label: '60 歲預估總年資 (目標 40 年)', val: laborSeniorityYears, max: 40, color: 'var(--warn)' },
              ].map((p) => {
                const pct = Math.min(100, Math.round((p.val / p.max) * 1000) / 10);
                return (
                  <div key={p.label}>
                    <div className="flex justify-between mb-1">
                      <span>{p.label}</span>
                      <span className="num-mono font-bold">{p.val} / {p.max} 年 ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Dynamic Financial Events Timeline */}
        <div className="fin-card rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              重大財務事件時間軸 ({startYear}–{retireYear})
            </div>
            <a
              href="https://docs.google.com/spreadsheets/d/1cMJl1gKe0Z9b02Mv5JRsXEn57-5wzOZmN5ZqiLuRnOc/edit"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-lg"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
            >
              編輯事件表 <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {mergedEvents.map((ev, idx) => {
              const daysLeft = daysBetween(today, ev.date);
              const isPast = daysLeft < 0;
              const yearsLeft = (daysLeft / 365.25).toFixed(1);
              return (
                <div
                  key={`${ev.date}-${ev.title}-${idx}`}
                  className="rounded-xl p-3 flex items-start justify-between gap-3 text-xs border"
                  style={{
                    background: isPast ? 'transparent' : ev.auto ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    borderColor: ev.auto ? 'var(--border-strong)' : 'var(--border-subtle)',
                    opacity: isPast ? 0.55 : 1,
                  }}
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="num-mono font-bold px-2 py-0.5 rounded" style={{ background: 'var(--bg-sidebar)', color: 'var(--accent)' }}>
                        {ev.date}
                      </span>
                      <span className="font-bold">{ev.title}</span>
                      {ev.auto && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}>
                          自動推算
                        </span>
                      )}
                    </div>
                    {ev.note && (
                      <div className="text-[11px] mt-1 line-clamp-2 whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                        {ev.note}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right num-mono">
                    {isPast ? (
                      <span className="px-2 py-0.5 rounded text-[10px]" style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                        已達成
                      </span>
                    ) : (
                      <span className="font-bold" style={{ color: daysLeft <= 180 ? 'var(--warn)' : 'var(--text-secondary)' }}>
                        {daysLeft < 365 ? `倒數 ${daysLeft} 天` : `約 ${yearsLeft} 年`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
