import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, TrendingDown, Calculator } from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';

export default function StressTestModal({ open, onClose, latest, taiexMeta, unit, privacy }) {
  const baseTaiex = Math.round(taiexMeta?.index || 38880);
  const [simTaiex, setSimTaiex] = useState(baseTaiex);

  // Reset simulator slider to current live TAIEX whenever modal opens or TAIEX updates
  useEffect(() => {
    if (open) {
      setSimTaiex(baseTaiex);
    }
  }, [open, baseTaiex]);

  if (!open) return null;

  const capRatio = latest?.capitalMaintenanceRatio || 182.6;
  const yuaRatio = latest?.yuantaMaintenanceRatio || 189.78;
  const currentRatio = +(((capRatio * 4777825) + (yuaRatio * 4600000)) / (4777825 + 4600000)).toFixed(2);
  const pledgeLoan = latest?.pledge || 9377825;
  const impliedCollateral = (pledgeLoan * currentRatio) / 100;

  const calcThreshold = (targetRatio) => {
    const factor = targetRatio / currentRatio;
    const targetPoints = Math.round(baseTaiex * factor);
    const dropPoints = targetPoints - baseTaiex;
    const dropPct = (factor - 1) * 100;
    return { targetRatio, targetPoints, dropPoints, dropPct };
  };

  const tiers = [
    {
      ...calcThreshold(180),
      label: '安全警戒線',
      desc: '最近一道防線，開始留意現金水位',
      color: 'var(--warn)',
      bg: 'var(--warn-bg)',
    },
    {
      ...calcThreshold(167),
      label: '死守底線',
      desc: '只繳息不還本門檻，務必守住此點位',
      color: 'var(--accent)',
      bg: 'var(--accent-soft)',
    },
    {
      ...calcThreshold(140),
      label: '斷頭追繳線',
      desc: '低於此線將觸發券商追繳通知',
      color: 'var(--down)',
      bg: 'var(--down-bg)',
    },
  ];

  // Simulation math for custom TAIEX point
  const simFactor = baseTaiex > 0 ? simTaiex / baseTaiex : 1;
  const simDropPct = (simFactor - 1) * 100;
  const simRatio = +(currentRatio * simFactor).toFixed(1);
  const simCollateral = impliedCollateral * simFactor;
  const repayFor167 = Math.max(0, Math.round(pledgeLoan - simCollateral / 1.67));
  const repayFor180 = Math.max(0, Math.round(pledgeLoan - simCollateral / 1.8));
  const cashAvail = latest?.cash || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overscroll-contain" onClick={onClose}>
      <div
        className="w-full max-w-2xl rounded-2xl p-6 relative max-h-[90vh] overflow-y-auto overscroll-contain border shadow-2xl"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-lg font-bold">台股大盤點位反推・質押維持率壓力測試</h2>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              以當日加權指數 1:1 連動保守推估（您的質押標的多為低波動高股息/債券 ETF，實際防禦力更強）
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Read-only Live TAIEX + Current Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          <div className="rounded-xl p-3.5" style={{ background: 'var(--bg-elevated)' }}>
            <div className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>當日加權指數 (TAIEX)</div>
            <div className="text-xl font-extrabold num-mono">
              {baseTaiex.toLocaleString()} <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>點</span>
            </div>
            <div
              className="text-[11px] num-mono mt-0.5 font-semibold"
              style={{ color: (taiexMeta?.change || 0) >= 0 ? 'var(--up)' : 'var(--down)' }}
            >
              {(taiexMeta?.change || 0) >= 0 ? '+' : ''}
              {taiexMeta?.change ?? 0} ({fmtPct(taiexMeta?.changePct ?? 0, { signed: true })})
            </div>
          </div>
          <div className="rounded-xl p-3.5" style={{ background: 'var(--bg-elevated)' }}>
            <div className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>目前質押維持率 (總計)</div>
            <div className="text-xl font-extrabold num-mono" style={{ color: 'var(--accent)' }}>
              {currentRatio.toFixed(1)}%
            </div>
            <div className="text-[11px] mt-0.5 num-mono" style={{ color: 'var(--text-muted)' }}>
              群益 {(latest?.capitalMaintenanceRatio || 182.6).toFixed(1)}% ｜ 元大 {(latest?.yuantaMaintenanceRatio || 189.8).toFixed(1)}%
            </div>
          </div>
          <div className="rounded-xl p-3.5" style={{ background: 'var(--bg-elevated)' }}>
            <div className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>手頭可動用現金</div>
            <div className="text-xl font-extrabold num-mono">
              {fmtMoney(cashAvail, { unit, privacy })}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              極端回檔時的補繳後盾
            </div>
          </div>
        </div>

        {/* 3 Reverse-Calculated Defense Tiers */}
        <div className="mb-5">
          <div className="text-xs font-semibold uppercase tracking-wider mb-2.5 flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <TrendingDown className="w-3.5 h-3.5" />
            反推三大警戒點位（基準 {baseTaiex.toLocaleString()} 點）
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {tiers.map((t) => (
              <div
                key={t.targetRatio}
                className="rounded-xl p-4 border"
                style={{ background: t.bg, borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(0,0,0,0.22)', color: t.color }}>
                    維持率 {t.targetRatio}%
                  </span>
                  <span className="text-xs font-semibold" style={{ color: t.color }}>{t.label}</span>
                </div>
                <div className="text-2xl font-extrabold num-mono mt-2">
                  {t.targetPoints.toLocaleString()} <span className="text-xs font-normal" style={{ color: 'var(--text-secondary)' }}>點</span>
                </div>
                <div className="text-xs num-mono mt-1 font-semibold" style={{ color: 'var(--down)' }}>
                  需跌 {Math.abs(t.dropPoints).toLocaleString()} 點 ({fmtPct(t.dropPct, { decimals: 1 })})
                </div>
                <div className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {t.desc}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Simulator (starts at current TAIEX) */}
        <div className="rounded-xl p-4 border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <Calculator className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              自由模擬：拖曳模擬大盤點位
            </div>
            <div className="text-right">
              <span className="text-lg font-extrabold num-mono">{simTaiex.toLocaleString()} 點</span>
              <span
                className="ml-2 text-xs font-bold num-mono px-1.5 py-0.5 rounded"
                style={{
                  color: simDropPct >= 0 ? 'var(--up)' : 'var(--down)',
                  background: simDropPct >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                }}
              >
                {simDropPct === 0 ? '目前水位' : fmtPct(simDropPct, { signed: true, decimals: 1 })}
              </span>
            </div>
          </div>

          <input
            type="range"
            min={Math.round(baseTaiex * 0.5)}
            max={Math.round(baseTaiex * 1.15)}
            step={100}
            value={simTaiex}
            onChange={(e) => setSimTaiex(Number(e.target.value))}
            className="w-full cursor-pointer my-2"
            style={{ accentColor: 'var(--accent)' }}
          />
          <div className="flex justify-between text-[10px] num-mono mb-2" style={{ color: 'var(--text-muted)' }}>
            <span>{Math.round(baseTaiex * 0.5).toLocaleString()} (-50%)</span>
            <button onClick={() => setSimTaiex(baseTaiex)} className="underline hover:opacity-80" style={{ color: 'var(--accent)' }}>
              回到目前 {baseTaiex.toLocaleString()} 點
            </button>
            <span>{Math.round(baseTaiex * 1.15).toLocaleString()} (+15%)</span>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>預估維持率</div>
              <div
                className="text-lg font-bold num-mono"
                style={{
                  color: simRatio >= 180 ? 'var(--accent)' : simRatio >= 167 ? 'var(--warn)' : 'var(--down)',
                }}
              >
                {simRatio}%
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>守住 167% 需補還</div>
              <div className="text-lg font-bold num-mono">
                {repayFor167 > 0 ? fmtMoney(repayFor167, { unit, privacy }) : '無需補繳'}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>拉回 180% 需補還</div>
              <div className="text-lg font-bold num-mono">
                {repayFor180 > 0 ? fmtMoney(repayFor180, { unit, privacy }) : '安全區間'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
