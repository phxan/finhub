import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Copy,
  Check,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Calculator,
  RefreshCw,
  Loader2,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';
import { gasPost } from '../utils/gasApi';
import CathayManagedPanel from './CathayManagedPanel';

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Always round UP to the nearest 100 (無條件進位到百位)
function ceil100(n) {
  if (!n || n <= 0) return 0;
  return Math.ceil(n / 100) * 100;
}

export default function ManagedFundsView({ data, unit, privacy, apiUrl, authToken, onManagedUpdated, onCathayUpdated }) {
  const [subMode, setSubMode] = useState('bama'); // bama | an | zhi
  const mf = data.managedFunds;
  const cm = data.cathayManaged || null;
  const portfolioYield = data.latest?.portfolioYield || mf?.config?.portfolioYield || 6.82;

  // Scheme B default: 全戶殖利率 × 85%
  const [factorPct, setFactorPct] = useState(mf?.config?.factorPct || 85);
  const [memberFilter, setMemberFilter] = useState('all'); // all | mom | dad | unpaid
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  // New capital contribution & instant interest calculator
  const [form, setForm] = useState({
    member: 'mom',
    date: todayIso(),
    amount: '',
    floorPaid: false,
    note: '期中加碼',
  });

  const showNotice = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  if (!mf) {
    return (
      <div className="fin-card rounded-2xl p-8 text-center space-y-3">
        <Users className="w-10 h-10 mx-auto" style={{ color: 'var(--accent)' }} />
        <div className="text-base font-bold">代操帳戶管理（咕投）尚未啟用</div>
        <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          請將最新版 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)' }}>FinHub_Sync_Engine.gs</code> 貼至 Apps Script 並部署新版本即可啟用。
        </p>
      </div>
    );
  }

  // Scheme B Dynamic Yield Math
  const baseYield = +(portfolioYield * (factorPct / 100)).toFixed(2);
  const floorRate = 2.0;
  const semiAnnualTotalRate = +Math.max(0, (baseYield - floorRate) * 0.8).toFixed(2);
  const parentTotalRate = +(floorRate + semiAnnualTotalRate).toFixed(2);
  const userSpreadRate = +(portfolioYield - parentTotalRate).toFixed(2);

  const mom = mf.members?.mom || { id: 'mom', name: '媽媽', bankName: '台灣銀行', bankCode: '004', accountNumber: '', principal: 0 };
  const dad = mf.members?.dad || { id: 'dad', name: '爸爸', bankName: '中華郵局', bankCode: '700', accountNumber: '', principal: 0 };
  const totalPrincipal = (mom.principal || 0) + (dad.principal || 0);
  const contributions = mf.contributions || [];
  const payouts = mf.payouts || [];

  // Determine next upcoming payout year (since 2026 is fully settled, default to 2027)
  const nextYear = '2027';

  // Instant calculator for new contribution (投入當月即算 1 個月: 13 - month, 無條件進位到百位)
  const formMonth = Number(String(form.date || todayIso()).slice(5, 7)) || 1;
  const formMonths = Math.max(1, Math.min(12, 13 - formMonth));
  const formAmtNum = Number(form.amount) > 0 ? Math.round(Number(form.amount)) : 0;
  const instantFloorInterest = ceil100((formAmtNum * 0.02 / 12) * formMonths);
  const instantSingleSemiPayout = ceil100((formAmtNum * (semiAnnualTotalRate / 100) / 12) * formMonths / 2);

  // Build side-by-side annual table rows (matching 咕投 layout: 2019..2026 actuals + 2027 estimate)
  const buildMemberTable = (memberObj) => {
    const memberPayouts = payouts
      .filter((p) => p.member === memberObj.id && p.total > 0)
      .sort((a, b) => a.year.localeCompare(b.year));

    const existingNext = payouts.find((p) => p.member === memberObj.id && p.year === nextYear);
    const prin = memberObj.principal || 0;
    const estFeb1 = ceil100(prin * 0.02);
    const estSemi = ceil100((prin * (semiAnnualTotalRate / 100)) / 2);
    const nextFeb1 = existingNext?.feb1 || 0;
    const nextMay1 = existingNext?.may1 || 0;
    const nextNov1 = existingNext?.nov1 || 0;
    const nextEstTotal = (nextFeb1 || estFeb1) + (nextMay1 || estSemi) + (nextNov1 || estSemi);
    const nextEstRate = prin > 0 ? +((nextEstTotal / prin) * 100).toFixed(2) : 0;

    const lifetimeTotal = memberPayouts.reduce((s, p) => s + p.total, 0);
    const unpaidFloor = contributions
      .filter((c) => c.member === memberObj.id && !c.floorPaid)
      .reduce((s, c) => s + ceil100((c.amount * 0.02 / 12) * c.months), 0);

    return {
      member: memberObj,
      historyRows: memberPayouts,
      nextRow: {
        year: nextYear,
        principal: prin,
        feb1: nextFeb1,
        may1: nextMay1,
        nov1: nextNov1,
        estFeb1,
        estMay1: estSemi,
        estNov1: estSemi,
        estTotal: nextEstTotal,
        estRate: nextEstRate,
      },
      lifetimeTotal,
      unpaidFloor,
    };
  };

  const momTable = buildMemberTable(mom);
  const dadTable = buildMemberTable(dad);

  const filteredContribs = useMemo(() => {
    return contributions.filter((c) => {
      if (memberFilter === 'mom' && c.member !== 'mom') return false;
      if (memberFilter === 'dad' && c.member !== 'dad') return false;
      if (memberFilter === 'unpaid' && c.floorPaid) return false;
      return true;
    });
  }, [contributions, memberFilter]);

  const callManagedApi = async (payload, okMsg) => {
    setBusy(true);
    try {
      const json = await gasPost(apiUrl, authToken, {
        factorPct,
        ...payload,
      });
      if (!json.ok) throw new Error(json.error || '寫入失敗');
      if (json.managedFunds && onManagedUpdated) onManagedUpdated(json.managedFunds, json.upcomingLedgerEvents);
      showNotice('ok', okMsg || '已同步寫回「咕投」並更新台灣銀行／LINE BANK 預約分潤');
      return json;
    } catch (err) {
      showNotice('err', `寫入失敗：${err.message}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (id, label, num) => {
    if (!num) return;
    try {
      await navigator.clipboard.writeText(num);
      setCopiedId(id);
      showNotice('ok', `已複製${label}帳號：${num}`);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      showNotice('err', '瀏覽器不允許自動複製');
    }
  };

  const handleAddContrib = async (e) => {
    e.preventDefault();
    if (!formAmtNum) {
      showNotice('err', '請輸入投入金額');
      return;
    }
    const res = await callManagedApi(
      {
        action: 'managed_add_contrib',
        contrib: {
          member: form.member,
          date: form.date,
          amount: formAmtNum,
          floorPaid: form.floorPaid,
          note: form.note,
        },
      },
      `已新增${form.member === 'mom' ? '媽媽' : '爸爸'}投入並同步回寫「咕投」`
    );
    if (res) {
      setForm({ member: form.member, date: todayIso(), amount: '', floorPaid: false, note: '期中加碼' });
    }
  };

  const handleToggleFloor = async (c) => {
    await callManagedApi(
      { action: 'managed_toggle_floor', contribId: c.id, floorPaid: !c.floorPaid },
      !c.floorPaid ? `已標記「${c.date}」2% 保底息為已發放` : `已改回未發放狀態`
    );
  };

  const handleDeleteContrib = async (c) => {
    if (!window.confirm(`確定要刪除「${c.date} ${c.member === 'mom' ? '媽媽' : '爸爸'} ${fmtMoney(c.amount, { unit: 'full' })}」嗎？`)) return;
    await callManagedApi(
      { action: 'managed_delete_contrib', contribId: c.id },
      '已刪除投入紀錄並同步更新「咕投」總本金'
    );
  };

  const handleConfirmSinglePayout = async (memberId, memberName, principal, period, amount) => {
    const label = period === 'feb1' ? '2/1 保證2%' : period === 'may1' ? '5/1 配息' : '11/1 配息';
    if (!window.confirm(`確認已匯給${memberName} ${nextYear} 年「${label}」${fmtMoney(amount, { unit: 'full' })} 並記錄入表嗎？`)) return;
    await callManagedApi(
      {
        action: 'managed_record_payout',
        year: nextYear,
        period,
        items: [{ member: memberId, principal, amount }],
      },
      `已記錄${memberName} ${nextYear} 年 ${label}！`
    );
  };

  const handleSyncRateToSheet = async () => {
    await callManagedApi(
      { action: 'managed_sync_rate', factorPct },
      `已同步回寫「咕投」(${baseYield.toFixed(2)}%)、「投資分潤CSV (bama.html)」與台銀／LINE BANK 未來分潤預約列`
    );
  };

  const rateLock = mf?.rateLock || null;
  const nextSemiPeriodKey = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const md = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (md < '05-01') return `${y}-may1`;
    if (md < '11-01') return `${y}-nov1`;
    return `${y + 1}-may1`;
  }, []);

  const handleLockRate = async () => {
    const label = nextSemiPeriodKey.endsWith('may1') ? `${nextSemiPeriodKey.slice(0, 4)}/05/01` : `${nextSemiPeriodKey.slice(0, 4)}/11/01`;
    if (!window.confirm(`確定鎖定「${label}」分潤基準利率為 ${baseYield.toFixed(2)}%（全戶 ${portfolioYield.toFixed(2)}% × ${factorPct}%）並同步至台灣銀行／LINE BANK 帳本嗎？`)) return;
    await callManagedApi(
      { action: 'managed_lock_rate', periodKey: nextSemiPeriodKey, lockedBasePct: +baseYield.toFixed(2), factorPct },
      `已鎖定 ${label} 基準利率 ${baseYield.toFixed(2)}% 並更新台銀／LINE BANK 預約金額`
    );
  };

  const handleUnlockRate = async () => {
    await callManagedApi(
      { action: 'managed_unlock_rate', factorPct },
      '已解除利率鎖定，恢復隨全戶殖利率動態試算並更新銀行預約列'
    );
  };

  const renderMemberSheetCard = (tbl, accentColor) => {
    const { member, historyRows, nextRow, lifetimeTotal, unpaidFloor } = tbl;
    const sharePct = totalPrincipal > 0 ? ((member.principal / totalPrincipal) * 100).toFixed(1) : '0.0';
    return (
      <div className="fin-card rounded-2xl p-4 overflow-x-auto">
        {/* Card Header matching 咕投 */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: accentColor }} />
            <span className="text-base font-extrabold">{member.name}損益</span>
            <span className="text-xs num-mono px-2 py-0.5 rounded-md font-bold" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>
              總本金 {fmtMoney(member.principal, { unit, privacy })} ({sharePct}%)
            </span>
            {unpaidFloor > 0 && (
              <button
                onClick={() => setMemberFilter('unpaid')}
                className="text-[11px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1"
                style={{ background: 'rgba(245, 158, 11, 0.2)', color: 'var(--warn)' }}
              >
                <AlertCircle className="w-3 h-3" />
                期中 2% 未發 {fmtMoney(unpaidFloor, { unit: 'full', privacy })}
              </button>
            )}
          </div>

          {member.accountNumber && (
            <button
              onClick={() => handleCopy(member.id, `${member.name}${member.bankName}`, member.accountNumber)}
              className="inline-flex items-center gap-1.5 text-[11px] num-mono px-2.5 py-1 rounded-lg border transition hover:opacity-90"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              title="點擊複製收款帳號"
            >
              <span>{member.bankName} ({member.bankCode})</span>
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                {privacy ? '••••••••' : member.accountNumber}
              </span>
              {copiedId === member.id ? <Check className="w-3 h-3" style={{ color: 'var(--up)' }} /> : <Copy className="w-3 h-3" />}
            </button>
          )}
        </div>

        {/* Familiar 咕投 Annual Table */}
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}>
              <th className="py-2 text-left w-14">年度</th>
              <th className="py-2 text-right">本金</th>
              <th className="py-2 text-right">2/1 (保證2%)</th>
              <th className="py-2 text-right">5/1 (配息)</th>
              <th className="py-2 text-right">11/1 (配息)</th>
              <th className="py-2 text-right">年合計</th>
              <th className="py-2 text-right w-16">年利率</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {historyRows.map((r) => (
              <tr key={r.year}>
                <td className="py-2 num-mono font-semibold" style={{ color: 'var(--text-secondary)' }}>{r.year}</td>
                <td className="py-2 text-right num-mono">{fmtMoney(r.principal, { unit: 'full', privacy })}</td>
                <td className="py-2 text-right num-mono">{r.feb1 > 0 ? fmtMoney(r.feb1, { unit: 'full', privacy }) : '—'}</td>
                <td className="py-2 text-right num-mono" style={{ color: r.may1 > 0 ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {r.may1 > 0 ? fmtMoney(r.may1, { unit: 'full', privacy }) : '—'}
                </td>
                <td className="py-2 text-right num-mono" style={{ color: r.nov1 > 0 ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {r.nov1 > 0 ? fmtMoney(r.nov1, { unit: 'full', privacy }) : '—'}
                </td>
                <td className="py-2 text-right num-mono font-bold">{fmtMoney(r.total, { unit: 'full', privacy })}</td>
                <td className="py-2 text-right num-mono font-semibold" style={{ color: 'var(--up)' }}>
                  {r.ratePct.toFixed(2)}%
                </td>
              </tr>
            ))}

            {/* 2027 Projected Row (Scheme B, Ceil to 100) */}
            <tr style={{ background: 'rgba(56, 189, 248, 0.06)' }}>
              <td className="py-2.5 num-mono font-bold" style={{ color: 'var(--accent)' }}>
                {nextRow.year}
                <span className="block text-[9px] font-normal">預估</span>
              </td>
              <td className="py-2.5 text-right num-mono font-semibold">{fmtMoney(nextRow.principal, { unit: 'full', privacy })}</td>
              {[
                { key: 'feb1', paid: nextRow.feb1, est: nextRow.estFeb1 },
                { key: 'may1', paid: nextRow.may1, est: nextRow.estMay1 },
                { key: 'nov1', paid: nextRow.nov1, est: nextRow.estNov1 },
              ].map((cell) => (
                <td key={cell.key} className="py-2.5 text-right num-mono">
                  {cell.paid > 0 ? (
                    <span className="font-bold" style={{ color: 'var(--up)' }}>
                      {fmtMoney(cell.paid, { unit: 'full', privacy })}
                    </span>
                  ) : (
                    <div className="flex flex-col items-end gap-0.5">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {fmtMoney(cell.est, { unit: 'full', privacy })}
                      </span>
                      <button
                        onClick={() => handleConfirmSinglePayout(member.id, member.name, nextRow.principal, cell.key, cell.est)}
                        disabled={busy}
                        className="text-[9px] px-1.5 py-0.5 rounded font-semibold hover:opacity-90"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--accent)' }}
                      >
                        記錄已發
                      </button>
                    </div>
                  )}
                </td>
              ))}
              <td className="py-2.5 text-right num-mono font-bold" style={{ color: 'var(--accent)' }}>
                {fmtMoney(nextRow.estTotal, { unit: 'full', privacy })}
              </td>
              <td className="py-2.5 text-right num-mono font-bold" style={{ color: 'var(--accent)' }}>
                {nextRow.estRate.toFixed(2)}%
              </td>
            </tr>

            {/* Lifetime Paid Sum Row */}
            <tr className="font-extrabold" style={{ background: 'var(--bg-elevated)' }}>
              <td className="py-2.5 px-1" colSpan={5}>歷年累計已發放合計（至 2026 已全數結清）</td>
              <td className="py-2.5 text-right num-mono text-sm" style={{ color: 'var(--up)' }}>
                {fmtMoney(lifetimeTotal, { unit: 'full', privacy })}
              </td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Portfolio Switcher: 爸媽分潤代操 / 安－國泰投資 / 直－國泰投資 */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'bama', label: '👨‍👩‍👦 爸媽分潤代操', sub: mf ? fmtMoney(totalPrincipal, { unit, privacy }) : '' },
          {
            id: 'an',
            label: '🌾 安－國泰投資',
            sub: cm?.an?.summary?.totalValueWithCash ? fmtMoney(cm.an.summary.totalValueWithCash, { unit, privacy }) : '哥哥',
            badge: cm?.an?.harvestReady ? '可收成' : null,
          },
          {
            id: 'zhi',
            label: '🤝 直－國泰投資',
            sub: cm?.zhi?.summary?.totalValueWithCash ? fmtMoney(cm.zhi.summary.totalValueWithCash, { unit, privacy }) : '朋友',
          },
        ].map((t) => {
          const active = subMode === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubMode(t.id)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border"
              style={{
                background: active ? 'var(--accent)' : 'var(--bg-elevated)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                color: active ? '#fff' : 'var(--text-primary)',
              }}
            >
              <span>{t.label}</span>
              {t.sub && (
                <span className="num-mono text-[11px] font-semibold" style={{ opacity: active ? 0.92 : 0.7 }}>
                  {t.sub}
                </span>
              )}
              {t.badge && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-md font-bold"
                  style={{ background: active ? 'rgba(255,255,255,0.22)' : 'rgba(16,185,129,0.2)', color: active ? '#fff' : '#34d399' }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {subMode === 'an' && (
        <CathayManagedPanel
          portfolio={cm?.an}
          unit={unit}
          privacy={privacy}
          gasUrl={apiUrl}
          apiToken={authToken}
          onUpdated={onCathayUpdated}
        />
      )}

      {subMode === 'zhi' && (
        <CathayManagedPanel
          portfolio={cm?.zhi}
          unit={unit}
          privacy={privacy}
          gasUrl={apiUrl}
          apiToken={authToken}
          onUpdated={onCathayUpdated}
        />
      )}

      {subMode === 'bama' && (
        <>
      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className="text-xs font-semibold px-3.5 py-2 rounded-xl border shadow-2xl flex items-center gap-1.5"
            style={{
              background: 'var(--bg-sidebar)',
              color: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
              borderColor: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
            }}
          >
            {toast.type === 'err' ? <AlertCircle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Row 1: Compact Scheme B Benchmark Bar */}
      <div className="fin-card rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Users className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              爸媽代操管理（方案 B：全戶殖利率 × {factorPct}%｜利息無條件進位至百位）
            </div>
            <p className="text-xs mt-0.5 num-mono" style={{ color: 'var(--text-secondary)' }}>
              全戶 {portfolioYield.toFixed(2)}% × {factorPct}% = 基準 {baseYield.toFixed(2)}% → 5/11 配發率 {semiAnnualTotalRate.toFixed(2)}% ＋ 保底 2% ＝{' '}
              <span className="font-bold" style={{ color: 'var(--up)' }}>年化 {parentTotalRate.toFixed(2)}%</span>
              {' ｜ '}您的保留利差 <span className="font-bold" style={{ color: 'var(--accent)' }}>+{userSpreadRate.toFixed(2)}%</span>
              {' ｜ '}總募資 <span className="font-bold">{fmtMoney(totalPrincipal, { unit, privacy })}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--text-muted)' }}>基準折數</span>
              <input
                type="range"
                min={70}
                max={100}
                step={5}
                value={factorPct}
                onChange={(e) => setFactorPct(Number(e.target.value))}
                className="w-20 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span className="num-mono font-bold w-9">{factorPct}%</span>
            </div>
            <a
              href="https://phxan.github.io/iveskpi/bama.html"
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 border transition hover:opacity-90"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
              title="開啟給爸媽查看的專屬投資分潤網頁（bama.html）"
            >
              <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              爸媽專區網頁
            </a>
            <button
              onClick={handleSyncRateToSheet}
              disabled={busy}
              className="px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition disabled:opacity-50"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
              title="同步回寫咕投 N3/Q5/Y5、投資分潤CSV (bama.html)，並自動更新台灣銀行（媽媽）與 LINE BANK（爸爸）2/1、5/1、11/1 預約分潤列"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              同步咕投＋分潤CSV＋銀行
            </button>
          </div>
        </div>

        {/* Rate Lock & Bank Auto-Link Strip */}
        <div
          className="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <span>
              銀行帳本自動連動：媽媽 → <b style={{ color: 'var(--text-primary)' }}>台灣銀行</b> · 爸爸 → <b style={{ color: 'var(--text-primary)' }}>LINE BANK</b>（每年 2/1、5/1、11/1 預約分潤）
            </span>
            {rateLock && (
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-bold num-mono"
                style={{ background: 'var(--up-bg)', color: 'var(--up)' }}
              >
                🔒 已鎖定 {rateLock.periodKey.replace('-may1', '/05/01').replace('-nov1', '/11/01')} 基準 {rateLock.lockedBasePct}%（{rateLock.lockedAt}）
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {rateLock ? (
              <button
                onClick={handleUnlockRate}
                disabled={busy}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition hover:opacity-90"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                解除鎖定（改回動態）
              </button>
            ) : (
              <button
                onClick={handleLockRate}
                disabled={busy}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition hover:opacity-90"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
                title="配息前按一下即可把當下基準利率鎖定下來，避免殖利率每日波動造成金額跳動"
              >
                🔒 鎖定下期 ({nextSemiPeriodKey.endsWith('may1') ? '5/1' : '11/1'}) 基準 {baseYield.toFixed(2)}%
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Familiar Side-by-Side 媽媽損益 & 爸爸損益 Annual Tables */}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
        {renderMemberSheetCard(momTable, '#C026D3')}
        {renderMemberSheetCard(dadTable, '#16A34A')}
      </div>

      {/* Row 3: Instant New-Funds Interest Calculator */}
      <form onSubmit={handleAddContrib} className="fin-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold flex items-center gap-1.5">
            <Calculator className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            收到新資金 → 即時算出當下應發 2% 息並入帳
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            投入當月即算 1 個月（13 − 月份），金額無條件進位至百位
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 text-xs items-end">
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>對象</label>
            <select
              value={form.member}
              onChange={(e) => setForm({ ...form, member: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-xl border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <option value="mom">媽媽</option>
              <option value="dad">爸爸</option>
            </select>
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>投入日期</label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              required
            />
          </div>
          <div className="col-span-1 sm:col-span-3">
            <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>投入金額 (元)</label>
            <input
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="例如：200000"
              className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              required
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>備註</label>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-xl border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div className="col-span-2 sm:col-span-3">
            <button
              type="submit"
              disabled={busy}
              className="w-full py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              確認投入並回寫「咕投」
            </button>
          </div>
        </div>

        {/* Live Instant Preview */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
          <div className="flex flex-wrap items-center gap-5 num-mono">
            <span>
              計息月數：<strong>{formMonths} 個月</strong>
            </span>
            <span>
              ⚡ 當下應發 2% 息（百位進位）：
              <strong style={{ color: 'var(--warn)' }}> {fmtMoney(instantFloorInterest, { unit: 'full', privacy })}</strong>
            </span>
            <span>
              單次 5/1 或 11/1 分潤（百位進位）：
              <strong style={{ color: 'var(--up)' }}> {fmtMoney(instantSingleSemiPayout, { unit: 'full', privacy })}</strong>
            </span>
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={form.floorPaid}
              onChange={(e) => setForm({ ...form, floorPaid: e.target.checked })}
            />
            已同時匯出 2% 保底息
          </label>
        </div>
      </form>

      {/* Row 4: Contribution Date Log (Clear tracking of every date & amount) */}
      <div className="fin-card rounded-2xl p-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="text-sm font-bold">逐筆資金投入日期明細（確保不漏發配息）</div>
          <div className="flex gap-1 p-0.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
            {[
              { id: 'all', label: `全部 (${contributions.length})` },
              { id: 'mom', label: '媽媽' },
              { id: 'dad', label: '爸爸' },
              { id: 'unpaid', label: `待發 2% 息 (${contributions.filter((c) => !c.floorPaid).length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setMemberFilter(t.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                style={{
                  background: memberFilter === t.id ? 'var(--accent)' : 'transparent',
                  color: memberFilter === t.id ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
              <th className="py-2 text-left">投入日期</th>
              <th className="py-2 text-left">對象</th>
              <th className="py-2 text-right">投入金額</th>
              <th className="py-2 text-right">計息月數</th>
              <th className="py-2 text-right">2% 保底息 (進百位)</th>
              <th className="py-2 text-center">2% 發放狀態</th>
              <th className="py-2 text-right">單次 5/11 分潤 (進百位)</th>
              <th className="py-2 text-left pl-3">備註</th>
              <th className="py-2 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredContribs.map((c) => {
              const floorCeil = ceil100((c.amount * 0.02 / 12) * c.months);
              const singleSemi = ceil100((c.amount * (semiAnnualTotalRate / 100) / 12) * c.months / 2);
              return (
                <tr key={c.id} style={{ background: !c.floorPaid ? 'rgba(245, 158, 11, 0.07)' : 'transparent' }}>
                  <td className="py-2 num-mono">{c.date}</td>
                  <td className="py-2 font-bold">{c.member === 'mom' ? '媽媽' : '爸爸'}</td>
                  <td className="py-2 text-right num-mono font-semibold">{fmtMoney(c.amount, { unit: 'full', privacy })}</td>
                  <td className="py-2 text-right num-mono">{c.months} 個月</td>
                  <td className="py-2 text-right num-mono font-semibold" style={{ color: 'var(--warn)' }}>
                    {fmtMoney(floorCeil, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2 text-center">
                    <button
                      onClick={() => handleToggleFloor(c)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold transition"
                      style={{
                        background: c.floorPaid ? 'var(--up-bg)' : 'rgba(245, 158, 11, 0.22)',
                        color: c.floorPaid ? 'var(--up)' : 'var(--warn)',
                      }}
                    >
                      {c.floorPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                      {c.floorPaid ? '已發放' : '未發放（點此確認）'}
                    </button>
                  </td>
                  <td className="py-2 text-right num-mono font-semibold" style={{ color: 'var(--up)' }}>
                    {fmtMoney(singleSemi, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2 pl-3" style={{ color: 'var(--text-muted)' }}>{c.note}</td>
                  <td className="py-2 text-right">
                    <button
                      onClick={() => handleDeleteContrib(c)}
                      disabled={busy}
                      className="p-1 rounded-lg hover:opacity-80"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </>
      )}
    </div>
  );
}
