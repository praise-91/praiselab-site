// 손님(로그인 없이) 전용으로 옮긴 판 — 원본 a1180bc^:tools/shell/views/gongsu-calendar-app.js
// 고친 자리: router import 뺌 · Feeder 단추 → /tools/ · 손님 안내 띠 글·단추 · 메뉴 맨 아래 줄 · 팀 랭킹 빈 글
const {
  useState,
  useEffect,
  useMemo,
  useRef
} = React;
const C = {
  extended: "#C97A1E",
  night: "#3B3A6B",
  early: "#2E6E8E",
  off: "#D9453A",
  sun: "#C1584C",
  sat: "#2E6E8E",
  teamRest: "#2F8F5B"
};
const THEME_OPTIONS = [
  { id: "cream", label: "크림", swatch: "#F6F4EF" },
  { id: "green", label: "연두", swatch: "#EAF3E3" },
  { id: "gray", label: "회색", swatch: "#E9E9EC" },
  { id: "white", label: "흰색", swatch: "#FFFFFF" },
  { id: "black", label: "검정", swatch: "#17181C" }
];
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const EXPENSE_CATS = [{
  key: "transport",
  label: "교통"
}, {
  key: "lodging",
  label: "숙박"
}, {
  key: "material",
  label: "자재"
}, {
  key: "snack",
  label: "간식"
}, {
  key: "meal",
  label: "식비"
}, {
  key: "etc",
  label: "기타"
}];
const DEFAULT_CHIPS = [0.5, 1.0, 1.5, 2.0];
const STORE_KEY = "gongsu:worker:v2";

/* -------- 2026년 기준 세금/4대보험 상수 (참고용, 매년 변경될 수 있음) -------- */
const DAILY_TAX_DEDUCTION = 150000; // 일용근로소득 1일 공제액
const INCOME_TAX_EFFECTIVE = 0.027; // 6% x (1-55% 세액공제)
const MIN_WITHHOLDING = 1000; // 소액부징수 기준
const LOCAL_TAX_RATE = 0.10; // 지방소득세 = 소득세의 10%
const PENSION_RATE = 0.0475; // 국민연금 근로자부담
const HEALTH_RATE = 0.03595; // 건강보험 근로자부담
const LTC_RATE_OF_HEALTH = 0.1314; // 장기요양보험료율 (건강보험료 대비)
const EMPLOYMENT_RATE = 0.009; // 고용보험 근로자부담
const PENSION_HEALTH_MIN_DAYS = 8; // 국민연금/건강보험 적용 최소 근무일(월)
const FREELANCE_TAX_RATE = 0.03; // 3.3% 사업소득 원천징수 중 소득세 3% (지방소득세 0.3%는 LOCAL_TAX_RATE로 계산)

const pad = n => String(n).padStart(2, "0");
const dateStr = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
// 대한민국 법정 공휴일 — 매년 갱신 필요. 2026년은 확인된 날짜, 2027년은 설날 연휴 범위 등
// 출처마다 조금씩 달라 추정치 포함(사용 전 재확인 권장). '이후 날짜 채우기' 기능의 휴일 제외용.
const KR_HOLIDAYS = new Set([
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18", "2026-03-01", "2026-03-02",
  "2026-05-01", "2026-05-05", "2026-05-24", "2026-05-25", "2026-06-03", "2026-06-06",
  "2026-08-15", "2026-08-17", "2026-09-24", "2026-09-25", "2026-09-26",
  "2026-10-03", "2026-10-05", "2026-10-09", "2026-12-25",
  "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-02-10",
  "2027-03-01", "2027-05-01", "2027-05-05", "2027-05-13", "2027-06-06",
  "2027-08-15", "2027-08-16", "2027-09-14", "2027-09-15", "2027-09-16",
  "2027-10-03", "2027-10-04", "2027-10-09", "2027-10-11", "2027-12-25", "2027-12-27"
]);
const isWorkableDay = ds => {
  const [y, m, d] = ds.split("-").map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return wd !== 0 && wd !== 6 && !KR_HOLIDAYS.has(ds);
};
const won = n => Math.round(n || 0).toLocaleString("ko-KR") + "원";
const fmtG = g => {
  if (g === 0) return "0";
  const r = Math.round(g * 100) / 100;
  return Number.isInteger(r) ? r.toFixed(1) : String(r);
};
const chipValue = c => c && typeof c === "object" ? c.value : c;
const chipName = c => c && typeof c === "object" ? c.name : null;
const chipId = c => c && typeof c === "object" ? c.id : c;
const chipLabel = c => chipName(c) || fmtG(chipValue(c));

/* 1.0=주간, 1.0~2.0 미만=연장, 2.0 이상=야간, 0~1.0 미만=조퇴, 0=휴무 */
function typeOf(gongsu) {
  if (!gongsu || gongsu === 0) return "off";
  if (gongsu < 1.0) return "early";
  if (gongsu === 1.0) return "day";
  if (gongsu < 2.0) return "extended";
  return "night";
}
const TYPE_META = {
  day: {
    label: "주간",
    color: "var(--gg-ink)"
  },
  extended: {
    label: "연장",
    color: C.extended
  },
  night: {
    label: "야간",
    color: C.night
  },
  early: {
    label: "조퇴",
    color: C.early
  },
  off: {
    label: "휴무",
    color: C.off
  }
};
const isDefaultChip = v => DEFAULT_CHIPS.includes(v);
function defaultState() {
  return {
    defaultUnitPrice: 150000,
    defaultAllowance: 0,
    taxMode: "worker",
    customChips: [],
    theme: "cream",
    hireDates: [],
    entries: {}
  };
}

// 해당 월(YYYY-MM)에 속한 입사일이 있으면 그 날짜의 '일'을, 없으면 null을 반환
function hireDayInMonth(hireDates, ym) {
  const found = (hireDates || []).find(d => d.slice(0, 7) === ym);
  return found ? Number(found.slice(8, 10)) : null;
}

/* ---- 일용근로소득세 (1일 단위 계산 후 합산) ---- */
function dailyIncomeTax(grossPay) {
  const taxable = grossPay - DAILY_TAX_DEDUCTION;
  if (taxable <= 0) return 0;
  let tax = Math.floor(taxable * INCOME_TAX_EFFECTIVE);
  if (tax < MIN_WITHHOLDING) return 0;
  return tax;
}

/* ---- 3.3% 사업소득 원천징수 (프리랜서 직접 지급용) ---- */
function freelanceIncomeTax(grossPay) {
  const tax = Math.floor(grossPay * FREELANCE_TAX_RATE);
  if (tax < MIN_WITHHOLDING) return 0;
  return tax;
}

/* ---- 기간 내 급여/세금/4대보험 종합 계산 ---- */
function computeSummary(entries, start, end, defaultUnitPrice, taxMode, hireDates) {
  let totalGross = 0;
  let totalIncomeTax = 0;
  let totalAllowance = 0;
  const byType = {
    day: {
      count: 0,
      gongsu: 0
    },
    extended: {
      count: 0,
      gongsu: 0
    },
    night: {
      count: 0,
      gongsu: 0
    },
    early: {
      count: 0,
      gongsu: 0
    },
    off: {
      count: 0,
      gongsu: 0
    }
  };
  const monthGroups = {}; // 'YYYY-MM' -> { days, gross }
  const byExpenseCat = {};
  EXPENSE_CATS.forEach(cat => {
    byExpenseCat[cat.key] = 0;
  });
  let totalExpense = 0;

  Object.entries(entries).forEach(([date, e]) => {
    if (date < start || date > end) return;
    if (e.expenses) {
      Object.entries(e.expenses).forEach(([key, amount]) => {
        if (!amount) return;
        if (byExpenseCat[key] == null) byExpenseCat[key] = 0;
        byExpenseCat[key] += amount;
        totalExpense += amount;
      });
    }
    const g = e.gongsu || 0;
    if (g <= 0) return;
    totalAllowance += e.allowance || 0;
    const unitPrice = e.unitPrice != null ? e.unitPrice : defaultUnitPrice;
    const grossDay = g * unitPrice;
    totalGross += grossDay;
    totalIncomeTax += taxMode === "freelance33" ? freelanceIncomeTax(grossDay) : dailyIncomeTax(grossDay);
    const t = typeOf(g);
    byType[t].count += 1;
    byType[t].gongsu += g;
    const ym = date.slice(0, 7);
    if (!monthGroups[ym]) monthGroups[ym] = {
      days: 0,
      gross: 0
    };
    monthGroups[ym].days += 1;
    monthGroups[ym].gross += grossDay;
  });
  const localIncomeTax = Math.floor(totalIncomeTax * LOCAL_TAX_RATE);
  let pension = 0,
    health = 0,
    ltc = 0,
    employment = 0;
  if (taxMode !== "freelance33") {
    Object.entries(monthGroups).forEach(([ym, mg]) => {
      const hireDay = hireDayInMonth(hireDates, ym);
      const isRegionalMonth = hireDay != null && hireDay !== 1; // 1일 입사가 아니면 그 달은 지역가입자 취급, 사대보험 전부 스킵
      if (isRegionalMonth) return;
      employment += mg.gross * EMPLOYMENT_RATE;
      if (mg.days >= PENSION_HEALTH_MIN_DAYS) {
        pension += mg.gross * PENSION_RATE;
        const healthPart = mg.gross * HEALTH_RATE;
        health += healthPart;
        ltc += healthPart * LTC_RATE_OF_HEALTH;
      }
    });
  }
  pension = Math.floor(pension);
  health = Math.floor(health);
  ltc = Math.floor(ltc);
  employment = Math.floor(employment);
  const totalTax = totalIncomeTax + localIncomeTax;
  const totalInsurance = pension + health + ltc + employment;
  const netPay = totalGross - totalTax - totalInsurance + totalAllowance;
  return {
    totalGross,
    totalIncomeTax,
    localIncomeTax,
    pension,
    health,
    ltc,
    employment,
    totalTax,
    totalInsurance,
    totalAllowance,
    netPay,
    byType,
    byExpenseCat,
    totalExpense
  };
}

/* ---- 기록 내보내기·불러오기 (순수 함수 — 앱 쪽 불러오기도 같은 꼴을 읽는다) ---- */
const EXPORT_APP_ID = "eoga-gongsu-calendar";
const EXPORT_FORMAT = 1;
const ENTRY_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// 공수가 적힌 날 수 — 달력 아래 «총 N일»(monthStats.workDays · gongsu > 0 인 날)과 같은 뜻
function countEntryDays(entries) {
  if (!entries || typeof entries !== "object") return 0;
  let n = 0;
  Object.keys(entries).forEach(k => {
    const e = entries[k];
    if (e && typeof e === "object" && typeof e.gongsu === "number" && e.gongsu > 0) n += 1;
  });
  return n;
}
// entries 열쇠 가운데 날짜 꼴인 것의 가장 이른·늦은 날짜(없으면 null)
function entryDateRange(entries) {
  const keys = Object.keys(entries || {}).filter(k => ENTRY_DATE_RE.test(k)).sort();
  return {
    firstDate: keys.length ? keys[0] : null,
    lastDate: keys.length ? keys[keys.length - 1] : null
  };
}
const isPlainObj = v => !!v && typeof v === "object" && !Array.isArray(v);
// 불러온 숫자 칸: 유한한 숫자 → 그대로 · 숫자 꼴 문자열 → 숫자 · null → null(달력은 null 을 «없음»으로 읽는다) · 그 밖 → undefined(뺀다)
function importNumber(v) {
  if (v === null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && /^\s*-?(\d+(\.\d*)?|\.\d+)\s*$/.test(v)) {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}
// 하루 기록 하나를 고른다 — 얕은 사본(열쇠 순서 그대로) · 모르는 열쇠는 그대로 둔다
function cleanImportEntry(e) {
  const out = {};
  Object.keys(e).forEach(k => {
    const v = e[k];
    if (k === "gongsu" || k === "unitPrice" || k === "allowance") {
      const n = importNumber(v);
      if (n !== undefined) out[k] = n;
    } else if (k === "memo") {
      if (typeof v === "string" || v === null) out[k] = v;
      else if (typeof v === "number" && Number.isFinite(v)) out[k] = String(v);
    } else if (k === "expenses") {
      if (!isPlainObj(v)) return;
      const ex = {};
      Object.keys(v).forEach(ek => {
        const n = importNumber(v[ek]);
        if (n !== undefined) ex[ek] = n;
      });
      out[k] = ex;
    } else {
      out[k] = v;
    }
  });
  return out;
}
function buildExportText(state, nowIso) {
  return JSON.stringify({
    app: EXPORT_APP_ID,
    format: EXPORT_FORMAT,
    exportedAt: nowIso,
    source: "web-guest",
    data: state
  });
}
function readImportText(text) {
  const src = String(text == null ? "" : text).replace(/^\uFEFF/, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(src);
  } catch (_) {
    return { ok: false, reason: "not-json" };
  }
  let raw = parsed;
  let exportedAt = null;
  if (isPlainObj(parsed) && parsed.app === EXPORT_APP_ID) {
    if (Number(parsed.format) > EXPORT_FORMAT) return { ok: false, reason: "newer-format" };
    if (parsed.data !== undefined) {
      raw = parsed.data;
      exportedAt = typeof parsed.exportedAt === "string" ? parsed.exportedAt : null;
    }
  }
  if (!isPlainObj(raw) || !isPlainObj(raw.entries)) return { ok: false, reason: "not-calendar" };
  const entries = {};
  let dropped = 0;
  Object.keys(raw.entries).forEach(k => {
    const e = raw.entries[k];
    if (ENTRY_DATE_RE.test(k) && isPlainObj(e)) entries[k] = cleanImportEntry(e);
    else dropped += 1;
  });
  if (Object.keys(entries).length === 0) return { ok: false, reason: "empty" };
  // 열쇠 순서는 들어온 그대로 두고, 없는 기본 칸만 뒤에 채운다(멀쩡한 자료는 한 글자도 안 바뀌게)
  const defs = defaultState();
  const state = {};
  Object.keys(raw).forEach(k => {
    state[k] = raw[k];
  });
  Object.keys(defs).forEach(k => {
    if (!(k in state)) state[k] = defs[k];
  });
  state.entries = entries;
  // 달력이 그대로 믿고 쓰는 칸 — 꼴이 틀리면 그리다 멈추거나 그 상태가 저장돼 되풀이된다
  const up = importNumber(state.defaultUnitPrice);
  state.defaultUnitPrice = up === undefined || up === null ? defs.defaultUnitPrice : up;
  const al = importNumber(state.defaultAllowance);
  state.defaultAllowance = al === undefined || al === null ? defs.defaultAllowance : al;
  if (state.taxMode !== "worker" && state.taxMode !== "freelance33") state.taxMode = "worker";
  if (typeof state.theme !== "string") state.theme = defs.theme;
  state.hireDates = Array.isArray(state.hireDates) ? state.hireDates.filter(d => typeof d === "string" && ENTRY_DATE_RE.test(d)) : [];
  state.customChips = Array.isArray(state.customChips) ? state.customChips.filter(c => {
    if (typeof c === "number") return Number.isFinite(c);
    return isPlainObj(c) && typeof c.value === "number" && Number.isFinite(c.value) && (c.name == null || typeof c.name === "string");
  }) : [];
  const range = entryDateRange(entries);
  return {
    ok: true,
    state,
    days: countEntryDays(entries),
    firstDate: range.firstDate,
    lastDate: range.lastDate,
    exportedAt,
    dropped
  };
}
/* ---- 옛 웹(로그인)의 서버 기록 가져오기 — 겹창을 열 때만 SDK 를 싣는다 · 옛 서버에는 쓰지 않는다 ---- */
// 설정·App Check 키는 닫기 전 tools/shell/firebase-shell.js 그대로(공개 웹 설정)
const OLD_FB_SDK_BASE = "https://www.gstatic.com/firebasejs/10.12.2/firebase-";
const OLD_FB_CONFIG = {
  apiKey: "AIzaSyAIPHUtjoIEjVDmgMgXD3-Moq5oz--2_xY",
  authDomain: "healingcamp-51eb0.firebaseapp.com",
  projectId: "healingcamp-51eb0",
  storageBucket: "healingcamp-51eb0.firebasestorage.app",
  appId: "1:147368194254:web:bb087f46ff60f4db62e09f"
};
const OLD_FB_APPCHECK_KEY = "6LeODVMtAAAAANkeTWgPXGpHO168GqdwwMFQzh7J";
const OLD_FB_APP_NAME = "old-web";
let oldFirebasePromise = null;
function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("script load failed: " + src));
    document.head.appendChild(s);
  });
}
let oldAppCheckOn = false; // 앱 초기화와 따로 센다 — 앞에서 초기화만 되고 던졌어도 다음에 한 번은 켜지게
let oldLoginRunning = false; // fetchLoginCalendar 가 도는 중 — 겹친 호출은 서버를 부르지 않고 'busy'
function loadOldFirebase() {
  if (oldFirebasePromise) return oldFirebasePromise;
  oldFirebasePromise = (async () => {
    if (!window.firebase) await loadClassicScript(OLD_FB_SDK_BASE + "app-compat.js");
    if (!window.firebase.auth) await loadClassicScript(OLD_FB_SDK_BASE + "auth-compat.js");
    if (!window.firebase.firestore) await loadClassicScript(OLD_FB_SDK_BASE + "firestore-compat.js");
    if (!window.firebase.appCheck) await loadClassicScript(OLD_FB_SDK_BASE + "app-check-compat.js");
    const fb = window.firebase;
    let app = null;
    try {
      app = fb.app(OLD_FB_APP_NAME);
    } catch (_) {
      app = null;
    }
    if (!app) app = fb.initializeApp(OLD_FB_CONFIG, OLD_FB_APP_NAME);
    if (!oldAppCheckOn) {
      try {
        fb.appCheck(app).activate(new fb.appCheck.ReCaptchaV3Provider(OLD_FB_APPCHECK_KEY), true);
        oldAppCheckOn = true;
      } catch (_) { /* App Check 없이도 진행 */ }
    }
    const auth = fb.auth(app);
    // 로그인을 이 기기에 남기지 않는다(메모리에만) — 탭을 도중에 닫거나 로그아웃이 실패해도 남지 않게
    try {
      await auth.setPersistence(fb.auth.Auth.Persistence.NONE);
    } catch (_) { /* noop */ }
    return { firebase: fb, auth, db: fb.firestore(app) };
  })();
  // 싣기에 실패하면 다음에 겹창을 다시 열 때 처음부터 다시 해 본다
  oldFirebasePromise.catch(() => {
    oldFirebasePromise = null;
  });
  return oldFirebasePromise;
}
// 화면 없는 흐름: 로그인 → 내 달력 문서 읽기 → readImportText. 어느 길로 끝나든 로그아웃한다.
// 옛 서버에 쓰는 호출은 없다(가입한 적 없는 구글 계정을 지우는 user.delete() 하나만 예외).
async function fetchLoginCalendar(fb, how) {
  // 앞 흐름이 아직 돌면 서버를 부르지 않는다(앞 흐름의 로그아웃이 뒤 흐름을 끊지 않게) — 이 길은 로그아웃도 하지 않는다
  if (oldLoginRunning) return { ok: false, reason: "busy" };
  const F = fb.firebase;
  const auth = fb.auth;
  const db = fb.db;
  oldLoginRunning = true;
  try {
    let user = null;
    if (how && how.mode === "password") {
      const username = String(how.username == null ? "" : how.username).trim();
      const pw = String(how.password == null ? "" : how.password);
      if (!username) return { ok: false, reason: "no-username" };
      if (!/^\d{6}$/.test(pw)) return { ok: false, reason: "bad-format" };
      let found = null;
      try {
        const users = db.collection("tools_users");
        let snap = await users.where("username", "==", username).limit(1).get();
        if (snap.empty) snap = await users.where("name", "==", username).limit(1).get();
        if (!snap.empty) found = snap.docs[0].data();
      } catch (e) {
        return { ok: false, reason: e && e.code === "permission-denied" ? "denied" : "network" };
      }
      const email = found && (found.authEmail || found.email);
      if (!email) return { ok: false, reason: "bad-login" };
      try {
        const cred = await auth.signInWithEmailAndPassword(email, pw);
        user = cred && cred.user;
      } catch (e) {
        const code = e && e.code;
        return { ok: false, reason: code === "auth/network-request-failed" ? "network" : code === "auth/too-many-requests" ? "too-many" : "bad-login" };
      }
    } else if (how && how.mode === "google") {
      let cred;
      try {
        // await 앞에서 바로 부른다 — 사파리는 누른 직후가 아니면 팝업을 막는다
        cred = await auth.signInWithPopup(new F.auth.GoogleAuthProvider());
      } catch (e) {
        const code = e && e.code;
        if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return { ok: false, reason: "cancelled" };
        if (code === "auth/operation-not-supported-in-this-environment" || code === "auth/disallowed-useragent") return { ok: false, reason: "inapp" };
        if (code === "auth/popup-blocked") return { ok: false, reason: "popup-blocked" };
        if (code === "auth/account-exists-with-different-credential") return { ok: false, reason: "use-id" };
        if (code === "auth/too-many-requests") return { ok: false, reason: "too-many" };
        return { ok: false, reason: "google-failed" };
      }
      user = cred && cred.user;
      if (cred && cred.additionalUserInfo && cred.additionalUserInfo.isNewUser) {
        // 가입한 적 없는 구글 계정 — 방금 생긴 인증 계정만 지운다(사용자 문서는 만들지 않는다)
        try {
          await user.delete();
        } catch (_) { /* noop */ }
        return { ok: false, reason: "not-registered" };
      }
    } else {
      return { ok: false, reason: "bad-format" };
    }
    if (!user || !user.uid) return { ok: false, reason: "bad-login" };
    let doc;
    try {
      doc = await db.collection("gongsu_calendars").doc(user.uid).get();
    } catch (e) {
      return { ok: false, reason: e && e.code === "permission-denied" ? "denied" : "network" };
    }
    const d = doc && doc.exists ? doc.data() : null;
    if (!d || d.data == null) return { ok: false, reason: "no-calendar" };
    const result = readImportText(typeof d.data === "string" ? d.data : JSON.stringify(d.data));
    if (!result.ok) return { ok: false, reason: result.reason };
    return { ok: true, result };
  } finally {
    try {
      await auth.signOut();
    } catch (_) { /* noop */ }
    oldLoginRunning = false;
  }
}
// 불러오기(파일·글자)와 로그인 기록 가져오기가 함께 쓰는 적용 길의 글
const IMPORT_WORDS = {
  import: { done: "불러왔어요", notDone: "불러오지 않았어요", undone: "불러오기 전으로 되돌렸어요" },
  login: { done: "가져왔어요", notDone: "가져오지 않았어요", undone: "가져오기 전으로 되돌렸어요" }
};
function App() {
  const [state, setState] = useState(null);
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return {
      y: n.getFullYear(),
      m: n.getMonth()
    };
  });
  const [dayModal, setDayModal] = useState(null);
  const [showSummary, setShowSummary] = useState(false);
  const [showChipEdit, setShowChipEdit] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showTeam, setShowTeam] = useState(false);
  const [showBulkPrice, setShowBulkPrice] = useState(false);
  const [showMyStats, setShowMyStats] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showOldLogin, setShowOldLogin] = useState(false);
  const [toast, setToast] = useState(null);
  const [showNetPay, setShowNetPay] = useState(true);
  // 게스트 데이터소실 경고 배너 — 세션(탭)마다 다시 보이게, 완전히 끄진 않음
  const [showGuestNotice, setShowGuestNotice] = useState(() => !!window.gcIsGuest && !sessionStorage.getItem("gc_guest_notice_dismissed"));
  const dismissGuestNotice = () => {
    sessionStorage.setItem("gc_guest_notice_dismissed", "1");
    setShowGuestNotice(false);
  };
  // 입사일 미등록 안내 다이얼로그 — 상태 로드 직후 1회만 판단, 세션마다 다시 보이게(완전히 끄진 않음)
  const [showHireDateNudge, setShowHireDateNudge] = useState(false);
  const hireNudgeCheckedRef = useRef(false);
  const dismissHireDateNudge = () => {
    sessionStorage.setItem("gc_hiredate_nudge_dismissed", "1");
    setShowHireDateNudge(false);
  };
  const closeOverlay = () => history.back();
  useEffect(() => {
    const onPop = () => {
      setDayModal(null);
      setShowSummary(false);
      setShowChipEdit(false);
      setShowTeam(false);
      setShowMenu(false);
      setShowBulkPrice(false);
      setShowMyStats(false);
      setShowExport(false);
      setShowImport(false);
      setShowOldLogin(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const overlayKey = dayModal ? "day" : showMenu ? "menu" : showSummary ? "summary" : showChipEdit ? "settings" : showTeam ? "team" : showBulkPrice ? "bulkprice" : showMyStats ? "mystats" : showExport ? "export" : showImport ? "import" : showOldLogin ? "oldlogin" : null;
  const prevOverlayKey = useRef(null);
  useEffect(() => {
    const prev = prevOverlayKey.current;
    if (overlayKey && !prev) {
      history.pushState({
        gcOverlay: overlayKey
      }, "");
    } else if (overlayKey && prev && overlayKey !== prev) {
      history.replaceState({
        gcOverlay: overlayKey
      }, "");
    }
    prevOverlayKey.current = overlayKey;
  }, [overlayKey]);
  useEffect(() => {
    let alive = true;
    (async () => {
      let data = null;
      try {
        const res = await window.storage.get(STORE_KEY);
        if (res && res.value) data = JSON.parse(res.value);
      } catch (_) {
        data = null;
      }
      if (!alive) return;
      setState(data || defaultState());
    })();
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!state || hireNudgeCheckedRef.current) return;
    hireNudgeCheckedRef.current = true;
    if (state.taxMode === "worker" && (!state.hireDates || state.hireDates.length === 0) && !sessionStorage.getItem("gc_hiredate_nudge_dismissed")) {
      setShowHireDateNudge(true);
    }
  }, [state]);
  const saveTimer = useRef(null);
  useEffect(() => {
    if (!state) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      window.storage.set(STORE_KEY, JSON.stringify(state)).catch(() => {});
    }, 500);
    return () => clearTimeout(saveTimer.current);
  }, [state]);
  useEffect(() => {
    document.documentElement.setAttribute("data-gg-theme", (state && state.theme) || "cream");
  }, [state && state.theme]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);
  const undoImportRef = useRef(null);
  // 불러오기 — ① 지금 기록을 따로 떠 둔다(최근 셋만 남김) ② 본 열쇠에 바로 쓴다 ③ 화면을 바꾼다.
  // ①·② 가 실패하면 멈추고 { ok: false, message } 를 돌려준다(겹창이 그 글을 띄운다).
  const applyImport = async (result, kind) => {
    const W = IMPORT_WORDS[kind] || IMPORT_WORDS.import;
    const backupPrefix = STORE_KEY + ":before-import-";
    try {
      await window.storage.set(backupPrefix + Date.now(), JSON.stringify(state));
    } catch (_) {
      return { ok: false, message: `지금 기록을 떠 두지 못해서 ${W.notDone}. 먼저 «기록 내보내기» 로 받아 둔 뒤 다시 해 주세요.` };
    }
    try {
      const lsPrefix = "gc_guest_" + backupPrefix;
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(lsPrefix) === 0) keys.push(k);
      }
      keys.sort((a, b) => Number(a.slice(lsPrefix.length)) - Number(b.slice(lsPrefix.length)));
      keys.slice(0, Math.max(0, keys.length - 3)).forEach(k => localStorage.removeItem(k));
    } catch (_) { /* noop */ }
    try {
      await window.storage.set(STORE_KEY, JSON.stringify(result.state));
    } catch (_) {
      return { ok: false, message: `저장하지 못해서 ${W.notDone}.` };
    }
    undoImportRef.current = { prev: state, kind };
    setState(result.state);
    closeOverlay();
    setToast({ text: `기록 ${result.days}일을 ${W.done}`, undo: true });
    return { ok: true };
  };
  // 알림 띠의 «되돌리기» — 불러오기 직전 상태로 돌리고 본 열쇠에도 바로 쓴다
  const undoImport = () => {
    const held = undoImportRef.current;
    if (!held) return;
    undoImportRef.current = null;
    const prev = held.prev;
    const W = IMPORT_WORDS[held.kind] || IMPORT_WORDS.import;
    setState(prev);
    try {
      Promise.resolve(window.storage.set(STORE_KEY, JSON.stringify(prev))).catch(() => {});
    } catch (_) { /* 0.5초 저장 effect 가 한 번 더 쓴다 */ }
    setToast({ text: W.undone });
  };
  const grid = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursor]);
  const monthStats = useMemo(() => {
    if (!state) return null;
    const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
    let gongsu = 0,
      pay = 0,
      workDays = 0;
    const byType = {
      day: {
        count: 0,
        gongsu: 0
      },
      extended: {
        count: 0,
        gongsu: 0
      },
      night: {
        count: 0,
        gongsu: 0
      },
      early: {
        count: 0,
        gongsu: 0
      },
      off: {
        count: 0,
        gongsu: 0
      }
    };
    // 커스텀 칩별 이번 달 집계 (칩 id -> { count: 사용 일수, gongsu: 공수 합계 })
    const byChip = {};
    (state.customChips || []).forEach(c => {
      byChip[chipId(c)] = {
        count: 0,
        gongsu: 0
      };
    });
    for (let d = 1; d <= daysInMonth; d++) {
      const e = state.entries[dateStr(cursor.y, cursor.m, d)];
      if (!e) continue;
      const g = e.gongsu || 0;
      if (g > 0) {
        gongsu += g;
        pay += g * (e.unitPrice == null ? state.defaultUnitPrice : e.unitPrice);
        byType[typeOf(g)].count += 1;
        byType[typeOf(g)].gongsu += g;
        workDays += 1;
        const chip = (state.customChips || []).find(c => chipValue(c) === g);
        if (chip) {
          byChip[chipId(chip)].count += 1;
          byChip[chipId(chip)].gongsu += g;
        }
      } else {
        byType.off.count += 1;
      }
    }
    const start = dateStr(cursor.y, cursor.m, 1);
    const end = dateStr(cursor.y, cursor.m, daysInMonth);
    const netPay = computeSummary(state.entries, start, end, state.defaultUnitPrice, state.taxMode, state.hireDates).netPay;
    const ym = `${cursor.y}-${pad(cursor.m + 1)}`;
    const hireDay = hireDayInMonth(state.hireDates, ym);
    const isRegionalMonth = hireDay != null && hireDay !== 1;
    return {
      gongsu,
      isRegionalMonth,
      pay,
      netPay,
      byType,
      byChip,
      workDays
    };
  }, [state, cursor]);
  const saveEntry = (date, patch) => {
    setState(prev => {
      const entries = {
        ...prev.entries
      };
      const cur = entries[date] || {
        gongsu: 0,
        unitPrice: prev.defaultUnitPrice,
        allowance: prev.defaultAllowance || 0,
        memo: "",
        expenses: {}
      };
      entries[date] = {
        ...cur,
        ...patch
      };
      return {
        ...prev,
        entries
      };
    });
  };
  const deleteEntry = date => {
    setState(prev => {
      const entries = {
        ...prev.entries
      };
      delete entries[date];
      return {
        ...prev,
        entries
      };
    });
  };
  const saveCustomChips = chips => setState(prev => ({
    ...prev,
    customChips: chips
  }));
  const saveDefaultPrice = p => setState(prev => ({
    ...prev,
    defaultUnitPrice: p
  }));
  const saveDefaultAllowance = a => setState(prev => ({
    ...prev,
    defaultAllowance: a
  }));
  const saveTaxMode = m => setState(prev => ({
    ...prev,
    taxMode: m
  }));
  const saveHireDates = dates => setState(prev => ({
    ...prev,
    hireDates: dates
  }));
  const saveTheme = t => setState(prev => ({
    ...prev,
    theme: t
  }));
  const bulkUpdatePrice = (start, end, newPrice) => {
    const targetDates = Object.keys(state.entries).filter(date => date >= start && date <= end && state.entries[date].gongsu > 0);
    setState(prev => {
      const entries = { ...prev.entries };
      targetDates.forEach(date => {
        if (!entries[date]) return;
        entries[date] = { ...entries[date], unitPrice: newPrice };
      });
      return { ...prev, entries };
    });
    return targetDates.length;
  };
  // 선택한 날짜부터 그 달 말일까지, 주말/공휴일을 제외한 날에 같은 공수·단가를 채운다
  const fillToMonthEnd = (date, patch) => {
    const [y, m, startD] = date.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const targetDates = [];
    for (let d = startD; d <= lastDay; d++) {
      const ds = dateStr(y, m - 1, d);
      if (isWorkableDay(ds)) targetDates.push(ds);
    }
    setState(prev => {
      const entries = { ...prev.entries };
      targetDates.forEach(ds => {
        const cur = entries[ds] || {
          gongsu: 0,
          unitPrice: prev.defaultUnitPrice,
          allowance: prev.defaultAllowance || 0,
          memo: "",
          expenses: {}
        };
        entries[ds] = { ...cur, gongsu: patch.gongsu, unitPrice: patch.unitPrice };
      });
      return { ...prev, entries };
    });
    return targetDates.length;
  };
  const moveMonth = delta => setCursor(c => {
    const d = new Date(c.y, c.m + delta, 1);
    return {
      y: d.getFullYear(),
      m: d.getMonth()
    };
  });
  const goToday = () => {
    const n = new Date();
    setCursor({
      y: n.getFullYear(),
      m: n.getMonth()
    });
  };
  const todayStr = (() => {
    const n = new Date();
    return dateStr(n.getFullYear(), n.getMonth(), n.getDate());
  })();
  if (!state) {
    return React.createElement("div", {
      className: "gg-root gg-loading"
    }, React.createElement("div", null, React.createElement("div", {
      className: "gg-loading-title"
    }, "Feeder"), React.createElement("div", {
      className: "gg-loading-sub"
    }, "불러오는 중…")));
  }
  return React.createElement("div", {
    className: "gg-root"
  }, React.createElement("header", {
    className: "gg-top"
  }, React.createElement("button", {
    className: "gg-icon gg-icon-text gg-brand-btn",
    onClick: () => { location.href = "/tools/"; }
  }, "Feeder"), React.createElement("div", {
    className: "gg-monthnav"
  }, React.createElement("button", {
    className: "gg-navbtn",
    onClick: () => moveMonth(-1),
    "aria-label": "이전 달"
  }, "‹"), React.createElement("div", {
    className: "gg-monthlabel"
  }, React.createElement("span", {
    className: "gg-year"
  }, cursor.y), React.createElement("strong", null, cursor.m + 1 + "월")), React.createElement("button", {
    className: "gg-navbtn",
    onClick: () => moveMonth(1),
    "aria-label": "다음 달"
  }, "›")), React.createElement("button", {
    className: "gg-icon",
    onClick: () => setShowMenu(true),
    "aria-label": "메뉴"
  }, "☰")), React.createElement("div", {
    className: "gg-todaybar"
  }, React.createElement("button", {
    className: "gg-todaybtn",
    onClick: goToday
  }, "Today"), React.createElement("button", {
    className: "gg-icon gg-icon-text",
    onClick: () => setShowSummary(true)
  }, "명세서")), showGuestNotice && React.createElement("div", {
    className: "gg-guestnotice"
  }, React.createElement("span", null, "웹판은 문을 닫았어요", React.createElement("br"), "기록은 이 브라우저에만 남아 있어요"), React.createElement("div", {
    className: "gg-guestnotice-actions"
  }, React.createElement("button", {
    className: "gg-guestnotice-login",
    onClick: () => { location.href = "/eoga/"; }
  }, "어가 앱 보기"), React.createElement("button", {
    className: "gg-guestnotice-close",
    onClick: dismissGuestNotice,
    "aria-label": "닫기"
  }, "✕"))), React.createElement("main", {
    className: "gg-main"
  }, React.createElement("div", {
    className: "gg-weekrow"
  }, WEEKDAYS.map((w, i) => React.createElement("div", {
    key: w,
    className: "gg-weekday",
    style: i === 0 ? { color: C.sun } : i === 6 ? { color: C.sat } : undefined
  }, w))), React.createElement("div", {
    className: "gg-grid"
  }, grid.map((d, idx) => {
    if (d === null) return React.createElement("div", {
      key: idx,
      className: "gg-cell gg-empty"
    });
    const ds = dateStr(cursor.y, cursor.m, d);
    const e = state.entries[ds];
    const wd = idx % 7;
    const isToday = ds === todayStr;
    const isTeamRest = !!(window.gcTeamRestDays && window.gcTeamRestDays[ds]);
    const workedOnRestDay = isTeamRest && e && e.gongsu > 0;
    const isHoliday = KR_HOLIDAYS.has(ds);
    const dayColor = isTeamRest ? C.teamRest : (wd === 0 || isHoliday ? C.sun : wd === 6 ? C.sat : undefined);
    const type = e ? typeOf(e.gongsu || 0) : null;
    const showLabel = workedOnRestDay || (!isTeamRest && type) || isTeamRest;
    const labelColor = workedOnRestDay ? TYPE_META[type].color : (isTeamRest ? C.teamRest : (type ? TYPE_META[type].color : undefined));
    const labelText = workedOnRestDay ? fmtG(e.gongsu) : (isTeamRest ? "휴무" : (type === "off" ? "휴무" : type ? fmtG(e.gongsu) : null));
    return React.createElement("button", {
      key: idx,
      className: "gg-cell" + (isToday ? " is-today" : ""),
      onClick: () => setDayModal({
        date: ds
      })
    }, React.createElement("span", {
      className: "gg-daynum",
      style: {
        color: dayColor
      }
    }, d), showLabel && React.createElement("span", {
      className: "gg-gongsu",
      style: {
        color: labelColor
      }
    }, labelText), React.createElement("span", {
      className: "gg-marks"
    }, e && e.memo && React.createElement("span", {
      className: "gg-mark gg-mark-memo"
    }), e && Object.values(e.expenses || {}).some(v => v > 0) && React.createElement("span", {
      className: "gg-mark gg-mark-exp"
    })));
  })), monthStats && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "gg-summary"
  }, React.createElement("div", {
    className: "gg-sumitem gg-sumpay"
  }, React.createElement("span", {
    className: "gg-sumpay-label"
  }, React.createElement("span", {
    className: "gg-sumpay-labeltext"
  }, "이 달 예상 급여"), React.createElement("div", {
    className: "gg-taxswitch",
    onClick: e => e.stopPropagation()
  }, React.createElement("button", {
    className: "gg-taxswitch-opt" + (showNetPay ? " is-active" : ""),
    onClick: () => setShowNetPay(true)
  }, "세후"), React.createElement("button", {
    className: "gg-taxswitch-opt" + (showNetPay ? "" : " is-active"),
    onClick: () => setShowNetPay(false)
  }, "세전"))), React.createElement("div", {
    className: "gg-sumpay-amountrow"
  }, React.createElement("strong", null, won(showNetPay ? monthStats.netPay : monthStats.pay)), state.taxMode === "worker" && monthStats.isRegionalMonth && React.createElement("span", {
    className: "gg-regional-badge"
  }, "4대보험 제외"))), React.createElement("div", {
    className: "gg-sumitem"
  }, React.createElement("span", null, "총 공수"), React.createElement("strong", null, fmtG(monthStats.gongsu)), React.createElement("span", {
    className: "gg-sumitem-sub"
  }, "총 ", monthStats.workDays, "일"))), React.createElement("div", {
    className: "gg-typerow"
  }, Object.entries(TYPE_META).map(([k, meta]) => React.createElement("div", {
    key: k,
    className: "gg-typechip"
  }, React.createElement("span", {
    className: "gg-typedot",
    style: {
      background: meta.color
    }
  }), React.createElement("span", {
    className: "gg-typelabel"
  }, meta.label), React.createElement("strong", null, monthStats.byType[k].count + "일"), k !== "off" && React.createElement("span", {
    style: {
      fontSize: "11px",
      fontWeight: 700,
      color: "var(--gg-ink-faint)"
    }
  }, "· " + fmtG(monthStats.byType[k].gongsu)))), state.customChips.filter(c => !isDefaultChip(chipValue(c))).map(chip => {
    const t = typeOf(chipValue(chip));
    const stat = monthStats.byChip[chipId(chip)] || {
      count: 0,
      gongsu: 0
    };
    return React.createElement("div", {
      key: chipId(chip),
      className: "gg-typechip"
    }, React.createElement("span", {
      className: "gg-typedot",
      style: {
        background: TYPE_META[t].color
      }
    }), React.createElement("span", {
      className: "gg-typelabel"
    }, chipLabel(chip)), React.createElement("strong", null, stat.count + "일"), React.createElement("span", {
      style: {
        fontSize: "11px",
        fontWeight: 700,
        color: "var(--gg-ink-faint)"
      }
    }, "· " + fmtG(stat.gongsu)));
  })))), dayModal && React.createElement(DayModal, {
    date: dayModal.date,
    entry: state.entries[dayModal.date],
    customChips: state.customChips,
    defaultUnitPrice: state.defaultUnitPrice,
    defaultAllowance: state.defaultAllowance,
    isTeamRestDay: !!(window.gcTeamRestDays && window.gcTeamRestDays[dayModal.date]),
    isAdmin: !!window.gcIsAdmin,
    onClose: closeOverlay,
    onSave: (patch, fillRest) => {
      if (fillRest) fillToMonthEnd(dayModal.date, patch);
      else saveEntry(dayModal.date, patch);
      closeOverlay();
    },
    onDelete: () => {
      deleteEntry(dayModal.date);
      closeOverlay();
    }
  }), showSummary && React.createElement(SummaryModal, {
    state,
    initialY: cursor.y,
    initialM: cursor.m,
    onClose: closeOverlay
  }), showChipEdit && React.createElement(SettingsModal, {
    customChips: state.customChips,
    defaultUnitPrice: state.defaultUnitPrice,
    defaultAllowance: state.defaultAllowance,
    taxMode: state.taxMode,
    theme: state.theme || "cream",
    hireDates: state.hireDates || [],
    onClose: closeOverlay,
    onSaveChips: saveCustomChips,
    onSavePrice: saveDefaultPrice,
    onSaveAllowance: saveDefaultAllowance,
    onSaveTaxMode: saveTaxMode,
    onSaveTheme: saveTheme,
    onSaveHireDates: saveHireDates
  }), showMenu && React.createElement(Sidebar, {
    onClose: closeOverlay,
    onSettings: () => {
      setShowMenu(false);
      setShowChipEdit(true);
    },
    onTeam: () => {
      setShowMenu(false);
      setShowTeam(true);
    },
    onBulkPrice: () => {
      setShowMenu(false);
      setShowBulkPrice(true);
    },
    onMyStats: () => {
      setShowMenu(false);
      setShowMyStats(true);
    },
    onExport: () => {
      setShowMenu(false);
      setShowExport(true);
    },
    onImport: () => {
      setShowMenu(false);
      setShowImport(true);
    },
    onOldLogin: () => {
      setShowMenu(false);
      setShowOldLogin(true);
    }
  }), showTeam && React.createElement(TeamModal, {
    onClose: closeOverlay
  }), showBulkPrice && React.createElement(BulkPriceModal, {
    entries: state.entries,
    initialY: cursor.y,
    initialM: cursor.m,
    defaultUnitPrice: state.defaultUnitPrice,
    onClose: closeOverlay,
    onApply: (start, end, price) => bulkUpdatePrice(start, end, price)
  }), showMyStats && React.createElement(MyStatsModal, {
    entries: state.entries,
    defaultUnitPrice: state.defaultUnitPrice,
    taxMode: state.taxMode,
    hireDates: state.hireDates,
    onClose: closeOverlay
  }), showExport && React.createElement(ExportModal, {
    state,
    onClose: closeOverlay
  }), showImport && React.createElement(ImportModal, {
    entries: state.entries,
    onClose: closeOverlay,
    onApply: applyImport
  }), showOldLogin && React.createElement(OldLoginModal, {
    entries: state.entries,
    onClose: closeOverlay,
    onApply: applyImport
  }), toast &&React.createElement("div", {
    className: "gg-toast",
    role: "status"
  }, React.createElement("span", null, toast.text), toast.undo && React.createElement("button", {
    className: "gg-toast-undo",
    onClick: undoImport
  }, "되돌리기")), showHireDateNudge && React.createElement("div", {
    className: "gg-dialog-overlay",
    onClick: dismissHireDateNudge
  }, React.createElement("div", {
    className: "gg-dialog",
    onClick: e => e.stopPropagation()
  }, React.createElement("h2", {
    className: "gg-dialog-title"
  }, "입사일을 등록해보세요"), React.createElement("p", {
    className: "gg-dialog-body"
  }, "입사일을 등록하면 1일 입사가 아닌 달의 4대보험을 급여 계산에서 자동으로 빼드려요."), React.createElement("div", {
    className: "gg-dialog-actions"
  }, React.createElement("button", {
    className: "gg-btn gg-btn-ghost",
    onClick: dismissHireDateNudge
  }, "나중에"), React.createElement("button", {
    className: "gg-btn gg-btn-primary",
    style: {
      background: "var(--gg-accent)"
    },
    onClick: () => {
      dismissHireDateNudge();
      setShowChipEdit(true);
    }
  }, "설정에서 등록하기")))));
}
function DayModal({
  date,
  entry,
  customChips,
  defaultUnitPrice,
  defaultAllowance,
  isTeamRestDay,
  isAdmin,
  onClose,
  onSave,
  onDelete
}) {
  const [tab, setTab] = useState("gongsu");
  const [gongsu, setGongsu] = useState(entry ? entry.gongsu : 0);
  const [unitPrice, setUnitPrice] = useState(entry && entry.unitPrice != null ? entry.unitPrice : defaultUnitPrice);
  const [allowance, setAllowance] = useState(entry && entry.allowance != null ? entry.allowance : (defaultAllowance || 0));
  const [memo, setMemo] = useState(entry && entry.memo || "");
  const [expenses, setExpenses] = useState(entry && entry.expenses || {});
  const [fillRest, setFillRest] = useState(false);
  const parts = date.split("-").map(Number);
  const y = parts[0],
    m = parts[1],
    d = parts[2];
  const wd = new Date(y, m - 1, d).getDay();
  const dateLabel = `${m}월 ${d}일 ${WEEKDAYS[wd]}요일`;
  const pay = gongsu * unitPrice;
  const type = typeOf(gongsu);
  const expenseTotal = Object.values(expenses).reduce((a, b) => a + (b || 0), 0);
  // 기본 칩과 값이 겹치는 커스텀 칩은 숨김 (기본 칩이 나중에 추가돼 겹치게 된 경우 대비)
  const allChips = useMemo(() => [...DEFAULT_CHIPS, ...customChips.filter(c => !isDefaultChip(chipValue(c)))].sort((a, b) => chipValue(a) - chipValue(b)), [customChips]);
  const restricted = isTeamRestDay && !isAdmin;
  if (restricted) {
    return React.createElement("div", {
      className: "gg-overlay",
      onClick: onClose
    }, React.createElement("div", {
      className: "gg-sheet gg-sheet-full",
      onClick: e => e.stopPropagation()
    }, React.createElement("div", {
      className: "gg-sheet-grip"
    }), React.createElement("div", {
      className: "gg-sheet-head"
    }, React.createElement("div", {
      className: "gg-sheet-date"
    }, dateLabel), React.createElement("button", {
      className: "gg-x",
      onClick: onClose,
      "aria-label": "닫기"
    }, "✕")), React.createElement("div", {
      className: "gg-teamrest-banner"
    }, "🏖️ 팀 전체 휴무"), React.createElement("div", {
      className: "gg-field"
    }, React.createElement("label", null, "기타경비"), React.createElement("input", {
      className: "gg-input gg-expenseinput",
      type: "number",
      inputMode: "numeric",
      placeholder: "0",
      value: expenses.etc || "",
      onChange: e => setExpenses(prev => ({
        ...prev,
        etc: Number(e.target.value) || 0
      }))
    })), React.createElement("div", {
      className: "gg-field"
    }, React.createElement("label", null, "메모"), React.createElement("textarea", {
      className: "gg-input",
      rows: 2,
      placeholder: "작업 내용, 현장 등",
      value: memo,
      onChange: e => setMemo(e.target.value)
    })), React.createElement("div", {
      className: "gg-sheet-actions"
    }, React.createElement("button", {
      className: "gg-btn gg-btn-primary",
      style: {
        background: "var(--gg-accent)"
      },
      onClick: () => onSave({
        memo: memo.trim(),
        expenses
      }, false)
    }, "저장"))));
  }
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet gg-sheet-full",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), React.createElement("div", {
    className: "gg-sheet-head"
  }, React.createElement("div", {
    className: "gg-sheet-date"
  }, dateLabel), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕")), React.createElement("div", {
    className: "gg-tabs"
  }, React.createElement("button", {
    className: "gg-tab" + (tab === "gongsu" ? " is-on" : ""),
    onClick: () => setTab("gongsu")
  }, "공수/메모"), React.createElement("button", {
    className: "gg-tab" + (tab === "expense" ? " is-on" : ""),
    onClick: () => setTab("expense")
  }, "기타 경비 ", expenseTotal > 0 && React.createElement("span", {
    className: "gg-tabbadge"
  }, won(expenseTotal)))), tab === "gongsu" ? React.createElement(React.Fragment, null, React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "공수단가"), React.createElement("div", {
    className: "gg-stepper"
  }, React.createElement("button", {
    onClick: () => setUnitPrice(v => Math.max(0, v - 10000))
  }, "−"), React.createElement("input", {
    className: "gg-stepval-price-input",
    type: "number",
    inputMode: "numeric",
    value: unitPrice,
    onChange: e => setUnitPrice(Math.max(0, Number(e.target.value) || 0))
  }), React.createElement("button", {
    onClick: () => setUnitPrice(v => v + 10000)
  }, "+"))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "일비 (비과세)"), React.createElement("div", {
    className: "gg-stepper"
  }, React.createElement("button", {
    onClick: () => setAllowance(v => Math.max(0, v - 10000))
  }, "−"), React.createElement("input", {
    className: "gg-stepval-price-input",
    type: "number",
    inputMode: "numeric",
    value: allowance,
    onChange: e => setAllowance(Math.max(0, Number(e.target.value) || 0))
  }), React.createElement("button", {
    onClick: () => setAllowance(v => v + 10000)
  }, "+"))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "공수", gongsu > 0 && React.createElement("span", {
    className: "gg-typebadge",
    style: {
      color: TYPE_META[type].color,
      borderColor: TYPE_META[type].color
    }
  }, TYPE_META[type].label)), React.createElement("div", {
    className: "gg-stepper"
  }, React.createElement("button", {
    onClick: () => setGongsu(v => Math.max(0, +(v - 0.25).toFixed(2)))
  }, "−"), React.createElement("span", {
    className: "gg-stepval"
  }, fmtG(gongsu)), React.createElement("button", {
    onClick: () => setGongsu(v => +(v + 0.25).toFixed(2))
  }, "+"), React.createElement("span", {
    className: "gg-steppay"
  }, "= " + won(pay))), React.createElement("div", {
    className: "gg-chips"
  }, React.createElement("button", {
    className: "gg-chip gg-chip-off" + (gongsu === 0 ? " is-on" : ""),
    style: gongsu === 0 ? {
      background: C.off,
      borderColor: C.off
    } : undefined,
    onClick: () => setGongsu(0)
  }, "휴무"), allChips.map(chip => {
    const g = chipValue(chip);
    const t = typeOf(g);
    const on = gongsu === g;
    return React.createElement("button", {
      key: chipId(chip),
      className: "gg-chip" + (on ? " is-on" : ""),
      style: on ? {
        background: TYPE_META[t].color,
        borderColor: TYPE_META[t].color
      } : {
        color: TYPE_META[t].color
      },
      onClick: () => setGongsu(g)
    }, chipLabel(chip));
  }))), React.createElement("label", {
    className: "gg-fillrest"
  }, React.createElement("input", {
    type: "checkbox",
    checked: fillRest,
    onChange: e => setFillRest(e.target.checked)
  }), "말일까지 채우기", React.createElement("span", {
    className: "gg-fillrest-hint"
  }, "주말·공휴일 제외")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "메모"), React.createElement("textarea", {
    className: "gg-input",
    rows: 2,
    placeholder: "작업 내용, 현장 등",
    value: memo,
    onChange: e => setMemo(e.target.value)
  }))) : React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "경비 항목"), React.createElement("div", {
    className: "gg-expenselist"
  }, EXPENSE_CATS.map(cat => React.createElement("div", {
    key: cat.key,
    className: "gg-expenserow"
  }, React.createElement("span", null, cat.label), React.createElement("input", {
    className: "gg-input gg-expenseinput",
    type: "number",
    inputMode: "numeric",
    placeholder: "0",
    value: expenses[cat.key] || "",
    onChange: e => setExpenses(prev => ({
      ...prev,
      [cat.key]: Number(e.target.value) || 0
    }))
  })))), React.createElement("div", {
    className: "gg-expensetotal"
  }, React.createElement("span", null, "합계"), React.createElement("strong", null, won(expenseTotal)))), React.createElement("div", {
    className: "gg-sheet-actions"
  }, entry && React.createElement("button", {
    className: "gg-btn gg-btn-ghost",
    onClick: onDelete
  }, "삭제"), React.createElement("button", {
    className: "gg-btn gg-btn-primary",
    style: {
      background: "var(--gg-accent)"
    },
    onClick: () => onSave({
      gongsu,
      unitPrice,
      allowance,
      memo: memo.trim(),
      expenses
    }, fillRest)
  }, "저장"))));
}
function SummaryModal({
  state,
  initialY,
  initialM,
  onClose
}) {
  const monthStart = dateStr(initialY, initialM, 1);
  const monthEnd = dateStr(initialY, initialM, new Date(initialY, initialM + 1, 0).getDate());
  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(monthEnd);
  const [tab, setTab] = useState("pay");
  const r = useMemo(() => computeSummary(state.entries, start, end, state.defaultUnitPrice, state.taxMode, state.hireDates), [state, start, end]);
  const isFreelance = state.taxMode === "freelance33";
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet gg-sheet-tall",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), React.createElement("div", {
    className: "gg-sheet-head"
  }, React.createElement("div", {
    className: "gg-sheet-date"
  }, "기간별 요약"), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기간"), React.createElement("div", {
    className: "gg-daterange"
  }, React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: start,
    onChange: e => setStart(e.target.value)
  }), React.createElement("span", null, "~"), React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: end,
    onChange: e => setEnd(e.target.value)
  }))), React.createElement("div", {
    className: "gg-tabs"
  }, React.createElement("button", {
    className: "gg-tab" + (tab === "pay" ? " is-on" : ""),
    onClick: () => setTab("pay")
  }, "급여 요약"), React.createElement("button", {
    className: "gg-tab" + (tab === "expense" ? " is-on" : ""),
    onClick: () => setTab("expense")
  }, "기타 경비", r.totalExpense > 0 && React.createElement("span", {
    className: "gg-tabbadge"
  }, won(r.totalExpense)))), tab === "pay" ? React.createElement(React.Fragment, null, React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "총 지급액 (세전)"), React.createElement("div", {
    className: "gg-bigpay"
  }, won(r.totalGross))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "공제 내역"), React.createElement("div", {
    className: "gg-deductlist"
  }, React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, isFreelance ? "소득세 (3%)" : "소득세"), React.createElement("strong", null, won(r.totalIncomeTax))), React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, "지방소득세"), React.createElement("strong", null, won(r.localIncomeTax))), !isFreelance && React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, "국민연금"), React.createElement("strong", null, won(r.pension))), !isFreelance && React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, "건강보험"), React.createElement("strong", null, won(r.health))), !isFreelance && React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, "장기요양보험"), React.createElement("strong", null, won(r.ltc))), !isFreelance && React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, "고용보험"), React.createElement("strong", null, won(r.employment)))), React.createElement("div", {
    className: "gg-deducttotal"
  }, React.createElement("span", null, "공제 합계"), React.createElement("strong", null, won(r.totalTax + r.totalInsurance)))), r.totalAllowance > 0 && React.createElement("div", {
    className: "gg-field"
  }, React.createElement("div", {
    className: "gg-deductrow"
  }, React.createElement("span", null, "일비 (비과세)"), React.createElement("strong", null, "+" + won(r.totalAllowance)))), React.createElement("div", {
    className: "gg-netpaybox"
  }, React.createElement("span", null, "실수령액"), React.createElement("strong", null, won(r.netPay))), React.createElement("p", {
    className: "gg-hint"
  }, isFreelance ? "3.3% 사업소득 원천징수 기준(소득세 3%+지방소득세 0.3%)이며 4대보험은 적용되지 않습니다. 참고용 추정치이니 실제 금액은 다를 수 있습니다." : "국민연금·건강보험은 해당 월에 8일 이상 근무해야 적용됩니다. 세금·보험료는 참고용 추정치이며 실제 금액은 다를 수 있습니다.")) : React.createElement(React.Fragment, null, React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기타경비 내역"), React.createElement("div", {
    className: "gg-receipt"
  }, r.totalExpense > 0 ? React.createElement(React.Fragment, null, EXPENSE_CATS.filter(cat => r.byExpenseCat[cat.key] > 0).map(cat => React.createElement("div", {
    key: cat.key,
    className: "gg-receipt-row"
  }, React.createElement("span", null, cat.label), React.createElement("strong", null, won(r.byExpenseCat[cat.key])))), React.createElement("div", {
    className: "gg-receipt-divider"
  }), React.createElement("div", {
    className: "gg-receipt-total"
  }, React.createElement("span", null, "경비 합계"), React.createElement("strong", null, won(r.totalExpense)))) : React.createElement("div", {
    className: "gg-receipt-empty"
  }, "이 기간에 등록된 기타경비가 없습니다"))), r.totalExpense > 0 && React.createElement("div", {
    className: "gg-field"
  }, React.createElement("div", {
    className: "gg-receipt gg-receipt-final"
  }, React.createElement("div", {
    className: "gg-receipt-row"
  }, React.createElement("span", null, "실수령액"), React.createElement("strong", null, won(r.netPay))), React.createElement("div", {
    className: "gg-receipt-row"
  }, React.createElement("span", null, "- 기타경비"), React.createElement("strong", null, won(r.totalExpense))), React.createElement("div", {
    className: "gg-receipt-divider"
  }), React.createElement("div", {
    className: "gg-receipt-total"
  }, React.createElement("span", null, "차감 후 금액"), React.createElement("strong", null, won(r.netPay - r.totalExpense))))), React.createElement("p", {
    className: "gg-hint"
  }, "기타경비는 실수령액 계산에는 포함되지 않은 참고용 정보입니다. 위 차감 후 금액은 실수령액에서 기타경비를 단순히 뺀 참고용 수치일 뿐, 실제 정산액은 아닙니다."))));
}
function SettingsModal({
  customChips,
  defaultUnitPrice,
  defaultAllowance,
  taxMode: taxModeProp,
  theme,
  hireDates: hireDatesProp,
  onClose,
  onSaveChips,
  onSavePrice,
  onSaveAllowance,
  onSaveTaxMode,
  onSaveTheme,
  onSaveHireDates
}) {
  const [chips, setChips] = useState(customChips);
  const [price, setPrice] = useState(defaultUnitPrice);
  const [allowance, setAllowance] = useState(defaultAllowance || 0);
  const [taxMode, setTaxMode] = useState(taxModeProp || "worker");
  const [hireDates, setHireDates] = useState(hireDatesProp || []);
  const [newHireDate, setNewHireDate] = useState("");
  const [newChip, setNewChip] = useState("");
  const [newChipName, setNewChipName] = useState("");
  const addHireDate = () => {
    if (!newHireDate || hireDates.includes(newHireDate)) return;
    const next = [...hireDates, newHireDate].sort();
    setHireDates(next);
    onSaveHireDates(next);
    setNewHireDate("");
  };
  const removeHireDate = d => setHireDates(prev => {
    const next = prev.filter(x => x !== d);
    onSaveHireDates(next);
    return next;
  });
  const addChip = () => {
    const v = parseFloat(newChip);
    if (!v || v <= 0 || isDefaultChip(v) || chips.some(c => chipValue(c) === v)) return;
    const next = [...chips, {
      id: "c" + Date.now(),
      value: v,
      name: newChipName.trim() || null
    }].sort((a, b) => chipValue(a) - chipValue(b));
    setChips(next);
    onSaveChips(next);
    setNewChip("");
    setNewChipName("");
  };
  const removeChip = id => setChips(prev => {
    const next = prev.filter(c => chipId(c) !== id);
    onSaveChips(next);
    return next;
  });
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), React.createElement("div", {
    className: "gg-sheet-head"
  }, React.createElement("div", {
    className: "gg-sheet-date"
  }, "설정"), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기본 공수단가"), React.createElement("input", {
    className: "gg-input",
    type: "number",
    inputMode: "numeric",
    value: price,
    onChange: e => setPrice(Number(e.target.value) || 0)
  })), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기본 일비 (비과세)"), React.createElement("input", {
    className: "gg-input",
    type: "number",
    inputMode: "numeric",
    value: allowance,
    onChange: e => setAllowance(Number(e.target.value) || 0)
  }), React.createElement("p", {
    className: "gg-hint"
  }, "근무일 입력 시 자동으로 채워지는 기본값입니다. 날짜별로 개별 수정할 수 있어요.")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "정산 방식"), React.createElement("div", {
    className: "gg-taxmode"
  }, React.createElement("button", {
    type: "button",
    className: "gg-taxmode-btn" + (taxMode === "worker" ? " is-on" : ""),
    onClick: () => setTaxMode("worker")
  }, "일용근로 (4대보험)"), React.createElement("button", {
    type: "button",
    className: "gg-taxmode-btn" + (taxMode === "freelance33" ? " is-on" : ""),
    onClick: () => setTaxMode("freelance33")
  }, "3.3% 사업소득")), React.createElement("p", {
    className: "gg-hint"
  }, "3.3%는 팀장이 팀원에게 프리랜서(사업소득) 방식으로 직접 지급할 때만 선택하세요. 4대보험이 전부 빠지고 소득세 3%+지방소득세 0.3%만 적용됩니다.")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "입사일"), hireDates.length > 0 && React.createElement("div", {
    className: "gg-chipedit"
  }, hireDates.map(d => React.createElement("span", {
    key: d,
    className: "gg-chipedititem"
  }, d, React.createElement("button", {
    onClick: () => removeHireDate(d),
    "aria-label": d + " 삭제"
  }, "✕")))), React.createElement("div", {
    className: "gg-chipadd"
  }, React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: newHireDate,
    onChange: e => setNewHireDate(e.target.value)
  }), React.createElement("button", {
    className: "gg-btn gg-btn-ghost",
    onClick: addHireDate
  }, "추가")), React.createElement("p", {
    className: "gg-hint"
  }, "입사(재입사)한 날짜를 등록하세요. 1일이 아닌 날짜에 입사하면 그 달은 지역가입자로 분류되어 4대보험(국민연금·건강보험·장기요양·고용보험)이 전부 빠집니다.")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기본 칩 (고정, 수정 불가)"), React.createElement("div", {
    className: "gg-chipedit"
  }, DEFAULT_CHIPS.map(v => {
    const t = typeOf(v);
    return React.createElement("span", {
      key: v,
      className: "gg-chipedititem gg-chipedititem-locked",
      style: {
        color: TYPE_META[t].color,
        borderColor: TYPE_META[t].color
      }
    }, fmtG(v));
  }))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "커스텀 칩"), chips.length > 0 && React.createElement("div", {
    className: "gg-chipedit"
  }, chips.map(chip => {
    const v = chipValue(chip);
    const t = typeOf(v);
    const label = chipName(chip) ? chipName(chip) + " (" + fmtG(v) + ")" : fmtG(v);
    return React.createElement("span", {
      key: chipId(chip),
      className: "gg-chipedititem",
      style: {
        color: TYPE_META[t].color,
        borderColor: TYPE_META[t].color
      }
    }, label, React.createElement("button", {
      onClick: () => removeChip(chipId(chip)),
      "aria-label": label + " 삭제"
    }, "✕"));
  })), React.createElement("div", {
    className: "gg-chipadd"
  }, React.createElement("input", {
    className: "gg-input gg-chipadd-value",
    type: "number",
    step: "0.05",
    placeholder: "값 (예: 0.25)",
    value: newChip,
    onChange: e => setNewChip(e.target.value)
  }), React.createElement("input", {
    className: "gg-input",
    type: "text",
    placeholder: "이름 (선택)",
    value: newChipName,
    onChange: e => setNewChipName(e.target.value)
  }), React.createElement("button", {
    className: "gg-btn gg-btn-ghost",
    onClick: addChip
  }, "추가")), React.createElement("p", {
    className: "gg-hint"
  }, "1.0=주간 · 1.0~2.0 미만=연장 · 2.0 이상=야간 · 1.0 미만=조퇴 로 자동 분류됩니다")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "테마 색상"), React.createElement("div", {
    className: "gg-themeswatches"
  }, THEME_OPTIONS.map(t => React.createElement("button", {
    key: t.id,
    type: "button",
    className: "gg-themeswatch" + (theme === t.id ? " is-on" : ""),
    onClick: () => onSaveTheme(t.id)
  }, React.createElement("span", {
    className: "gg-themeswatch-dot",
    style: {
      background: t.swatch
    }
  }), React.createElement("span", null, t.label))))), React.createElement("div", {
    className: "gg-sheet-actions"
  }, React.createElement("button", {
    className: "gg-btn gg-btn-primary",
    style: {
      background: "var(--gg-accent)"
    },
    onClick: () => {
      onSaveChips(chips);
      onSavePrice(price);
      onSaveAllowance(allowance);
      onSaveTaxMode(taxMode);
      onSaveHireDates(hireDates);
      onClose();
    }
  }, "저장"))));
}
function Sidebar({
  onClose,
  onSettings,
  onTeam,
  onBulkPrice,
  onMyStats,
  onExport,
  onImport,
  onOldLogin
}) {
  return React.createElement("div", {
    className: "gg-overlay gg-sidesheet-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sidesheet",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sidesheet-head"
  }, React.createElement("button", {
    className: "gg-sidesheet-brand",
    onClick: () => { location.href = "/tools/"; }
  }, "Feeder"), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onSettings
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "⚙️"), React.createElement("span", null, "설정")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onMyStats
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "📊"), React.createElement("span", null, "나의 공수 현황")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onTeam
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "👥"), React.createElement("span", null, "공수 랭킹")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onBulkPrice
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "💰"), React.createElement("span", null, "단가 일괄변경")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onExport
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "📤"), React.createElement("span", null, "기록 내보내기")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onImport
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "📥"), React.createElement("span", null, "기록 불러오기")), React.createElement("button", {
    className: "gg-menuitem",
    onClick: onOldLogin
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, "🔑"), React.createElement("span", null, "로그인 기록 가져오기")), React.createElement("button", {
    className: "gg-menuitem",
    style: { marginTop: "auto" },
    onClick: () => { onClose(); if (window.gcIsGuest) { location.href = "/eoga/"; } else { gcLogout(); } }
  }, React.createElement("span", {
    className: "gg-menuitem-icon"
  }, window.gcIsGuest ? "📱" : "🚪"), React.createElement("span", null, window.gcIsGuest ? "어가 앱 보기" : "로그아웃"))));
}
function MyStatsModal({
  entries,
  defaultUnitPrice,
  taxMode,
  hireDates,
  onClose
}) {
  const months = useMemo(() => {
    const now = new Date();
    const list = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear(), m = d.getMonth();
      const start = dateStr(y, m, 1);
      const end = dateStr(y, m, new Date(y, m + 1, 0).getDate());
      let gongsu = 0;
      Object.entries(entries).forEach(([date, e]) => {
        if (date >= start && date <= end) gongsu += e.gongsu || 0;
      });
      const netPay = computeSummary(entries, start, end, defaultUnitPrice, taxMode, hireDates).netPay;
      list.push({ label: `${m + 1}월`, ym: `${y}-${String(m + 1).padStart(2, "0")}`, gongsu, netPay });
    }
    return list;
  }, [entries, defaultUnitPrice, taxMode, hireDates]);
  const workedMonths = months.filter(m => m.gongsu > 0);
  const avgGongsu = workedMonths.length ? workedMonths.reduce((a, m) => a + m.gongsu, 0) / workedMonths.length : 0;
  const thisMonth = months[months.length - 1];
  const maxVal = Math.max(1, ...months.map(m => m.gongsu));
  return React.createElement("div", {
    className: "gg-fullscreen"
  }, React.createElement("div", {
    className: "gg-fullscreen-head"
  }, React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕"), React.createElement("div", {
    className: "gg-fullscreen-title"
  }, "나의 공수 현황")), React.createElement("div", {
    className: "gg-fullscreen-body"
  }, React.createElement("div", {
    className: "gg-mystats-kpis"
  }, React.createElement("div", {
    className: "gg-mystats-kpi"
  }, React.createElement("span", null, "이번달 총공수"), React.createElement("strong", null, fmtG(thisMonth.gongsu))), React.createElement("div", {
    className: "gg-mystats-kpi"
  }, React.createElement("span", null, "최근 6개월 평균 공수"), React.createElement("strong", null, fmtG(avgGongsu))), React.createElement("div", {
    className: "gg-mystats-kpi"
  }, React.createElement("span", null, "이번달 예상 실수령액"), React.createElement("strong", null, won(thisMonth.netPay)))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "월별 공수"), React.createElement("div", {
    className: "gg-teamrank-list"
  }, months.every(m => m.gongsu === 0) ? React.createElement("div", {
    className: "gg-teamrank-empty"
  }, "최근 6개월간 입력된 공수가 없습니다.") : months.map(m => React.createElement("div", {
    key: m.ym,
    className: "gg-teamrank-row"
  }, React.createElement("div", {
    className: "gg-teamrank-top"
  }, React.createElement("span", {
    className: "gg-teamrank-name"
  }, m.label), React.createElement("span", {
    className: "gg-teamrank-value"
  }, fmtG(m.gongsu))), React.createElement("div", {
    className: "gg-teamrank-track"
  }, React.createElement("div", {
    className: "gg-teamrank-fill",
    style: {
      width: m.gongsu / maxVal * 100 + "%"
    }
  }))))))));
}
function BulkPriceModal({
  entries,
  initialY,
  initialM,
  defaultUnitPrice,
  onClose,
  onApply
}) {
  const monthStart = dateStr(initialY, initialM, 1);
  const monthEnd = dateStr(initialY, initialM, new Date(initialY, initialM + 1, 0).getDate());
  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(monthEnd);
  const [price, setPrice] = useState(defaultUnitPrice);
  const targetCount = useMemo(() => Object.keys(entries).filter(d => d >= start && d <= end && entries[d].gongsu > 0).length, [entries, start, end]);
  const apply = () => {
    if (!(price > 0)) return;
    if (targetCount === 0) {
      alert("선택한 기간에 공수가 입력된 날짜가 없습니다.");
      return;
    }
    if (!confirm(`${start} ~ ${end} 기간에 기록된 ${targetCount}일의 단가를 ${won(price)}으로 변경할까요?`)) return;
    onApply(start, end, price);
    onClose();
  };
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), React.createElement("div", {
    className: "gg-sheet-head"
  }, React.createElement("div", {
    className: "gg-sheet-date"
  }, "단가 일괄변경"), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕")), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기간"), React.createElement("div", {
    className: "gg-daterange"
  }, React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: start,
    onChange: e => setStart(e.target.value)
  }), React.createElement("span", null, "~"), React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: end,
    onChange: e => setEnd(e.target.value)
  }))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "새 단가"), React.createElement("div", {
    className: "gg-stepper"
  }, React.createElement("button", {
    onClick: () => setPrice(v => Math.max(0, v - 10000))
  }, "−"), React.createElement("input", {
    className: "gg-stepval-price-input",
    type: "number",
    inputMode: "numeric",
    value: price,
    onChange: e => setPrice(Math.max(0, Number(e.target.value) || 0))
  }), React.createElement("button", {
    onClick: () => setPrice(v => v + 10000)
  }, "+"))), React.createElement("p", {
    className: "gg-hint"
  }, `이 기간에 공수가 입력된 날짜 ${targetCount}일의 단가가 한번에 바뀝니다.`), React.createElement("div", {
    className: "gg-sheet-actions"
  }, React.createElement("button", {
    className: "gg-btn gg-btn-primary",
    style: {
      background: "var(--gg-accent)"
    },
    onClick: apply
  }, "적용"))));
}
const fmtKDay = ds => {
  const [y, m, d] = ds.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};
const fmtKMonth = ds => {
  const [y, m] = ds.split("-").map(Number);
  return `${y}년 ${m}월`;
};
function readFileAsText(file) {
  if (file && typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}
function ExportModal({
  state,
  onClose
}) {
  const [msg, setMsg] = useState(null);
  const [manualText, setManualText] = useState(null);
  const [busy, setBusy] = useState(false);
  const textRef = useRef(null);
  const days = countEntryDays(state.entries);
  const range = entryDateRange(state.entries);
  useEffect(() => {
    if (manualText && textRef.current) {
      textRef.current.focus();
      textRef.current.select();
    }
  }, [manualText]);
  const MSG_SAVED = "저장했어요. 파일은 잃어버리지 않는 곳에 둬 주세요.";
  const MSG_DOWNLOAD = "내려받기를 시작했어요. 파일이 안 보이면 «글자로 복사» 를 써 주세요.";
  const MSG_SAVE_FAIL = "파일로 저장하지 못했어요. «글자로 복사» 를 써 주세요.";
  const isKakao = /KAKAOTALK/i.test(navigator.userAgent || "");
  const makeText = () => buildExportText(state, new Date().toISOString());
  const saveFile = async () => {
    if (busy) return;
    setBusy(true);
    setManualText(null);
    const text = makeText();
    const n = new Date();
    const name = `어가_공수달력_${n.getFullYear()}${pad(n.getMonth() + 1)}${pad(n.getDate())}.json`;
    try {
      let file = null;
      try {
        file = new File([text], name, { type: "application/json" });
      } catch (_) {
        file = null;
      }
      let canShareFile = false;
      try {
        const coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
        canShareFile = !!(file && coarse && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
      } catch (_) {
        canShareFile = false;
      }
      if (canShareFile) {
        try {
          await navigator.share({ files: [file], title: "어가 공수달력 기록" });
          setMsg(MSG_SAVED);
          return;
        } catch (e) {
          if (e && e.name === "AbortError") return; // 사용자가 공유 창을 닫음
          // 그 밖의 실패 — 내려받기로 넘어가면 사용자 동작이 풀려 막힐 수 있다. 글자를 겹창에 보여 준다.
          setMsg(MSG_SAVE_FAIL);
          setManualText(text);
          return;
        }
      }
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg(MSG_DOWNLOAD);
    } catch (_) {
      setMsg(MSG_SAVE_FAIL);
    } finally {
      setBusy(false);
    }
  };
  const copyText = async () => {
    const text = makeText();
    setManualText(null);
    let done = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        done = true;
      }
    } catch (_) {
      done = false;
    }
    if (!done) {
      let ta = null;
      try {
        ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "0";
        ta.style.left = "0";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, text.length);
        done = document.execCommand("copy");
      } catch (_) {
        done = false;
      }
      if (ta) ta.remove();
    }
    if (done) {
      setMsg(`복사했어요(${text.length.toLocaleString("ko-KR")}자). 메모 앱에 붙여 둬 주세요. 카톡은 긴 글이 잘릴 수 있어요.`);
    } else {
      setManualText(text);
      setMsg("아래 글자를 길게 눌러 복사해 주세요");
    }
  };
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), React.createElement("div", {
    className: "gg-sheet-head"
  }, React.createElement("div", {
    className: "gg-sheet-date"
  }, "기록 내보내기"), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕")), React.createElement("p", {
    className: "gg-io-lead"
  }, "지금까지 적은 공수 기록을 파일 하나로 받아 둬요. 폰을 바꾸거나 브라우저 기록이 지워져도 이 파일로 되살릴 수 있어요."), React.createElement("div", {
    className: "gg-io-summary"
  }, range.firstDate ? `기록 ${days}일 · ${fmtKMonth(range.firstDate)} ~ ${fmtKMonth(range.lastDate)}` : "아직 적은 기록이 없어요"), isKakao && React.createElement("p", {
    className: "gg-io-warn"
  }, "카톡 안에서는 파일 저장이 안 될 수 있어요. «글자로 복사» 를 써 주세요."), msg && React.createElement("p", {
    className: "gg-io-msg",
    role: "status"
  }, msg), manualText && React.createElement("textarea", {
    ref: textRef,
    className: "gg-input gg-io-textarea gg-io-textarea-out",
    readOnly: true,
    rows: 5,
    value: manualText
  }), React.createElement("div", {
    className: "gg-sheet-actions"
  }, React.createElement("button", {
    className: isKakao ? "gg-btn gg-btn-primary" : "gg-btn gg-btn-ghost",
    style: isKakao ? {
      background: "var(--gg-accent)"
    } : undefined,
    onClick: copyText
  }, "글자로 복사"), React.createElement("button", {
    className: isKakao ? "gg-btn gg-btn-ghost" : "gg-btn gg-btn-primary",
    style: isKakao ? undefined : {
      background: "var(--gg-accent)"
    },
    disabled: busy,
    onClick: saveFile
  }, "파일로 저장"))));
}
function sheetHead(title, onClose) {
  return React.createElement("div", {
    className: "gg-sheet-head"
  }, React.createElement("div", {
    className: "gg-sheet-date"
  }, title), React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕"));
}
// 불러오기·로그인 기록 가져오기가 함께 쓰는 확인 걸음 — 적용은 부모의 applyImport 길
function ImportConfirm({
  result,
  entries,
  incomingLabel,
  warnText,
  applyLabel,
  failText,
  onCancel,
  onApply
}) {
  const [busy, setBusy] = useState(false);
  const [applyError, setApplyError] = useState(null);
  const rangeText = (days, first, last) => first ? `${days}일 · ${fmtKDay(first)} ~ ${fmtKDay(last)}` : `${days}일`;
  const curDays = countEntryDays(entries);
  const curRange = entryDateRange(entries);
  const exported = result.exportedAt ? new Date(result.exportedAt) : null;
  const exportedOk = exported && !isNaN(exported.getTime());
  return React.createElement(React.Fragment, null, React.createElement("div", {
    className: "gg-io-summary"
  }, React.createElement("div", null, incomingLabel + ": " + rangeText(result.days, result.firstDate, result.lastDate)), exportedOk && React.createElement("div", {
    className: "gg-io-sub"
  }, `내보낸 날: ${exported.getFullYear()}년 ${exported.getMonth() + 1}월 ${exported.getDate()}일`), React.createElement("div", {
    className: "gg-io-sub"
  }, "지금 기록: " + (curRange.firstDate ? rangeText(curDays, curRange.firstDate, curRange.lastDate) : "없음"))), React.createElement("p", {
    className: "gg-io-warn"
  }, warnText), React.createElement("div", {
    className: "gg-sheet-actions"
  }, React.createElement("button", {
    className: "gg-btn gg-btn-ghost",
    onClick: onCancel
  }, "취소"), React.createElement("button", {
    className: "gg-btn gg-btn-primary",
    style: {
      background: "var(--gg-accent)"
    },
    disabled: busy,
    onClick: async () => {
      if (busy) return;
      setBusy(true);
      setApplyError(null);
      let res = null;
      try {
        res = await onApply(result);
      } catch (_) {
        res = { ok: false, message: failText };
      }
      if (!res || !res.ok) {
        setBusy(false);
        setApplyError(res && res.message || failText);
      }
    }
  }, applyLabel)), applyError && React.createElement("p", {
    className: "gg-io-error",
    role: "alert"
  }, applyError));
}
const OLD_LOGIN_MESSAGES = {
  "no-username": "아이디를 적어 주세요.",
  "bad-format": "비밀번호는 숫자 6자리예요.",
  "bad-login": "아이디 또는 비밀번호가 맞지 않아요.",
  "no-calendar": "이 계정에는 저장된 공수 기록이 없어요.",
  "empty": "이 계정에는 저장된 공수 기록이 없어요.",
  "denied": "이 계정으로는 기록을 읽을 수 없어요.",
  "network": "연결하지 못했어요. 잠시 뒤 다시 해 주세요.",
  "inapp": "이 브라우저에서는 Google 로그인이 안 돼요. 사파리나 크롬으로 열어 주세요.",
  "not-registered": "이 Google 계정으로 가입한 기록이 없어요.",
  "google-failed": "Google 로그인에 실패했어요. 다시 해 주세요.",
  "busy": "앞의 확인이 끝나지 않았어요. 잠시 뒤 다시 해 주세요.",
  "too-many": "시도가 너무 많았어요. 잠시 뒤 다시 해 주세요.",
  "popup-blocked": "팝업이 막혔어요. 한 번 더 눌러 주세요.",
  "use-id": "아이디로 가입한 계정이에요. 아이디와 비밀번호로 가져와 주세요.",
  "not-json": "기록을 읽지 못했어요.",
  "not-calendar": "기록을 읽지 못했어요.",
  "newer-format": "기록을 읽지 못했어요."
};
// 예전에 로그인해서 쓰던 사람의 서버 기록을 이 브라우저로 한 번 가져온다 — 옛 서버는 읽기만 한다
function OldLoginModal({
  entries,
  onClose,
  onApply
}) {
  const [conn, setConn] = useState("connecting"); // connecting | ready | failed
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const fbRef = useRef(null);
  const isKakao = /KAKAOTALK/i.test(navigator.userAgent || "");
  useEffect(() => {
    let alive = true;
    loadOldFirebase().then(fb => {
      if (!alive) return;
      fbRef.current = fb;
      setConn("ready");
    }, () => {
      if (alive) setConn("failed");
    });
    return () => {
      alive = false;
    };
  }, []);
  const run = async how => {
    if (busy || conn !== "ready" || !fbRef.current) return;
    setBusy(true);
    setError(null);
    let r;
    try {
      r = await fetchLoginCalendar(fbRef.current, how);
    } catch (_) {
      r = { ok: false, reason: "network" };
    }
    setBusy(false);
    setPassword("");
    if (r.ok) {
      setResult(r.result);
    } else if (r.reason !== "cancelled") {
      setError(OLD_LOGIN_MESSAGES[r.reason] || OLD_LOGIN_MESSAGES.network);
    }
  };
  const blocked = busy || conn !== "ready";
  const statusText = conn === "connecting" ? "연결하는 중…" : busy ? "기록을 찾는 중…" : null;
  let body;
  if (result) {
    body = React.createElement(ImportConfirm, {
      result,
      entries,
      incomingLabel: "가져올 기록",
      warnText: "가져오면 지금 기록은 가져온 기록으로 바뀌어요.",
      applyLabel: "가져오기",
      failText: "저장하지 못해서 가져오지 않았어요.",
      onCancel: () => setResult(null),
      onApply: r => onApply(r, "login")
    });
  } else if (conn === "failed") {
    body = React.createElement("p", {
      className: "gg-io-error",
      role: "alert"
    }, "연결하지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.");
  } else {
    body = React.createElement(React.Fragment, null, React.createElement("p", {
      className: "gg-io-lead"
    }, "예전에 로그인해서 쓰던 공수 기록을 이 브라우저로 가져와요. 가져온 뒤에는 로그인 없이 이어서 쓸 수 있어요."), React.createElement("form", {
      onSubmit: e => {
        e.preventDefault();
        run({ mode: "password", username, password });
      }
    }, React.createElement("div", {
      className: "gg-field"
    }, React.createElement("label", null, "아이디"), React.createElement("input", {
      className: "gg-input gg-io-input",
      type: "text",
      name: "username",
      autoComplete: "username",
      autoCapitalize: "none",
      spellCheck: false,
      value: username,
      onChange: e => setUsername(e.target.value)
    })), React.createElement("div", {
      className: "gg-field"
    }, React.createElement("label", null, "비밀번호"), React.createElement("input", {
      className: "gg-input gg-io-input",
      type: "password",
      name: "password",
      inputMode: "numeric",
      maxLength: 6,
      placeholder: "숫자 6자리",
      autoComplete: "current-password",
      value: password,
      onChange: e => setPassword(e.target.value)
    })), React.createElement("div", {
      className: "gg-sheet-actions"
    }, React.createElement("button", {
      type: "submit",
      className: "gg-btn gg-btn-primary",
      style: {
        background: "var(--gg-accent)"
      },
      disabled: blocked
    }, "로그인하고 가져오기"))), React.createElement("div", {
      className: "gg-io-or"
    }, "또는"), isKakao ? React.createElement("p", {
      className: "gg-io-warn"
    }, "카톡 안에서는 Google 로그인이 안 돼요. 사파리나 크롬으로 열어 주세요.") : React.createElement("div", {
      className: "gg-sheet-actions"
    }, React.createElement("button", {
      type: "button",
      className: "gg-btn gg-btn-ghost gg-io-wide",
      disabled: blocked,
      onClick: () => run({ mode: "google" })
    }, "Google 계정으로 가져오기")), !isKakao && React.createElement("p", {
      className: "gg-hint gg-io-note"
    }, "Google 로 가입했던 분만 눌러 주세요. 아이디로 가입했다면 위의 아이디·비밀번호로 가져와 주세요."), statusText && React.createElement("p", {
      className: "gg-io-msg",
      role: "status"
    }, statusText), error && React.createElement("p", {
      className: "gg-io-error",
      role: "alert"
    }, error));
  }
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), sheetHead("로그인 기록 가져오기", onClose), body, React.createElement("p", {
    className: "gg-hint gg-io-recaptcha"
  }, "이 화면은 reCAPTCHA 로 보호되며 Google ", React.createElement("a", {
    href: "https://policies.google.com/privacy",
    target: "_blank",
    rel: "noopener"
  }, "개인정보처리방침"), "과 ", React.createElement("a", {
    href: "https://policies.google.com/terms",
    target: "_blank",
    rel: "noopener"
  }, "서비스 약관"), "이 적용돼요.")));
}
function ImportModal({
  entries,
  onClose,
  onApply
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);
  const ERR_NOT_CAL = "공수달력 기록이 아니에요. 내보내기로 받은 파일이나 글자인지 확인해 주세요.";
  const handleText = raw => {
    const r = readImportText(raw);
    if (r.ok) {
      setError(null);
      setResult(r);
    } else {
      setResult(null);
      setError(r.reason === "newer-format" ? "더 새 버전에서 내보낸 기록이라 여기서는 읽을 수 없어요." : r.reason === "empty" ? "이 파일에는 공수 기록이 없어요." : ERR_NOT_CAL);
    }
  };
  const onFile = async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = ""; // 같은 파일을 다시 골라도 읽히게
    if (!f) return;
    try {
      handleText(await readFileAsText(f));
    } catch (_) {
      setResult(null);
      setError(ERR_NOT_CAL);
    }
  };
  const head = sheetHead("기록 불러오기", onClose);
  let body;
  if (result) {
    body = React.createElement(ImportConfirm, {
      result,
      entries,
      incomingLabel: "불러올 기록",
      warnText: "불러오면 지금 기록은 불러온 기록으로 바뀌어요.",
      applyLabel: "불러오기",
      onCancel: () => setResult(null),
      failText: "저장하지 못해서 불러오지 않았어요.",
      onApply: r => onApply(r, "import")
    });
  } else {
    body = React.createElement(React.Fragment, null, React.createElement("p", {
      className: "gg-io-lead"
    }, "내보내기로 받아 둔 파일을 고르거나, 복사해 둔 글자를 붙여 넣어요."), React.createElement("input", {
      ref: fileRef,
      type: "file",
      style: {
        display: "none"
      },
      onChange: onFile
    }), React.createElement("div", {
      className: "gg-sheet-actions gg-io-gap"
    }, React.createElement("button", {
      className: "gg-btn gg-btn-primary",
      style: {
        background: "var(--gg-accent)"
      },
      onClick: () => fileRef.current && fileRef.current.click()
    }, "파일 고르기")), React.createElement("div", {
      className: "gg-field"
    }, React.createElement("textarea", {
      className: "gg-input gg-io-textarea",
      rows: 4,
      placeholder: "복사해 둔 글자를 여기에 붙여 넣어요",
      value: text,
      onChange: e => setText(e.target.value)
    })), React.createElement("div", {
      className: "gg-sheet-actions"
    }, React.createElement("button", {
      className: "gg-btn gg-btn-ghost gg-io-wide",
      onClick: () => handleText(text)
    }, "붙여 넣은 글자 읽기")), error && React.createElement("p", {
      className: "gg-io-error",
      role: "alert"
    }, error));
  }
  return React.createElement("div", {
    className: "gg-overlay",
    onClick: onClose
  }, React.createElement("div", {
    className: "gg-sheet",
    onClick: e => e.stopPropagation()
  }, React.createElement("div", {
    className: "gg-sheet-grip"
  }), head, body));
}
const RANK_MEDALS = ["🥇", "🥈", "🥉"];
function teamRangePreset(kind) {
  const now = new Date();
  if (kind === "lastMonth") {
    const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    const m = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    return [dateStr(y, m, 1), dateStr(y, m, new Date(y, m + 1, 0).getDate())];
  }
  if (kind === "all") return ["0001-01-01", "9999-12-31"];
  return [dateStr(now.getFullYear(), now.getMonth(), 1), dateStr(now.getFullYear(), now.getMonth(), new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())];
}
function TeamModal({
  onClose
}) {
  const [start, setStart] = useState(() => teamRangePreset("month")[0]);
  const [end, setEnd] = useState(() => teamRangePreset("month")[1]);
  const [members, setMembers] = useState(null);
  useEffect(() => {
    if (!window.gcMyTeamCode) { setMembers([]); return; }
    const unsub = window.colGongsuLeaderboard.where('teamCode', '==', window.gcMyTeamCode).onSnapshot(snap => {
      setMembers(snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })));
    }, () => setMembers([]));
    return unsub;
  }, []);
  const applyPreset = kind => {
    const [s, e] = teamRangePreset(kind);
    setStart(s);
    setEnd(e);
  };
  const ranked = useMemo(() => {
    if (!members) return [];
    const totals = members.map(m => {
      let sum = 0;
      Object.entries(m.gongsuByDate || {}).forEach(([date, g]) => {
        if (date >= start && date <= end) sum += g || 0;
      });
      return {
        id: m.id,
        name: m.name || "이름 없음",
        total: sum
      };
    });
    const sorted = totals.sort((a, b) => b.total - a.total);
    let rank = 0;
    sorted.forEach((m, i) => {
      if (i === 0 || m.total !== sorted[i - 1].total) rank += 1;
      m.rank = rank;
    });
    return sorted;
  }, [members, start, end]);
  const maxVal = Math.max(1, ...ranked.map(m => m.total));
  const groups = [];
  ranked.forEach(m => {
    const last = groups[groups.length - 1];
    if (last && last.rank === m.rank) {
      last.items.push(m);
    } else {
      groups.push({ rank: m.rank, total: m.total, items: [m] });
    }
  });
  const rows = window.gcIsGuest ? React.createElement("div", {
    className: "gg-teamrank-empty"
  }, "공수 랭킹은 어가 앱에서 볼 수 있어요") : members === null ? React.createElement("div", {
    className: "gg-teamrank-empty"
  }, "불러오는 중…") : ranked.length === 0 ? React.createElement("div", {
    className: "gg-teamrank-empty"
  }, "이 기간에 입력된 팀원 공수가 없습니다.") : groups.map(g => {
    const isMe = g.items.some(m => m.id === window.gcMyUid);
    return React.createElement("div", {
      key: g.rank,
      className: "gg-teamrank-row" + (isMe ? " gg-teamrank-row-me" : "")
    }, React.createElement("div", {
      className: "gg-teamrank-top"
    }, React.createElement("span", {
      className: "gg-teamrank-rank"
    }, RANK_MEDALS[g.rank - 1] || g.rank), React.createElement("span", {
      className: "gg-teamrank-name"
    }, g.items.map(m => m.name).join(", "), isMe && React.createElement("span", {
      className: "gg-teamrank-me-badge"
    }, "나")), React.createElement("span", {
      className: "gg-teamrank-value"
    }, fmtG(g.total))), React.createElement("div", {
      className: "gg-teamrank-track"
    }, React.createElement("div", {
      className: "gg-teamrank-fill",
      style: {
        width: g.total / maxVal * 100 + "%"
      }
    })));
  });
  return React.createElement("div", {
    className: "gg-fullscreen"
  }, React.createElement("div", {
    className: "gg-fullscreen-head"
  }, React.createElement("button", {
    className: "gg-x",
    onClick: onClose,
    "aria-label": "닫기"
  }, "✕"), React.createElement("div", {
    className: "gg-fullscreen-title"
  }, "공수 랭킹")), React.createElement("div", {
    className: "gg-fullscreen-body"
  }, React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "기간"), React.createElement("div", {
    className: "gg-teampresets"
  }, React.createElement("button", {
    className: "gg-teampreset-btn",
    onClick: () => applyPreset("month")
  }, "이번달"), React.createElement("button", {
    className: "gg-teampreset-btn",
    onClick: () => applyPreset("lastMonth")
  }, "지난달"), React.createElement("button", {
    className: "gg-teampreset-btn",
    onClick: () => applyPreset("all")
  }, "전체")), React.createElement("div", {
    className: "gg-daterange"
  }, React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: start,
    onChange: e => setStart(e.target.value)
  }), React.createElement("span", null, "~"), React.createElement("input", {
    className: "gg-input",
    type: "date",
    value: end,
    onChange: e => setEnd(e.target.value)
  }))), React.createElement("div", {
    className: "gg-field"
  }, React.createElement("label", null, "팀원 순위"), React.createElement("div", {
    className: "gg-teamrank-list"
  }, rows))));
}
export { App, buildExportText, readImportText, countEntryDays, fetchLoginCalendar };
