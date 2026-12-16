/**
 * Unified transport bridge for FinHub PRO:
 * - Inside Google Sheets / Apps Script HtmlService (`window.google.script.run`):
 *   uses native Google Apps Script RPC (zero CORS, 100% immune to corporate firewalls!).
 * - On GitHub Pages / Firebase Hosting / localhost:
 *   uses standard HTTPS `fetch()` to the GAS Web App URL.
 */

export function isGasEnv() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.google &&
      window.google.script &&
      window.google.script.run
  );
}

export async function gasGet(apiUrl, token, params = {}) {
  if (isGasEnv()) {
    return new Promise((resolve, reject) => {
      window.google.script.run
        .withSuccessHandler((res) => {
          try {
            resolve(typeof res === 'string' ? JSON.parse(res) : res);
          } catch (e) {
            reject(new Error('GAS 回傳資料解析失敗'));
          }
        })
        .withFailureHandler((err) => reject(new Error(err?.message || String(err))))
        .finhubRpcGet(JSON.stringify({ token, ...params }));
    });
  }

  const sep = apiUrl.includes('?') ? '&' : '?';
  const query = [`token=${encodeURIComponent(token)}`, `_t=${Date.now()}`];
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      query.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
  });
  const fetchUrl = `${apiUrl}${sep}${query.join('&')}`;
  const res = await fetch(fetchUrl, { redirect: 'follow' });
  return res.json();
}

export async function gasPost(apiUrl, token, payload = {}) {
  if (isGasEnv()) {
    return new Promise((resolve, reject) => {
      window.google.script.run
        .withSuccessHandler((res) => {
          try {
            resolve(typeof res === 'string' ? JSON.parse(res) : res);
          } catch (e) {
            reject(new Error('GAS 寫入回傳解析失敗'));
          }
        })
        .withFailureHandler((err) => reject(new Error(err?.message || String(err))))
        .finhubRpcPost(JSON.stringify({ token, ...payload }));
    });
  }

  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token, ...payload }),
    redirect: 'follow',
  });
  return res.json();
}
