import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  Repeat,
  Search,
  Pencil,
  Trash2,
  Check,
  X,
  Wrench,
  Clock,
  AlertCircle,
  Loader2,
  Sparkles,
  Download,
  CheckCircle2,
  Copy,
  Landmark,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';

const BANK_THEMES = {
  ctbc: {
    primary: '#007A6E',
    accentLight: '#2DD4BF',
    gradient: 'linear-gradient(135deg, #004D46 0%, #007A6E 55%, #009B8C 100%)',
    border: 'rgba(45, 212, 191, 0.38)',
    subtitle: 'CTBC BANK · 薪資 / 房貸 / TISA 主力戶',
  },
  capital: {
    primary: '#B91C1C',
    accentLight: '#FCA5A5',
    gradient: 'linear-gradient(135deg, #6B1115 0%, #A61B22 55%, #D1262F 100%)',
    border: 'rgba(252, 165, 165, 0.36)',
    subtitle: 'CAPITAL SECURITIES · 證券交割 / 質押專戶',
  },
};

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysAgoIso(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function LedgerView({ data, unit, privacy, apiUrl, authToken, onLedgerUpdated }) {
  const ledgersMap = data.ledgers || (data.ledger ? { [data.ledger.account?.id || 'ctbc']: data.ledger } : null);
  const availableIds = ledgersMap ? Object.keys(ledgersMap).filter((k) => ledgersMap[k]) : [];
  const [activeAccountId, setActiveAccountId] = useState(availableIds[0] || 'ctbc');
  const ledger = ledgersMap?.[activeAccountId] || ledgersMap?.[availableIds[0]] || null;

  const [filterMode, setFilterMode] = useState('1m'); // 1m | 3m | 1y | future | pending
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [copied, setCopied] = useState(false);

  // Account info edit (bankCode / accountNumber)
  const [editingAccInfo, setEditingAccInfo] = useState(false);
  const [accInfoForm, setAccInfoForm] = useState({ bankCode: '', accountNumber: '' });

  // Add entry form
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({
    date: todayIso(),
    title: '',
    type: 'withdraw',
    amount: '',
    scheduled: false,
    status: 'normal',
  });

  // Inline editing existing row
  const [editingRow, setEditingRow] = useState(null);

  // Add new recurring rule form
  const [showAddRule, setShowAddRule] = useState(false);
  const [newRule, setNewRule] = useState({
    title: '',
    dayOfMonth: 5,
    type: 'withdraw',
    amount: '',
    note: '',
  });

  const showNotice = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const acc = ledger?.account || { id: 'ctbc', name: '中國信託', bankCode: '822', accountNumber: '', accountNote: '' };
  const brand = BANK_THEMES[acc.id] || BANK_THEMES.ctbc;

  const callLedgerApi = async (payload, okMsg) => {
    setBusy(true);
    try {
      const targetId = acc.id || 'ctbc';
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          token: authToken,
          accountId: targetId,
          ...payload,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '寫入失敗');
      if (json.ledger && onLedgerUpdated) onLedgerUpdated(json.accountId || targetId, json.ledger);
      showNotice('ok', okMsg || `已同步寫回「${acc.name}」帳本`);
      return json;
    } catch (err) {
      showNotice('err', `寫入失敗：${err.message}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const entries = ledger?.entries || [];
  const pendingOrEstCount = useMemo(
    () => entries.filter((e) => e.isPendingAmount || e.status === 'estimated').length,
    [entries]
  );
  const futureCount = useMemo(() => entries.filter((e) => e.isFuture).length, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff1m = daysAgoIso(31);
    const cutoff3m = daysAgoIso(92);
    return entries.filter((e) => {
      if (filterMode === '1m' && !e.isFuture && e.date < cutoff1m) return false;
      if (filterMode === '3m' && !e.isFuture && e.date < cutoff3m) return false;
      if (filterMode === 'future' && !e.isFuture) return false;
      if (filterMode === 'pending' && !e.isPendingAmount && e.status !== 'estimated') return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.date.includes(q)) return false;
      return true;
    });
  }, [entries, filterMode, search]);

  if (!ledger) {
    return (
      <div className="fin-card rounded-2xl p-8 text-center space-y-3">
        <BookOpen className="w-10 h-10 mx-auto" style={{ color: 'var(--accent)' }} />
        <div className="text-base font-bold">帳務管理尚未啟用</div>
        <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          請先將最新版 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)' }}>FinHub_Sync_Engine.gs</code> 貼至 Apps Script 並部署新版本，即可啟用中國信託與群益證券的雙向記帳。
        </p>
      </div>
    );
  }

  const handleCopyAccount = async () => {
    if (!acc.accountNumber) return;
    try {
      await navigator.clipboard.writeText(acc.accountNumber);
      setCopied(true);
      showNotice('ok', `已複製 ${acc.name} 帳號：${acc.accountNumber}`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice('err', '瀏覽器不允許自動複製，請手動選取');
    }
  };

  const handleSaveAccountInfo = async (e) => {
    e.preventDefault();
    const res = await callLedgerApi(
      {
        action: 'ledger_set_account_info',
        bankCode: accInfoForm.bankCode,
        accountNumber: accInfoForm.accountNumber,
      },
      `已更新 ${acc.name} 帳號並寫回試算表`
    );
    if (res) setEditingAccInfo(false);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!addForm.date || !addForm.title.trim()) {
      showNotice('err', '請填寫日期與科目');
      return;
    }
    const today = todayIso();
    const isFuture = addForm.date > today;
    const res = await callLedgerApi(
      {
        action: 'ledger_add',
        entry: {
          date: addForm.date,
          title: addForm.title.trim(),
          type: addForm.type,
          amount: addForm.amount === '' ? '' : Number(addForm.amount),
          scheduled: isFuture || addForm.scheduled,
          status: addForm.status,
        },
      },
      `已依日期插入並寫回「${acc.name}」`
    );
    if (res) {
      setAddForm({ date: todayIso(), title: '', type: 'withdraw', amount: '', scheduled: false, status: 'normal' });
      setShowAddForm(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRow || !editingRow.title.trim()) return;
    const today = todayIso();
    const res = await callLedgerApi(
      {
        action: 'ledger_update',
        rowIndex: editingRow.rowIndex,
        entry: {
          date: editingRow.date,
          title: editingRow.title.trim(),
          type: editingRow.type,
          amount: editingRow.amount === '' ? '' : Number(editingRow.amount),
          scheduled: editingRow.date > today ? true : false,
          status: editingRow.status,
        },
      },
      `已更新並寫回「${acc.name}」`
    );
    if (res) setEditingRow(null);
  };

  const handleDeleteRow = async (row) => {
    if (!window.confirm(`確定要從試算表刪除「${row.date} ${row.title}」嗎？`)) return;
    await callLedgerApi(
      { action: 'ledger_delete', rowIndex: row.rowIndex },
      '已刪除該列並自動重算結餘公式'
    );
  };

  const handleToggleRule = async (rule) => {
    await callLedgerApi(
      { action: 'recurring_toggle', ruleId: rule.id, enabled: !rule.enabled },
      !rule.enabled ? `已啟用「${rule.title}」循環生成` : `已停用「${rule.title}」循環生成`
    );
  };

  const handleDeleteRule = async (rule) => {
    if (!window.confirm(`確定要刪除循環規則「${rule.title}」嗎？`)) return;
    await callLedgerApi(
      { action: 'recurring_delete', ruleId: rule.id },
      `已刪除循環規則「${rule.title}」`
    );
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!newRule.title.trim()) return;
    const res = await callLedgerApi(
      {
        action: 'recurring_save',
        rule: {
          title: newRule.title.trim(),
          dayOfMonth: Number(newRule.dayOfMonth) || 1,
          type: newRule.type,
          amount: newRule.amount === '' ? '' : Number(newRule.amount),
          enabled: true,
          note: newRule.note.trim(),
        },
      },
      `已新增循環規則「${newRule.title.trim()}」`
    );
    if (res) {
      setNewRule({ title: '', dayOfMonth: 5, type: 'withdraw', amount: '', note: '' });
      setShowAddRule(false);
    }
  };

  const handleGenerateNext = async () => {
    const res = await callLedgerApi(
      { action: 'recurring_generate' },
      '已檢查並補齊次 2 期循環項目'
    );
    if (res) {
      showNotice(
        'ok',
        res.generatedCount > 0
          ? `已自動生成 ${res.generatedCount} 筆次期 / 次次期循環預約！`
          : '次 2 期循環項目皆已齊全，無須補建'
      );
    }
  };

  const handleSyncDividends = async () => {
    const res = await callLedgerApi(
      { action: 'ledger_sync_dividends' },
      '已同步證券配息預告'
    );
    if (res) {
      showNotice(
        'ok',
        res.generatedCount > 0
          ? `已自動匯入 ${res.generatedCount} 筆「${acc.name}」初估配息！`
          : `目前「${acc.name}」未來配息皆已在帳上`
      );
    }
  };

  const handleRepairFormulas = async () => {
    await callLedgerApi({ action: 'ledger_repair' }, `已全表修復「${acc.name}」E 欄結餘公式！`);
  };

  const netFuture = (ledger.futureDepositSum || 0) - (ledger.futureWithdrawSum || 0);
  const allAccounts = ledger.accounts || [{ id: 'ctbc', name: '中國信託', bankCode: '822' }];

  return (
    <div className="space-y-4">
      {/* Top Bank Switcher Bar + Toast */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {allAccounts.map((a) => {
            const isActive = a.id === acc.id;
            const theme = BANK_THEMES[a.id] || BANK_THEMES.ctbc;
            const accLedger = ledgersMap?.[a.id];
            return (
              <button
                key={a.id}
                onClick={() => {
                  setActiveAccountId(a.id);
                  setEditingRow(null);
                  setEditingAccInfo(false);
                  setShowAddForm(false);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition"
                style={{
                  background: isActive ? theme.gradient : 'var(--bg-card)',
                  borderColor: isActive ? theme.border : 'var(--border-subtle)',
                  color: isActive ? '#fff' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: isActive ? '#fff' : theme.primary }}
                />
                <span>{a.name}</span>
                {accLedger && (
                  <span
                    className="num-mono text-[11px] px-1.5 py-0.5 rounded-md"
                    style={{
                      background: isActive ? 'rgba(0,0,0,0.22)' : 'var(--bg-elevated)',
                      color: isActive ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {fmtMoney(accLedger.currentBalance, { unit, privacy })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {toast && (
          <div
            className="text-xs font-semibold px-3 py-1.5 rounded-xl border flex items-center gap-1.5"
            style={{
              background: toast.type === 'err' ? 'var(--down-bg)' : 'var(--up-bg)',
              color: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
              borderColor: 'var(--border-strong)',
            }}
          >
            {toast.type === 'err' ? <AlertCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            {toast.text}
          </div>
        )}
      </div>

      {/* Main 2-Column Desktop Layout: Left Compact Ledger (7 cols) + Right Brand & Control Sidebar (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Compact Ledger Book */}
        <div className="xl:col-span-7 space-y-3">
          {/* Compact Toolbar */}
          <div className="fin-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setShowAddForm((v) => !v)}
                disabled={busy}
                className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                style={{ background: brand.primary, color: '#fff' }}
              >
                <Plus className="w-3.5 h-3.5" />
                新增 / 插列
              </button>
              <div className="flex gap-0.5 p-0.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                {[
                  { id: '1m', label: '近1月' },
                  { id: '3m', label: '近3月' },
                  { id: '1y', label: '近1年' },
                  { id: 'future', label: `未來(${futureCount})` },
                  { id: 'pending', label: `待確認(${pendingOrEstCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setFilterMode(tab.id)}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold transition"
                    style={{
                      background: filterMode === tab.id ? brand.primary : 'transparent',
                      color: filterMode === tab.id ? '#fff' : 'var(--text-secondary)',
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋科目..."
                className="pl-8 pr-2.5 py-1.5 rounded-xl text-xs border outline-none w-32 sm:w-36"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          {/* Add Entry Form */}
          {showAddForm && (
            <form onSubmit={handleAddSubmit} className="fin-card rounded-2xl p-3.5 border" style={{ borderColor: brand.primary }}>
              <div className="flex items-center justify-between mb-2.5">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" style={{ color: brand.accentLight }} />
                  新增「{acc.name}」帳務（自動依日期插列＋未來對沖公式）
                </div>
                <button type="button" onClick={() => setShowAddForm(false)} style={{ color: 'var(--text-muted)' }}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end text-xs">
                <div className="col-span-1 sm:col-span-3">
                  <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>日期</label>
                  <input
                    type="date"
                    value={addForm.date}
                    onChange={(e) => setAddForm({ ...addForm, date: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-xl border num-mono"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    required
                  />
                </div>
                <div className="col-span-1 sm:col-span-4">
                  <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>科目名稱</label>
                  <input
                    type="text"
                    value={addForm.title}
                    onChange={(e) => setAddForm({ ...addForm, title: e.target.value })}
                    placeholder="信用卡費、交割、配息..."
                    className="w-full px-2 py-1.5 rounded-xl border"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    required
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>方向</label>
                  <select
                    value={addForm.type}
                    onChange={(e) => setAddForm({ ...addForm, type: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-xl border"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <option value="withdraw">提款</option>
                    <option value="deposit">存款</option>
                  </select>
                </div>
                <div className="col-span-1 sm:col-span-3">
                  <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>金額 (可留空)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      value={addForm.amount}
                      onChange={(e) => setAddForm({ ...addForm, amount: e.target.value })}
                      placeholder="待確認"
                      className="w-full px-2 py-1.5 rounded-xl border num-mono"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-xl font-bold shrink-0"
                      style={{ background: brand.primary, color: '#fff' }}
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* Compact Chronological Ledger Table */}
          <div className="fin-card rounded-2xl p-3.5 overflow-x-auto">
            <div className="flex items-center justify-between mb-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>由早至今排序（共顯示 {filteredEntries.length} 筆）</span>
              <span>雙向同步至理財試算表「{acc.sheetName}」</span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 text-left w-24">日期</th>
                  <th className="py-2 text-left">科目</th>
                  <th className="py-2 text-right w-20">提款</th>
                  <th className="py-2 text-right w-20">存款</th>
                  <th className="py-2 text-right w-24">結餘</th>
                  <th className="py-2 text-right w-14">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredEntries.map((row) => {
                  const isEdit = editingRow && editingRow.rowIndex === row.rowIndex;
                  if (isEdit) {
                    return (
                      <tr key={row.rowIndex} style={{ background: 'var(--bg-elevated)' }}>
                        <td className="py-2 pr-1.5">
                          <input
                            type="date"
                            value={editingRow.date}
                            onChange={(e) => setEditingRow({ ...editingRow, date: e.target.value })}
                            className="px-1.5 py-1 rounded-lg border num-mono text-[11px] w-full"
                            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <input
                            type="text"
                            value={editingRow.title}
                            onChange={(e) => setEditingRow({ ...editingRow, title: e.target.value })}
                            className="px-1.5 py-1 rounded-lg border text-xs w-full"
                            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                          />
                        </td>
                        <td className="py-2 pr-1.5" colSpan={3}>
                          <div className="flex flex-wrap items-center gap-1 justify-end">
                            <select
                              value={editingRow.type}
                              onChange={(e) => setEditingRow({ ...editingRow, type: e.target.value })}
                              className="px-1.5 py-1 rounded-lg border text-[11px]"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                            >
                              <option value="withdraw">提</option>
                              <option value="deposit">存</option>
                            </select>
                            <input
                              type="number"
                              value={editingRow.amount}
                              onChange={(e) => setEditingRow({ ...editingRow, amount: e.target.value })}
                              placeholder="待確認"
                              className="px-1.5 py-1 rounded-lg border num-mono text-xs w-24 text-right"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(); }}
                            />
                            <select
                              value={editingRow.status || 'normal'}
                              onChange={(e) => setEditingRow({ ...editingRow, status: e.target.value })}
                              className="px-1.5 py-1 rounded-lg border text-[11px]"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                            >
                              <option value="normal">一般</option>
                              <option value="estimated">初估</option>
                              <option value="confirmed">實際</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={handleSaveEdit}
                              disabled={busy}
                              className="p-1 rounded-lg"
                              style={{ background: brand.primary, color: '#fff' }}
                            >
                              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                            </button>
                            <button
                              onClick={() => setEditingRow(null)}
                              className="p-1 rounded-lg"
                              style={{ background: 'var(--bg-card)', color: 'var(--text-muted)' }}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={row.rowIndex}
                      className="hover:opacity-95 transition"
                      style={{
                        background: row.isPendingAmount
                          ? 'rgba(245, 158, 11, 0.06)'
                          : row.isFuture
                          ? 'rgba(56, 189, 248, 0.04)'
                          : 'transparent',
                      }}
                    >
                      <td className="py-2 num-mono text-[11px] whitespace-nowrap" style={{ color: row.isFuture ? brand.accentLight : 'var(--text-secondary)' }}>
                        {row.date}
                      </td>
                      <td className="py-2 pr-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-medium">{row.title}</span>
                          {row.isFuture && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold"
                              style={{ background: 'var(--bg-elevated)', color: brand.accentLight }}
                            >
                              <Clock className="w-2.5 h-2.5" /> 預約
                            </span>
                          )}
                          {row.status === 'estimated' && !row.isPendingAmount && (
                            <button
                              onClick={() =>
                                setEditingRow({
                                  rowIndex: row.rowIndex,
                                  date: row.date,
                                  title: row.title,
                                  type: row.type,
                                  amount: row.amount !== null ? String(row.amount) : '',
                                  status: 'confirmed',
                                })
                              }
                              className="text-[10px] px-1.5 py-0.5 rounded font-bold cursor-pointer"
                              style={{ background: 'rgba(245, 158, 11, 0.18)', color: 'var(--warn)' }}
                            >
                              初估（確認實領）
                            </button>
                          )}
                          {row.status === 'confirmed' && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold" style={{ background: 'var(--up-bg)', color: 'var(--up)' }}>
                              <CheckCircle2 className="w-2.5 h-2.5" /> 實際
                            </span>
                          )}
                          {row.isPendingAmount && (
                            <button
                              onClick={() =>
                                setEditingRow({
                                  rowIndex: row.rowIndex,
                                  date: row.date,
                                  title: row.title,
                                  type: row.type,
                                  amount: '',
                                  status: 'confirmed',
                                })
                              }
                              className="text-[10px] px-1.5 py-0.5 rounded font-bold cursor-pointer"
                              style={{ background: 'rgba(245, 158, 11, 0.18)', color: 'var(--warn)' }}
                            >
                              待填金額
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2 text-right num-mono font-semibold whitespace-nowrap" style={{ color: 'var(--down)' }}>
                        {row.type === 'withdraw' && row.amount !== null ? fmtMoney(row.amount, { unit: 'full', privacy }) : ''}
                      </td>
                      <td className="py-2 text-right num-mono font-semibold whitespace-nowrap" style={{ color: 'var(--up)' }}>
                        {row.type === 'deposit' && row.amount !== null ? fmtMoney(row.amount, { unit: 'full', privacy }) : ''}
                      </td>
                      <td className="py-2 text-right num-mono whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {fmtMoney(row.balance, { unit: 'full', privacy })}
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            onClick={() =>
                              setEditingRow({
                                rowIndex: row.rowIndex,
                                date: row.date,
                                title: row.title,
                                type: row.type,
                                amount: row.amount !== null ? String(row.amount) : '',
                                status: row.status || 'normal',
                              })
                            }
                            disabled={busy}
                            className="p-1 rounded-lg hover:opacity-80"
                            style={{ color: 'var(--text-secondary)' }}
                            title="編輯"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => handleDeleteRow(row)}
                            disabled={busy}
                            className="p-1 rounded-lg hover:opacity-80"
                            style={{ color: 'var(--text-muted)' }}
                            title="刪除"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                      此區間內無帳務紀錄
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT COLUMN: Corporate Brand Bank Card + KPIs + Always-Visible Recurring & Tools */}
        <div className="xl:col-span-5 space-y-3.5">
          {/* Corporate Brand Bank Card with 1-Click Copy Account Number */}
          <div
            className="rounded-2xl p-4 border relative overflow-hidden text-white shadow-lg"
            style={{ background: brand.gradient, borderColor: brand.border }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 opacity-90" />
                  <span className="text-base font-extrabold tracking-wide">{acc.name}</span>
                  <span className="text-[11px] num-mono font-bold px-2 py-0.5 rounded-md bg-black/25">
                    {acc.bankCode}
                  </span>
                </div>
                <div className="text-[10px] tracking-wider opacity-75 mt-0.5">{brand.subtitle}</div>
              </div>
              <button
                onClick={() => {
                  setAccInfoForm({ bankCode: acc.bankCode || '', accountNumber: acc.accountNumber || '' });
                  setEditingAccInfo((v) => !v);
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition"
                title="編輯銀行代碼與帳號"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Account Number + Click to Copy */}
            {!editingAccInfo ? (
              <div className="mt-4">
                <div className="text-[10px] opacity-75 mb-1">匯款帳號（點擊即可複製）</div>
                {acc.accountNumber ? (
                  <button
                    onClick={handleCopyAccount}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/25 hover:bg-black/35 transition text-left"
                  >
                    <span className="num-mono text-base font-bold tracking-widest">
                      {privacy ? '••••••••••••' : acc.accountNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/15">
                      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copied ? '已複製' : '複製'}
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setAccInfoForm({ bankCode: acc.bankCode || '', accountNumber: '' });
                      setEditingAccInfo(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-black/20 hover:bg-black/30 text-xs text-left opacity-90 transition"
                  >
                    尚未設定帳號 — 點此填寫並存回試算表「{acc.sheetName}」D1:E1
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSaveAccountInfo} className="mt-3 flex flex-wrap gap-2 items-end text-xs">
                <div className="w-20">
                  <label className="block text-[10px] opacity-80 mb-0.5">代碼</label>
                  <input
                    type="text"
                    value={accInfoForm.bankCode}
                    onChange={(e) => setAccInfoForm({ ...accInfoForm, bankCode: e.target.value })}
                    className="w-full px-2 py-1 rounded-lg bg-black/30 border border-white/25 num-mono text-white"
                  />
                </div>
                <div className="flex-1 min-w-[140px]">
                  <label className="block text-[10px] opacity-80 mb-0.5">帳號</label>
                  <input
                    type="text"
                    value={accInfoForm.accountNumber}
                    onChange={(e) => setAccInfoForm({ ...accInfoForm, accountNumber: e.target.value })}
                    placeholder="輸入帳號..."
                    className="w-full px-2 py-1 rounded-lg bg-black/30 border border-white/25 num-mono text-white"
                  />
                </div>
                <button type="submit" disabled={busy} className="px-2.5 py-1 rounded-lg bg-white text-black font-bold">
                  儲存
                </button>
                <button type="button" onClick={() => setEditingAccInfo(false)} className="px-2 py-1 rounded-lg bg-black/30">
                  取消
                </button>
              </form>
            )}

            {/* Balance & Projected Footer inside Brand Card */}
            <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/15">
              <div>
                <div className="text-[10px] opacity-75">目前實際結餘</div>
                <div className="text-sm font-extrabold num-mono mt-0.5">
                  {fmtMoney(ledger.currentBalance, { unit: 'full', privacy })}
                </div>
              </div>
              <div>
                <div className="text-[10px] opacity-75">未來預約 ({futureCount})</div>
                <div className="text-sm font-bold num-mono mt-0.5">
                  {fmtMoney(netFuture, { unit: 'full', privacy, signed: true })}
                </div>
              </div>
              <div>
                <div className="text-[10px] opacity-75">預計預約後</div>
                <div className="text-sm font-extrabold num-mono mt-0.5">
                  {fmtMoney(ledger.projectedBalance, { unit: 'full', privacy })}
                </div>
              </div>
            </div>

            {acc.accountNote && (
              <div className="mt-2.5 text-[11px] px-2.5 py-1.5 rounded-lg bg-black/20 opacity-90">
                💡 備註：{acc.accountNote}
              </div>
            )}
          </div>

          {/* Quick Automation Actions */}
          <div className="fin-card rounded-2xl p-3.5 space-y-2.5">
            <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>快速自動化工具</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleSyncDividends}
                disabled={busy}
                className="px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--up)' }}
              >
                <Download className="w-3.5 h-3.5" />
                匯入{acc.name}配息
              </button>
              <button
                onClick={handleGenerateNext}
                disabled={busy}
                className="px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                補齊次 2 期循環
              </button>
            </div>
            <button
              onClick={handleRepairFormulas}
              disabled={busy}
              className="w-full px-3 py-1.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <Wrench className="w-3 h-3" />
              全表修復「{acc.sheetName}」E 欄結餘公式（消除插列跳號）
            </button>
          </div>

          {/* Always-Visible Recurring Rules Panel */}
          <div className="fin-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <Repeat className="w-4 h-4" style={{ color: brand.accentLight }} />
                  {acc.name} 定期循環規則
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  本期完成自動維持次 2 期；還清或停扣可隨時關閉
                </p>
              </div>
              <button
                onClick={() => setShowAddRule((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
                style={{ background: brand.primary, color: '#fff' }}
              >
                + 新增
              </button>
            </div>

            {showAddRule && (
              <form onSubmit={handleAddRule} className="rounded-xl p-3 border space-y-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}>
                <input
                  type="text"
                  value={newRule.title}
                  onChange={(e) => setNewRule({ ...newRule, title: e.target.value })}
                  placeholder="固定科目名稱（如：房貸、展期利息）"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  required
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={newRule.dayOfMonth}
                    onChange={(e) => setNewRule({ ...newRule, dayOfMonth: e.target.value })}
                    placeholder="每月幾日"
                    className="px-2 py-1.5 rounded-lg border num-mono"
                    style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <select
                    value={newRule.type}
                    onChange={(e) => setNewRule({ ...newRule, type: e.target.value })}
                    className="px-2 py-1.5 rounded-lg border"
                    style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <option value="withdraw">提款</option>
                    <option value="deposit">存款</option>
                  </select>
                  <input
                    type="number"
                    value={newRule.amount}
                    onChange={(e) => setNewRule({ ...newRule, amount: e.target.value })}
                    placeholder="金額(可空)"
                    className="px-2 py-1.5 rounded-lg border num-mono"
                    style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setShowAddRule(false)} className="px-2.5 py-1 rounded-lg" style={{ color: 'var(--text-muted)' }}>
                    取消
                  </button>
                  <button type="submit" disabled={busy} className="px-3 py-1 rounded-lg font-bold" style={{ background: brand.primary, color: '#fff' }}>
                    加入循環
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {(ledger.recurringRules || []).length === 0 ? (
                <div className="text-xs py-4 text-center rounded-xl" style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                  「{acc.name}」目前尚無固定循環項目，可點右上角「+ 新增」
                </div>
              ) : (
                (ledger.recurringRules || []).map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl p-2.5 border flex items-center justify-between gap-2 text-xs"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      opacity: r.enabled ? 1 : 0.55,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold flex items-center gap-1.5">
                        <span className="truncate">{r.title}</span>
                        <span className="text-[10px] num-mono px-1.5 py-0.5 rounded shrink-0" style={{ background: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
                          每月 {r.dayOfMonth} 日
                        </span>
                      </div>
                      <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {r.type === 'deposit' ? '存款' : '提款'}：
                        {r.amount !== null ? fmtMoney(r.amount, { unit: 'full', privacy }) : '待確認'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleRule(r)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold transition"
                        style={{
                          background: r.enabled ? 'var(--up-bg)' : 'var(--bg-card)',
                          color: r.enabled ? 'var(--up)' : 'var(--text-muted)',
                        }}
                      >
                        {r.enabled ? '循環中' : '已停用'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteRule(r)}
                        className="p-1 rounded-lg hover:opacity-80"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
