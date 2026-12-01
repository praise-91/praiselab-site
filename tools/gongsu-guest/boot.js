// 공수달력 손님(로그인 없이 쓰던 사람) 전용 진입 — 웹판은 2026-11-30 닫음.
// 뜰 때는 Firebase 를 싣지 않는다(«로그인 기록 가져오기» 겹창을 열 때만 앱 파일이 싣는다).
// 달력은 이 브라우저에 남은 손님 기록(localStorage 'gc_guest_…')만 읽고 쓴다.
// 옛 tools/shell/views/gongsu-calendar-view.js 의 startGuest() 길만 남긴 것.
// ⚠️ 이 폴더의 JS·CSS 를 고치면 ?v= 를 진입 HTML(tools/gongsu-calendar.html)·boot.js·import 에서 한꺼번에 올린다
//    (정적 파일은 4시간 캐시 · HTML 만 바로 갱신된다).

const V = '3';
const REACT_SRC = '/tools/gongsu-guest/react.production.min.js?v=' + V;
const REACT_DOM_SRC = '/tools/gongsu-guest/react-dom.production.min.js?v=' + V;

// 옛 view 의 gcGuestStorage 와 같은 동작 — 손님 기록은 이 기기 로컬에만 있다
const gcGuestStorage = {
  async get(key) {
    const raw = localStorage.getItem('gc_guest_' + key);
    if (raw == null) throw new Error('not found');
    // 값이 깨져 있으면(JSON 이 아니거나 객체가 아니면) 앱이 기본값으로 그리고 0.5초 뒤 그 기본값으로 덮어쓴다
    // — 덮이기 전에 원래 값을 따로 떠 둔다(앱 동작은 그대로).
    let ok = false;
    try {
      const v = JSON.parse(raw);
      ok = !!v && typeof v === 'object' && !Array.isArray(v);
    } catch (_) { /* 깨진 값 */ }
    if (!ok) {
      try { localStorage.setItem('gc_guest_' + key + ':broken-' + Date.now(), raw); } catch (_) { /* noop */ }
    }
    return { key, value: raw };
  },
  async set(key, value) {
    localStorage.setItem('gc_guest_' + key, value);
    return { key, value };
  },
};

const $ = (id) => document.getElementById(id);

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('script load failed: ' + src));
    document.head.appendChild(s);
  });
}

function showLoadingMessage(title, sub) {
  const box = $('gc-loading');
  if (!box) return;
  box.style.display = 'flex';
  $('gc-loading-title').textContent = title;
  $('gc-loading-sub').textContent = sub;
  const retry = $('gc-loading-retry');
  retry.style.display = 'inline-block';
  retry.onclick = () => location.reload();
}

// 로딩이 오래 걸려도 "불러오는 중…"에 무한정 멈춰 있지 않게(옛 view 와 같음)
const retryTimer = setTimeout(() => {
  if ($('gc-loading') && $('gc-loading').style.display !== 'none') {
    showLoadingMessage('연결이 지연되고 있어요', '인터넷 연결을 확인해주세요');
  }
}, 12000);

// 이 화면은 남은 기록을 되찾으려고 다시 연 것이다 — 앱이 뜨기 전에, 이 브라우저에 남아 있던 원래 값을
// 한 번만 따로 떠 둔다(이미 떠 둔 것이 있으면 덮지 않는다).
function keepOriginalOnce() {
  try {
    const main = 'gc_guest_gongsu:worker:v2';
    const backup = main + ':backup-20261201';
    const raw = localStorage.getItem(main);
    if (raw != null && localStorage.getItem(backup) == null) localStorage.setItem(backup, raw);
  } catch (_) { /* 저장소를 못 쓰는 브라우저 — 앱도 못 쓰니 덮일 일이 없다 */ }
}

async function startGuest() {
  // 옛 startGuest(): 전역 채움 → React 싣고 → App 그림. 가림막은 App 을 그린 뒤에 숨긴다
  // (옛 view 는 먼저 숨겨서, React 가 늦거나 못 실리면 안내 없이 빈 화면이 됐다).
  keepOriginalOnce();
  window.gcMyUid = null;
  window.gcMyTeamCode = null;
  window.gcIsAdmin = false;
  window.gcIsGuest = true;
  window.gcTeamRestDays = {};
  window.storage = gcGuestStorage;
  window.gcLogout = () => {};

  await loadScript(REACT_SRC);
  await loadScript(REACT_DOM_SRC);
  const { App } = await import('./gongsu-calendar-app.js?v=3');
  const root = window.ReactDOM.createRoot($('gc-react-root'));
  root.render(window.React.createElement(App));
  $('gc-loading').style.display = 'none';
  clearTimeout(retryTimer);
  window.gcGuestBooted = true;
}

startGuest().catch((e) => {
  console.error('[gongsu-guest] 시작 실패', e);
  clearTimeout(retryTimer);
  window.gcGuestBooted = true; // 실패 안내를 이미 띄웠다 — 진입 화면의 늦음 안내가 덮지 않게
  showLoadingMessage('화면을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 시도해주세요');
});
