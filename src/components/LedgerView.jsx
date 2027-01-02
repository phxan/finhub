import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { fmtMoney, detectOverdrafts } from '../utils/format';
import { gasGet, gasPost } from '../utils/gasApi';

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
  cathay: {
    primary: '#15803D',
    accentLight: '#86EFAC',
    gradient: 'linear-gradient(135deg, #0F4F26 0%, #15803D 55%, #1FA14F 100%)',
    border: 'rgba(134, 239, 172, 0.36)',
    subtitle: 'CATHAY UNITED BANK · 定期定額扣款專戶',
  },
  linebank: {
    primary: '#06A849',
    accentLight: '#6EE7B7',
    gradient: 'linear-gradient(135deg, #04682D 0%, #06A849 55%, #08C756 100%)',
    border: 'rgba(110, 231, 183, 0.38)',
    subtitle: 'LINE BANK · 數位活儲與機動資金池',
  },
  richart: {
    primary: '#BE123C',
    accentLight: '#FDA4AF',
    gradient: 'linear-gradient(135deg, #750B25 0%, #BE123C 55%, #E11D48 100%)',
    border: 'rgba(253, 164, 175, 0.36)',
    subtitle: 'TAISHIN RICHART · 數位帳戶',
  },
  sinopac: {
    primary: '#9A3412',
    accentLight: '#FDBA74',
    gradient: 'linear-gradient(135deg, #5C1F0A 0%, #9A3412 55%, #C2410C 100%)',
    border: 'rgba(253, 186, 116, 0.36)',
    subtitle: 'BANK SINOPAC · 大戶 DAWHO 帳戶',
  },
  fubon: {
    primary: '#0369A1',
    accentLight: '#7DD3FC',
    gradient: 'linear-gradient(135deg, #084163 0%, #0369A1 55%, #0284C7 100%)',
    border: 'rgba(125, 211, 252, 0.36)',
    subtitle: 'TAIPEI FUBON BANK · 信貸扣款與理財戶',
  },
  ubot: {
    primary: '#1D4ED8',
    accentLight: '#93C5FD',
    gradient: 'linear-gradient(135deg, #133185 0%, #1D4ED8 55%, #2563EB 100%)',
    border: 'rgba(147, 197, 253, 0.36)',
    subtitle: 'UNION BANK OF TAIWAN · 年繳保費專戶',
  },
  jihsun: {
    primary: '#475569',
    accentLight: '#CBD5E1',
    gradient: 'linear-gradient(135deg, #1E293B 0%, #334155 55%, #475569 100%)',
    border: 'rgba(203, 213, 225, 0.32)',
    subtitle: 'JIH SUN / FUBON · 備用帳戶',
  },
  taishin_std: {
    primary: '#9F1239',
    accentLight: '#FDA4AF',
    gradient: 'linear-gradient(135deg, #640C24 0%, #9F1239 55%, #BE123C 100%)',
    border: 'rgba(253, 164, 175, 0.34)',
    subtitle: 'TAISHIN BANK · 拆帳管理（同步至 流!F2）',
  },
  bot: {
    primary: '#86198F',
    accentLight: '#F0ABFC',
    gradient: 'linear-gradient(135deg, #4A0E4F 0%, #701A75 55%, #9333EA 100%)',
    border: 'rgba(240, 171, 252, 0.34)',
    subtitle: 'BANK OF TAIWAN · 拆帳管理（同步至 流!F2）',
  },
  chb: {
    primary: '#B45309',
    accentLight: '#FDE68A',
    gradient: 'linear-gradient(135deg, #6E3205 0%, #B45309 55%, #D97706 100%)',
    border: 'rgba(253, 230, 138, 0.34)',
    subtitle: 'CHANG HWA BANK · 拆帳管理（同步至 流!M2）',
  },
  post: {
    primary: '#166534',
    accentLight: '#86EFAC',
    gradient: 'linear-gradient(135deg, #0D3F20 0%, #166534 55%, #15803D 100%)',
    border: 'rgba(134, 239, 172, 0.34)',
    subtitle: 'CHUNGHWA POST · 拆帳管理（同步至 流!M2）',
  },
};

function normalizeSerialDate(str) {
  const s = String(str || '').trim();
  if (/^\d{5}$/.test(s)) {
    const num = Number(s);
    if (num > 30000 && num < 80000) {
      const dt = new Date(Math.round((num - 25569) * 86400 * 1000));
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  return s;
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

function getWeekdayInfo(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { label: '', isWeekend: false };
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const wd = dt.getDay();
  return { label: `(${WEEKDAYS_ZH[wd]})`, isWeekend: wd === 0 || wd === 6 };
}

function daysAgoIso(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function LedgerView({ data, unit, privacy, apiUrl, authToken, focusAccountId, onClearFocus, onLedgerUpdated }) {
  const ledgersMap = data.ledgers || (data.ledger ? { [data.ledger.account?.id || 'ctbc']: data.ledger } : {});
  const allAccounts = data.ledgerAccounts?.length > 0
    ? data.ledgerAccounts
    : data.ledger?.accounts || [{ id: 'ctbc', name: '中國信託', bankCode: '822' }];
  const summaries = data.ledgerSummaries || {};

  const [activeAccountId, setActiveAccountId] = useState(allAccounts[0]?.id || 'ctbc');
  const [loadingAccount, setLoadingAccount] = useState(false);
  const ledger = ledgersMap?.[activeAccountId] || null;

  const [filterMode, setFilterMode] = useState('7d');
  const [search, setSearch] = useState('');
  const [pendingWrites, setPendingWrites] = useState(0);
  const [toast, setToast] = useState(null);
  const [copied, setCopied] = useState(false);
  const writeQueueRef = useRef(Promise.resolve());
  const pendingCountRef = useRef(0);
  const toastTimerRef = useRef(null);
  const inFlightRef = useRef({});
  const ledgersMapRef = useRef(ledgersMap);
  ledgersMapRef.current = ledgersMap;

  // Account info edit
  const [editingAccInfo, setEditingAccInfo] = useState(false);
  const [accInfoForm, setAccInfoForm] = useState({ bankCode: '', accountNumber: '' });

  // Add entry form (2-column direct withdraw / deposit, NO direction dropdown!)
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({
    date: todayIso(),
    title: '',
    withdraw: '',
    deposit: '',
    status: 'normal',
    immediate: false,
  });

  // Inline insert between any two dates by clicking the divider line
  const [inlineInsert, setInlineInsert] = useState(null);

  const pickDateBetween = (d1, d2) => {
    const today = todayIso();
    if (!d1) return d2 || today;
    if (!d2 || d1 === d2) return d1;
    if (today >= d1 && today <= d2) return today;
    const ms1 = new Date(`${d1}T00:00:00`).getTime();
    const ms2 = new Date(`${d2}T00:00:00`).getTime();
    if (isNaN(ms1) || isNaN(ms2)) return d1;
    const mid = new Date(Math.floor((ms1 + ms2) / 2));
    const y = mid.getFullYear();
    const m = String(mid.getMonth() + 1).padStart(2, '0');
    const day = String(mid.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const handleInlineInsertSave = () => {
    if (!inlineInsert || !inlineInsert.title.trim()) return;
    const { type, amount } = resolveAmountAndType(inlineInsert.withdraw, inlineInsert.deposit, 'withdraw');
    const date = inlineInsert.date;
    const title = inlineInsert.title.trim();
    const isFuture = date > todayIso();
    const numAmt = amount === '' ? null : Number(amount);
    const isImmediate = Boolean(inlineInsert.immediate);
    const isScheduledFuture = isFuture && !isImmediate;

    const optimisticEntries = [
      ...entries,
      {
        rowIndex: -Date.now(),
        date,
        title,
        type,
        amount: numAmt,
        balance: ledger.currentBalance,
        isFuture: isScheduledFuture,
        isScheduled: isScheduledFuture,
        isImmediate: isFuture && isImmediate,
        isPendingAmount: numAmt === null,
        status: inlineInsert.status || 'normal',
      },
    ].sort((a, b) => a.date.localeCompare(b.date));

    setInlineInsert(null);

    callLedgerApi(
      {
        action: 'ledger_add',
        entry: {
          date,
          title,
          type,
          amount,
          scheduled: isScheduledFuture,
          immediate: isImmediate,
          status: inlineInsert.status || 'normal',
        },
      },
      isImmediate && isFuture
        ? `已即時計入餘額並寫回「${acc.name}」`
        : `已插入「${date} ${title}」並寫回「${acc.name}」`,
      { ...ledger, entries: optimisticEntries }
    );
  };

  // Inline editing existing row (2-column withdraw / deposit)
  const [editingRow, setEditingRow] = useState(null);

  // Recurring rules add/edit
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    id: '',
    title: '',
    dayOfMonth: 5,
    withdraw: '',
    deposit: '',
    note: '',
    enabled: true,
  });

  const showNotice = (type, text) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, text });
    toastTimerRef.current = setTimeout(() => setToast(null), type === 'err' ? 6000 : 3000);
  };

  const activeMeta = allAccounts.find((a) => a.id === activeAccountId) || allAccounts[0];
  const acc = ledger?.account || {
    ...activeMeta,
    accountNumber: '',
    accountNote: '',
  };
  const brand = BANK_THEMES[activeAccountId] || BANK_THEMES.ctbc;
  const overdraftWarnings = useMemo(() => detectOverdrafts(ledgersMap, 7), [ledgersMap]);
  const overdraftMap = useMemo(
    () => Object.fromEntries(overdraftWarnings.map((w) => [w.accountId, w])),
    [overdraftWarnings]
  );

  useEffect(() => {
    if (focusAccountId) {
      handleSelectAccount(focusAccountId);
      if (onClearFocus) onClearFocus();
    }
  }, [focusAccountId]);

  const fetchAccountOnce = (targetId, silent = false) => {
    if (ledgersMapRef.current?.[targetId]) return Promise.resolve(true);
    if (inFlightRef.current[targetId]) return inFlightRef.current[targetId];

    const promise = gasGet(apiUrl, authToken, { action: 'ledger', accountId: targetId })
      .then((json) => {
        if (json.ok && json.ledger && onLedgerUpdated) {
          onLedgerUpdated(targetId, json.ledger);
          return true;
        }
        if (!silent) showNotice('err', '無法載入該帳戶，請確認已部署最新版 GAS');
        return false;
      })
      .catch((err) => {
        if (!silent) showNotice('err', `載入失敗：${err.message}`);
        return false;
      })
      .finally(() => {
        delete inFlightRef.current[targetId];
      });

    inFlightRef.current[targetId] = promise;
    return promise;
  };

  // Background prefetch remaining bank accounts in batches of 3 as soon as LedgerView opens!
  useEffect(() => {
    let cancelled = false;
    const unloadedIds = allAccounts
      .map((a) => a.id)
      .filter((id) => !ledgersMapRef.current?.[id]);

    if (unloadedIds.length === 0) return;

    const prefetchBatches = async () => {
      const batchSize = 3;
      for (let i = 0; i < unloadedIds.length; i += batchSize) {
        if (cancelled) break;
        const batch = unloadedIds.slice(i, i + batchSize).filter((id) => !ledgersMapRef.current?.[id]);
        if (batch.length === 0) continue;
        await Promise.allSettled(batch.map((id) => fetchAccountOnce(id, true)));
      }
    };

    prefetchBatches();
    return () => {
      cancelled = true;
    };
  }, [apiUrl, authToken]);

  const handleSelectAccount = async (targetId) => {
    setActiveAccountId(targetId);
    setEditingRow(null);
    setEditingAccInfo(false);
    setShowAddForm(false);
    setShowRuleForm(false);

    if (!ledgersMapRef.current?.[targetId]) {
      setLoadingAccount(true);
      await fetchAccountOnce(targetId, false);
      setLoadingAccount(false);
    }
  };

  const callLedgerApi = (payload, okMsg, optimisticLedger) => {
    const targetId = activeAccountId || 'ctbc';
    const targetName = acc.name;
    // Apply optimistic UI immediately so user never waits and can edit next row right away!
    if (optimisticLedger && onLedgerUpdated) {
      onLedgerUpdated(targetId, optimisticLedger);
    }

    pendingCountRef.current += 1;
    setPendingWrites(pendingCountRef.current);

    const run = async () => {
      try {
        const json = await gasPost(apiUrl, authToken, {
          accountId: targetId,
          ...payload,
        });
        if (!json.ok) throw new Error(json.error || '寫入失敗');
        // Only apply server snapshot when this is the last queued write, avoiding overwriting newer optimistic edits
        if (pendingCountRef.current <= 1 && json.ledger && onLedgerUpdated) {
          onLedgerUpdated(json.accountId || targetId, json.ledger, json.ledgerSummaries);
        }
        showNotice('ok', okMsg || `已同步寫回「${targetName}」帳本`);
        return json;
      } catch (err) {
        showNotice('err', `寫入失敗：${err.message}`);
        return null;
      } finally {
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
        setPendingWrites(pendingCountRef.current);
      }
    };

    const chained = writeQueueRef.current.then(run, run);
    writeQueueRef.current = chained;
    return chained;
  };

  const entries = useMemo(() => {
    const today = todayIso();
    return (ledger?.entries || []).map((e) => {
      const cleanDate = normalizeSerialDate(e.date);
      if (cleanDate === e.date) return e;
      const isFuture = cleanDate > today;
      return {
        ...e,
        date: cleanDate,
        isFuture,
        isScheduled: isFuture,
        status: !isFuture && e.status === 'estimated' ? 'normal' : e.status,
      };
    });
  }, [ledger?.entries]);
  const pendingOrEstCount = useMemo(
    () => entries.filter((e) => e.isPendingAmount || e.status === 'estimated').length,
    [entries]
  );
  const futureCount = useMemo(() => entries.filter((e) => e.isFuture).length, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff7d = daysAgoIso(7);
    const cutoff1m = daysAgoIso(31);
    const cutoff3m = daysAgoIso(92);
    return entries.filter((e) => {
      const isDateFuture = Boolean(e.date && e.date > todayIso());
      if (filterMode === '7d' && !isDateFuture && e.date < cutoff7d) return false;
      if (filterMode === '1m' && !isDateFuture && e.date < cutoff1m) return false;
      if (filterMode === '3m' && !isDateFuture && e.date < cutoff3m) return false;
      if (filterMode === 'future' && !isDateFuture) return false;
      if (filterMode === 'pending' && !e.isPendingAmount && e.status !== 'estimated') return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.date.includes(q)) return false;
      return true;
    });
  }, [entries, filterMode, search]);

  if (!data.ledger && !Object.keys(ledgersMap).length) {
    return (
      <div className="fin-card rounded-2xl p-8 text-center space-y-3">
        <BookOpen className="w-10 h-10 mx-auto" style={{ color: 'var(--accent)' }} />
        <div className="text-base font-bold">帳務管理尚未啟用</div>
        <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          請先將最新版 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)' }}>FinHub_Sync_Engine.gs</code> 貼至 Apps Script 並部署新版本即可啟用。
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

  const resolveAmountAndType = (withdrawStr, depositStr, fallbackType = 'withdraw') => {
    const w = withdrawStr !== '' && Number(withdrawStr) > 0 ? Number(withdrawStr) : 0;
    const d = depositStr !== '' && Number(depositStr) > 0 ? Number(depositStr) : 0;
    if (d > 0) return { type: 'deposit', amount: d };
    if (w > 0) return { type: 'withdraw', amount: w };
    return { type: fallbackType, amount: '' };
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!addForm.date || !addForm.title.trim()) {
      showNotice('err', '請填寫日期與科目');
      return;
    }
    const today = todayIso();
    const { type, amount } = resolveAmountAndType(addForm.withdraw, addForm.deposit);
    const title = addForm.title.trim();
    const date = addForm.date;
    const isFuture = date > today;
    const numAmt = amount === '' ? null : Number(amount);

    const isImmediate = Boolean(addForm.immediate) || (/交割/.test(title) && numAmt !== null);
    const isScheduledFuture = isFuture && !isImmediate;

    const optimisticEntries = [
      ...entries,
      {
        rowIndex: -Date.now(),
        date,
        title,
        type,
        amount: numAmt,
        balance: ledger.currentBalance,
        isFuture: isScheduledFuture,
        isScheduled: isScheduledFuture,
        isImmediate: isFuture && isImmediate,
        isPendingAmount: numAmt === null,
        status: addForm.status,
      },
    ].sort((a, b) => a.date.localeCompare(b.date));

    setAddForm({ date: todayIso(), title: '', withdraw: '', deposit: '', status: 'normal', immediate: false });
    setShowAddForm(false);

    callLedgerApi(
      {
        action: 'ledger_add',
        entry: {
          date,
          title,
          type,
          amount,
          scheduled: isScheduledFuture,
          immediate: isImmediate,
          status: addForm.status,
        },
      },
      isImmediate && isFuture
        ? `已即時計入餘額並寫回「${acc.name}」（不採預約抵銷）`
        : `已依日期插入並寫回「${acc.name}」`,
      { ...ledger, entries: optimisticEntries }
    );
  };

  const handleSaveEdit = () => {
    if (!editingRow || !editingRow.title.trim()) return;
    const today = todayIso();
    const { type, amount } = resolveAmountAndType(editingRow.withdraw, editingRow.deposit, editingRow.origType);
    const rowToSave = { ...editingRow };
    const title = rowToSave.title.trim();
    const date = rowToSave.date;
    const isFuture = date > today;
    const numAmt = amount === '' ? null : Number(amount);
    const isImmediate = Boolean(rowToSave.immediate);
    const isScheduledFuture = isFuture && !isImmediate;

    // Close edit row immediately and show updated values optimistically!
    setEditingRow(null);
    const optimisticEntries = entries
      .map((r) =>
        r.rowIndex === rowToSave.rowIndex
          ? {
              ...r,
              date,
              title,
              type,
              amount: numAmt,
              isFuture: isScheduledFuture,
              isScheduled: isScheduledFuture,
              isImmediate: isFuture && isImmediate,
              isPendingAmount: numAmt === null,
              status: rowToSave.status,
            }
          : r
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    callLedgerApi(
      {
        action: 'ledger_update',
        rowIndex: rowToSave.rowIndex,
        match: { date: rowToSave.origDate || rowToSave.date, title: rowToSave.origTitle ?? rowToSave.title },
        entry: {
          date,
          title,
          type,
          amount,
          scheduled: isScheduledFuture,
          immediate: isImmediate,
          status: rowToSave.status,
        },
      },
      isImmediate && isFuture
        ? `已改為即時計入餘額並寫回「${acc.name}」`
        : `已更新並寫回「${acc.name}」`,
      { ...ledger, entries: optimisticEntries }
    );
  };

  const handleDeleteRow = (row) => {
    if (!window.confirm(`確定要刪除「${row.date} ${row.title}」嗎？`)) return;
    const optimisticEntries = entries.filter((r) => r.rowIndex !== row.rowIndex);
    callLedgerApi(
      {
        action: 'ledger_delete',
        rowIndex: row.rowIndex,
        match: { date: row.date, title: row.title },
      },
      '已刪除該列並自動更新結餘',
      { ...ledger, entries: optimisticEntries }
    );
  };

  const handleToggleRule = (rule) => {
    const nextEnabled = !rule.enabled;
    const optimisticRules = (ledger.recurringRules || []).map((r) =>
      r.id === rule.id ? { ...r, enabled: nextEnabled } : r
    );
    callLedgerApi(
      { action: 'recurring_toggle', ruleId: rule.id, enabled: nextEnabled },
      nextEnabled ? `已啟用「${rule.title}」循環生成` : `已停用「${rule.title}」循環生成`,
      { ...ledger, recurringRules: optimisticRules }
    );
  };

  const handleDeleteRule = (rule) => {
    if (!window.confirm(`確定要刪除循環規則「${rule.title}」嗎？`)) return;
    const optimisticRules = (ledger.recurringRules || []).filter((r) => r.id !== rule.id);
    callLedgerApi(
      { action: 'recurring_delete', ruleId: rule.id },
      `已刪除循環規則「${rule.title}」`,
      { ...ledger, recurringRules: optimisticRules }
    );
  };

  const openEditRule = (rule) => {
    setRuleForm({
      id: rule.id,
      title: rule.title,
      dayOfMonth: rule.dayOfMonth,
      withdraw: rule.type === 'withdraw' && rule.amount !== null ? String(rule.amount) : '',
      deposit: rule.type === 'deposit' && rule.amount !== null ? String(rule.amount) : '',
      note: rule.note || '',
      enabled: rule.enabled,
      origType: rule.type,
    });
    setShowRuleForm(true);
  };

  const openNewRule = () => {
    setRuleForm({
      id: '',
      title: '',
      dayOfMonth: 5,
      withdraw: '',
      deposit: '',
      note: '',
      enabled: true,
      origType: 'withdraw',
    });
    setShowRuleForm(true);
  };

  const handleSaveRule = (e) => {
    e.preventDefault();
    if (!ruleForm.title.trim()) return;
    const { type, amount } = resolveAmountAndType(ruleForm.withdraw, ruleForm.deposit, ruleForm.origType || 'withdraw');
    const saved = { ...ruleForm };
    setShowRuleForm(false);
    callLedgerApi(
      {
        action: 'recurring_save',
        rule: {
          id: saved.id || undefined,
          title: saved.title.trim(),
          dayOfMonth: Number(saved.dayOfMonth) || 1,
          type,
          amount,
          enabled: saved.enabled !== false,
          note: saved.note.trim(),
        },
      },
      saved.id ? `已更新循環規則「${saved.title.trim()}」` : `已新增循環規則「${saved.title.trim()}」`
    );
  };

  const handleGenerateNext = async () => {
    const res = await callLedgerApi({ action: 'recurring_generate' }, '已檢查並補齊次 2 期循環項目');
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
    const res = await callLedgerApi({ action: 'ledger_sync_dividends' }, '已同步證券配息預告');
    if (res) {
      showNotice(
        'ok',
        res.generatedCount > 0
          ? `已自動匯入 ${res.generatedCount} 筆「${acc.name}」初估配息！`
          : `目前「${acc.name}」未來配息皆已在帳上`
      );
    }
  };

  const handleSyncCapitalTrades = async () => {
    const res = await callLedgerApi({ action: 'ledger_sync_capital_trades' }, '已掃描群益成交信');
    if (res) {
      showNotice(
        'ok',
        res.generatedCount > 0
          ? `已從 Gmail 自動匯入 ${res.generatedCount} 筆群益「證券交割」（已即時計入餘額）！`
          : '近 7 天群益成交信皆已匯入，無新增交割款'
      );
    }
  };

  const handleRepairFormulas = async () => {
    await callLedgerApi({ action: 'ledger_repair' }, `已全表修復「${acc.name}」E 欄結餘公式！`);
  };

  // Compute true pre-future settled balance & projected balance without double-counting unhedged future rows
  const todayStr = todayIso();
  const settledBalance = useMemo(() => {
    if (!ledger) return 0;
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].date <= todayStr && entries[i].balance !== undefined && entries[i].balance !== null) {
        return Number(entries[i].balance);
      }
    }
    return Number(ledger.currentBalance || 0);
  }, [entries, ledger, todayStr]);

  const netFuture = useMemo(() => {
    return entries.reduce((sum, e) => {
      if (!e.isFuture || e.amount === null) return sum;
      return sum + (e.type === 'deposit' ? Number(e.amount) : -Number(e.amount));
    }, 0);
  }, [entries]);

  const projectedBalance = settledBalance + netFuture;

  // Identify Today, Nearest Past Date, and Nearest Future Date in currently visible entries
  const dateMarkers = useMemo(() => {
    let hasToday = false;
    let nearestPastDate = '';
    let nearestFutureDate = '';
    for (const r of filteredEntries) {
      if (!r.date) continue;
      if (r.date === todayStr) {
        hasToday = true;
      } else if (r.date < todayStr) {
        if (!nearestPastDate || r.date > nearestPastDate) nearestPastDate = r.date;
      } else if (r.date > todayStr) {
        if (!nearestFutureDate || r.date < nearestFutureDate) nearestFutureDate = r.date;
      }
    }
    const todayDividerBeforeIdx = !hasToday
      ? filteredEntries.findIndex((r) => r.date && r.date > todayStr)
      : -1;
    return { hasToday, nearestPastDate, nearestFutureDate, todayDividerBeforeIdx };
  }, [filteredEntries, todayStr]);

  return (
    <div className="space-y-4">
      {/* Top Bank Account Switcher (Preloaded: CTBC & Capital; Others: Lazy-loaded on click) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {allAccounts.map((a) => {
            const isActive = a.id === activeAccountId;
            const theme = BANK_THEMES[a.id] || BANK_THEMES.ctbc;
            const loadedBal = ledgersMap?.[a.id]?.currentBalance;
            const summaryBal = loadedBal !== undefined ? loadedBal : summaries[a.id];
            const hasOverdraft = Boolean(overdraftMap[a.id]);
            return (
              <button
                key={a.id}
                onClick={() => handleSelectAccount(a.id)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition relative"
                style={{
                  background: isActive ? theme.gradient : 'var(--bg-card)',
                  borderColor: hasOverdraft ? 'var(--warn)' : isActive ? theme.border : 'var(--border-subtle)',
                  color: isActive ? '#fff' : 'var(--text-secondary)',
                }}
                title={hasOverdraft ? `7日內餘額將翻負 (${fmtMoney(overdraftMap[a.id].minBalance, { unit: 'full', privacy })})` : ''}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: hasOverdraft ? 'var(--warn)' : isActive ? '#fff' : theme.primary }}
                />
                <span>{a.name}</span>
                {hasOverdraft && (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: isActive ? '#FDE047' : 'var(--warn)' }} />
                )}
                {summaryBal !== undefined && (
                  <span
                    className="num-mono text-[10px] px-1.5 py-0.5 rounded-md"
                    style={{
                      background: isActive ? 'rgba(0,0,0,0.22)' : 'var(--bg-elevated)',
                      color: isActive ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {fmtMoney(summaryBal, { unit, privacy })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

      {/* Fixed Bottom-Right Floating Sync Status & Toast (Always Visible!) */}
      {(pendingWrites > 0 || toast) && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 pointer-events-none">
          {pendingWrites > 0 && (
            <div
              className="pointer-events-auto text-xs font-semibold px-3.5 py-2 rounded-xl border shadow-2xl flex items-center gap-2"
              style={{
                background: 'var(--bg-sidebar)',
                color: 'var(--accent)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              背景同步寫回試算表中（{pendingWrites} 筆），您可繼續編輯其他列
            </div>
          )}
          {toast && (
            <div
              className="pointer-events-auto text-xs font-semibold px-3.5 py-2 rounded-xl border shadow-2xl flex items-center gap-1.5 max-w-sm"
              style={{
                background: 'var(--bg-sidebar)',
                color: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
                borderColor: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
              }}
            >
              {toast.type === 'err' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
              <span>{toast.text}</span>
            </div>
          )}
        </div>
      )}
      </div>

      {/* 7-Day Overdraft Warning Strip (Across All Loaded Accounts) */}
      {overdraftWarnings.length > 0 && (
        <div
          className="rounded-2xl p-3 border flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            background: 'rgba(245, 158, 11, 0.12)',
            borderColor: 'rgba(245, 158, 11, 0.45)',
            color: 'var(--warn)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="font-bold">7 日內餘額翻負預警：</span>
            {overdraftWarnings.map((w) => (
              <button
                key={w.accountId}
                onClick={() => handleSelectAccount(w.accountId)}
                className="px-2 py-0.5 rounded-lg font-semibold underline-offset-2 hover:underline num-mono"
                style={{ background: 'rgba(0,0,0,0.22)', color: 'var(--text-primary)' }}
              >
                {w.accountName}（{w.firstNegDate}「{w.firstNegTitle}」後最低 {fmtMoney(w.minBalance, { unit: 'full', privacy })}）
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Loading state for lazy-loaded bank tabs */}
      {loadingAccount || !ledger ? (
        <div className="fin-card rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-7 h-7 animate-spin" style={{ color: brand.primary }} />
          <div className="text-sm font-bold">正在載入「{activeMeta?.name}」帳務資料...</div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            採按需載入以維持全站最佳流暢度，載入一次後切換即為即時回應
          </p>
        </div>
      ) : (
        /* Main 2-Column Desktop Layout: Left Compact Ledger (7 cols) + Right Brand & Control Sidebar (5 cols) */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Compact Ledger Book */}
          <div className="xl:col-span-7 space-y-3">
            {/* Compact Toolbar */}
            <div className="fin-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setShowAddForm((v) => !v)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                  style={{ background: brand.primary, color: '#fff' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增 / 插列
                </button>
                <div className="flex gap-0.5 p-0.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                  {[
                    { id: '7d', label: '近7日' },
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

            {/* Add Entry Form (Direct Withdraw / Deposit columns) */}
            {showAddForm && (
              <form onSubmit={handleAddSubmit} className="fin-card rounded-2xl p-3.5 border" style={{ borderColor: brand.primary }}>
                <div className="flex items-center justify-between mb-2.5">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" style={{ color: brand.accentLight }} />
                    新增「{acc.name}」帳務（填左欄提款、填右欄存款，皆留空＝待確認）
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
                      onChange={(e) => {
                        const v = e.target.value;
                        setAddForm({ ...addForm, title: v, immediate: /交割/.test(v) ? true : addForm.immediate });
                      }}
                      placeholder="信用卡費、交割、配息..."
                      className="w-full px-2 py-1.5 rounded-xl border"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      required
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-[10px] mb-1 font-semibold" style={{ color: 'var(--down)' }}>提款 (支出)</label>
                    <input
                      type="number"
                      value={addForm.withdraw}
                      onChange={(e) => setAddForm({ ...addForm, withdraw: e.target.value, deposit: e.target.value ? '' : addForm.deposit })}
                      placeholder="支出"
                      className="w-full px-2 py-1.5 rounded-xl border num-mono text-right"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-3">
                    <label className="block text-[10px] mb-1 font-semibold" style={{ color: 'var(--up)' }}>存款 (收入)</label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        value={addForm.deposit}
                        onChange={(e) => setAddForm({ ...addForm, deposit: e.target.value, withdraw: e.target.value ? '' : addForm.withdraw })}
                        placeholder="收入"
                        className="w-full px-2 py-1.5 rounded-xl border num-mono text-right"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl font-bold shrink-0"
                        style={{ background: brand.primary, color: '#fff' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
                <label className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(addForm.immediate)}
                    onChange={(e) => setAddForm({ ...addForm, immediate: e.target.checked })}
                    className="rounded"
                  />
                  <span>即時計入餘額（不以預約公式抵銷，輸入「交割」時自動勾選，避免 T+2 虛增資產）</span>
                </label>
              </form>
            )}

            {/* Compact Chronological Ledger Table */}
            <div className="fin-card rounded-2xl p-3.5 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span>由早至今排序（共顯示 {filteredEntries.length} 筆）</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-sm inline-block" style={{ background: 'var(--accent)' }} />
                    <span>今日</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-sm inline-block" style={{ background: 'rgba(148, 163, 184, 0.7)' }} />
                    <span>最近過去</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-sm inline-block" style={{ background: 'rgba(56, 189, 248, 0.8)' }} />
                    <span>下筆未來</span>
                  </span>
                </div>
                <span>
                  {acc.mode === 'split'
                    ? `拆帳同步至「流!${acc.flowCell}」`
                    : `雙向同步至理財試算表「${acc.sheetName}」`}
                </span>
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th className="py-2 pl-2.5 text-left w-40">日期</th>
                    <th className="py-2 text-left">科目</th>
                    <th className="py-2 text-right w-20">提款</th>
                    <th className="py-2 text-right w-20">存款</th>
                    <th className="py-2 text-right w-24">結餘</th>
                    <th className="py-2 text-right w-14">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((row, idx) => {
                    const isTodayRow = row.date === todayStr;
                    const isNearestPast = !isTodayRow && Boolean(dateMarkers.nearestPastDate) && row.date === dateMarkers.nearestPastDate;
                    const isNearestFuture = !isTodayRow && Boolean(dateMarkers.nearestFutureDate) && row.date === dateMarkers.nearestFutureDate;
                    const showTodayDividerHere = dateMarkers.todayDividerBeforeIdx === idx;
                    const todayWd = showTodayDividerHere ? getWeekdayInfo(todayStr) : null;

                    const rowBg = isTodayRow
                      ? 'linear-gradient(90deg, color-mix(in srgb, var(--accent) 22%, transparent) 0%, color-mix(in srgb, var(--accent) 6%, transparent) 100%)'
                      : isNearestFuture
                      ? 'linear-gradient(90deg, rgba(56, 189, 248, 0.09) 0%, rgba(56, 189, 248, 0.02) 100%)'
                      : isNearestPast
                      ? 'linear-gradient(90deg, rgba(148, 163, 184, 0.08) 0%, rgba(148, 163, 184, 0.015) 100%)'
                      : row.isPendingAmount
                      ? 'rgba(245, 158, 11, 0.05)'
                      : 'transparent';

                    const indicatorColor = isTodayRow
                      ? 'var(--accent)'
                      : isNearestFuture
                      ? 'rgba(56, 189, 248, 0.65)'
                      : isNearestPast
                      ? 'rgba(148, 163, 184, 0.45)'
                      : 'transparent';

                    const isEdit = editingRow && editingRow.rowIndex === row.rowIndex;
                    if (isEdit) {
                      return (
                        <tr key={row.rowIndex} style={{ background: 'var(--bg-elevated)' }}>
                          <td className="py-2 pr-1">
                            <input
                              type="date"
                              value={editingRow.date}
                              onChange={(e) => setEditingRow({ ...editingRow, date: e.target.value })}
                              className="px-1.5 py-1 rounded-lg border num-mono text-[11px] w-full"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                            />
                          </td>
                          <td className="py-2 pr-1">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editingRow.title}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setEditingRow({
                                    ...editingRow,
                                    title: v,
                                    immediate: /交割/.test(v) ? true : editingRow.immediate,
                                  });
                                }}
                                className="px-1.5 py-1 rounded-lg border text-xs w-full min-w-[100px]"
                                style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                              />
                              <select
                                value={editingRow.status || 'normal'}
                                onChange={(e) => setEditingRow({ ...editingRow, status: e.target.value })}
                                className="px-1 py-1 rounded-lg border text-[10px] shrink-0"
                                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                              >
                                <option value="normal">一般</option>
                                <option value="estimated">初估</option>
                                <option value="confirmed">實際</option>
                              </select>
                              {editingRow.date > todayStr && (
                                <button
                                  type="button"
                                  onClick={() => setEditingRow({ ...editingRow, immediate: !editingRow.immediate })}
                                  className="px-1.5 py-1 rounded-lg border text-[10px] font-bold shrink-0 transition"
                                  style={{
                                    background: editingRow.immediate ? 'var(--down-bg)' : 'var(--bg-sidebar)',
                                    borderColor: editingRow.immediate ? 'var(--down)' : 'var(--border-subtle)',
                                    color: editingRow.immediate ? 'var(--down)' : 'var(--text-secondary)',
                                  }}
                                  title="切換：即時（立即加減餘額，不寫預約公式）vs 預約（到期日才加減餘額）"
                                >
                                  {editingRow.immediate ? '⚡ 即時' : '🕒 預約'}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-2 pr-1">
                            <input
                              type="number"
                              value={editingRow.withdraw}
                              onChange={(e) =>
                                setEditingRow({
                                  ...editingRow,
                                  withdraw: e.target.value,
                                  deposit: e.target.value ? '' : editingRow.deposit,
                                })
                              }
                              placeholder="提款"
                              className="px-1.5 py-1 rounded-lg border num-mono text-xs w-20 text-right"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(); }}
                            />
                          </td>
                          <td className="py-2 pr-1">
                            <input
                              type="number"
                              value={editingRow.deposit}
                              onChange={(e) =>
                                setEditingRow({
                                  ...editingRow,
                                  deposit: e.target.value,
                                  withdraw: e.target.value ? '' : editingRow.withdraw,
                                })
                              }
                              placeholder="存款"
                              className="px-1.5 py-1 rounded-lg border num-mono text-xs w-20 text-right"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(); }}
                            />
                          </td>
                          <td className="py-2 text-right num-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>—</td>
                          <td className="py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={handleSaveEdit}
                                className="p-1 rounded-lg"
                                style={{ background: brand.primary, color: '#fff' }}
                              >
                                <Check className="w-3 h-3" />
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
                      <React.Fragment key={row.rowIndex}>
                        {showTodayDividerHere && (
                          <tr style={{ background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }}>
                            <td colSpan={6} className="py-1.5 px-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-[1px] flex-1"
                                  style={{ background: 'color-mix(in srgb, var(--accent) 45%, transparent)' }}
                                />
                                <span
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-full num-mono tracking-wide"
                                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                                >
                                  今日 {todayStr} {todayWd?.label || ''}（尚無當日帳務）
                                </span>
                                <span
                                  className="h-[1px] flex-1"
                                  style={{ background: 'color-mix(in srgb, var(--accent) 45%, transparent)' }}
                                />
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr
                          className="hover:opacity-95 transition"
                          style={{
                            background: rowBg,
                            borderBottom: isTodayRow
                              ? '1px solid color-mix(in srgb, var(--accent) 32%, transparent)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                        <td
                          className="py-2 pl-2.5 pr-2 num-mono text-[11px] whitespace-nowrap relative"
                          style={{
                            color: isTodayRow
                              ? 'var(--accent)'
                              : row.isFuture
                              ? brand.accentLight
                              : 'var(--text-secondary)',
                            fontWeight: isTodayRow ? 700 : undefined,
                          }}
                        >
                          {indicatorColor !== 'transparent' && (
                            <span
                              className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full"
                              style={{ background: indicatorColor }}
                            />
                          )}
                          {(() => {
                            const wd = getWeekdayInfo(row.date);
                            return (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                <span>{row.date}</span>
                                {wd.label && (
                                  <span
                                    className="text-[10px] font-semibold px-1 rounded"
                                    style={{
                                      color: wd.isWeekend ? 'var(--warn)' : isTodayRow ? 'var(--accent)' : 'var(--text-muted)',
                                      background: wd.isWeekend ? 'rgba(245, 158, 11, 0.16)' : 'transparent',
                                    }}
                                    title={wd.isWeekend ? '遇假日，銀行扣款/入帳可能順延至次營業日' : ''}
                                  >
                                    {wd.label}
                                  </span>
                                )}
                                {isTodayRow && (
                                  <span
                                    className="text-[10px] font-extrabold px-1.5 py-0.5 rounded leading-none tracking-wide"
                                    style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                                  >
                                    今日
                                  </span>
                                )}
                                {isNearestPast && (
                                  <span
                                    className="text-[10px] font-medium px-1 py-0.5 rounded leading-none"
                                    style={{ color: 'var(--text-muted)', border: '1px solid rgba(148, 163, 184, 0.3)' }}
                                  >
                                    最近
                                  </span>
                                )}
                                {isNearestFuture && (
                                  <span
                                    className="text-[10px] font-medium px-1 py-0.5 rounded leading-none"
                                    style={{ color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.35)' }}
                                  >
                                    下筆
                                  </span>
                                )}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2 pr-2">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-medium">{row.title}</span>
                            {row.isImmediate && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold"
                                style={{
                                  background: row.type === 'deposit' ? 'var(--up-bg)' : 'var(--down-bg)',
                                  color: row.type === 'deposit' ? 'var(--up)' : 'var(--down)',
                                }}
                                title="此筆為未來日期但已直接計入餘額（不採預約抵銷）"
                              >
                                即時計入
                              </span>
                            )}
                            {row.isFuture && !row.isImmediate && (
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
                                    origDate: row.date,
                                    origTitle: row.title,
                                    withdraw: row.type === 'withdraw' && row.amount !== null ? String(row.amount) : '',
                                    deposit: row.type === 'deposit' && row.amount !== null ? String(row.amount) : '',
                                    origType: row.type,
                                    status: 'confirmed',
                                  })
                                }
                                className="text-[10px] px-1.5 py-0.5 rounded font-bold cursor-pointer"
                                style={{ background: 'rgba(245, 158, 11, 0.18)', color: 'var(--warn)' }}
                              >
                                {row.type === 'deposit' ? '初估（確認實領）' : '初估（確認實付）'}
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
                                    origDate: row.date,
                                    origTitle: row.title,
                                    withdraw: '',
                                    deposit: '',
                                    origType: row.type,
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
                                  origDate: row.date,
                                  origTitle: row.title,
                                  withdraw: row.type === 'withdraw' && row.amount !== null ? String(row.amount) : '',
                                  deposit: row.type === 'deposit' && row.amount !== null ? String(row.amount) : '',
                                  origType: row.type,
                                  status: row.status || 'normal',
                                  immediate: Boolean(row.isImmediate) || (/交割/.test(row.title) && !row.isFuture),
                                })
                              }
                              className="p-1 rounded-lg hover:opacity-80"
                              style={{ color: 'var(--text-secondary)' }}
                              title="編輯"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleDeleteRow(row)}
                              className="p-1 rounded-lg hover:opacity-80"
                              style={{ color: 'var(--text-muted)' }}
                              title="刪除"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {/* Interactive Divider Gap: hover & click between any two rows to insert inline with smart date */}
                      {(() => {
                        const nextRow = filteredEntries[idx + 1];
                        const suggestedDate = pickDateBetween(row.date, nextRow?.date);
                        const isInsertHere = inlineInsert && inlineInsert.afterIdx === idx;
                        if (isInsertHere) {
                          return (
                            <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-strong)' }}>
                              <td className="py-2 pl-2 pr-1">
                                <input
                                  type="date"
                                  value={inlineInsert.date}
                                  onChange={(e) => setInlineInsert({ ...inlineInsert, date: e.target.value })}
                                  className="px-1.5 py-1 rounded-lg border num-mono text-[11px] w-full"
                                  style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                                />
                              </td>
                              <td className="py-2 pr-1">
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={inlineInsert.title}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setInlineInsert({
                                        ...inlineInsert,
                                        title: v,
                                        immediate: /交割/.test(v) ? true : inlineInsert.immediate,
                                      });
                                    }}
                                    placeholder="插入科目（如交割、轉帳）..."
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleInlineInsertSave();
                                      if (e.key === 'Escape') setInlineInsert(null);
                                    }}
                                    className="px-1.5 py-1 rounded-lg border text-xs w-full min-w-[110px]"
                                    style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                                  />
                                  {inlineInsert.date > todayStr && (
                                    <button
                                      type="button"
                                      onClick={() => setInlineInsert({ ...inlineInsert, immediate: !inlineInsert.immediate })}
                                      className="px-1.5 py-1 rounded-lg border text-[10px] font-bold shrink-0 transition"
                                      style={{
                                        background: inlineInsert.immediate ? 'var(--down-bg)' : 'var(--bg-sidebar)',
                                        borderColor: inlineInsert.immediate ? 'var(--down)' : 'var(--border-subtle)',
                                        color: inlineInsert.immediate ? 'var(--down)' : 'var(--text-secondary)',
                                      }}
                                      title="切換：即時（立即加減餘額）vs 預約（到期日才加減餘額）"
                                    >
                                      {inlineInsert.immediate ? '⚡ 即時' : '🕒 預約'}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 pr-1">
                                <input
                                  type="number"
                                  value={inlineInsert.withdraw}
                                  onChange={(e) =>
                                    setInlineInsert({
                                      ...inlineInsert,
                                      withdraw: e.target.value,
                                      deposit: e.target.value ? '' : inlineInsert.deposit,
                                    })
                                  }
                                  placeholder="提款"
                                  onKeyDown={(e) => { if (e.key === 'Enter') handleInlineInsertSave(); }}
                                  className="px-1.5 py-1 rounded-lg border num-mono text-xs w-20 text-right"
                                  style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                                />
                              </td>
                              <td className="py-2 pr-1">
                                <input
                                  type="number"
                                  value={inlineInsert.deposit}
                                  onChange={(e) =>
                                    setInlineInsert({
                                      ...inlineInsert,
                                      deposit: e.target.value,
                                      withdraw: e.target.value ? '' : inlineInsert.withdraw,
                                    })
                                  }
                                  placeholder="存款"
                                  onKeyDown={(e) => { if (e.key === 'Enter') handleInlineInsertSave(); }}
                                  className="px-1.5 py-1 rounded-lg border num-mono text-xs w-20 text-right"
                                  style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                                />
                              </td>
                              <td className="py-2 text-right num-mono text-[10px]" style={{ color: 'var(--accent)' }}>插入中</td>
                              <td className="py-2 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    onClick={handleInlineInsertSave}
                                    className="p-1 rounded-lg"
                                    style={{ background: brand.primary, color: '#fff' }}
                                    title="儲存插入"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => setInlineInsert(null)}
                                    className="p-1 rounded-lg"
                                    style={{ background: 'var(--bg-sidebar)', color: 'var(--text-muted)' }}
                                    title="取消"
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
                            className="group/gap cursor-pointer"
                            onClick={() => {
                              setEditingRow(null);
                              setInlineInsert({
                                afterIdx: idx,
                                date: suggestedDate,
                                title: '',
                                withdraw: '',
                                deposit: '',
                                status: 'normal',
                                immediate: false,
                              });
                            }}
                            title={`點擊在此插入帳務（預設日期 ${suggestedDate}）`}
                          >
                            <td colSpan={6} className="p-0 h-[5px] relative">
                              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] opacity-0 group-hover/gap:opacity-100 transition-opacity flex items-center justify-center" style={{ background: 'var(--accent)' }}>
                                <span
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-full shadow-md num-mono leading-none"
                                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                                >
                                  ＋ 在此插入 ({suggestedDate})
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })()}
                      </React.Fragment>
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

          {/* RIGHT COLUMN: Corporate Brand Bank Card + Tools + Editable Recurring Rules */}
          <div className="xl:col-span-5 space-y-3.5">
            {/* Corporate Brand Bank Card */}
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
                      尚未設定帳號 — 點此填寫並存回試算表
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
                  <button type="submit" className="px-2.5 py-1 rounded-lg bg-white text-black font-bold">
                    儲存
                  </button>
                  <button type="button" onClick={() => setEditingAccInfo(false)} className="px-2 py-1 rounded-lg bg-black/30">
                    取消
                  </button>
                </form>
              )}

              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/15">
                <div>
                  <div className="text-[10px] opacity-75">目前實際結餘</div>
                  <div className="text-sm font-extrabold num-mono mt-0.5">
                    {fmtMoney(settledBalance, { unit: 'full', privacy })}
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
                    {fmtMoney(projectedBalance, { unit: 'full', privacy })}
                  </div>
                </div>
              </div>

              {acc.accountNote && (
                <div className="mt-2.5 text-[11px] px-2.5 py-1.5 rounded-lg bg-black/20 opacity-90">
                  💡 {acc.accountNote}
                </div>
              )}
            </div>

            {/* Quick Automation Actions */}
            <div className="fin-card rounded-2xl p-3.5 space-y-2.5">
              <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>快速自動化工具</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleSyncDividends}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--up)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  匯入配息
                </button>
                {activeAccountId === 'capital' && (
                  <button
                    onClick={handleSyncCapitalTrades}
                    className="px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition col-span-2"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
                    title="自動讀取近 7 天 Gmail「群益金鼎證券客戶交易資料明細表」，依交割日直接寫入證券交割實扣金額"
                  >
                    <Download className="w-3.5 h-3.5" />
                    從 Gmail 自動抓群益成交交割款
                  </button>
                )}
                {acc.mode !== 'split' ? (
                  <button
                    onClick={handleGenerateNext}
                    className="px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    補齊次 2 期循環
                  </button>
                ) : (
                  <div className="px-3 py-2 rounded-xl text-[11px] flex items-center justify-center border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    自動加總至 流!{acc.flowCell}
                  </div>
                )}
              </div>
              {acc.mode !== 'split' && (
                <button
                  onClick={handleRepairFormulas}
                  className="w-full px-3 py-1.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <Wrench className="w-3 h-3" />
                  全表修復「{acc.sheetName}」E 欄結餘公式（消除插列跳號）
                </button>
              )}
            </div>

            {/* Always-Visible Editable Recurring Rules Panel */}
            {acc.mode !== 'split' && (
              <div className="fin-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <Repeat className="w-4 h-4" style={{ color: brand.accentLight }} />
                      {acc.name} 定期循環規則
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      點鉛筆可改扣款日或金額；還清可隨時停用
                    </p>
                  </div>
                  <button
                    onClick={openNewRule}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
                    style={{ background: brand.primary, color: '#fff' }}
                  >
                    + 新增
                  </button>
                </div>

                {showRuleForm && (
                  <form onSubmit={handleSaveRule} className="rounded-xl p-3 border space-y-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>{ruleForm.id ? '編輯循環規則' : '新增循環規則'}</span>
                      <button type="button" onClick={() => setShowRuleForm(false)} style={{ color: 'var(--text-muted)' }}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={ruleForm.title}
                        onChange={(e) => setRuleForm({ ...ruleForm, title: e.target.value })}
                        placeholder="科目名稱"
                        className="col-span-2 px-2.5 py-1.5 rounded-lg border"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        required
                      />
                      <input
                        type="number"
                        min={1}
                        max={28}
                        value={ruleForm.dayOfMonth}
                        onChange={(e) => setRuleForm({ ...ruleForm, dayOfMonth: e.target.value })}
                        placeholder="每月幾日"
                        title="每月幾日"
                        className="px-2 py-1.5 rounded-lg border num-mono"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        value={ruleForm.withdraw}
                        onChange={(e) => setRuleForm({ ...ruleForm, withdraw: e.target.value, deposit: e.target.value ? '' : ruleForm.deposit })}
                        placeholder="提款金額 (可空)"
                        className="px-2 py-1.5 rounded-lg border num-mono text-right"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                      <input
                        type="number"
                        value={ruleForm.deposit}
                        onChange={(e) => setRuleForm({ ...ruleForm, deposit: e.target.value, withdraw: e.target.value ? '' : ruleForm.withdraw })}
                        placeholder="存款金額 (可空)"
                        className="px-2 py-1.5 rounded-lg border num-mono text-right"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => setShowRuleForm(false)} className="px-2.5 py-1 rounded-lg" style={{ color: 'var(--text-muted)' }}>
                        取消
                      </button>
                      <button type="submit" className="px-3 py-1 rounded-lg font-bold" style={{ background: brand.primary, color: '#fff' }}>
                        {ruleForm.id ? '儲存修改' : '加入循環'}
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
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditRule(r)}
                            className="p-1 rounded-lg hover:opacity-80"
                            style={{ color: 'var(--text-secondary)' }}
                            title="編輯規則"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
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
                            onClick={() => handleDeleteRule(r)}
                            className="p-1 rounded-lg hover:opacity-80"
                            style={{ color: 'var(--text-muted)' }}
                            title="刪除規則"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
