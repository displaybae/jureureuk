// 새 판 알림. config.json 의 updateFeed(https 주소)에 {"version":"1.0.1","url":"https://..."} 를 올려 두면 앱이 확인한다.
// 비어 있으면 아무 데도 접속하지 않는다. 서명 인증서가 생기면 이 자리만 electron-updater 로 바꾸면 자동 설치까지 된다.
const num = v => String(v).split('.').map(n => parseInt(n, 10) || 0);
export const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
export async function checkUpdate(feed, now) {
  if (!/^https:\/\//.test(feed || '')) return null;
  try {
    const r = await fetch(feed, { signal: AbortSignal.timeout(8000), redirect: 'error' }); if (!r.ok) return null;
    const j = await r.json(); return newer(j.version, now) && /^https:\/\//.test(j.url) ? { version: String(j.version).slice(0, 20), url: j.url } : null;
  } catch { return null; }
}
