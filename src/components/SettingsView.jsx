import React, { useState } from 'react';
import { Database, ExternalLink, RefreshCw, CheckCircle2, Link2, ShieldCheck } from 'lucide-react';

export default function SettingsView({ data, apiUrl, onSaveApiUrl, onSyncNow, syncing, onLock }) {
  const [urlInput, setUrlInput] = useState(apiUrl || '');
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    onSaveApiUrl(urlInput.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* GAS Web App API Connector */}
      <div className="fin-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Link2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              中樞 JSON API 連線設定（Google Apps Script）
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              最新同步時間：{data.meta.lastSynced}（資料基準日：{data.meta.dataDate}）。所有資料皆即時透過密碼驗證從您的 Google 雲端載入，網頁程式碼本身不含任何個人財務數字。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onSyncNow}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition"
              style={{ background: 'var(--accent)', color: '#fff', opacity: syncing ? 0.6 : 1 }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              立即重新同步
            </button>
            <button
              onClick={onLock}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              立即鎖定畫面
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/....../exec"
            className="flex-1 px-3 py-2 rounded-xl text-xs num-mono outline-none border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
          <button
            onClick={handleSave}
            className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {saved ? <CheckCircle2 className="w-3.5 h-3.5" /> : null}
            {saved ? '已儲存' : '儲存網址'}
          </button>
        </div>
      </div>

      {/* Hub Spreadsheet Link (loaded dynamically after login) */}
      <div className="fin-card rounded-2xl p-5">
        <div className="text-sm font-bold flex items-center gap-1.5 mb-3">
          <Database className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          雲端中樞試算表與安全狀態
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.meta?.hubSpreadsheetUrl && (
            <div
              className="rounded-xl p-4 border flex items-start justify-between gap-3"
              style={{ background: 'var(--accent-soft)', borderColor: 'var(--border-strong)' }}
            >
              <div>
                <div className="text-xs font-bold">FinHub_中樞資料庫（主控表）</div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  彙整 7 份來源試算表、每日去重快照與盤中即時報價
                </div>
              </div>
              <a
                href={data.meta.hubSpreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 p-1.5 rounded-lg hover:bg-white/10"
                style={{ color: 'var(--accent)' }}
                title="開啟中樞 Google Sheet"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}
          <div
            className="rounded-xl p-4 border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--down)' }} />
              零靜態個資 ＋ 密碼鎖雙重保護已啟用
            </div>
            <div className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              此網站已移除所有靜態財務 JSON 與來源試算表編號，所有數據均需通過您的專屬密碼向 Google Apps Script 驗證後才即時載入。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
