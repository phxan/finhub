import React from 'react';
import { fmtMoney } from '../utils/format';

/**
 * Unified Dual-State Progress Bar for CTBC 15M VIP:
 * - When NAV < Principal (drawdown): Solid bar up to NAV + Dashed/Hatched segment from NAV to Principal (shrinkage zone)
 * - When NAV >= Principal (growth):  Solid base bar up to Principal + Solid Red/Up growth segment from Principal to NAV
 */
export default function CtbcVipProgressBar({ ctbcVip, unit, privacy, compact = false, prestige = false }) {
  if (!ctbcVip) return null;
  const target = ctbcVip.target || 15000000;
  const principal = ctbcVip.aumByPrincipal || 0;
  const nav = ctbcVip.aumByNav || 0;
  const diff = nav - principal; // negative = drawdown, positive = market gain
  const isGain = diff >= 0;

  const principalPct = Math.min(100, Math.max(0, (principal / target) * 100));
  const navPct = Math.min(100, Math.max(0, (nav / target) * 100));

  const basePct = isGain ? principalPct : navPct;
  const deltaPct = Math.abs(navPct - principalPct);
  const reachedTrigger = nav >= target;

  return (
    <div className="w-full">
      {/* Header numbers */}
      <div className="flex items-center justify-between gap-2 text-xs mb-1.5 flex-wrap">
        <span className="font-bold flex items-center gap-1.5" style={{ color: prestige ? '#f5efe6' : undefined }}>
          {compact && (
            <span
              className="text-[10px] font-extrabold tracking-wider px-1.5 py-0.5 rounded border"
              style={{
                background: 'linear-gradient(135deg, #2a241c, #141210)',
                borderColor: 'rgba(214,185,140,0.55)',
                color: '#e8d5b7',
              }}
            >
              CTBC 鼎富家
            </span>
          )}
          <span>{compact ? '1,500 萬 VIP' : '1,500 萬贖回重扣門檻進度（本金 vs 實際認列雙軌）'}</span>
          {reachedTrigger && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{ background: 'var(--up-bg)', color: 'var(--up)' }}>
              達標可贖回重扣
            </span>
          )}
        </span>
        <span className="num-mono font-extrabold flex items-center gap-1.5">
          <span style={{ color: '#e8d5b7' }}>實際認列 {navPct.toFixed(1)}%</span>
          <span style={{ color: 'var(--text-muted)' }}>/</span>
          <span style={{ color: prestige ? '#a1a1aa' : 'var(--text-secondary)' }}>本金口徑 {principalPct.toFixed(1)}%</span>
        </span>
      </div>

      {/* Unified Dual-State Track */}
      <div
        className={`relative w-full ${compact ? 'h-2.5' : 'h-4'} rounded-full overflow-hidden flex items-center`}
        style={{ background: prestige ? 'rgba(255,255,255,0.08)' : 'var(--bg-elevated)' }}
      >
        {/* Segment 1: Solid Base (Champagne Gold Metallic Gradient) */}
        <div
          className="h-full transition-all"
          style={{
            width: `${basePct}%`,
            background: isGain
              ? 'linear-gradient(90deg, #9a7b4f, #d6b98c)'
              : 'linear-gradient(90deg, #b89668, #e8d5b7)',
            borderTopLeftRadius: '9999px',
            borderBottomLeftRadius: '9999px',
            borderTopRightRadius: deltaPct < 0.2 ? '9999px' : '0',
            borderBottomRightRadius: deltaPct < 0.2 ? '9999px' : '0',
          }}
        />

        {/* Segment 2: Either Dashed Shrinkage Zone (NAV < Principal) OR Solid Growth Gain Zone (NAV >= Principal) */}
        {deltaPct > 0.1 && (
          isGain ? (
            <div
              className="h-full transition-all"
              style={{
                width: `${deltaPct}%`,
                background: 'var(--up)',
                borderTopRightRadius: '9999px',
                borderBottomRightRadius: '9999px',
              }}
              title={`市場成長獲利：+${fmtMoney(diff, { unit, privacy })}`}
            />
          ) : (
            <div
              className="h-full transition-all box-border"
              style={{
                width: `${deltaPct}%`,
                backgroundImage:
                  'repeating-linear-gradient(135deg, rgba(16,185,129,0.28) 0px, rgba(16,185,129,0.28) 4px, transparent 4px, transparent 8px)',
                borderTop: '1.5px dashed var(--down)',
                borderBottom: '1.5px dashed var(--down)',
                borderRight: '1.5px dashed var(--down)',
                borderTopRightRadius: '9999px',
                borderBottomRightRadius: '9999px',
              }}
              title={`淨值縮水區間：${fmtMoney(diff, { unit, privacy, signed: true })}`}
            />
          )
        )}
      </div>

      {/* Legend & Gap Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] num-mono">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1" style={{ color: prestige ? '#d4d4d8' : 'var(--text-secondary)' }}>
            <span className="w-2.5 h-2 rounded-sm inline-block" style={{ background: '#d6b98c' }} />
            {isGain ? '本金基礎' : '實際認列'} {fmtMoney(isGain ? principal : nav, { unit, privacy })}
          </span>
          {isGain ? (
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--up)' }}>
              <span className="w-2.5 h-2 rounded-sm inline-block" style={{ background: 'var(--up)' }} />
              成長獲利 {fmtMoney(diff, { unit, privacy, signed: true })}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--down)' }}>
              <span
                className="w-3 h-2 rounded-sm inline-block"
                style={{
                  border: '1px dashed var(--down)',
                  background: 'rgba(16,185,129,0.2)',
                }}
              />
              帳面縮水 {fmtMoney(diff, { unit, privacy, signed: true })}
            </span>
          )}
        </div>
        {!compact && (
          <span style={{ color: 'var(--text-muted)' }}>
            距 1,500 萬實質差額：{fmtMoney(Math.max(0, target - nav), { unit, privacy })}
          </span>
        )}
      </div>
    </div>
  );
}
