import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Coins, Clock, CheckCircle2, Sparkles } from 'lucide-react';
import { fmtMoney } from '../utils/format';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function buildMonthWeeks(year, monthIndex) {
  // monthIndex: 0-11, week starts on Sunday (0)
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);
  const startDow = firstDay.getDay();
  const totalDays = lastDay.getDate();

  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, iso });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

function MonthCalendarCard({ year, monthIndex, titleTag, exMap, payMap, todayIso, unit, privacy }) {
  const weeks = useMemo(() => buildMonthWeeks(year, monthIndex), [year, monthIndex]);
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const [hoveredIso, setHoveredIso] = useState(null);

  // Month totals
  const { monthExTotal, monthPayTotal, monthPendingTotal } = useMemo(() => {
    let exT = 0;
    let payT = 0;
    let pendT = 0;
    Object.entries(exMap).forEach(([dt, items]) => {
      if (dt.startsWith(monthPrefix)) items.forEach((x) => (exT += x.amount));
    });
    Object.entries(payMap).forEach(([dt, items]) => {
      if (dt.startsWith(monthPrefix)) {
        items.forEach((x) => {
          payT += x.amount;
          if (x.isPending) pendT += x.amount;
        });
      }
    });
    return { monthExTotal: exT, monthPayTotal: payT, monthPendingTotal: pendT };
  }, [exMap, payMap, monthPrefix]);

  return (
    <div className="fin-card rounded-2xl p-4">
      {/* Month Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-extrabold tracking-tight">
            {year} 年 {monthIndex + 1} 月
          </h3>
          {titleTag && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              {titleTag}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs num-mono">
          <span style={{ color: 'var(--accent-2)' }}>
            本月除息 <strong>{fmtMoney(monthExTotal, { unit: 'full', privacy })}</strong>
          </span>
          <span style={{ color: 'var(--up)' }}>
            本月配息 <strong>{fmtMoney(monthPayTotal, { unit: 'full', privacy })}</strong>
          </span>
          {monthPendingTotal > 0 && (
            <span className="px-2 py-0.5 rounded-md font-bold" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}>
              待入帳 {fmtMoney(monthPendingTotal, { unit: 'full', privacy })}
            </span>
          )}
        </div>
      </div>

      {/* 8-Column Grid: Sun..Sat + Weekly Payout Total */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-8 gap-1.5 mb-1.5 text-center text-xs font-bold">
            {WEEKDAYS.map((w, i) => (
              <div
                key={w}
                className="py-1.5 rounded-lg"
                style={{
                  background: 'var(--bg-elevated)',
                  color: i === 0 || i === 6 ? 'var(--text-muted)' : 'var(--text-secondary)',
                }}
              >
                週{w}
              </div>
            ))}
            <div className="py-1.5 rounded-lg" style={{ background: 'var(--up-bg)', color: 'var(--up)' }}>
              當週配息小計
            </div>
          </div>

          <div className="space-y-1.5">
            {weeks.map((week, wIdx) => {
              let weekPaySum = 0;
              let weekPendingSum = 0;
              let weekAllPast = true;
              week.forEach((cell) => {
                if (!cell) return;
                if (cell.iso >= todayIso) weekAllPast = false;
                (payMap[cell.iso] || []).forEach((p) => {
                  weekPaySum += p.amount;
                  if (p.isPending) weekPendingSum += p.amount;
                });
              });

              return (
                <div key={wIdx} className="grid grid-cols-8 gap-1.5 items-stretch">
                  {week.map((cell, dIdx) => {
                    if (!cell) {
                      return <div key={dIdx} className="h-[86px] rounded-xl opacity-20" style={{ background: 'var(--bg-elevated)' }} />;
                    }
                    const exItems = exMap[cell.iso] || [];
                    const payItems = payMap[cell.iso] || [];
                    const exTotal = exItems.reduce((s, x) => s + x.amount, 0);
                    const payTotal = payItems.reduce((s, x) => s + x.amount, 0);
                    const hasPending = payItems.some((x) => x.isPending);
                    const isToday = cell.iso === todayIso;
                    const isPast = cell.iso < todayIso;
                    const hasAny = exItems.length > 0 || payItems.length > 0;
                    const isHovered = hoveredIso === cell.iso && hasAny;

                    // Prevent popover from clipping at left/right edges
                    const alignClass = dIdx <= 1 ? 'left-0' : dIdx >= 5 ? 'right-0' : 'left-1/2 -translate-x-1/2';

                    return (
                      <div
                        key={cell.iso}
                        onMouseEnter={() => hasAny && setHoveredIso(cell.iso)}
                        onMouseLeave={() => setHoveredIso(null)}
                        className={`relative h-[86px] rounded-xl p-2 border flex flex-col justify-between transition ${
                          hasAny ? 'cursor-pointer' : ''
                        }`}
                        style={{
                          background: isToday
                            ? 'var(--accent-soft)'
                            : isPast
                            ? 'rgba(0,0,0,0.22)'
                            : hasAny
                            ? 'var(--bg-elevated)'
                            : 'rgba(255,255,255,0.015)',
                          borderColor: isToday
                            ? 'var(--accent)'
                            : isHovered
                            ? 'var(--border-strong)'
                            : 'var(--border-subtle)',
                          opacity: isPast && !isHovered ? 0.42 : 1,
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="text-xs font-bold num-mono"
                            style={{
                              color: isToday
                                ? 'var(--accent)'
                                : isPast
                                ? 'var(--text-muted)'
                                : dIdx === 0 || dIdx === 6
                                ? 'var(--text-muted)'
                                : 'var(--text-primary)',
                            }}
                          >
                            {cell.day}
                          </span>
                          {isToday && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded" style={{ background: 'var(--accent)', color: '#fff' }}>
                              今日
                            </span>
                          )}
                        </div>

                        {/* Compact Daily Totals (Ex-Div & Pay-Date) */}
                        <div className="space-y-1">
                          {exTotal > 0 && (
                            <div
                              className="rounded-md px-1.5 py-0.5 text-[11px] flex items-center justify-between gap-1 num-mono"
                              style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}
                            >
                              <span className="font-bold">除{exItems.length > 1 ? `(${exItems.length})` : ''}</span>
                              <span className="font-bold">{fmtMoney(exTotal, { unit: 'full', privacy })}</span>
                            </div>
                          )}
                          {payTotal > 0 && (
                            <div
                              className="rounded-md px-1.5 py-0.5 text-[11px] flex items-center justify-between gap-1 num-mono"
                              style={{
                                background: hasPending ? 'var(--warn-bg)' : 'var(--up-bg)',
                                color: hasPending ? 'var(--warn)' : 'var(--up)',
                              }}
                            >
                              <span className="font-bold">
                                {hasPending ? '待' : '領'}
                                {payItems.length > 1 ? `(${payItems.length})` : ''}
                              </span>
                              <span className="font-extrabold">{fmtMoney(payTotal, { unit: 'full', privacy })}</span>
                            </div>
                          )}
                        </div>

                        {/* Hover Floating Popover with Full Code + Name + Amount */}
                        {isHovered && (
                          <div
                            className={`absolute z-40 ${wIdx === 0 ? 'top-full mt-2' : 'bottom-full mb-2'} w-72 rounded-xl p-3 border shadow-2xl pointer-events-none ${alignClass}`}
                            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                          >
                            <div className="text-xs font-bold pb-1.5 mb-2 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                              <span className="num-mono">{cell.iso}</span>
                              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {isPast ? '已過日期' : isToday ? '今日' : '未來排程'}
                              </span>
                            </div>

                            {exItems.length > 0 && (
                              <div className="mb-2">
                                <div className="text-[11px] font-bold mb-1 flex items-center justify-between" style={{ color: 'var(--accent-2)' }}>
                                  <span>● 除息明細 ({exItems.length} 檔)</span>
                                  <span className="num-mono">{fmtMoney(exTotal, { unit: 'full', privacy })}</span>
                                </div>
                                <div className="space-y-1">
                                  {exItems.map((it, idx) => (
                                    <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                                      <span className="truncate">
                                        <span className="num-mono font-bold mr-1" style={{ color: 'var(--accent-2)' }}>{it.code}</span>
                                        {it.name}
                                      </span>
                                      <span className="num-mono font-semibold shrink-0">{fmtMoney(it.amount, { unit: 'full', privacy })}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {payItems.length > 0 && (
                              <div>
                                <div
                                  className="text-[11px] font-bold mb-1 flex items-center justify-between"
                                  style={{ color: hasPending ? 'var(--warn)' : 'var(--up)' }}
                                >
                                  <span>● {hasPending ? '待入帳配息' : '配息入帳'} ({payItems.length} 檔)</span>
                                  <span className="num-mono">{fmtMoney(payTotal, { unit: 'full', privacy })}</span>
                                </div>
                                <div className="space-y-1">
                                  {payItems.map((it, idx) => (
                                    <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                                      <span className="truncate">
                                        <span className="num-mono font-bold mr-1" style={{ color: it.isPending ? 'var(--warn)' : 'var(--up)' }}>
                                          {it.code}
                                        </span>
                                        {it.name}
                                      </span>
                                      <span
                                        className="num-mono font-bold shrink-0"
                                        style={{ color: it.isPending ? 'var(--warn)' : 'var(--up)' }}
                                      >
                                        {fmtMoney(it.amount, { unit: 'full', privacy })}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Rightmost Weekly Payout Subtotal Cell */}
                  <div
                    className="h-[86px] rounded-xl p-2 border flex flex-col items-center justify-center text-center"
                    style={{
                      background: weekPaySum > 0 ? 'var(--up-bg)' : 'var(--bg-elevated)',
                      borderColor: weekPaySum > 0 ? 'rgba(239,68,68,0.28)' : 'var(--border-subtle)',
                      opacity: weekAllPast ? 0.45 : 1,
                    }}
                  >
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>第 {wIdx + 1} 週配息</div>
                    <div
                      className="text-sm font-extrabold num-mono mt-0.5"
                      style={{ color: weekPaySum > 0 ? 'var(--up)' : 'var(--text-muted)' }}
                    >
                      {weekPaySum > 0 ? fmtMoney(weekPaySum, { unit: 'full', privacy }) : '$0'}
                    </div>
                    {weekPendingSum > 0 && (
                      <div className="text-[10px] num-mono font-semibold mt-0.5" style={{ color: 'var(--warn)' }}>
                        待領 {fmtMoney(weekPendingSum, { unit: 'full', privacy })}
                      </div>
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

export default function DividendCalendarView({ data, unit, privacy }) {
  const cal = data.dividendCalendar || { exEvents: [], payEvents: [], pendingTotal: 0 };
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Base month offset (0 = current month + next month)
  const [monthOffset, setMonthOffset] = useState(0);

  const m1Date = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const m2Date = new Date(today.getFullYear(), today.getMonth() + monthOffset + 1, 1);

  const { exMap, payMap, pendingList, pendingSum, currMonthPay, nextMonthPay, currMonthEx } = useMemo(() => {
    const eMap = {};
    const pMap = {};
    const pList = [];
    let pSum = 0;

    (cal.exEvents || []).forEach((ev) => {
      if (!ev.date || ev.amount <= 0) return;
      if (!eMap[ev.date]) eMap[ev.date] = [];
      eMap[ev.date].push(ev);
    });

    (cal.payEvents || []).forEach((ev) => {
      if (!ev.date || ev.amount <= 0) return;
      if (!pMap[ev.date]) pMap[ev.date] = [];
      pMap[ev.date].push(ev);
      if (ev.isPending) {
        pList.push(ev);
        pSum += ev.amount;
      }
    });

    pList.sort((a, b) => a.date.localeCompare(b.date));

    const m1Prefix = `${m1Date.getFullYear()}-${String(m1Date.getMonth() + 1).padStart(2, '0')}`;
    const m2Prefix = `${m2Date.getFullYear()}-${String(m2Date.getMonth() + 1).padStart(2, '0')}`;

    let m1Pay = 0, m2Pay = 0, m1Ex = 0;
    (cal.payEvents || []).forEach((ev) => {
      if (ev.date?.startsWith(m1Prefix)) m1Pay += ev.amount;
      if (ev.date?.startsWith(m2Prefix)) m2Pay += ev.amount;
    });
    (cal.exEvents || []).forEach((ev) => {
      if (ev.date?.startsWith(m1Prefix)) m1Ex += ev.amount;
    });

    return {
      exMap: eMap,
      payMap: pMap,
      pendingList: pList,
      pendingSum: pSum || cal.pendingTotal || 0,
      currMonthPay: m1Pay,
      nextMonthPay: m2Pay,
      currMonthEx: m1Ex,
    };
  }, [cal, m1Date, m2Date]);

  return (
    <div className="space-y-4">
      {/* Top 4 Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="fin-card rounded-2xl p-4 border" style={{ borderColor: 'rgba(245,158,11,0.35)' }}>
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--warn)' }}>
            <Clock className="w-3.5 h-3.5" />
            待入帳配息總計
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--warn)' }}>
            {fmtMoney(pendingSum, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] mt-0.5 num-mono" style={{ color: 'var(--text-muted)' }}>
            共 {pendingList.length} 筆預估待領股息
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <Coins className="w-3.5 h-3.5" style={{ color: 'var(--up)' }} />
            {m1Date.getMonth() + 1} 月配息合計
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--up)' }}>
            {fmtMoney(currMonthPay, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            含已入帳與本月待入帳
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--up)' }} />
            {m2Date.getMonth() + 1} 月預期配息合計
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--up)' }}>
            {fmtMoney(nextMonthPay, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            本月除息將於次月陸續入帳
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <CalendarDays className="w-3.5 h-3.5" style={{ color: 'var(--accent-2)' }} />
            {m1Date.getMonth() + 1} 月除息總額
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--accent-2)' }}>
            {fmtMoney(currMonthEx, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            來源：證券資料總表（配息 B:L）
          </div>
        </div>
      </div>

      {/* Month Navigation Toolbar & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMonthOffset((o) => o - 1)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" /> 上個月
          </button>
          <button
            onClick={() => setMonthOffset(0)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold"
            style={{ background: monthOffset === 0 ? 'var(--accent)' : 'var(--bg-elevated)', color: monthOffset === 0 ? '#fff' : 'var(--text-primary)' }}
          >
            回到本月＋次月
          </button>
          <button
            onClick={() => setMonthOffset((o) => o + 1)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            下個月 <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>除</span>
            <span style={{ color: 'var(--text-secondary)' }}>除息日</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{ background: 'var(--up-bg)', color: 'var(--up)' }}>領</span>
            <span style={{ color: 'var(--text-secondary)' }}>已入帳配息</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}>待</span>
            <span style={{ color: 'var(--text-secondary)' }}>待入帳預估配息</span>
          </span>
        </div>
      </div>

      {/* Current Month Calendar */}
      <MonthCalendarCard
        year={m1Date.getFullYear()}
        monthIndex={m1Date.getMonth()}
        titleTag={monthOffset === 0 ? '本月' : undefined}
        exMap={exMap}
        payMap={payMap}
        todayIso={todayIso}
        unit={unit}
        privacy={privacy}
      />

      {/* Next Month Calendar */}
      <MonthCalendarCard
        year={m2Date.getFullYear()}
        monthIndex={m2Date.getMonth()}
        titleTag={monthOffset === 0 ? '次月' : undefined}
        exMap={exMap}
        payMap={payMap}
        todayIso={todayIso}
        unit={unit}
        privacy={privacy}
      />

      {/* Pending Payouts Checklist */}
      {pendingList.length > 0 && (
        <div className="fin-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--warn)' }} />
              待入帳配息明細（共 {pendingList.length} 筆）
            </div>
            <span className="text-sm font-extrabold num-mono" style={{ color: 'var(--warn)' }}>
              合計 {fmtMoney(pendingSum, { unit: 'full', privacy })}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {pendingList.map((p, idx) => (
              <div
                key={`${p.date}-${p.code}-${idx}`}
                className="rounded-xl p-3 border flex items-center justify-between gap-2 text-xs"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0">
                  <div className="text-[11px] num-mono font-bold" style={{ color: 'var(--warn)' }}>{p.date}</div>
                  <div className="font-bold truncate mt-0.5">
                    <span className="num-mono mr-1" style={{ color: 'var(--accent-2)' }}>{p.code}</span>
                    {p.name}
                  </div>
                </div>
                <div className="text-right font-extrabold num-mono shrink-0" style={{ color: 'var(--up)' }}>
                  {fmtMoney(p.amount, { unit: 'full', privacy })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
