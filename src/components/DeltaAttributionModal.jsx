import React from 'react';
import { X, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';

export default function DeltaAttributionModal({ open, onClose, latest, previous, delta, unit, privacy }) {
  if (!open) return null;

  const rows = [
    { label: '股票市值變動', val: delta.stocks, prev: previous.stocks, curr: latest.stocks },
    { label: '現金水位變動', val: delta.cash, prev: previous.cash, curr: latest.cash },
    { label: '基金市值變動', val: delta.mutualFunds, prev: previous.mutualFunds, curr: latest.mutualFunds },
    { label: '總負債變動 (反向)', val: -delta.totalLiabilities, prev: previous.totalLiabilities, curr: latest.totalLiabilities },
  ];

  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.val)), 1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overscroll-contain" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain rounded-2xl p-6 relative border shadow-2xl"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-base font-bold">單日淨資產變動歸因</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {previous.date} → {latest.date}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10" style={{ color: 'var(--text-secondary)' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl p-4 mb-4 flex items-center justify-between" style={{ background: 'var(--bg-elevated)' }}>
          <div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>淨資產日增減</div>
            <div
              className="text-2xl font-extrabold num-mono mt-0.5 flex items-center gap-1"
              style={{ color: delta.netWorth >= 0 ? 'var(--up)' : 'var(--down)' }}
            >
              {delta.netWorth >= 0 ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownRight className="w-5 h-5" />}
              {fmtMoney(delta.netWorth, { unit: 'full', privacy, signed: true })}
            </div>
          </div>
          <span
            className="text-sm font-bold num-mono px-2.5 py-1 rounded-lg"
            style={{
              color: delta.netWorth >= 0 ? 'var(--up)' : 'var(--down)',
              background: delta.netWorth >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
            }}
          >
            {fmtPct(delta.netWorthPct, { signed: true })}
          </span>
        </div>

        <div className="space-y-3">
          {rows.map((r) => {
            const isPos = r.val >= 0;
            const barW = Math.min(100, (Math.abs(r.val) / maxAbs) * 100);
            return (
              <div key={r.label} className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium">{r.label}</span>
                  <span
                    className="font-bold num-mono"
                    style={{ color: r.val === 0 ? 'var(--text-muted)' : isPos ? 'var(--up)' : 'var(--down)' }}
                  >
                    {fmtMoney(r.val, { unit: 'full', privacy, signed: true })}
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden bg-black/20">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${r.val === 0 ? 0 : Math.max(4, barW)}%`,
                      background: isPos ? 'var(--up)' : 'var(--down)',
                    }}
                  />
                </div>
                <div className="flex justify-between text-[10px] mt-1 num-mono" style={{ color: 'var(--text-muted)' }}>
                  <span>昨日 {fmtMoney(r.prev, { unit, privacy })}</span>
                  <span>今日 {fmtMoney(r.curr, { unit, privacy })}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
