const { useState, useRef, useEffect, useMemo } = React;

// ---------- چندزبانه (فارسی / English / العربية / Türkçe / 中文) ----------
// متن‌های اپ به‌صورت فارسی نوشته شدن و tr("متن فارسی") معادل زبان انتخاب‌شده رو از جدول I18N_DICT برمی‌داره
// (جدول ترجمه‌ها توی فایل i18n/dict.js نگهداری می‌شه و موقع ساخت app.js اول فایل قرار می‌گیره).
// اگه ترجمه‌ای پیدا نشه، همون متن فارسی نشون داده می‌شه. تغییر زبان: ذخیره‌ی انتخاب و بارگذاری دوباره‌ی اپ.
const APP_LANGS = [
  { code: "fa", name: "فارسی", dir: "rtl", locale: "fa-IR" },
  { code: "en", name: "English", dir: "ltr", locale: "en-US" },
  { code: "ar", name: "العربية", dir: "rtl", locale: "ar-EG" },
  { code: "tr", name: "Türkçe", dir: "ltr", locale: "tr-TR" },
  { code: "zh", name: "中文", dir: "ltr", locale: "zh-CN" },
];
const LANG_STORAGE_KEY = "app-language";
function readStoredLang() {
  try {
    const v = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (APP_LANGS.some((l) => l.code === v)) return v;
  } catch {
    // حافظه در دسترس نیست؛ پیش‌فرض انگلیسی
  }
  return "en"; // زبان پیش‌فرض: انگلیسی (کاربری که زبان رو عوض کرده باشه، انتخاب خودش می‌مونه)
}
const APP_LANG = readStoredLang();
const APP_LANG_INFO = APP_LANGS.find((l) => l.code === APP_LANG);
const APP_DIR = APP_LANG_INFO.dir; // "rtl" برای فارسی و عربی، "ltr" برای بقیه
const NUM_LOCALE = APP_LANG_INFO.locale; // قالب اعداد و تاریخ (فارسی: تقویم شمسی)
const I18N_TABLE = (typeof I18N_DICT !== "undefined" && I18N_DICT[APP_LANG]) || null;

// ترجمه‌ی متن‌هایی که ادمین توی اپ نوشته/ویرایش کرده؛ سرور خودکار ترجمه‌شون می‌کنه (GET /translations/:lang)
const DYN_TABLE = {};
// همه‌ی رشته‌های یک آبجکت/آرایه رو (به‌جز آدرس‌ها) از DYN_TABLE ترجمه می‌کنه. ادمین همیشه متن اصلی رو می‌بینه تا موقع ویرایش، ترجمه ذخیره نشه.
function dynTr(v) {
  if (APP_LANG === "fa") return v;
  if (typeof v === "string") return tr(v);
  if (Array.isArray(v)) return v.map(dynTr);
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v)) o[k] = dynTr(v[k]);
    return o;
  }
  return v;
}

// ترجمه‌ی خودکار متن‌های ثابت داخل صفحه (برنامه‌های تمرینی، مسیر پیشرفت، علوم بوکس و...) برای زبان‌های غیرفارسی:
// هر متن فارسی که تو دیکشنری باشه موقع نمایش جایگزین می‌شه؛ داده‌ها و منطق برنامه دست نمی‌خورن.
const FA_RE = /[\u0600-\u06EF\u06FA-\u06FF]/; // حروف فارسی/عربی (بدون رقم)
const FA_DIGIT_RE = /[\u06F0-\u06F9\u0660-\u0669]/;
const domLatinDigits = (x) => x.replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
function domTr(str) {
  if (!str) return str;
  if (!FA_RE.test(str)) return FA_DIGIT_RE.test(str) ? domLatinDigits(str) : str;
  const t = str.trim();
  let out = Object.prototype.hasOwnProperty.call(I18N_TABLE, t) ? I18N_TABLE[t] : Object.prototype.hasOwnProperty.call(DYN_TABLE, t) ? DYN_TABLE[t] : null;
  if (out == null) {
    // قالب‌های شماره‌دار مثل «{1} از {2} جلسه» (رقم/اسم داخلش تغییر می‌کنه)
    if (!domTr.tpls) {
      domTr.tpls = Object.keys(I18N_TABLE).filter((k) => /\{\d\}/.test(k)).map((k) => {
        const esc = k.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d\}/g, "(.+?)");
        return { re: new RegExp("^" + esc + "$"), val: I18N_TABLE[k], idx: (k.match(/\{(\d)\}/g) || []).map((x) => Number(x[1])) };
      });
    }
    for (const tp of domTr.tpls) {
      const mm = t.match(tp.re);
      if (mm) {
        const vals = {};
        tp.idx.forEach((n, i) => { vals[n] = domTr(mm[i + 1]); });
        out = tp.val.replace(/\{(\d)\}/g, (_, n) => (vals[n] != null ? vals[n] : ""));
        break;
      }
    }
  }
  if (out == null) {
    // متن‌های چندبخشی که با « • » یا « | » یا « — » به هم وصل شدن: تک‌تک بخش‌ها ترجمه می‌شن
    const m = t.match(/\s+([•|—·\/])\s+/);
    if (m) {
      const parts = t.split(m[0]);
      const tp = parts.map((x) => (Object.prototype.hasOwnProperty.call(I18N_TABLE, x.trim()) ? I18N_TABLE[x.trim()] : x));
      if (tp.some((x, i) => x !== parts[i])) out = tp.join(m[0]);
    }
  }
  if (out == null) return domLatinDigits(str);
  const lead = str.match(/^\s*/)[0];
  const trail = str.match(/\s*$/)[0];
  return lead + domLatinDigits(out) + trail;
}
function installDomTranslator() {
  if (APP_LANG === "fa" || !I18N_TABLE || typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  const ATTRS = ["placeholder", "title", "aria-label", "alt"];
  const fixText = (n) => {
    const v = n.nodeValue;
    if (v && (FA_RE.test(v) || FA_DIGIT_RE.test(v))) {
      const r = domTr(v);
      if (r !== v) n.nodeValue = r;
    }
  };
  const fixAttrs = (el) => {
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && (FA_RE.test(v) || FA_DIGIT_RE.test(v))) {
        const r = domTr(v);
        if (r !== v) el.setAttribute(a, r);
      }
    }
  };
  const walk = (root) => {
    if (!root) return;
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1) return;
    const tag = root.tagName;
    if (tag === "SCRIPT" || tag === "STYLE") return;
    fixAttrs(root);
    const tw = document.createTreeWalker(root, 5 /* SHOW_ELEMENT | SHOW_TEXT */);
    let n = tw.nextNode();
    while (n) {
      if (n.nodeType === 3) fixText(n);
      else if (n.tagName !== "SCRIPT" && n.tagName !== "STYLE") fixAttrs(n);
      n = tw.nextNode();
    }
  };
  let queue = new Set();
  let raf = 0;
  const flush = () => {
    raf = 0;
    const items = queue;
    queue = new Set();
    items.forEach((x) => { if (x.isConnected !== false) walk(x); });
  };
  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "childList") m.addedNodes.forEach((n) => queue.add(n));
      else if (m.type === "characterData") queue.add(m.target);
      else if (m.type === "attributes") queue.add(m.target);
    }
    if (!raf && queue.size) raf = requestAnimationFrame(flush);
  });
  const start = () => {
    walk(document.body);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
}
installDomTranslator();

// ترجمه‌ی یک متن. جاهای خالی به شکل {name} نوشته می‌شن: tr("جلسه {n}", { n: 3 })
function tr(text, params) {
  let out = text;
  if (I18N_TABLE && Object.prototype.hasOwnProperty.call(I18N_TABLE, text)) out = I18N_TABLE[text];
  else if (APP_LANG !== "fa" && Object.prototype.hasOwnProperty.call(DYN_TABLE, text)) out = DYN_TABLE[text];
  if (params) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  return out;
}

// مثل tr، ولی مقدار جاهای خالی می‌تونه المنت React باشه (خروجی: آرایه‌ای از متن و المنت)
function trNode(text, params) {
  const out = tr(text);
  const parts = out.split(/(\{\w+\})/g);
  return parts.map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    if (m && params && m[1] in params) return React.createElement(React.Fragment, { key: i }, params[m[1]]);
    return part;
  });
}

function setAppLanguage(code) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, code);
  } catch {
    // نادیده گرفته می‌شه
  }
  window.location.reload();
}

if (typeof document !== "undefined") {
  document.documentElement.lang = APP_LANG;
  document.documentElement.dir = APP_DIR;
  if (APP_DIR === "ltr") {
    // کلاس‌هایی که جهتِ فیزیکی دارن برای زبان‌های چپ‌به‌راست برعکس می‌شن
    const st = document.createElement("style");
    st.textContent = 'html[dir="ltr"] .text-right{text-align:left}html[dir="ltr"] .mr-auto{margin-right:0;margin-left:auto}';
    document.head.appendChild(st);
  }
}

// ---- Design tokens ----
// Background: #0B0B0D (near-black canvas)
// Card: #17161A
// Accent Red: #D91E2B (ring-rope red)
// Accent Gold: #F3EEE6 (championship belt gold)
// Off-white text: #F3EEE6
// Muted gray text: #8A8790

const LOGO_SRC = "assets/logo.png";

const BADGE1_SRC = "assets/badge1.jpg";

const BADGE2_SRC = "assets/badge2.jpg";

const BADGE3_SRC = "assets/badge3.jpg";
const BADGE4_SRC = "assets/badge4.jpg";

const BADGE5_SRC = "assets/badge5.jpg";

const BADGE6_SRC = "assets/badge6.jpg";


// عکس‌های پس‌زمینه‌ی رینگ بوکس - کم‌رنگ و به‌عنوان تکسچر پشت صفحات استفاده می‌شن
const ARENA_BG_1 = "assets/arena-bg-1.jpg";

const ARENA_BG_2 = "assets/arena-bg-2.jpg";

const ARENA_BG_3 = "assets/arena-bg-3.jpg";

const ARENA_BG_4 = "assets/arena-bg-4.jpg";

const ARENA_BG_5 = "assets/arena-bg-5.jpg";

// بر اساس اسم صفحه، یکی از عکس‌های رینگ رو برای پس‌زمینه انتخاب می‌کنه - برای تنوع بین بخش‌های مختلف اپ
const HOME_BG_SRC = "assets/home-bg.jpg"; // پس‌زمینه‌ی قرمز-مشکی صفحه‌ی هوم
// صفحه‌هایی که توی هوم دکمه‌ی میانبر دارن، همون پس‌زمینه‌ی هوم رو دارن
const HOME_SHORTCUT_STEPS = ["drills", "programs", "journey", "timer", "boxsci", "shops"];
const usesHomeBg = (step) => step === "home" || HOME_SHORTCUT_STEPS.includes(step);
function getScreenBackground(step) {
  if (step === "splash" || step === "signup" || step === "otp") return ARENA_BG_1;
  if (step?.startsWith("curriculum-") || step === "lesson") return ARENA_BG_3;
  if (step === "subscription") return ARENA_BG_4;
  if (usesHomeBg(step)) return HOME_BG_SRC; // صفحه‌ی هوم: همان پس‌زمینه‌ی اختصاصی هوم (بالای صفحه هم همین عکس است)
  return ARENA_BG_5; // پروفایل، صفحات اطلاعاتی، پشتیبانی، پنل ادمین و بقیه
}
const SPLASH_LOGO_SRC = "assets/logo.png";

const GLOVES_SRC = "assets/gloves.jpg";
const WRAPS_SRC = "assets/wraps.jpg";
const HELMET_SRC = "assets/helmet.jpg";
const MOUTHGUARD_SRC = "assets/mouthguard.jpg";
const BAG_SRC = "assets/bag.jpg";
const ROPE_SRC = "assets/rope.jpg";
const BOOTS_SRC = "assets/boots.jpg";
const HEADBALL_SRC = "assets/headball.jpg";
const DUMBBELL_SRC = "assets/dumbbell.jpg";

const CHAPTER1_IMAGE_SRC = "assets/chapter1-image.jpg";

const CHAPTER2_IMAGE_SRC = "assets/chapter2-image.jpg";

const CHAPTER3_IMAGE_SRC = "assets/chapter3-image.jpg";
const CHAPTER4_IMAGE_SRC = "assets/chapter4-image.jpg";

const CHAPTER5_IMAGE_SRC = "assets/chapter6-image.jpg";

const CHAPTER6_IMAGE_SRC = "assets/chapter5-image.jpg";

const MEDAL_BRONZE_SRC = "assets/medal-bronze.png";
const MEDAL_SILVER_SRC = "assets/medal-silver.png";
const MEDAL_GOLD_SRC = "assets/medal-gold.png";

const FONT_LINK_ID = "boxing-app-fonts";

// ---------- تنظیمات اتصال به بک‌اند ----------
// بعد از دیپلوی کردن پوشه backend، آدرس سرورت رو اینجا بذار.
// مثال: "https://ringside-api.up.railway.app"
const API_BASE_URL = "https://api.naseri-group-iran.ir";

// تا وقتی آدرس بالا رو عوض نکردی، اپ در «حالت آزمایشی» کار می‌کنه:
// بدون نیاز به ایمیل/پیامک واقعی، هر ایمیل یا شماره + هر کد ۴ رقمی وارد اپ می‌شه
// تا بتونی همه‌ی بخش‌ها رو تست کنی. بعد از وصل کردن سرور واقعی، خودکار غیرفعال می‌شه.
const DEMO_MODE = API_BASE_URL.includes("YOUR_SERVER_URL");
const DEMO_ADMIN_IDENTIFIERS = ["yazdannaseri98@gmail.com", "yazdannaseri76@gmail.com"];

// ---------- وضعیت اینترنت ----------
// هرجا اینترنت قطع یا ضعیف باشه (ورود، جابه‌جایی بین صفحه‌ها، پخش ویدیو، پرداخت، پشتیبانی و...)
// همین‌جا تشخیص داده می‌شه و یه نوار هشدار بالای صفحه نشون می‌ده: «اینترنت دستگاه را چک کنید».
// وقتی اینترنت برگرده، نوار خودش جمع می‌شه و اطلاعات صفحه دوباره از سرور گرفته می‌شه.
const NETWORK_OFFLINE_MESSAGE = tr("اینترنت دستگاه را چک کنید");
const NETWORK_WEAK_MESSAGE = tr("اینترنت ضعیف است؛ دوباره امتحان کنید");
// سرور ایرانیه و با فیلترشکن (آی‌پی خارجی) ممکنه جواب نده یا صفحه‌ی بلاک بده؛ کاربر باید بدونه مشکل از فیلترشکنه
const NETWORK_VPN_HINT = tr("اگه فیلترشکن روشنه، خاموشش کن");
const NETWORK_BLOCKED_MESSAGE = tr("فیلترشکن را خاموش کنید");
const NETWORK_BLOCKED_DETAIL = tr("ارتباط با سرور برقرار نشد؛ فیلترشکن را خاموش کنید و دوباره امتحان کنید");
const NETWORK_OFFLINE_ERROR = `${NETWORK_OFFLINE_MESSAGE}${tr("؛ ")}${NETWORK_VPN_HINT}`;
const NETWORK_WEAK_ERROR = `${NETWORK_WEAK_MESSAGE} (${NETWORK_VPN_HINT})`;
const API_TIMEOUT_MS = 20000;
const CONNECTIVITY_PROBE_INTERVAL_MS = 4000;

const connectivity = {
  offlineFlag: typeof navigator !== "undefined" && navigator.onLine === false,
  timeoutFlag: false,
  blockedFlag: false, // سرور جواب داده ولی «صفحه‌ی بلاک/فیلتر» بوده (مثلاً با فیلترشکن)
  state: "ok", // "ok" | "weak" | "offline" | "blocked"
  listeners: new Set(),
  probeTimer: null,
};

class NetworkError extends Error {
  constructor(message, timedOut) {
    super(message);
    this.name = "NetworkError";
    this.isNetworkError = true;
    this.timedOut = Boolean(timedOut);
  }
}

function isSlowEffectiveType() {
  const type = typeof navigator !== "undefined" ? navigator.connection?.effectiveType : null;
  return type === "slow-2g" || type === "2g";
}

function computeConnectivityState() {
  if (connectivity.offlineFlag) return "offline";
  if (connectivity.blockedFlag) return "blocked";
  if (connectivity.timeoutFlag || isSlowEffectiveType()) return "weak";
  return "ok";
}

function refreshConnectivityState() {
  const next = computeConnectivityState();
  if (next === connectivity.state) return;
  connectivity.state = next;
  connectivity.listeners.forEach((fn) => fn(next));
}

function markNetworkFailure(kind) {
  if (kind === "timeout") connectivity.timeoutFlag = true;
  else connectivity.offlineFlag = true;
  refreshConnectivityState();
  startConnectivityProbe();
}

function markNetworkBlocked() {
  // یه جواب (هرچند صفحه‌ی بلاک) رسیده، یعنی خود اینترنت وصله و مشکل از مسیر/فیلترشکنه
  connectivity.offlineFlag = false;
  connectivity.timeoutFlag = false;
  connectivity.blockedFlag = true;
  refreshConnectivityState();
  startConnectivityProbe();
}

// جواب سرور ما همیشه JSON ـه. اگه به‌جاش یه صفحه‌ی HTML (مثلاً «دسترسی مسدوده») یا ریدایرکت اومد، یعنی یه فیلتر/دروازه
// جلوی ارتباط رو گرفته (معمولاً چون فیلترشکن روشنه). خطاهای عادی خود سرور (۴۰۴ و ۵xx) جزو این حساب نمی‌شن.
function isBlockedResponse(res) {
  const type = res.headers?.get?.("content-type") || "";
  if (/json/i.test(type)) return false;
  const s = res.status;
  return (s >= 200 && s < 400 && s !== 204) || s === 403 || s === 407 || s === 451;
}

function markNetworkSuccess() {
  connectivity.offlineFlag = false;
  connectivity.timeoutFlag = false;
  connectivity.blockedFlag = false;
  refreshConnectivityState();
}

// یه درخواست خیلی سبک به سرور؛ فقط برای فهمیدن این‌که اینترنت واقعاً کار می‌کنه یا نه
async function pingServer(timeoutMs = 6000) {
  if (DEMO_MODE) return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    markNetworkFailure("offline");
    return false;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/settings/member-count`, { cache: "no-store", signal: controller.signal });
    if (isBlockedResponse(res)) {
      markNetworkBlocked();
      return false;
    }
    markNetworkSuccess();
    return true;
  } catch (err) {
    markNetworkFailure(err?.name === "AbortError" ? "timeout" : "offline");
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// تا وقتی اینترنت قطع/ضعیفه، هر چند ثانیه چک می‌کنه که برگشته یا نه
function startConnectivityProbe() {
  if (connectivity.probeTimer || DEMO_MODE) return;
  const run = async () => {
    connectivity.probeTimer = null;
    if (!connectivity.offlineFlag && !connectivity.timeoutFlag && !connectivity.blockedFlag) return;
    await pingServer();
    if ((connectivity.offlineFlag || connectivity.timeoutFlag || connectivity.blockedFlag) && !connectivity.probeTimer) {
      connectivity.probeTimer = setTimeout(run, CONNECTIVITY_PROBE_INTERVAL_MS);
    }
  };
  connectivity.probeTimer = setTimeout(run, CONNECTIVITY_PROBE_INTERVAL_MS);
}

if (typeof window !== "undefined") {
  window.addEventListener("offline", () => {
    connectivity.offlineFlag = true;
    refreshConnectivityState();
    startConnectivityProbe();
  });
  window.addEventListener("online", () => {
    pingServer();
  });
  navigator.connection?.addEventListener?.("change", refreshConnectivityState);
  if (connectivity.offlineFlag) {
    refreshConnectivityState();
    startConnectivityProbe();
  }
}

// جایگزین fetch برای همه‌ی درخواست‌های سرور: اگه اینترنت نباشه یا خیلی کند باشه،
// به‌جای پیام عجیب «Failed to fetch» یه خطای فارسی و قابل‌فهم می‌ده
async function apiFetch(url, options = {}) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    markNetworkFailure("offline");
    throw new NetworkError(NETWORK_OFFLINE_ERROR, false);
  }
  const timeoutMs = API_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (isBlockedResponse(res)) {
      markNetworkBlocked();
      const err = new NetworkError(NETWORK_BLOCKED_DETAIL, false);
      err.blocked = true;
      throw err;
    }
    markNetworkSuccess();
    if (APP_LANG !== "fa") {
      // پیام‌های خطای سرور فارسی هستن؛ اگه ترجمه داشته باشن، به زبان انتخاب‌شده نشون داده می‌شن
      const origJson = res.json.bind(res);
      res.json = async () => {
        const data = await origJson();
        if (data && typeof data.error === "string") data.error = tr(data.error);
        return data;
      };
    }
    return res;
  } catch (err) {
    if (err?.isNetworkError) throw err;
    const timedOut = err?.name === "AbortError";
    markNetworkFailure(timedOut ? "timeout" : "offline");
    throw new NetworkError(timedOut ? NETWORK_WEAK_ERROR : NETWORK_OFFLINE_ERROR, timedOut);
  } finally {
    clearTimeout(timer);
  }
}

function useConnectivity() {
  const [state, setState] = useState(connectivity.state);
  useEffect(() => {
    const listener = (next) => setState(next);
    connectivity.listeners.add(listener);
    setState(connectivity.state);
    return () => {
      connectivity.listeners.delete(listener);
    };
  }, []);
  return state;
}

// اگه توکن روی سرور دیگه معتبر نبود (منقضی شده یا دستکاری شده)، همه‌جای اپ از همین
// یه نقطه خبردار می‌شه و کاربر رو با خیال راحت خارج می‌کنه - به‌جای این‌که خطاهای
// عجیب و غریب بی‌دلیل توی صفحات مختلف نشون بده.
let onAuthFailure = null;
function triggerAuthFailure() {
  onAuthFailure?.();
}

function normalizeEmail(rawInput) {
  return rawInput.trim().toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeIranPhone(rawInput) {
  // ورودی مثل "912 345 6789" رو به "09123456789" تبدیل می‌کند
  const digits = rawInput.replace(/\D/g, "");
  return digits.startsWith("0") ? digits : "0" + digits;
}

function isValidIranPhone(value) {
  return /^09\d{9}$/.test(value);
}

// یه ورودی ایمیل یا شماره موبایل رو به شکل نرمال‌شده برمی‌گردونه (هرکدوم که باشه)
function normalizeIdentifier(raw, method) {
  return method === "phone" ? normalizeIranPhone(raw) : normalizeEmail(raw);
}

function isValidIdentifier(raw, method) {
  return method === "phone" ? isValidIranPhone(raw) : isValidEmail(raw);
}

// جلوی کاراکترهای خطرناک/بی‌فایده رو توی متن‌هایی که کاربر خودش وارد می‌کنه
// (مثل اسم پروفایل) می‌گیره و طولش رو محدود می‌کنه
function sanitizeUserText(raw, maxLength) {
  return raw.replace(/[<>]/g, "").trim().slice(0, maxLength);
}

async function apiSendOtp(rawIdentifier, method) {
  const identifier = normalizeIdentifier(rawIdentifier, method);
  const res = await apiFetch(`${API_BASE_URL}/auth/send-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("ارسال کد با خطا مواجه شد"));
  }
  return data;
}

async function apiVerifyOtp(rawIdentifier, method, code, deviceId, force) {
  const identifier = normalizeIdentifier(rawIdentifier, method);
  const res = await apiFetch(`${API_BASE_URL}/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, code, deviceId, force: Boolean(force) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.error || tr("کد وارد شده نامعتبر است"));
    err.code = data.code;
    throw err;
  }
  return data;
}

// ---------- عکس پروفایل ----------
const AVATAR_SIZE = 240;
const MAX_PHOTO_BYTES = 80 * 1024 * 1024;

// عکس انتخاب‌شده رو به یه مربع ۲۴۰×۲۴۰ تبدیل می‌کنه، بدون این‌که کل فایل به‌صورت متن (base64) خونده بشه و
// بدون decode کامل عکس‌های خیلی بزرگ (مثلاً ۲۰ تا ۳۰ مگابایتی دوربین گوشی که صدها مگابایت حافظه می‌خوره و WebView رو می‌ترکونه).
// عکس مستقیم از روی فایل و هم‌زمان با کوچیک شدن decode می‌شه.
async function makeAvatarDataUrl(file) {
  if (!file || file.size > MAX_PHOTO_BYTES) throw new Error("PHOTO_TOO_LARGE");
  let source = null;
  let objectUrl = null;
  try {
    if (typeof createImageBitmap === "function") {
      try {
        // فقط عرض داده می‌شه؛ ارتفاع با حفظ نسبت خودکار حساب می‌شه. جهت عکس (EXIF) هم رعایت می‌شه.
        source = await createImageBitmap(file, { resizeWidth: AVATAR_SIZE * 2, resizeQuality: "medium" });
      } catch {
        source = null; // WebView قدیمی یا فرمت ناشناخته؛ می‌ریم سراغ روش دوم
      }
    }
    if (!source) {
      objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.decoding = "async";
      img.src = objectUrl;
      await img.decode();
      source = img;
    }
    const sw = source.width || source.naturalWidth;
    const sh = source.height || source.naturalHeight;
    if (!sw || !sh) throw new Error("PHOTO_UNREADABLE");
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    const scale = Math.max(AVATAR_SIZE / sw, AVATAR_SIZE / sh);
    const w = sw * scale;
    const h = sh * scale;
    ctx.drawImage(source, (AVATAR_SIZE - w) / 2, (AVATAR_SIZE - h) / 2, w, h);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch (err) {
    throw err.message === "PHOTO_TOO_LARGE" ? err : new Error("PHOTO_UNREADABLE");
  } finally {
    source?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

// ---------- اطلاعات جدا برای هر حساب ----------
// پیشرفت، تایم تمرین، پروفایل، آخرین جلسه و یادآور هر کاربر فقط برای همون حساب ذخیره و نشون داده می‌شه
// (قبلاً همه‌ی حساب‌هایی که روی یه گوشی وارد می‌شدن یه اطلاعات مشترک می‌دیدن).
const ACCOUNT_DATA_KEYS = ["last-lesson", "reminder", "completed-lessons", "practice-seconds", "profile-info", "sync-pending", "last-basic"];

function accountKey(identifier, base) {
  return `acct:${identifier}:${base}`;
}

// اطلاعات قدیمیِ مشترک (قبل از جداسازی حساب‌ها) مال هیچ حساب مشخصی نیست؛ پاک می‌شه تا به حساب دیگه‌ای نشت نکنه
async function purgeLegacyAccountData() {
  for (const key of ACCOUNT_DATA_KEYS) await AppStorage.remove(key);
}

// ---------- حساب با شماره موبایل + رمز عبور ----------
// ارقام فارسی/عربی رو به لاتین تبدیل می‌کنه (کاربر ایرانی ممکنه با کیبورد فارسی تایپ کنه)
function toLatinDigits(input) {
  return String(input ?? "")
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

const OTP_CODE_LENGTH = 6;

// قوانین رمز؛ دقیقاً همونی که سرور هم چک می‌کنه (این‌جا فقط برای نشون دادن زنده‌ی «چی کمه»)
function getPasswordChecks(rawPassword, phone) {
  const password = toLatinDigits(rawPassword);
  const idText = toLatinDigits(phone || "").trim();
  let notPhone;
  if (idText.includes("@")) {
    // حساب ایمیلی: رمز نباید خودِ ایمیل یا بخش اول اون باشه
    const lowered = password.toLowerCase();
    const local = idText.split("@")[0].toLowerCase();
    notPhone = lowered !== idText.toLowerCase() && !(local.length >= 4 && lowered === local);
  } else {
    const phoneDigits = idText.replace(/^0/, "");
    notPhone = !phoneDigits || !password.replace(/\D/g, "").includes(phoneDigits);
  }
  return {
    length: Array.from(password).length >= 8 && Array.from(password).length <= 64,
    mix: /\p{L}/u.test(password) && /[0-9]/.test(password),
    notPhone,
  };
}

function isPasswordAcceptable(rawPassword, phone) {
  const c = getPasswordChecks(rawPassword, phone);
  return c.length && c.mix && c.notPhone;
}

async function apiAuthPost(path, body) {
  const res = await apiFetch(`${API_BASE_URL}/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.error || tr("خطایی رخ داد. دوباره امتحان کن"));
    err.code = data.code;
    err.attemptsLeft = data.attemptsLeft;
    throw err;
  }
  return data;
}

// شناسه‌ی حساب = شماره موبایل یا ایمیل؛ سرور از روی فیلد (phone / email) نوعش رو می‌فهمه
function acctBody(id) {
  return String(id).includes("@") ? { email: id } : { phone: id };
}

async function apiOtpSend(id, purpose) {
  if (DEMO_MODE) return { ok: true };
  return apiAuthPost("otp/send", { ...acctBody(id), purpose });
}

async function apiOtpVerify(id, code, purpose) {
  if (DEMO_MODE) return { ok: true, proofToken: "demo-proof" };
  return apiAuthPost("otp/verify", { ...acctBody(id), code, purpose });
}

function demoAuthResult(phone) {
  const user = { identifier: phone, isAdmin: DEMO_ADMIN_IDENTIFIERS.includes(phone), plan: "none" };
  return { ok: true, token: "demo-token", user };
}

async function apiRegisterAccount(proofToken, password, deviceId, force, phone) {
  if (DEMO_MODE) return demoAuthResult(phone);
  return apiAuthPost("register", { proofToken, password, deviceId, force: Boolean(force) });
}

async function apiPasswordLogin(phone, password, deviceId, force) {
  if (DEMO_MODE) return demoAuthResult(phone);
  return apiAuthPost("login", { ...acctBody(phone), password, deviceId, force: Boolean(force) });
}

async function apiResetPassword(proofToken, password, deviceId, phone) {
  if (DEMO_MODE) return demoAuthResult(phone);
  return apiAuthPost("reset-password", { proofToken, password, deviceId });
}

// ---------- پیشرفت روی سرور ----------
// خروجی: پیشرفت کاربر، یا null اگه نشد (اینترنت قطع/خطا). اگه این دستگاه دیگه «دستگاه فعال» نباشه، کاربر خارج می‌شه.
async function apiFetchProgress(token) {
  if (DEMO_MODE) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/progress`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      triggerAuthFailure();
      return null;
    }
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data.progress : null;
  } catch {
    return null;
  }
}

async function apiFetchJourney(token) {
  if (DEMO_MODE || !token) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/journey`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) { triggerAuthFailure(); return null; }
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data.journey : null;
  } catch { return null; }
}
async function apiPutJourney(token, payload) {
  if (DEMO_MODE || !token) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/journey`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
    if (res.status === 401) { triggerAuthFailure(); return null; }
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data.journey : null;
  } catch { return null; }
}

async function apiPutProgress(token, payload) {
  if (DEMO_MODE) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/progress`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      triggerAuthFailure();
      return null;
    }
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data.progress : null;
  } catch {
    return null;
  }
}

// تغییرات هنوز-ارسال‌نشده رو با هم ادغام می‌کنه (جلسه‌ها اضافه می‌شن، تایم تمرین فقط بیشتر می‌شه، بقیه آخرین مقدار)
function mergePendingSync(base, partial) {
  const next = { ...base };
  if (partial.completed) next.completed = { ...(base.completed || {}), ...partial.completed };
  if (partial.practiceSeconds !== undefined) next.practiceSeconds = Math.max(base.practiceSeconds || 0, partial.practiceSeconds);
  if (partial.lastLesson !== undefined) next.lastLesson = partial.lastLesson;
  if (partial.profile !== undefined) next.profile = { ...(base.profile || {}), ...partial.profile };
  return next;
}

async function apiCheckSession(token, deviceId) {
  if (DEMO_MODE) return true;
  try {
    const res = await apiFetch(`${API_BASE_URL}/auth/session-check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ deviceId }),
    });
    if (res.status === 401) {
      triggerAuthFailure();
      return false;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return true; // اگه سرور جواب نداد، کاربر رو بی‌دلیل بیرون نمی‌کنیم
    return Boolean(data.active);
  } catch {
    return true;
  }
}

// لایه‌ی ذخیره‌سازی محلی: روی خود گوشی (اپ نصب‌شده) از حافظه‌ی دائمی بومی
// (Capacitor Preferences) استفاده می‌کنه که واقعاً بین بازکردن‌های مختلف اپ باقی می‌مونه.
// اگه بیرون از اپ (مثلاً همین پیش‌نمایش) اجرا بشه، خودش با ذخیره‌سازی محلی جایگزین کار می‌کنه.
const AppStorage = {
  async get(key) {
    try {
      const Prefs = window.Capacitor?.Plugins?.Preferences;
      if (Prefs) {
        const { value } = await Prefs.get({ key });
        return value ?? null;
      }
      if (window.storage) {
        const result = await window.storage.get(key, false);
        return result?.value ?? null;
      }
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    try {
      const Prefs = window.Capacitor?.Plugins?.Preferences;
      if (Prefs) return void (await Prefs.set({ key, value }));
      if (window.storage) return void (await window.storage.set(key, value, false));
      localStorage.setItem(key, value);
    } catch {
      // ذخیره نشد؛ تغییرات همچنان توی همین session نمایش داده می‌شه
    }
  },
  async remove(key) {
    try {
      const Prefs = window.Capacitor?.Plugins?.Preferences;
      if (Prefs) return void (await Prefs.remove({ key }));
      if (window.storage) return void (await window.storage.delete(key, false));
      localStorage.removeItem(key);
    } catch {
      // مشکلی نیست، شاید از قبل چیزی ذخیره نشده بود
    }
  },
};

async function getOrCreateDeviceId() {
  const key = "device-id";
  const existing = await AppStorage.get(key);
  if (existing) return existing;
  const id =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await AppStorage.set(key, id);
  return id;
}

const GUEST_USER = { identifier: "guest", isGuest: true, isAdmin: false, plan: "none" };
async function apiGuestVisit(deviceId) {
  if (DEMO_MODE || !deviceId) return;
  try {
    await fetch(`${API_BASE_URL}/guest/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deviceId }) });
  } catch {}
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // ۳۰ روز

async function saveSession(token, user) {
  await AppStorage.set("auth-session", JSON.stringify({ token, user, savedAt: Date.now() }));
}

async function loadSession() {
  const value = await AppStorage.get("auth-session");
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed?.token || !parsed?.savedAt) return null;
    if (Date.now() - parsed.savedAt > SESSION_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function clearSession() {
  await AppStorage.remove("auth-session");
}

// آدرس ویدیوها از سرور به‌صورت نسبی برمی‌گرده (مثلاً "/uploads/basic-1.mp4")؛
// چون اپ از یه آدرس دیگه (نه خود سرور) لود می‌شه، باید همیشه آدرس کامل سرور رو جلوش بذاریم وگرنه پخش نمی‌شه
function toAbsoluteVideoUrl(url) {
  if (!url) return url;
  return url.startsWith("http") ? url : `${API_BASE_URL}${url}`;
}

// خروجی: لیست ویدیوها، یا null اگه گرفتن لیست شکست خورد (تا «ویدیو نیست» با «لیست دریافت نشد» قاطی نشه)
async function apiFetchVideos(token) {
  if (DEMO_MODE) return {};
  try {
    // با توکن کاربر: سرور فقط برای ویدیوهایی که کاربر اجازه‌ی دیدنشون رو داره لینک امضادارِ موقت می‌ده
    const res = await apiFetch(`${API_BASE_URL}/videos`, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) return null;
    const videos = {};
    for (const [key, url] of Object.entries(data.videos || {})) {
      videos[key] = toAbsoluteVideoUrl(url);
    }
    return videos;
  } catch {
    return null;
  }
}

async function apiUploadVideo(curriculumKey, n, file, token) {
  const form = new FormData();
  form.append("video", file);
  const res = await apiFetch(`${API_BASE_URL}/videos/${curriculumKey}/${n}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("آپلود ویدیو با خطا مواجه شد"));
  }
  return toAbsoluteVideoUrl(data.url);
}

// ---------- زیرنویس ----------
const SUB_LANG_CODES = ["fa", "en", "ar", "tr", "zh"];
// [نام فارسی, نام بومی] هر زبان؛ نام بومی توی منوی CC پلیر نشون داده می‌شه و نام فارسی کنارش توی لیست انتخاب ادمین
const SUB_LANG_TABLE = {
  fa: ["فارسی", "فارسی"], en: ["انگلیسی", "English"], ar: ["عربی", "العربية"], tr: ["ترکی استانبولی", "Türkçe"], zh: ["چینی", "中文"],
  es: ["اسپانیایی", "Español"], fr: ["فرانسوی", "Français"], de: ["آلمانی", "Deutsch"], ru: ["روسی", "Русский"], it: ["ایتالیایی", "Italiano"],
  pt: ["پرتغالی", "Português"], hi: ["هندی", "हिन्दी"], ur: ["اردو", "اردو"], ja: ["ژاپنی", "日本語"], ko: ["کره‌ای", "한국어"],
  az: ["آذربایجانی", "Azərbaycanca"], id: ["اندونزیایی", "Bahasa Indonesia"], nl: ["هلندی", "Nederlands"], pl: ["لهستانی", "Polski"],
  uk: ["اوکراینی", "Українська"], he: ["عبری", "עברית"], ku: ["کردی", "کوردی"], ps: ["پشتو", "پښتو"], hy: ["ارمنی", "Հայերեն"],
  ka: ["گرجی", "ქართული"], tk: ["ترکمنی", "Türkmençe"], uz: ["ازبکی", "Oʻzbekcha"], bn: ["بنگالی", "বাংলা"], vi: ["ویتنامی", "Tiếng Việt"],
  th: ["تایلندی", "ไทย"], sv: ["سوئدی", "Svenska"], el: ["یونانی", "Ελληνικά"], ro: ["رومانیایی", "Română"], cs: ["چکی", "Čeština"],
  hu: ["مجاری", "Magyar"], da: ["دانمارکی", "Dansk"], no: ["نروژی", "Norsk"], fi: ["فنلاندی", "Suomi"], bg: ["بلغاری", "Български"],
  sr: ["صربی", "Српски"], hr: ["کرواتی", "Hrvatski"], sk: ["اسلواکی", "Slovenčina"], sl: ["اسلوونیایی", "Slovenščina"], lt: ["لیتوانیایی", "Lietuvių"],
  lv: ["لتونیایی", "Latviešu"], et: ["استونیایی", "Eesti"], ms: ["مالایی", "Bahasa Melayu"], fil: ["فیلیپینی", "Filipino"], sw: ["سواحیلی", "Kiswahili"],
  ta: ["تامیلی", "தமிழ்"], te: ["تلوگو", "తెలుగు"], ml: ["مالایالام", "മലയാളം"], mr: ["مراتی", "मराठी"], gu: ["گجراتی", "ગુજરાતી"],
  pa: ["پنجابی", "ਪੰਜਾਬੀ"], ne: ["نپالی", "नेपाली"], si: ["سینهالی", "සිංහල"], kk: ["قزاقی", "Қазақша"], ky: ["قرقیزی", "Кыргызча"],
  tg: ["تاجیکی", "Тоҷикӣ"], mn: ["مغولی", "Монгол"], am: ["امهری", "አማርኛ"], so: ["سومالیایی", "Soomaali"], ha: ["هوسایی", "Hausa"],
  yo: ["یوروبایی", "Yorùbá"], zu: ["زولو", "isiZulu"], af: ["آفریکانس", "Afrikaans"], sq: ["آلبانیایی", "Shqip"], bs: ["بوسنیایی", "Bosanski"],
  mk: ["مقدونی", "Македонски"], ca: ["کاتالان", "Català"], is: ["ایسلندی", "Íslenska"], ga: ["ایرلندی", "Gaeilge"], my: ["برمه‌ای", "မြန်မာ"],
  km: ["خمری", "ខ្មែរ"], lo: ["لائوسی", "ລາວ"],
};
const SUB_LANG_NAMES = Object.fromEntries(Object.entries(SUB_LANG_TABLE).map(([c, v]) => [c, v[1]]));
// زبان‌های پیشنهادی برای «افزودن زبان دیگر» (به‌جز ۵ زبان اصلی اپ)؛ هر کد زبان دیگه‌ای رو هم می‌شه دستی وارد کرد
const SUB_EXTRA_LANG_CODES = Object.keys(SUB_LANG_TABLE).filter((c) => !SUB_LANG_CODES.includes(c));
const SUB_LANG_CODE_RE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;
const SUB_RTL_LANGS = new Set(["fa", "ar", "ur", "he", "ku", "ps"]);
const subLangName = (code) => SUB_LANG_NAMES[code] || String(code).toUpperCase();
const subLangIsRtl = (code) => SUB_RTL_LANGS.has(String(code).split("-")[0]);

// زبان‌هایی که برای این ویدیو زیرنویس دارن؛ در صورت خطا لیست خالی
async function apiFetchSubLangs(subKey) {
  const m = /^([a-z]+)-(\d+)$/.exec(subKey || "");
  if (!m || DEMO_MODE) return [];
  try {
    const res = await apiFetch(`${API_BASE_URL}/videos/subtitles/${m[1]}/${m[2]}`);
    const data = await res.json().catch(() => null);
    return res.ok && data && data.ok ? data.langs || [] : [];
  } catch {
    return [];
  }
}

async function apiFetchSubText(subKey, lang) {
  const m = /^([a-z]+)-(\d+)$/.exec(subKey || "");
  if (!m) return "";
  // نکته: اینجا عمداً fetch ساده‌ست، نه apiFetch؛ چون جواب زیرنویس متن خالصه (نه JSON) و apiFetch هر جواب غیر JSON رو
  // «اینترنت فیلتره» تشخیص می‌ده و زیرنویس هیچ‌وقت لود نمی‌شد
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${API_BASE_URL}/videos/subtitles/${m[1]}/${m[2]}/${lang}`, { signal: controller.signal });
    return res.ok ? await res.text() : "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

async function apiUploadSub(subKey, lang, file, token) {
  const m = /^([a-z]+)-(\d+)$/.exec(subKey || "");
  const form = new FormData();
  form.append("subtitle", file);
  const res = await apiFetch(`${API_BASE_URL}/videos/subtitles/${m[1]}/${m[2]}/${lang}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("آپلود زیرنویس با خطا مواجه شد"));
}

// لیست سراسری زبان‌های اضافه (برای همه‌ی جلسه‌ها)
async function apiFetchSubLanguages() {
  if (DEMO_MODE) return [];
  try {
    const res = await apiFetch(`${API_BASE_URL}/videos/subtitle-languages`);
    const data = await res.json().catch(() => null);
    return res.ok && data && data.ok ? data.languages || [] : [];
  } catch {
    return [];
  }
}

async function apiSetSubLanguage(lang, token, remove) {
  const res = await apiFetch(`${API_BASE_URL}/videos/subtitle-languages/${lang}`, {
    method: remove ? "DELETE" : "PUT",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("آپلود زیرنویس با خطا مواجه شد"));
  return data.languages || [];
}

async function apiDeleteSub(subKey, lang, token) {
  const m = /^([a-z]+)-(\d+)$/.exec(subKey || "");
  const res = await apiFetch(`${API_BASE_URL}/videos/subtitles/${m[1]}/${m[2]}/${lang}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("حذف زیرنویس با خطا مواجه شد"));
}

// متن SRT -> [{ start, end, text }] (ثانیه)
function parseSrt(text) {
  const cues = [];
  const toSec = (h, m, sec, ms) => Number(h) * 3600 + Number(m) * 60 + Number(sec) + Number(String(ms).padEnd(3, "0")) / 1000;
  const blocks = String(text || "").replace(/^\uFEFF/, "").replace(/\r/g, "").split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const m = /(\d+):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d+):(\d{2}):(\d{2})[,.](\d{1,3})/.exec(lines[i]);
    if (!m) continue;
    const body = lines.slice(i + 1).join("\n").replace(/<[^>]+>/g, "").replace(/\{\\[^}]*\}/g, "").trim();
    if (!body) continue;
    cues.push({ start: toSec(m[1], m[2], m[3], m[4]), end: toSec(m[5], m[6], m[7], m[8]), text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

function CcIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} style={style}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M10.5 10.2a2.2 2.2 0 1 0 0 3.6" />
      <path d="M17 10.2a2.2 2.2 0 1 0 0 3.6" />
    </svg>
  );
}

async function apiCreatePayment(token, plan, code) {
  if (DEMO_MODE) {
    throw new Error(tr("سرور هنوز وصل نشده — این دکمه بعد از دیپلوی بک‌اند فعال می‌شه"));
  }
  const res = await apiFetch(`${API_BASE_URL}/payment/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ plan, ...(code ? { code } : {}) }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("اتصال به درگاه پرداخت با خطا مواجه شد"));
  }
  return data.paymentUrl;
}

async function apiFetchLessonTitles() {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-lesson-titles");
    if (!stored) return {};
    try {
      return JSON.parse(stored);
    } catch {
      return {};
    }
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/lessons/titles`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return {};
    return data.titles || {};
  } catch {
    return {};
  }
}

async function apiSetLessonTitle(curriculumKey, n, title, token) {
  if (DEMO_MODE) {
    // توی حالت آزمایشی هم روی خود گوشی ذخیره می‌مونه (تا بستن و باز کردن دوباره‌ی اپ)
    const stored = await AppStorage.get("demo-lesson-titles");
    const titles = stored ? JSON.parse(stored) : {};
    titles[`${curriculumKey}-${n}`] = title;
    await AppStorage.set("demo-lesson-titles", JSON.stringify(titles));
    return title;
  }
  const res = await apiFetch(`${API_BASE_URL}/lessons/titles/${curriculumKey}/${n}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("تغییر عنوان با خطا مواجه شد"));
  }
  return data.title;
}

async function apiFetchUsers(token) {
  if (DEMO_MODE) {
    return {
      total: 1,
      users: [{ identifier: "demo@example.com", isAdmin: true, plan: "none", planExpiresAt: null, createdAt: Date.now() }],
    };
  }
  const res = await apiFetch(`${API_BASE_URL}/admin/users`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("دریافت لیست کاربران با خطا مواجه شد"));
  }
  return { users: data.users || [], total: data.total || 0 };
}

// عدد واقعی کاربرها (فقط ادمین؛ سرور برای بقیه ۴۰۳ می‌ده). اگه نشد null برمی‌گردونه.
async function apiFetchAdminStats(token) {
  if (DEMO_MODE) return { totalUsers: 1, guestUsers: 0, registeredUsers: 1, activeSubscriptions: 0 };
  try {
    const res = await apiFetch(`${API_BASE_URL}/admin/stats`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) triggerAuthFailure();
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return null;
    return {
      totalUsers: Number(data.totalUsers) || 0,
      guestUsers: Number(data.guestUsers) || 0,
      guestDevices: Number(data.guestDevices) || 0,
      registeredUsers: Number(data.registeredUsers) || 0,
      activeSubscriptions: Number(data.activeSubscriptions) || 0,
      onlineNow: Number(data.onlineNow) || 0,
      onlineMembers: Number(data.onlineMembers) || 0,
    };
  } catch {
    return null;
  }
}

async function apiFetchMemberCount() {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-member-count");
    return stored ? Number(stored) || 0 : 0;
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/member-count`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return 0;
    return data.count || 0;
  } catch {
    return 0;
  }
}

async function apiSetMemberCount(count, token) {
  if (DEMO_MODE) {
    await AppStorage.set("demo-member-count", String(count));
    return count;
  }
  const res = await apiFetch(`${API_BASE_URL}/settings/member-count`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ count }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("تغییر عدد با خطا مواجه شد"));
  }
  return data.count;
}

const NEW_CHAPTER_KEYS = ["fight", "fightb", "partner", "focus"];

async function apiFetchChapterVisibility() {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-chapter-visibility");
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        // نادیده می‌گیریم و پیش‌فرض برمی‌گردونیم
      }
    }
    return { fight: false, fightb: false, partner: false, focus: false };
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/chapters`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { fight: false, fightb: false, partner: false, focus: false };
    return data.visibility || { fight: false, fightb: false, partner: false, focus: false };
  } catch {
    return { fight: false, fightb: false, partner: false, focus: false };
  }
}

async function apiSetChapterVisibility(key, visible, token) {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-chapter-visibility");
    const visibility = stored ? JSON.parse(stored) : { fight: false, fightb: false, partner: false, focus: false };
    visibility[key] = visible;
    await AppStorage.set("demo-chapter-visibility", JSON.stringify(visibility));
    return visible;
  }
  const res = await apiFetch(`${API_BASE_URL}/settings/chapters/${key}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ visible }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("تغییر وضعیت فصل با خطا مواجه شد"));
  }
  return data.visible;
}

async function apiFetchAPlus() {
  if (DEMO_MODE) {
    return (await AppStorage.get("demo-aplus")) === "true";
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/aplus`);
    const data = await res.json().catch(() => ({}));
    return Boolean(res.ok && data.ok && data.enabled);
  } catch {
    return false;
  }
}

async function apiSetAPlus(enabled, token) {
  if (DEMO_MODE) {
    await AppStorage.set("demo-aplus", String(Boolean(enabled)));
    return Boolean(enabled);
  }
  const res = await apiFetch(`${API_BASE_URL}/settings/aplus`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ enabled: Boolean(enabled) }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("تغییر وضعیت دوره با خطا مواجه شد"));
  return Boolean(data.enabled);
}

async function apiFetchChapterTitles() {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-chapter-titles");
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        // نادیده می‌گیریم و پیش‌فرض برمی‌گردونیم
      }
    }
    return {};
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/chapter-titles`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return {};
    return data.titles || {};
  } catch {
    return {};
  }
}

async function apiSetChapterTitle(key, title, token) {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-chapter-titles");
    const titles = stored ? JSON.parse(stored) : {};
    titles[key] = title;
    await AppStorage.set("demo-chapter-titles", JSON.stringify(titles));
    return title;
  }
  const res = await apiFetch(`${API_BASE_URL}/settings/chapter-titles/${key}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || tr("تغییر عنوان فصل با خطا مواجه شد"));
  }
  return data.title;
}

// ---------- پشتیبانی / تیکت ----------
// نسخه‌ی خلاصه‌شده‌ی ربات پشتیبانی، فقط برای تست توی حالت DEMO (نسخه‌ی اصلی و کامل‌تر روی خود سرور پیاده‌سازی شده)
const DEMO_BOT_RULES = [
  { keywords: ["قیمت", "هزینه", "چقدر", "تومان"], answer: "اشتراک‌ها: طلایی ۱,۴۹۰,۰۰۰ تومان (۱۲ ماه)، نقره‌ای ۶۹۹,۰۰۰ تومان (۶ ماه) و برنزی ۴۹۹,۰۰۰ تومان (۳ ماه). هر سه دسترسی یکسانی به همه‌ی فصل‌ها می‌دن." },
  { keywords: ["دستگاه", "گوشی جدید", "همزمان"], answer: "هر حساب فقط روی یک گوشی همزمان فعاله." },
  { keywords: ["دانلود ویدیو", "بازنشر"], answer: "دانلود یا بازنشر ویدیوها مجاز نیست، فقط برای استفاده‌ی شخصی داخل اپه." },
  { keywords: ["سلام", "درود"], answer: "سلام! خوش اومدی 👋 چه کمکی از دستم برمیاد؟" },
  { keywords: ["ممنون", "مرسی", "تشکر"], answer: "خواهش می‌کنم 🙏 هر سوال دیگه‌ای هم داشتی بپرس." },
];
function demoMatchBotReply(message) {
  const normalized = String(message || "").trim();
  if (!normalized) return null;
  for (const rule of DEMO_BOT_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) return rule.answer;
  }
  return null;
}

// ---------- پشتیبانی: گفتگوها (هر گفتگو یه تیکت با وضعیت open / closed) ----------
async function supportApi(token, path, { method = "GET", body, fallback } = {}) {
  const res = await apiFetch(`${API_BASE_URL}/support/${path}`, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.error || fallback || tr("خطایی رخ داد. دوباره امتحان کن"));
    err.code = data.code;
    throw err;
  }
  return data;
}

// کاربر
const apiMyChats = async (token) => (await supportApi(token, "chats", { fallback: tr("دریافت لیست گفتگوها با خطا مواجه شد") })).chats || [];
const apiStartChat = (token, message) => supportApi(token, "chats", { method: "POST", body: { message }, fallback: tr("ارسال پیام با خطا مواجه شد") });
const apiMyChat = (token, id) => supportApi(token, `chats/${id}`, { fallback: tr("دریافت گفتگو با خطا مواجه شد") });
const apiChatSend = (token, id, message) => supportApi(token, `chats/${id}/messages`, { method: "POST", body: { message }, fallback: tr("ارسال پیام با خطا مواجه شد") });
// ادمین
const apiSupportDefaultMessage = async (token) => (await supportApi(token, "default-message", { fallback: "" })).message || "";
const apiSaveSupportDefaultMessage = async (token, message) => (await supportApi(token, "admin/default-message", { method: "PUT", body: { message }, fallback: tr("ذخیره انجام نشد") })).message || "";
const apiAdminChats = (token, status) => supportApi(token, `admin/chats?status=${status}`, { fallback: tr("دریافت لیست گفتگوها با خطا مواجه شد") });
const apiAdminChat = (token, id) => supportApi(token, `admin/chats/${id}`, { fallback: tr("دریافت گفتگو با خطا مواجه شد") });
const apiAdminChatReply = (token, id, message) => supportApi(token, `admin/chats/${id}/reply`, { method: "POST", body: { message }, fallback: tr("ارسال پاسخ با خطا مواجه شد") });
const apiAdminChatStatus = (token, id, action) => supportApi(token, `admin/chats/${id}/${action}`, { method: "POST", fallback: tr("تغییر وضعیت گفتگو با خطا مواجه شد") });

function formatExpiryDate(timestamp) {
  try {
    return new Date(timestamp).toLocaleDateString(NUM_LOCALE, { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return "";
  }
}

function formatMessageTime(timestamp) {
  try {
    const d = new Date(timestamp);
    const parts = new Intl.DateTimeFormat(`${NUM_LOCALE}-u-nu-latn`, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(d);
    const get = (type) => parts.find((p) => p.type === type)?.value || "";
    const datePart = `${get("day")}/${get("month")}/${get("year")}`;
    const timePart = d.toLocaleTimeString(`${NUM_LOCALE}-u-nu-latn`, { hour: "2-digit", minute: "2-digit" });
    return `${datePart},,${timePart}`;
  } catch {
    return "";
  }
}

// مثل apiCheckPlanStatus ولی اگه ارتباط/سرور مشکل داشت null برمی‌گردونه (تا اشتراک کاربر الکی «بدون اشتراک» نشون داده نشه)
async function apiFetchPlanStatus(token) {
  if (DEMO_MODE) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/payment/status`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      triggerAuthFailure();
      return null;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return null;
    return { plan: data.plan || "none", planExpiresAt: data.planExpiresAt || null };
  } catch {
    return null;
  }
}

// متن تبلیغاتی بالای صفحه‌ی اشتراک (ادمین ویرایشش می‌کنه؛ خالی = متن پیش‌فرض)
async function apiFetchDynTranslations() {
  if (DEMO_MODE || APP_LANG === "fa") return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/translations/${APP_LANG}`);
    const data = await res.json().catch(() => ({}));
    if (data.ok && data.map && typeof data.map === "object") {
      AppStorage.set(`dyn-tr-${APP_LANG}`, JSON.stringify(data.map));
      return data.map;
    }
  } catch {}
  return null;
}

async function apiFetchPromoText() {
  if (DEMO_MODE) return "";
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/promo-text`);
    const data = await res.json().catch(() => ({}));
    return data.ok ? String(data.text || "") : "";
  } catch {
    return "";
  }
}

// ---------- قیمت و متن باکس‌های اشتراک (ادمین ویرایش می‌کنه) ----------
// متن خالی یعنی «متن پیش‌فرض اپ»؛ قیمت همون عددیه که به درگاه پرداخت (زرین‌پال/سپ) هم فرستاده می‌شه
const DEFAULT_PLANS = {
  // کلید silver = باکس طلایی (۱۲ ماهه)؛ silver6 / bronze3 = نقره‌ای (۶ ماهه) و برنزی (۳ ماهه)
  silver: { title: "", months: 12, price: 1490000, badge: "", description: "", buttonText: "" },
  silver6: { title: "", months: 6, price: 699000, badge: "", description: "", buttonText: "" },
  bronze3: { title: "", months: 3, price: 499000, badge: "", description: "", buttonText: "" },
  
};
const PLAN_KEYS = ["silver", "silver6", "bronze3"];
// یک اشتراک، همه‌ی فصل‌ها؛ «gold» فقط خریداران قدیمی «دوره دوم» هستند که همان دسترسی را دارند
const hasSub = (plan) => plan === "silver" || plan === "gold";

function mergePlans(data) {
  const out = {};
  for (const key of PLAN_KEYS) out[key] = { ...DEFAULT_PLANS[key], ...((data && data[key]) || {}) };
  return out;
}

// ۱۴۹۰۰۰۰ -> "۱,۴۹۰,۰۰۰" (فارسی) یا "1,490,000" (بقیه‌ی زبان‌ها)
function formatPrice(n) {
  const v = Math.round(Number(n) || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return APP_LANG === "fa" ? v.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]) : v;
}

// ارقام فارسی/عربی و جداکننده‌ها رو به عدد معمولی تبدیل می‌کنه (برای فیلدهای عددی ادمین)
function parseNumberInput(v) {
  const latin = String(v || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^0-9]/g, "");
  return latin ? Number(latin) : 0;
}

async function apiFetchPlans() {
  if (DEMO_MODE) return DEFAULT_PLANS;
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/plans`);
    const data = await res.json().catch(() => ({}));
    return data.ok ? mergePlans(data.plans) : DEFAULT_PLANS;
  } catch {
    return DEFAULT_PLANS;
  }
}

async function apiSavePlan(token, key, plan) {
  const res = await apiFetch(`${API_BASE_URL}/settings/plans/${key}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(plan),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره نشد"));
  return mergePlans(data.plans);
}

async function apiResetPlan(token, key) {
  const res = await apiFetch(`${API_BASE_URL}/settings/plans/${key}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره نشد"));
  return mergePlans(data.plans);
}

async function apiSetPromoText(token, text) {
  if (DEMO_MODE) return text;
  const res = await apiFetch(`${API_BASE_URL}/settings/promo-text`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ text }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره‌ی متن انجام نشد"));
  return String(data.text || "");
}

async function apiCheckPlanStatus(token) {
  if (DEMO_MODE) return { plan: "none", planExpiresAt: null };
  try {
    const res = await apiFetch(`${API_BASE_URL}/payment/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      triggerAuthFailure();
      return { plan: "none", planExpiresAt: null };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { plan: "none", planExpiresAt: null };
    return { plan: data.plan || "none", planExpiresAt: data.planExpiresAt || null };
  } catch {
    return { plan: "none", planExpiresAt: null };
  }
}

function useFonts() {
  useEffect(() => {
    // فونت‌ها داخل خود اپ هستن (موقع ساخت APK گذاشته می‌شن)؛ دیگه از گوگل نمی‌گیریم
    if (document.getElementById(FONT_LINK_ID)) return;
    // فونت وزیرمتن از فایل‌های داخل خود اپ (assets/fonts) بارگذاری می‌شه؛ دیگه از گوگل نمی‌گیریم
    const st = document.createElement("style");
    st.id = FONT_LINK_ID;
    const faces = [[100, "Thin"], [200, "ExtraLight"], [300, "Light"], [400, "Regular"], [500, "Medium"], [600, "SemiBold"], [700, "Bold"], [800, "ExtraBold"], [900, "Black"]];
    st.textContent = faces.map(([w, n]) => `@font-face{font-family:"Vazirmatn";font-style:normal;font-weight:${w};font-display:swap;src:url("assets/fonts/Vazirmatn-${n}.ttf") format("truetype");}`).join("\n") + "\nhtml,body,button,input,textarea,select{font-family:Vazirmatn,sans-serif;}";
    document.head.appendChild(st);
  }, []);
}

function useDisableZoom() {
  useEffect(() => {
    // متا تگ viewport رو طوری تنظیم می‌کنیم که مرورگر اجازه‌ی زوم نده
    let meta = document.querySelector('meta[name="viewport"]');
    const hadMeta = Boolean(meta);
    const prevContent = meta?.getAttribute("content");
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "viewport");
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      "content",
      "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
    );

    // خیلی از مرورگرهای موبایل (خصوصاً iOS Safari) به متا تگ بالا احترام نمی‌ذارن
    // برای همین جلوی ژست‌های زوم رو هم مستقیماً می‌گیریم
    const preventGesture = (e) => e.preventDefault();
    const preventMultiTouch = (e) => {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    };
    let lastTouchEnd = 0;
    const preventDoubleTapZoom = (e) => {
      const now = Date.now();
      // داخل پلیر ویدیو دوتپ برای جلو/عقب بردن لازمه؛ زوم هم از قبل با viewport و touch-action بسته‌ست
      if (e.target?.closest?.("[data-fast-tap]")) {
        lastTouchEnd = now;
        return;
      }
      if (now - lastTouchEnd < 300) e.preventDefault();
      lastTouchEnd = now;
    };

    document.addEventListener("gesturestart", preventGesture, { passive: false });
    document.addEventListener("gesturechange", preventGesture, { passive: false });
    document.addEventListener("touchmove", preventMultiTouch, { passive: false });
    document.addEventListener("touchend", preventDoubleTapZoom, { passive: false });

    return () => {
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("touchmove", preventMultiTouch);
      document.removeEventListener("touchend", preventDoubleTapZoom);
      if (hadMeta && prevContent !== null) {
        meta.setAttribute("content", prevContent);
      }
    };
  }, []);
}

function GloveIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M18.5 3c-1.4 0-2.6.7-3.3 1.8-.5-.2-1.1-.3-1.7-.3-1.9 0-3.5 1.2-4 2.9-.4-.1-.8-.2-1.2-.2C6 7.2 4.2 9 4.2 11.3v3.4C4.2 18.6 7.6 22 11.7 22h1.6c3.7 0 6.7-3 6.7-6.7V8.5C20 5.5 22.5 3 18.5 3z" opacity="0.15"/>
      <path d="M15.8 2.2c-1.6 0-3 .9-3.7 2.2-.6-.3-1.3-.4-2-.4-2.1 0-3.9 1.4-4.5 3.3-.3-.1-.7-.1-1-.1C2.5 7.2.8 9 .8 11.1v3.6C.8 18.9 4.4 22.5 8.6 22.5h1.8c4.2 0 7.6-3.4 7.6-7.6V7.7c0-.5.4-.9.9-.9.6 0 1.1-.5 1.1-1.1v-.6c0-1.6-1.3-2.9-2.9-2.9h-1.3z"/>
    </svg>
  );
}

function BeltIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="8" y="9" width="8" height="6" rx="1" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <path d="M2 11c2 0 4 .5 6 2M22 11c-2 0-4 .5-6 2M2 15c2 0 4-.5 6-2M22 15c-2 0-4-.5-6-2" />
    </svg>
  );
}

function RingIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="5" y="5" width="14" height="14" rx="1" />
      <circle cx="5" cy="5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19" cy="5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="5" cy="19" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19" cy="19" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

function RopeDivider() {
  return (
    <div className="relative h-3 my-1 overflow-hidden">
      <div className="absolute inset-x-0 bottom-0" style={{ height: 3, borderRadius: 2, background: "linear-gradient(90deg,#1C6FD1 0 33.3%,#F3EEE6 33.3% 66.6%,#D91E2B 66.6% 100%)", opacity: 0.9, boxShadow: "0 0 10px rgba(77,163,255,0.35)" }} />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "repeating-linear-gradient(135deg, transparent 0 8px, rgba(217,30,43,0.35) 8px 9px, transparent 9px 18px)",
        }}
      />
    </div>
  );
}

function WifiOffIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h.01" />
      <path d="M8.5 16.43a5 5 0 0 1 7 0" />
      <path d="M5 12.86a10 10 0 0 1 5.17-2.69" />
      <path d="M19 12.86a10 10 0 0 0-2.01-1.48" />
      <path d="M2 8.82a15 15 0 0 1 4.18-2.65" />
      <path d="M10.7 5.1A15 15 0 0 1 22 8.82" />
      <path d="M2 2l20 20" />
    </svg>
  );
}

// نوار هشدار اینترنت: بالای همه‌ی صفحه‌ها (جزو چینش صفحه‌ست؛ روی دکمه‌ها نمی‌افته)
// ---------- تمرین فقط با اینترنت خوب شروع می‌شه ----------
const TRAIN_PING_MS = 3500; // اگه سرور دیرتر از این جواب بده، اینترنت «ضعیف» حساب می‌شه
async function netReadyForTraining() {
  if (DEMO_MODE) return true;
  const ok = await pingServer(TRAIN_PING_MS);
  return ok && computeConnectivityState() === "ok";
}

// ---------- دکمه‌ی برگشت گوشی: هر لایه‌ی بازشده خودش یک پله ثبت می‌کنه ----------
const BACK_STACK = [];
function useBackStep(active, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const h = () => ref.current();
    BACK_STACK.push(h);
    return () => { const i = BACK_STACK.indexOf(h); if (i >= 0) BACK_STACK.splice(i, 1); };
  }, [active]);
}

function useTrainGate() {
  const [status, setStatus] = useState(""); // "" | checking | fail
  useBackStep(status !== "", () => setStatus(""));
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const run = async (onOk, onFail) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus("checking");
    const ok = await netReadyForTraining();
    busyRef.current = false;
    if (!aliveRef.current) return;
    setStatus(ok ? "" : "fail");
    if (ok) onOk(); else if (onFail) onFail();
  };
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const node = status && (
    <div role="alertdialog" data-testid={"train-gate-" + status} dir={APP_DIR} className="fixed inset-0 flex items-center justify-center px-6" style={{ zIndex: 80, background: "rgba(0,0,0,0.8)" }}>
      <div className="w-full rounded-2xl p-5 text-center flex flex-col items-center" style={{ maxWidth: 320, background: "#17161A", border: "1px solid #D91E2B" }}>
        {status === "checking" ? (
          <div style={{ ...F, color: "#F3EEE6" }} className="text-sm font-black">{tr("در حال بررسی اینترنت…")}</div>
        ) : (
          <>
            <WifiOffIcon className="w-10 h-10" style={{ color: "#D91E2B" }} />
            <div style={{ ...F, color: "#F3EEE6" }} className="text-base font-black mt-2">{tr("تمرین شروع نشد")}</div>
            <div style={{ ...F, color: "#F3EEE6" }} className="text-sm leading-7 mt-1 mb-4">{tr("اینترنت ضعیف یا قطع است. بعد از بهتر شدن اینترنت دوباره امتحان کن. اگه فیلترشکن روشنه، خاموشش کن.")}</div>
            <button onClick={() => setStatus("")} className="w-full rounded-xl py-3 text-sm font-bold" style={{ ...F, background: "#D91E2B", color: "#fff" }}>{tr("باشه")}</button>
          </>
        )}
      </div>
    </div>
  );
  return { run, fail: () => setStatus("fail"), node };
}

function NetworkBanner() {
  const state = useConnectivity();
  const prevRef = useRef(state);
  const [recovered, setRecovered] = useState(false);

  useEffect(() => {
    const wasProblem = prevRef.current !== "ok";
    prevRef.current = state;
    if (state !== "ok") {
      setRecovered(false);
      return;
    }
    if (wasProblem) {
      setRecovered(true);
      const id = setTimeout(() => setRecovered(false), 2500);
      return () => clearTimeout(id);
    }
  }, [state]);

  if (state === "ok" && !recovered) return null;

  const view =
    state === "blocked"
      ? { bg: "#4a1015", border: "#D91E2B", text: NETWORK_BLOCKED_MESSAGE, sub: tr("ارتباط با سرور برقرار نشد"), icon: true }
      : state === "offline"
        ? { bg: "#4a1015", border: "#D91E2B", text: NETWORK_OFFLINE_MESSAGE, sub: NETWORK_VPN_HINT, icon: true }
        : state === "weak"
          ? { bg: "#4a3a0e", border: "#F3EEE6", text: tr("اینترنت ضعیف است"), sub: NETWORK_VPN_HINT, icon: true }
          : { bg: "#10361f", border: "#2e9d57", text: tr("اینترنت وصل شد"), icon: false };

  return (
    <div
      role="status"
      dir={APP_DIR}
      className="shrink-0 flex items-center justify-center gap-2 px-3 py-1.5"
      style={{ background: view.bg, borderBottom: `1px solid ${view.border}`, fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 12 }}
    >
      {view.icon && <WifiOffIcon className="w-4 h-4 shrink-0" />}
      <div className="flex flex-col items-center text-center">
        <span>{view.text}</span>
        {view.sub && <span style={{ fontSize: 10, opacity: 0.8 }}>{view.sub}</span>}
      </div>
    </div>
  );
}

function PhoneMock({ children, bgImage, pencil, fullBg }) {
  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col" style={{ background: pencil ? "#050506" : "#0B0B0D" }}>
      {/* تکسچر پس‌زمینه‌ی رینگ بوکس - پشت همه‌ی محتوا، روی باکس‌ها و عکس‌های فصل‌ها اصلاً تاثیری نداره */}
      {bgImage && !pencil && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${bgImage})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            opacity: fullBg ? 1 : 0.2,
            zIndex: 0,
            pointerEvents: "none",
          }}
        />
      )}
      {/* صفحه‌ی هوم: عکس پس‌زمینه ۴۰ درصد مات (تیره) می‌شه تا کلیدها و متن‌ها واضح‌تر باشن */}
      {bgImage && !pencil && fullBg && (
        <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.4)", zIndex: 0, pointerEvents: "none" }} />
      )}
      {pencil && (
        <div
          className="absolute inset-0"
          style={{
            background: "radial-gradient(120% 55% at 50% -5%, #17171A 0%, #0C0C0E 45%, #060607 75%, #030303 100%)",
            zIndex: 0,
            pointerEvents: "none",
          }}
        >
                    <div className="absolute inset-0" style={{ background: "radial-gradient(120% 90% at 50% 40%, transparent 55%, rgba(0,0,0,0.6) 100%)" }} />
        </div>
      )}
      <div className="relative flex-1 flex flex-col min-h-0" style={{ zIndex: 1 }}>
        {children}
      </div>
    </div>
  );
}

function TopNotch() {
  return (
    <div className="flex justify-center pt-2 pb-1 shrink-0">
      <div className="w-24 h-1.5 rounded-full" style={{ background: "#2a292e" }} />
    </div>
  );
}

// ---------- دروازه‌ی ورود: بدون اینترنت اپ اصلاً باز نمی‌شه ----------
// اگه اولین بار که اپ باز می‌شه اینترنت نباشه، به‌جای نمایش صفحه‌های نصفه، فقط این صفحه نشون داده می‌شه.
// بعد از این‌که یه بار با اینترنت باز شد، قطع شدن اینترنت فقط نوار هشدار بالای صفحه رو نشون می‌ده.
async function checkServerReachable() {
  if (DEMO_MODE) return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), 8000);
  try {
    await fetch(`${API_BASE_URL}/settings/app-update?_=${Date.now()}`, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
    return true; // هر جوابی از سرور یعنی اینترنت هست
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function OfflineGateScreen({ onRetry, checking }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-8 text-center" dir={APP_DIR} style={{ background: "radial-gradient(circle at 50% 20%, #2a1013 0%, #0B0B0D 60%)" }}>
      <div className="rounded-full flex items-center justify-center mb-6" style={{ width: 96, height: 96, background: "#44292E", border: "2px solid #D91E2B", boxShadow: "0 0 28px rgba(217,30,43,0.5)" }}>
        <WifiOffIcon className="w-11 h-11" style={{ color: "#D91E2B" }} />
      </div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xl font-black mb-2">{tr("اینترنت دستگاه را چک کنید")}</div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm leading-7 mb-8">
        {tr("برای باز کردن اپ باید به اینترنت وصل باشی. اگه فیلترشکن روشنه، خاموشش کن و دوباره امتحان کن.")}
      </div>
      <button
        onClick={onRetry}
        disabled={checking}
        style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(135deg, #D91E2B, #FF4A57)", color: "#fff", opacity: checking ? 0.7 : 1, boxShadow: "0 0 20px rgba(217,30,43,0.5)" }}
        className="w-full rounded-xl py-3.5 font-bold text-sm"
      >
        {checking ? tr("در حال بررسی…") : tr("تلاش دوباره")}
      </button>
      {offlineAvailable() && <button onClick={() => window.__openOffline?.()} className="mt-3 rounded-xl px-6 py-3 text-sm font-black" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#fff", border: "1px solid #5B9CF0" }}>⬇ {tr("کتابخانه آفلاین")}</button>}
    </div>
  );
}

// ---------- Screen 0: Splash / Entry ----------
function SplashScreen({ onStart, loading }) {
  return (
    <div
      className="flex-1 flex flex-col relative overflow-hidden"
      style={{ background: "radial-gradient(120% 90% at 50% 40%, #121014 0%, #070608 55%, #000 100%)" }}
      dir={APP_DIR}
    >
      <style>{"@keyframes spA{0%,100%{transform:translate(-20%,-10%) scale(1)}50%{transform:translate(45%,30%) scale(1.25)}}@keyframes spB{0%,100%{transform:translate(25%,15%) scale(1.15)}50%{transform:translate(-40%,-30%) scale(.9)}}@keyframes spC{0%,100%{transform:translate(-30%,25%) scale(.95)}50%{transform:translate(30%,-35%) scale(1.2)}}"}</style>
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
        {[["5%", "8%", "217,30,43", 0.2, "spA 17s"], ["35%", "50%", "243,238,230", 0.09, "spB 23s"], ["0%", "58%", "150,20,60", 0.22, "spC 29s"]].map(([left, top, rgb, alpha, anim]) => (
          <div key={anim} data-testid="splash-halo" style={{ position: "absolute", left, top, width: 340, height: 340, borderRadius: "50%", background: `radial-gradient(circle, rgba(${rgb},${alpha}) 0%, rgba(${rgb},${alpha / 3}) 40%, transparent 70%)`, animation: `${anim} ease-in-out infinite` }} />
        ))}
        <div className="absolute inset-0" style={{ background: "radial-gradient(circle at 50% 45%, transparent 45%, rgba(0,0,0,0.75) 100%)" }} />
      </div>

      <div className="relative flex-1 flex flex-col items-center justify-center px-8 text-center">
        <div className="relative mb-6 flex items-center justify-center">
          <div
            className="absolute rounded-full"
            style={{
              width: "416px",
              height: "416px",
              background:
                "radial-gradient(circle, rgba(243,238,230,0.35) 0%, rgba(217,30,43,0.25) 45%, transparent 72%)",
              filter: "blur(2px)",
            }}
          />
          <img
            src={SPLASH_LOGO_SRC}
            alt="Boxing Club Academy Amertka"
            className="relative object-contain"
            style={{
              width: "320px",
              height: "320px",
              filter: "drop-shadow(0 0 18px rgba(217,30,43,0.55)) drop-shadow(0 0 6px rgba(243,238,230,0.4))",
            }}
          />
        </div>

        <img src="assets/naseri-logo-text.webp" alt="Naseri Boxing Academy" draggable={false} className="mb-3" style={{ width: "100%", maxWidth: 300, height: "auto" }} />
        <p dir="ltr" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", opacity: 0.7, fontSize: "11px", letterSpacing: "0.08em" }}>1405/07/01</p>
      </div>

      <div className="relative px-6 pb-8">
        {loading ? (
          <>
            <div
              className="w-full rounded-full overflow-hidden"
              style={{ background: "#1c1b1f", height: "6px" }}
            >
              <div
                style={{
                  height: "100%",
                  background: "linear-gradient(90deg,#1FA855,#3DE08A)",
                  animation: "splashLoadFill 5000ms ease-out forwards",
                }}
              />
            </div>
            <style>{`
              @keyframes splashLoadFill {
                0% { width: 0%; }
                100% { width: 100%; }
              }
            `}</style>
          </>
        ) : (
          <>
            <button
              onClick={onStart}
              style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6" }}
              className="w-full rounded-xl py-4 font-bold text-base mb-3 shadow-lg"
            >
              {tr("شروع کن")}</button>
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs text-center">
              {tr("ثبت‌نام رایگان با ایمیل")}</p>
            <button onClick={() => window.__openPrivacy && window.__openPrivacy()} data-testid="splash-privacy" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#8A8790" }} className="w-full text-[11px] text-center mt-2 underline">با شروع، حریم خصوصی و شرایط استفاده را می‌پذیری</button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Screen 1: Signup with email or phone ----------
// ---------- ورود / ثبت‌نام / فراموشی رمز با شماره موبایل + رمز عبور ----------
function EyeIcon({ className, off }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

function AuthPhoneField({ value, onChange, onEnter, hasError, autoFocus }) {
  return (
    <div
      className="flex items-center rounded-xl px-4 py-3.5 border"
      style={{ background: "#17161A", borderColor: hasError ? "#D91E2B" : "#2a292e" }}
    >
      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", marginInlineEnd: "0.75rem" }} className="text-sm font-semibold">
        +98
      </span>
      <div className="w-px h-5" style={{ background: "#2a292e", marginInlineEnd: "0.75rem" }} />
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        autoFocus={autoFocus}
        placeholder="912 345 6789"
        value={value}
        onChange={(e) => onChange(toLatinDigits(e.target.value).replace(/[^\d\s]/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
        className="bg-transparent outline-none flex-1 text-base tracking-wider"
        dir="ltr"
      />
    </div>
  );
}

function AuthEmailField({ value, onChange, onEnter, hasError, autoFocus }) {
  return (
    <div
      className="flex items-center rounded-xl px-4 py-3.5 border"
      style={{ background: "#17161A", borderColor: hasError ? "#D91E2B" : "#2a292e" }}
    >
      <input
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder="example@gmail.com"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
        className="bg-transparent outline-none flex-1 text-base min-w-0"
        dir="ltr"
        maxLength={254}
      />
    </div>
  );
}

// انتخاب روش حساب: شماره موبایل یا ایمیل (هر دو با رمز عبور)
function AuthMethodTabs({ method, onChange }) {
  return (
    <div className="flex rounded-xl p-1 mb-4" style={{ background: "#17161A", border: "1px solid #2a292e" }}>
      {[["phone", tr("شماره موبایل")], ["email", tr("ایمیل")]].map(([k, l]) => (
        <button
          key={k}
          type="button"
          data-testid={`auth-tab-${k}`}
          onClick={() => onChange(k)}
          className="flex-1 rounded-lg py-2 text-sm font-bold"
          style={{ fontFamily: "Vazirmatn, sans-serif", background: method === k ? "#D91E2B" : "transparent", color: method === k ? "#F3EEE6" : "#8A8790" }}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function AuthPasswordField({ value, onChange, onEnter, placeholder, autoComplete, hasError }) {
  const [visible, setVisible] = useState(false);
  return (
    <div
      className="flex items-center rounded-xl px-4 py-3.5 border"
      style={{ background: "#17161A", borderColor: hasError ? "#D91E2B" : "#2a292e" }}
    >
      <input
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
        className="bg-transparent outline-none flex-1 text-base tracking-wider min-w-0"
        dir="ltr"
        maxLength={64}
      />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? tr("پنهان کردن رمز") : tr("نمایش رمز")} style={{ color: "#F3EEE6" }} className="mr-2">
        <EyeIcon className="w-5 h-5" off={visible} />
      </button>
    </div>
  );
}

function AuthCodeInput({ digits, setDigits, hasError, onComplete }) {
  const refs = useRef([]);
  const setAt = (i, val) => {
    const next = [...digits];
    next[i] = val;
    setDigits(next);
    if (val && i < digits.length - 1) refs.current[i + 1]?.focus();
    if (next.every((d) => d !== "")) onComplete?.(next.join(""));
  };
  const handleChange = (i, raw) => {
    const clean = toLatinDigits(raw).replace(/\D/g, "");
    if (clean.length > 1) {
      // چند رقم یک‌جا (پیست یا تکمیل خودکار پیامک)
      const next = [...digits];
      clean.slice(0, digits.length - i).split("").forEach((d, k) => (next[i + k] = d));
      setDigits(next);
      refs.current[Math.min(i + clean.length, digits.length - 1)]?.focus();
      if (next.every((d) => d !== "")) onComplete?.(next.join(""));
      return;
    }
    setAt(i, clean);
  };
  return (
    <div className="flex gap-2 justify-center" dir="ltr">
      {digits.map((c, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={c}
          autoFocus={i === 0}
          autoComplete={i === 0 ? "one-time-code" : "off"}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
          }}
          inputMode="numeric"
          style={{
            fontFamily: "Vazirmatn, sans-serif",
            background: "#17161A",
            borderColor: hasError ? "#D91E2B" : c ? "#D91E2B" : "#2a292e",
            color: "#F3EEE6",
          }}
          className="w-11 h-14 text-center text-xl font-bold rounded-xl border-2 outline-none"
        />
      ))}
    </div>
  );
}

function PasswordRules({ password, phone }) {
  const c = getPasswordChecks(password, phone);
  const rows = [
    [c.length, tr("حداقل ۸ کاراکتر")],
    [c.mix, tr("هم حرف و هم عدد داشته باشه")],
    [c.notPhone, String(phone || "").includes("@") ? tr("ایمیلت نباشه") : tr("شماره موبایلت نباشه")],
  ];
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      {rows.map(([passed, text]) => (
        <div key={text} className="flex items-center gap-2" style={{ fontFamily: "Vazirmatn, sans-serif", fontSize: 12, color: passed ? "#4ADE80" : "#8A8790" }}>
          <span style={{ width: 14, textAlign: "center" }}>{passed ? "✓" : "○"}</span>
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
}

// مراحل: mode = login | register | forgot  ،  stage = phone | code | password
function PasswordAuthFlow({ deviceId, onSuccess, onUseLegacy, onGuest, initialPhone }) {
  const [mode, setMode] = useState("login");
  const [stage, setStage] = useState("phone");
  const [phone, setPhone] = useState(initialPhone || "");
  const [method, setMethod] = useState("phone"); // "phone" | "email"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [digits, setDigits] = useState(Array(OTP_CODE_LENGTH).fill(""));
  const [proofToken, setProofToken] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState(null);
  const [conflict, setConflict] = useState(false);
  useBackStep(mode !== "login", () => (stage === "phone" ? goMode("login") : setStage(stage === "password" ? "code" : "phone")));
  const [resendLeft, setResendLeft] = useState(0);

  const normalizedPhone = normalizeIranPhone(toLatinDigits(phone));
  const phoneValid = isValidIranPhone(normalizedPhone);
  const isEmail = method === "email";
  const normalizedEmail = email.trim().toLowerCase();
  const emailValid = isValidEmail(normalizedEmail) && normalizedEmail.length <= 254;
  const acctId = isEmail ? normalizedEmail : normalizedPhone; // شناسه‌ی حساب
  const acctValid = isEmail ? emailValid : phoneValid;
  const purpose = mode === "forgot" ? "reset" : "register";

  useEffect(() => {
    if (resendLeft <= 0) return;
    const id = setTimeout(() => setResendLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendLeft]);

  const clearError = () => {
    setError("");
    setErrorCode(null);
  };

  const fail = (err) => {
    setError(err.message || tr("خطایی رخ داد. دوباره امتحان کن"));
    setErrorCode(err.code || null);
  };

  const goMode = (nextMode) => {
    setMode(nextMode);
    setStage("phone");
    setPassword("");
    setConfirm("");
    setDigits(Array(OTP_CODE_LENGTH).fill(""));
    setProofToken(null);
    setConflict(false);
    clearError();
  };

  const run = async (fn) => {
    clearError();
    setLoading(true);
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  };

  // ورود با رمز
  const handleLogin = (force) =>
    run(async () => {
      try {
        const data = await apiPasswordLogin(acctId, password, deviceId, force, acctId);
        onSuccess(data);
      } catch (err) {
        if (err.code === "DEVICE_CONFLICT") {
          setConflict(true);
          setError(err.message);
          return;
        }
        throw err;
      }
    });

  // ارسال کد (ثبت‌نام یا فراموشی)
  const handleSendCode = () =>
    run(async () => {
      await apiOtpSend(acctId, purpose);
      setDigits(Array(OTP_CODE_LENGTH).fill(""));
      setStage("code");
      setResendLeft(60);
    });

  const handleResend = () =>
    run(async () => {
      await apiOtpSend(acctId, purpose);
      setDigits(Array(OTP_CODE_LENGTH).fill(""));
      setResendLeft(60);
    });

  const handleVerifyCode = (codeOverride) =>
    run(async () => {
      const code = codeOverride || digits.join("");
      const data = await apiOtpVerify(acctId, code, purpose);
      setProofToken(data.proofToken);
      setStage("password");
    });

  const handleSetPassword = (force) =>
    run(async () => {
      if (!isPasswordAcceptable(password, acctId)) throw new Error(tr("رمز عبور شرایط لازم رو نداره"));
      if (password !== confirm) throw new Error(tr("تکرار رمز عبور با رمز اصلی یکی نیست"));
      try {
        const data =
          mode === "forgot"
            ? await apiResetPassword(proofToken, password, deviceId, acctId)
            : await apiRegisterAccount(proofToken, password, deviceId, force, acctId);
        onSuccess(data);
      } catch (err) {
        if (err.code === "DEVICE_CONFLICT") {
          setConflict(true);
          setError(err.message);
          return;
        }
        if (err.code === "PROOF_INVALID") {
          // مهلت تایید شماره تموم شده؛ از اول
          setStage("phone");
          setProofToken(null);
          setDigits(Array(OTP_CODE_LENGTH).fill(""));
        }
        throw err;
      }
    });

  const switchMethod = (k) => {
    if (k === method) return;
    setMethod(k);
    clearError();
    setConflict(false);
  };
  const idField = (onEnter, autoFocus) =>
    isEmail ? (
      <AuthEmailField value={email} onChange={(v) => { setEmail(v); clearError(); setConflict(false); }} onEnter={onEnter} hasError={Boolean(error)} autoFocus={autoFocus} />
    ) : (
      <AuthPhoneField value={phone} onChange={(v) => { setPhone(v); clearError(); setConflict(false); }} onEnter={onEnter} hasError={Boolean(error)} autoFocus={autoFocus} />
    );
  const idLabel = isEmail ? tr("ایمیل") : tr("شماره موبایل");

  const label = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };
  const primaryBtn = (enabled) => ({
    fontFamily: "Vazirmatn, sans-serif",
    background: enabled ? "#D91E2B" : "#3a2226",
    color: enabled ? "#F3EEE6" : "#7a5a5d",
  });
  const linkBtn = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };

  const errorBox = error ? (
    <div className="mb-4">
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs leading-6">
        {error}
      </p>
      {errorCode === "ACCOUNT_EXISTS" && (
        <button onClick={() => goMode("login")} style={linkBtn} className="text-xs font-bold mt-1">
          {tr("رفتن به صفحه‌ی ورود")}</button>
      )}
      {errorCode === "NO_ACCOUNT" && (
        <button onClick={() => goMode("register")} style={linkBtn} className="text-xs font-bold mt-1">
          {tr("ثبت‌نام")}</button>
      )}
      {errorCode === "NO_PASSWORD" && (
        <div className="flex gap-4 mt-1">
          <button onClick={() => goMode("register")} style={linkBtn} className="text-xs font-bold">
            {tr("تعیین رمز عبور")}</button>
          {!isEmail && (
            <button onClick={() => onUseLegacy?.(normalizedPhone)} style={linkBtn} className="text-xs font-bold">
              {tr("ورود با کد پیامکی")}</button>
          )}
        </div>
      )}
    </div>
  ) : null;

  const conflictBox = (onForce) => (
    <div className="rounded-xl p-4 mb-4" style={{ background: "#3C2A2F", border: "1px solid rgba(217,30,43,0.35)" }}>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6 mb-3 text-center">
        {tr("این حساب همین الان روی یه گوشی دیگه بازه. هر حساب فقط می‌تونه روی یه دستگاه فعال باشه.")}</p>
      <button
        onClick={onForce}
        disabled={loading}
        style={{ fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE", color: "#0B0B0D" }}
        className="w-full rounded-lg py-2.5 text-xs font-bold"
      >
        {loading ? tr("در حال ورود…") : tr("خروج از دستگاه قبلی و ورود اینجا")}
      </button>
    </div>
  );

  const header = (
    <div className="flex items-center gap-2 mb-6">
      {mode === "login" ? (
        <img src={SPLASH_LOGO_SRC} alt="NASERI" className="w-8 h-8 object-contain" />
      ) : (
        <button
          onClick={() => (stage === "phone" ? goMode("login") : setStage(stage === "password" ? "code" : "phone"))}
          style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
          className="text-sm rounded-lg px-3 py-1.5 font-bold"
        >
          {tr("‹ بازگشت")}</button>
      )}
      {DEMO_MODE && (
        <span
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#424245", border: "1px solid rgba(243,238,230,0.4)", fontSize: "9px" }}
          className="rounded-full px-2 py-1 mr-auto"
        >
          {tr("حالت آزمایشی")}</span>
      )}
    </div>
  );

  // ----- ورود -----
  if (mode === "login") {
    const canLogin = acctValid && password.length > 0 && !loading && Boolean(deviceId);
    return (
      <div className="flex-1 flex flex-col px-6 pt-4 overflow-y-auto" dir={APP_DIR}>
        {header}
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.3 }} className="text-3xl font-black mb-2">
          {tr("وارد رینگ شو.")}</h1>
        <p style={label} className="text-sm mb-6 leading-7">
          {isEmail ? tr("با ایمیل و رمز عبورت وارد شو.") : tr("با شماره موبایل و رمز عبورت وارد شو.")}</p>

        <AuthMethodTabs method={method} onChange={switchMethod} />
        <label style={label} className="text-xs mb-2 block">{idLabel}</label>
        <div className="mb-4">
          {idField(undefined, false)}
        </div>

        <label style={label} className="text-xs mb-2 block">{tr("رمز عبور")}</label>
        <div className="mb-2">
          <AuthPasswordField
            value={password}
            onChange={(v) => { setPassword(v); clearError(); setConflict(false); }}
            onEnter={() => canLogin && handleLogin(false)}
            placeholder={tr("رمز عبور")}
            autoComplete="current-password"
            hasError={Boolean(error)}
          />
        </div>

        <div className="flex justify-start mb-5">
          <button onClick={() => goMode("forgot")} style={linkBtn} className="text-xs font-bold">
            {tr("رمزت رو فراموش کردی؟")}</button>
        </div>

        {errorBox}
        {conflict ? (
          conflictBox(() => handleLogin(true))
        ) : (
          <button onClick={() => handleLogin(false)} disabled={!canLogin} style={primaryBtn(canLogin)} className="w-full rounded-xl py-4 font-bold text-base transition-colors mb-4">
            {loading ? tr("در حال ورود…") : tr("ورود")}
          </button>
        )}

        <p style={label} className="text-sm text-center mb-3">
          {tr("حساب نداری؟")}{" "}
          <button onClick={() => goMode("register")} style={linkBtn} className="font-bold">
            {tr("ثبت‌نام")}</button>
        </p>

        {onGuest && (
          <button
            onClick={onGuest}
            data-testid="guest-login"
            className="w-full rounded-xl py-3 font-bold text-sm mb-2"
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "transparent", border: "1px solid #4DA3FF" }}
          >
            {tr("ورود به‌عنوان مهمان")}
          </button>
        )}

        <div className="mt-auto mb-6" />
      </div>
    );
  }

  const isForgot = mode === "forgot";

  // ----- مرحله‌ی ۱: شماره -----
  if (stage === "phone") {
    const canSend = acctValid && !loading;
    return (
      <div className="flex-1 flex flex-col px-6 pt-4 overflow-y-auto" dir={APP_DIR}>
        {header}
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.3 }} className="text-2xl font-black mb-2">
          {isForgot ? tr("بازیابی رمز عبور") : tr("ساخت حساب")}
        </h1>
        <p style={label} className="text-sm mb-6 leading-7">
          {isForgot
            ? isEmail
              ? tr("ایمیلی که با اون ثبت‌نام کردی رو وارد کن تا یه کد تایید برات ایمیل کنیم.")
              : tr("شماره‌ای که با اون ثبت‌نام کردی رو وارد کن تا یه کد تایید برات پیامک کنیم.")
            : isEmail
            ? tr("ایمیلت رو وارد کن تا یه کد تایید برات ایمیل کنیم. بعدش رمز عبورت رو انتخاب می‌کنی.")
            : tr("شماره موبایلت رو وارد کن تا یه کد تایید برات پیامک کنیم. بعدش رمز عبورت رو انتخاب می‌کنی.")}
        </p>
        <AuthMethodTabs method={method} onChange={switchMethod} />
        <label style={label} className="text-xs mb-2 block">{idLabel}</label>
        <div className="mb-3">
          {idField(() => canSend && handleSendCode(), true)}
        </div>
        {errorBox}
        <button onClick={handleSendCode} disabled={!canSend} style={primaryBtn(canSend)} className="w-full rounded-xl py-4 font-bold text-base transition-colors mb-4 mt-2">
          {loading ? tr("در حال ارسال…") : tr("دریافت کد تایید")}
        </button>
        <p style={label} className="text-sm text-center">
          {isForgot ? tr("یادت اومد؟") : tr("قبلاً ثبت‌نام کردی؟")}{" "}
          <button onClick={() => goMode("login")} style={linkBtn} className="font-bold">
            {tr("ورود")}</button>
        </p>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs text-center leading-6 mt-auto mb-6">
          {tr("با ادامه، شرایط استفاده و حریم خصوصی رو می‌پذیری.")}</p>
      </div>
    );
  }

  // ----- مرحله‌ی ۲: کد پیامکی -----
  if (stage === "code") {
    const filled = digits.every((d) => d !== "");
    return (
      <div className="flex-1 flex flex-col px-6 pt-4 overflow-y-auto" dir={APP_DIR}>
        {header}
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-2xl font-black mb-2">
          {tr("کد تایید رو وارد کن")}</h1>
        <p style={label} className="text-sm mb-6 leading-7">
          {isEmail
            ? trNode("کد {n} رقمی به ایمیل {email} ارسال شد. اگه نیومد، پوشه‌ی اسپم رو هم نگاه کن.", {
                n: OTP_CODE_LENGTH.toLocaleString(NUM_LOCALE),
                email: <span style={{ color: "#F3EEE6", direction: "ltr", display: "inline-block" }}>{normalizedEmail}</span>,
              })
            : trNode("کد {n} رقمی به شماره {phone} پیامک شد.", {
                n: OTP_CODE_LENGTH.toLocaleString(NUM_LOCALE),
                phone: <span style={{ color: "#F3EEE6", direction: "ltr", display: "inline-block" }}>{normalizedPhone}</span>,
              })}
        </p>
        <div className="mb-4">
          <AuthCodeInput digits={digits} setDigits={(d) => { setDigits(d); clearError(); }} hasError={Boolean(error)} onComplete={(code) => !loading && handleVerifyCode(code)} />
        </div>
        <div className="text-center">{errorBox}</div>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs text-center mb-6">
          {resendLeft > 0 ? (
            <span dir="ltr" style={{ display: "inline-block" }}>
              {tr("ارسال مجدد تا {time}", {
                time: `${String(Math.floor(resendLeft / 60)).padStart(2, "0")}:${String(resendLeft % 60).padStart(2, "0")}`,
              })}
            </span>
          ) : (
            <>
              {tr("کد رو دریافت نکردی؟")}{" "}
              <button onClick={handleResend} disabled={loading} style={linkBtn}>
                {tr("ارسال مجدد")}</button>
            </>
          )}
        </p>
        <button onClick={() => handleVerifyCode()} disabled={!filled || loading} style={primaryBtn(filled && !loading)} className="w-full rounded-xl py-4 font-bold text-base transition-colors">
          {loading ? tr("در حال بررسی…") : tr("تایید")}
        </button>
        <button onClick={() => { setStage("phone"); clearError(); }} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs underline mt-4">
          {isEmail ? tr("ویرایش ایمیل") : tr("ویرایش شماره")}</button>
      </div>
    );
  }

  // ----- مرحله‌ی ۳: انتخاب رمز -----
  const passwordOk = isPasswordAcceptable(password, acctId);
  const matches = password.length > 0 && password === confirm;
  const canSubmit = passwordOk && matches && !loading && Boolean(deviceId);
  return (
    <div className="flex-1 flex flex-col px-6 pt-4 overflow-y-auto" dir={APP_DIR}>
      {header}
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.3 }} className="text-2xl font-black mb-2">
        {isForgot ? tr("رمز عبور جدید") : tr("رمز عبورت رو انتخاب کن")}
      </h1>
      <p style={label} className="text-sm mb-6 leading-7">
        {isForgot
          ? tr("با ثبت رمز جدید، اگه روی گوشی دیگه‌ای وارد شده باشی از اون خارج می‌شی.")
          : isEmail
          ? tr("ایمیلت تایید شد. این رمز رو برای ورودهای بعدی لازم داری.")
          : tr("شماره‌ات تایید شد. این رمز رو برای ورودهای بعدی لازم داری.")}
      </p>

      <label style={label} className="text-xs mb-2 block">{isForgot ? tr("رمز عبور جدید") : tr("رمز عبور")}</label>
      <AuthPasswordField value={password} onChange={(v) => { setPassword(v); clearError(); setConflict(false); }} placeholder={tr("رمز عبور")} autoComplete="new-password" hasError={false} />
      <PasswordRules password={password} phone={acctId} />

      <label style={label} className="text-xs mb-2 mt-5 block">{tr("تکرار رمز عبور")}</label>
      <AuthPasswordField
        value={confirm}
        onChange={(v) => { setConfirm(v); clearError(); }}
        onEnter={() => canSubmit && handleSetPassword(false)}
        placeholder={tr("تکرار رمز عبور")}
        autoComplete="new-password"
        hasError={confirm.length > 0 && !matches}
      />
      {confirm.length > 0 && !matches && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs mt-2">
          {tr("تکرار رمز با رمز اصلی یکی نیست")}</p>
      )}

      <div className="mt-5">{errorBox}</div>
      {conflict ? (
        conflictBox(() => handleSetPassword(true))
      ) : (
        <button onClick={() => handleSetPassword(false)} disabled={!canSubmit} style={primaryBtn(canSubmit)} className="w-full rounded-xl py-4 font-bold text-base transition-colors mb-6">
          {loading ? tr("در حال ذخیره…") : isForgot ? tr("ثبت رمز جدید و ورود") : tr("ساخت حساب و ورود")}
        </button>
      )}
    </div>
  );
}

function SignupScreen({ contact, setContact, method, setMethod, onSubmit, onUsePassword }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const contactValid = isValidIdentifier(contact.trim(), method);

  const handleSubmit = async () => {
    setError("");
    setLoading(true);
    try {
      await onSubmit();
    } catch (err) {
      setError(err.message || tr("ارسال کد با خطا مواجه شد"));
    } finally {
      setLoading(false);
    }
  };

  const switchMethod = (next) => {
    if (next === method) return;
    setMethod(next);
    setContact("");
    setError("");
  };

  return (
    <div className="flex-1 flex flex-col px-6 pt-4" dir={APP_DIR}>
      <div className="flex items-center gap-2 mb-8">
        <img src={SPLASH_LOGO_SRC} alt="NASERI" className="w-8 h-8 object-contain" />
        {DEMO_MODE && (
          <span
            style={{
              fontFamily: "Vazirmatn, sans-serif",
              color: "#F3EEE6",
              background: "#424245",
              border: "1px solid rgba(243,238,230,0.4)",
              fontSize: "9px",
            }}
            className="rounded-full px-2 py-1 mr-auto"
          >
            {tr("حالت آزمایشی")}</span>
        )}
      </div>

      <h1
        style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.3 }}
        className="text-3xl font-black mb-2"
      >
        {tr("وارد رینگ شو.")}</h1>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm mb-6 leading-7">
        {tr("با ایمیل یا شماره موبایلت ثبت‌نام کن و برنامه تمرینی حرفه‌ای بوکس رو شروع کن.")}</p>

      <div
        className="flex rounded-xl p-1 mb-6"
        style={{ background: "#17161A", border: "1px solid #2a292e" }}
      >
        <button
          onClick={() => switchMethod("email")}
          style={{
            fontFamily: "Vazirmatn, sans-serif",
            background: method === "email" ? "#D91E2B" : "transparent",
            color: method === "email" ? "#F3EEE6" : "#8A8790",
          }}
          className="flex-1 rounded-lg py-2.5 text-sm font-bold transition-colors"
        >
          {tr("ایمیل")}</button>
        <button
          onClick={() => switchMethod("phone")}
          style={{
            fontFamily: "Vazirmatn, sans-serif",
            background: method === "phone" ? "#D91E2B" : "transparent",
            color: method === "phone" ? "#F3EEE6" : "#8A8790",
          }}
          className="flex-1 rounded-lg py-2.5 text-sm font-bold transition-colors"
        >
          {tr("شماره موبایل")}</button>
      </div>

      <label
        style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
        className="text-xs mb-2 block"
      >
        {method === "email" ? tr("ایمیل") : tr("شماره موبایل")}
      </label>
      <div
        className="flex items-center rounded-xl px-4 py-3.5 mb-2 border"
        style={{ background: "#17161A", borderColor: error ? "#D91E2B" : "#2a292e" }}
      >
        {method === "phone" && (
          <>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", marginInlineEnd: "0.75rem" }} className="text-sm font-semibold">
              +98
            </span>
            <div className="w-px h-5" style={{ background: "#2a292e", marginInlineEnd: "0.75rem" }} />
          </>
        )}
        <input
          type={method === "email" ? "email" : "tel"}
          inputMode={method === "email" ? "email" : "numeric"}
          autoComplete={method === "email" ? "email" : "tel"}
          placeholder={method === "email" ? "example@email.com" : "912 345 6789"}
          value={contact}
          onChange={(e) =>
            setContact(
              method === "email" ? e.target.value.replace(/\s/g, "") : e.target.value.replace(/[^\d\s]/g, "")
            )
          }
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
          className="bg-transparent outline-none flex-1 text-base tracking-wider"
          dir="ltr"
        />
      </div>
      <p
        style={{ fontFamily: "Vazirmatn, sans-serif", color: error ? "#D91E2B" : "#55535a" }}
        className="text-xs mb-8"
      >
        {error ||
          (DEMO_MODE
            ? tr("حالت آزمایشی: هر کد ۴ رقمی دلخواه رو قبول می‌کنه.")
            : method === "email"
            ? tr("کد تایید برای همین ایمیل ارسال می‌شود.")
            : tr("کد تایید برای همین شماره پیامک می‌شود."))}
      </p>

      <button
        onClick={handleSubmit}
        disabled={!contactValid || loading}
        style={{
          fontFamily: "Vazirmatn, sans-serif",
          background: contactValid && !loading ? "#D91E2B" : "#3a2226",
          color: contactValid && !loading ? "#F3EEE6" : "#7a5a5d",
        }}
        className="w-full rounded-xl py-4 font-bold text-base transition-colors mb-4"
      >
        {loading ? tr("در حال ارسال…") : tr("دریافت کد تایید")}
      </button>

      {onUsePassword && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm text-center mb-3">
          {tr("با شماره موبایل و رمز عبور وارد می‌شی؟")}{" "}
          <button onClick={onUsePassword} style={{ color: "#F3EEE6" }} className="font-bold">
            {tr("ورود با رمز عبور")}</button>
        </p>
      )}

      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs text-center leading-6 mt-auto mb-6">
        {tr("با ادامه، شرایط استفاده و حریم خصوصی رو می‌پذیری.")}</p>
    </div>
  );
}

// ---------- Screen 2: OTP verification ----------
function OtpScreen({ contact, method, onVerify, code, setCode }) {
  const inputsRef = useRef([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resending, setResending] = useState(false);
  const [deviceConflict, setDeviceConflict] = useState(false);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(120); // ثانیه‌شمار ۲ دقیقه‌ای قبل از فعال شدن «ارسال مجدد»

  useEffect(() => {
    if (resendSecondsLeft <= 0) return;
    const timer = setTimeout(() => setResendSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendSecondsLeft]);

  const handleChange = (i, val) => {
    if (!/^\d?$/.test(val)) return;
    setError("");
    setDeviceConflict(false);
    const next = [...code];
    next[i] = val;
    setCode(next);
    if (val && i < 3) inputsRef.current[i + 1]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === "Backspace" && !code[i] && i > 0) {
      inputsRef.current[i - 1]?.focus();
    }
  };

  const filled = code.every((c) => c !== "");

  const handleVerify = async (force) => {
    setError("");
    setLoading(true);
    try {
      await onVerify.next(code.join(""), force);
      setDeviceConflict(false);
    } catch (err) {
      if (err.code === "DEVICE_CONFLICT") {
        setDeviceConflict(true);
        setError(err.message);
      } else {
        setError(err.message || tr("کد وارد شده اشتباه است"));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setDeviceConflict(false);
    setResending(true);
    try {
      await onVerify.resend();
      setResendSecondsLeft(120);
    } catch (err) {
      setError(err.message || tr("ارسال دوباره کد با خطا مواجه شد"));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-6 pt-4" dir={APP_DIR}>
      <button
        onClick={onVerify.back}
        style={{
          color: "#0B0B0D",
          fontFamily: "Vazirmatn, sans-serif",
          background: "#DAD6CE",
        }}
        className="self-start text-sm mb-8 rounded-lg px-3 py-1.5 font-bold"
      >
        {tr("‹ بازگشت")}</button>

      <div
        className="w-24 h-24 rounded-full flex items-center justify-center mb-6 overflow-hidden mx-auto"
        style={{ background: "#3F292F", border: "1px solid rgba(217,30,43,0.4)" }}
      >
        <img src={SPLASH_LOGO_SRC} alt="NASERI" className="w-20 h-20 object-contain" />
      </div>

      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-2xl font-black mb-2">
        {tr("کد تایید رو وارد کن")}</h1>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm mb-8 leading-7">
        {trNode(method === "email" ? tr("کد ۴ رقمی به ایمیل {contact} ارسال شد.") : tr("کد ۴ رقمی به شماره {contact} پیامک شد."), {
          contact: <span style={{ color: "#F3EEE6", direction: "ltr", display: "inline-block" }}>{contact || "example@email.com"}</span>,
        })}
      </p>

      <div className="flex gap-3 mb-3 justify-center" dir="ltr">
        {code.map((c, i) => (
          <input
            key={i}
            ref={(el) => (inputsRef.current[i] = el)}
            value={c}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            inputMode="numeric"
            maxLength={1}
            style={{
              fontFamily: "Vazirmatn, sans-serif",
              background: "#17161A",
              borderColor: error ? "#D91E2B" : c ? "#D91E2B" : "#2a292e",
              color: "#F3EEE6",
            }}
            className="w-14 h-16 text-center text-2xl font-bold rounded-xl border-2 outline-none"
          />
        ))}
      </div>

      {error && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs text-center mb-3">
          {error}
        </p>
      )}

      {deviceConflict ? (
        <div
          className="rounded-xl p-4 mb-6"
          style={{ background: "#3C2A2F", border: "1px solid rgba(217,30,43,0.35)" }}
        >
          <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6 mb-3 text-center">
            {tr("این حساب همین الان روی یه گوشی دیگه بازه. هر حساب فقط می‌تونه روی یه دستگاه فعال باشه.")}</p>
          <button
            onClick={() => handleVerify(true)}
            disabled={loading}
            style={{ fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE", color: "#0B0B0D" }}
            className="w-full rounded-lg py-2.5 text-xs font-bold"
          >
            {loading ? tr("در حال ورود…") : tr("خروج از دستگاه قبلی و ورود اینجا")}
          </button>
        </div>
      ) : (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs text-center mb-10">
          {resendSecondsLeft > 0 ? (
            <span dir="ltr" style={{ display: "inline-block" }}>
              {tr("ارسال مجدد تا {time}", {
                time: `${String(Math.floor(resendSecondsLeft / 60)).padStart(2, "0")}:${String(resendSecondsLeft % 60).padStart(2, "0")}`,
              })}
            </span>
          ) : (
            <>
              {tr("کد رو دریافت نکردی؟")}{" "}
              <button onClick={handleResend} disabled={resending} style={{ color: "#F3EEE6" }}>
                {resending ? tr("در حال ارسال…") : tr("ارسال مجدد")}
              </button>
            </>
          )}
        </p>
      )}

      {!deviceConflict && (
        <button
          onClick={() => handleVerify(false)}
          disabled={!filled || loading}
          style={{
            fontFamily: "Vazirmatn, sans-serif",
            background: filled && !loading ? "#D91E2B" : "#3a2226",
            color: filled && !loading ? "#F3EEE6" : "#7a5a5d",
          }}
          className="w-full rounded-xl py-4 font-bold text-base transition-colors"
        >
          {loading ? tr("در حال بررسی…") : tr("تایید و ورود")}
        </button>
      )}
    </div>
  );
}

// ---------- Screen 3: Professional Profile ----------
function CameraIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </svg>
  );
}

function PencilIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

function BellIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

// وضعیت اشتراک برای نمایش در پروفایل (بدون اشتراک = برنزی، مثل صفحه‌ی اشتراک)
const PLAN_DISPLAY = {
  none: { label: tr("برنزی"), color: "#CD7F32" },
  silver: { label: tr("اشتراک ویژه"), color: "#E0A82E" },
  gold: { label: tr("اشتراک ویژه"), color: "#E0A82E" },
};

// جعبه‌ی نورانی (بک‌لایت): حاشیه‌ی رنگی + درخشش بیرونی و داخلی؛ رنگ هر جعبه جدا انتخاب می‌شه
const glowBox = (c, strong) => ({
  background: `linear-gradient(160deg, color-mix(in srgb, ${c} 13%, #17161A) 0%, #17161A 55%, #121115 100%)`,
  border: `1px solid ${c}`,
  boxShadow: `0 0 ${strong ? 24 : 16}px ${c}66, inset 0 1px 0 rgba(255,255,255,0.07), inset 0 0 20px ${c}18`,
});

function ProfileScreen({ sessionsCount, badgeUnlocked, progressPercent, practiceMinutes, profileName, profileImage, onNameChange, onImageChange, nextLesson, reminder, onSetReminder, plan, planExpiresAt, accountContact, authToken, isGuest, onOpenJourney }) {
  const planInfo = PLAN_DISPLAY[plan] || PLAN_DISPLAY.none;
  const hasPaidPlan = hasSub(plan);
  const daysLeft = hasPaidPlan && planExpiresAt ? Math.max(0, Math.ceil((planExpiresAt - Date.now()) / 86400000)) : null;
  const BOXER_LEVELS = [tr("مبتدی"), tr("متوسط"), tr("حرفه‌ای")];
  const chaptersCompleted = [badgeUnlocked?.basic, badgeUnlocked?.advanced, badgeUnlocked?.extra].filter(Boolean).length;
  const boxerLevel = BOXER_LEVELS[Math.min(chaptersCompleted, BOXER_LEVELS.length - 1)];

  const stats = [
    { label: tr("جلسه تمرین"), value: String(sessionsCount ?? 0) },
    { label: tr("تایم، تمرین کردن"), value: tr("{n} دقیقه", { n: practiceMinutes ?? 0 }) },
    { label: tr("سطح بوکسور"), value: boxerLevel },
  ];

  const badges = [
    { name: tr("گارد طلایی"), image: BADGE1_SRC, unlocked: Boolean(badgeUnlocked?.basic) },
    { name: tr("دستکش طلایی"), image: BADGE2_SRC, unlocked: Boolean(badgeUnlocked?.advanced) },
    { name: tr("رینگ طلایی"), image: BADGE3_SRC, unlocked: Boolean(badgeUnlocked?.extra) },
    { name: tr("مبارز تکنیکی"), image: BADGE4_SRC, unlocked: Boolean(badgeUnlocked?.fight) },
    { name: tr("آماده قهرمانی"), image: BADGE5_SRC, unlocked: Boolean(badgeUnlocked?.partner) },
    { name: tr("بوکسور جهانی"), image: BADGE6_SRC, unlocked: Boolean(badgeUnlocked?.focus) },
  ];

  const fileRef = useRef(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profileName || "");

  // اسم جلسه‌ی بعدی از روی آخرین ویدیویی که کاربر بازش کرده محاسبه می‌شه (توی App)
  const nextSessionTitle = nextLesson ? nextLesson.title : tr("مرور تمرین‌های قبلی");
  const reminderTime = reminder?.time || "18:00";
  const reminderEnabled = Boolean(reminder?.enabled);
  const reminderDayWord = nextReminderDate(reminderTime).getDate() === new Date().getDate() ? tr("امروز") : tr("فردا");
  const [showTimePicker, setShowTimePicker] = useState(false);
  useBackStep(isEditingName, () => setIsEditingName(false));
  useBackStep(showTimePicker, () => setShowTimePicker(false));
  const [timeDraft, setTimeDraft] = useState(reminderTime);

  const handleSetReminder = async () => {
    const status = await onSetReminder?.(timeDraft);
    if (status === "denied") {
      alert(tr("برای فعال کردن یادآور، اجازه‌ی نوتیفیکیشن رو از تنظیمات گوشی بدید."));
      return;
    }
    setShowTimePicker(false);
  };

  const displayName = profileName || tr("نام و نام خانوادگی");
  const initial = displayName.trim().charAt(0) || tr("؟");

  const [photoBusy, setPhotoBusy] = useState(false);

  const handlePickPhoto = () => {
    if (!photoBusy) fileRef.current?.click();
  };

  const handlePhotoFile = async (e) => {
    const file = e.target.files?.[0];
    // اجازه بده همون فایل دوباره هم قابل انتخاب باشه
    e.target.value = "";
    if (!file || photoBusy) return;
    setPhotoBusy(true);
    try {
      onImageChange(await makeAvatarDataUrl(file));
    } catch (err) {
      alert(
        err.message === "PHOTO_TOO_LARGE"
          ? tr("حجم این عکس خیلی زیاده. یه عکس کم‌حجم‌تر انتخاب کن.")
          : tr("این عکس قابل استفاده نیست. یه عکس دیگه انتخاب کن.")
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const startEditName = () => {
    setNameDraft(displayName === tr("نام و نام خانوادگی") ? "" : displayName);
    setIsEditingName(true);
  };

  const saveName = () => {
    const cleaned = sanitizeUserText(nameDraft, 40);
    if (cleaned) onNameChange(cleaned);
    setIsEditingName(false);
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-2 pb-6" dir={APP_DIR}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm">
          {tr("پروفایل حرفه‌ای")}</span>
        <div className="flex items-center gap-1.5">
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-semibold tracking-wider">
            PRO
          </span>
          <div className="w-2 h-2 rounded-full" style={{ background: "#F3EEE6" }} />
        </div>
      </div>

      {/* Avatar + belt ring */}
      <div className="flex flex-col items-center mb-6">
        <div
          className="relative w-28 h-28 rounded-full flex items-center justify-center mb-4"
          style={{
            background: "conic-gradient(from 90deg, #F3EEE6, #D91E2B, #F3EEE6)",
            padding: "3px",
          }}
        >
          <div
            className="w-full h-full rounded-full flex items-center justify-center text-3xl font-black overflow-hidden"
            style={{ background: "#17161A", color: "#F3EEE6", fontFamily: "Vazirmatn, sans-serif" }}
          >
            {profileImage ? (
              <img src={profileImage} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              initial
            )}
          </div>
          <button
            onClick={handlePickPhoto}
            className="absolute rounded-full flex items-center justify-center"
            style={{
              width: "30px",
              height: "30px",
              background: "#D91E2B",
              border: "2px solid #0B0B0D",
              bottom: "2px",
              left: "2px",
            }}
          >
            <CameraIcon className="w-4 h-4" style={{ color: "#F3EEE6" }} />
          </button>
          <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoFile} className="hidden" />
        </div>

        {isEditingName ? (
          <div className="flex items-center gap-2 mb-1">
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveName()}
              placeholder={tr("نام و نام خانوادگی")}
              maxLength={40}
              style={{
                fontFamily: "Vazirmatn, sans-serif",
                color: "#F3EEE6",
                background: "#17161A",
                border: "1px solid #D91E2B",
              }}
              className="text-lg font-bold text-center rounded-lg px-3 py-1.5 outline-none"
            />
            <button
              onClick={saveName}
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
              className="text-xs font-bold"
            >
              {tr("ثبت")}</button>
          </div>
        ) : (
          <button onClick={startEditName} className="flex items-center gap-1.5 mb-1">
            <h2 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xl font-black">
              {displayName}
            </h2>
            <PencilIcon className="w-3.5 h-3.5" style={{ color: "#55535a" }} />
          </button>
        )}

        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
          {tr("مربی: یزدان ناصری گهر · باشگاه آنلاین")}</p>
      </div>

      {/* اطلاعات حساب: اشتراک فعلی، شماره حساب، اعتبار اشتراک */}
      <div data-testid="account-info" className="rounded-2xl mb-6 overflow-hidden" style={glowBox("#4DA3FF", true)}>
        {[
          {
            key: "plan",
            label: tr("اشتراک فعلی"),
            value: (
              <span className="flex items-center gap-2 font-bold" style={{ color: planInfo.color }}>
                <span className="inline-block rounded-full" style={{ width: "9px", height: "9px", background: planInfo.color, boxShadow: `0 0 8px ${planInfo.color}` }} />
                {planInfo.label}
              </span>
            ),
          },
          {
            key: "account",
            label: tr("شماره حساب"),
            value: (
              <span dir="ltr" style={{ fontFamily: "Vazirmatn, sans-serif", letterSpacing: "0.05em", color: "#F3EEE6" }}>
                {accountContact || "—"}
              </span>
            ),
          },
          {
            key: "expiry",
            label: tr("اعتبار اشتراک"),
            value: hasPaidPlan && planExpiresAt ? (
              <span className="flex flex-col items-end" style={{ color: "#F3EEE6" }}>
                <span>{formatExpiryDate(planExpiresAt)}</span>
                <span style={{ color: daysLeft <= 14 ? "#D91E2B" : "#8A8790", fontSize: "11px" }}>
                  {tr("{n} روز مانده", { n: daysLeft.toLocaleString(NUM_LOCALE) })}
                </span>
              </span>
            ) : (
              <span style={{ color: "#F3EEE6" }}>{tr("اشتراک فعال نداری")}</span>
            ),
          },
        ].map((row, i) => (
          <div
            key={row.key}
            data-testid={`account-row-${row.key}`}
            className="flex items-center justify-between px-4 py-3.5"
            style={{ borderTop: i === 0 ? "none" : "1px solid rgba(77,163,255,0.18)", fontFamily: "Vazirmatn, sans-serif", fontSize: "14px" }}
          >
            <span style={{ color: "#F3EEE6", fontWeight: 700 }}>{row.label}</span>
            {row.value}
          </div>
        ))}
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-2.5 mb-6">
        {stats.map((s, i) => {
          const c = "#4DA3FF";
          return (
          <div
            key={s.label}
            className="rounded-xl py-4 px-2 text-center"
            style={glowBox(c)}
          >
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-2xl font-bold mb-1">
              {s.value}
            </div>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: "11px", fontWeight: 700 }} className="leading-4">
              {s.label}
            </div>
          </div>
          );
        })}
      </div>

      <div className="mb-6"><JourneyProfileBox accountId={accountContact} authToken={authToken} isGuest={isGuest} onOpen={onOpenJourney} /></div>

      <RopeDivider />

      {/* Level progress */}
      <div className="mb-6 mt-3 rounded-2xl p-4" style={glowBox("#D91E2B")}>
        <div className="flex justify-between items-center mb-2">
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">
            {tr("سطح: {level}", { level: boxerLevel })}
          </span>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
            {progressPercent}%
          </span>
        </div>
        <div className="h-3 rounded-full overflow-hidden" style={{ background: "#0B0B0D", border: "1px solid #2a292e" }}>
          <div
            className="h-full rounded-full"
            style={{ width: `${progressPercent}%`, background: "linear-gradient(90deg,#1FA855,#3DE08A)", boxShadow: "0 0 10px rgba(243,238,230,0.7)" }}
          />
        </div>
      </div>

      {/* Badges */}
      <div className="mb-6 rounded-2xl p-4" style={glowBox("#F3EEE6")}>
        <h3 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 0 10px rgba(243,238,230,0.5)" }} className="text-sm font-black mb-4">
          {tr("نشان‌های افتخار")}</h3>
        <div className="grid grid-cols-3 gap-4">
          {badges.map((b) => {
            const Icon = b.icon;
            return (
              <div key={b.name} className="flex flex-col items-center gap-2">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center overflow-hidden"
                  style={{
                    background: b.unlocked ? "conic-gradient(from 90deg, #F3EEE6, #D91E2B, #F3EEE6)" : "#17161A",
                    padding: b.unlocked ? "2.5px" : "0",
                    boxShadow: b.unlocked ? "0 0 14px rgba(243,238,230,0.5)" : "none",
                    border: b.unlocked ? "none" : "1px solid #2a292e",
                  }}
                >
                  <div
                    className="w-full h-full rounded-full flex items-center justify-center overflow-hidden"
                    style={{ background: b.image ? "#000" : b.unlocked ? "#17161A" : "transparent" }}
                  >
                    {b.image ? (
                      <img
                        src={b.image}
                        alt={b.name}
                        className="w-full h-full object-cover"
                        style={{ filter: b.unlocked ? "none" : "grayscale(1) brightness(0.5)" }}
                      />
                    ) : (
                      <Icon className="w-6 h-6" style={{ color: b.unlocked ? "#F3EEE6" : "#3a393e" }} />
                    )}
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: "Vazirmatn, sans-serif",
                    color: b.unlocked ? "#F3EEE6" : "#6d6a72",
                    fontSize: "11px",
                    fontWeight: 700,
                  }}
                  className="text-center leading-3"
                >
                  {b.name}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Next session card */}
      <div
        className="rounded-2xl p-4"
        style={{ ...glowBox("#D91E2B", true), background: "linear-gradient(135deg,#3a1418,#17161A 70%)" }}
      >
        <div className="flex items-center justify-between">
          <div>
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold mb-1">
              {tr("تنظیم یادآور روزانه")}</p>
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">
              {nextSessionTitle}
            </p>
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs mt-1">
              {reminderDayWord} · {reminderTime}
            </p>
          </div>
          <img src={SPLASH_LOGO_SRC} alt="NASERI" className="w-11 h-11 object-contain shrink-0" />
        </div>

        <div className="mt-3 pt-3" style={{ borderTop: "1px solid rgba(217,30,43,0.2)" }}>
          {showTimePicker ? (
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={timeDraft}
                onChange={(e) => setTimeDraft(e.target.value)}
                style={{
                  fontFamily: "Vazirmatn, sans-serif",
                  background: "#17161A",
                  color: "#F3EEE6",
                  border: "1px solid #2a292e",
                }}
                className="rounded-lg px-2 py-1.5 text-sm outline-none flex-1"
                dir="ltr"
              />
              <button
                onClick={handleSetReminder}
                style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6" }}
                className="rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                {tr("تنظیم")}</button>
            </div>
          ) : (
            <button
              onClick={() => {
                setTimeDraft(reminderTime);
                setShowTimePicker(true);
              }}
              className="flex items-center gap-1.5"
            >
              <BellIcon className="w-4 h-4" style={{ color: reminderEnabled ? "#F3EEE6" : "#8A8790" }} />
              <span
                style={{
                  fontFamily: "Vazirmatn, sans-serif",
                  color: reminderEnabled ? "#F3EEE6" : "#8A8790",
                }}
                className="text-xs"
              >
                {reminderEnabled ? tr("یادآور برای ساعت {time} فعاله", { time: reminderTime }) : tr("تنظیم یادآور")}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// کلید اصلی دوره A+ (فقط ادمین می‌بینه): وقتی خاموشه دوره از صفحه‌ی اصلی و صفحه‌ی اشتراکِ کاربرا کامل مخفیه
function APlusSwitch({ enabled, onToggle }) {
  const [saving, setSaving] = useState(false);
  return (
    <div className="rounded-xl px-3 py-2.5 mb-3 flex items-center gap-3" dir={APP_DIR} style={{ background: enabled ? "rgba(47,210,122,0.12)" : "rgba(217,30,43,0.12)", border: `1px solid ${enabled ? "rgba(47,210,122,0.55)" : "rgba(217,30,43,0.55)"}` }}>
      <span className="flex-1 text-xs font-bold leading-5" style={{ fontFamily: "Vazirmatn, sans-serif", color: enabled ? "#7CE8AE" : "#FF8A92" }}>
        {enabled ? tr("فصل‌های ۴ تا ۷ برای همه‌ی کاربرا نمایش داده می‌شن") : tr("فصل‌های ۴ تا ۷ مخفین؛ فقط ادمین می‌بینه")}
      </span>
      <button
        disabled={saving}
        onClick={async () => { setSaving(true); try { await onToggle?.(!enabled); } finally { setSaving(false); } }}
        className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-black"
        style={{ fontFamily: "Vazirmatn, sans-serif", background: enabled ? "#D91E2B" : "#2FD27A", color: enabled ? "#fff" : "#04210F", opacity: saving ? 0.6 : 1 }}
      >
        {saving ? "..." : enabled ? tr("مخفی کردن فصل‌ها") : tr("نمایش فصل‌ها")}
      </button>
    </div>
  );
}

function ChapterVisibilityToggle({ visible, onToggle }) {
  const [saving, setSaving] = useState(false);
  return (
    <button
      onClick={async (e) => {
        e.stopPropagation();
        setSaving(true);
        try {
          await onToggle(!visible);
        } finally {
          setSaving(false);
        }
      }}
      disabled={saving}
      className="absolute top-2 left-2 z-10 flex items-center gap-1.5 rounded-full px-2.5 py-1"
      style={{
        fontFamily: "Vazirmatn, sans-serif",
        background: visible ? "rgba(77,163,255,0.15)" : "rgba(217,30,43,0.15)",
        border: `1px solid ${visible ? "rgba(77,163,255,0.5)" : "rgba(217,30,43,0.5)"}`,
        color: visible ? "#4DA3FF" : "#D91E2B",
      }}
    >
      <span className="text-[10px] font-bold">{saving ? "..." : visible ? tr("عمومی ✓") : tr("فقط ادمین")}</span>
    </button>
  );
}

function TrainingWindow({ title, onClick, image, locked, comingSoon }) {
  const isBlocked = locked || comingSoon;
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2 px-0.5">
        <h3 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black">
          {title}
        </h3>
      </div>

      <button
        onClick={comingSoon ? undefined : onClick}
        className="relative w-full rounded-2xl overflow-hidden border block active:scale-95 transition-transform"
        style={{
          borderColor: "rgba(77,163,255,0.45)",
          background: "#141317",
          aspectRatio: "16 / 9",
          cursor: comingSoon ? "default" : "pointer",
          boxShadow: "0 0 24px rgba(77,163,255,0.3), inset 0 0 18px rgba(77,163,255,0.06)",
        }}
      >
        {image ? (
          <img src={image} alt={title} className="absolute inset-0 w-full h-full object-contain" />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(135deg, transparent 0 16px, rgba(217,30,43,0.06) 16px 17px, transparent 17px 33px)",
            }}
          />
        )}

        {image && (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(to top, rgba(11,11,13,0.75) 0%, rgba(11,11,13,0.1) 55%, transparent 100%)" }}
          />
        )}

        {isBlocked && <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.55)" }} />}

        {/* corner rope accents */}
        <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 rounded-tr-lg" style={{ borderColor: "#D91E2B" }} />
        <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 rounded-bl-lg" style={{ borderColor: "#F3EEE6" }} />

        {isBlocked && (
          <div
            className="absolute top-3 left-3 rounded-full flex items-center justify-center"
            style={{ width: "26px", height: "26px", background: "rgba(0,0,0,0.6)", border: "1px solid #2a292e" }}
          >
            <span style={{ fontSize: "13px", lineHeight: 1 }}>🔒</span>
          </div>
        )}

        {comingSoon ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <span
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
              className="text-xs font-bold"
            >
              {tr("به‌زودی")}</span>
            <span
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
              className="text-xs"
            >
              {tr("در حال آماده‌سازی محتوا")}</span>
          </div>
        ) : locked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <span
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
              className="text-xs font-bold"
            >
              {tr("نیازمند اشتراک")}</span>
            <span
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
              className="text-xs"
            >
              {tr("خرید اشتراک ‹")}</span>
          </div>
        ) : image ? null : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <div
              className="w-11 h-11 rounded-full flex items-center justify-center"
              style={{ background: "#3F292F", border: "1px solid rgba(217,30,43,0.4)" }}
            >
              <GloveIcon className="w-5 h-5" style={{ color: "#D91E2B" }} />
            </div>
          </div>
        )}
      </button>
    </div>
  );
}

function ComingSoonBox({ title, subtitle }) {
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2 px-0.5">
        <h3 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black">
          {title}
        </h3>
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a", fontSize: "11px" }}>
          {subtitle}
        </span>
      </div>

      <div
        className="relative w-full rounded-2xl overflow-hidden border flex items-center justify-center"
        style={{ borderColor: "#232227", background: "#141317", aspectRatio: "16 / 9" }}
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, transparent 0 16px, rgba(255,255,255,0.03) 16px 17px, transparent 17px 33px)",
          }}
        />
        <span
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#3a393e", letterSpacing: "0.1em" }}
          className="relative text-sm font-bold"
        >
          {tr("به‌زودی")}</span>

        <div
          className="absolute top-3 right-3 rounded-full flex items-center justify-center"
          style={{ width: "26px", height: "26px", background: "rgba(0,0,0,0.55)", border: "1px solid #2a292e" }}
        >
          <span style={{ fontSize: "13px", lineHeight: 1 }}>🔒</span>
        </div>
      </div>
    </div>
  );
}

// ---------- Screen: Home ----------
function MenuIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function CloseIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function LogoutIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
    </svg>
  );
}

function TipIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6h5.4c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3z" />
    </svg>
  );
}

function InfoIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 8v.01" />
    </svg>
  );
}

function QuestionIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 0 1 4.8 1c0 1.5-2.3 1.8-2.3 3.3" />
      <path d="M12 17v.01" />
    </svg>
  );
}

function SupportIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a8 8 0 1 1-3.2-6.4" />
      <path d="M21 4v5h-5" />
      <path d="M8 12h8M8 15h5" />
    </svg>
  );
}

function CoachIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="7" r="3" />
      <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
      <path d="M16 4.5c1.2.4 2 1.5 2 2.8s-.8 2.4-2 2.8M19 20c0-2.8-1.8-5-4-5.8" />
    </svg>
  );
}

/* ================= تایمر تمرین بوکس ================= */
function TimerIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 13.5V9.5M9.5 2.5h5M12 2.5v3.5M18.6 6.4l1.2-1.2" />
    </svg>
  );
}

const TIMER_PRESETS = [
  { id: "pro", name: "حرفه‌ای", rounds: 12, roundSec: 180, restSec: 60 },
  { id: "amateur", name: "آماتور", rounds: 3, roundSec: 180, restSec: 60 },
  { id: "bag", name: "کیسه", rounds: 6, roundSec: 180, restSec: 60 },
  { id: "shadow", name: "سایه‌زنی", rounds: 5, roundSec: 120, restSec: 30 },
  { id: "tabata", name: "تاباتا", rounds: 8, roundSec: 20, restSec: 10 },
];
const TIMER_DEFAULT = { rounds: 3, roundSec: 180, restSec: 60, prepSec: 10, warn: true, sound: true, vibrate: true };
const TIMER_COLORS = { prep: "#4DA3FF", round: "#D91E2B", rest: "#F3EEE6", done: "#4DA3FF" };

function timerClampCfg(c) {
  const n = (v, a, b, d) => {
    v = Math.round(Number(v));
    if (!isFinite(v)) return d;
    return Math.min(b, Math.max(a, v));
  };
  return {
    rounds: n(c.rounds, 1, 30, TIMER_DEFAULT.rounds),
    roundSec: n(c.roundSec, 10, 600, TIMER_DEFAULT.roundSec),
    restSec: n(c.restSec, 0, 300, TIMER_DEFAULT.restSec),
    prepSec: n(c.prepSec, 0, 60, TIMER_DEFAULT.prepSec),
    warn: c.warn !== false,
    sound: c.sound !== false,
    vibrate: c.vibrate !== false,
  };
}

// خط زمانی: آماده‌سازی ← راند ← استراحت ← ... ← راند آخر (بدون استراحت بعد از آخرین راند)
function buildTimerTimeline(cfg) {
  const segs = [];
  let t = 0;
  const push = (type, sec, idx) => {
    if (sec <= 0) return;
    segs.push({ type, idx, start: t, end: t + sec * 1000, dur: sec * 1000 });
    t += sec * 1000;
  };
  push("prep", cfg.prepSec, 0);
  for (let r = 1; r <= cfg.rounds; r++) {
    push("round", cfg.roundSec, r);
    if (r < cfg.rounds) push("rest", cfg.restSec, r);
  }
  return { segs, total: t };
}

function timerLocate(tl, el) {
  if (el >= tl.total) return null;
  const e = Math.max(0, el);
  for (let i = 0; i < tl.segs.length; i++) {
    const s = tl.segs[i];
    if (e < s.end) return { i, seg: s, into: e - s.start, left: s.end - e };
  }
  return null;
}

// رویدادهایی که بین دو لحظه‌ی prev و cur (میلی‌ثانیه) رخ داده‌اند
function timerEvents(tl, cfg, prev, cur) {
  const ev = [];
  const crossed = (x) => x > prev && x <= cur;
  tl.segs.forEach((s) => {
    if (s.start > 0 || prev < 0) {
      if (crossed(s.start) || (prev < 0 && s.start === 0 && cur >= 0)) {
        if (s.type === "round") ev.push("roundStart");
        else if (s.type === "rest") ev.push("restStart");
      }
    }
    if (s.type === "round" && cfg.warn && s.dur > 20000 && crossed(s.end - 10000)) ev.push("warn");
    if (s.type !== "round") {
      [3000, 2000, 1000].forEach((k) => {
        if (s.dur > k && crossed(s.end - k)) ev.push("tick");
      });
    }
  });
  if (crossed(tl.total)) ev.push("done");
  return ev;
}

function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m < 10 ? "0" + m : m}:${r < 10 ? "0" + r : r}`;
}

function makeTimerAudio() {
  let ctx = null;
  const get = () => {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };
  // خروجی مشترک با کمپرسور + اکوی کوتاه (فضای سالن)
  let bus = null;
  const getBus = (c) => {
    if (bus && bus.ctx === c) return bus.in;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    const master = c.createGain();
    master.gain.value = 0.95;
    const dry = c.createGain(); dry.gain.value = 1;
    const delay = c.createDelay(0.5); delay.delayTime.value = 0.09;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const wet = c.createGain(); wet.gain.value = 0.28;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3800;
    const input = c.createGain();
    input.connect(dry); dry.connect(master);
    input.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(master);
    master.connect(comp); comp.connect(c.destination);
    bus = { ctx: c, in: input };
    return input;
  };
  const noiseBuf = (c) => {
    const len = Math.floor(c.sampleRate * 0.25);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  };
  // ضربه‌ی زنگ فلزی رینگ بوکس: چند هارمونیک غیرهماهنگ با محو شدن بلند + ضربه‌ی چکش
  const bellOnce = (c, at, vol = 1) => {
    const out = getBus(c);
    const f0 = 760;
    const partials = [[0.5, 0.5, 2.4], [1, 1, 2.2], [1.19, 0.55, 1.6], [1.56, 0.4, 1.3], [2.0, 0.55, 1.5], [2.74, 0.45, 1.0], [3.76, 0.3, 0.7], [5.4, 0.18, 0.45], [6.9, 0.1, 0.3]];
    partials.forEach(([r, a, dec]) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = f0 * r * (1 + (Math.random() - 0.5) * 0.002);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(a * 0.5 * vol, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dec);
      o.connect(g); g.connect(out);
      o.start(at); o.stop(at + dec + 0.05);
    });
    // صدای ضربه‌ی چکش به فلز
    const n = c.createBufferSource();
    n.buffer = noiseBuf(c);
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3200; bp.Q.value = 0.9;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.5 * vol, at);
    ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    n.connect(bp); bp.connect(ng); ng.connect(out);
    n.start(at); n.stop(at + 0.1);
  };
  // کوبش چوب (هشدار ۱۰ ثانیه‌ی آخر راند)
  const clap = (c, at) => {
    const out = getBus(c);
    const n = c.createBufferSource();
    n.buffer = noiseBuf(c);
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1700; bp.Q.value = 1.4;
    const g = c.createGain();
    g.gain.setValueAtTime(0.9, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    n.connect(bp); bp.connect(g); g.connect(out);
    n.start(at); n.stop(at + 0.12);
    const o = c.createOscillator(); const og = c.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(900, at); o.frequency.exponentialRampToValueAtTime(380, at + 0.05);
    og.gain.setValueAtTime(0.35, at); og.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    o.connect(og); og.connect(out); o.start(at); o.stop(at + 0.08);
  };
  const beep = (c, at, f, len, vol) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g);
    g.connect(getBus(c));
    o.start(at);
    o.stop(at + len + 0.02);
  };
  return {
    unlock() {
      const c = get();
      if (c) beep(c, c.currentTime, 440, 0.01, 0.0001);
    },
    bell(times) {
      const c = get();
      if (!c) return;
      // شروع راند: یک ضربه‌ی کامل؛ استراحت: دو ضربه؛ پایان: سه ضربه‌ی پشت‌سرهم مثل زنگ واقعی
      const gap = times === 1 ? 0 : 0.42;
      for (let i = 0; i < times; i++) bellOnce(c, c.currentTime + 0.02 + i * gap, i === times - 1 ? 1 : 0.85);
    },
    clapper() {
      const c = get();
      if (!c) return;
      for (let i = 0; i < 3; i++) clap(c, c.currentTime + i * 0.11);
    },
    tick() {
      const c = get();
      if (c) beep(c, c.currentTime, 1040, 0.09, 0.6);
    },
    close() {
      try { ctx && ctx.close && ctx.close(); } catch {}
      ctx = null;
      bus = null;
    },
  };
}

function TimerStepper({ label, value, onChange, min, max, step, format }) {
  const btn = {
    width: 40, height: 40, borderRadius: 12, background: "#26242A", color: "#F3EEE6",
    border: "1px solid #3a3840", fontSize: 22, fontWeight: 900, lineHeight: 1,
  };
  const dec = () => onChange(Math.max(min, value - step));
  const inc = () => onChange(Math.min(max, value + step));
  return (
    <div className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: "#17161A", border: "1px solid #2c2a31" }}>
      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">{label}</span>
      <div className="flex items-center gap-3" dir="ltr">
        <button onClick={dec} style={btn} aria-label="-">−</button>
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 26, minWidth: 64, textAlign: "center", letterSpacing: 1 }}>
          {format ? format(value) : value}
        </span>
        <button onClick={inc} style={btn} aria-label="+">+</button>
      </div>
    </div>
  );
}

function TimerToggle({ label, on, onChange }) {
  return (
    <button
      onClick={() => onChange(!on)}
      className="flex items-center justify-between rounded-xl px-3 py-2.5 w-full"
      style={{ background: "#17161A", border: "1px solid #2c2a31" }}
    >
      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">{label}</span>
      <span dir="ltr" style={{ width: 46, height: 26, borderRadius: 13, background: on ? "#D91E2B" : "#3a3840", position: "relative", flexShrink: 0, transition: "background .2s" }}>
        <span style={{ position: "absolute", top: 3, left: on ? 23 : 3, width: 20, height: 20, borderRadius: 10, background: "#F3EEE6", transition: "left .2s" }} />
      </span>
    </button>
  );
}

function TimerScreen({ onBack }) {
  const [cfg, setCfg] = useState(TIMER_DEFAULT);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState("idle"); // idle | running | paused | done
  useBackStep(mode !== "idle", () => reset());
  const [elapsed, setElapsed] = useState(0);
  const modeRef = useRef("idle");
  const baseRef = useRef(0);
  const startRef = useRef(0);
  const prevRef = useRef(0);
  const audioRef = useRef(null);
  const lockRef = useRef(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  const tl = useMemo(() => buildTimerTimeline(cfg), [cfg]);
  const tlRef = useRef(tl);
  tlRef.current = tl;

  useEffect(() => {
    let alive = true;
    AppStorage.get("timer-cfg").then((v) => {
      if (!alive) return;
      try {
        if (v) setCfg(timerClampCfg({ ...TIMER_DEFAULT, ...JSON.parse(v) }));
      } catch {}
      setLoaded(true);
    });
    return () => { alive = false; };
  }, []);

  const updateCfg = (patch) => {
    const next = timerClampCfg({ ...cfgRef.current, ...patch });
    setCfg(next);
    AppStorage.set("timer-cfg", JSON.stringify(next));
  };

  const getAudio = () => {
    if (!audioRef.current) audioRef.current = makeTimerAudio();
    return audioRef.current;
  };

  const buzz = (p) => {
    try { if (cfgRef.current.vibrate && navigator.vibrate) navigator.vibrate(p); } catch {}
  };

  const fire = (events) => {
    const c = cfgRef.current;
    events.forEach((e) => {
      if (e === "roundStart") { if (c.sound) getAudio().bell(1); buzz(400); }
      else if (e === "restStart") { if (c.sound) getAudio().bell(2); buzz([200, 100, 200]); }
      else if (e === "done") { if (c.sound) getAudio().bell(3); buzz([300, 120, 300, 120, 600]); }
      else if (e === "warn") { if (c.sound) getAudio().clapper(); buzz(150); }
      else if (e === "tick") { if (c.sound) getAudio().tick(); }
    });
  };

  const acquireLock = async () => {
    try {
      const KA = window.Capacitor?.Plugins?.KeepAwake;
      if (KA && KA.keepAwake) await KA.keepAwake();
      if (navigator.wakeLock && navigator.wakeLock.request) lockRef.current = await navigator.wakeLock.request("screen");
    } catch {}
  };
  const releaseLock = () => {
    try {
      const KA = window.Capacitor?.Plugins?.KeepAwake;
      if (KA && KA.allowSleep) KA.allowSleep();
      if (lockRef.current) { lockRef.current.release(); lockRef.current = null; }
    } catch {}
  };

  const tick = () => {
    if (modeRef.current !== "running") return;
    const cur = baseRef.current + (Date.now() - startRef.current);
    const prev = prevRef.current;
    prevRef.current = cur;
    fire(timerEvents(tlRef.current, cfgRef.current, prev, cur));
    if (cur >= tlRef.current.total) {
      modeRef.current = "done";
      setMode("done");
      setElapsed(tlRef.current.total);
      releaseLock();
    } else {
      setElapsed(cur);
    }
  };

  useEffect(() => {
    if (mode !== "running") return undefined;
    const id = setInterval(tick, 100);
    const vis = () => { if (document.visibilityState === "visible") { tick(); acquireLock(); } };
    document.addEventListener && document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(id);
      document.removeEventListener && document.removeEventListener("visibilitychange", vis);
    };
  }, [mode]);

  useEffect(() => () => {
    modeRef.current = "idle";
    releaseLock();
    if (audioRef.current) audioRef.current.close();
  }, []);

  const setM = (m) => { modeRef.current = m; setMode(m); };

  const start = () => {
    getAudio().unlock();
    baseRef.current = 0;
    startRef.current = Date.now();
    prevRef.current = -1;
    setElapsed(0);
    setM("running");
    acquireLock();
    fire(timerEvents(tlRef.current, cfgRef.current, -1, 0));
    prevRef.current = 0;
  };
  const pause = () => {
    baseRef.current += Date.now() - startRef.current;
    setM("paused");
  };
  const resume = () => {
    getAudio().unlock();
    startRef.current = Date.now();
    setM("running");
    acquireLock();
  };
  const reset = () => {
    setM("idle");
    setElapsed(0);
    baseRef.current = 0;
    releaseLock();
  };
  const skip = () => {
    const loc = timerLocate(tlRef.current, modeRef.current === "running" ? baseRef.current + (Date.now() - startRef.current) : baseRef.current);
    if (!loc) return;
    const target = loc.seg.end;
    baseRef.current = target;
    startRef.current = Date.now();
    prevRef.current = target;
    setElapsed(target);
    if (target >= tlRef.current.total) {
      fire(["done"]);
      setM("done");
      releaseLock();
    } else {
      const nxt = tlRef.current.segs.find((s) => s.start === target);
      if (nxt) fire([nxt.type === "round" ? "roundStart" : "restStart"]);
    }
  };

  const loc = timerLocate(tl, elapsed);
  const phase = mode === "done" ? "done" : loc ? loc.seg.type : "prep";
  const color = TIMER_COLORS[phase] || TIMER_COLORS.round;
  const active = mode !== "idle";
  const timeLeft = loc ? loc.left : 0;
  const prog = loc ? loc.into / loc.seg.dur : 1;
  useEffect(() => { if (mode === "done") logActivity("timer", { min: tl.total / 60000 }); }, [mode]);
  const nextSeg = loc ? tl.segs[loc.i + 1] : null;
  const phaseName = (s) =>
    s.type === "prep" ? tr("آماده‌سازی") : s.type === "rest" ? tr("استراحت") : tr("راند {n}", { n: s.idx });
  const totalLeft = Math.max(0, tl.total - elapsed);

  const R = 118;
  const C = 2 * Math.PI * R;

  const presetActive = (p) => cfg.rounds === p.rounds && cfg.roundSec === p.roundSec && cfg.restSec === p.restSec;
  const isCustom = !TIMER_PRESETS.some(presetActive);

  const ctrlBtn = (bg, fg, extra) => ({
    background: bg, color: fg, borderRadius: 16, fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, ...extra,
  });

  return (
    <div
      className="flex-1 overflow-y-auto px-5 pt-3 pb-6 flex flex-col"
      dir={APP_DIR}
      style={{
        background: active ? `radial-gradient(ellipse at 50% 30%, ${color}33 0%, rgba(11,11,13,0) 65%)` : undefined,
        transition: "background .4s",
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => { releaseLock(); onBack(); }}
          style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
          className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block"
        >
          {tr("› بازگشت")}
        </button>
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black flex items-center gap-2">
          <TimerIcon className="w-5 h-5" style={{ color: "#D91E2B" }} />
          {tr("تایمر تمرین")}
        </h1>
      </div>

      {!active && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {TIMER_PRESETS.map((p) => {
              const on = presetActive(p);
              return (
                <button
                  key={p.id}
                  onClick={() => updateCfg({ rounds: p.rounds, roundSec: p.roundSec, restSec: p.restSec })}
                  className="rounded-full px-3 py-1.5 text-xs font-black"
                  style={{
                    fontFamily: "Vazirmatn, sans-serif",
                    background: on ? "#D91E2B" : "#17161A",
                    color: on ? "#fff" : "#CFC9BF",
                    border: on ? "1px solid #D91E2B" : "1px solid #3a3840",
                  }}
                >
                  {tr(p.name)}
                </button>
              );
            })}
            <span
              className="rounded-full px-3 py-1.5 text-xs font-black"
              style={{ fontFamily: "Vazirmatn, sans-serif", background: isCustom ? "#4DA3FF" : "#17161A", color: isCustom ? "#0B0B0D" : "#6d6a72", border: "1px solid #3a3840" }}
            >
              {tr("دلخواه")}
            </span>
          </div>

          <div className="rounded-2xl py-4 flex flex-col items-center" style={{ background: "#17161A", border: "1px solid #4DA3FF", boxShadow: "0 0 18px rgba(77,163,255,0.25)" }}>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 56, letterSpacing: 2, lineHeight: 1 }} dir="ltr">{fmtClock(cfg.roundSec * 1000)}</span>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs mt-1">
              {tr("{n} راند", { n: cfg.rounds })} · {tr("استراحت")} {fmtClock(cfg.restSec * 1000)}
            </span>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold mt-1">
              {tr("مجموع زمان: {time}", { time: fmtClock(tl.total) })}
            </span>
          </div>

          <TimerStepper label={tr("تعداد راند")} value={cfg.rounds} min={1} max={30} step={1} onChange={(v) => updateCfg({ rounds: v })} />
          <TimerStepper label={tr("مدت هر راند")} value={cfg.roundSec} min={10} max={600} step={cfg.roundSec >= 60 ? 15 : 5} format={(v) => fmtClock(v * 1000)} onChange={(v) => updateCfg({ roundSec: v })} />
          <TimerStepper label={tr("زمان استراحت")} value={cfg.restSec} min={0} max={300} step={cfg.restSec >= 60 ? 15 : 5} format={(v) => fmtClock(v * 1000)} onChange={(v) => updateCfg({ restSec: v })} />
          <TimerStepper label={tr("آماده‌سازی قبل از شروع")} value={cfg.prepSec} min={0} max={60} step={5} format={(v) => fmtClock(v * 1000)} onChange={(v) => updateCfg({ prepSec: v })} />

          <TimerToggle label={tr("هشدار ۱۰ ثانیه آخر راند")} on={cfg.warn} onChange={(v) => updateCfg({ warn: v })} />
          <TimerToggle label={tr("صدا")} on={cfg.sound} onChange={(v) => updateCfg({ sound: v })} />
          <TimerToggle label={tr("لرزش")} on={cfg.vibrate} onChange={(v) => updateCfg({ vibrate: v })} />

          <button
            onClick={start}
            disabled={!loaded}
            className="w-full py-4 text-lg mt-1"
            style={ctrlBtn("#D91E2B", "#fff", { boxShadow: "0 0 22px rgba(217,30,43,0.55)", opacity: loaded ? 1 : 0.6 })}
          >
            ▶ {tr("شروع تمرین")}
          </button>
        </div>
      )}

      {active && (
        <div className="flex-1 flex flex-col items-center justify-between">
          <div className="flex flex-col items-center gap-2 mt-1">
            <span
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#0B0B0D", background: color, letterSpacing: 1 }}
              className="rounded-full px-4 py-1 text-sm font-black"
            >
              {mode === "done" ? tr("تمرین تمام شد!") : loc ? phaseName(loc.seg) : ""}
            </span>
            {mode !== "done" && loc && (
              <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">
                {loc.seg.type === "prep" ? tr("آماده باش…") : tr("راند {n} از {total}", { n: loc.seg.type === "rest" ? loc.seg.idx + 1 : loc.seg.idx, total: cfg.rounds })}
              </span>
            )}
          </div>

          <div className="relative my-3" style={{ width: 280, height: 280 }} dir="ltr">
            <svg viewBox="0 0 280 280" width="280" height="280" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="140" cy="140" r={R} fill="none" stroke="#26242A" strokeWidth="14" />
              <circle
                cx="140" cy="140" r={R} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (mode === "done" ? 0 : prog)}
                style={{ filter: `drop-shadow(0 0 8px ${color})` }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              {mode === "done" ? (
                <span style={{ fontSize: 72, color: TIMER_COLORS.done }}>✓</span>
              ) : (
                <span
                  style={{
                    fontFamily: "Vazirmatn, sans-serif", color: loc && loc.seg.type === "round" && timeLeft <= 10000 ? "#FF5A64" : "#F3EEE6", fontSize: 92, lineHeight: 1, letterSpacing: 2,
                    textShadow: `0 0 18px ${color}88`,
                  }}
                >
                  {fmtClock(timeLeft)}
                </span>
              )}
              {mode === "paused" && (
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black mt-1">{tr("متوقف شد")}</span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-2 w-full">
            <div className="flex flex-wrap justify-center gap-1.5" dir="ltr">
              {Array.from({ length: cfg.rounds }, (_, i) => {
                const n = i + 1;
                const cur = loc && loc.seg.type !== "prep" && (loc.seg.type === "round" ? loc.seg.idx === n : loc.seg.idx === n);
                const finished = mode === "done" || (loc && (loc.seg.type === "round" ? loc.seg.idx > n : loc.seg.idx >= n) && loc.seg.type !== "prep");
                return (
                  <span key={n} style={{ width: 12, height: 12, borderRadius: 6, background: finished ? "#D91E2B" : cur ? color : "#3a3840", boxShadow: cur ? `0 0 8px ${color}` : "none" }} />
                );
              })}
            </div>
            {mode === "done" ? (
              <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold text-center">
                {tr("{n} راند", { n: cfg.rounds })} · {fmtClock(tl.total)}
              </span>
            ) : (
              <>
                {nextSeg && (
                  <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold">
                    {tr("بعدی: {name}", { name: phaseName(nextSeg) })}
                  </span>
                )}
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
                  {tr("زمان باقی‌مانده: {time}", { time: fmtClock(totalLeft) })}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 w-full mt-4">
            {mode === "done" ? (
              <>
                <button onClick={reset} className="flex-1 py-4" style={ctrlBtn("#26242A", "#F3EEE6", { border: "1px solid #3a3840" })}>{tr("تنظیمات")}</button>
                <button onClick={start} className="flex-[2] py-4 text-lg" style={ctrlBtn("#D91E2B", "#fff", { boxShadow: "0 0 22px rgba(217,30,43,0.55)" })}>↻ {tr("شروع دوباره")}</button>
              </>
            ) : (
              <>
                <button onClick={reset} className="flex-1 py-4" style={ctrlBtn("#26242A", "#F3EEE6", { border: "1px solid #3a3840" })}>{tr("ریست")}</button>
                {mode === "running" ? (
                  <button onClick={pause} className="flex-[2] py-4 text-lg" style={ctrlBtn("#F3EEE6", "#0B0B0D")}>❚❚ {tr("توقف")}</button>
                ) : (
                  <button onClick={resume} className="flex-[2] py-4 text-lg" style={ctrlBtn("#D91E2B", "#fff", { boxShadow: "0 0 22px rgba(217,30,43,0.55)" })}>▶ {tr("ادامه")}</button>
                )}
                <button onClick={skip} className="flex-1 py-4" style={ctrlBtn("#26242A", "#F3EEE6", { border: "1px solid #3a3840" })}>{tr("رد کردن")}</button>
              </>
            )}
          </div>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#6d6a72" }} className="text-xs mt-3 text-center">
            {tr("صفحه روشن می‌ماند")}
          </span>
        </div>
      )}
    </div>
  );
}

// ---------- بروزرسانی اپ ----------
// شماره‌ی ساخت (build) همین نسخه از اپ. با هر انتشار نسخه‌ی جدید روی بازار، این عدد یکی زیاد می‌شه.
// اگه ادمین «آخرین نسخه» رو بزرگ‌تر از این عدد بذاره، پیام بروزرسانی روی صفحه‌ی هوم نشون داده می‌شه.
// شماره‌ی ساخت (versionCode) خودکار از خود اپ اندروید خونده می‌شه (= شماره‌ی اجرای GitHub Actions)؛ نیازی به تغییر دستی نیست.
let APP_BUILD = 0; // ۰ = نامشخص (مثلاً اجرا توی مرورگر) ← پیام بروزرسانی نشون داده نمی‌شه
async function loadAppBuild() {
  try {
    const info = await window.Capacitor?.Plugins?.App?.getInfo?.();
    const n = Number(info?.build);
    if (Number.isFinite(n) && n > 0) APP_BUILD = n;
  } catch {}
  return APP_BUILD;
}
const DEFAULT_APP_UPDATE = { enabled: true, latest: 0, force: false, title: "", message: "", url: "https://cafebazaar.ir/app/ir.naseri.boxingapp" };

async function apiFetchAppUpdate() {
  if (DEMO_MODE) return DEFAULT_APP_UPDATE;
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/app-update`);
    const data = await res.json().catch(() => ({}));
    if (data.ok) {
      const u = { ...DEFAULT_APP_UPDATE, ...data.update };
      try { localStorage.setItem("appUpdateCache", JSON.stringify(u)); } catch {}
      return u;
    }
  } catch {}
  // اگه شبکه/سرور جواب نداد، آخرین اطلاعات ذخیره‌شده رو استفاده کن تا پیام برای بعضی‌ها گم نشه
  try {
    const c = JSON.parse(localStorage.getItem("appUpdateCache") || "null");
    if (c) return { ...DEFAULT_APP_UPDATE, ...c };
  } catch {}
  return DEFAULT_APP_UPDATE;
}

async function apiCheckAppUpdate(token) {
  const res = await apiFetch(`${API_BASE_URL}/settings/app-update/check`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
  return { ...DEFAULT_APP_UPDATE, ...data.update };
}

async function apiSaveAppUpdate(token, update) {
  if (DEMO_MODE) return update;
  const res = await apiFetch(`${API_BASE_URL}/settings/app-update`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(update),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
  return { ...DEFAULT_APP_UPDATE, ...data.update };
}

// ============================================================================
// تمرینات پیشرفته (کدهای صوتی) — منطق تولید ترکیب‌ها
// ============================================================================
// هر «کد» یک رشته است: BACK / PEEK / PHILLY (گارد)، 1 تا 8 (ضربات)، A تا D (جابجایی).
// ترکیب‌ها از «عبارت‌های کلاسیک بوکس» ساخته می‌شن (که توی مرجع‌های آموزشی بوکس هم هستن)،
// و بعد با قانون‌های پشت‌سرهم‌آمدن دست‌ها فیلتر می‌شن تا ترکیب‌ها روان و زیبا باشن.

const DR_CODES = {
  BACK: { cat: "guard", fa: "گارد پایه · دور شدن از مرکز" },
  PEEK: { cat: "guard", fa: "گارد پیکابو · نزدیک شدن به مرکز" },
  PHILLY: { cat: "guard", fa: "گارد فیلی شل · بازی در دور و نزدیک مرکز" },
  "1": { cat: "punch", fa: "ضربه جب" },
  "2": { cat: "punch", fa: "ضربه کراس" },
  "3": { cat: "punch", fa: "ضربه هوک جب" },
  "4": { cat: "punch", fa: "ضربه هوک کراس" },
  "5": { cat: "punch", fa: "ضربه آپرکات جب" },
  "6": { cat: "punch", fa: "ضربه آپرکات کراس" },
  "7": { cat: "punch", fa: "ضربه بادی شات جب" },
  "8": { cat: "punch", fa: "ضربه بادی شات کراس" },
  A: { cat: "move", fa: "اسلیپ به سمت چپ" },
  B: { cat: "move", fa: "اسلیپ به سمت راست" },
  C: { cat: "move", fa: "رول کردن در جهت اسلیپ" },
  D: { cat: "move", fa: "بک اسکیپ" },
};
const DR_ALL_CODES = Object.keys(DR_CODES);

// ---- سطح‌ها: n = تعداد کد پشت‌سرهم، gap = فاصله‌ی بین کدها (ثانیه)، pause = مکث بعد از هر ترکیب (ثانیه)
// این عددها رو می‌شه راحت تغییر داد؛ فقط همین‌جاست.
const DR_LEVELS = {
  punch: [
    { n: 4, gap: 1.0, pause: 5 },
    { n: 6, gap: 0.8, pause: 4 },
    { n: 8, gap: 0.6, pause: 3 },
  ],
  move: [
    { n: 1, gap: 1.0, pause: 3 },
    { n: 2, gap: 1.0, pause: 4 },
    { n: 4, gap: 0.8, pause: 3 },
  ],
  mix: [
    { n: 4, gap: 1.0, pause: 5 },
    { n: 6, gap: 0.8, pause: 4 },
    { n: 8, gap: 0.6, pause: 3 },
  ],
};
const DR_GUARD = { n: 1, gap: 3, pause: 3, fixedMinutes: 1 };

const drPick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const drPickW = (pairs) => {
  // pairs: [[value, weight], ...]
  let t = 0;
  pairs.forEach((p) => { t += p[1]; });
  let r = Math.random() * t;
  for (let i = 0; i < pairs.length; i++) {
    r -= pairs[i][1];
    if (r <= 0) return pairs[i][0];
  }
  return pairs[pairs.length - 1][0];
};
const drShuffle = (a) => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};
const drSplit = (s) => s.split(" ");

// ---- قانون روان بودن ضربات: دست جلو (1،3،5،7) و دست عقب (2،4،6،8) باید جابجا بشن،
// به‌جز چند حالت کلاسیک که پشت‌سرهم با یک دست زده می‌شن (جب-جب، هوک بدن-هوک سر، ...)
const DR_LEAD = ["1", "3", "5", "7"];
const DR_REAR = ["2", "4", "6", "8"];
const DR_SAME_HAND_OK = ["1>1", "1>3", "1>7", "7>3", "3>7", "8>4", "4>8", "4>2", "5>3"];
function drHand(c) {
  return DR_LEAD.indexOf(c) >= 0 ? "L" : DR_REAR.indexOf(c) >= 0 ? "R" : null;
}
function drFlows(a, b) {
  const ha = drHand(a), hb = drHand(b);
  if (!ha || !hb) return true;
  if (ha !== hb) return true;
  return DR_SAME_HAND_OK.indexOf(a + ">" + b) >= 0;
}
function drSeqFlows(seq) {
  for (let i = 1; i < seq.length; i++) {
    if (!drFlows(seq[i - 1], seq[i])) return false;
    if (i >= 2 && seq[i] === seq[i - 1] && seq[i] === seq[i - 2]) return false;
  }
  return true;
}

// ---- عبارت‌های کلاسیک ضربات (بر اساس شماره‌گذاری استاندارد بوکس + 7 و 8 برای بادی شات)
const DR_PH2 = [
  "1 2", "1 1", "2 3", "3 2", "1 6", "1 4", "5 2", "6 3", "3 4", "4 3", "5 6", "2 5",
  "1 8", "8 3", "7 3", "2 7", "7 2", "4 5", "6 5", "8 4", "3 6", "2 3", "1 2", "5 4",
].map(drSplit);
const DR_PH3 = [
  "1 2 3", "1 1 2", "1 2 5", "1 6 3", "1 3 2", "2 3 2", "3 2 3", "5 2 3", "1 2 1", "3 4 2", "2 3 6",
  "1 2 7", "1 7 2", "7 3 2", "8 3 2", "1 8 3", "5 6 3", "6 5 3", "1 4 3", "2 3 4", "1 1 6",
  "1 1 4", "6 3 2", "3 2 5", "2 3 8", "2 3 7", "1 2 3", "5 2 5", "4 3 2",
].map(drSplit);
const DR_PH4 = [
  "1 2 3 2", "1 2 1 2", "1 2 5 2", "1 6 3 2", "1 2 3 4", "5 6 3 2", "1 1 2 3", "1 2 3 6",
  "2 3 6 3", "1 2 7 3", "1 8 3 2", "7 3 2 3", "1 2 3 8", "3 2 3 2", "2 3 2 3", "1 1 2 5",
  "5 2 3 2", "6 3 4 3", "1 4 3 2", "2 5 2 3", "1 2 3 7", "8 4 3 2", "1 2 5 6", "3 4 3 4",
  "1 6 5 2", "1 1 2 1",
].map(drSplit);
const DR_PH_BY_LEN = { 2: DR_PH2, 3: DR_PH3, 4: DR_PH4 };

// زیبایی ترکیب: یک ضربه بیش‌ازحد تکرار نشه و الگوی «الف ب الف ب الف» (خسته‌کننده) ساخته نشه
function drPretty(seq) {
  const n = seq.length;
  const cnt = {};
  seq.forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; });
  const maxC = n <= 4 ? 2 : Math.ceil(n / 2);
  for (const k in cnt) if (cnt[k] > maxC) return false;
  for (let i = 4; i < n; i++) {
    if (seq[i] === seq[i - 2] && seq[i] === seq[i - 4] && seq[i - 1] === seq[i - 3]) return false;
  }
  return true;
}

// ساختن یک ترکیب ضربه‌ای به طول n از ترکیب عبارت‌ها
const DR_PUNCH_PLANS = {
  4: [[4], [4], [4], [2, 2], [2, 2]],
  6: [[3, 3], [3, 3], [2, 4], [4, 2], [2, 2, 2]],
  8: [[4, 4], [4, 4], [3, 3, 2], [3, 2, 3], [2, 3, 3], [2, 2, 4], [4, 2, 2], [2, 4, 2], [2, 2, 2, 2]],
};
function drBuildPunch(n) {
  for (let tries = 0; tries < 60; tries++) {
    const plan = drPick(DR_PUNCH_PLANS[n]);
    let seq = [];
    plan.forEach((len) => { seq = seq.concat(drPick(DR_PH_BY_LEN[len])); });
    if (drSeqFlows(seq) && drPretty(seq)) return seq;
  }
  return drPick(DR_PH_BY_LEN[Math.min(4, n)]).slice(); // پشتیبان (هیچ‌وقت عملاً نمی‌رسه)
}

// ---- جابجایی: C و D فقط تنها یا بلافاصله بعد از اسلیپ (A/B) میان
function drOtherSide(s) { return s === "A" ? "B" : "A"; }
function drBuildMove(n) {
  if (n === 1) return [drPick(["A", "B", "C", "D"])];
  if (n === 2) {
    const first = drPick(["A", "B"]);
    const second = drPickW([
      [drOtherSide(first), 3], // اسلیپ به سمت مخالف (آونگی)
      [first, 1],
      ["C", 3],
      ["D", 2],
    ]);
    return [first, second];
  }
  // n === 4: واحدهای S (اسلیپ تنها)، SC (اسلیپ+رول)، SD (اسلیپ+بک اسکیپ)
  const plans = [
    [["S", "S", "S", "S"], 3], [["SC", "S", "S"], 2], [["S", "SC", "S"], 2], [["S", "S", "SC"], 2],
    [["SC", "SC"], 4], [["SC", "SD"], 3], [["SD", "SC"], 2], [["S", "S", "SD"], 2],
    [["SD", "S", "S"], 1], [["S", "SD", "S"], 1], [["SD", "SD"], 1],
  ];
  const plan = drPickW(plans);
  let side = drPick(["A", "B"]);
  const out = [];
  plan.forEach((u, i) => {
    if (i > 0) side = Math.random() < 0.82 ? drOtherSide(side) : side;
    out.push(side);
    if (u === "SC") out.push("C");
    if (u === "SD") out.push("D");
  });
  return out;
}

// ---- ترکیب مسابقه‌ای: گارد + ضربه + دفاع + ضدحمله + خروج
const DR_COUNTER_STARTS = ["2", "3", "4", "6", "7", "8"];
const DR_COUNTERS = {
  1: DR_COUNTER_STARTS.map((c) => [c]),
  2: DR_PH2.filter((p) => DR_COUNTER_STARTS.indexOf(p[0]) >= 0),
  3: DR_PH3.filter((p) => DR_COUNTER_STARTS.indexOf(p[0]) >= 0),
};
// G=گارد ابتدایی، X=خروج (BACK یا D)، P2..P4=عبارت ضربه‌ای، S=اسلیپ، SC=اسلیپ+رول، SD=اسلیپ+بک اسکیپ، K1..K3=ضدحمله
const DR_MIX_SHAPES = {
  4: [
    ["G", "P2", "X"], ["G", "P3"], ["S", "K3"], ["SC", "K2"], ["P2", "S", "K1"], ["G", "S", "K2"],
    ["P3", "X"], ["S", "K2", "X"], ["G", "SC", "K1"], ["P2", "SD"], ["G", "P2", "S"], ["SD", "K2"],
  ],
  6: [
    ["G", "P3", "S", "K1"], ["G", "P2", "SC", "K1"], ["P3", "S", "K2"], ["P2", "SC", "K2"],
    ["G", "P2", "S", "K1", "X"], ["S", "K3", "S", "K1"], ["SC", "K2", "SD"], ["G", "S", "K3", "X"],
    ["P4", "S", "X"], ["G", "P4", "X"], ["SC", "K3", "X"], ["P3", "SD", "K1"], ["G", "SC", "K2", "X"],
  ],
  8: [
    ["G", "P3", "SC", "K1", "X"], ["G", "P4", "S", "K2"], ["P4", "S", "K3"], ["G", "P2", "SC", "K2", "X"],
    ["P2", "SC", "K2", "SD"], ["G", "P3", "S", "K2", "X"], ["S", "K3", "S", "K3"], ["G", "S", "K2", "SC", "K2"],
    ["P4", "SC", "K2"], ["G", "P2", "S", "K3", "X"], ["P3", "S", "K2", "S", "K1"], ["G", "SC", "K3", "SD"],
  ],
};
function drBuildMix(n) {
  for (let tries = 0; tries < 80; tries++) {
    const shape = drPick(DR_MIX_SHAPES[n]);
    let side = drPick(["A", "B"]);
    let slips = 0;
    let out = [];
    let ok = true;
    shape.forEach((el) => {
      if (!ok) return;
      let add = null;
      if (el === "G") add = [drPick(["PEEK", "PHILLY"])];
      else if (el === "X") add = [out[out.length - 1] === "D" ? "BACK" : drPickW([["BACK", 3], ["D", 2]])];
      else if (el[0] === "P") add = drPick(DR_PH_BY_LEN[Number(el[1])]).slice();
      else if (el[0] === "K") add = drPick(DR_COUNTERS[Number(el[1])]).slice();
      else if (el === "S" || el === "SC" || el === "SD") {
        if (slips > 0) side = Math.random() < 0.7 ? drOtherSide(side) : side;
        slips++;
        add = [side];
        if (el === "SC") add.push("C");
        if (el === "SD") add.push("D");
      }
      out = out.concat(add);
    });
    if (out.length !== n) { ok = false; }
    // ضربه‌ها باید پشت‌سرهم (بدون جداکننده) روان باشن
    const punchRuns = [];
    let run = [];
    out.forEach((c) => {
      if (DR_CODES[c].cat === "punch") run.push(c);
      else { if (run.length) punchRuns.push(run); run = []; }
    });
    if (run.length) punchRuns.push(run);
    if (!punchRuns.every(drSeqFlows)) ok = false;
    if (ok) return out;
  }
  return ["PEEK", "1", "2", "BACK"].slice(0, n);
}

// ---- مولد اصلی: کد یک بخش + سطح → یک ترکیب (آرایه‌ی کدها).
// prev: ترکیب قبلی (تکرار پشت‌سرهم نمی‌شه). stats: شمارنده‌ی کدهای پخش‌شده توی همین تمرین؛
// از چند ترکیب کاندید، اونی انتخاب می‌شه که کدهای کم‌شنیده‌تر داره تا همه‌ی کدها (مثلاً 7 و 8 و D) به‌اندازه‌ی کافی بیان.
function drNextCombo(section, levelCfg, prev, stats) {
  const n = levelCfg.n;
  const key = (a) => (a ? a.join(" ") : "");
  const st = stats || {};
  const gen = () => {
    if (section === "guard") {
      const last = prev ? prev[0] : null;
      return [drPick(["BACK", "PEEK", "PHILLY"].filter((x) => x !== last))];
    }
    if (section === "punch") return drBuildPunch(n);
    if (section === "move") return drBuildMove(n);
    return drBuildMix(n);
  };
  let best = null, bestScore = -1;
  for (let i = 0, got = 0; i < 30 && got < 6; i++) {
    const c = gen();
    if (key(c) === key(prev)) continue;
    got++;
    let sc = 0;
    c.forEach((x) => { sc += 1 / (1 + (st[x] || 0)); });
    sc = sc / c.length + Math.random() * 0.12;
    if (sc > bestScore) { bestScore = sc; best = c; }
  }
  if (!best) best = gen();
  best.forEach((x) => { st[x] = (st[x] || 0) + 1; });
  return best;
}


// ---------- صدا: هر کد یک فایل صوتی assets/drills/<CODE>.mp3 (یا m4a / wav / ogg) ----------
// اگه فایل صوتی یک کد وجود نداشت، به‌جاش یک بوق کوتاه (با زیر و بمی مخصوص هر دسته) پخش می‌شه.
const DR_AUDIO_DIR = "assets/drills/";
const DR_AUDIO_EXTS = ["mp3", "m4a", "wav", "ogg"];
const DR_AUDIO_MAP_KEY = "drill-audio-map";
const DR_AUDIO_MAX_BYTES = 5 * 1024 * 1024;

// فایل‌های صوتی کدها که ادمین روی سرور آپلود کرده: { BACK: "https://.../uploads/da-...mp3", "1": "..." }؛ null یعنی گرفتن لیست شکست خورد
async function apiFetchDrillAudio() {
  if (DEMO_MODE) return {};
  try {
    const res = await apiFetch(`${API_BASE_URL}/drill-audio`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) return null;
    const out = {};
    for (const [k, url] of Object.entries(data.audio || {})) out[k] = toAbsoluteVideoUrl(url);
    return out;
  } catch {
    return null;
  }
}
async function apiUploadDrillAudio(code, file, token) {
  const form = new FormData();
  form.append("audio", file);
  const res = await apiFetch(`${API_BASE_URL}/drill-audio/${encodeURIComponent(code)}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("آپلود فایل صوتی با خطا مواجه شد"));
  return toAbsoluteVideoUrl(data.url);
}
async function apiDeleteDrillAudio(code, token) {
  const res = await apiFetch(`${API_BASE_URL}/drill-audio/${encodeURIComponent(code)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
}

// ---------- موسیقی پس‌زمینه‌ی تمرین (آهنگی که ادمین آپلود می‌کنه) ----------
const DR_MUSIC_KEY = "drill-music-info";
const DR_MUSIC_MAX_BYTES = 15 * 1024 * 1024;
const DR_MUSIC_DEF_VOL = 0.3;
const DR_SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
let _drMusicBlob = null; // آخرین آهنگ دانلودشده (تا برای تمرین بعدی دوباره دانلود نشه)

const drClampVol = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : DR_MUSIC_DEF_VOL;
};
function drParseMusic(m) {
  if (!m || typeof m !== "object") return { url: null, volume: DR_MUSIC_DEF_VOL };
  return { url: m.url ? toAbsoluteVideoUrl(m.url) : null, volume: m.volume === undefined ? DR_MUSIC_DEF_VOL : drClampVol(m.volume) };
}
// اطلاعات ذخیره‌شده روی گوشی (آدرس از قبل کامل شده)
function drParseCachedMusic(m) {
  if (!m || typeof m !== "object") return { url: null, volume: DR_MUSIC_DEF_VOL };
  return { url: typeof m.url === "string" && m.url ? m.url : null, volume: m.volume === undefined ? DR_MUSIC_DEF_VOL : drClampVol(m.volume) };
}
// خروجی: { url: string|null, volume: 0..1 } ؛ null یعنی گرفتن اطلاعات شکست خورد
async function apiFetchDrillMusic(slot = "") {
  if (DEMO_MODE) return { url: null, volume: DR_MUSIC_DEF_VOL };
  try {
    const res = await apiFetch(`${API_BASE_URL}/drill-music${slot}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) return null;
    return drParseMusic(data.music);
  } catch {
    return null;
  }
}
async function apiUploadDrillMusic(file, token, slot = "") {
  const form = new FormData();
  form.append("audio", file);
  const res = await apiFetch(`${API_BASE_URL}/drill-music${slot}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("آپلود فایل صوتی با خطا مواجه شد"));
  return drParseMusic(data.music);
}
async function apiSetDrillMusicVolume(volume, token, slot = "") {
  const res = await apiFetch(`${API_BASE_URL}/drill-music${slot}/volume`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ volume }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
  return drParseMusic(data.music);
}
async function apiDeleteDrillMusic(token, slot = "") {
  const res = await apiFetch(`${API_BASE_URL}/drill-music${slot}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
  return drParseMusic(data.music);
}

// پخش‌کننده‌ی آهنگ: ابتدا کامل دانلود می‌شه (blob)، بعد با یک المان audio (تکرارشونده) و گین WebAudio پخش می‌شه
// تا بلندی صدا روی همه‌ی گوشی‌ها (حتی آیفون) اعمال بشه. getCtx: تابعی که AudioContext برمی‌گردونه
function makeDrillMusic(info, getCtx) {
  let el = null;
  let gain = null;
  let blobUrl = null;
  let ready = false;
  let wanted = false;
  let primed = false;
  let closed = false;
  let loading = null;
  let fadeId = null;
  let vol = drClampVol(info && info.volume);
  const applyVol = () => {
    try {
      if (!el) return;
      if (gain) { gain.gain.value = vol; el.volume = 1; } else { el.volume = vol; }
    } catch {}
  };
  const ensureEl = () => {
    if (el) return el;
    el = new Audio();
    el.preload = "auto";
    try { el.setAttribute("playsinline", ""); } catch {}
    try {
      const c = getCtx && getCtx();
      if (c && c.createMediaElementSource) {
        const src = c.createMediaElementSource(el);
        gain = c.createGain();
        gain.gain.value = vol;
        src.connect(gain);
        gain.connect(c.destination);
      }
    } catch { gain = null; }
    applyVol();
    return el;
  };
  const clearFade = () => { if (fadeId) { clearInterval(fadeId); fadeId = null; } };
  const playNow = () => {
    if (!el || !ready || closed) return;
    clearFade();
    applyVol();
    try {
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    } catch {}
  };
  const halt = (reset) => {
    wanted = false;
    clearFade();
    try {
      if (el) { el.pause(); if (reset) el.currentTime = 0; }
    } catch {}
    applyVol();
  };
  return {
    // باید داخل کلیک کاربر صدا زده بشه تا گوشی‌های سخت‌گیر اجازه‌ی پخش بعدی رو بدن
    prime() {
      if (!info || !info.url || primed || ready || closed) return;
      primed = true;
      const a = ensureEl();
      try {
        a.loop = false;
        a.src = DR_SILENT_WAV;
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
      } catch {}
    },
    load() {
      if (!info || !info.url || closed) return Promise.resolve(false);
      if (loading) return loading;
      loading = (async () => {
        try {
          let blob = _drMusicBlob && _drMusicBlob.url === info.url ? _drMusicBlob.blob : null;
          if (!blob) {
            const ctl = new AbortController();
            const tm = setTimeout(() => ctl.abort(), 90000);
            let r;
            try { r = await fetch(info.url, { signal: ctl.signal }); } finally { clearTimeout(tm); }
            if (!r.ok) return false;
            blob = await r.blob();
            if (!blob || !blob.size) return false;
            _drMusicBlob = { url: info.url, blob };
          }
          if (closed) return false;
          blobUrl = URL.createObjectURL(blob);
          const a = ensureEl();
          a.loop = true;
          a.src = blobUrl;
          ready = true;
          if (wanted) playNow();
          return true;
        } catch {
          return false;
        }
      })();
      return loading;
    },
    isReady() { return ready; },
    isPlaying() { return Boolean(el && ready && !el.paused); },
    start() { wanted = true; if (ready) playNow(); },
    pause() { halt(false); },
    stop() { halt(true); },
    // کم‌کم بی‌صدا می‌شه و بعد قطع می‌شه (برای پایان تمرین)
    fadeOut(ms) {
      wanted = false;
      if (!el || !ready || el.paused) { halt(true); return; }
      clearFade();
      const v0 = vol;
      const t0 = Date.now();
      fadeId = setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / (ms || 1200));
        try { if (gain) gain.gain.value = v0 * (1 - k); else el.volume = v0 * (1 - k); } catch {}
        if (k >= 1) halt(true);
      }, 40);
    },
    setVolume(v) { vol = drClampVol(v); if (!fadeId) applyVol(); },
    close() {
      closed = true;
      wanted = false;
      clearFade();
      try {
        if (el) { el.pause(); el.removeAttribute("src"); el.load(); }
      } catch {}
      if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch {} blobUrl = null; }
      el = null;
      gain = null;
    },
  };
}

// AudioContext جدا برای پخش آزمایشیِ آهنگ توسط ادمین
let _drPrevCtx = null;
function drPreviewCtx() {
  try {
    if (!_drPrevCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) _drPrevCtx = new AC();
    }
    if (_drPrevCtx && _drPrevCtx.state === "suspended") _drPrevCtx.resume();
    return _drPrevCtx;
  } catch {
    return null;
  }
}

// urlMap: فایل‌های آپلودشده توسط ادمین (اولویت اول)؛ اگه نبود، فایل‌های داخل خود اپ (assets/drills)؛ اگه اون هم نبود، بوق
// musicInfo: { url, volume } آهنگ پس‌زمینه (اگه تمرین باید بدون آهنگ باشه، null)
function makeDrillAudio(urlMap, musicInfo) {
  let ctx = null;
  const bufs = {};
  let prefExt = null;
  let cur = null; // صدای در حال پخش (برای قطع شدن وقتی کد بعدی میاد)
  const get = () => {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };
  const decode = (c, ab) => new Promise((res, rej) => {
    try {
      const p = c.decodeAudioData(ab, res, rej);
      if (p && p.then) p.then(res, rej);
    } catch (e) { rej(e); }
  });
  const loadOne = async (code) => {
    const c = get();
    if (!c || code in bufs) return;
    const order = prefExt ? [prefExt].concat(DR_AUDIO_EXTS.filter((e) => e !== prefExt)) : DR_AUDIO_EXTS;
    const cands = [];
    if (urlMap && urlMap[code]) cands.push({ url: urlMap[code], ext: null });
    order.forEach((ext) => cands.push({ url: DR_AUDIO_DIR + code + "." + ext, ext }));
    for (const cd of cands) {
      try {
        const ctl = new AbortController();
        const tm = setTimeout(() => ctl.abort(), 8000);
        let r;
        try { r = await fetch(cd.url, { signal: ctl.signal }); } finally { clearTimeout(tm); }
        if (!r.ok) continue;
        const ct = (r.headers.get("content-type") || "").toLowerCase();
        if (ct.indexOf("text/html") >= 0) continue;
        bufs[code] = drLoud(c, drTrim(c, await decode(c, await r.arrayBuffer())));
        if (cd.ext) prefExt = cd.ext;
        return;
      } catch {}
    }
    bufs[code] = null;
  };
  const beep = (freq, dur, vol, when) => {
    const c = get();
    if (!c) return;
    const t = c.currentTime + (when || 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  };
  const stop = () => {
    try { if (cur) { cur.stop(); cur = null; } } catch {}
  };
  const music = musicInfo && musicInfo.url ? makeDrillMusic(musicInfo, get) : null;
  return {
    hasMusic() { return Boolean(music); },
    musicLoad() { return music ? music.load() : Promise.resolve(false); },
    musicStart() { if (music) music.start(); },
    musicPause() { if (music) music.pause(); },
    musicStop() { if (music) music.stop(); },
    musicFade(ms) { if (music) music.fadeOut(ms); },
    unlock() {
      const c = get();
      if (!c) return;
      if (music) music.prime();
      try {
        const b = c.createBuffer(1, 1, 22050);
        const s = c.createBufferSource();
        s.buffer = b;
        s.connect(c.destination);
        s.start(0);
      } catch {}
    },
    preload(codes) {
      return Promise.race([
        Promise.all(codes.map(loadOne)),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    },
    // مدت فایل صوتی (ثانیه)؛ اگه فایلی نباشه ۰
    dur(code) { return bufs[code] ? bufs[code].duration : 0; },
    has(code) { return Boolean(bufs[code]); },
    missing(codes) { return codes.filter((x) => urlMap && urlMap[x] && !bufs[x]); },
    play(code, cat) {
      const c = get();
      if (!c) return;
      stop();
      const b = bufs[code];
      if (b) {
        try {
          const s = c.createBufferSource();
          s.buffer = b;
          s.connect(c.destination);
          s.start(0);
          cur = s;
          return;
        } catch {}
      }
      beep(cat === "guard" ? 520 : cat === "move" ? 700 : 940, 0.14, 0.95);
    },
    tick() { beep(660, 0.07, 0.18); },
    bell() { drBell(get()); },
    go() { beep(1040, 0.22, 0.3); },
    done() { beep(784, 0.18, 0.3); beep(988, 0.18, 0.3, 0.2); beep(1319, 0.34, 0.3, 0.4); },
    stop,
    close() { stop(); if (music) music.close(); try { if (ctx) ctx.close(); } catch {} ctx = null; },
  };
}

const DR_CAT_COLOR = { guard: "#1C6FD1", punch: "#D91E2B", move: "#17161A" };

// عرض متن (به‌ازای فونت ۱۰۰ پیکسل) برای اینکه کد همیشه کل عرض صفحه رو پر کنه
const _drWidthCache = {};
function drTextWidth(txt) {
  if (_drWidthCache[txt]) return _drWidthCache[txt];
  let w = txt.length * 0.7;
  try {
    const c = document.createElement("canvas").getContext("2d");
    c.font = '900 100px Vazirmatn, sans-serif';
    const m = c.measureText(txt).width / 100;
    if (m > 0) w = m;
  } catch {}
  _drWidthCache[txt] = w;
  return w;
}

function MenuDrillIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.6 14.2v-2.4a7.4 7.4 0 0 1 14.8 0v2.4" />
      <rect x="3.2" y="13.4" width="4" height="6.6" rx="1.7" fill="currentColor" fillOpacity="0.2" />
      <rect x="16.8" y="13.4" width="4" height="6.6" rx="1.7" fill="currentColor" fillOpacity="0.2" />
      <path d="M10 10.6v3.2M12 8.8v6.8M14 10.6v3.2" />
    </svg>
  );
}

// ---------- صفحه‌ی سفید تمرین ----------
function DrillRun({ section, levelIdx, minutes, gap, rest, sound, meaning, audio, onExit, onNetFail }) {
  const lv0 = section === "guard" ? DR_GUARD : (typeof gap === "number" ? { ...DR_LEVELS[section][levelIdx], gap } : DR_LEVELS[section][levelIdx]);
  const lv = section === "guard" || !rest ? lv0 : { ...lv0, pause: rest };
  const [restLeft, setRestLeft] = useState(null); // شمارش معکوس بعد از هر ترکیب
  const logRef = useRef({ t0: 0, totalMin: 0 });
  logRef.current.totalMin = section === "guard" ? DR_GUARD.fixedMinutes : minutes;
  useEffect(() => () => { const l = logRef.current; if (l.t0) { const m = (Date.now() - l.t0) / 60000; if (m >= 1) logActivity("callout", { min: Math.min(m, l.totalMin + 0.5) }); } }, []);
  const totalMs = (section === "guard" ? DR_GUARD.fixedMinutes : minutes) * 60000;
  const PREP_MS = 5000;
  const holdMs = section === "guard" ? 0 : 1500; // بعد از این مدت کد کمرنگ می‌شه (۰ = همیشه نمایان)

  const [mode, setMode] = useState("load"); // load | prep | run | paused | done
  useEffect(() => { if (mode === "run" && !logRef.current.t0) logRef.current.t0 = Date.now(); }, [mode]);
  const [clock, setClock] = useState(0);
  const [shown, setShown] = useState(null);
  const [draft, setDraft] = useState(null); // پیش‌نویس ترکیب فعلی: { combo: [...کدها], i: شاخص آخرین کد پخش‌شده (-1 = هنوز هیچ‌کدوم) }
  const [faded, setFaded] = useState(false);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const modeRef = useRef("load");
  const baseRef = useRef(0);
  const startRef = useRef(0);
  const lockRef = useRef(null);
  const fadeRef = useRef(null);
  const S = useRef({ combo: null, i: 0, nextAt: 0, prev: null, stats: {}, fired: 0, id: 0, prepLeft: -1, lastClock: -1 });
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const setM = (m) => { modeRef.current = m; setMode(m); };

  const acquireLock = async () => {
    try {
      const KA = window.Capacitor?.Plugins?.KeepAwake;
      if (KA && KA.keepAwake) await KA.keepAwake();
      if (navigator.wakeLock && navigator.wakeLock.request) lockRef.current = await navigator.wakeLock.request("screen");
    } catch {}
  };
  const releaseLock = () => {
    try {
      const KA = window.Capacitor?.Plugins?.KeepAwake;
      if (KA && KA.allowSleep) KA.allowSleep();
      if (lockRef.current) { lockRef.current.release(); lockRef.current = null; }
    } catch {}
  };

  const begin = () => {
    S.current = { combo: null, i: 0, nextAt: 700, prev: null, stats: {}, fired: 0, id: 0, prepLeft: -1, lastClock: -1 };
    baseRef.current = 0;
    startRef.current = Date.now();
    setShown(null);
    setRestLeft(null);
    setFaded(false);
    setClock(0);
    // ترکیب اول از قبل ساخته می‌شه تا پیش‌نویسش قبل از پخش کد اول دیده بشه
    const st0 = S.current;
    st0.combo = drNextCombo(section, lv, null, st0.stats);
    st0.prev = st0.combo;
    st0.i = 0;
    setDraft({ combo: st0.combo, i: -1 });
    setM("prep");
    audio.musicStart();
    acquireLock();
  };

  // بارگذاری فایل‌های صوتی ← شروع شمارش آماده‌باش
  useEffect(() => {
    let alive = true;
    const codes = section === "guard" ? ["BACK", "PEEK", "PHILLY"] : section === "punch" ? ["1", "2", "3", "4", "5", "6", "7", "8"] : section === "move" ? ["A", "B", "C", "D"] : DR_ALL_CODES;
    audio.unlock();
    audio.musicLoad(); // آهنگ پس‌زمینه در پس‌زمینه دانلود می‌شه و به‌محض آماده شدن شروع می‌کنه
    audio.preload(codes).then(() => {
      if (!alive) return;
      // صدای مربی کامل دانلود نشده ← به‌جای پخش بوق، تمرین اصلاً شروع نمی‌شه
      if (soundRef.current && audio.missing(codes).length && onNetFail) onNetFail();
      else begin();
    });
    return () => {
      alive = false;
      modeRef.current = "idle";
      if (fadeRef.current) clearTimeout(fadeRef.current);
      audio.stop();
      audio.musicStop();
      releaseLock();
    };
  }, []);

  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const fire = (code, i, n, combo) => {
    const cat = DR_CODES[code].cat;
    if (soundRef.current) audio.play(code, cat);
    S.current.fired++;
    S.current.id++;
    setShown({ code, i, n, id: S.current.id });
    setDraft({ combo, i });
    setFaded(false);
    if (fadeRef.current) clearTimeout(fadeRef.current);
    if (holdMs > 0) fadeRef.current = setTimeout(() => setFaded(true), holdMs);
  };

  const finish = () => {
    setM("done");
    if (fadeRef.current) clearTimeout(fadeRef.current);
    audio.musicFade(1500);
    if (soundRef.current) audio.done();
    releaseLock();
  };

  const tick = () => {
    const m = modeRef.current;
    if (m !== "prep" && m !== "run") return;
    const cur = baseRef.current + (Date.now() - startRef.current);
    const st = S.current;
    const c10 = Math.floor(cur / 100);
    if (c10 !== st.lastClock) { st.lastClock = c10; setClock(cur); }
    if (cur < PREP_MS) {
      const left = Math.ceil((PREP_MS - cur) / 1000);
      if (left !== st.prepLeft) { st.prepLeft = left; if (soundRef.current) audio.tick(); }
      return;
    }
    if (m === "prep") {
      setM("run");
      if (soundRef.current) audio.go();
    }
    const rt = cur - PREP_MS;
    if (rt >= totalMs) { finish(); return; }
    if (rt - st.nextAt > 1500) st.nextAt = rt; // اگه برنامه مدتی متوقف بوده، عقب‌افتاده‌ها پشت‌سرهم پخش نشن
    // پیش‌نویس ترکیب بعدی کمی قبل از شروعش جایگزین می‌شه (نه همون لحظه‌ی آخرین کد، تا پر شدن آخرین کد دیده بشه)
    if (st.swap && rt >= st.swap.at) { setDraft({ combo: st.swap.combo, i: -1 }); st.swap = null; }
    if (st.bellAt && rt >= st.bellAt) { st.bellAt = 0; st.restEnd = st.nextAt; st.restSec = -1; if (soundRef.current) audio.bell(); }
    if (st.restEnd) {
      const sec = Math.ceil((st.restEnd - rt) / 1000);
      if (sec <= 0) { st.restEnd = 0; setRestLeft(null); }
      else if (sec !== st.restSec) { if (st.restSec !== -1 && soundRef.current) audio.tick(); st.restSec = sec; setRestLeft(sec); }
    }
    while (st.nextAt <= rt) {
      st.restEnd = 0; st.bellAt = 0; setRestLeft(null);
      if (!st.combo || st.i >= st.combo.length) {
        st.combo = drNextCombo(section, lv, st.prev, st.stats);
        st.prev = st.combo;
        st.i = 0;
      }
      const code = st.combo[st.i];
      const n = st.combo.length;
      const last = st.i === n - 1;
      fire(code, st.i, n, st.combo);
      const d = audio.dur(code);
      st.i++;
      const firedAt = st.nextAt;
      if (last && n > 1) { // اول کد آخر کامل پخش بشه، بعد زنگ، بعد شمارش معکوس
        st.bellAt = firedAt + Math.max(0.45, d + 0.15) * 1000;
        st.nextAt = st.bellAt + lv.pause * 1000;
      } else st.nextAt += Math.max(last ? lv.pause : lv.gap, d + (last ? 0.3 : 0.03)) * 1000;
      if (last) {
        st.combo = drNextCombo(section, lv, st.prev, st.stats);
        st.prev = st.combo;
        st.i = 0;
        st.swap = { combo: st.combo, at: Math.max(firedAt + 1000, st.nextAt - 1800) };
      }
    }
  };

  useEffect(() => {
    if (mode !== "prep" && mode !== "run") return undefined;
    const id = setInterval(tick, 30);
    return () => clearInterval(id);
  }, [mode]);

  const pause = () => {
    if (modeRef.current !== "prep" && modeRef.current !== "run") return;
    baseRef.current += Date.now() - startRef.current;
    audio.stop();
    audio.musicPause();
    S.current.resumeMode = modeRef.current;
    setM("paused");
  };
  const resume = () => {
    audio.unlock();
    startRef.current = Date.now();
    setM(S.current.resumeMode || "run");
    audio.musicStart();
    acquireLock();
  };

  // اگه برنامه از جلوی صفحه رفت (مثلاً اپ دیگه باز شد) تمرین خودکار متوقف بشه
  useEffect(() => {
    const vis = () => { if (document.visibilityState === "hidden") pause(); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, []);

  const rt = Math.max(0, clock - PREP_MS);
  const left = Math.max(0, totalMs - rt);
  const inPrep = mode === "prep" || (mode === "paused" && clock < PREP_MS);
  const prepNum = Math.max(1, Math.ceil((PREP_MS - clock) / 1000));
  const cat = shown ? DR_CODES[shown.code].cat : "punch";
  const color = DR_CAT_COLOR[cat];
  const fontPx = shown
    ? Math.max(48, Math.min(vp.h * 0.46, (vp.w * 0.9) / drTextWidth(shown.code)))
    : 0;
  const prog = Math.min(1, rt / totalMs);
  const F = { fontFamily: "Vazirmatn, sans-serif" };

  const iconBtn = {
    width: 46, height: 46, borderRadius: 23, border: "2px solid #E3E1DC", background: "#fff",
    color: "#0B0B0D", fontSize: 20, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center",
  };

  return (
    <div
      dir={APP_DIR}
      style={{
        position: "fixed", inset: 0, zIndex: 9999, background: "#FFFFFF", color: "#0B0B0D",
        display: "flex", flexDirection: "column", ...F,
        paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <style>{"@keyframes drPop{0%{transform:scale(.8);opacity:0}100%{transform:scale(1);opacity:1}}@keyframes drPulse{0%,100%{opacity:1}50%{opacity:.35}}"}</style>

      {/* نوار بالا: خروج، تایمر، پیشرفت */}
      <div style={{ padding: "12px 16px 0" }}>
        <div className="flex items-center justify-between">
          <button onClick={() => { audio.stop(); onExit(); }} style={iconBtn} aria-label="exit">✕</button>
          <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: 2, color: "#0B0B0D" }} dir="ltr">
            {inPrep || mode === "load" ? fmtClock(totalMs) : mode === "done" ? "00:00" : fmtClock(left)}
          </div>
          <div style={{ width: 46 }} />
        </div>
        <div style={{ height: 5, borderRadius: 3, background: "#EEECE8", marginTop: 12, overflow: "hidden" }} dir="ltr">
          <div style={{ height: "100%", width: `${(mode === "done" ? 1 : prog) * 100}%`, background: "#D91E2B", transition: "width .15s linear" }} />
        </div>
      </div>

      {/* وسط صفحه */}
      <div className="flex-1 flex flex-col items-center justify-center relative" style={{ minHeight: 0 }}>
        {mode === "load" && (
          <div style={{ fontSize: 16, fontWeight: 700, color: "#8A8790", animation: "drPulse 1.2s infinite" }}>{tr("در حال آماده‌سازی…")}</div>
        )}

        {inPrep && mode !== "load" && (
          <>
            <div style={{ fontSize: 17, fontWeight: 800, color: "#8A8790", marginBottom: 6 }}>{tr("آماده باش…")}</div>
            <div key={prepNum} style={{ fontSize: Math.min(vp.h * 0.36, vp.w * 0.7), lineHeight: 1, fontWeight: 900, color: "#0B0B0D", animation: "drPop .25s ease-out" }} dir="ltr">{prepNum}</div>
            <div style={{ fontSize: 13, color: "#8A8790", marginTop: 14, padding: "0 28px", textAlign: "center", lineHeight: 1.9 }}>{tr("فاصله و گارد خودت رو نسبت به مرکز تمرین تنظیم کن")}</div>
          </>
        )}

        {(mode === "run" || (mode === "paused" && !inPrep)) && (
          <>
            {restLeft !== null && (
              <div data-testid="rest-count" className="flex flex-col items-center">
                <div style={{ fontSize: 30, fontWeight: 900, color: "#0B0B0D" }}>{tr("اجرا کن!")}</div>
                <div dir="ltr" style={{ fontSize: Math.min(vp.h * 0.36, vp.w * 0.7), lineHeight: 1, fontWeight: 900, color: "#D91E2B" }}>{restLeft}</div>
              </div>
            )}
            {!shown && <div style={{ fontSize: 16, fontWeight: 700, color: "#8A8790" }}>{tr("گوش بده…")}</div>}
            {shown && restLeft === null && (
              <div
                key={shown.id}
                dir="ltr"
                style={{
                  fontSize: fontPx, lineHeight: 1, fontWeight: 900, color, letterSpacing: 0,
                  animation: "drPop .16s ease-out", opacity: faded ? 0.1 : 1, transition: "opacity .45s",
                  whiteSpace: "nowrap",
                }}
              >
                {shown.code}
              </div>
            )}
            {shown && restLeft === null && meaning && (
              <div style={{ fontSize: 18, fontWeight: 800, color: "#5B5961", marginTop: 14, opacity: faded ? 0.15 : 1, transition: "opacity .45s", textAlign: "center", padding: "0 20px" }}>
                {tr(DR_CODES[shown.code].fa)}
              </div>
            )}
          </>
        )}

        {mode === "done" && (
          <div className="flex flex-col items-center" style={{ padding: "0 28px", width: "100%" }}>
            <div style={{ width: 96, height: 96, borderRadius: 48, background: "#D91E2B", color: "#fff", fontSize: 56, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900 }}>✓</div>
            <div style={{ fontSize: 26, fontWeight: 900, marginTop: 18 }}>{tr("تمرین تمام شد!")}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#5B5961", marginTop: 8 }}>
              {tr("{n} کد در {m} دقیقه اجرا شد", { n: S.current.fired, m: totalMs / 60000 })}
            </div>
            <div className="flex gap-3 mt-7" style={{ width: "100%", maxWidth: 340 }}>
              <button
                onClick={() => { audio.unlock(); begin(); }}
                className="flex-1 py-3.5 rounded-2xl"
                style={{ background: "#D91E2B", color: "#fff", fontWeight: 900, fontSize: 16 }}
              >{tr("تکرار تمرین")}</button>
              <button
                onClick={onExit}
                className="flex-1 py-3.5 rounded-2xl"
                style={{ background: "#fff", color: "#0B0B0D", fontWeight: 900, fontSize: 16, border: "2px solid #E3E1DC" }}
              >{tr("بازگشت")}</button>
            </div>
          </div>
        )}

        {mode === "paused" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ background: "rgba(255,255,255,0.94)" }}>
            <div style={{ fontSize: 26, fontWeight: 900 }}>{tr("متوقف شد")}</div>
            <div className="flex gap-3 mt-6" style={{ width: "100%", maxWidth: 340, padding: "0 28px" }}>
              <button onClick={resume} className="flex-1 py-3.5 rounded-2xl" style={{ background: "#D91E2B", color: "#fff", fontWeight: 900, fontSize: 16 }}>{tr("ادامه")}</button>
              <button onClick={() => { audio.stop(); onExit(); }} className="flex-1 py-3.5 rounded-2xl" style={{ background: "#fff", color: "#0B0B0D", fontWeight: 900, fontSize: 16, border: "2px solid #E3E1DC" }}>{tr("خروج")}</button>
            </div>
          </div>
        )}
      </div>

      {/* پایین: نقطه‌های پیشرفت ترکیب + دکمه‌ی توقف */}
      <div className="flex flex-col items-center" style={{ paddingBottom: 18, minHeight: 96 }}>
        {(mode === "run" || mode === "paused" || mode === "prep") && draft && draft.combo.length > 1 && (() => {
          // پیش‌نویس ترکیب: کل ترکیب از قبل نوشته شده و هر کد با پخش شدن رنگی می‌شه
          const em = draft.combo.reduce((a, c) => a + drTextWidth(c), 0) + (draft.combo.length - 1) * 0.75;
          const fs = Math.max(15, Math.min(34, (vp.w * 0.9) / em));
          return (
            <div className="flex items-baseline justify-center flex-wrap mb-4" dir="ltr" style={{ gap: fs * 0.3, padding: "0 12px", fontSize: fs, lineHeight: 1.25 }} data-testid="drill-draft">
              {draft.combo.map((c, k) => (
                <React.Fragment key={k}>
                  {k > 0 && <span style={{ color: "#D5D2CC", fontWeight: 900, fontSize: fs * 0.6 }}>·</span>}
                  <span style={{ fontWeight: 900, color: k <= draft.i ? DR_CAT_COLOR[DR_CODES[c].cat] : "#CFCBC4", transition: "color .12s", textDecoration: k === draft.i ? "underline" : "none", textUnderlineOffset: 5, textDecorationThickness: 3 }}>{c}</span>
                </React.Fragment>
              ))}
            </div>
          );
        })()}
        {(mode === "run" || mode === "prep") && (
          <button onClick={pause} style={{ ...iconBtn, width: 58, height: 58, borderRadius: 29, fontSize: 22 }} aria-label="pause">❚❚</button>
        )}
      </div>
    </div>
  );
}

// ---------- صفحه‌ی «تمرینات پیشرفته» ----------
const DR_SECTIONS = [
  {
    id: "guard", num: 1, color: "#4DA3FF", title: "تمرین گارد و فاصله", sub: "BACK · PEEK · PHILLY", levels: false,
    desc: "در این بخش باید یک مرکز برای تمرینات خود در نظر بگیرید به عنوان حریف و با شنیدن کدهای مربوطه فاصله خود را با آن مرکز طبق تمرینات فصل‌های اصلی تنظیم کنید و باید با شنیدن کدهای تمرینی واکنش خود را هرچه سریع‌تر متناسب با کد مربوطه انجام دهید. واکنش‌های شما با کدهای زیر تعریف می‌شود:",
    codes: ["BACK", "PEEK", "PHILLY"],
  },
  {
    id: "punch", num: 2, color: "#D91E2B", title: "تمرین ضربات و ترکیب‌زنی", sub: "کدهای 1 تا 8", levels: true,
    desc: "در این بخش با ضربات بازی خواهیم کرد. هم می‌توانید این تمرینات را بدون کیسه بوکس و هم با کیسه بوکس یا با یک حریف به صورت سایه یا اسپارینگ تمرین کنید. در این بخش با کدهای زیر که هر کد مربوط به یک ضربه خاص است، واکنشی متناسب با همان کد نشان می‌دهید و آن ضربه را اجرا می‌کنید. توجه داشته باشید که ضربات تک اجرا نمی‌شوند و ترکیبی هستند. کدهای تمرینی این بخش:",
    codes: ["1", "2", "3", "4", "5", "6", "7", "8"],
  },
  {
    id: "move", num: 3, color: "#F3EEE6", title: "تمرینات جابجایی و رقص سر", sub: "کدهای A تا D", levels: true,
    desc: "در این بخش با جابجایی‌ها بازی خواهیم کرد. هم می‌توانید این تمرینات را با یک حریف به صورت سایه یا اسپارینگ مکمل ضربات تمرین کنید و هم به صورت تنها. در این بخش با کدهای زیر که هر کد مربوط به یک جابجایی خاص است، واکنشی متناسب با همان کد نشان می‌دهید و آن حرکت را اجرا می‌کنید. با بالا رفتن سطح، حرکات ترکیبی می‌شوند. کدهای تمرینی این بخش:",
    note: "کد C و D یا به صورت تک می‌آیند یا بعد از کد A و B. اگر کد C بعد از A یا B بیاید، رول را در همان جهت اسلیپ اجرا کنید.",
    codes: ["A", "B", "C", "D"],
  },
  {
    id: "mix", num: 4, color: "#4DA3FF", title: "ترکیب مسابقه‌ای کل تمرینات", sub: "گارد + ضربات + جابجایی", levels: true,
    desc: "این بخش مثل یک درگیری واقعی است: کدهای هر سه بخش قبلی (گارد، ضربات و جابجایی) با هم ترکیب می‌شوند. مثلاً ممکن است به ترتیب بشنوید: نزدیک شدن با گارد، چند ضربه، اسلیپ، ضدحمله و در نهایت دور شدن. با بالا رفتن سطح، ترکیب‌ها طولانی‌تر و سریع‌تر می‌شوند. کدهای این بخش، همان کدهای بخش‌های ۱ تا ۳ هستند:",
    codes: DR_ALL_CODES,
  },
];
const DR_LEVEL_NAMES = ["مبتدی", "متوسط", "حرفه‌ای"];
// gaps: سرعت دلخواه کاربر (فاصله‌ی ثانیه‌ای بین کدهای پشت‌سرهم داخل ترکیب) برای هر سه سطح؛ null یعنی پیش‌فرض خود سطح
// بلند کردن صدا تا حداکثر: اول نرمال می‌شه، بعد قله‌ها نرم فشرده می‌شن تا بدون خش، پرقدرت‌تر شنیده بشه
function drLoud(ctx, buf) {
  try {
    let peak = 0, sum = 0, n = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) for (const v of buf.getChannelData(ch)) peak = Math.max(peak, Math.abs(v));
    if (!peak) return buf;
    for (const v of buf.getChannelData(0)) { const x = Math.abs(v) / peak; if (x > 0.05) { sum += x * x; n++; } }
    const k = Math.max(2, Math.min(7, 0.8 / Math.sqrt(sum / (n || 1))));
    const out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const a = buf.getChannelData(ch), b = out.getChannelData(ch);
      for (let i = 0; i < a.length; i++) b[i] = (0.99 * Math.tanh((k * a[i]) / peak)) / Math.tanh(k);
    }
    return out;
  } catch { return buf; }
}
// سکوت اول و آخر فایل صدا رو می‌بُره تا کدها بتونن نزدیک‌تر به هم پخش بشن
function drTrim(ctx, buf) {
  try {
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    let a = 0, b = d.length - 1;
    while (a < b && Math.abs(d[a]) < peak * 0.03) a++;
    while (b > a && Math.abs(d[b]) < peak * 0.03) b--;
    a = Math.max(0, a - Math.floor(buf.sampleRate * 0.01));
    b = Math.min(d.length, b + Math.floor(buf.sampleRate * 0.05));
    if (!peak || b - a < 1) return buf;
    const out = ctx.createBuffer(buf.numberOfChannels, b - a, buf.sampleRate);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) out.getChannelData(ch).set(buf.getChannelData(ch).subarray(a, b));
    return out;
  } catch { return buf; }
}
const DR_GAP_MIN = 0.2;
const DR_GAP_MAX = 3;
const DR_DEFAULT_CFG = {
  punch: { lv: 0, min: 2, gaps: [null, null, null] },
  move: { lv: 0, min: 2, gaps: [null, null, null] },
  mix: { lv: 0, min: 3, gaps: [null, null, null] },
  sound: true, meaning: false, music: true,
};
const drClampGap = (g) => Math.min(DR_GAP_MAX, Math.max(DR_GAP_MIN, Math.round(Number(g) * 10) / 10));
// فاصله‌ی مؤثر بین کدها برای یک بخش/سطح (دلخواه کاربر یا پیش‌فرض)
function drGapOf(section, lvIdx, gaps) {
  const base = DR_LEVELS[section][lvIdx].gap;
  const g = gaps && gaps[lvIdx];
  return typeof g === "number" && isFinite(g) ? drClampGap(g) : base;
}

function DrillCodeRow({ code, admin }) {
  const cat = DR_CODES[code].cat;
  const bg = cat === "guard" ? "#1C6FD1" : cat === "punch" ? "#D91E2B" : "#F3EEE6";
  const fg = cat === "move" ? "#0B0B0D" : "#fff";
  const isWord = code.length > 1;
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const sm = { ...F, borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800 };
  return (
    <div className="flex flex-col gap-2 rounded-xl px-3 py-2" style={{ background: "#17161A", border: "1px solid #2c2a31" }}>
      <div className="flex items-center gap-3">
        <span
          dir="ltr"
          className="shrink-0 flex items-center justify-center font-black"
          style={{ background: bg, color: fg, borderRadius: 10, minWidth: isWord ? 78 : 40, height: 36, padding: "0 8px", fontFamily: "Vazirmatn, sans-serif", fontSize: isWord ? 14 : 20, letterSpacing: isWord ? 0.5 : 0 }}
        >{code}</span>
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold flex-1">{tr(DR_CODES[code].fa)}</span>
      </div>
      {admin && (
        <div className="flex items-center gap-2 flex-wrap" style={{ borderTop: "1px dashed #3a3840", paddingTop: 8 }}>
          <span style={{ ...F, color: admin.has ? "#4DA3FF" : "#8A8790" }} className="text-[11px] font-bold flex-1">
            {admin.has ? "🔊 فایل صوتی دارد" : "بدون فایل صوتی"}
          </span>
          {admin.has && (
            <button disabled={admin.busy} onClick={admin.onPlay} style={{ ...sm, background: "#1d2530", color: "#CFE3FF", border: "1px solid rgba(77,163,255,0.5)" }}>▶ پخش</button>
          )}
          <button disabled={admin.busy} onClick={admin.onUpload} style={{ ...sm, background: "#F3EEE6", color: "#0B0B0D", opacity: admin.busy ? 0.6 : 1 }}>
            {admin.busy ? "..." : admin.has ? "جایگزینی" : "بارگذاری صدا"}
          </button>
          {admin.has && (
            <button disabled={admin.busy} onClick={admin.onDelete} style={{ ...sm, background: "#3a1418", color: "#FF6B76" }}>حذف</button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- شدو ریتمیک: مربی با ریتم کف می‌زنه ----------
const RH_CODE = "CLAP"; // کد فایل صدای کف روی سرور (همون مسیر صدای کدها)
const RH_LEVELS = [
  { name: "مبتدی", n: 4, max: 3, gap: 0.55, rest: 5 },
  { name: "متوسط", n: 6, max: 4, gap: 0.45, rest: 7 },
  { name: "پیشرفته", n: 8, max: 4, gap: 0.36, rest: 10 },
];
// همه‌ی شکل‌های تقسیم n کف به دسته‌های ۱ تا max تایی
function rhShapes(n, max) {
  if (n === 0) return [[]];
  const out = [];
  for (let k = 1; k <= Math.min(max, n); k++) rhShapes(n - k, max).forEach((rest) => out.push([k, ...rest]));
  return out;
}
function rhPick(level, prev) {
  const all = rhShapes(level.n, level.max).filter((x) => x.join() !== (prev || []).join() && x.filter((k) => k === 1).length <= level.n / 2);
  return all[Math.floor(Math.random() * all.length)];
}
function rhSynth(ctx) { // اگه ادمین هنوز فایلی نذاشته
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.09), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 5);
  return b;
}
function rhLead(buf) { // سکوت اول فایل رو رد کن تا ریتم دقیق بمونه
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < peak * 0.1) i++;
  return i < d.length ? i / buf.sampleRate : 0;
}

// زنگِ «کد تموم شد، حالا اجرا کن» — با بوق‌های دیگه فرق داره
function drBell(ctx) {
  if (!ctx) return;
  const t = ctx.currentTime;
  [[880, 0.55], [1320, 0.3], [2217, 0.18]].forEach(([f, v]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.85);
  });
}
function rhTick(ctx) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.frequency.value = 1000;
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + 0.1);
}

function RhythmScreen({ onBack, isAdmin, authToken, isPaid, onSubscribe }) {
  const [cfg, setCfg] = useState({ lv: 0, min: 2, gaps: RH_LEVELS.map((l) => l.gap), rests: RH_LEVELS.map((l) => l.rest) });
  const [url, setUrl] = useState(null);
  const [msg, setMsg] = useState("");
  const [live, setLive] = useState(null); // { phase, combo, hit, left, restLeft }
  useBackStep(Boolean(live), () => stop());
  const [music, setMusic] = useState(null);
  const [paused, setPaused] = useState(false);
  const [preview, setPreview] = useState(false);
  const prevRef = useRef(null);
  const volTimer = useRef(null);
  const stopPreview = () => { if (prevRef.current) { prevRef.current.close(); prevRef.current = null; } setPreview(false); };
  const gate = useTrainGate();
  const R = useRef({ ctx: null, buf: null, lead: 0, timer: null, srcs: [] });
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const lv = RH_LEVELS[cfg.lv], gap = cfg.gaps[cfg.lv], rest = cfg.rests[cfg.lv];
  const gp = cfg.groupPause || 1.2; // فاصله‌ی بین آخرین کفِ یک دسته تا اولین کفِ دسته‌ی بعد
  const locked = !isAdmin && !isPaid;

  const stop = () => {
    const r = R.current;
    if (r.t0) { const m = (Date.now() - r.t0) / 60000; r.t0 = 0; if (m >= 1) logActivity("rhythm", { min: Math.min(m, cfg.min + 0.5) }); }
    clearInterval(r.timer);
    try { r.mp && r.mp.close(); } catch {}
    r.mp = null;
    setPaused(false);
    r.srcs.forEach((x) => { try { x.stop(); } catch {} });
    try { r.ctx && r.ctx.close(); } catch {}
    r.ctx = null; r.srcs = [];
    try { window.Capacitor?.Plugins?.KeepAwake?.allowSleep?.(); r.lock?.release?.(); } catch {}
    setLive(null);
  };
  useEffect(() => {
    let alive = true;
    AppStorage.get("rhythm-cfg").then((v) => { try { if (alive && v) setCfg(JSON.parse(v)); } catch {} });
    apiFetchDrillAudio().then((m) => { if (alive && m) setUrl(m[RH_CODE] || null); });
    apiFetchDrillMusic("/rhythm").then((m) => { if (alive && m) setMusic(m); });
    const vis = () => { if (document.visibilityState === "hidden") pause(); };
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; document.removeEventListener("visibilitychange", vis); stopPreview(); clearTimeout(volTimer.current); stop(); };
  }, []);
  useEffect(() => {
    window.__rhyBack = () => { if (R.current.ctx) { stop(); return true; } return false; };
    return () => { window.__rhyBack = null; };
  }, []);
  // توقف: ساعت صدا فریز می‌شه، پس کف‌ها و زمان‌بندی هم همون‌جا می‌مونن
  const pause = () => {
    const r = R.current;
    if (!r.ctx) return;
    r.ctx.suspend(); r.mp && r.mp.pause(); setPaused(true);
  };
  const resume = () => {
    const r = R.current;
    if (!r.ctx) return;
    r.ctx.resume(); r.mp && r.mp.start(); setPaused(false);
  };
  const update = (patch) => { const next = { ...cfg, ...patch }; setCfg(next); AppStorage.set("rhythm-cfg", JSON.stringify(next)); };
  const setAt = (key, v) => update({ [key]: cfg[key].map((x, i) => (i === cfg.lv ? v : x)) });

  const playAt = (t) => {
    const r = R.current;
    const src = r.ctx.createBufferSource();
    src.buffer = r.buf;
    src.connect(r.ctx.destination);
    src.start(t, r.lead);
    src.stop(t + 0.8);
    r.srcs.push(src);
  };
  const loop = () => {
    const r = R.current;
    const total = cfg.min * 60;
    let start = r.ctx.currentTime + 5, combo = null, times = [], until = start, phase = "prep", ticked = 0;
    r.timer = setInterval(() => {
      const now = r.ctx.currentTime;
      if (phase === "prep" && now < until && r.ctx.state === "running") {
        const n = Math.ceil(until - now);
        if (n !== ticked) { ticked = n; rhTick(r.ctx); }
      }
      if (now >= until) {
        if (phase !== "play") {
          if (now - start >= total) { phase = "done"; clearInterval(r.timer); r.mp && r.mp.fade && r.mp.fade(1500); setLive((x) => ({ ...x, phase, left: 0 })); return; }
          combo = rhPick(lv, combo);
          r.srcs = [];
          let t = now + 0.15;
          times = [];
          combo.forEach((k) => { for (let i = 0; i < k; i++) { times.push(t); playAt(t); t += gap; } t += Math.max(0, gp - gap); });
          phase = "play";
          until = times[times.length - 1] + 0.4;
        } else { phase = "rest"; until = now + rest; ticked = Math.ceil(rest); drBell(r.ctx); }
      }
      if (phase === "rest" && r.ctx.state === "running") {
        const n = Math.ceil(until - now);
        if (n > 0 && n < ticked) { ticked = n; rhTick(r.ctx); }
      }
      setLive({ phase, combo, hit: times.filter((t) => t <= now).length, left: Math.max(0, total - Math.max(0, now - start)), restLeft: Math.ceil(until - now) });
    }, 50);
  };
  const start = () => {
    if (locked) { onSubscribe && onSubscribe(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC(); // باید داخل لمس کاربر ساخته بشه
    ctx.resume();
    stopPreview();
    const mp = music && music.url ? makeDrillMusic(music, () => ctx) : null;
    if (mp) mp.prime(); // اجازه‌ی پخش آهنگ هم باید داخل لمس گرفته بشه
    const abort = () => { mp && mp.close(); ctx.close(); };
    gate.run(async () => {
      const m = await apiFetchDrillAudio();
      try {
        if (!m) throw new Error("net");
        if (m[RH_CODE]) {
          const res = await fetch(m[RH_CODE]);
          if (!res.ok) throw new Error("net");
          R.current.buf = drLoud(ctx, await ctx.decodeAudioData(await res.arrayBuffer()));
        } else R.current.buf = drLoud(ctx, rhSynth(ctx));
      } catch { abort(); gate.fail(); return; }
      R.current.ctx = ctx;
      R.current.mp = mp;
      R.current.t0 = Date.now();
      if (mp) { mp.start(); mp.load(); }
      R.current.lead = rhLead(R.current.buf);
      try { window.Capacitor?.Plugins?.KeepAwake?.keepAwake?.(); navigator.wakeLock?.request("screen").then((l) => { R.current.lock = l; }).catch(() => {}); } catch {}
      setLive({ phase: "prep", combo: null, hit: 0, left: cfg.min * 60, restLeft: 5 });
      loop();
    }, abort);
  };
  const togglePreview = async () => {
    if (prevRef.current) { stopPreview(); return; }
    const mp = makeDrillMusic(music, drPreviewCtx);
    prevRef.current = mp;
    setPreview(true);
    mp.prime(); mp.start();
    const ok = await mp.load();
    if (prevRef.current === mp && !ok) { stopPreview(); setMsg("آهنگ پخش نشد"); }
  };
  const changeVolume = (v) => {
    const nv = drClampVol(v);
    setMusic((m) => ({ ...m, volume: nv }));
    if (prevRef.current) prevRef.current.setVolume(nv);
    clearTimeout(volTimer.current);
    volTimer.current = setTimeout(async () => {
      try { await apiSetDrillMusicVolume(nv, authToken, "/rhythm"); setMsg("بلندی صدا ذخیره شد ✓"); }
      catch (e) { setMsg(e.message || "خطا"); }
    }, 600);
  };
  const pickMusic = () => {
    stopPreview();
    const input = document.createElement("input");
    input.type = "file"; input.accept = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus";
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      if (f.size > DR_MUSIC_MAX_BYTES) { setMsg("حجم آهنگ بیشتر از ۱۵ مگابایته"); return; }
      setMsg("در حال بارگذاری آهنگ…");
      try { setMusic(await apiUploadDrillMusic(f, authToken, "/rhythm")); setMsg("آهنگ ذخیره شد ✓"); }
      catch (e) { setMsg(e.message || "خطا"); }
    };
    input.click();
  };
  const removeMusic = async () => {
    stopPreview();
    try { setMusic(await apiDeleteDrillMusic(authToken, "/rhythm")); setMsg("آهنگ حذف شد"); }
    catch (e) { setMsg(e.message || "خطا"); }
  };
  const pick = () => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus";
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      setMsg("…");
      try { setUrl(await apiUploadDrillAudio(RH_CODE, f, authToken)); setMsg("صدای کف ذخیره شد ✓"); }
      catch (e) { setMsg(e.message || "خطا"); }
    };
    input.click();
  };
  const remove = async () => {
    try { await apiDeleteDrillAudio(RH_CODE, authToken); setUrl(null); setMsg("صدا حذف شد"); }
    catch (e) { setMsg(e.message || "خطا"); }
  };

  if (live) {
    let n = 0;
    const total = cfg.min * 60;
    const done = live.phase === "done";
    const counting = live.phase === "prep" || live.phase === "rest";
    const red = "#D91E2B";
    const round = { width: 46, height: 46, borderRadius: 23, border: "2px solid #E3E1DC", background: "#fff", color: "#0B0B0D", fontSize: 18, fontWeight: 900 };
    const big = { flex: 1, borderRadius: 16, padding: "14px 0", fontWeight: 900, fontSize: 16 };
    return (
      <div dir={APP_DIR} data-testid="rhythm-run" style={{ ...F, position: "fixed", inset: 0, zIndex: 9999, background: "#FFFFFF", color: "#0B0B0D", display: "flex", flexDirection: "column", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <style>{"@keyframes rhPop{0%{transform:scale(1.35);opacity:0}100%{transform:scale(1);opacity:1}}"}</style>
        <div style={{ padding: "12px 16px 0" }}>
          <div className="flex items-center justify-between">
            <button onClick={stop} style={round} aria-label="exit">✕</button>
            <div dir="ltr" style={{ fontSize: 34, fontWeight: 900, letterSpacing: 2 }}>{fmtMMSS(live.left)}</div>
            <div style={{ width: 46 }} />
          </div>
          <div dir="ltr" style={{ height: 5, borderRadius: 3, background: "#EEECE8", marginTop: 12, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${done ? 100 : (1 - live.left / total) * 100}%`, background: red }} />
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6" style={{ gap: 18 }}>
          {counting && (
            <>
              <div style={{ fontSize: 20, fontWeight: 900, color: "#5B5961" }}>{live.phase === "prep" ? tr("آماده باش…") : tr("اجرا کن!")}</div>
              <div key={live.phase + live.restLeft} dir="ltr" style={{ fontSize: "min(62vw, 36vh)", lineHeight: 1, fontWeight: 900, color: red, textShadow: "0 8px 0 rgba(217,30,43,0.18)", animation: "rhPop .3s ease-out" }}>{live.restLeft}</div>
            </>
          )}
          {live.phase === "play" && (
            <div dir="ltr" className="flex flex-wrap justify-center" style={{ gap: 30 }}>
              {live.combo.map((k, g) => (
                <span key={g} className="flex" style={{ gap: 10 }}>
                  {Array.from({ length: k }, (_, i) => { const on = n++ < live.hit; return <span key={i} style={{ width: 38, height: 38, borderRadius: 19, background: on ? red : "#EEECE8", transform: on ? "scale(1.12)" : "none", transition: "transform .08s" }} />; })}
                </span>
              ))}
            </div>
          )}
          {live.phase === "play" && <div style={{ fontSize: 48, fontWeight: 900, color: red }}>{tr("بزن!")}</div>}
          {done && <div style={{ fontSize: 28, fontWeight: 900 }}>{tr("تمرین تمام شد!")}</div>}
        </div>
        <div className="flex gap-3 px-6 pb-6">
          {done ? (
            <>
              <button onClick={() => { stop(); start(); }} style={{ ...big, background: red, color: "#fff" }}>{tr("تکرار تمرین")}</button>
              <button onClick={stop} style={{ ...big, border: "2px solid #E3E1DC" }}>{tr("بازگشت")}</button>
            </>
          ) : (
            <>
              <button onClick={paused ? resume : pause} style={{ ...big, background: red, color: "#fff" }}>{paused ? tr("ادامه") : "❚❚ " + tr("توقف")}</button>
              {paused && <button onClick={stop} style={{ ...big, border: "2px solid #E3E1DC" }}>{tr("خروج")}</button>}
            </>
          )}
        </div>
      </div>
    );
  }
  const small = { ...F, borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 800, background: "#F3EEE6", color: "#0B0B0D" };
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8" dir={APP_DIR} style={{ ...F, color: "#F3EEE6" }}>
      {gate.node}
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} style={small}>{tr("› بازگشت")}</button>
        <h1 className="text-lg font-black">{tr("شدو ریتمیک")}</h1>
      </div>
      <div className="rounded-xl px-4 py-3 mb-3 text-sm leading-7" style={{ background: "#17161A", border: "1px solid #D91E2B" }}>
        {tr("مربی با ریتم کف می‌زند. هر کف یک حرکت است و مکث کوتاه، دسته‌ها را از هم جدا می‌کند. با همین تعداد و ریتم، ترکیب دلخواه خودت را سایه‌زنی کن: ضربه، دفاع یا جابه‌جایی.")}
        <div className="mt-1" style={{ color: "#F5C84B" }}>{tr("مثلاً دو کف، مکث، سه کف: دو ضربه، مکث، سه ضربه. بعد از هر ترکیب به گارد برگرد و برای بعدی آماده شو.")}</div>
        <div className="mt-1" style={{ color: "#39FF88" }}>{tr("صدای زنگ یعنی کد تمام شد؛ حالا اجرا کن. شمارش معکوس، زمان اجرای توست.")}</div>
      </div>
      <div className="flex gap-2 mb-3">
        {RH_LEVELS.map((l, i) => (
          <button key={l.name} onClick={() => update({ lv: i })} className="flex-1 rounded-xl py-2.5 text-sm font-black" style={{ ...F, background: cfg.lv === i ? "#D91E2B" : "#17161A", color: "#fff", border: "1px solid #3a3840" }}>
            {tr(l.name)}<div style={{ fontSize: 10 }}>{tr("{n} کد", { n: l.n })}</div>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 mb-4">
        <TimerStepper label={tr("مدت تمرین")} value={cfg.min} min={1} max={5} step={1} format={(v) => tr("{n} دقیقه", { n: v })} onChange={(v) => update({ min: v })} />
        <TimerStepper label={tr("فاصله‌ی بین کف‌ها")} value={Math.round(gap * 100)} min={25} max={90} step={5} format={(v) => tr("{n} ثانیه", { n: (v / 100).toFixed(2) })} onChange={(v) => setAt("gaps", v / 100)} />
        <TimerStepper label={tr("مکث بین دسته‌های کف")} value={Math.round(gp * 10)} min={4} max={40} step={1} format={(v) => tr("{n} ثانیه", { n: (v / 10).toFixed(1) })} onChange={(v) => update({ groupPause: v / 10 })} />
        <TimerStepper label={tr("مکث بعد از هر ترکیب")} value={rest} min={5} max={10} step={1} format={(v) => tr("{n} ثانیه", { n: v })} onChange={(v) => setAt("rests", v)} />
      </div>
      <button onClick={start} className="w-full py-4 text-lg" style={{ ...F, background: "#D91E2B", color: "#fff", borderRadius: 16, fontWeight: 900 }}>{locked ? "🔒 " + tr("خرید اشتراک") : "▶ " + tr("شروع تمرین")}</button>
      {isAdmin && (
        <div className="rounded-xl p-3 mt-4" style={{ background: "#17161A", border: "1px dashed #F3EEE6" }}>
          <div className="text-xs font-black mb-2">صدای کف زدن (فقط ادمین): {url ? "فایل بارگذاری شده" : "هنوز فایلی نیست؛ صدای پیش‌فرض پخش می‌شه"}</div>
          <div className="flex gap-2"><button onClick={pick} style={small}>{url ? "جایگزینی" : "بارگذاری صدا"}</button>{url && <button onClick={remove} style={small}>حذف</button>}</div>
          <div className="text-xs font-black mt-4 mb-2">آهنگ پس‌زمینه: {music && music.url ? "فایل بارگذاری شده" : "ندارد"}</div>
          <div className="flex gap-2"><button onClick={pickMusic} style={small}>{music && music.url ? "جایگزینی آهنگ" : "بارگذاری آهنگ"}</button>{music && music.url && <button onClick={removeMusic} style={small}>حذف</button>}</div>
          {music && music.url && (
            <>
              <button onClick={togglePreview} style={{ ...small, marginTop: 8 }}>{preview ? "■ توقف" : "▶ پخش آزمایشی"}</button>
              <div className="flex items-center gap-3 mt-2" dir="ltr">
                <span>🔈</span>
                <input type="range" min={0} max={100} step={1} value={Math.round(drClampVol(music.volume) * 100)} onChange={(e) => changeVolume(Number(e.target.value) / 100)} aria-label="بلندی صدای آهنگ" style={{ flex: 1, accentColor: "#D91E2B", height: 28 }} />
                <span className="text-xs font-black" style={{ minWidth: 40 }}>{Math.round(drClampVol(music.volume) * 100)}٪</span>
              </div>
            </>
          )}
          <div className="text-[11px] mt-2">صدای کف باید فقط یک کف کوتاه باشه. {msg}</div>
        </div>
      )}
    </div>
  );
}

// ---------- تقویت شوک ضربات ----------
const SH_T = { // کلید: اسم، x، y، شعاع
  J: ["چپ", 150, 40, 24], C: ["راست", 210, 40, 24],
  HL: ["هوک چپ", 36, 40, 23], HR: ["هوک راست", 324, 40, 23],
  UL: ["آپرکات چپ", 108, 112, 26], UR: ["آپرکات راست", 252, 112, 26],
  BL: ["بادی‌شات چپ", 36, 184, 23], BR: ["بادی‌شات راست", 324, 184, 23],
  SL: ["شکم چپ", 180, 184, 58], SR: ["شکم راست", 180, 184, 58],
};
const SH_PAIRS = [["J", "C"], ["HL", "HR"], ["UL", "UR"], ["BL", "BR"], ["SL", "SR"]];
const SH_COMBOS = ["J C HL C", "J J C HL", "J C UL C", "J SR HL C", "BL C HL C", "J C BL HR", "UL UR HL C", "J C HL C J",
  "J UR HL C SL", "J C SL SR HL C", "J J C HL UR HL", "BL BR UL UR HL HR", "J C HL BR HL C J", "SL SR J C UL UR HL C", "J C BL C HL UR J C"].map((x) => x.split(" "));
const SH_MODES = [
  { name: "ضربه تکی", sub: "مبتدی", gap: 2.2, lo: 1, hi: 4, rest: 0,
    text: "هر بار فقط یک دایره روشن می‌شود. هدف، ساختن «شوک» در همان یک ضربه است. بعد از هر ضربه دستت را شل کن، به گارد برگرد و منتظر بوق بعدی بمان." },
  { name: "اتصال شوک", sub: "دو ضربه همجنس", gap: 0.7, lo: 0.4, hi: 1.2, rest: 5,
    text: "دو ضربه همجنس پشت سر هم روشن می‌شوند. ضربه اول را بزن و مشتت را محکم نگه دار. با همان سرعت به گارد برگردان تا نیروی برگشت، چرخش لگن و ضربه دوم را پرتاب کند." },
  { name: "حرفه‌ای", sub: "۴ تا ۸ ضربه", gap: 0.6, lo: 0.3, hi: 1, rest: 5,
    text: "ترکیب‌های ۴ تا ۸ ضربه‌ای. هر ضربه شوک کامل خودش را دارد و برگشت هر دست، ضربه بعدی را می‌سازد. اول دقیق بزن، بعد سرعت را بالا ببر. نفس را با هر ضربه کوتاه بیرون بده." },
];
function shPick(mode, hooks, level, prev) {
  const ok = (k) => hooks || k[0] !== "H";
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  let c;
  do {
    if (mode === 0) c = [rnd(Object.keys(SH_T).filter(ok))];
    else if (mode === 1) { c = [...rnd(SH_PAIRS.filter((p) => ok(p[0])))]; if (Math.random() < 0.3) c.reverse(); }
    else c = rnd(SH_COMBOS.filter((x) => x.every(ok) && (level ? x.length >= 6 : x.length <= 5)));
  } while (c.join() === prev);
  return c;
}
function ShockBoard({ on, hooks }) {
  const lit = (k) => on === k;
  const label = { fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, textAnchor: "middle", dominantBaseline: "middle" };
  return (
    <svg viewBox="0 0 360 360" data-testid="shock-board" style={{ width: "100%", maxWidth: 420, maxHeight: "46vh", display: "block" }} direction="rtl">
      <defs>
        <radialGradient id="shGlow"><stop offset="35%" stopColor="#39FF88" stopOpacity="0.95" /><stop offset="100%" stopColor="#39FF88" stopOpacity="0" /></radialGradient>
        <linearGradient id="shBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1d1b20" /><stop offset="1" stopColor="#08080a" /></linearGradient>
        <linearGradient id="shChrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="0.5" stopColor="#77767c" /><stop offset="1" stopColor="#e8e8ec" /></linearGradient>
      </defs>
      <rect x="4" y="4" width="352" height="352" rx="28" fill="url(#shBg)" stroke="#D91E2B" strokeWidth="5" />
      <path d="M36 40H324V328H36Z M36 40L180 184L324 40" fill="none" stroke="url(#shChrome)" strokeWidth="3.5" strokeLinejoin="round" />
      {Object.entries(SH_T).filter(([k]) => (hooks || k[0] !== "H") && k[0] !== "S").map(([k, [name, x, y, r]]) => (
        <g key={k}>
          {lit(k) && <circle cx={x} cy={y} r={r * 2} fill="url(#shGlow)" />}
          <circle cx={x} cy={y} r={r} fill={lit(k) ? "#2BE070" : "#201e24"} stroke={lit(k) ? "#ffffff" : "#D91E2B"} strokeWidth="3" />
          <text x={x} y={y} fontSize={name.length > 4 ? 9 : 12} fill={lit(k) ? "#04210F" : "#cfcdd4"} style={label}>{name.replace("‌شات", "").replace("آپرکات", "آپر")}</text>
        </g>
      ))}
      {(lit("SL") || lit("SR")) && <circle cx={lit("SL") ? 152 : 208} cy="184" r="78" fill="url(#shGlow)" />}
      <path d="M180 126a58 58 0 0 0 0 116z" fill={lit("SL") ? "#2BE070" : "#26232b"} stroke="#D91E2B" strokeWidth="3" />
      <path d="M180 126a58 58 0 0 1 0 116z" fill={lit("SR") ? "#2BE070" : "#26232b"} stroke="#D91E2B" strokeWidth="3" />
      <text x="151" y="184" fontSize="12" fill={lit("SL") ? "#04210F" : "#cfcdd4"} style={label}>شکم چپ</text>
      <text x="209" y="184" fontSize="12" fill={lit("SR") ? "#04210F" : "#cfcdd4"} style={label}>شکم راست</text>
    </svg>
  );
}

function ShockScreen({ onBack, isAdmin, authToken, isPaid, onSubscribe }) {
  const [cfg, setCfg] = useState({ mode: 0, level: 0, min: 2, sound: true, names: true, hooks: true, gaps: SH_MODES.map((m) => m.gap), rests: SH_MODES.map((m) => m.rest) });
  const [live, setLive] = useState(null);
  useBackStep(Boolean(live), () => stop());
  const [music, setMusic] = useState(null);
  const [beepUrl, setBeepUrl] = useState(null);
  const [msg, setMsg] = useState("");
  const [paused, setPaused] = useState(false);
  const gate = useTrainGate();
  const R = useRef({});
  const prevRef = useRef(null);
  const volT = useRef(null);
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const M = SH_MODES[cfg.mode], gap = cfg.gaps[cfg.mode], rest = cfg.rests[cfg.mode];
  const stopPreview = () => { prevRef.current && prevRef.current.close(); prevRef.current = null; };
  const stop = () => {
    const r = R.current;
    if (r.t0) { const m = (Date.now() - r.t0) / 60000; r.t0 = 0; if (m >= 1) logActivity("shock", { min: Math.min(m, cfg.min + 0.5) }); }
    clearInterval(r.timer);
    try { r.mp && r.mp.close(); r.ctx && r.ctx.close(); } catch {}
    try { window.Capacitor?.Plugins?.KeepAwake?.allowSleep?.(); r.lock?.release?.(); } catch {}
    R.current = {}; setLive(null); setPaused(false);
  };
  const pause = () => { const r = R.current; if (!r.ctx) return; r.ctx.suspend(); r.mp && r.mp.pause(); setPaused(true); };
  const resume = () => { const r = R.current; if (!r.ctx) return; r.ctx.resume(); r.mp && r.mp.start(); setPaused(false); };
  useEffect(() => {
    let alive = true;
    AppStorage.get("shock-cfg").then((v) => { try { if (alive && v) setCfg((c) => ({ ...c, ...JSON.parse(v) })); } catch {} });
    apiFetchDrillMusic("/shock").then((m) => { if (alive && m) setMusic(m); });
    apiFetchDrillAudio().then((m) => { if (alive && m) setBeepUrl(m.BEEP || null); });
    window.__rhyBack = () => { if (R.current.ctx) { stop(); return true; } return false; };
    const vis = () => { if (document.visibilityState === "hidden") pause(); };
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; window.__rhyBack = null; document.removeEventListener("visibilitychange", vis); clearTimeout(volT.current); stopPreview(); stop(); };
  }, []);
  const update = (patch) => { const next = { ...cfg, ...patch }; setCfg(next); AppStorage.set("shock-cfg", JSON.stringify(next)); };
  const setAt = (key, v) => update({ [key]: cfg[key].map((x, i) => (i === cfg.mode ? v : x)) });
  const beep = (t) => { // بوق بلند، یا فایل ادمین
    const r = R.current;
    const g = r.ctx.createGain(); g.connect(r.ctx.destination);
    if (r.buf) { const s = r.ctx.createBufferSource(); s.buffer = r.buf; s.connect(g); s.start(t); s.stop(t + 0.6); return; }
    const o = r.ctx.createOscillator(); o.type = "square"; o.frequency.value = 1250;
    g.gain.setValueAtTime(0.9, t); g.gain.setValueAtTime(0.9, t + 0.14); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); o.start(t); o.stop(t + 0.21);
  };
  const loop = () => {
    const r = R.current, total = cfg.min * 60;
    const start = r.ctx.currentTime + 5;
    let until = start, phase = "prep", combo = [], times = [], ticked = 0, fired = 0, bellAt = 0, restEnd = 0, restTick = 0;
    r.timer = setInterval(() => {
      const now = r.ctx.currentTime;
      if (phase === "prep" && now < until && r.ctx.state === "running") {
        const n = Math.ceil(until - now);
        if (n !== ticked) { ticked = n; rhTick(r.ctx); }
      }
      if (now >= until) {
        if (now - start >= total) { clearInterval(r.timer); r.mp && r.mp.fade && r.mp.fade(1500); setLive((x) => ({ ...x, phase: "done", on: null, left: 0 })); return; }
        combo = shPick(cfg.mode, cfg.hooks, cfg.level, combo.join());
        times = combo.map((_, i) => now + 0.08 + i * gap);
        if (cfg.sound) times.forEach(beep);
        bellAt = combo.length > 1 ? times[times.length - 1] + 0.6 : 0;
        fired += combo.length;
        phase = "play";
        until = times[times.length - 1] + (cfg.mode === 0 ? gap : 0.6 + rest);
      }
      if (bellAt && now >= bellAt) { bellAt = 0; restEnd = until; restTick = Math.ceil(until - now); if (cfg.sound) drBell(r.ctx); }
      if (now >= restEnd) restEnd = 0;
      let restLeft = null;
      if (restEnd) {
        restLeft = Math.ceil(restEnd - now);
        if (restLeft < restTick && r.ctx.state === "running") { restTick = restLeft; if (cfg.sound) rhTick(r.ctx); }
      }
      const i = times.filter((t) => t <= now).length - 1;
      const on = phase === "play" && i >= 0 && now - times[i] < Math.min(0.55, gap * 0.75) ? combo[i] : null;
      setLive({ phase, combo, i, on, restLeft, fired, left: Math.max(0, total - Math.max(0, now - start)), count: Math.ceil(until - now) });
    }, 30);
  };
  const start = () => {
    if (!isAdmin && !isPaid) { onSubscribe && onSubscribe(); return; }
    stopPreview();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC(); ctx.resume();
    const mp = music && music.url ? makeDrillMusic(music, () => ctx) : null;
    mp && mp.prime();
    const abort = () => { mp && mp.close(); ctx.close(); };
    gate.run(async () => {
      let buf = null;
      try {
        const m = await apiFetchDrillAudio();
        if (!m) throw new Error("net");
        if (m.BEEP) { const res = await fetch(m.BEEP); if (!res.ok) throw new Error("net"); buf = await ctx.decodeAudioData(await res.arrayBuffer()); }
      } catch { abort(); gate.fail(); return; }
      R.current = { ctx, mp, buf, t0: Date.now() };
      if (mp) { mp.start(); mp.load(); }
      try { window.Capacitor?.Plugins?.KeepAwake?.keepAwake?.(); navigator.wakeLock?.request("screen").then((l) => { R.current.lock = l; }).catch(() => {}); } catch {}
      setLive({ phase: "prep", combo: [], i: -1, on: null, fired: 0, left: cfg.min * 60, count: 5 });
      loop();
    }, abort);
  };
  const upload = (max, fn) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus";
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      if (f.size > max) { setMsg("حجم فایل زیاد است"); return; }
      setMsg("در حال بارگذاری…");
      try { await fn(f); setMsg("ذخیره شد ✓"); } catch (e) { setMsg(e.message || "خطا"); }
    };
    input.click();
  };
  const act = async (fn) => { try { await fn(); setMsg("انجام شد ✓"); } catch (e) { setMsg(e.message || "خطا"); } };
  const preview = () => { if (prevRef.current) { stopPreview(); return; } const mp = makeDrillMusic(music, drPreviewCtx); prevRef.current = mp; mp.prime(); mp.start(); mp.load(); };
  const volume = (v) => {
    const nv = drClampVol(v);
    setMusic((m) => ({ ...m, volume: nv }));
    prevRef.current && prevRef.current.setVolume(nv);
    clearTimeout(volT.current);
    volT.current = setTimeout(() => act(() => apiSetDrillMusicVolume(nv, authToken, "/shock")), 600);
  };
  const red = "#D91E2B";

  if (live) {
    const done = live.phase === "done", total = cfg.min * 60;
    const big = { flex: 1, borderRadius: 16, padding: "14px 0", fontWeight: 900, fontSize: 16 };
    return (
      <div dir={APP_DIR} data-testid="shock-run" style={{ ...F, position: "fixed", inset: 0, zIndex: 9999, background: "#fff", color: "#0B0B0D", display: "flex", flexDirection: "column", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div style={{ padding: "12px 16px 0" }}>
          <div className="flex items-center justify-between">
            <button onClick={stop} aria-label="exit" style={{ width: 46, height: 46, borderRadius: 23, border: "2px solid #E3E1DC", fontWeight: 900 }}>✕</button>
            <div dir="ltr" style={{ fontSize: 34, fontWeight: 900 }}>{fmtMMSS(live.left)}</div>
            <div style={{ width: 46 }} />
          </div>
          <div dir="ltr" style={{ height: 5, background: "#EEECE8", marginTop: 12 }}><div style={{ height: "100%", background: red, width: `${done ? 100 : (1 - live.left / total) * 100}%` }} /></div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-3 relative" style={{ minHeight: 0, gap: 12 }}>
          <ShockBoard on={live.on} hooks={cfg.hooks} />
          {live.phase === "prep" && <div className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(255,255,255,0.9)", color: red, fontSize: "min(62vw, 36vh)", fontWeight: 900 }} dir="ltr">{live.count}</div>}
          <div style={{ minHeight: 34, fontSize: 24, fontWeight: 900, color: done ? "#0B0B0D" : "#12914A" }}>
            {done ? `تمرین تمام شد! ${live.fired} ضربه` : live.restLeft ? "" : cfg.names && live.i >= 0 ? SH_T[live.combo[live.i]][0] : ""}
          </div>
          {!done && live.restLeft && (
            <div data-testid="rest-count" className="text-center">
              <div style={{ fontSize: 24, fontWeight: 900 }}>اجرا کن!</div>
              <div dir="ltr" style={{ fontSize: "min(26vw, 14vh)", lineHeight: 1.1, fontWeight: 900, color: red }}>{live.restLeft}</div>
              {cfg.names && <div style={{ fontSize: 13, fontWeight: 800, color: "#5B5961" }}>{live.combo.map((k) => SH_T[k][0]).join(" ← ")}</div>}
            </div>
          )}
          <div className="flex gap-2" dir="ltr" style={{ minHeight: 14 }}>
            {!done && !live.restLeft && live.combo.length > 1 && live.combo.map((k, i) => <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: i <= live.i ? "#2BE070" : "#E3E1DC" }} />)}
          </div>
        </div>
        <div className="flex gap-3 px-6 pb-6">
          {done ? (<>
            <button onClick={() => { stop(); start(); }} style={{ ...big, background: red, color: "#fff" }}>تکرار تمرین</button>
            <button onClick={stop} style={{ ...big, border: "2px solid #E3E1DC" }}>بازگشت</button>
          </>) : (<>
            <button onClick={paused ? resume : pause} style={{ ...big, background: red, color: "#fff" }}>{paused ? "ادامه" : "❚❚ توقف"}</button>
            {paused && <button onClick={stop} style={{ ...big, border: "2px solid #E3E1DC" }}>خروج</button>}
          </>)}
        </div>
      </div>
    );
  }
  const card = { background: "#17161A", border: "1px solid #3a3840", borderRadius: 14, padding: 12 };
  const small = { ...F, borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 800, background: "#F3EEE6", color: "#0B0B0D" };
  const chip = (active) => ({ ...F, flex: 1, borderRadius: 12, padding: "9px 2px", fontWeight: 900, fontSize: 13, color: "#fff", background: active ? red : "#17161A", border: "1px solid #3a3840" });
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8 flex flex-col gap-3 [&>*]:shrink-0" dir={APP_DIR} style={{ ...F, color: "#F3EEE6" }}>
      {gate.node}
      <div className="flex items-center justify-between">
        <button onClick={onBack} style={small}>{tr("› بازگشت")}</button>
        <h1 className="text-lg font-black">{tr("تقویت شوک ضربات")}</h1>
      </div>
      <div className="flex justify-center"><ShockBoard on={null} hooks={cfg.hooks} /></div>
      <div className="text-sm leading-7" style={{ ...card, border: "1px solid " + red }}>
        <b style={{ color: "#F5C84B" }}>اجرای درست شوک:</b> در گارد بایست و دست‌ها را باز و شل نگه دار. با روشن شدن دایره، دستِ همان طرف را سریع جلو ببر، انگار می‌خواهی طنابی را بقاپی، و در لحظه‌ی آخر مشت را محکم ببند. همین سفت شدنِ ناگهانی شوک را می‌سازد.
        <div className="mt-1" style={{ color: "#CFC9BF" }}>از پا و لگن نیرو بگیر، آرنج را تا آخر قفل نکن، دست دیگر کنار صورت بماند و قبل از شروع گرم کن.</div>
      </div>
      <div className="flex gap-2">{SH_MODES.map((m, i) => <button key={m.name} onClick={() => update({ mode: i })} style={chip(cfg.mode === i)}>{m.name}<div style={{ fontSize: 10 }}>{m.sub}</div></button>)}</div>
      <div className="text-sm leading-7" style={card}>{M.text}</div>
      {cfg.mode === 2 && <div className="flex gap-2">{["متوسط (۴ تا ۵)", "حرفه‌ای (۶ تا ۸)"].map((n, i) => <button key={n} onClick={() => update({ level: i })} style={chip(cfg.level === i)}>{n}</button>)}</div>}
      <TimerStepper label="مدت تمرین" value={cfg.min} min={1} max={5} step={1} format={(v) => `${v} دقیقه`} onChange={(v) => update({ min: v })} />
      <TimerStepper label="فاصله‌ی ضربات (ثانیه)" value={Math.round(gap * 10)} min={M.lo * 10} max={M.hi * 10} step={1} format={(v) => (v / 10).toFixed(1)} onChange={(v) => setAt("gaps", v / 10)} />
      {cfg.mode > 0 && <TimerStepper label="مکث بین ترکیب‌ها (ثانیه)" value={rest} min={2} max={10} step={1} format={(v) => `${v}`} onChange={(v) => setAt("rests", v)} />}
      <TimerToggle label="صدای بوق" on={cfg.sound} onChange={() => update({ sound: !cfg.sound })} />
      <TimerToggle label="نمایش اسم ضربه" on={cfg.names} onChange={() => update({ names: !cfg.names })} />
      <TimerToggle label="دایره‌های هوک (دو گوشه‌ی بالا)" on={cfg.hooks} onChange={() => update({ hooks: !cfg.hooks })} />
      <button onClick={start} className="w-full py-4 text-lg" style={{ ...F, background: red, color: "#fff", borderRadius: 16, fontWeight: 900 }}>{!isAdmin && !isPaid ? "🔒 خرید اشتراک" : "▶ شروع تمرین"}</button>
      {isAdmin && (
        <div style={{ ...card, border: "1px dashed #F3EEE6" }} className="flex flex-col gap-2 text-xs font-bold">
          <div>صدای بوق (ادمین): {beepUrl ? "فایل شما" : "بوق پیش‌فرض"}</div>
          <div className="flex gap-2">
            <button style={small} onClick={() => upload(DR_AUDIO_MAX_BYTES, async (f) => setBeepUrl(await apiUploadDrillAudio("BEEP", f, authToken)))}>بارگذاری بوق</button>
            {beepUrl && <button style={small} onClick={() => act(async () => { await apiDeleteDrillAudio("BEEP", authToken); setBeepUrl(null); })}>حذف</button>}
          </div>
          <div className="mt-2">آهنگ پس‌زمینه: {music && music.url ? "بارگذاری شده" : "ندارد"}</div>
          <div className="flex gap-2">
            <button style={small} onClick={() => { stopPreview(); upload(DR_MUSIC_MAX_BYTES, async (f) => setMusic(await apiUploadDrillMusic(f, authToken, "/shock"))); }}>بارگذاری آهنگ</button>
            {music && music.url && <button style={small} onClick={preview}>▶ / ■ آزمایشی</button>}
            {music && music.url && <button style={small} onClick={() => { stopPreview(); act(async () => setMusic(await apiDeleteDrillMusic(authToken, "/shock"))); }}>حذف</button>}
          </div>
          {music && music.url && <input type="range" dir="ltr" min={0} max={100} value={Math.round(drClampVol(music.volume) * 100)} onChange={(e) => volume(Number(e.target.value) / 100)} aria-label="بلندی صدای آهنگ" style={{ accentColor: red }} />}
          <div>{msg}</div>
        </div>
      )}
    </div>
  );
}

// ---------- برنامه‌ی دویدن (GPS) ----------
const RUN_KIND = { warm: ["گرم کردن", "#F5A524", 3.8], run: ["بدو", "#12914A", 8.3], fast: ["سریع!", "#D91E2B", 11.5], walk: ["راه برو", "#2F7FE0", 3.5], cool: ["سرد کردن", "#2F7FE0", 3.5] };
const runSeg = (k, min) => ({ k, s: Math.round(min * 60) });
const runRep = (n, a, b) => Array.from({ length: n }, () => [a, b]).flat();
const runWrap = (main) => [runSeg("warm", 5), ...main, runSeg("cool", 5)];
// lv: ۰ مبتدی، ۱ متوسط، ۲ پیشرفته — min فقط برای تمرین‌های پیوسته
const RUN_TYPES = {
  free: { name: "دوی آزاد", tip: "بدون برنامه؛ با ریتم دلخواه بدو.", plan: () => [] },
  easy: { name: "دوی آرام", tip: "آن‌قدر آرام که بتوانی جمله‌ی کامل بگویی. پایه‌ی استقامت و ریکاوری.", min: [20, 30, 40], plan: (lv, m) => [runSeg("run", m)] },
  long: { name: "استقامتی طولانی", tip: "ریتم ثابت و آرام؛ هفته‌ای یک بار، هر هفته کمی بیشتر.", min: [30, 45, 60], plan: (lv, m) => [runSeg("run", m)] },
  tempo: { name: "تمپو", tip: "سختِ کنترل‌شده؛ فقط چند کلمه می‌توانی بگویی.", plan: (lv) => runWrap([runSeg("fast", [10, 18, 25][lv])]) },
  interval: { name: "اینتروال", tip: "تند و آرام پشت‌سرهم؛ ظرفیت هوازی را بالا می‌برد.", plan: (lv) => runWrap(runRep([6, 8, 10][lv], runSeg("fast", 1), runSeg("walk", [2, 1.5, 1][lv]))) },
  fartlek: { name: "فارتلک", tip: "تغییر سرعت نامنظم، مثل ریتم غیرقابل‌پیش‌بینی مسابقه.", plan: (lv) => runWrap([1, 0.5, 1.5, 0.75, 1, 2, 0.5, 1, 1.5, 0.5].slice(0, 6 + lv * 2).flatMap((d, i) => [runSeg("fast", d), runSeg("run", [1, 2, 1.5][i % 3])])) },
  boxing: { name: "رودورک بوکسور", tip: "مثل رینگ: راند ۳ دقیقه‌ی پرفشار، ۱ دقیقه استراحت.", plan: (lv) => runWrap(runRep([4, 6, 9][lv], runSeg("fast", 3), runSeg("walk", 1))) },
  sprint: { name: "اسپرینت", tip: "انفجاری و با تمام توان. حتماً کامل گرم کن.", plan: (lv) => runWrap(runRep([6, 8, 12][lv], runSeg("fast", 1 / 3), runSeg("walk", [2, 1.67, 1.33][lv]))) },
  hill: { name: "سربالایی", tip: "روی شیب تند بدو و آرام برگرد پایین. قدرت پا و ضربه.", plan: (lv) => runWrap(runRep([5, 7, 10][lv], runSeg("fast", 0.75), runSeg("walk", 1.5))) },
};
const runKey = (id) => "run_history_v1_" + String(id || "guest");
const runMeters = (a, b) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
};
const runTime = (s) => (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + fmtMMSS(Math.floor(s % 3600));
const runPace = (sec, m) => { if (m < 50) return "--:--"; const p = sec / (m / 1000); return p > 3599 ? "--:--" : fmtMMSS(Math.round(p)); };
function RunRoute({ pts }) {
  if (pts.length < 2) return null;
  const k = Math.cos(pts[0].lat * Math.PI / 180), xs = pts.map((p) => p.lng * k), ys = pts.map((p) => p.lat);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), sc = 280 / Math.max(Math.max(...xs) - x0, (Math.max(...ys) - y0) * 2.3, 1e-5);
  const at = (i) => `${10 + (xs[i] - x0) * sc},${130 - (ys[i] - y0) * sc}`;
  return (
    <svg viewBox="0 0 300 140" style={{ width: "100%", background: "#F4F2EE", borderRadius: 14 }}>
      <polyline points={pts.map((_, i) => at(i)).join(" ")} fill="none" stroke="#D91E2B" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
      {[0, pts.length - 1].map((i, n) => <circle key={n} cx={at(i).split(",")[0]} cy={at(i).split(",")[1]} r="5" fill={n ? "#D91E2B" : "#12914A"} />)}
    </svg>
  );
}

const runNative = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor : null);
const runBG = () => { const c = runNative(); return c ? c.Plugins?.BackgroundGeolocation || c.registerPlugin?.("BackgroundGeolocation") : null; };
const RUN_NOTE_IDS = Array.from({ length: 60 }, (_, i) => ({ id: 7100 + i }));
// سابقه روی سرور: دویدن‌های جدید گوشی فرستاده می‌شن و لیست کامل برمی‌گرده
async function apiSyncRuns(token, runs) {
  if (DEMO_MODE || !token) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/runs`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ runs: runs.slice(0, 100) }) });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data.runs : null;
  } catch { return null; }
}
function RunMap({ pts, height = 220, follow }) {
  const el = useRef(null), M = useRef(null);
  const [noTiles, setNoTiles] = useState(false);
  const ll = pts.map((p) => (Array.isArray(p) ? p : [p.lat, p.lng]));
  useEffect(() => {
    const L = window.L;
    if (!L || !el.current) return;
    const map = L.map(el.current, { zoomControl: false }).setView([32.4, 53.7], 5);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).on("tileerror", () => setNoTiles(true)).on("tileload", () => setNoTiles(false)).addTo(map);
    M.current = { map, line: L.polyline([], { color: "#FF2D3D", weight: 6 }).addTo(map), dot: L.circleMarker([0, 0], { radius: 8, color: "#fff", weight: 3, fillColor: "#FF2D3D", fillOpacity: 1 }), n: 0 };
    setTimeout(() => M.current && map.invalidateSize(), 100);
    return () => { M.current = null; map.remove(); };
  }, []);
  useEffect(() => {
    const m = M.current;
    if (!m || !ll.length || m.n === ll.length) return;
    m.line.setLatLngs(ll);
    m.dot.setLatLng(ll[ll.length - 1]).addTo(m.map);
    if (follow) m.map.setView(ll[ll.length - 1], 17, { animate: false }); else m.map.fitBounds(m.line.getBounds(), { padding: [20, 20], maxZoom: 17 });
    m.n = ll.length;
  });
  if (!window.L) return <RunRoute pts={ll.map(([lat, lng]) => ({ lat, lng }))} />;
  return (
    <div style={{ flexShrink: 0 }}>
      <div ref={el} className="run-map" style={{ height, borderRadius: 16 }} />
      {noTiles && <div className="text-[11px] text-center mt-1" style={{ color: "#F5A524" }}>تصویر نقشه بارگذاری نشد (اینترنت)؛ مسیر همچنان ثبت می‌شود.</div>}
    </div>
  );
}
const RunSplits = ({ splits }) => splits && splits.length ? (
  <div className="text-xs">{splits.map((s, i) => <div key={i} className="flex justify-between" style={{ borderTop: "1px solid #2c2a31", padding: "3px 0" }}><span>کیلومتر {i + 1}</span><b dir="ltr" style={{ color: s === Math.min(...splits) ? "#39FF88" : "inherit" }}>{fmtMMSS(s)}</b></div>)}</div>
) : null;

function RunCard({ run, onClose, onShare }) {
  const cell = (l, v) => <div className="flex-1 text-center rounded-2xl py-2" style={{ background: "#F4F2EE" }}><div dir="ltr" style={{ fontSize: 24, fontWeight: 900 }}>{v}</div><div style={{ fontSize: 11, color: "#5B5961" }}>{l}</div></div>;
  const splits = run.splits || [];
  return (
    <div data-testid="run-card" dir={APP_DIR} className="flex flex-col gap-2" style={{ position: "fixed", inset: 0, zIndex: 9999, background: "#fff", color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", padding: "calc(10px + env(safe-area-inset-top)) 12px calc(10px + env(safe-area-inset-bottom))", overflowY: "auto" }}>
      <div className="text-center">
        <div className="text-base font-black">{tr("دویدن")} • {RUN_TYPES[run.type]?.name}</div>
        <div className="text-xs" style={{ color: "#5B5961" }}>{new Date(run.t).toLocaleString(NUM_LOCALE, { dateStyle: "medium", timeStyle: "short" })} — Naseri Boxing</div>
        {run.saved === false && <div className="text-xs font-black" style={{ color: "#D91E2B" }}>{tr("کمتر از ۱ دقیقه بود؛ ذخیره نشد")}</div>}
      </div>
      {run.pts?.length > 1 && <RunMap pts={run.pts} height={splits.length > 8 ? "26vh" : "38vh"} />}
      <div className="flex gap-2">{cell(tr("کیلومتر"), (run.m / 1000).toFixed(2))}{cell(tr("زمان"), runTime(run.sec))}</div>
      <div className="flex gap-2">{cell(tr("دقیقه/کیلومتر"), runPace(run.sec, run.m))}{cell(tr("کالری"), run.kcal)}</div>
      {splits.length > 0 && <div className="grid grid-cols-4 gap-1 text-[11px] text-center">{splits.map((x, i) => <div key={i} className="rounded-lg py-1" style={{ background: "#F4F2EE" }}>{tr("کیلومتر")} {i + 1}<br /><b dir="ltr">{fmtMMSS(x)}</b></div>)}</div>}
      <div className="flex gap-2 justify-center mt-auto pt-1">
        <button onClick={onShare} className="rounded-full px-5 py-2.5 text-sm font-black" style={{ border: "2px solid #E3E1DC" }}>{tr("اشتراک‌گذاری")}</button>
        <button onClick={onClose} className="rounded-full px-6 py-2.5 text-sm font-black" style={{ background: "#FF4F6B", color: "#fff" }}>{tr("بازگشت")}</button>
      </div>
    </div>
  );
}
const shareRun = (r) => { const text = `دویدن من: ${(r.m / 1000).toFixed(2)} کیلومتر در ${runTime(r.sec)} (${runPace(r.sec, r.m)} دقیقه/کیلومتر) — Naseri Boxing`; const S = runNative()?.Plugins?.Share; (S ? S.share({ text }) : navigator.share ? navigator.share({ text }) : navigator.clipboard?.writeText(text))?.catch?.(() => {}); };
const RUN_TIPS = [["کشش پیش از دو", "برای پیشگیری از آسیب‌ها ضروری است."], ["گرم کردن ۵ دقیقه‌ای", "با راه رفتن تند شروع کن، بعد آرام آرام بدو."], ["نفس‌گیری", "از بینی بگیر و از دهان بده؛ ریتم ۳ قدم دم، ۲ قدم بازدم."], ["کفش مناسب", "کفش دویدن را هر ۶۰۰ تا ۸۰۰ کیلومتر عوض کن."], ["افزایش تدریجی", "مسافت هفتگی را بیشتر از ۱۰٪ زیاد نکن."], ["آب", "قبل و بعد از دویدن آب بنوش؛ در دوی طولانی حین دویدن هم."], ["سرد کردن", "۵ دقیقه راه برو و بعد عضلات پا را بکش."]];
function RunMapFull({ pts, pos, follow, fit, onDrag }) {
  const el = useRef(null), M = useRef(null), drag = useRef(onDrag);
  drag.current = onDrag;
  const [noTiles, setNoTiles] = useState(false);
  useEffect(() => {
    const L = window.L;
    if (!L || !el.current) return;
    const map = L.map(el.current, { zoomControl: false }).setView(pos ? [pos.lat, pos.lng] : [32.4, 53.7], pos ? 17 : 5);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).on("tileerror", () => setNoTiles(true)).on("tileload", () => setNoTiles(false)).addTo(map);
    map.on("dragstart", () => drag.current && drag.current());
    M.current = {
      map, line: L.polyline([], { color: "#FF3B5C", weight: 7, opacity: 0.95, lineCap: "round", lineJoin: "round" }).addTo(map),
      acc: L.circle([0, 0], { radius: 10, color: "#4D8BFF", weight: 1, fillColor: "#4D8BFF", fillOpacity: 0.16 }),
      me: L.marker([0, 0], { icon: L.divIcon({ className: "", html: '<div class="run-me"><i></i></div>', iconSize: [34, 34], iconAnchor: [17, 17] }), interactive: false, keyboard: false }),
      on: false, n: 0,
    };
    setTimeout(() => M.current && map.invalidateSize(), 150);
    return () => { M.current = null; map.remove(); };
  }, []);
  useEffect(() => {
    const m = M.current;
    if (!m) return;
    const ll = pts.map((p) => (Array.isArray(p) ? p : [p.lat, p.lng]));
    if (m.n !== ll.length) { m.line.setLatLngs(ll); m.n = ll.length; }
    if (pos) {
      m.me.setLatLng([pos.lat, pos.lng]); m.acc.setLatLng([pos.lat, pos.lng]); m.acc.setRadius(Math.max(6, pos.acc || 10));
      if (!m.on) { m.acc.addTo(m.map); m.me.addTo(m.map); m.on = true; }
      const e = m.me.getElement()?.firstChild;
      if (e && pos.hd != null && !Number.isNaN(pos.hd)) e.style.transform = `rotate(${pos.hd}deg)`;
      if (follow && !fit) m.map.setView([pos.lat, pos.lng], Math.max(m.map.getZoom(), 16), { animate: false });
    }
    if (fit && ll.length > 1) m.map.fitBounds(m.line.getBounds(), { padding: [30, 30], maxZoom: 17 });
  });
  if (!window.L) return <div className="flex items-center justify-center h-full" style={{ background: "#F4F2EE" }}>نقشه در دسترس نیست</div>;
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div ref={el} className="run-map" style={{ width: "100%", height: "100%" }} />
      {noTiles && <div className="absolute text-[11px] rounded-full px-3 py-1 font-bold" style={{ top: 52, left: "50%", transform: "translateX(-50%)", zIndex: 500, background: "#F5C84B" }}>تصویر نقشه بارگذاری نشد (اینترنت)</div>}
    </div>
  );
}

function RunScreen({ onBack, isAdmin, isPaid, accountId, authToken, onSubscribe, preset }) {
  const [cfg, setCfg] = useState({ type: preset?.type || "easy", lv: preset?.lv || 0, mins: {}, weight: 70, gps: true, sound: true, auto: false, goal: 15 });
  const [pos, setPos] = useState(null); // موقعیت فعلی روی نقشه
  const [follow, setFollow] = useState(true);
  const [sheet, setSheet] = useState(false);
  useBackStep(sheet, () => setSheet(false));
  const [resume, setResume] = useState(null);
  const [pending, setPending] = useState(null);
  const [open, setOpen] = useState(null);
  const [hist, setHist] = useState([]);
  const [live, setLive] = useState(null);
  useBackStep(open !== null, () => setOpen(null));
  // وسط دویدن: برگشت فقط «توقف» می‌کنه تا دویدن از دست نره؛ بعد از پایان، صفحه‌ی نتیجه بسته می‌شه
  useBackStep(Boolean(live), () => { if (live.done) setLive(null); else if (live.lockScreen) setLive((x) => ({ ...x, lockScreen: false })); else if (!live.paused) pause(true); });
  const R = useRef(null);
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const locked = !isAdmin && !isPaid;
  const T = RUN_TYPES[cfg.type];
  const minutes = cfg.mins[cfg.type] || preset?.min || (T.min && T.min[cfg.lv]) || 0;
  const plan = T.plan(cfg.lv, minutes);
  const planSec = plan.reduce((a, x) => a + x.s, 0);
  const update = (patch) => { const n = { ...cfg, ...patch }; setCfg(n); AppStorage.set("run-cfg", JSON.stringify({ ...n, type: preset ? undefined : n.type })); };

  // اعلان زمان‌بندی‌شده: تغییر سرعت حتی با صفحه‌ی خاموش خبر داده می‌شه
  const notes = async (r) => {
    const LN = runNative()?.Plugins?.LocalNotifications;
    if (!LN) return;
    try {
      await LN.cancel({ notifications: RUN_NOTE_IDS });
      if (!r || !plan.length) return;
      let t = 0;
      const list = [];
      plan.forEach((x, i) => {
        t += x.s;
        const wait = t - r.ms / 1000 + Math.max(0, r.count);
        if (wait > 1 && i < RUN_NOTE_IDS.length) list.push({ id: 7100 + i, title: "دویدن", body: plan[i + 1] ? RUN_KIND[plan[i + 1].k][0] : "برنامه تمام شد", schedule: { at: new Date(Date.now() + wait * 1000), allowWhileIdle: true } });
      });
      if (list.length) await LN.schedule({ notifications: list });
    } catch {}
  };
  const release = () => {
    const r = R.current;
    if (!r) return;
    clearInterval(r.timer);
    if (r.watch != null) navigator.geolocation.clearWatch(r.watch);
    if (r.bgId) r.bgId.then((id) => id && runBG().removeWatcher({ id })).catch(() => {});
    notes(null);
    try { r.ctx && r.ctx.close(); window.Capacitor?.Plugins?.KeepAwake?.allowSleep?.(); r.lock?.release?.(); } catch {}
    R.current = null;
  };
  // وضعیت GPS: هر بار که وارد دویدن می‌شی بررسی و درخواست می‌شه
  const [gpsState, setGpsState] = useState("checking"); // checking | ok | off | denied | slow
  const [askGps, setAskGps] = useState(false);
  useBackStep(askGps, () => setAskGps(false));
  const checkGps = () => {
    if (!navigator.geolocation) { setGpsState("off"); setAskGps(true); return; }
    setGpsState("checking");
    navigator.geolocation.getCurrentPosition(
      () => { setGpsState("ok"); setAskGps(false); },
      (e) => { setGpsState(e.code === 1 ? "denied" : e.code === 2 ? "off" : "slow"); setAskGps(true); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  };
  const openGpsSettings = () => {
    const NS = runNative()?.Plugins?.NativeSettings;
    if (NS) NS.openAndroid({ option: gpsState === "denied" ? "application_details" : "location" }).catch(() => {});
    else checkGps();
  };
  useEffect(() => {
    if (locked || !cfg.gps) return;
    checkGps();
    const back = () => { if (document.visibilityState === "visible" && !R.current) checkGps(); }; // برگشت از تنظیمات گوشی
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [locked, cfg.gps]);
  useEffect(() => {
    if (locked || !cfg.gps || live || gpsState !== "ok" || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(({ coords: c }) => setPos({ lat: c.latitude, lng: c.longitude, acc: c.accuracy, hd: c.heading }), () => {}, { enableHighAccuracy: true, maximumAge: 2000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [locked, cfg.gps, !live, gpsState]);
  useEffect(() => {
    let alive = true;
    AppStorage.get("run-cfg").then((v) => { try { if (alive && v) { const o = JSON.parse(v); setCfg((c) => ({ ...c, ...o, type: preset?.type || o.type || c.type, lv: preset ? preset.lv : o.lv })); } } catch {} });
    AppStorage.get(runKey(accountId)).then(async (v) => {
      let local = [];
      try { local = v ? JSON.parse(v) : []; } catch {}
      if (alive) setHist(local);
      const remote = await apiSyncRuns(authToken, local);
      if (!alive || !remote) return;
      const all = new Map([...remote, ...local].map((h) => [h.t, h]));
      const merged = [...all.values()].sort((a, b) => b.t - a.t).slice(0, 200);
      setHist(merged); AppStorage.set(runKey(accountId), JSON.stringify(merged));
    });
    AppStorage.get("run-active").then((v) => { try { const o = v && JSON.parse(v); if (alive && o && Date.now() - o.at < 6 * 36e5) setResume(o); } catch {} });
    window.__runBack = () => !!R.current; // وسط دویدن، دکمه‌ی بازگشت گوشی تمرین رو نمی‌بنده
    return () => { alive = false; window.__runBack = null; release(); };
  }, []);

  const tone = (freq, n = 1) => {
    const r = R.current;
    if (!r || !cfg.sound) return;
    for (let i = 0; i < n; i++) {
      const o = r.ctx.createOscillator(), g = r.ctx.createGain(), t = r.ctx.currentTime + i * 0.25;
      o.type = "square"; o.frequency.value = freq; g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(r.ctx.destination); o.start(t); o.stop(t + 0.2);
    }
    try { navigator.vibrate?.(n * 200); } catch {}
  };
  const segAt = (sec) => { let t = 0; for (let i = 0; i < plan.length; i++) { t += plan[i].s; if (sec < t) return { i, left: t - sec }; } return { i: plan.length, left: 0 }; };
  const view = (extra) => {
    const r = R.current;
    setLive((x) => ({ ...x, sec: r.ms / 1000, m: r.m, kcal: r.kcal, pts: r.pts, gps: r.gpsState, acc: r.acc, ...extra }));
  };
  const onPos = ({ coords, timestamp }) => {
    const r = R.current;
    if (!r) return;
    r.gpsState = coords.accuracy <= 30 ? "ok" : "weak";
    r.acc = Math.round(coords.accuracy);
    setPos({ lat: coords.latitude, lng: coords.longitude, acc: coords.accuracy, hd: coords.heading ?? coords.bearing });
    setTimeout(tick, 0); // در پس‌زمینه تایمر کند می‌شه؛ هر موقعیت جدید هم ساعت رو جلو می‌بره
    if (r.paused || coords.accuracy > 30) return;
    const p = { lat: coords.latitude, lng: coords.longitude, t: timestamp };
    if (!r.last) { r.last = p; r.pts = [...r.pts, p]; return; }
    const d = runMeters(r.last, p), dt = (p.t - r.last.t) / 1000;
    if (d < Math.max(4, coords.accuracy * 0.35)) return; // لرزش GPS
    if (dt > 0 && d / dt > 11) { r.last = p; return; } // پرش غیرواقعی
    r.m += d; r.kcal += (d / 1000) * cfg.weight * (d / dt > 2.2 ? 1.0 : 0.6);
    r.moveAt = Date.now(); r.auto = false;
    r.last = p; r.pts = [...r.pts, p];
  };
  const tick = () => {
    const r = R.current;
    if (!r) return;
    const now = Date.now(), dt = now - r.stamp;
    r.stamp = now;
    if (r.paused) { view({}); return; }
    if (r.count > 0) {
      r.count -= dt / 1000;
      const c = Math.max(0, Math.ceil(r.count));
      if (c !== r.ticked && c > 0) { r.ticked = c; tone(900); }
      if (c === 0) { tone(1400, 2); r.last = null; }
      view({ count: c }); return;
    }
    if (cfg.auto && cfg.gps && plan.length <= 1 && r.gpsState === "ok" && now - r.moveAt > 10000) r.auto = true;
    if (r.auto) { view({ auto: true }); return; }
    r.ms += dt;
    const sec = r.ms / 1000, s = segAt(sec);
    const kind = plan[s.i]?.k || "run";
    if (!cfg.gps) r.kcal += (RUN_KIND[kind][2] * 3.5 * cfg.weight / 200) * (dt / 60000);
    if (plan.length) {
      if (s.i !== r.seg) { r.seg = s.i; if (s.i >= plan.length) tone(1400, 4); else tone(plan[s.i].k === "fast" ? 1500 : 700, plan[s.i].k === "fast" ? 3 : 2); }
      const w = Math.ceil(s.left);
      if (w <= 3 && w > 0 && w !== r.warned) { r.warned = w; tone(900); }
    }
    while (r.m >= (r.km + 1) * 1000) { r.km++; r.splits = [...r.splits, Math.round((r.ms - r.kmMs) / 1000)]; r.kmMs = r.ms; tone(1100, 2); }
    if (now - r.saved > 5000) { // اگه اپ بسته شد، دویدن از دست نمی‌ره
      r.saved = now;
      const { ms, m, kcal, km, kmMs, splits, pts, seg } = r;
      AppStorage.set("run-active", JSON.stringify({ at: now, type: cfg.type, lv: cfg.lv, min: minutes, ms, m, kcal, km, kmMs, splits, seg, pts: pts.slice(-600) }));
    }
    view({ count: 0, auto: false, si: s.i, left: s.left, splits: r.splits });
  };
  const start = (from) => {
    if (locked) { onSubscribe && onSubscribe(); return; }
    if (cfg.gps && (gpsState === "off" || gpsState === "denied")) { setAskGps(true); return; }
    setAskGps(false); setSheet(false); setFollow(true);
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC(); ctx.resume();
    R.current = { ctx, ms: 0, m: 0, kcal: 0, km: 0, pts: [], last: null, seg: 0, count: 5, stamp: Date.now(), paused: false, gpsState: cfg.gps ? "wait" : "off", splits: [], kmMs: 0, saved: 0, moveAt: Date.now() + 5000 };
    if (from?.ms) { const { ms, m, kcal, km, kmMs, splits, pts, seg } = from; Object.assign(R.current, { ms, m, kcal, km, kmMs, splits, pts, seg }); }
    setResume(null);
    const BG = cfg.gps && runBG();
    if (BG) {
      const me = R.current;
      const LN = runNative().Plugins?.LocalNotifications;
      me.bgId = Promise.resolve(LN?.requestPermissions?.()).catch(() => {}).then(() => {
        if (R.current !== me) return null;
        notes(me);
        return BG.addWatcher({ backgroundTitle: "دویدن در حال ثبت است", backgroundMessage: "برای توقف، به برنامه برگرد", requestPermissions: true, stale: false, distanceFilter: 3 }, (l, e) => {
          if (l) onPos({ coords: l, timestamp: l.time });
          else if (e && R.current) R.current.gpsState = "denied";
        });
      });
    } else if (cfg.gps) {
      if (!navigator.geolocation) R.current.gpsState = "denied";
      else R.current.watch = navigator.geolocation.watchPosition(onPos, (e) => { if (R.current) R.current.gpsState = e.code === 1 ? "denied" : "weak"; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    }
    try { window.Capacitor?.Plugins?.KeepAwake?.keepAwake?.(); navigator.wakeLock?.request("screen").then((l) => { if (R.current) R.current.lock = l; }).catch(() => {}); } catch {}
    setLive({ sec: 0, m: 0, kcal: 0, pts: [], count: 5, gps: R.current.gpsState, si: 0, left: plan[0]?.s || 0 });
    notes(R.current);
    R.current.timer = setInterval(tick, 250);
  };
  useEffect(() => { if (pending) { setPending(null); start(pending); } }, [pending]);
  const pause = (v) => { const r = R.current; if (!r) return; r.paused = v; r.stamp = Date.now(); r.moveAt = Date.now() + 5000; r.auto = false; r.last = null; notes(v ? null : r); setLive((x) => ({ ...x, paused: v })); };
  const finish = () => {
    const r = R.current;
    const item = { t: Date.now(), type: cfg.type, sec: Math.round(r.ms / 1000), m: Math.round(r.m), kcal: Math.round(r.kcal), tag: preset?.tag, splits: r.splits, pts: r.pts.filter((_, i) => i % Math.ceil(r.pts.length / 150 || 1) === 0).map((p) => [+p.lat.toFixed(5), +p.lng.toFixed(5)]) };
    AppStorage.set("run-active", "");
    const saved = item.sec >= 60;
    if (saved) logActivity("run", { min: item.sec / 60, km: item.m / 1000, kcal: item.kcal });
    if (saved) { const next = [item, ...hist].slice(0, 200); setHist(next); AppStorage.set(runKey(accountId), JSON.stringify(next)); apiSyncRuns(authToken, [item]); }
    release();
    setLive(null);
    setOpen({ ...item, saved });
  };

  const card = { background: "#17161A", border: "1px solid #3a3840", borderRadius: 14, padding: 12 };
  const small = { ...F, borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 800, background: "#F3EEE6", color: "#0B0B0D" };
  const chip = (on) => ({ ...F, borderRadius: 12, padding: "10px 4px", fontWeight: 900, fontSize: 12, color: "#fff", background: on ? "#D91E2B" : "#17161A", border: "1px solid #3a3840" });
  const stat = (label, val) => <div className="flex-1 text-center"><div dir="ltr" style={{ fontSize: 26, fontWeight: 900 }}>{val}</div><div style={{ fontSize: 11, opacity: 0.6 }}>{label}</div></div>;

  if (live) {
    const seg = plan[live.si], K = seg ? RUN_KIND[seg.k] : null, next = plan[live.si + 1];
    const GPS = { ok: ["GPS آماده", "#12914A"], wait: ["در حال پیدا کردن GPS…", "#B7791F"], weak: ["GPS ضعیف؛ برو فضای باز", "#B7791F"], denied: ["اجازه‌ی موقعیت داده نشده", "#D91E2B"], off: ["بدون GPS", "#5B5961"] }[live.gps];
    const btn = { height: 64, borderRadius: 32, fontWeight: 900, fontSize: 17, padding: "0 26px", userSelect: "none" };
    const sm = { width: 52, height: 52, borderRadius: 26, background: "#fff", border: "1px solid #E3E1DC", fontSize: 20 };
    const st = (l, v) => <div className="flex-1 text-center"><div dir="ltr" style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1 }}>{v}</div><div style={{ fontSize: 12, color: "#5B5961" }}>{l}</div></div>;
    const share = () => { const text = `دویدن من: ${(live.m / 1000).toFixed(2)} کیلومتر در ${runTime(live.sec)} (${runPace(live.sec, live.m)} دقیقه/کیلومتر) — Naseri Boxing`; const S = runNative()?.Plugins?.Share; (S ? S.share({ text }) : navigator.share ? navigator.share({ text }) : navigator.clipboard?.writeText(text))?.catch?.(() => {}); };
    return (
      <div dir={APP_DIR} data-testid="run-live" style={{ ...F, position: "fixed", inset: 0, zIndex: 9999, background: "#fff", color: "#0B0B0D", display: "flex", flexDirection: "column", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        {live.count > 0 && !live.done && (
          <div data-testid="run-count" className="flex flex-col items-center justify-center" style={{ position: "fixed", inset: 0, zIndex: 5, background: "#fff", color: "#D91E2B" }}>
            <div className="text-xl font-black" style={{ color: "#0B0B0D" }}>آماده باش…</div>
            <div dir="ltr" style={{ fontSize: "min(65vw, 40vh)", fontWeight: 900, lineHeight: 1.1 }}>{live.count}</div>
            <div className="text-sm font-black" style={{ color: GPS[1] }}>● {GPS[0]}</div>
            <button onClick={() => { release(); setLive(null); }} className="mt-6 rounded-xl px-8 py-3 font-black" style={{ border: "2px solid #E3E1DC" }}>انصراف</button>
          </div>
        )}
        <div dir="ltr" className="flex" style={{ padding: "10px 6px 6px", borderBottom: "1px solid #ECEAE5" }}>{st("زمان", runTime(live.sec))}{st("کیلومتر", (live.m / 1000).toFixed(2))}{st("دقیقه/کیلومتر", runPace(live.sec, live.m))}</div>
        <div className="flex justify-between px-4 py-1 text-xs font-black" style={{ background: "#FAF9F7" }}><span style={{ color: GPS[1] }}>● {GPS[0]}</span><span>{T.name} • {Math.round(live.kcal)} کالری</span></div>
        <div className="flex-1 relative" style={{ minHeight: 0 }}>
          {cfg.gps ? <RunMapFull pts={live.pts} pos={pos} follow={follow && !live.done} fit={live.done} onDrag={() => setFollow(false)} /> : <div className="flex items-center justify-center h-full text-sm font-bold" style={{ background: "#F4F2EE", color: "#5B5961" }}>حالت بدون GPS (تردمیل)</div>}
          {K && !live.done && (
            <div className="absolute text-center rounded-2xl py-2" style={{ top: 10, left: 12, right: 12, zIndex: 500, background: K[1], color: "#fff" }}>
              <div className="text-lg font-black">{K[0]} <span dir="ltr" style={{ fontSize: 30 }}>{fmtMMSS(Math.ceil(live.left))}</span></div>
              <div className="text-[11px]">{next ? `بعدی: ${RUN_KIND[next.k][0]}` : "بخش آخر"} • {live.si + 1} از {plan.length}</div>
            </div>
          )}
          {!K && plan.length > 0 && !live.done && <div className="absolute rounded-2xl px-4 py-2 font-black text-center" style={{ top: 10, left: 12, right: 12, zIndex: 500, background: "#12914A", color: "#fff" }}>برنامه کامل شد؛ «پایان» را بزن.</div>}
          {live.auto && <div className="absolute rounded-full px-4 py-1 text-xs font-black" style={{ top: K ? 84 : 10, left: "50%", transform: "translateX(-50%)", zIndex: 500, background: "#F5C84B" }}>توقف خودکار؛ حرکت کن</div>}
          {cfg.gps && !live.pts.length && !live.done && <div data-testid="run-nofix" className="absolute rounded-2xl px-4 py-2 text-xs font-black text-center" style={{ bottom: 12, left: 12, right: 12, zIndex: 500, background: "#fff", border: "1px solid #E3E1DC" }}>🛰️ در انتظار موقعیت دقیق… برو فضای باز{live.acc > 30 ? ` • دقت فعلی ${live.acc} متر` : ""}</div>}
          {!live.done && <button onClick={() => setFollow(true)} className="absolute" style={{ ...sm, left: 12, bottom: 12, zIndex: 500, color: follow ? "#2F7FFF" : "#5B5961" }} aria-label="locate">◎</button>}
          {live.done && (
            <div className="absolute rounded-2xl p-3 overflow-y-auto" style={{ left: 8, right: 8, bottom: 8, maxHeight: "46%", zIndex: 500, background: "#fff", border: "1px solid #E3E1DC" }}>
              <div className="text-center font-black mb-1">{live.saved ? "تمرین ذخیره شد ✓" : "کمتر از ۱ دقیقه بود؛ ذخیره نشد"}{live.pts.length < 2 && cfg.gps ? " • مسیری ثبت نشد" : ""}</div>
              <RunSplits splits={live.splits} />
            </div>
          )}
          {live.lockScreen && !live.done && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 900, background: "#000", color: "#F3EEE6" }}>
              <div dir="ltr" style={{ fontSize: 110, fontWeight: 900, lineHeight: 1 }}>{(live.m / 1000).toFixed(2)}</div><div className="font-black" style={{ color: "#FF4F6B" }}>کیلومتر • {runTime(live.sec)}</div>
              <button onDoubleClick={() => setLive((x) => ({ ...x, lockScreen: false }))} className="mt-6 rounded-2xl px-6 py-4 font-black" style={{ border: "2px solid #444" }}>🔒 دو بار بزن تا باز شود</button>
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-4 py-3" style={{ borderTop: "1px solid #ECEAE5" }}>
          {live.done ? (<>
            {live.saved && <button onClick={share} style={{ ...btn, border: "2px solid #E3E1DC" }}>اشتراک‌گذاری</button>}
            <button onClick={() => setLive(null)} style={{ ...btn, background: "#FF4F6B", color: "#fff" }}>بازگشت</button>
          </>) : (<>
            <button onClick={() => setLive((x) => ({ ...x, lockScreen: true }))} style={sm} aria-label="lock">🔒</button>
            <button onClick={() => pause(!live.paused)} style={{ ...btn, background: "#FF4F6B", color: "#fff", minWidth: 150 }}>{live.paused ? "ادامه" : "❚❚ توقف"}</button>
            {live.paused && <button onClick={finish} style={{ ...btn, background: "#0B0B0D", color: "#fff" }}>■ پایان</button>}
          </>)}
        </div>
      </div>
    );
  }

  const week = hist.filter((h) => Date.now() - h.t < 7 * 864e5);
  const sum = (a, k) => a.reduce((x, h) => x + h[k], 0);
  const paced = hist.filter((h) => h.m >= 1000);
  const askUI = askGps && (
        <div role="alertdialog" data-testid="gps-ask" className="fixed inset-0 flex items-center justify-center px-6" style={{ zIndex: 3000, background: "rgba(0,0,0,0.85)" }}>
          <div className="w-full rounded-2xl p-5 text-center flex flex-col gap-3" style={{ maxWidth: 330, background: "#17161A", border: "1px solid #D91E2B" }}>
            <div style={{ fontSize: 44 }}>📍</div>
            <div className="text-base font-black">{gpsState === "denied" ? "اجازه‌ی موقعیت مکانی لازم است" : "GPS گوشی را روشن کن"}</div>
            <div className="text-sm leading-7" style={{ color: "#CFC9BF" }}>{gpsState === "denied" ? "در تنظیمات برنامه، بخش «مجوزها»، موقعیت مکانی (دقیق) را مجاز کن." : "برای ثبت کیلومتر و مسیر، موقعیت مکانی (Location) باید روشن باشد."}</div>
            <button onClick={openGpsSettings} className="rounded-xl py-3 text-sm font-black" style={{ background: "#D91E2B", color: "#fff" }}>{runNative() ? "باز کردن تنظیمات" : "درخواست دوباره"}</button>
            <button onClick={checkGps} className="rounded-xl py-3 text-sm font-black" style={{ background: "#F3EEE6", color: "#0B0B0D" }}>روشن کردم، بررسی کن</button>
            <button onClick={() => { update({ gps: false }); setAskGps(false); }} className="text-xs font-bold py-1" style={{ color: "#CFC9BF" }}>بدون GPS (تردمیل)</button>
            <button onClick={() => setAskGps(false)} className="text-xs font-bold py-1" style={{ color: "#8A8790" }}>بستن</button>
          </div>
        </div>
  );
  const form = (close) => (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8 flex flex-col gap-3 [&>*]:shrink-0" dir={APP_DIR} style={{ ...F, color: "#F3EEE6" }}>
      <div className="flex items-center justify-between"><button onClick={close} style={small}>{tr("› بازگشت")}</button><h1 className="text-lg font-black">{tr("دویدن")}</h1></div>
      {cfg.gps && !locked && (
        <button onClick={checkGps} data-testid="gps-status" className="rounded-xl py-2 text-sm font-black" style={{ border: "1px solid #3a3840", background: "#17161A", color: gpsState === "ok" ? "#39FF88" : "#F5A524" }}>
          {{ checking: "🛰️ در حال بررسی GPS…", ok: "● GPS روشن و آماده است", off: "● GPS خاموش است؛ برای بررسی دوباره بزن", denied: "● اجازه‌ی موقعیت داده نشده", slow: "● هنوز موقعیت دریافت نشده؛ دوباره بررسی" }[gpsState]}
        </button>
      )}
      {locked && <div style={{ ...card, border: "1px solid #F5C84B", color: "#F5C84B" }} className="text-sm font-bold">🔒 این بخش مخصوص کاربران دارای اشتراک است.</div>}
      {resume && !locked && <button onClick={() => { update({ type: resume.type, lv: resume.lv, mins: { ...cfg.mins, [resume.type]: resume.min } }); setPending(resume); }} style={{ ...chip(true), padding: 14 }}>ادامه‌ی دویدن نیمه‌کاره ({(resume.m / 1000).toFixed(2)} کیلومتر)</button>}
      <div style={card}>
        <div className="flex justify-between text-xs font-black mb-1"><span>هدف هفته</span><span dir="ltr">{(sum(week, "m") / 1000).toFixed(1)} / {cfg.goal} km</span></div>
        <div style={{ height: 10, borderRadius: 5, background: "#2c2a31", overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(100, sum(week, "m") / (cfg.goal * 10))}%`, background: "linear-gradient(90deg,#D91E2B,#FF7A45)" }} /></div>
        <div className="flex items-end gap-1 mt-3" dir="ltr" style={{ height: 56 }}>
          {[7, 6, 5, 4, 3, 2, 1, 0].map((w) => { const km = (n) => sum(hist.filter((h) => Math.floor((Date.now() - h.t) / (7 * 864e5)) === n), "m"); const top = Math.max(1, ...[0, 1, 2, 3, 4, 5, 6, 7].map(km)); return <div key={w} className="flex-1 rounded-t" style={{ height: `${Math.max(4, (km(w) / top) * 100)}%`, background: w ? "#55535a" : "#D91E2B" }} />; })}
        </div>
        <div className="text-[10px] text-center" style={{ color: "#8A8790" }}>۸ هفته‌ی اخیر</div>
      </div>
      <div style={card} className="flex">{stat("کیلومتر این هفته", (sum(week, "m") / 1000).toFixed(1))}{stat("دقیقه", Math.round(sum(week, "sec") / 60))}{stat("کالری", sum(week, "kcal"))}</div>
      <div className="grid grid-cols-3 gap-2">{Object.entries(RUN_TYPES).map(([k, x]) => <button key={k} data-testid={"run-" + k} onClick={() => update({ type: k })} style={chip(cfg.type === k)}>{x.name}</button>)}</div>
      <div style={card} className="text-sm leading-7">{T.tip}{planSec > 0 && <div style={{ color: "#F5C84B" }}>مدت کل: {Math.round(planSec / 60)} دقیقه{plan.length > 1 ? ` • ${plan.length} بخش` : ""}</div>}</div>
      {cfg.type !== "free" && <div className="grid grid-cols-3 gap-2">{["مبتدی", "متوسط", "پیشرفته"].map((n, i) => <button key={n} onClick={() => update({ lv: i, mins: {} })} style={chip(cfg.lv === i)}>{n}</button>)}</div>}
      {T.min && <TimerStepper label="مدت دویدن (دقیقه)" value={minutes} min={10} max={120} step={5} onChange={(v) => update({ mins: { ...cfg.mins, [cfg.type]: v } })} />}
      <TimerStepper label="وزن تو (کیلو)" value={cfg.weight} min={35} max={160} step={1} onChange={(v) => update({ weight: v })} />
      <TimerToggle label="GPS (روی تردمیل خاموش کن)" on={cfg.gps} onChange={() => update({ gps: !cfg.gps })} />
      <TimerStepper label="هدف هفتگی (کیلومتر)" value={cfg.goal} min={5} max={150} step={5} onChange={(v) => update({ goal: v })} />
      <TimerToggle label="توقف خودکار (دوی آزاد و آرام)" on={cfg.auto} onChange={() => update({ auto: !cfg.auto })} />
      <TimerToggle label="بوق و لرزش" on={cfg.sound} onChange={() => update({ sound: !cfg.sound })} />
      <button onClick={() => start()} className="w-full py-4 text-lg" style={{ ...F, background: "#D91E2B", color: "#fff", borderRadius: 16, fontWeight: 900 }}>{locked ? "🔒 خرید اشتراک" : "▶ شروع دویدن"}</button>
      <div className="text-[11px] leading-5" style={{ color: "#CFC9BF" }}>در اپ اندروید با صفحه‌ی خاموش هم ثبت ادامه دارد؛ اعلان موقعیت و اجازه‌ی اعلان‌ها را تأیید کن و صرفه‌جویی باتری را برای این برنامه خاموش کن. در نسخه‌ی وب صفحه باید روشن بماند. اگر درد قفسه‌ی سینه، سرگیجه یا تنگی نفس غیرعادی داشتی، بایست.</div>
      {!locked && hist.length > 0 && (
        <div style={card} className="text-xs leading-6">
          {paced.length > 0 && <div className="font-black mb-1" style={{ color: "#F5C84B" }}>رکورد: {(Math.max(...paced.map((h) => h.m)) / 1000).toFixed(2)} کیلومتر • بهترین سرعت {paced.map((h) => runPace(h.sec, h.m)).sort()[0]}</div>}
          {hist.slice(0, 15).map((h) => (
            <div key={h.t} style={{ borderTop: "1px solid #2c2a31" }}>
              <button onClick={() => setOpen(h)} className="w-full flex justify-between gap-2 py-1"><span>{new Date(h.t).toLocaleDateString("fa-IR")} {RUN_TYPES[h.type]?.name}</span><span dir="ltr">{(h.m / 1000).toFixed(2)}km · {runTime(h.sec)}</span></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
  const bars = gpsState !== "ok" || !pos ? 0 : pos.acc <= 10 ? 3 : pos.acc <= 25 ? 2 : 1;
  const tip = RUN_TIPS[new Date().getDate() % RUN_TIPS.length];
  const round = { width: 52, height: 52, borderRadius: 26, background: "#fff", border: "1px solid #E3E1DC", fontSize: 22, display: "flex", alignItems: "center", justifyContent: "center" };
  if (locked) return form(onBack);
  return (
    <div className="flex-1 flex flex-col" dir={APP_DIR} style={{ ...F, background: "#fff", color: "#0B0B0D", minHeight: 0 }}>
      {askUI}
      {open && <RunCard run={open} onClose={() => setOpen(null)} onShare={() => shareRun(open)} />}
      {sheet && <div className="fixed inset-0 flex flex-col" style={{ zIndex: 2000, background: "#0B0B0D" }}>{form(() => setSheet(false))}</div>}
      <button onClick={() => setSheet(true)} data-testid="run-top" dir="ltr" className="flex items-start" style={{ padding: "10px 6px 4px", borderBottom: "1px solid #ECEAE5" }}>
        {[["زمان", "0:00:00"], ["کیلومتر", "0.00"], ["دقیقه/کیلومتر", "0:00"]].map(([l, v]) => <div key={l} className="flex-1 text-center"><div dir="ltr" style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1 }}>{v}</div><div style={{ fontSize: 12, color: "#5B5961" }}>{l}</div></div>)}
      </button>
      <div className="text-center" style={{ color: "#4DA3FF", fontSize: 16, lineHeight: 1 }}>⌄</div>
      <div className="flex-1 relative" style={{ minHeight: 0 }}>
        <RunMapFull pts={[]} pos={pos} follow={follow} onDrag={() => setFollow(false)} />
        <button onClick={onBack} className="absolute rounded-full px-3 py-1.5 text-xs font-black" style={{ top: 10, right: 10, zIndex: 500, background: "#fff", border: "1px solid #E3E1DC" }}>{tr("› بازگشت")}</button>
        <button onClick={checkGps} data-testid="gps-pill" className="absolute flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-black" style={{ top: 10, left: 10, zIndex: 500, background: "#fff", border: "1px solid #E3E1DC" }}>
          GPS <span className="flex items-end gap-0.5" dir="ltr">{[1, 2, 3].map((n) => <i key={n} style={{ width: 4, height: 5 + n * 4, borderRadius: 1, background: n <= bars ? "#2BB673" : "#D5D3CE" }} />)}</span>
        </button>
        {!cfg.gps && <div className="absolute text-xs font-black rounded-full px-3 py-1" style={{ top: 52, left: 10, zIndex: 500, background: "#F5C84B" }}>بدون GPS (تردمیل)</div>}
        <div className="absolute flex flex-col gap-3" style={{ left: 14, bottom: 150, zIndex: 500 }}>
          <button onClick={() => { setFollow(true); checkGps(); }} data-testid="run-locate" style={{ ...round, color: follow ? "#2F7FFF" : "#5B5961" }} aria-label="locate">◎</button>
          <button onClick={() => update({ sound: !cfg.sound })} style={{ ...round, opacity: cfg.sound ? 1 : 0.45 }} aria-label="sound">{cfg.sound ? "🔔" : "🔕"}</button>
        </div>
        <button onClick={() => setSheet(true)} className="absolute rounded-full px-3 py-1.5 text-xs font-black" style={{ right: 14, bottom: 150, zIndex: 500, background: "#fff", border: "1px solid #E3E1DC" }}>⚙ {T.name}{planSec > 0 ? ` • ${Math.round(planSec / 60)} دقیقه` : ""}</button>
        <button onClick={() => start()} data-testid="run-start" className="absolute" style={{ left: "50%", bottom: 78, transform: "translateX(-50%)", width: 118, height: 118, borderRadius: 59, background: "#FF4F6B", color: "#fff", fontSize: 28, fontWeight: 900, zIndex: 500, border: "4px solid rgba(255,255,255,0.7)" }}>{tr("شروع")}</button>
        <div className="absolute rounded-2xl px-4 py-3" style={{ left: 8, right: 8, bottom: 8, zIndex: 400, background: "#fff", border: "1px solid #ECEAE5" }}>
          <div className="text-sm font-black">{tip[0]}</div><div className="text-xs" style={{ color: "#5B5961" }}>{tip[1]}</div>
        </div>
      </div>
    </div>
  );
}

// دویدنِ پیشنهادی هر روزِ تمرین در مسیر ۱۰۰ روزه (اختیاری؛ سبز شدن روز به آن وابسته نیست)
function jrRunFor(day, cfg) {
  const type = ["interval", "easy", "boxing", "easy", "tempo", "long", "fartlek"][day.wd];
  const lv = Number(cfg.level) || 0;
  const base = RUN_TYPES[type].min;
  const min = base ? Math.round((base[lv] * (day.deload ? 0.6 : 0.7 + Math.min(day.w, 15) * 0.03)) / 5) * 5 : 0;
  return { type, lv, min, tag: "d" + day.n };
}

function DrillsScreen({ onBack, isAdmin, authToken, isPaid, plan, accountId, onSubscribe }) {
  // فقط بخش اول (گارد و فاصله) رایگانه؛ بقیه برای دیدن باز هستن ولی شروع تمرین‌شون به اشتراک وصله
  const lockedSec = (id) => id !== "guard" && !isAdmin && !isPaid;
  const [view, setView] = useState("menu"); // menu | cond | hub | guard | punch | move | mix
  const [cfg, setCfg] = useState(DR_DEFAULT_CFG);
  const [run, setRun] = useState(null); // { section, lv, min, audio }
  useGuideKey(view === "menu" ? "drills" : ["guard", "punch", "move", "mix", "hub"].includes(view) ? "drills:hub" : "drills:" + view);
  useBackStep(view !== "menu", () => setView("menu"));
  useBackStep(["guard", "punch", "move", "mix"].includes(view), () => setView("hub"));
  useBackStep(Boolean(run), () => exitRun());
  const gate = useTrainGate();
  const [restSec, setRestSec] = useState(5); // مکث بعد از هر ترکیب
  useEffect(() => { AppStorage.get("drill-rest").then((v) => { if (Number(v)) setRestSec(Number(v)); }); }, []);
  const [loaded, setLoaded] = useState(false);
  const [audioMap, setAudioMap] = useState(null); // فایل‌های صوتی آپلودشده‌ی ادمین
  const [busyCode, setBusyCode] = useState("");
  const [adminMsg, setAdminMsg] = useState("");
  const audioMapRef = useRef(null);
  audioMapRef.current = audioMap;
  const [music, setMusic] = useState(null); // آهنگ پس‌زمینه‌ی ادمین: { url, volume }
  const [musicBusy, setMusicBusy] = useState(false);
  const [musicMsg, setMusicMsg] = useState("");
  const [musicPrev, setMusicPrev] = useState(false); // آهنگ آزمایشی در حال پخشه؟
  const musicRef = useRef(null);
  musicRef.current = music;
  const musicPrevRef = useRef(null);
  const volTimerRef = useRef(null);
  const previewRef = useRef(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const viewRef = useRef(view);
  viewRef.current = view;
  const runRef = useRef(run);
  runRef.current = run;
  const F = { fontFamily: "Vazirmatn, sans-serif" };

  // نمونه‌ی یک ترکیب برای سطح انتخاب‌شده (نمایش داخل صفحه‌ی هر بخش)
  const exSec = DR_SECTIONS.find((s) => s.id === view);
  const exLv = exSec && exSec.levels ? cfg[view].lv : 0;
  const example = useMemo(
    () => (exSec && exSec.levels ? drNextCombo(view, DR_LEVELS[view][exLv], null, {}) : null),
    [view, exLv]
  );

  useEffect(() => {
    let alive = true;
    AppStorage.get("drills-cfg").then((v) => {
      if (!alive) return;
      try {
        if (v) {
          const p = JSON.parse(v);
          const fix = (o, d) => ({
            lv: Math.min(2, Math.max(0, Math.round(Number(o && o.lv)) || 0)),
            min: Math.min(5, Math.max(1, Math.round(Number(o && o.min)) || d)),
            gaps: [0, 1, 2].map((i) => {
              const g = o && Array.isArray(o.gaps) ? o.gaps[i] : null;
              return typeof g === "number" && isFinite(g) ? drClampGap(g) : null;
            }),
          });
          setCfg({
            punch: fix(p.punch, 2), move: fix(p.move, 2), mix: fix(p.mix, 3),
            sound: p.sound !== false, meaning: p.meaning === true, music: p.music !== false,
          });
        }
      } catch {}
      setLoaded(true);
    });
    return () => { alive = false; };
  }, []);

  // لیست فایل‌های صوتی ادمین: از سرور؛ اگه اینترنت نبود از آخرین نسخه‌ی ذخیره‌شده روی گوشی
  useEffect(() => {
    let alive = true;
    apiFetchDrillAudio().then(async (m) => {
      if (!alive) return;
      if (m) {
        setAudioMap(m);
        AppStorage.set(DR_AUDIO_MAP_KEY, JSON.stringify(m));
      } else {
        try {
          const v = await AppStorage.get(DR_AUDIO_MAP_KEY);
          if (alive && v) setAudioMap(JSON.parse(v));
        } catch {}
      }
    });
    return () => { alive = false; if (previewRef.current) previewRef.current.close(); };
  }, []);

  // آهنگ پس‌زمینه: از سرور؛ اگه اینترنت نبود از آخرین نسخه‌ی ذخیره‌شده روی گوشی
  useEffect(() => {
    let alive = true;
    apiFetchDrillMusic().then(async (m) => {
      if (!alive) return;
      if (m) {
        setMusic(m);
        AppStorage.set(DR_MUSIC_KEY, JSON.stringify(m));
      } else {
        try {
          const v = await AppStorage.get(DR_MUSIC_KEY);
          if (alive && v) setMusic(drParseCachedMusic(JSON.parse(v)));
        } catch {}
      }
    });
    return () => {
      alive = false;
      if (volTimerRef.current) clearTimeout(volTimerRef.current);
      if (musicPrevRef.current) { musicPrevRef.current.close(); musicPrevRef.current = null; }
    };
  }, []);

  const saveAudioMap = (m) => {
    setAudioMap(m);
    AppStorage.set(DR_AUDIO_MAP_KEY, JSON.stringify(m));
  };
  const pickAudio = (code) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus";
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      setAdminMsg("");
      if (f.size > DR_AUDIO_MAX_BYTES) { setAdminMsg("حجم فایل صوتی بیشتر از ۵ مگابایته؛ یه فایل کوتاه‌تر بذار"); return; }
      setBusyCode(code);
      try {
        const url = await apiUploadDrillAudio(code, f, authToken);
        saveAudioMap({ ...(audioMapRef.current || {}), [code]: url });
        setAdminMsg(`صدای کد ${code} ذخیره شد ✓`);
      } catch (e) { setAdminMsg(e.message || "خطا"); }
      finally { setBusyCode(""); }
    };
    input.click();
  };
  const delAudio = async (code) => {
    setAdminMsg("");
    setBusyCode(code);
    try {
      await apiDeleteDrillAudio(code, authToken);
      const m = { ...(audioMapRef.current || {}) };
      delete m[code];
      saveAudioMap(m);
      setAdminMsg(`صدای کد ${code} حذف شد`);
    } catch (e) { setAdminMsg(e.message || "خطا"); }
    finally { setBusyCode(""); }
  };
  const playAudio = async (code) => {
    setAdminMsg("");
    if (previewRef.current) previewRef.current.close();
    const a = makeDrillAudio(audioMapRef.current);
    previewRef.current = a;
    a.unlock();
    setBusyCode(code);
    await a.preload([code]);
    setBusyCode("");
    if (!a.has(code)) { setAdminMsg("این فایل پخش نشد؛ فرمت mp3 یا m4a رو امتحان کن"); return; }
    a.play(code, DR_CODES[code].cat);
  };
  // ---- آهنگ پس‌زمینه (ادمین) ----
  const stopMusicPreview = () => {
    if (musicPrevRef.current) { musicPrevRef.current.close(); musicPrevRef.current = null; }
    setMusicPrev(false);
  };
  const saveMusic = (m) => {
    setMusic(m);
    AppStorage.set(DR_MUSIC_KEY, JSON.stringify(m));
  };
  const pickMusic = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus";
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      setMusicMsg("");
      if (f.size > DR_MUSIC_MAX_BYTES) { setMusicMsg("حجم آهنگ بیشتر از ۱۵ مگابایته؛ یه فایل کم‌حجم‌تر (مثلاً mp3 با کیفیت ۱۲۸) بذار"); return; }
      stopMusicPreview();
      setMusicBusy(true);
      try {
        const m = await apiUploadDrillMusic(f, authToken);
        saveMusic(m);
        setMusicMsg("آهنگ ذخیره شد ✓");
      } catch (e) { setMusicMsg(e.message || "خطا"); }
      finally { setMusicBusy(false); }
    };
    input.click();
  };
  const delMusic = async () => {
    setMusicMsg("");
    stopMusicPreview();
    setMusicBusy(true);
    try {
      const m = await apiDeleteDrillMusic(authToken);
      saveMusic(m);
      setMusicMsg("آهنگ حذف شد");
    } catch (e) { setMusicMsg(e.message || "خطا"); }
    finally { setMusicBusy(false); }
  };
  const toggleMusicPreview = async () => {
    setMusicMsg("");
    if (musicPrevRef.current) { stopMusicPreview(); return; }
    const info = musicRef.current;
    if (!info || !info.url) return;
    const mp = makeDrillMusic(info, drPreviewCtx);
    musicPrevRef.current = mp;
    setMusicPrev(true);
    mp.prime();
    mp.start();
    setMusicBusy(true);
    const ok = await mp.load();
    setMusicBusy(false);
    if (musicPrevRef.current !== mp) return;
    if (!ok) { stopMusicPreview(); setMusicMsg("آهنگ پخش نشد؛ فرمت mp3 یا m4a رو امتحان کن"); }
  };
  // بلندی صدا: همون لحظه روی پخش آزمایشی اعمال می‌شه و کمی بعد از آخرین تغییر روی سرور ذخیره می‌شه
  const changeMusicVolume = (v) => {
    const cur = musicRef.current || { url: null, volume: DR_MUSIC_DEF_VOL };
    const nv = drClampVol(v);
    saveMusic({ ...cur, volume: nv });
    if (musicPrevRef.current) musicPrevRef.current.setVolume(nv);
    if (volTimerRef.current) clearTimeout(volTimerRef.current);
    volTimerRef.current = setTimeout(async () => {
      try {
        await apiSetDrillMusicVolume(nv, authToken);
        setMusicMsg("بلندی صدا ذخیره شد ✓");
      } catch (e) { setMusicMsg(e.message || "خطا"); }
    }, 600);
  };
  const adminFor = (code) => isAdmin ? {
    has: Boolean(audioMap && audioMap[code]),
    busy: busyCode === code,
    onUpload: () => pickAudio(code),
    onDelete: () => delAudio(code),
    onPlay: () => playAudio(code),
  } : null;
  const adminNote = isAdmin ? (
    <div className="rounded-xl px-3 py-2.5 mb-3" style={{ background: "#17161A", border: "1px dashed #F3EEE6" }}>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black mb-1">صدای کدها (فقط ادمین)</div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#CFC9BF" }} className="text-[11px] leading-5">
        زیر هر کد می‌تونی فایل صوتی همون کد رو بارگذاری کنی. فرمت‌های مجاز: mp3، m4a، wav و ogg. حداکثر حجم ۵ مگابایت؛ فایل کوتاه و بدون سکوتِ اول و آخر باشه. همه‌ی کاربرا همین صدا رو می‌شنون. کدی که صدا نداشته باشه، بوق پخش می‌کنه.
      </div>
      {adminMsg && <div style={{ fontFamily: "Vazirmatn, sans-serif", color: adminMsg.indexOf("✓") >= 0 ? "#4DA3FF" : "#FF6B76" }} className="text-xs font-bold mt-2">{adminMsg}</div>}
    </div>
  ) : null;

  const update = (patch) => {
    const next = { ...cfgRef.current, ...patch };
    setCfg(next);
    AppStorage.set("drills-cfg", JSON.stringify(next));
  };
  const updateSec = (id, patch) => update({ [id]: { ...cfgRef.current[id], ...patch } });

  // دکمه‌ی بازگشت گوشی: اول از تمرین یا بخش خارج می‌شه، بعد به منو برمی‌گرده
  useEffect(() => {
    window.__drillsBack = () => {
      if (runRef.current) { runRef.current.audio.close(); setRun(null); return true; }
      if (viewRef.current === "cond") { if (!(window.__condBack && window.__condBack())) setView("menu"); return true; }
      if (viewRef.current === "hub") { setView("menu"); return true; }
      if (viewRef.current === "run") { if (!(window.__runBack && window.__runBack())) setView("menu"); return true; }
      if (viewRef.current === "rhythm" || viewRef.current === "shock") { if (!(window.__rhyBack && window.__rhyBack())) setView("menu"); return true; }
      if (viewRef.current !== "menu") { setView("hub"); return true; }
      return false;
    };
    return () => { window.__drillsBack = null; };
  }, []);

  const startRun = (section) => {
    if (lockedSec(section)) { onSubscribe && onSubscribe(); return; }
    const c = cfgRef.current;
    const mi = musicRef.current;
    const urls = { ...(audioMapRef.current || {}) };
    const audio = makeDrillAudio(urls, c.sound && c.music && mi && mi.url ? mi : null);
    audio.unlock(); // باید داخل کلیک کاربر باشه تا گوشی اجازه‌ی پخش صدا بده
    gate.run(async () => {
      // اگه لیست صداهای مربی هنوز نیومده، قبل از شروع بگیرش؛ بدون اون تمرین شروع نمی‌شه
      const m = audioMapRef.current || (await apiFetchDrillAudio());
      if (!m && !DEMO_MODE) { audio.close(); gate.fail(); return; }
      Object.assign(urls, m || {});
      setRun({
        section, audio,
        lv: section === "guard" ? 0 : c[section].lv,
        min: section === "guard" ? 1 : c[section].min,
        gap: section === "guard" ? null : drGapOf(section, c[section].lv, c[section].gaps),
      });
    }, () => audio.close());
  };
  const exitRun = () => {
    if (runRef.current) runRef.current.audio.close();
    setRun(null);
  };

  const backBtn = (fn) => (
    <button
      onClick={fn}
      style={{ color: "#0B0B0D", ...F, background: "#DAD6CE" }}
      className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block"
    >{tr("› بازگشت")}</button>
  );

  // ---- صفحه‌ی تنظیمات و توضیحات یک بخش ----
  // صفحه‌ی اول «تمرینات پیشرفته»: دو گزینه
  if (view === "menu") {
    const condOpen = isAdmin || hasSub(plan); // همون قانون دسترسی قبلی برنامه‌ی کاندیشنینگ
    return (
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10" dir={APP_DIR}>
        <div className="flex items-center justify-between mb-3">
          {backBtn(onBack)}
          <h1 style={{ ...F, color: "#F3EEE6" }} className="text-lg font-black flex items-center gap-2">
            <MenuDrillIcon className="w-5 h-5" style={{ color: "#8FD8FF" }} />
            {tr("تمرینات پیشرفته")}
          </h1>
        </div>
        <HmShortcuts items={[
          { key: "cond", ice: true, locked: !condOpen, label: tr("کاندیشنینگ بوکس"), img: "assets/prog-boxing.webp", onClick: () => (condOpen ? setView("cond") : onSubscribe && onSubscribe()) },
          { key: "callout", ice: true, label: tr("کال‌اوت بوکس"), img: "assets/sc-drills.webp?v=37", onClick: () => setView("hub") },
          { key: "rhythm", ice: true, label: tr("شدو ریتمیک"), img: "assets/sc-rhythm.webp?v=43", onClick: () => setView("rhythm") },
          { key: "shock", ice: true, label: tr("تقویت شوک ضربات"), img: "assets/sc-shock.webp?v=46", onClick: () => setView("shock") },
          { key: "run", ice: true, locked: !isAdmin && !isPaid, label: tr("دویدن"), img: "assets/sc-run.webp?v=48", onClick: () => setView("run") },
        ]} />
      </div>
    );
  }
  if (view === "rhythm") {
    return <RhythmScreen isAdmin={isAdmin} authToken={authToken} isPaid={isPaid} onSubscribe={onSubscribe} onBack={() => setView("menu")} />;
  }
  if (view === "run") {
    return <RunScreen authToken={authToken} isAdmin={isAdmin} isPaid={isPaid} accountId={accountId} onSubscribe={onSubscribe} onBack={() => setView("menu")} />;
  }
  if (view === "shock") {
    return <ShockScreen isAdmin={isAdmin} authToken={authToken} isPaid={isPaid} onSubscribe={onSubscribe} onBack={() => setView("menu")} />;
  }
  if (view === "cond") {
    return <ProgramsScreen solo initialCat="boxing" isAdmin={isAdmin} authToken={authToken} plan={plan} onSubscribe={onSubscribe} onBack={() => setView("menu")} />;
  }

  if (view !== "hub") {
    const sec = DR_SECTIONS.find((s) => s.id === view);
    const sc = cfg[sec.id] || { lv: 0, min: 1 };
    const lvList = sec.levels ? DR_LEVELS[sec.id] : null;
    const lvCfg = lvList ? lvList[sc.lv] : DR_GUARD;
    const curGap = lvList ? drGapOf(sec.id, sc.lv, sc.gaps) : 0;
    const gapCustom = Boolean(lvList) && curGap !== lvCfg.gap;
    const setGap = (g) => {
      const arr = (sc.gaps || [null, null, null]).slice();
      arr[sc.lv] = g;
      updateSec(sec.id, { gaps: arr });
    };
    return (
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8" dir={APP_DIR}>
        {gate.node}
        {run && (
          <DrillRun section={run.section} levelIdx={run.lv} minutes={run.min} gap={run.gap} sound={cfg.sound} meaning={cfg.meaning} audio={run.audio} rest={restSec} onExit={exitRun} onNetFail={() => { exitRun(); gate.fail(); }} />
        )}
        <div className="flex items-center justify-between mb-3">
          {backBtn(() => setView("hub"))}
          <span style={{ ...F, color: sec.color }} className="text-xs font-black">{tr("بخش {n} از 4", { n: sec.num })}</span>
        </div>

        <div className="flex items-center gap-3 mb-3">
          <span className="shrink-0 flex items-center justify-center" style={{ width: 44, height: 44, borderRadius: 22, background: sec.color, color: "#0B0B0D", ...F, fontWeight: 900, fontSize: 22 }}>{sec.num}</span>
          <h1 style={{ ...F, color: "#F3EEE6" }} className="text-lg font-black leading-7">{tr(sec.title)}</h1>
        </div>

        <div className="rounded-2xl px-4 py-3 mb-3" style={{ background: "#17161A", border: `1px solid ${sec.color}`, boxShadow: `0 0 14px ${sec.color}33` }}>
          <p style={{ ...F, color: "#F3EEE6" }} className="text-[13px] leading-7">{tr(sec.desc)}</p>
        </div>

        {adminNote}
        <div className="flex flex-col gap-2 mb-3">
          {sec.id === "mix" ? (
            <>
              {[["guard", "کدهای گارد", ["BACK", "PEEK", "PHILLY"]], ["punch", "کدهای ضربات", ["1", "2", "3", "4", "5", "6", "7", "8"]], ["move", "کدهای جابجایی", ["A", "B", "C", "D"]]].map(([k, t, list]) => (
                <div key={k} className="flex flex-col gap-2">
                  <div style={{ ...F, color: DR_CAT_COLOR[k] === "#17161A" ? "#F3EEE6" : DR_CAT_COLOR[k] === "#1C6FD1" ? "#4DA3FF" : "#FF5A64" }} className="text-xs font-black mt-1">{tr(t)}</div>
                  {list.map((c) => <DrillCodeRow key={c} code={c} admin={adminFor(c)} />)}
                </div>
              ))}
            </>
          ) : (
            sec.codes.map((c) => <DrillCodeRow key={c} code={c} admin={adminFor(c)} />)
          )}
        </div>

        {sec.note && (
          <div className="rounded-xl px-3 py-2.5 mb-3" style={{ background: "#1d2530", border: "1px solid rgba(77,163,255,0.4)" }}>
            <p style={{ ...F, color: "#CFE3FF" }} className="text-xs leading-6 font-bold">{tr(sec.note)}</p>
          </div>
        )}

        {/* انتخاب سطح */}
        {sec.levels ? (
          <div className="mb-3">
            <div style={{ ...F, color: "#F3EEE6" }} className="text-sm font-black mb-2">{tr("سطح تمرین")}</div>
            <div className="flex gap-2">
              {DR_LEVEL_NAMES.map((nm, i) => {
                const on = sc.lv === i;
                return (
                  <button
                    key={nm}
                    onClick={() => updateSec(sec.id, { lv: i })}
                    className="flex-1 rounded-xl py-2.5 text-sm font-black"
                    style={{ ...F, background: on ? sec.color : "#17161A", color: on ? "#0B0B0D" : "#CFC9BF", border: on ? `1px solid ${sec.color}` : "1px solid #3a3840" }}
                  >{tr(nm)}</button>
                );
              })}
            </div>
            <div className="rounded-xl px-3 py-2.5 mt-2" style={{ background: "#17161A", border: "1px solid #2c2a31" }}>
              <div style={{ ...F, color: "#F3EEE6" }} className="text-xs font-bold leading-6">
                {tr(lvCfg.n === 1 ? "هر بار {n} کد، و بعد از آن {s} ثانیه مکث" : "{n} کد پشت‌سرهم، و بعد از هر ترکیب {s} ثانیه مکث", { n: lvCfg.n, s: lvCfg.pause })}
              </div>
              {example && (
                <div className="flex items-center gap-1.5 mt-2 flex-wrap" dir="ltr">
                  <span style={{ ...F, color: "#8A8790" }} className="text-[11px] font-bold">{tr("نمونه:")}</span>
                  {example.map((c, i) => (
                    <span key={i} style={{ ...F, background: DR_CAT_COLOR[DR_CODES[c].cat] === "#17161A" ? "#F3EEE6" : DR_CAT_COLOR[DR_CODES[c].cat], color: DR_CAT_COLOR[DR_CODES[c].cat] === "#17161A" ? "#0B0B0D" : "#fff", borderRadius: 8, padding: "2px 8px", fontWeight: 900, fontSize: 13 }}>{c}</span>
                  ))}
                </div>
              )}
            </div>

            {/* سرعت پخش پشت‌سرهم کدها داخل ترکیب (برای هر سطح جداگانه ذخیره می‌شه) */}
            {lvCfg.n > 1 && (
              <div className="rounded-xl px-3 py-2.5 mt-2" style={{ background: "#17161A", border: "1px solid #2c2a31" }}>
                <TimerStepper label={tr("مکث بعد از هر ترکیب")} value={restSec} min={3} max={10} step={1} format={(v) => tr("{n} ثانیه", { n: v })} onChange={(v) => { setRestSec(v); AppStorage.set("drill-rest", String(v)); }} />
                <TimerStepper label={tr("فاصله‌ی بین کدها")} value={Math.round(curGap * 10)} min={Math.round(DR_GAP_MIN * 10)} max={Math.round(DR_GAP_MAX * 10)} step={1} format={(v) => (v / 10).toFixed(1)} onChange={(v) => setGap(drClampGap(v / 10))} />
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span style={{ ...F, color: "#8A8790" }} className="text-[11px] leading-5">{tr("عدد بر حسب ثانیه است؛ − یعنی تندتر.")}</span>
                  {gapCustom && (
                    <button onClick={() => setGap(null)} style={{ ...F, background: "#26242A", color: "#CFC9BF", border: "1px solid #3a3840", borderRadius: 8, padding: "3px 10px", fontSize: 11, fontWeight: 800 }}>{tr("پیش‌فرض")}</button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl px-3 py-2.5 mb-3" style={{ background: "#17161A", border: "1px solid #2c2a31" }}>
            <div style={{ ...F, color: "#F3EEE6" }} className="text-xs font-bold leading-6">{tr("مدت تمرین ۱ دقیقه، و هر ۳ ثانیه یک کد به‌صورت تصادفی پخش می‌شود")}</div>
          </div>
        )}

        <div className="flex flex-col gap-3">
          {sec.levels && (
            <TimerStepper
              label={tr("مدت تمرین")}
              value={sc.min}
              min={1}
              max={5}
              step={1}
              format={(v) => tr("{n} دقیقه", { n: v })}
              onChange={(v) => updateSec(sec.id, { min: v })}
            />
          )}
          <TimerToggle label={tr("صدا")} on={cfg.sound} onChange={(v) => update({ sound: v })} />
          {music && music.url && <TimerToggle label={tr("موسیقی پس‌زمینه")} on={cfg.music} onChange={(v) => update({ music: v })} />}
          <TimerToggle label={tr("نمایش معنی کد زیر آن")} on={cfg.meaning} onChange={(v) => update({ meaning: v })} />
          {lockedSec(sec.id) ? (
            <>
              <div style={{ ...F, color: "#FFD27A" }} className="text-xs font-bold leading-6 text-center mt-1">
                {tr("برای شروع این بخش باید اشتراک تهیه کنی؛ بخش اول رایگانه.")}
              </div>
              <button
                onClick={() => onSubscribe && onSubscribe()}
                className="w-full py-4 text-lg"
                style={{ background: "linear-gradient(135deg, #F5C84B, #C98A12)", color: "#1a1204", borderRadius: 16, ...F, fontWeight: 900, boxShadow: "0 0 22px rgba(245,200,75,0.4)" }}
              >
                🔒 {tr("خرید اشتراک")}
              </button>
            </>
          ) : (
          <button
            onClick={() => startRun(sec.id)}
            disabled={!loaded}
            className="w-full py-4 text-lg mt-1"
            style={{ background: "#D91E2B", color: "#fff", borderRadius: 16, ...F, fontWeight: 900, boxShadow: "0 0 22px rgba(217,30,43,0.55)", opacity: loaded ? 1 : 0.6 }}
          >
            ▶ {tr(sec.id === "guard" ? "شروع تمرینات" : "شروع تمرین")}
          </button>
          )}
        </div>
      </div>
    );
  }

  // ---- صفحه‌ی اصلی «تمرینات پیشرفته» ----
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10" dir={APP_DIR}>
      <div className="flex items-center justify-between mb-3">
        {backBtn(() => setView("menu"))}
        <h1 style={{ ...F, color: "#F3EEE6" }} className="text-lg font-black flex items-center gap-2">
          <MenuDrillIcon className="w-5 h-5" style={{ color: "#D91E2B" }} />
          {tr("کال‌اوت بوکس")}
        </h1>
      </div>

      <div className="rounded-2xl px-4 py-3.5 mb-3" style={{ background: "linear-gradient(135deg, rgba(217,30,43,0.16), #17161A 70%)", border: "1px solid #D91E2B", boxShadow: "0 0 16px rgba(217,30,43,0.3)" }}>
        <p style={{ ...F, color: "#F3EEE6" }} className="text-[13px] leading-7 font-bold">
          {tr("در این بخش شما با صدای مربی کدهایی را مختص به یک حرکت خاص خواهید شنید که باید واکنش سریع از خود نشان دهید. این تمرینات کمک بسیار زیادی به سرعت ضربات، جابجایی و واکنش حرکتی شما می‌کند.")}
        </p>
        <p style={{ ...F, color: "#CFC9BF" }} className="text-xs leading-6 mt-2">
          {tr("در هر بخش توضیحات مربوطه آمده است؛ بعد از خواندن توضیحات، تمرینات را شروع کنید.")}
        </p>
      </div>

      <div className="rounded-2xl px-4 py-3 mb-4 flex gap-3" style={{ background: "rgba(255,196,64,0.08)", border: "1px solid rgba(255,196,64,0.55)" }}>
        <span style={{ fontSize: 22, lineHeight: "28px" }}>⚠️</span>
        <p style={{ ...F, color: "#FFD98A" }} className="text-xs leading-6 font-bold">
          {tr("این تمرینات برای بعد از اتمام مراحل تمرین‌های ویدیویی فصل‌های اصلی هستند. قبل از یادگیری تمرینات، از تمرین کردن در این بخش خودداری فرمایید.")}
        </p>
      </div>

      {isAdmin && (
        <div className="rounded-xl px-3 py-2.5 mb-3" style={{ background: "#17161A", border: "1px dashed #F3EEE6" }}>
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black">
            صدای کدها (فقط ادمین): {DR_ALL_CODES.filter((c) => audioMap && audioMap[c]).length} از {DR_ALL_CODES.length} کد صدا دارن
          </div>
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#CFC9BF" }} className="text-[11px] leading-5 mt-1">
            برای بارگذاری صدا، وارد هر بخش شو؛ زیر هر کد دکمه‌ی «بارگذاری صدا» هست.
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="rounded-xl px-3 py-2.5 mb-3" style={{ background: "#17161A", border: "1px dashed #F3EEE6" }}>
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black">آهنگ پس‌زمینه‌ی تمرین (فقط ادمین)</div>
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#CFC9BF" }} className="text-[11px] leading-5 mt-1">
            آهنگی که اینجا بذاری، موقع تمرین برای همه‌ی کاربرا (به‌صورت تکرارشونده) پخش می‌شه و هر کاربر می‌تونه از صفحه‌ی تنظیمات هر بخش خاموشش کنه. فرمت‌های مجاز: mp3، m4a، wav و ogg؛ حداکثر ۱۵ مگابایت.
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-2">
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: music && music.url ? "#4DA3FF" : "#8A8790" }} className="text-[11px] font-bold flex-1">
              {music && music.url ? "🎵 آهنگ دارد" : "بدون آهنگ"}
            </span>
            {music && music.url && (
              <button
                disabled={musicBusy && !musicPrev}
                onClick={toggleMusicPreview}
                style={{ fontFamily: "Vazirmatn, sans-serif", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800, background: "#1d2530", color: "#CFE3FF", border: "1px solid rgba(77,163,255,0.5)" }}
              >{musicPrev ? (musicBusy ? "در حال بارگیری…" : "■ توقف") : "▶ پخش آزمایشی"}</button>
            )}
            <button
              disabled={musicBusy}
              onClick={pickMusic}
              style={{ fontFamily: "Vazirmatn, sans-serif", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800, background: "#F3EEE6", color: "#0B0B0D", opacity: musicBusy ? 0.6 : 1 }}
            >{musicBusy && !musicPrev ? "..." : music && music.url ? "جایگزینی" : "بارگذاری آهنگ"}</button>
            {music && music.url && (
              <button
                disabled={musicBusy}
                onClick={delMusic}
                style={{ fontFamily: "Vazirmatn, sans-serif", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800, background: "#3a1418", color: "#FF6B76" }}
              >حذف</button>
            )}
          </div>
          <div className="flex items-center gap-3 mt-3" dir="ltr">
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#8A8790" }} className="text-[11px] font-bold shrink-0">🔈</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(drClampVol(music ? music.volume : DR_MUSIC_DEF_VOL) * 100)}
              onChange={(e) => changeMusicVolume(Number(e.target.value) / 100)}
              aria-label="بلندی صدای آهنگ"
              style={{ flex: 1, accentColor: "#D91E2B", height: 28 }}
            />
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", minWidth: 40, textAlign: "right" }} className="text-xs font-black shrink-0">
              {Math.round(drClampVol(music ? music.volume : DR_MUSIC_DEF_VOL) * 100)}٪
            </span>
          </div>
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#8A8790" }} className="text-[11px] leading-5 mt-1">
            بلندی صدا رو کم نگه دار تا صدای مربی (کدها) واضح شنیده بشه؛ برای امتحان، «پخش آزمایشی» رو بزن و همزمان اسلایدر رو جابه‌جا کن.
          </div>
          {musicMsg && <div style={{ fontFamily: "Vazirmatn, sans-serif", color: musicMsg.indexOf("✓") >= 0 ? "#4DA3FF" : "#FF6B76" }} className="text-xs font-bold mt-2">{musicMsg}</div>}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        {DR_SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setView(s.id)}
            className="rounded-xl px-4 py-3.5 flex items-center gap-3"
            style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${s.color} 12%, #17161A), #17161A 65%)`, border: `1px solid ${s.color}`, boxShadow: `0 0 12px ${s.color}44` }}
          >
            <span className="shrink-0 flex items-center justify-center" style={{ width: 42, height: 42, borderRadius: 21, background: s.color, color: "#0B0B0D", ...F, fontWeight: 900, fontSize: 21 }}>{s.num}</span>
            <span className="flex-1 flex flex-col gap-0.5" style={{ textAlign: APP_DIR === "rtl" ? "right" : "left" }}>
              <span style={{ ...F, color: "#F3EEE6" }} className="text-sm font-black">{tr(s.title)}</span>
              <span style={{ ...F, color: s.color }} className="text-[11px] font-bold">{tr(s.sub)}</span>
            </span>
            {lockedSec(s.id) && <span aria-hidden="true" style={{ fontSize: 16 }}>🔒</span>}
            <span style={{ color: s.color, fontSize: 22 }}>{APP_DIR === "rtl" ? "‹" : "›"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function openExternalUrl(url) {
  try {
    const w = window.open(url, "_system");
    if (!w) window.location.href = url;
  } catch {
    try { window.location.href = url; } catch {}
  }
}

function UpdateIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />
    </svg>
  );
}

function UpdateModal({ update, onLater }) {
  return (
    <div
      data-testid="update-modal"
      dir={APP_DIR}
      style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
    >
      <div
        className="w-full rounded-2xl p-5 flex flex-col items-center text-center"
        style={{ maxWidth: 340, background: "#17161A", border: "1px solid #4DA3FF", boxShadow: "0 0 28px rgba(77,163,255,0.4)" }}
      >
        <div style={{ width: 64, height: 64, borderRadius: 32, background: "#44292E", border: "1px solid #D91E2B", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 18px rgba(217,30,43,0.45)" }}>
          <UpdateIcon className="w-8 h-8" style={{ color: "#D91E2B" }} />
        </div>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#4DA3FF" }} className="text-xs font-black mt-3">
          {tr("بروزرسانی اپ")}
        </p>
        <h2 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mt-1">
          {update.title || tr("نسخه‌ی جدید آکادمی Naseri منتشر شد")}
        </h2>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.9 }} className="text-sm mt-3">
          {update.message || tr("برای استفاده از جدیدترین امکانات، تمرین‌های کامل‌تر و عملکرد بهتر، اپ را به آخرین نسخه بروزرسانی کنید. بروزرسانی فقط چند ثانیه طول می‌کشد و پیشرفت و اشتراک شما حفظ می‌شود.")}
        </p>
        <button
          onClick={() => openExternalUrl(update.url)}
          className="w-full py-3 mt-5 text-base"
          style={{ background: "#D91E2B", color: "#fff", borderRadius: 14, fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, boxShadow: "0 0 20px rgba(217,30,43,0.5)" }}
        >
          {tr("بروزرسانی در بازار")}
        </button>
        {!update.force && (
          <button
            onClick={onLater}
            className="w-full py-2 mt-2 text-sm"
            style={{ color: "#F3EEE6", fontFamily: "Vazirmatn, sans-serif", fontWeight: 700 }}
          >
            {tr("بعداً")}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- اعلان‌های ادمین (نوتیفیکیشن محلی زمان‌بندی‌شده) ----------
// ادمین پیام + زمان رو ثبت می‌کنه؛ اپ موقع باز شدن اعلان‌های جدید رو می‌گیره و روی خود گوشی زمان‌بندی می‌کنه
async function apiFetchAnnouncements() {
  try {
    const res = await apiFetch(`${API_BASE_URL}/announcements`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) return null;
    return Array.isArray(data.announcements) ? data.announcements : [];
  } catch {
    return null;
  }
}
async function syncAnnouncements() {
  if (DEMO_MODE) return;
  const LN = window.Capacitor?.Plugins?.LocalNotifications;
  if (!LN) return;
  const list = await apiFetchAnnouncements();
  if (!list || !list.length) return;
  let done = [];
  try { done = JSON.parse((await AppStorage.get("ann-done")) || "[]"); } catch {}
  if (!Array.isArray(done)) done = [];
  const fresh = list.filter((a) => !done.includes(a.id));
  if (!fresh.length) return;
  try {
    let perm = await LN.checkPermissions();
    if (perm.display !== "granted") perm = await LN.requestPermissions();
    if (perm.display !== "granted") return;
    const now = Date.now();
    const notifications = fresh.map((a, i) => {
      let h = 7; for (const ch of a.id) h = (h * 31 + ch.charCodeAt(0)) % 100000;
      return {
        id: 3000 + (h % 90000),
        title: a.title,
        body: a.body,
        schedule: { at: new Date(Math.max(a.at, now + 3000 + i * 1500)), allowWhileIdle: true },
        smallIcon: "ic_stat_glove",
      };
    });
    await LN.schedule({ notifications });
    await AppStorage.set("ann-done", JSON.stringify([...done, ...fresh.map((a) => a.id)].slice(-100)));
  } catch {}
}
async function apiAdminAnnouncements(token, method, path, payload) {
  const res = await apiFetch(`${API_BASE_URL}/announcements${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
  return data.announcements || [];
}

const ANN_TEMPLATES = [
  { label: "آپدیت جدید", title: "آپدیت جدید آکادمی ناصری 🥊", body: "مسیر پیشرفت ۱۰۰ روزه، علوم ضروری بوکس و برنامه‌های تخصصی اومد. همین حالا اپ رو آپدیت کن 💪" },
  { label: "یادآوری تمرین", title: "امروز تمرین کردی؟ 🔔", body: "فقط یه جلسه کافیه تا زنجیره‌ی پیشرفتت نشکنه. جلسه‌ی بعدی منتظرته 🥊" },
  { label: "تشویق به اشتراک", title: "همه‌ی فصل‌ها منتظرتن 🏆", body: "با اشتراک آکادمی ناصری همه‌ی فصل‌ها و برنامه‌های تخصصی رو باز کن 🥇" },
];

function annTimeOptions() {
  const at = (dayOffset, h) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, 0, 0, 0); return d.getTime(); };
  const now = Date.now();
  const opts = [{ k: "now", l: "همین الان", at: now }];
  [[0, 20, "امشب ۲۰:۰۰"], [1, 10, "فردا ۱۰:۰۰"], [1, 18, "فردا ۱۸:۰۰"]].forEach(([d, h, l]) => { const t = at(d, h); if (t > now) opts.push({ k: l, l, at: t }); });
  return opts;
}

function AdminAnnounceScreen({ authToken, onBack }) {
  const [list, setList] = useState([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [timeKey, setTimeKey] = useState("now");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const field = { background: "#17161A", border: "1px solid #3a3840", color: "#F3EEE6", borderRadius: 12, fontFamily: "Vazirmatn, sans-serif", padding: "10px 12px", width: "100%" };
  const lab = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };
  useEffect(() => { apiAdminAnnouncements(authToken, "GET", "/all").then(setList).catch((e) => setMsg(e.message)); }, [authToken]);
  const opts = annTimeOptions();
  const send = async () => {
    if (!title.trim() || !body.trim() || busy) return;
    const o = opts.find((x) => x.k === timeKey) || opts[0];
    setBusy(true); setMsg("");
    try {
      setList(await apiAdminAnnouncements(authToken, "POST", "", { title: title.trim(), body: body.trim(), at: o.at }));
      setTitle(""); setBody(""); setMsg(tr("ثبت شد ✓ هر کاربری که اپ رو باز کنه، پیام رو در زمان تعیین‌شده به‌صورت نوتیفیکیشن می‌گیره."));
    } catch (e) { setMsg(e.message || tr("ذخیره انجام نشد")); }
    setBusy(false);
  };
  const del = async (id) => {
    try { setList(await apiAdminAnnouncements(authToken, "DELETE", "/" + id)); } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button onClick={onBack} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block">{tr("› بازگشت")}</button>
      <h1 style={lab} className="text-lg font-black mb-1">{tr("ارسال اعلان به کاربران")}</h1>
      <p style={lab} className="text-xs mb-3" >{tr("پیام شما بعد از باز شدن اپ توسط هر کاربر، در زمان انتخابی به‌صورت نوتیفیکیشن روی گوشی‌اش نمایش داده می‌شه.")}</p>
      <div className="flex gap-2 flex-wrap mb-3">
        {ANN_TEMPLATES.map((t) => (
          <button key={t.label} onClick={() => { setTitle(t.title); setBody(t.body); }} className="rounded-lg px-3 py-1.5 text-xs font-black" style={{ background: "#2B2C30", border: "1px solid #5C5D62", color: "#F3EEE6", fontFamily: "Vazirmatn, sans-serif" }}>{t.label}</button>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("عنوان")}</p>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} style={field} />
        </div>
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("متن پیام")}</p>
          <textarea rows={4} value={body} maxLength={300} onChange={(e) => setBody(e.target.value)} style={{ ...field, resize: "none", lineHeight: 1.9 }} />
        </div>
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("زمان نمایش")}</p>
          <div className="flex gap-2 flex-wrap">
            {opts.map((o) => (
              <button key={o.k} onClick={() => setTimeKey(o.k)} className="rounded-xl px-3 py-2 text-xs font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: timeKey === o.k ? "#F3EEE6" : "#2B2C30", color: timeKey === o.k ? "#0B0B0D" : "#F3EEE6", border: "1px solid #5C5D62" }}>{o.l}</button>
            ))}
          </div>
        </div>
        <button disabled={busy || !title.trim() || !body.trim()} onClick={send} className="rounded-xl py-3 text-sm font-black" style={{ background: "#D91E2B", color: "#fff", fontFamily: "Vazirmatn, sans-serif", opacity: busy || !title.trim() || !body.trim() ? 0.5 : 1 }}>{busy ? "..." : tr("ثبت اعلان")}</button>
        {msg && <p style={{ ...lab, color: msg.includes("✓") ? "#3DE08A" : "#FF6B76", lineHeight: 1.9 }} className="text-xs font-bold text-center">{msg}</p>}
      </div>
      {list.length > 0 && (
        <div className="mt-5">
          <p style={lab} className="text-sm font-black mb-2">{tr("اعلان‌های ثبت‌شده")}</p>
          <div className="flex flex-col gap-2">
            {list.slice().reverse().map((a) => (
              <div key={a.id} className="rounded-xl p-3 flex items-start gap-2" style={{ background: "#2B2C30", border: "1px solid #5C5D62" }}>
                <div className="flex-1 min-w-0">
                  <p style={lab} className="text-xs font-black">{a.title}</p>
                  <p style={lab} className="text-[11px] mt-1 leading-5">{a.body}</p>
                  <p style={lab} className="text-[10px] mt-1 opacity-70" dir="ltr">{new Date(a.at).toLocaleString("fa-IR")}</p>
                </div>
                <button onClick={() => del(a.id)} className="rounded-lg px-2.5 py-1 text-[11px] font-black shrink-0" style={{ background: "#D91E2B", color: "#fff", fontFamily: "Vazirmatn, sans-serif" }}>{tr("حذف")}</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminUpdateScreen({ update, build, authToken, onSave, onCheck, onBack }) {
  const [d, setD] = useState({ ...update, latest: "" });
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const field = { background: "#17161A", border: "1px solid #3a3840", color: "#F3EEE6", borderRadius: 12, fontFamily: "Vazirmatn, sans-serif", padding: "10px 12px", width: "100%" };
  const lab = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };
  const save = async () => {
    setBusy(true);
    setMsg("");
    try {
      await onSave({ ...d, latest: Number(d.latest) });
      setMsg(tr("ذخیره شد ✓"));
    } catch (e) {
      setMsg(e.message || tr("ذخیره انجام نشد"));
    }
    setBusy(false);
  };
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button onClick={onBack} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block">
        {tr("› بازگشت")}
      </button>
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-1">{tr("بروزرسانی اپ")}</h1>
      <p style={{ ...lab, color: "#F3EEE6" }} className="text-xs mb-4">
        {tr("نسخه‌ی نصب‌شده روی این گوشی: {n}", { n: build || "—" })}
      </p>
      <div className="rounded-xl p-3 mb-3" style={{ background: "#17161A", border: "1px solid #2c2a31" }}>
        <p style={lab} className="text-sm font-bold">
          {update.autoOk ? tr("آخرین نسخه‌ی منتشرشده در بازار (خودکار): {n}", { n: update.autoLatest }) : tr("تشخیص خودکار از بازار هنوز نتیجه‌ای نداشته")}
        </p>
        <p style={{ ...lab, color: "#F3EEE6" }} className="text-xs mt-1">{tr("هر ۶ ساعت خودکار بررسی می‌شود؛ هر نسخه‌ی جدید به‌صورت خودکار برای کاربران پیام می‌دهد.")}</p>
        <button
          disabled={checking}
          onClick={async () => { setChecking(true); try { await onCheck(); } catch {} setChecking(false); }}
          className="mt-2 rounded-lg px-3 py-1.5 text-xs font-black"
          style={{ background: "#4DA3FF", color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", opacity: checking ? 0.6 : 1 }}
        >
          {tr("بررسی همین الان")}
        </button>
      </div>
      <div className="flex flex-col gap-3">
        <TimerToggle label={tr("ارسال خودکار پیام بروزرسانی به کاربران")} on={!!d.enabled} onChange={(v) => setD({ ...d, enabled: v })} />
        <TimerToggle label={tr("بروزرسانی اجباری (بدون دکمه‌ی بعداً)")} on={!!d.force} onChange={(v) => setD({ ...d, force: v })} />
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("شماره‌ی نسخه‌ی دستی (اختیاری؛ فقط اگر تشخیص خودکار کار نکرد)")}</p>
          <input dir="ltr" inputMode="numeric" value={d.latest} onChange={(e) => setD({ ...d, latest: e.target.value.replace(/[^0-9]/g, "") })} style={field} />
        </div>
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("عنوان (خالی = متن پیش‌فرض)")}</p>
          <input maxLength={60} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} style={field} />
        </div>
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("متن پیام (خالی = متن پیش‌فرض)")}</p>
          <textarea rows={4} maxLength={400} value={d.message} onChange={(e) => setD({ ...d, message: e.target.value })} style={field} />
        </div>
        <div>
          <p style={lab} className="text-xs font-bold mb-1">{tr("لینک اپ در بازار")}</p>
          <input dir="ltr" value={d.url} onChange={(e) => setD({ ...d, url: e.target.value })} style={field} />
        </div>
        <button onClick={save} disabled={busy} className="w-full py-3 text-base" style={{ background: "#D91E2B", color: "#fff", borderRadius: 14, fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, opacity: busy ? 0.6 : 1 }}>
          {tr("ذخیره")}
        </button>
        {msg && <p style={{ ...lab, color: "#F3EEE6" }} className="text-sm font-bold text-center">{msg}</p>}
      </div>
    </div>
  );
}

// راهنمای نصب روی آیفون: فقط وقتی اپ داخل Safari (نسخه‌ی وب) باز شده و هنوز روی صفحه‌ی اصلی نصب نشده
function IosInstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const native = Boolean(window.Capacitor?.isNativePlatform?.());
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
      const standalone = Boolean(navigator.standalone) || Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches);
      if (!native && ios && !standalone && window.localStorage.getItem("ios-install-hint") !== "1") setShow(true);
    } catch {}
  }, []);
  if (!show) return null;
  const close = () => {
    try { window.localStorage.setItem("ios-install-hint", "1"); } catch {}
    setShow(false);
  };
  return (
    <div
      data-testid="ios-install-hint"
      dir={APP_DIR}
      style={{ position: "fixed", left: 12, right: 12, bottom: 12, zIndex: 80, background: "#17161A", border: "1px solid #4DA3FF", borderRadius: 14, padding: "12px 14px", boxShadow: "0 0 18px rgba(77,163,255,0.35)" }}
    >
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.9 }} className="text-xs font-bold">
        {tr("برای نصب اپ روی آیفون: دکمه‌ی اشتراک‌گذاری (Share) را بزنید و «Add to Home Screen» را انتخاب کنید.")}
      </p>
      <button onClick={close} className="mt-2 rounded-lg px-3 py-1 text-xs font-black" style={{ background: "#4DA3FF", color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif" }}>
        {tr("متوجه شدم")}
      </button>
    </div>
  );
}

// ---------- صفحه‌ی یادآور روزانه (از منو) ----------
function ReminderScreen({ reminder, nextLesson, onSet, onDisable, onBack }) {
  const enabled = Boolean(reminder?.enabled);
  const [time, setTime] = useState(reminder?.time || "18:00");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { setTime(reminder?.time || "18:00"); }, [reminder?.time]);
  const presets = ["06:00", "12:00", "18:00", "21:00"];
  const day = nextReminderDate(time).getDate() === new Date().getDate() ? tr("امروز") : tr("فردا");
  const lessonTitle = nextLesson ? nextLesson.title : tr("مرور تمرین‌های قبلی");

  const save = async () => {
    setBusy(true);
    setMsg("");
    try {
      const status = await onSet(time);
      if (status === "denied") setMsg(tr("برای فعال کردن یادآور، اجازه‌ی نوتیفیکیشن رو از تنظیمات گوشی بدید."));
      else setMsg(tr("یادآور فعال شد ✓"));
    } catch {
      setMsg(tr("ذخیره انجام نشد"));
    }
    setBusy(false);
  };
  const turnOff = async () => {
    setBusy(true);
    setMsg("");
    try { await onDisable(); setMsg(tr("یادآور خاموش شد")); } catch {}
    setBusy(false);
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button onClick={onBack} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block">
        {tr("› بازگشت")}
      </button>
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-1 flex items-center gap-2">
        <BellIcon className="w-5 h-5" style={{ color: "#F3EEE6" }} />
        {tr("یادآور روزانه")}
      </h1>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.9 }} className="text-xs mb-4">
        {tr("هر روز سر ساعت انتخابی، جلسه‌ی بعدی تمرینت یادآوری می‌شه.")}
      </p>

      <div className="rounded-2xl p-5 flex flex-col items-center mb-4" style={glowBox(enabled ? "#F3EEE6" : "#4DA3FF", true)}>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          dir="ltr"
          style={{ fontFamily: "Vazirmatn, sans-serif", fontSize: 56, letterSpacing: 2, color: "#F3EEE6", background: "transparent", border: "none", outline: "none", textAlign: "center", lineHeight: 1.1 }}
        />
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: enabled ? "#F3EEE6" : "#8A8790" }} className="text-xs font-bold mt-1">
          {enabled ? tr("یادآور برای ساعت {time} فعاله", { time: reminder.time }) : tr("یادآور خاموشه")}
        </span>
        <div className="flex flex-wrap justify-center gap-2 mt-4" dir="ltr">
          {presets.map((t) => (
            <button
              key={t}
              onClick={() => setTime(t)}
              className="rounded-full px-3 py-1.5 text-xs font-black"
              style={{ fontFamily: "Vazirmatn, sans-serif", background: time === t ? "#D91E2B" : "#17161A", color: time === t ? "#fff" : "#CFC9BF", border: time === t ? "1px solid #D91E2B" : "1px solid #3a3840" }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl px-4 py-3 mb-4" style={glowBox("#D91E2B")}>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold mb-1">{tr("متن یادآور")}</p>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">{lessonTitle}</p>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs mt-1">{day} · {time}</p>
      </div>

      <button onClick={save} disabled={busy || !time} className="w-full py-3.5 text-base mb-2" style={{ background: "#D91E2B", color: "#fff", borderRadius: 14, fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, boxShadow: "0 0 20px rgba(217,30,43,0.5)", opacity: busy ? 0.6 : 1 }}>
        {enabled ? tr("بروزرسانی یادآور") : tr("فعال کردن یادآور")}
      </button>
      {enabled && (
        <button onClick={turnOff} disabled={busy} className="w-full py-3 text-sm" style={{ background: "#26242A", color: "#F3EEE6", borderRadius: 14, border: "1px solid #3a3840", fontFamily: "Vazirmatn, sans-serif", fontWeight: 700 }}>
          {tr("خاموش کردن یادآور")}
        </button>
      )}
      {msg && <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold text-center mt-3">{msg}</p>}
    </div>
  );
}

// ---------- آیکن‌های منو (دو‌رنگه و هم‌سبک) ----------
function MenuTipIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.8a6.2 6.2 0 0 0-3.6 11.3c.7.5 1.1 1.3 1.1 2.1v.3h5v-.3c0-.8.4-1.6 1.1-2.1A6.2 6.2 0 0 0 12 2.8z" fill="currentColor" fillOpacity="0.2"/><path d="M9.7 19.2h4.6M10.6 21.5h2.8"/><path d="m9.9 8.6 2.1 2.3 2.1-2.3M12 10.9v5"/>
    </svg>
  );
}

function MenuCoachIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="9.2" r="3.4" fill="currentColor" fillOpacity="0.2"/><path d="M5.2 20.5c.4-3.7 3-6 6.8-6s6.4 2.3 6.8 6" fill="currentColor" fillOpacity="0.2"/><path d="M7.6 9.2a4.4 4.4 0 0 1 8.8 0M16.4 9.2v1.8a1.8 1.8 0 0 1-1.8 1.8h-1.2"/>
    </svg>
  );
}

function MenuTimerIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="13.4" r="7.6" fill="currentColor" fillOpacity="0.2"/><path d="M12 13.4V9.2M9.6 2.8h4.8M12 2.8v3M18.4 6.6l1.4-1.4"/><circle cx="12" cy="13.4" r="1" fill="currentColor"/>
    </svg>
  );
}

function MenuBellIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" fill="currentColor" fillOpacity="0.2"/><path d="M10.2 21.2a2 2 0 0 0 3.6 0M12 3.4V5"/>
    </svg>
  );
}

function MenuQuestionIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.2" fill="currentColor" fillOpacity="0.2"/><path d="M9.3 9.6a2.8 2.8 0 1 1 4.2 2.4c-1 .6-1.5 1.2-1.5 2.2"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/>
    </svg>
  );
}

function MenuGloveIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 17.5C5.4 16.4 4.6 14.7 4.6 12.8V9.6A6.6 6.6 0 0 1 11.2 3h1.2A6.6 6.6 0 0 1 19 9.6v3.2c0 1.9-.8 3.6-2.4 4.7z" fill="currentColor" fillOpacity="0.2"/><rect x="7" y="17.5" width="9.6" height="3.8" rx="1" fill="currentColor" fillOpacity="0.2"/><path d="M8.4 13.2c0-1.6 1-2.6 2.5-2.6h4.4M8.4 13.2c0 1.3.9 2.2 2.2 2.2h3.6"/><path d="M7 19.4h9.6"/>
    </svg>
  );
}

function MenuSupportIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.5 12a8.5 8.5 0 1 0-15.2 5.2L4 21l4.2-1.2A8.5 8.5 0 0 0 20.5 12z" fill="currentColor" fillOpacity="0.2"/><path d="M8.6 10.4h6.8M8.6 13.6h4.2"/>
    </svg>
  );
}

function MenuRulesIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.8 19.5 5.6v5.9c0 4.4-3 8-7.5 9.7-4.5-1.7-7.5-5.3-7.5-9.7V5.6z" fill="currentColor" fillOpacity="0.2"/><path d="m8.8 12.2 2.3 2.3 4.3-4.6"/>
    </svg>
  );
}

function MenuAboutIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.2" fill="currentColor" fillOpacity="0.2"/><path d="M12 11v5.4"/><circle cx="12" cy="7.8" r=".95" fill="currentColor" stroke="none"/>
    </svg>
  );
}

function MenuUsersIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9.2" cy="8.6" r="3.2" fill="currentColor" fillOpacity="0.2"/><path d="M3 19.8c.4-3.3 2.8-5.2 6.2-5.2s5.8 1.9 6.2 5.2z" fill="currentColor" fillOpacity="0.2"/><path d="M15.6 5.7a3 3 0 0 1 0 5.8M17.8 14.9c1.8.7 2.9 2.3 3.2 4.6"/>
    </svg>
  );
}

function MenuUpdateIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.2" fill="currentColor" fillOpacity="0.2"/><path d="M12 7v8.2m0 0 3.2-3.2M12 15.2 8.8 12"/><path d="M8 17.6h8"/>
    </svg>
  );
}

function MenuInviteIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.2" y="9" width="17.6" height="11.2" rx="2" fill="currentColor" fillOpacity="0.2"/><path d="M12 9v11.2M3.2 13.2h17.6"/><path d="M12 9c-1.8 0-4.4-.6-4.4-2.6A1.9 1.9 0 0 1 9.5 4.5C11 4.5 12 7 12 9zM12 9c1.8 0 4.4-.6 4.4-2.6a1.9 1.9 0 0 0-1.9-1.9C13 4.5 12 7 12 9z"/>
    </svg>
  );
}

function MenuPhoneIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4" fill="currentColor" fillOpacity="0.2"/><path d="M10.5 5.6h3M11 18.4h2"/><path d="M9.2 11.2l2-2 2 2M11.2 9.2v5" />
    </svg>
  );
}

function MenuGlobeIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.2" fill="currentColor" fillOpacity="0.2"/><path d="M2.8 12h18.4M12 2.8c2.6 2.6 3.8 5.7 3.8 9.2s-1.2 6.6-3.8 9.2c-2.6-2.6-3.8-5.7-3.8-9.2S9.4 5.4 12 2.8z"/>
    </svg>
  );
}

function GlobeIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
    </svg>
  );
}

function InviteIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="M8.2 10.8 15.8 6.2M8.2 13.2l7.6 4.6" />
    </svg>
  );
}

function LockIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

// ---------- محتوای منوی کشویی ----------
const CUP_SRC = "assets/cup.jpg";

const WALLBAG_SRC = "assets/wallbag.jpg";

const SPRINGBAG_SRC = "assets/springbag.jpg";

const GEAR_ITEMS = [
  { text: tr("دستکش بوکس (تمرینی و مسابقه‌ای)"), image: GLOVES_SRC },
  { text: tr("بانداژ / دستبند بوکس"), image: WRAPS_SRC },
  { text: tr("کلاه آتل‌دار"), image: HELMET_SRC },
  { text: tr("لثه‌بند"), image: MOUTHGUARD_SRC },
  { text: tr("کیسه بوکس سنگین و سبک"), image: BAG_SRC },
  { text: tr("طناب ورزشی"), image: ROPE_SRC },
  { text: tr("کفش مخصوص بوکس"), image: BOOTS_SRC },
  { text: tr("هدبال"), image: HEADBALL_SRC },
  { text: tr("دمبل سبک"), image: DUMBBELL_SRC },
  { text: tr("کاپ بیضه‌بند بوکس"), image: CUP_SRC },
  { text: tr("گلابی دیواری"), image: WALLBAG_SRC },
  { text: tr("کیسه گلابی فنری"), image: SPRINGBAG_SRC },
];

// ---------- فعالیت، ردیف روزانه، سطح و دستاورد ----------
const ACT = { id: "guest", token: "", state: null, ready: null, subs: new Set(), toast: new Set(), timer: null };
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayShift = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ACT_KINDS = { run: ["دویدن", "🏃", "#FF4A57"], callout: ["کال‌اوت", "📣", "#F5A524"], rhythm: ["شدو ریتمیک", "👏", "#4DA3FF"], shock: ["شوک ضربات", "⚡", "#39FF88"], workout: ["برنامه تمرینی", "🏋️", "#B58CFF"], timer: ["تایمر", "⏱️", "#FF7A45"], lesson: ["درس ویدیویی", "🎬", "#2BB6C7"] };
const ACT_LEVELS = [0, 100, 300, 600, 1000, 1600, 2400, 3500, 5000, 7000];
const ACT_LEVEL_NAMES = ["تازه‌کار", "مبتدی", "آماتور", "رقیب", "باتجربه", "حرفه‌ای", "ستاره", "قهرمان", "استاد", "افسانه"];
const ACT_ACH = [
  ["first", "🥊", "اولین قدم", "اولین تمرینت رو ثبت کن", 1, (s) => s.sessions],
  ["s10", "💪", "ده جلسه", "۱۰ جلسه تمرین", 10, (s) => s.sessions],
  ["s50", "🔥", "پنجاه جلسه", "۵۰ جلسه تمرین", 50, (s) => s.sessions],
  ["s100", "🏅", "صد جلسه", "۱۰۰ جلسه تمرین", 100, (s) => s.sessions],
  ["s250", "👑", "۲۵۰ جلسه", "۲۵۰ جلسه تمرین", 250, (s) => s.sessions],
  ["st3", "🔥", "سه روز پشت‌سرهم", "۳ روز بدون وقفه", 3, (s) => s.best],
  ["st7", "🌟", "یک هفته ردیف", "۷ روز بدون وقفه", 7, (s) => s.best],
  ["st14", "⚡", "دو هفته ردیف", "۱۴ روز بدون وقفه", 14, (s) => s.best],
  ["st30", "🏆", "یک ماه ردیف", "۳۰ روز بدون وقفه", 30, (s) => s.best],
  ["st60", "💎", "دو ماه ردیف", "۶۰ روز بدون وقفه", 60, (s) => s.best],
  ["st100", "🐉", "صد روز ردیف", "۱۰۰ روز بدون وقفه", 100, (s) => s.best],
  ["m60", "⏳", "یک ساعت تمرین", "۶۰ دقیقه تمرین در کل", 60, (s) => s.minutes],
  ["m300", "⌛", "پنج ساعت تمرین", "۳۰۰ دقیقه تمرین در کل", 300, (s) => s.minutes],
  ["m1000", "🕰️", "هزار دقیقه", "۱۰۰۰ دقیقه تمرین در کل", 1000, (s) => s.minutes],
  ["m3000", "🌌", "سه هزار دقیقه", "۳۰۰۰ دقیقه تمرین در کل", 3000, (s) => s.minutes],
  ["k10", "👟", "ده کیلومتر", "۱۰ کیلومتر دویدن در کل", 10, (s) => s.km],
  ["k42", "🏃", "ماراتن جمع‌شده", "۴۲ کیلومتر دویدن در کل", 42, (s) => s.km],
  ["k100", "🚀", "صد کیلومتر", "۱۰۰ کیلومتر دویدن در کل", 100, (s) => s.km],
  ["k250", "🌍", "۲۵۰ کیلومتر", "۲۵۰ کیلومتر دویدن در کل", 250, (s) => s.km],
  ["r5", "🎽", "پنج کیلومتر یک‌جا", "در یک روز ۵ کیلومتر بدو", 5, (s) => s.maxKm],
  ["r10", "🥇", "ده کیلومتر یک‌جا", "در یک روز ۱۰ کیلومتر بدو", 10, (s) => s.maxKm],
  ["c10", "📣", "استاد کال‌اوت", "۱۰ جلسه کال‌اوت", 10, (s) => s.kind.callout || 0],
  ["ry10", "👏", "ریتم‌شناس", "۱۰ جلسه شدو ریتمیک", 10, (s) => s.kind.rhythm || 0],
  ["sh10", "⚡", "شوک‌زن", "۱۰ جلسه شوک ضربات", 10, (s) => s.kind.shock || 0],
  ["early", "🌅", "سحرخیز", "۵ تمرین قبل از ۷ صبح", 5, (s) => s.early],
  ["night", "🌙", "شب‌زنده", "۵ تمرین بعد از ۹ شب", 5, (s) => s.night],
  ["week5", "📅", "هفته‌ی پرانرژی", "در ۷ روز اخیر ۵ روز تمرین کن", 5, (s) => s.last7],
  ["mix5", "🎯", "همه‌فن‌حریف", "۵ نوع تمرین مختلف امتحان کن", 5, (s) => s.kindsUsed],
  ["les20", "🎬", "دانش‌آموز", "۲۰ درس ویدیویی ببین", 20, (s) => s.kind.lesson || 0],
  ["goal7", "🎖️", "هدف‌گذار", "۷ روز به هدف روزانه برس", 7, (s) => s.goalDays],
];
function actMerge(a, b) {
  const out = { days: { ...(a?.days || {}) }, ach: { ...(b?.ach || {}), ...(a?.ach || {}) } };
  Object.entries(b?.days || {}).forEach(([k, d]) => {
    const x = out.days[k];
    if (!x) { out.days[k] = d; return; }
    const kinds = { ...x.k };
    Object.entries(d.k || {}).forEach(([n, v]) => { kinds[n] = Math.max(kinds[n] || 0, v); });
    out.days[k] = { m: Math.max(x.m, d.m), n: Math.max(x.n, d.n), km: Math.max(x.km, d.km), kc: Math.max(x.kc, d.kc), e: Math.max(x.e || 0, d.e || 0), o: Math.max(x.o || 0, d.o || 0), k: kinds };
  });
  return out;
}
function actStats(st, goal = 20) {
  const days = st?.days || {};
  const keys = Object.keys(days).sort();
  const s = { sessions: 0, minutes: 0, km: 0, kcal: 0, maxKm: 0, early: 0, night: 0, kind: {}, kindMin: {}, goalDays: 0, maxMin: 0 };
  keys.forEach((k) => {
    const d = days[k];
    s.sessions += d.n; s.minutes += d.m; s.km += d.km; s.kcal += d.kc; s.maxKm = Math.max(s.maxKm, d.km); s.early += d.e || 0; s.night += d.o || 0; s.maxMin = Math.max(s.maxMin, d.m);
    if (d.m >= goal) s.goalDays++;
    Object.entries(d.k || {}).forEach(([n, v]) => { s.kind[n] = (s.kind[n] || 0) + v; });
  });
  s.kindsUsed = Object.keys(s.kind).length;
  const has = (k) => Boolean(days[k] && days[k].n > 0);
  let streak = 0, i = has(dayKey(dayShift(0))) ? 0 : -1;
  while (has(dayKey(dayShift(i)))) { streak++; i--; }
  s.streak = streak; s.today = has(dayKey(dayShift(0)));
  let best = 0, run = 0, prev = null;
  keys.filter(has).forEach((k) => { const t = new Date(k + "T12:00:00").getTime(); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; });
  s.best = Math.max(best, streak);
  s.last7 = [0, 1, 2, 3, 4, 5, 6].filter((n) => has(dayKey(dayShift(-n)))).length;
  s.xp = Math.round(s.minutes * 2 + s.km * 15 + s.sessions * 10);
  s.level = ACT_LEVELS.filter((x) => s.xp >= x).length - 1;
  const lo = ACT_LEVELS[s.level], hi = ACT_LEVELS[s.level + 1];
  s.levelPct = hi ? (s.xp - lo) / (hi - lo) : 1; s.xpNext = hi ? hi - s.xp : 0;
  s.todayMin = days[dayKey()]?.m || 0;
  return s;
}
const actGoal = () => Number(ACT.goal) || 20;
function actNotify() { ACT.subs.forEach((f) => f()); }
async function actApi(method, body) {
  if (DEMO_MODE || !ACT.token) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/activity`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${ACT.token}` }, ...(body && { body: JSON.stringify(body) }) });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data : null;
  } catch { return null; }
}
function actSync() {
  clearTimeout(ACT.timer);
  ACT.timer = setTimeout(async () => {
    const st = ACT.state;
    if (!st) return;
    const keep = Object.fromEntries(Object.entries(st.days).sort().slice(-400));
    const r = await actApi("PUT", { days: keep, ach: st.ach });
    if (r?.state) { ACT.state = actMerge(ACT.state, r.state); AppStorage.set("activity_v1_" + ACT.id, JSON.stringify(ACT.state)); actNotify(); }
  }, 3500);
}
function setActivityAccount(id, token) {
  if (ACT.id === id && ACT.ready && ACT.token === token) return;
  ACT.id = id || "guest"; ACT.token = token || ""; ACT.state = null;
  ACT.ready = (async () => {
    let local = { days: {}, ach: {} };
    try { const v = await AppStorage.get("activity_v1_" + ACT.id); if (v) local = JSON.parse(v); } catch {}
    ACT.goal = Number(await AppStorage.get("daily_goal")) || 20;
    ACT.state = local; actNotify();
    const r = await actApi("GET");
    if (r?.state) { ACT.state = actMerge(ACT.state, r.state); AppStorage.set("activity_v1_" + ACT.id, JSON.stringify(ACT.state)); actNotify(); }
  })();
}
async function logActivity(kind, { min = 0, km = 0, kcal = 0 } = {}) {
  if (!(min >= 0.5)) return;
  await ACT.ready;
  const st = ACT.state || (ACT.state = { days: {}, ach: {} });
  const k = dayKey(), h = new Date().getHours();
  const d = st.days[k] || (st.days[k] = { m: 0, n: 0, km: 0, kc: 0, k: {}, e: 0, o: 0 });
  d.m = +(d.m + min).toFixed(2); d.n++; d.km = +(d.km + km).toFixed(3); d.kc = Math.round(d.kc + (kcal || min * 7));
  d.k[kind] = (d.k[kind] || 0) + 1;
  if (h < 7) d.e = (d.e || 0) + 1;
  if (h >= 21) d.o = (d.o || 0) + 1;
  const s = actStats(st, actGoal());
  ACT_ACH.forEach(([id, icon, name, desc, target, val]) => {
    if (!st.ach[id] && val(s) >= target) { st.ach[id] = Date.now(); ACT.toast.forEach((f) => f({ id, icon, name, desc })); }
  });
  AppStorage.set("activity_v1_" + ACT.id, JSON.stringify(st));
  actNotify(); actSync();
}
function useActivity() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); ACT.subs.add(f); return () => ACT.subs.delete(f); }, []);
  return { st: ACT.state, stats: actStats(ACT.state, actGoal()) };
}
function useCountUp(v, ms = 1000) {
  const [x, setX] = useState(0);
  useEffect(() => {
    let raf, t0 = null;
    const f = (t) => { t0 = t0 ?? t; const p = Math.min(1, (t - t0) / ms); setX(v * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [v]);
  return x;
}
const faN = (n) => Number(n).toLocaleString("fa-IR");
const ACT_CSS = "@keyframes acFlame{0%,100%{transform:scale(1) rotate(-3deg)}50%{transform:scale(1.14) rotate(3deg)}}@keyframes acPulse{0%,100%{opacity:.5;transform:scale(1)}50%{opacity:1;transform:scale(1.15)}}@keyframes acGrow{from{transform:scaleY(0)}to{transform:scaleY(1)}}@keyframes acShine{0%{transform:translateX(-140%) skewX(-20deg)}100%{transform:translateX(260%) skewX(-20deg)}}@keyframes acHalo{0%,100%{transform:translate(-10%,-6%) scale(1)}50%{transform:translate(26%,18%) scale(1.25)}}@keyframes acPop{0%{transform:translateY(-60px) scale(.8);opacity:0}60%{transform:translateY(6px) scale(1.03);opacity:1}100%{transform:none;opacity:1}}@keyframes acBurst{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.3);opacity:0}}@keyframes acIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}";
function StreakPill({ onOpen }) {
  const { stats: s } = useActivity();
  const goal = actGoal(), pct = Math.min(1, s.todayMin / goal);
  return (
    <button onClick={onOpen} data-testid="streak-pill" className="w-full flex items-center gap-3 rounded-2xl px-4 py-3 mt-4 relative overflow-hidden" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "linear-gradient(120deg,#2a0c10,#17161A 60%)", border: `1px solid ${s.today ? "#FF4A57" : "#3a3840"}`, textAlign: "start" }}>
      <style>{ACT_CSS}</style>
      <span aria-hidden="true" style={{ position: "absolute", left: -30, top: -30, width: 120, height: 120, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,74,87,.35), transparent 70%)", animation: "acPulse 2.6s infinite" }} />
      <span className="relative" style={{ fontSize: 30, display: "inline-block", animation: s.streak ? "acFlame 1.2s ease-in-out infinite" : "none", filter: s.streak ? "none" : "grayscale(1)", opacity: s.streak ? 1 : 0.5 }}>🔥</span>
      <span className="relative flex-1">
        <span className="block text-sm font-black">{s.streak ? `${faN(s.streak)} روز پشت‌سرهم` : "ردیف روزانه رو شروع کن"}</span>
        <span className="block text-[11px]" style={{ color: "#CFC9BF" }}>{s.today ? "امروز تمرین کردی ✓" : "امروز هنوز تمرین نکردی"} • سطح {faN(s.level + 1)}: {ACT_LEVEL_NAMES[s.level]}</span>
        <span className="block mt-1.5" style={{ height: 5, borderRadius: 3, background: "#2c2a31", overflow: "hidden" }}><span className="block" style={{ height: "100%", width: `${pct * 100}%`, background: "linear-gradient(90deg,#D91E2B,#FF9A45)", transition: "width 1s" }} /></span>
      </span>
      <span className="relative" style={{ color: "#CFC9BF" }}>‹</span>
    </button>
  );
}
function AchievementToast() {
  const [q, setQ] = useState([]);
  useEffect(() => { const f = (a) => setQ((x) => [...x, a]); ACT.toast.add(f); return () => ACT.toast.delete(f); }, []);
  const cur = q[0];
  useEffect(() => { if (!cur) return; const t = setTimeout(() => setQ((x) => x.slice(1)), 4800); return () => clearTimeout(t); }, [cur]);
  if (!cur) return null;
  return (
    <div data-testid="ach-toast" dir={APP_DIR} className="fixed left-0 right-0 flex justify-center px-4 pointer-events-none" style={{ top: "max(14px, env(safe-area-inset-top))", zIndex: 7000, fontFamily: "Vazirmatn, sans-serif" }}>
      <style>{ACT_CSS}</style>
      <div key={cur.id} className="relative flex items-center gap-3 rounded-3xl px-4 py-3 w-full overflow-hidden" style={{ maxWidth: 360, background: "linear-gradient(120deg,#3a0d12,#17161A)", border: "1px solid #F5C84B", color: "#F3EEE6", animation: "acPop .7s cubic-bezier(.2,.9,.3,1.2) both" }}>
        <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, width: 50, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.3),transparent)", animation: "acShine 1.8s .3s 2" }} />
        {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ position: "absolute", right: 38, top: "50%", width: 6, height: 6, borderRadius: 3, background: ["#F5C84B", "#FF4A57", "#39FF88", "#4DA3FF"][i % 4], "--dx": `${Math.cos(i * 0.45) * 110 - 40}px`, "--dy": `${Math.sin(i * 1.7) * 50}px`, animation: `acBurst 1.3s ${0.2 + i * 0.03}s ease-out both` }} />)}
        <span className="relative flex items-center justify-center rounded-full" style={{ width: 52, height: 52, fontSize: 28, background: "radial-gradient(circle,#F5C84B,#B7791F)" }}>{cur.icon}</span>
        <span className="relative flex-1"><span className="block text-[11px] font-black" style={{ color: "#F5C84B" }}>دستاورد جدید!</span><span className="block text-base font-black">{cur.name}</span><span className="block text-[11px]" style={{ color: "#CFC9BF" }}>{cur.desc}</span></span>
      </div>
    </div>
  );
}
function StatsScreen({ onBack }) {
  const { st, stats: s } = useActivity();
  const [goal, setGoal] = useState(actGoal());
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 80); return () => clearTimeout(t); }, []);
  const c = { sessions: useCountUp(s.sessions), minutes: useCountUp(Math.round(s.minutes)), km: useCountUp(s.km), kcal: useCountUp(s.kcal) };
  const F = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };
  const card = { background: "#17161A", border: "1px solid #2c2a31", borderRadius: 20, padding: 14 };
  const days = st?.days || {};
  const week = [6, 5, 4, 3, 2, 1, 0].map((n) => { const d = dayShift(-n); return { m: days[dayKey(d)]?.m || 0, l: d.toLocaleDateString("fa-IR", { weekday: "short" }), today: n === 0 }; });
  const top = Math.max(goal, ...week.map((w) => w.m), 1);
  const heat = Array.from({ length: 35 }, (_, i) => { const d = dayShift(i - 34); return { m: days[dayKey(d)]?.m || 0, today: i === 34 }; });
  const R = 46, C = 2 * Math.PI * R;
  const kindTotal = Object.values(s.kind).reduce((a, b) => a + b, 0) || 1;
  const unlocked = ACT_ACH.filter(([id]) => st?.ach?.[id]).length;
  const setG = (v) => { setGoal(v); ACT.goal = v; AppStorage.set("daily_goal", String(v)); actNotify(); };
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10 relative" dir={APP_DIR} style={F} data-testid="stats">
      <style>{ACT_CSS}</style>
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden"><div style={{ position: "absolute", left: "-10%", top: "4%", width: 340, height: 340, borderRadius: "50%", background: "radial-gradient(circle, rgba(217,30,43,.26), transparent 70%)", animation: "acHalo 22s ease-in-out infinite" }} /><div style={{ position: "absolute", right: "-25%", top: "40%", width: 320, height: 320, borderRadius: "50%", background: "radial-gradient(circle, rgba(77,163,255,.14), transparent 70%)", animation: "acHalo 30s ease-in-out infinite reverse" }} /></div>
      <div className="relative flex items-center justify-between mb-3"><button onClick={onBack} className="text-sm rounded-lg px-3 py-1.5 font-bold" style={{ color: "#0B0B0D", background: "#DAD6CE" }}>{tr("› بازگشت")}</button><h1 className="text-lg font-black">آمار و دستاوردها</h1></div>
      <div className="relative rounded-3xl p-4 flex items-center gap-4" style={{ background: "linear-gradient(135deg,#34090e,#17161A 70%)", border: "1px solid #D91E2B", animation: "acIn .6s both" }}>
        <svg viewBox="0 0 110 110" style={{ width: 108, height: 108, flexShrink: 0 }}>
          <defs><linearGradient id="acG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF4A57" /><stop offset="1" stopColor="#F5C84B" /></linearGradient></defs>
          <circle cx="55" cy="55" r={R} fill="none" stroke="#2c2a31" strokeWidth="9" />
          <circle cx="55" cy="55" r={R} fill="none" stroke="url(#acG)" strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={go ? C * (1 - s.levelPct) : C} transform="rotate(-90 55 55)" style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)" }} />
          <text x="55" y="53" textAnchor="middle" fontSize="30" fontWeight="900" fill="#F3EEE6" style={F}>{faN(s.level + 1)}</text>
          <text x="55" y="72" textAnchor="middle" fontSize="10" fill="#CFC9BF" style={F}>سطح</text>
        </svg>
        <div className="flex-1 min-w-0">
          <div className="text-xl font-black">{ACT_LEVEL_NAMES[s.level]}</div>
          <div className="text-xs mb-2" style={{ color: "#CFC9BF" }}>{faN(s.xp)} امتیاز{s.xpNext ? ` • ${faN(s.xpNext)} تا سطح بعد` : " • بالاترین سطح"}</div>
          <div className="flex items-center gap-2"><span style={{ fontSize: 30, animation: s.streak ? "acFlame 1.2s infinite" : "none", filter: s.streak ? "none" : "grayscale(1)" }}>🔥</span><div><div className="text-2xl font-black leading-none">{faN(s.streak)} <span className="text-xs font-bold">روز ردیف</span></div><div className="text-[11px]" style={{ color: "#CFC9BF" }}>رکورد: {faN(s.best)} روز</div></div></div>
        </div>
      </div>
      <div className="relative grid grid-cols-4 gap-2 mt-3">
        {[["جلسه", faN(Math.round(c.sessions)), "#FF4A57"], ["دقیقه", faN(Math.round(c.minutes)), "#4DA3FF"], ["کیلومتر", faN(c.km.toFixed(1)), "#39FF88"], ["کالری", faN(Math.round(c.kcal)), "#F5C84B"]].map(([l, v, col], i) => (
          <div key={l} style={{ ...card, padding: "10px 4px", textAlign: "center", animation: `acIn .5s ${0.1 + i * 0.08}s both` }}><div className="text-lg font-black" style={{ color: col }}>{v}</div><div className="text-[10px]" style={{ color: "#CFC9BF" }}>{l}</div></div>
        ))}
      </div>
      <div className="relative mt-3" style={{ ...card, animation: "acIn .5s .3s both" }}>
        <div className="flex justify-between items-center mb-2"><span className="text-sm font-black">این هفته</span><span className="text-[11px]" style={{ color: "#CFC9BF" }}>هدف روزانه {faN(goal)} دقیقه</span></div>
        <div className="flex items-end gap-2" dir="ltr" style={{ height: 110 }}>
          {week.map((w, i) => (
            <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
              <div className="text-[10px]" style={{ color: "#CFC9BF" }}>{w.m ? faN(Math.round(w.m)) : ""}</div>
              <div style={{ width: "100%", height: `${Math.max(4, (w.m / top) * 100)}%`, borderRadius: 8, background: w.m >= goal ? "linear-gradient(180deg,#39FF88,#12914A)" : w.m ? "linear-gradient(180deg,#FF4A57,#D91E2B)" : "#2c2a31", transformOrigin: "bottom", animation: `acGrow .7s ${i * 0.07}s both` }} />
              <div className="text-[10px]" style={{ color: w.today ? "#F5C84B" : "#8A8790", fontWeight: w.today ? 900 : 400 }}>{w.l}</div>
            </div>
          ))}
        </div>
        <TimerStepper label="هدف روزانه (دقیقه)" value={goal} min={10} max={180} step={5} onChange={setG} />
      </div>
      <div className="relative mt-3" style={{ ...card, animation: "acIn .5s .4s both" }}>
        <div className="text-sm font-black mb-2">۵ هفته‌ی اخیر</div>
        <div className="grid gap-1.5" dir="ltr" style={{ gridTemplateColumns: "repeat(7,1fr)" }}>
          {heat.map((h, i) => <div key={i} style={{ aspectRatio: "1", borderRadius: 7, background: h.m <= 0 ? "#26242A" : `rgba(255,74,87,${0.3 + Math.min(1, h.m / goal) * 0.7})`, border: h.today ? "2px solid #F5C84B" : "none", animation: h.today ? "acPulse 1.8s infinite" : "none" }} />)}
        </div>
      </div>
      {Object.keys(s.kind).length > 0 && (
        <div className="relative mt-3" style={{ ...card, animation: "acIn .5s .5s both" }}>
          <div className="text-sm font-black mb-2">نوع تمرین‌ها</div>
          {Object.entries(s.kind).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const K = ACT_KINDS[k] || [k, "•", "#888"]; return (
            <div key={k} className="flex items-center gap-2 mb-1.5 text-xs"><span style={{ width: 24 }}>{K[1]}</span><span style={{ width: 82 }}>{K[0]}</span><div className="flex-1" style={{ height: 8, borderRadius: 4, background: "#26242A", overflow: "hidden" }}><div style={{ height: "100%", width: go ? `${(v / kindTotal) * 100}%` : 0, background: K[2], transition: "width 1.1s" }} /></div><span style={{ width: 28, textAlign: "end" }}>{faN(v)}</span></div>
          ); })}
        </div>
      )}
      <div className="relative mt-3" style={{ ...card, animation: "acIn .5s .6s both" }}>
        <div className="text-sm font-black mb-2">رکوردها</div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          {[["بیشترین ردیف", `${faN(s.best)} روز`], ["پرکارترین روز", `${faN(Math.round(s.maxMin))} دقیقه`], ["بیشترین دوی یک‌روز", `${s.maxKm.toFixed(1)} کیلومتر`], ["روزهای رسیدن به هدف", faN(s.goalDays)]].map(([l, v]) => <div key={l} className="rounded-xl p-2.5" style={{ background: "#0B0B0D" }}><div style={{ color: "#CFC9BF" }}>{l}</div><div className="font-black text-sm mt-0.5">{v}</div></div>)}
        </div>
      </div>
      <div className="relative mt-4 mb-2 flex justify-between items-center"><span className="text-base font-black">دستاوردها</span><span className="text-xs" style={{ color: "#F5C84B" }}>{faN(unlocked)} از {faN(ACT_ACH.length)}</span></div>
      <div className="relative grid grid-cols-3 gap-2">
        {ACT_ACH.map(([id, icon, name, desc, target, val], i) => {
          const ok = Boolean(st?.ach?.[id]), cur = Math.min(target, Math.floor(val(s)));
          return (
            <div key={id} data-testid={"ach-" + id} className="relative overflow-hidden rounded-2xl p-2.5 text-center" style={{ background: ok ? "linear-gradient(160deg,#3a1a0e,#1c1410)" : "#17161A", border: `1px solid ${ok ? "#F5C84B" : "#2c2a31"}`, animation: `acIn .4s ${0.05 * (i % 9)}s both` }}>
              {ok && <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, width: 36, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent)", animation: `acShine 3.2s ${i * 0.2}s infinite` }} />}
              <div style={{ fontSize: 30, filter: ok ? "none" : "grayscale(1)", opacity: ok ? 1 : 0.35 }}>{icon}</div>
              <div className="text-[11px] font-black leading-5" style={{ color: ok ? "#F5C84B" : "#8A8790" }}>{name}</div>
              <div className="text-[9px] leading-4" style={{ color: "#8A8790", minHeight: 26 }}>{desc}</div>
              {!ok && <div className="mt-1" style={{ height: 4, borderRadius: 2, background: "#2c2a31" }}><div style={{ height: "100%", width: `${(cur / target) * 100}%`, background: "#4DA3FF", borderRadius: 2 }} /></div>}
              {!ok && <div className="text-[9px] mt-0.5" style={{ color: "#8A8790" }}>{faN(cur)} / {faN(target)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const PRIVACY_ITEMS = [
  { q: "چه اطلاعاتی از من ذخیره می‌شود؟", a: "شماره یا ایمیل ورود، اسم و عکس پروفایل (اختیاری)، پلن اشتراک و تاریخ انقضا، شناسه‌ی دستگاه برای کنترل ورود هم‌زمان، پیشرفت درس‌ها و تمرین‌ها، آمار و دستاوردها، سابقه‌ی دویدن (زمان، مسافت، کالری و مسیر)، و تنظیمات برنامه‌ات مثل سطح، هدف، سن، قد، وزن و محدودیت‌های جسمی که خودت وارد می‌کنی." },
  { q: "این اطلاعات برای چه کاری استفاده می‌شود؟", a: "فقط برای ورود به حساب، ساخت و ادامه‌ی برنامه‌ی تمرینی، محاسبه‌ی کالری و آمار، فعال کردن اشتراک، پشتیبانی و بهتر کردن خود اپ. اطلاعاتت را برای تبلیغات به شخص ثالث نمی‌فروشیم." },
  { q: "موقعیت مکانی (GPS) چطور استفاده می‌شود؟", a: "فقط وقتی بخش «دویدن» را باز می‌کنی تا نقطه‌ی تو روی نقشه دیده شود و وقتی دویدن را شروع می‌کنی تا مسافت و مسیر ثبت شود. در اندروید حین ثبت دویدن با صفحه‌ی خاموش هم ادامه دارد و یک اعلان نشان داده می‌شود. هر وقت خواستی، مجوز موقعیت را از تنظیمات گوشی ببند؛ فقط ثبت مسیر کار نمی‌کند و بقیه‌ی اپ عادی است." },
  { q: "نقشه از کجا می‌آید؟", a: "تصویر نقشه از سرویس OpenStreetMap بارگذاری می‌شود. برای نمایش نقشه، منطقه‌ای که می‌بینی و آدرس اینترنتی گوشی به آن سرویس می‌رسد؛ مسیر دقیق دویدن تو برای آن‌ها فرستاده نمی‌شود." },
  { q: "اطلاعات سلامت و بدنی من چه می‌شود؟", a: "سن، قد، وزن و محدودیت‌های جسمی فقط برای تنظیم برنامه و محاسبه‌ی تقریبی کالری و ضربان هدف استفاده می‌شوند. وارد کردنشان اجباری نیست. این اپ جایگزین پزشک نیست؛ اگر بیماری یا آسیب داری حتماً با پزشک مشورت کن." },
  { q: "اطلاعاتم با چه کسانی به اشتراک گذاشته می‌شود؟", a: "فقط با سرویس‌های لازم برای کار اپ (سرور و میزبانی، درگاه پرداخت هنگام خرید اشتراک، نقشه). اطلاعات تو برای تبلیغات فروخته یا اجاره داده نمی‌شود. تنها در صورت الزام قانونی ممکن است به مراجع ذی‌صلاح اطلاع داده شود." },
  { q: "اطلاعاتم چقدر امن است؟", a: "ارتباط اپ با سرور از مسیر امن (HTTPS) انجام می‌شود و دسترسی به داده‌ها محدود به ادمین‌های مجاز است. هیچ سیستمی صددرصد بی‌خطر نیست؛ رمز و کد ورودت را به کسی نده." },
  { q: "چطور اطلاعاتم را ببینم یا پاک کنم؟", a: "آمار و دستاوردها و سابقه‌ی دویدنت داخل خود اپ دیده می‌شوند و با دکمه‌های پایین همین صفحه می‌توانی پاکشان کنی. برای حذف کامل حساب و همه‌ی اطلاعاتش از بخش «پشتیبانی» درخواست بده تا بررسی و انجام شود." },
  { q: "نوجوانان و زیر ۱۸ سال", a: "اگر زیر ۱۸ سال داری، استفاده از اپ و اشتراک باید با اطلاع و رضایت والدین باشد. تمرین‌های سنگین و اسپارینگ را حتماً با مربی انجام بده." },
  { q: "ایمنی تمرین و مسئولیت", a: "تمرین‌ها و برنامه‌ها عمومی‌اند و برای هر فرد مناسب نیستند. قبل از شروع، وضعیت جسمی‌ات را در نظر بگیر و در صورت درد تیز، سرگیجه یا درد قفسه‌ی سینه فوراً بایست. مسئولیت اجرای تمرین با خود کاربر است." },
  { q: "تغییرات این متن", a: "اگر این متن تغییر کند، همین‌جا به‌روز می‌شود و تغییرات مهم را در اپ اعلام می‌کنیم. آخرین به‌روزرسانی: آذر ۱۴۰۵." },
];
function PrivacyScreen({ onBack, authToken }) {
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState("");
  const F = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };
  useBackStep(ask !== "", () => setAsk(""));
  const wipe = async (what) => {
    setAsk("");
    try {
      if (what === "runs") {
        await AppStorage.set(runKey(ACT.id), "[]"); await AppStorage.set("run-active", "");
        if (authToken && !DEMO_MODE) await apiFetch(`${API_BASE_URL}/runs`, { method: "DELETE", headers: { Authorization: `Bearer ${authToken}` } });
        setMsg("سابقه‌ی دویدن پاک شد ✓");
      } else {
        ACT.state = { days: {}, ach: {} }; await AppStorage.set("activity_v1_" + ACT.id, JSON.stringify(ACT.state)); actNotify();
        if (authToken && !DEMO_MODE) await apiFetch(`${API_BASE_URL}/activity`, { method: "DELETE", headers: { Authorization: `Bearer ${authToken}` } });
        setMsg("آمار و دستاوردها پاک شد ✓");
      }
    } catch { setMsg("حذف کامل نشد؛ اینترنت را بررسی کن و دوباره بزن."); }
  };
  const btn = { ...F, background: "#2c2a31", borderRadius: 12, padding: "10px 12px", fontSize: 13, fontWeight: 800, border: "1px solid #3a3840" };
  const manage = (
    <div className="rounded-2xl p-4 mb-4" style={{ background: "linear-gradient(135deg,#17161A,#101012)", border: "1px solid #4DA3FF" }}>
      <div style={F} className="text-sm font-black mb-1">🔒 مدیریت داده‌های من</div>
      <div style={{ ...F, color: "#CFC9BF" }} className="text-xs leading-6 mb-3">اطلاعات تو مال خودته. این دکمه‌ها داده‌ها را هم از گوشی و هم از سرور پاک می‌کنند و بازگشت ندارند.</div>
      {ask ? (
        <div className="flex flex-col gap-2"><div style={F} className="text-sm font-bold">مطمئنی؟ این کار برگشت ندارد.</div>
          <div className="flex gap-2"><button onClick={() => wipe(ask)} data-testid="priv-confirm" style={{ ...btn, background: "#D91E2B", flex: 1 }}>بله، پاک کن</button><button onClick={() => setAsk("")} style={{ ...btn, flex: 1 }}>انصراف</button></div></div>
      ) : (
        <div className="flex flex-col gap-2"><button onClick={() => setAsk("runs")} data-testid="priv-runs" style={btn}>🏃 حذف سابقه‌ی دویدن و مسیرها</button><button onClick={() => setAsk("act")} style={btn}>📊 حذف آمار و دستاوردها</button></div>
      )}
      {msg && <div style={{ ...F, color: "#39FF88" }} className="text-xs font-bold mt-2">{msg}</div>}
    </div>
  );
  return <AccordionScreen title="حریم خصوصی و شرایط استفاده" items={PRIVACY_ITEMS} onBack={onBack} headerExtra={manage} />;
}

// ---------- فروشگاه‌های معتبر ورزشی ----------
function MenuShopIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} style={style}>
      <path d="M3 9l1.5-5h15L21 9" /><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M5 12v8h14v-8" /><path d="M10 20v-5h4v5" />
    </svg>
  );
}
async function shopsApi(token, method, path, body) {
  if (DEMO_MODE || !token) return null;
  try {
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await apiFetch(`${API_BASE_URL}/shops${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body && !isForm ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: isForm ? body : JSON.stringify(body) } : {}) });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data : { ok: false, error: data.error || "خطا در ارتباط با سرور" };
  } catch { return { ok: false, error: "اینترنت را بررسی کن" }; }
}
function shrinkImage(file, max) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => resolve(b || file), "image/jpeg", 0.86);
      };
      img.onerror = () => resolve(file);
      img.src = URL.createObjectURL(file);
    } catch { resolve(file); }
  });
}
// ---------- فروشگاه: محصولات، سبد خرید، سفارش و آدرس‌ها ----------
const SHOP_F = { fontFamily: "Vazirmatn, sans-serif" };
const shopFa = (n) => Number(n || 0).toLocaleString("fa-IR");
const shopImg = (u) => (u ? toAbsoluteVideoUrl(u) : "");
const shopInp = { ...SHOP_F, width: "100%", borderRadius: 12, border: "1px solid #D5D3CE", padding: "10px 12px", fontSize: 14, background: "#fff", color: "#0B0B0D", outline: "none" };
const shopBtn = (bg, extra) => ({ ...SHOP_F, borderRadius: 12, padding: "11px 14px", fontSize: 13, fontWeight: 900, background: bg, color: "#fff", ...extra });

async function storeApi(token, method, path, body) {
  if (DEMO_MODE || !token) return { ok: false, error: "اول وارد حسابت شو" };
  try {
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await apiFetch(`${API_BASE_URL}${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body && !isForm ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: isForm ? body : JSON.stringify(body) } : {}) });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data : { ok: false, code: data.code, error: data.error || "خطا در ارتباط با سرور" };
  } catch { return { ok: false, error: "اینترنت را بررسی کن" }; }
}

// صفحه‌ی تمام‌قد روی صفحه‌ی فعلی
function ShopSheet({ title, onBack, children, z = 60, dark }) {
  return (
    <div className="absolute inset-0 flex flex-col sh-fx" dir="rtl" style={{ ...SHOP_F, zIndex: z, background: dark ? "radial-gradient(120% 70% at 50% 0%,#3a0f15 0%,#141216 55%,#0B0B0D 100%)" : "#F6F5F2", color: dark ? "#F3EEE6" : "#0B0B0D", animation: dark ? "shSlide .35s ease-out both" : undefined }}>
      <div className="shrink-0 flex items-center gap-3 px-4 py-3" style={{ background: dark ? "rgba(11,11,13,.7)" : "#fff", borderBottom: dark ? "1px solid rgba(245,200,75,.25)" : "1px solid #E3E1DC" }}>
        <button onClick={onBack} className="rounded-lg px-3 py-1.5 text-sm font-bold" style={{ background: "#DAD6CE", color: "#0B0B0D" }}>{tr("› بازگشت")}</button>
        <div className="text-sm font-black truncate">{title}</div>
      </div>
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 flex flex-col gap-3">{children}</div>
    </div>
  );
}

// مدیریت «آدرس‌های من»؛ اگه onPick داده بشه، هر آدرس دکمه‌ی انتخاب هم داره
function AddressBook({ authToken, onPick, pickLabel, selectedId, onList }) {
  const [list, setList] = useState(null);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const apply = (r) => { if (r.ok) { setList(r.addresses); onList && onList(r.addresses); setMsg(""); } else { setList((l) => l || []); setMsg(r.error); } return r.ok; };
  useEffect(() => { storeApi(authToken, "GET", "/addresses").then(apply); }, []);
  const save = async () => {
    setBusy(true);
    const r = await storeApi(authToken, draft.id ? "PUT" : "POST", "/addresses" + (draft.id ? "/" + draft.id : ""), draft);
    if (apply(r)) setDraft(null);
    setBusy(false);
  };
  const field = (k, placeholder, extra) => <input style={shopInp} placeholder={placeholder} value={draft[k] || ""} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} {...extra} />;
  return (
    <div className="flex flex-col gap-2.5">
      {list === null && <div className="text-center text-sm py-4">در حال بارگذاری…</div>}
      {(list || []).map((a) => (
        <div key={a.id} className="rounded-2xl p-3 text-sm leading-7" style={{ background: "#fff", color: "#0B0B0D", border: selectedId === a.id ? "2px solid #12914A" : "1px solid #E3E1DC" }}>
          <div className="font-black">{a.title || "آدرس"} — {a.receiver}</div>
          <div>{a.address}</div>
          <div className="text-xs" style={{ color: "#6B6872" }}><span dir="ltr">{a.phone}</span>{a.postalCode && ` • کد پستی ${a.postalCode}`}</div>
          <div className="flex gap-2 mt-2">
            {onPick && <button onClick={() => onPick(a)} data-testid="addr-pick" style={shopBtn("#12914A")}>{selectedId === a.id ? "✓ انتخاب شد" : pickLabel || "انتخاب"}</button>}
            <button onClick={() => { setDraft(a); setMsg(""); }} style={shopBtn("#0B0B0D")}>ویرایش</button>
            <button onClick={async () => { if (window.confirm("این آدرس حذف بشه؟")) apply(await storeApi(authToken, "DELETE", "/addresses/" + a.id)); }} style={shopBtn("#D91E2B")}>حذف</button>
          </div>
        </div>
      ))}
      {draft ? (
        <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: "#fff", border: "2px solid #0B0B0D" }}>
          {field("title", "عنوان (خانه، محل کار...)")}
          {field("receiver", "نام و نام خانوادگی گیرنده")}
          {field("phone", "شماره موبایل", { inputMode: "tel", dir: "ltr" })}
          <textarea style={{ ...shopInp, minHeight: 90 }} placeholder="آدرس کامل: استان، شهر، خیابان، پلاک، واحد" value={draft.address || ""} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
          {field("postalCode", "کد پستی (اختیاری)", { inputMode: "numeric", dir: "ltr" })}
          <div className="flex gap-2"><button onClick={save} disabled={busy} data-testid="addr-save" style={shopBtn("#12914A", { flex: 1 })}>{busy ? "…" : "ذخیره‌ی آدرس"}</button><button onClick={() => setDraft(null)} style={shopBtn("#6B6872")}>انصراف</button></div>
        </div>
      ) : (
        list && list.length < 5 && <button onClick={() => { setDraft({}); setMsg(""); }} data-testid="addr-new" style={shopBtn("#D91E2B")}>＋ ثبت آدرس جدید</button>
      )}
      {msg && <div className="text-xs font-bold text-center" style={{ color: "#D91E2B" }}>{msg}</div>}
    </div>
  );
}

function AddressesScreen({ authToken, isGuest, onBack }) {
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10" dir="rtl" style={{ ...SHOP_F, color: "#F3EEE6" }}>
      <button onClick={onBack} className="text-sm rounded-lg px-3 py-1.5 font-bold mb-3" style={{ color: "#0B0B0D", background: "#DAD6CE" }}>{tr("› بازگشت")}</button>
      <h1 className="text-lg font-black mb-1">📍 آدرس‌های من</h1>
      <p className="text-xs leading-6 mb-3" style={{ color: "#CFC9BF" }}>آدرس‌ها را پشتیبانی برای ارسال سفارش می‌بیند.</p>
      {isGuest ? <div className="text-sm leading-7">برای ثبت آدرس، اول وارد حسابت شو.</div> : <AddressBook authToken={authToken} />}
    </div>
  );
}

// کارت سفارش داخل چت پشتیبانی
function ChatOrderCard({ order }) {
  return (
    <div className="rounded-2xl p-3 flex flex-col gap-2" data-testid="order-card" style={{ ...SHOP_F, background: "#fff", color: "#0B0B0D", width: 270, maxWidth: "100%" }}>
      <div className="text-sm font-black">🛒 سفارش از {order.shopName}</div>
      {(order.items || []).map((it, i) => (
        <div key={i} className="flex items-center gap-2">
          {it.img ? <img src={shopImg(it.img)} alt="" style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover", background: "#EEE" }} /> : <div className="flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 10, background: "#EEE" }}>🥊</div>}
          <div className="flex-1 text-xs leading-6"><div className="font-black">{it.name}</div><div style={{ color: "#6B6872" }}>{shopFa(it.qty)} × {shopFa(it.price)} تومان</div></div>
        </div>
      ))}
      <div className="flex justify-between text-sm font-black pt-2" style={{ borderTop: "1px solid #E3E1DC" }}><span>مبلغ کل</span><span style={{ color: "#12914A" }}>{shopFa(order.total)} تومان</span></div>
    </div>
  );
}

// دکمه‌ی آدرس داخل چت: کاربر آدرسش را می‌فرستد، ادمین آدرس‌های ثبت‌شده‌ی کاربر را می‌بیند
function ChatAddressBar({ authToken, isAdmin, chatId, userIdentifier, onSent }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState("");
  useBackStep(open, () => setOpen(false));
  if (isAdmin ? !userIdentifier : !chatId) return null;
  const toggle = async () => {
    const next = !open;
    setOpen(next);
    setMsg("");
    if (next && isAdmin) {
      const r = await storeApi(authToken, "GET", "/addresses/admin/" + encodeURIComponent(userIdentifier));
      if (r.ok) setList(r.addresses); else setMsg(r.error);
    }
  };
  const send = async (a) => {
    const r = await storeApi(authToken, "POST", `/addresses/${a.id}/send`, { chatId });
    if (!r.ok) return setMsg(r.error);
    setOpen(false);
    onSent(r.message);
  };
  return (
    <div className="flex flex-col gap-2" style={SHOP_F}>
      <button onClick={toggle} data-testid="chat-address" className="rounded-xl px-3 py-2 text-xs font-bold" style={{ background: "#17161A", color: "#F3EEE6", border: "1px solid #3a3840" }}>
        {open ? "× بستن" : isAdmin ? "📍 آدرس‌های ثبت‌شده‌ی کاربر" : "📍 ارسال آدرس من"}
      </button>
      {open && (
        <div className="overflow-y-auto" style={{ maxHeight: 280 }}>
          {!isAdmin && <AddressBook authToken={authToken} onPick={send} pickLabel="ارسال در چت" />}
          {isAdmin && list && list.length === 0 && <div className="text-xs text-center py-2" style={{ color: "#CFC9BF" }}>این کاربر آدرسی ثبت نکرده.</div>}
          {isAdmin && (list || []).map((a) => (
            <div key={a.id} className="rounded-xl p-3 mb-2 text-xs leading-6" style={{ background: "#fff", color: "#0B0B0D", userSelect: "text", WebkitUserSelect: "text" }}>
              <b>{a.title || "آدرس"} — {a.receiver}</b><div>{a.address}</div><div dir="ltr">{a.phone} {a.postalCode}</div>
            </div>
          ))}
        </div>
      )}
      {msg && <div className="text-xs text-center" style={{ color: "#FF6B76" }}>{msg}</div>}
    </div>
  );
}

function ProductPage({ product, isAdmin, onBack, onAdd, onBuy, cartTotal, onCart }) {
  const imgs = [product.img1, product.img2].filter(Boolean);
  const [page, setPage] = useState(0);
  const [added, setAdded] = useState(0);
  const price = useCountUp(product.price);
  const onScroll = (e) => setPage(Math.round(Math.abs(e.target.scrollLeft) / e.target.clientWidth));
  const glass = { background: "rgba(255,255,255,.06)", border: "1px solid rgba(243,238,230,.14)" };
  return (
    <ShopSheet title={product.name} onBack={onBack} dark>
      <button onClick={onCart} className="sh-press flex justify-between items-center rounded-2xl px-4 py-3 text-sm font-black shrink-0" style={glass}><span>🛒 سبد خرید</span><span key={added} data-testid="product-cart-total" style={{ color: "#F5C84B", animation: added ? "shBump .5s" : undefined }}>{shopFa(cartTotal)} تومان</span></button>
      <div className="shrink-0 relative">
        <div aria-hidden="true" style={{ position: "absolute", inset: -40, background: "repeating-conic-gradient(rgba(245,200,75,.13) 0 9deg,transparent 9deg 24deg)", borderRadius: "50%", animation: "shRays 28s linear infinite", pointerEvents: "none" }} />
        <div className="relative" style={{ animation: "shCard .7s cubic-bezier(.2,.9,.25,1.2) both" }}>
          <div onScroll={onScroll} data-testid="product-gallery" className="flex overflow-x-auto sh-noscroll" style={{ scrollSnapType: "x mandatory", borderRadius: 26, background: "#fff", border: "2px solid rgba(245,200,75,.55)", boxShadow: "0 18px 40px rgba(217,30,43,.35)" }}>
            {(imgs.length ? imgs : [""]).map((u, i) => (
              <div key={i} className="shrink-0 flex items-center justify-center" style={{ width: "100%", aspectRatio: "1 / 1", scrollSnapAlign: "center" }}>
                {u ? <img src={shopImg(u)} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "contain", animation: "shFloat 4s ease-in-out infinite" }} /> : <span style={{ fontSize: 80 }}>🥊</span>}
              </div>
            ))}
          </div>
        </div>
        {imgs.length > 1 && <div className="relative flex justify-center gap-1.5 mt-3">{imgs.map((_, i) => <span key={i} style={{ width: page === i ? 26 : 8, height: 8, borderRadius: 4, background: page === i ? "#D91E2B" : "rgba(243,238,230,.4)", transition: "width .3s,background .3s" }} />)}</div>}
      </div>
      <div className="relative text-center text-lg font-black leading-8 rounded-2xl px-3 py-2 shrink-0" style={{ ...glass, animation: "shIn .5s .1s both" }}>{product.name}</div>
      <div className="relative overflow-hidden rounded-2xl p-4 text-center shrink-0" style={{ background: "linear-gradient(135deg,#0f3d26,#12914A)", animation: "shIn .5s .18s both", color: "#fff" }}>
        <div className="text-xs font-bold" style={{ opacity: 0.8 }}>قیمت</div>
        <div className="text-2xl font-black" data-testid="product-price">{shopFa(price)} تومان</div>
        <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 60, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.3),transparent)", animation: "shSweep 3.2s infinite" }} />
      </div>
      <button onClick={onBuy} data-testid="buy-now" className="sh-press relative overflow-hidden shrink-0" style={shopBtn("linear-gradient(90deg,#D91E2B,#FF4A57)", { fontSize: 15, padding: 15, animation: "shIn .5s .26s both", boxShadow: "0 10px 26px rgba(217,30,43,.45)" })}>⚡ خرید فوری<span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 60, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.4),transparent)", animation: "shSweep 2.6s infinite" }} /></button>
      <button onClick={() => { onAdd(); setAdded((n) => n + 1); }} data-testid="add-cart" className="sh-press shrink-0" style={shopBtn("transparent", { fontSize: 15, padding: 14, border: "2px solid #F5C84B", color: "#F5C84B", animation: "shIn .5s .34s both" })}>{added ? "✓ اضافه شد — یکی دیگه" : "🛒 افزودن به سبد خرید"}</button>
      <div className="rounded-2xl p-4 shrink-0" style={{ ...glass, animation: "shIn .5s .42s both" }}>
        <div className="text-sm font-black mb-2" style={{ color: "#F5C84B" }}>مشخصات محصول</div>
        <div className="text-sm leading-8" style={{ whiteSpace: "pre-wrap" }}>{product.specs || "مشخصاتی ثبت نشده."}</div>
      </div>
    </ShopSheet>
  );
}

// فرم ادمین برای ساخت/ویرایش محصول و دو عکس آن
function ProductEditor({ shopId, authToken, categoryId, product, onCatalog, onBack }) {
  const [id, setId] = useState(product?.id || "");
  const [d, setD] = useState({ name: product?.name || "", price: product?.price || "", specs: product?.specs || "", active: product ? product.active : true });
  const [imgs, setImgs] = useState([product?.img1 || "", product?.img2 || ""]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const apply = (r, pid) => {
    if (!r.ok) { setMsg(r.error); return false; }
    onCatalog(r);
    const p = r.products.find((x) => x.id === pid);
    if (p) setImgs([p.img1, p.img2]);
    return true;
  };
  const save = async () => {
    setBusy(true);
    const r = await storeApi(authToken, id ? "PUT" : "POST", `/shops/${shopId}/products${id ? "/" + id : ""}`, { ...d, categoryId });
    const pid = id || r.productId;
    if (apply(r, pid)) { setId(pid); setMsg("ذخیره شد ✓"); }
    setBusy(false);
  };
  const upload = async (slot, e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setBusy(true); setMsg("");
    const fd = new FormData(); fd.append("image", await shrinkImage(f, 1200), "product.jpg");
    if (apply(await storeApi(authToken, "POST", `/shops/${shopId}/products/${id}/image/${slot}`, fd), id)) setMsg("عکس ذخیره شد ✓");
    setBusy(false);
  };
  return (
    <ShopSheet title={id ? "ویرایش محصول" : "محصول جدید"} onBack={onBack} z={70}>
      <input style={shopInp} data-testid="p-name" placeholder="اسم محصول" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      <input style={shopInp} data-testid="p-price" placeholder="قیمت (تومان)" inputMode="numeric" value={d.price} onChange={(e) => setD({ ...d, price: e.target.value })} />
      <textarea style={{ ...shopInp, minHeight: 130 }} data-testid="p-specs" placeholder="مشخصات محصول: جنس، سایز، رنگ، وزن..." value={d.specs} onChange={(e) => setD({ ...d, specs: e.target.value })} />
      <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /> نمایش برای کاربران</label>
      <button onClick={save} disabled={busy} data-testid="p-save" className="shrink-0" style={shopBtn("#12914A")}>{busy ? "…" : "ذخیره"}</button>
      {msg && <div className="text-xs font-bold text-center" style={{ color: msg.includes("✓") ? "#12914A" : "#D91E2B" }}>{msg}</div>}
      {!id ? <div className="text-xs text-center" style={{ color: "#6B6872" }}>بعد از ذخیره، دو عکس محصول را اضافه کن.</div> : (
        <div className="grid grid-cols-2 gap-3">
          {[1, 2].map((slot) => (
            <div key={slot} className="rounded-2xl p-2 flex flex-col gap-2" style={{ background: "#fff", border: "1px solid #E3E1DC" }}>
              <div className="flex items-center justify-center overflow-hidden" style={{ aspectRatio: "1 / 1", borderRadius: 12, background: "#EEE" }}>{imgs[slot - 1] ? <img src={shopImg(imgs[slot - 1])} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span className="text-xs">عکس {shopFa(slot)}</span>}</div>
              <label style={shopBtn("#0B0B0D", { textAlign: "center", padding: 8 })}>📷 انتخاب<input type="file" accept="image/*" className="hidden" data-testid={"p-img" + slot} onChange={(e) => upload(slot, e)} /></label>
              {imgs[slot - 1] && <button onClick={async () => apply(await storeApi(authToken, "DELETE", `/shops/${shopId}/products/${id}/image/${slot}`), id)} style={shopBtn("#D91E2B", { padding: 8 })}>حذف عکس</button>}
            </div>
          ))}
        </div>
      )}
      {id && <button onClick={async () => { if (window.confirm("این محصول حذف بشه؟") && apply(await storeApi(authToken, "DELETE", `/shops/${shopId}/products/${id}`))) onBack(); }} className="shrink-0" style={shopBtn("#D91E2B")}>🗑 حذف محصول</button>}
    </ShopSheet>
  );
}

// سبد بالای صفحه + ردیف‌های افقی دسته‌ها. حالت سبد برای هر حساب و هر فروشگاه جدا روی گوشی نگه داشته می‌شه
function useShopStore({ shop, isAdmin, authToken, accountId, edit, onOpenChat }) {
  const [cat, setCat] = useState(null);
  const [cart, setCart] = useState({}); // productId -> qty
  const [view, setView] = useState(null); // {type:"product"|"cart"|"buy"|"edit", ...}
  const [note, setNote] = useState("");
  const [addressId, setAddressId] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [newCat, setNewCat] = useState("");
  const shopId = shop?.id;
  const cartKey = accountKey(accountId || "anon", "cart-" + shopId);
  useBackStep(Boolean(view), () => setView(null));
  useEffect(() => {
    setCat(null); setCart({}); setView(null); setMsg(""); setNote(""); setAddressId("");
    if (!shopId) return undefined;
    let alive = true;
    AppStorage.get(cartKey).then((v) => { try { if (alive && v) setCart(JSON.parse(v)); } catch {} });
    storeApi(authToken, "GET", `/shops/${shopId}/catalog`).then((r) => { if (!alive) return; if (r.ok) setCat(r); else { setCat({ categories: [], products: [] }); setMsg(r.error); } });
    return () => { alive = false; };
  }, [shopId]);

  const products = cat?.products || [];
  const save = (next) => { setCart(next); AppStorage.set(cartKey, JSON.stringify(next)); };
  const setQty = (id, qty) => { const next = { ...cart }; if (qty > 0) next[id] = Math.min(20, qty); else delete next[id]; save(next); };
  // کالاهای حذف یا غیرفعال‌شده خودبه‌خود از سبد کنار می‌رن
  const lines = Object.keys(cart).map((id) => ({ p: products.find((x) => x.id === id && x.active), qty: cart[id] })).filter((l) => l.p);
  const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const apply = (r) => { if (r.ok) { setCat(r); setMsg(""); } else setMsg(r.error); return r.ok; };

  const order = async (items, fromCart) => {
    setBusy(true); setMsg("");
    const r = await storeApi(authToken, "POST", `/shops/${shopId}/order`, { items, note: note.trim(), addressId: addressId || undefined });
    setBusy(false);
    if (!r.ok) { setMsg(r.error); return; }
    if (fromCart) save({});
    setNote("");
    setView(null);
    if (isAdmin) window.alert("سفارش آزمایشی ثبت شد و در پیام‌های پشتیبانی قرار گرفت ✓");
    else onOpenChat(r.chatId);
  };

  const checkout = (items, fromCart, sum) => (
    <>
      <div className="flex justify-between rounded-2xl p-4 text-base font-black shrink-0" style={{ background: "#0B0B0D", color: "#fff" }}><span>مبلغ کل</span><span data-testid="checkout-total">{shopFa(sum)} تومان</span></div>
      <textarea className="shrink-0" style={{ ...shopInp, minHeight: 80 }} data-testid="order-note" placeholder="پیام تو برای پشتیبانی (سایز، رنگ...)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="text-sm font-black">📍 آدرس ارسال</div>
      <div className="shrink-0"><AddressBook authToken={authToken} selectedId={addressId} onPick={(a) => setAddressId(a.id)} onList={(l) => setAddressId((cur) => (l.some((a) => a.id === cur) ? cur : l[0]?.id || ""))} /></div>
      {msg && <div className="text-xs font-bold text-center" style={{ color: "#D91E2B" }}>{msg}</div>}
      <button onClick={() => order(items, fromCart)} disabled={busy || !items.length} data-testid="order-submit" className="shrink-0" style={shopBtn("#12914A", { fontSize: 15, padding: 14, opacity: busy || !items.length ? 0.5 : 1 })}>{busy ? "…" : "✓ ثبت نهایی خرید"}</button>
      <div className="text-[11px] leading-6 text-center shrink-0" style={{ color: "#6B6872" }}>سفارش برای پشتیبانی ارسال می‌شه و پرداخت و ارسال را داخل همان گفتگو هماهنگ می‌کنی.</div>
    </>
  );

  const bar = (
    <button onClick={() => { setMsg(""); setView({ type: "cart" }); }} data-testid="cart-bar" className="shrink-0 flex items-center justify-between px-4 py-3 text-sm font-black" style={{ ...SHOP_F, background: "linear-gradient(90deg,#0B0B0D,#24121a,#0B0B0D)", color: "#fff", borderBottom: "2px solid #D91E2B", animation: "shDrop .45s ease-out both" }}>
      <span>🛒 سبد خرید {count > 0 && <span key={count} className="inline-block rounded-full px-2 py-0.5 text-xs" style={{ background: "#D91E2B", animation: "shBump .5s" }}>{shopFa(count)}</span>}</span>
      <span data-testid="cart-total" style={{ color: "#F5C84B" }}>{shopFa(total)} تومان</span>
    </button>
  );

  const rows = (
    <div className="flex flex-col gap-6">
      {cat === null && <div className="text-center text-sm py-4">در حال بارگذاری محصولات…</div>}
      {(cat?.categories || []).map((c) => {
        const items = products.filter((p) => p.categoryId === c.id);
        return (
          <ShopReveal key={c.id} data-testid="shop-row" data-cat={c.id}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-black flex items-center gap-2 flex-1"><span style={{ width: 6, height: 22, borderRadius: 3, background: "linear-gradient(#F5C84B,#D91E2B)" }} />{c.title}<span aria-hidden="true" className="flex-1" style={{ height: 2, background: "linear-gradient(to left,#D91E2B,transparent)", transformOrigin: "right", animation: "shLine 1s .2s both" }} /></h2>
              {isAdmin && edit && (
                <div className="flex gap-1">
                  <button onClick={async () => apply(await storeApi(authToken, "PUT", `/shops/${shopId}/categories/${c.id}`, { dir: -1 }))} style={shopBtn("#2c2a33", { padding: "4px 9px" })}>▲</button>
                  <button onClick={async () => apply(await storeApi(authToken, "PUT", `/shops/${shopId}/categories/${c.id}`, { dir: 1 }))} style={shopBtn("#2c2a33", { padding: "4px 9px" })}>▼</button>
                  <button onClick={async () => { const t = window.prompt("اسم جدید دسته", c.title); if (t) apply(await storeApi(authToken, "PUT", `/shops/${shopId}/categories/${c.id}`, { title: t })); }} style={shopBtn("#2c2a33", { padding: "4px 9px" })}>✎</button>
                  <button onClick={async () => { if (window.confirm(`دسته‌ی «${c.title}» و همه‌ی محصولاتش حذف بشه؟`)) apply(await storeApi(authToken, "DELETE", `/shops/${shopId}/categories/${c.id}`)); }} style={shopBtn("#D91E2B", { padding: "4px 9px" })}>🗑</button>
                </div>
              )}
            </div>
            <div className="flex gap-3 overflow-x-auto pt-1 pb-3 sh-noscroll" style={{ scrollSnapType: "x mandatory" }}>
              {items.map((p, i) => (
                <div key={p.id} className="shrink-0 relative sh-card" style={{ width: 154, scrollSnapAlign: "start", animationDelay: `${Math.min(i, 5) * 0.09}s` }}>
                  <button onClick={() => setView({ type: "product", id: p.id })} data-testid="product-tile" className="sh-press block w-full" style={{ opacity: p.active ? 1 : 0.5 }}>
                    <div className="relative flex items-center justify-center overflow-hidden" style={{ width: 154, height: 154, borderRadius: 22, background: "#fff", border: "1.5px solid rgba(245,200,75,.5)", boxShadow: "0 10px 24px rgba(0,0,0,.45)" }}>
                      {p.img1 || p.img2 ? <img src={shopImg(p.img1 || p.img2)} alt={p.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 44 }}>🥊</span>}
                      <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 45, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent)", animation: `shSweep 4.5s ${i * 0.35}s infinite` }} />
                    </div>
                    <div data-testid="product-name" className="mt-2 flex items-center justify-center text-center text-xs font-black leading-5 rounded-xl px-2 py-1.5" style={{ minHeight: 52, background: "linear-gradient(135deg,#2a1419,#17161A)", border: "1px solid rgba(217,30,43,.75)", color: "#F3EEE6" }}><span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.name}</span></div>
                  </button>
                  {isAdmin && edit && <button onClick={() => setView({ type: "edit", id: p.id, categoryId: c.id })} className="absolute" style={shopBtn("#0B0B0D", { top: 6, left: 6, padding: "4px 9px" })}>✎</button>}
                </div>
              ))}
              {isAdmin && edit && <button onClick={() => setView({ type: "edit", categoryId: c.id })} data-testid="product-add" className="shrink-0 text-sm font-black" style={{ width: 154, height: 154, borderRadius: 22, border: "2px dashed #F5C84B", background: "rgba(255,255,255,.06)", color: "#F5C84B" }}>＋ محصول</button>}
              {!items.length && !(isAdmin && edit) && <div className="flex items-center justify-center gap-2 text-xs" style={{ width: "100%", height: 74, borderRadius: 18, background: "rgba(255,255,255,.05)", border: "1px dashed rgba(243,238,230,.25)", color: "#CFC9BF" }}><span style={{ display: "inline-block", fontSize: 22, animation: "shFloat 2.4s ease-in-out infinite" }}>🥊</span>به‌زودی…</div>}
            </div>
          </ShopReveal>
        );
      })}
      {isAdmin && edit && cat && (
        <div className="flex gap-2">
          <input style={shopInp} data-testid="cat-name" placeholder="اسم دسته‌ی جدید" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <button onClick={async () => { if (newCat.trim() && apply(await storeApi(authToken, "POST", `/shops/${shopId}/categories`, { title: newCat }))) setNewCat(""); }} data-testid="cat-add" style={shopBtn("#D91E2B", { whiteSpace: "nowrap" })}>＋ دسته</button>
        </div>
      )}
      {msg && !view && <div className="text-xs font-bold text-center" style={{ color: "#D91E2B" }}>{msg}</div>}
    </div>
  );

  const current = view?.id ? products.find((p) => p.id === view.id) : null;
  let overlay = null;
  if (view?.type === "product" && current) {
    overlay = <ProductPage product={current} isAdmin={isAdmin} cartTotal={total} onCart={() => setView({ type: "cart" })} onBack={() => setView(null)} onAdd={() => setQty(current.id, (cart[current.id] || 0) + 1)} onBuy={() => { setMsg(""); setView({ type: "buy", id: current.id }); }} />;
  } else if (view?.type === "buy" && current) {
    overlay = (
      <ShopSheet title="خرید فوری" onBack={() => setView({ type: "product", id: current.id })}>
        <div className="rounded-2xl p-3 text-sm font-black" style={{ background: "#fff" }}>{current.name} × ۱</div>
        {checkout([{ productId: current.id, qty: 1 }], false, current.price)}
      </ShopSheet>
    );
  } else if (view?.type === "cart") {
    overlay = (
      <ShopSheet title="سبد خرید" onBack={() => setView(null)}>
        {!lines.length && <div className="text-center text-sm py-6">سبدت خالیه.</div>}
        {lines.map(({ p, qty }) => (
          <div key={p.id} data-testid="cart-line" className="flex items-center gap-3 rounded-2xl p-2 shrink-0" style={{ background: "#fff", border: "1px solid #E3E1DC" }}>
            {p.img1 || p.img2 ? <img src={shopImg(p.img1 || p.img2)} alt="" style={{ width: 60, height: 60, borderRadius: 12, objectFit: "cover" }} /> : <span style={{ fontSize: 36 }}>🥊</span>}
            <div className="flex-1 text-xs leading-6"><div className="font-black">{p.name}</div><div style={{ color: "#12914A" }}>{shopFa(p.price * qty)} تومان</div></div>
            <button onClick={() => setQty(p.id, qty + 1)} data-testid="qty-plus" style={shopBtn("#0B0B0D", { padding: "5px 11px" })}>＋</button>
            <b className="text-sm">{shopFa(qty)}</b>
            <button onClick={() => setQty(p.id, qty - 1)} data-testid="qty-minus" style={shopBtn("#6B6872", { padding: "5px 11px" })}>−</button>
          </div>
        ))}
        {lines.length > 0 && checkout(lines.map((l) => ({ productId: l.p.id, qty: l.qty })), true, total)}
      </ShopSheet>
    );
  } else if (view?.type === "edit") {
    overlay = <ProductEditor shopId={shopId} authToken={authToken} categoryId={view.categoryId} product={current} onCatalog={(r) => setCat(r)} onBack={() => setView(null)} />;
  }
  return { bar, rows, overlay, categories: cat?.categories || [] };
}

const SHOP_CSS = "@keyframes shIn{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}@keyframes shSpin{to{transform:rotate(360deg)}}@keyframes shShine{0%{transform:translateX(-130%) skewX(-20deg)}100%{transform:translateX(260%) skewX(-20deg)}}@keyframes shFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}@keyframes shZoom{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}"
  + "@keyframes shKen{from{transform:scale(1.04)}to{transform:scale(1.18) translateY(-6px)}}@keyframes shEmber{0%{transform:translateY(0) scale(1);opacity:0}15%{opacity:.9}100%{transform:translateY(-190px) scale(.3);opacity:0}}@keyframes shPulse{0%,100%{opacity:.35;transform:scale(1)}50%{opacity:.8;transform:scale(1.14)}}"
  + "@keyframes shLine{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes shCard{from{opacity:0;transform:translateY(34px) scale(.86)}to{opacity:1;transform:none}}@keyframes shSweep{0%,62%{transform:translateX(-160%) skewX(-20deg)}100%{transform:translateX(320%) skewX(-20deg)}}@keyframes shRays{to{transform:rotate(360deg)}}@keyframes shSlide{from{opacity:0;transform:translateX(-36px)}to{opacity:1;transform:none}}@keyframes shBump{0%{transform:scale(1)}35%{transform:scale(1.45)}65%{transform:scale(.9)}100%{transform:scale(1)}}@keyframes shDrop{from{opacity:0;transform:translateY(-100%)}to{opacity:1;transform:none}}"
  + ".sh-reveal{opacity:0;transform:translateY(30px);transition:opacity .6s ease,transform .6s cubic-bezier(.2,.8,.2,1)}.sh-reveal.sh-on{opacity:1;transform:none}.sh-card{animation:shCard .65s cubic-bezier(.2,.9,.25,1.25) both;animation-play-state:paused}.sh-on .sh-card{animation-play-state:running}.sh-press{transition:transform .18s}.sh-press:active{transform:scale(.94)}.sh-noscroll::-webkit-scrollbar{display:none}"
  + "@media (prefers-reduced-motion: reduce){.sh-fx *{animation-duration:.01s!important;animation-iteration-count:1!important;animation-delay:0s!important;transition:none!important}}";

// هر بخش وقتی به دید کاربر می‌رسه ظاهر می‌شه؛ اگه گوشی IntersectionObserver نداشت، از اول دیده می‌شه
function ShopReveal({ children, ...rest }) {
  const ref = useRef(null);
  const [on, setOn] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (on || !ref.current) return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { threshold: 0.08 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on]);
  return <section ref={ref} className={"sh-reveal" + (on ? " sh-on" : "")} {...rest}>{children}</section>;
}

// شمارش متحرک قیمت در صفحه‌ی محصول
function useCountUp(target) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0, start = 0;
    const step = (t) => {
      if (!start) start = t;
      const k = Math.min(1, (t - start) / 700);
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}
function ShopsScreen({ onBack, isAdmin, authToken, accountId, onSupport, onOpenChat, onEnabledChange }) {
  const [shops, setShops] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [selId, setSelId] = useState(null);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [light, setLight] = useState(-1);
  const [delAsk, setDelAsk] = useState(false);
  const [newName, setNewName] = useState("");
  const fileRef = useRef(null), kindRef = useRef("");
  const sel = shops && shops.find((s) => s.id === selId);
  const store = useShopStore({ shop: sel, isAdmin, authToken, accountId, edit, onOpenChat });
  useBackStep(light >= 0, () => setLight(-1));
  useBackStep(edit, () => setEdit(false));
  useBackStep(Boolean(sel), () => { setSelId(null); setEdit(false); });
  useEffect(() => { shopsApi(authToken, "GET", "").then((r) => { if (r?.ok) { setShops(r.shops); setEnabled(r.enabled); } else setShops([]); }); }, []);
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const abs = (u) => (u ? toAbsoluteVideoUrl(u) : "");
  const apply = (r, okMsg) => { if (r?.ok) { if (r.shops) setShops(r.shops); if (okMsg) setMsg(okMsg); } else setMsg(r?.error || "خطا"); setBusy(""); };
  const toggleEnabled = async () => { setBusy("on"); const r = await shopsApi(authToken, "PUT", "/settings", { enabled: !enabled }); if (r?.ok) { setEnabled(r.enabled); onEnabledChange && onEnabledChange(r.enabled); } setBusy(""); };
  const addShop = async () => { if (!newName.trim()) return; setBusy("add"); const r = await shopsApi(authToken, "POST", "", { name: newName.trim() }); apply(r); if (r?.ok) { setNewName(""); setSelId(r.shop.id); setDraft(r.shop); setEdit(true); } };
  const save = async () => { setBusy("save"); const r = await shopsApi(authToken, "PUT", "/" + sel.id, { name: draft.name, desc: draft.desc, linkLabel: draft.linkLabel, linkUrl: draft.linkUrl, active: draft.active }); apply(r, "ذخیره شد ✓"); if (r?.ok) setDraft(r.shop); };
  const pick = (kind) => { kindRef.current = kind; fileRef.current && fileRef.current.click(); };
  const onFiles = async (e) => {
    const files = Array.from(e.target.files || []); e.target.value = "";
    const kind = kindRef.current; let r = null;
    setBusy("img");
    for (const f of files.slice(0, kind === "photo" ? 10 - (sel.photos || []).length : 1)) {
      const fd = new FormData(); fd.append("image", await shrinkImage(f, kind === "photo" ? 1400 : 900), "shop.jpg");
      r = await shopsApi(authToken, "POST", `/${sel.id}/image?kind=${kind}`, fd);
      if (!r?.ok) break; setShops(r.shops);
    }
    apply(r, r?.ok ? "عکس ذخیره شد ✓" : "");
  };
  const delImg = async (kind, pid) => { setBusy("img"); apply(await shopsApi(authToken, "DELETE", `/${sel.id}/image?kind=${kind}${pid ? "&pid=" + pid : ""}`), ""); };
  const move = async (id, dir) => apply(await shopsApi(authToken, "PUT", `/${id}/move`, { dir }), "");
  const del = async () => { setBusy("del"); const r = await shopsApi(authToken, "DELETE", "/" + sel.id); apply(r); if (r?.ok) { setSelId(null); setEdit(false); setDelAsk(false); } };
  const openLink = (u) => { try { window.open(u, "_blank", "noopener,noreferrer"); } catch {} };
  const hidden = <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={onFiles} />;
  const inp = { ...F, width: "100%", borderRadius: 12, border: "1px solid #D5D3CE", padding: "10px 12px", fontSize: 14, background: "#fff", color: "#0B0B0D", outline: "none" };
  const ab = { ...F, borderRadius: 10, padding: "8px 12px", fontSize: 12, fontWeight: 800, background: "#0B0B0D", color: "#fff" };

  // ---------- صفحه‌ی یک فروشگاه ----------
  if (sel) {
    const photos = sel.photos || [];
    const icon = /اینستا|insta/i.test(sel.linkLabel + sel.linkUrl) ? "📸" : "🌐";
    return (
      <div className="flex-1 relative overflow-hidden sh-fx" dir={APP_DIR} style={{ ...F, background: "radial-gradient(120% 60% at 50% 0%,#33101a 0%,#131116 50%,#0B0B0D 100%)", color: "#F3EEE6" }}>
        <style>{SHOP_CSS}</style>
        {hidden}
        <div className="absolute inset-0 flex flex-col">
        {store.bar}
        <div className="flex-1 overflow-y-auto overflow-x-hidden pb-10">
          <div className="relative" style={{ height: 210, overflow: "hidden", background: "linear-gradient(135deg,#D91E2B,#3a0d12)" }}>
            {sel.cover && <img src={abs(sel.cover)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(5px) brightness(.55)", animation: "shKen 14s ease-in-out infinite alternate" }} />}
            <div className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(11,11,13,0) 35%,#230d16 100%)" }} />
            {Array.from({ length: 14 }, (_, i) => <span key={i} aria-hidden="true" style={{ position: "absolute", bottom: -6, left: `${(i * 37) % 100}%`, width: 3 + (i % 3) * 2, height: 3 + (i % 3) * 2, borderRadius: "50%", background: i % 2 ? "#F5C84B" : "#FF4A57", boxShadow: "0 0 8px currentColor", opacity: 0, animation: `shEmber ${3 + (i % 5) * 0.7}s ${(i % 7) * 0.45}s ease-in infinite` }} />)}
            <button onClick={() => { setSelId(null); setEdit(false); }} className="absolute rounded-lg px-3 py-1.5 text-sm font-bold" style={{ top: 12, right: 14, background: "#DAD6CE", color: "#0B0B0D" }}>{tr("› بازگشت")}</button>
            {isAdmin && <button onClick={() => { setDraft(sel); setEdit(!edit); setMsg(""); }} className="absolute" style={{ ...ab, top: 12, left: 14 }}>{edit ? "× بستن ویرایش" : "✎ ویرایش"}</button>}
          </div>
          <div className="relative flex flex-col items-center" style={{ marginTop: -78, animation: "shIn .6s both" }}>
            <div className="relative" style={{ width: 138, height: 138 }}>
              <div aria-hidden="true" style={{ position: "absolute", inset: -14, borderRadius: "50%", background: "radial-gradient(circle,rgba(217,30,43,.75),transparent 70%)", animation: "shPulse 2.4s ease-in-out infinite" }} />
              <div aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "conic-gradient(#D91E2B,#F5C84B,#4DA3FF,#D91E2B)", animation: "shSpin 6s linear infinite" }} />
              <div className="absolute flex items-center justify-center overflow-hidden" style={{ inset: 5, borderRadius: "50%", background: "#fff", border: "4px solid #fff" }}>
                {sel.logo ? <img src={abs(sel.logo)} alt={sel.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 46 }}>🏪</span>}
              </div>
              {isAdmin && edit && <button onClick={() => pick("logo")} className="absolute" style={{ ...ab, bottom: -6, left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}>{busy === "img" ? "…" : "📷 لوگو"}</button>}
            </div>
            <h1 className="text-xl font-black mt-3 text-center px-6" style={{ animation: "shIn .6s .15s both" }}>{sel.name}</h1>
            <div className="flex items-center gap-1.5 mt-1 rounded-full px-3 py-1 text-[11px] font-black" style={{ background: "rgba(18,145,74,.18)", color: "#5EE59A", border: "1px solid rgba(94,229,154,.4)", animation: "shIn .6s .25s both" }}>✓ فروشگاه معتبر همکار آکادمی ناصری{!sel.active && " • غیرفعال"}</div>
          </div>
          <div className="px-5 mt-5 flex flex-col gap-4">
            {store.categories.length > 0 && (
              <div className="flex gap-2 overflow-x-auto sh-noscroll pb-1">
                {store.categories.map((c, i) => <button key={c.id} onClick={(e) => e.currentTarget.closest(".sh-fx").querySelector(`[data-cat="${c.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })} className="sh-press shrink-0 rounded-full px-4 py-2 text-xs font-black" style={{ ...F, background: "rgba(255,255,255,.08)", border: "1px solid rgba(245,200,75,.4)", color: "#F3EEE6", animation: `shSlide .45s ${i * 0.07}s both` }}>{c.title}</button>)}
              </div>
            )}
            {store.rows}
            {sel.desc && <div className="rounded-2xl p-4 text-sm leading-8" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(243,238,230,.14)", whiteSpace: "pre-wrap", animation: "shIn .6s .1s both" }}>{sel.desc}</div>}
            {photos.length > 0 && (
              <div style={{ animation: "shIn .6s .2s both" }}>
                <div className="text-sm font-black mb-2">تصاویر فروشگاه</div>
                <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollSnapType: "x mandatory" }}>
                  {photos.map((p, i) => (
                    <div key={p.id} className="relative shrink-0" style={{ scrollSnapAlign: "start" }}>
                      <button onClick={() => setLight(i)} className="block overflow-hidden" style={{ width: 210, height: 210, borderRadius: 20, border: "1px solid #E3E1DC", background: "#EEE" }}><img src={abs(p.url)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /></button>
                      {isAdmin && edit && <button onClick={() => delImg("photo", p.id)} className="absolute rounded-full" style={{ top: 8, left: 8, width: 30, height: 30, background: "#D91E2B", color: "#fff", fontWeight: 900 }}>×</button>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {sel.linkUrl ? (
              <button onClick={() => openLink(sel.linkUrl)} data-testid="shop-link" className="relative overflow-hidden rounded-2xl py-4 text-base font-black flex items-center justify-center gap-2" style={{ background: "linear-gradient(90deg,#D91E2B,#FF4A57)", color: "#fff", animation: "shIn .6s .3s both" }}>
                <span style={{ fontSize: 20 }}>{icon}</span>{sel.linkLabel ? `رفتن به ${sel.linkLabel}` : "مشاهده‌ی فروشگاه"} <span>‹</span>
                <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, width: 60, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.4),transparent)", animation: "shShine 2.6s infinite" }} />
              </button>
            ) : null}
            <div className="text-[11px] leading-6 text-center" style={{ color: "#9C97A3" }}>اطلاعات این صفحه را خود فروشگاه ارائه کرده است؛ پیش از خرید، کیفیت و اصالت کالا را هم بررسی کن.</div>
            {isAdmin && edit && (
              <div className="rounded-2xl p-4 flex flex-col gap-2.5" style={{ background: "#fff", border: "2px solid #0B0B0D", color: "#0B0B0D" }}>
                <div className="text-sm font-black">ویرایش فروشگاه (فقط ادمین)</div>
                <input style={inp} placeholder="اسم فروشگاه" value={draft.name || ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <textarea style={{ ...inp, minHeight: 130 }} placeholder="مشخصات فروشگاه: آدرس، شماره، تجهیزات، ضمانت..." value={draft.desc || ""} onChange={(e) => setDraft({ ...draft, desc: e.target.value })} />
                <input style={inp} placeholder="نوشته‌ی دکمه (مثلاً اینستاگرام فروشگاه)" value={draft.linkLabel || ""} onChange={(e) => setDraft({ ...draft, linkLabel: e.target.value })} />
                <input style={{ ...inp, direction: "ltr", textAlign: "left" }} placeholder="لینک اینستاگرام یا سایت (یا @آیدی)" value={draft.linkUrl || ""} onChange={(e) => setDraft({ ...draft, linkUrl: e.target.value })} />
                <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={draft.active !== false} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> فعال (نمایش برای کاربران)</label>
                <div className="flex gap-2 flex-wrap"><button onClick={save} data-testid="shop-save" style={{ ...ab, background: "#12914A" }}>{busy === "save" ? "…" : "ذخیره"}</button><button onClick={() => pick("cover")} style={ab}>🖼 عکس مربع لیست (۹۰۰×۹۰۰)</button><button onClick={() => pick("photo")} disabled={photos.length >= 10} style={{ ...ab, opacity: photos.length >= 10 ? 0.4 : 1 }}>＋ عکس فروشگاه ۹۰۰×۹۰۰ ({photos.length}/10)</button></div>
                {sel.cover && <div className="flex items-center gap-2 text-xs"><img src={abs(sel.cover)} alt="" style={{ width: 54, height: 54, borderRadius: 10, objectFit: "cover" }} /><button onClick={() => delImg("cover")} style={{ ...ab, background: "#D91E2B" }}>حذف عکس لیست</button>{sel.logo && <button onClick={() => delImg("logo")} style={{ ...ab, background: "#D91E2B" }}>حذف لوگو</button>}</div>}
                {delAsk ? <div className="flex gap-2 items-center"><span className="text-xs font-bold">حذف همیشگی؟</span><button onClick={del} data-testid="shop-del-ok" style={{ ...ab, background: "#D91E2B" }}>بله</button><button onClick={() => setDelAsk(false)} style={ab}>نه</button></div> : <button onClick={() => setDelAsk(true)} style={{ ...ab, background: "#fff", color: "#D91E2B", border: "1px solid #D91E2B" }}>🗑 حذف فروشگاه</button>}
                {msg && <div className="text-xs font-bold" style={{ color: msg.includes("✓") ? "#12914A" : "#D91E2B" }}>{msg}</div>}
              </div>
            )}
          </div>
        </div>
        </div>
        {store.overlay}
        {light >= 0 && photos[light] && (
          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 50, background: "rgba(0,0,0,.92)", animation: "shZoom .25s both" }} onClick={() => setLight(-1)}>
            <img src={abs(photos[light].url)} alt="" style={{ maxWidth: "94%", maxHeight: "82%", borderRadius: 14, animation: "shZoom .3s both" }} />
            <button onClick={(e) => { e.stopPropagation(); setLight((light + 1) % photos.length); }} className="absolute rounded-full" style={{ left: 10, top: "50%", width: 42, height: 42, background: "rgba(255,255,255,.2)", color: "#fff", fontSize: 22 }}>‹</button>
            <button onClick={(e) => { e.stopPropagation(); setLight((light - 1 + photos.length) % photos.length); }} className="absolute rounded-full" style={{ right: 10, top: "50%", width: 42, height: 42, background: "rgba(255,255,255,.2)", color: "#fff", fontSize: 22 }}>›</button>
            <div className="absolute text-xs font-bold" style={{ bottom: 22, color: "#fff" }} dir="ltr">{light + 1} / {photos.length}</div>
          </div>
        )}
      </div>
    );
  }
  // ---------- لیست فروشگاه‌ها ----------
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10" dir={APP_DIR} style={{ ...F, color: "#F3EEE6" }}>
      <style>{SHOP_CSS}</style>
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="text-sm rounded-lg px-3 py-1.5 font-bold" style={{ color: "#0B0B0D", background: "#DAD6CE" }}>{tr("› بازگشت")}</button>
      </div>
      <div className="relative rounded-3xl p-4 mb-4 overflow-hidden" style={{ background: "linear-gradient(135deg,rgba(58,13,18,.92),rgba(23,22,26,.92))", border: "1px solid #D91E2B", animation: "shIn .5s both" }}>
        <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, width: 70, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.14),transparent)", animation: "shShine 4s infinite" }} />
        <div className="flex items-center gap-3 relative"><span style={{ fontSize: 34, animation: "shFloat 3s ease-in-out infinite" }}>🏪</span><div><h1 className="text-lg font-black">فروشگاه‌های معتبر ورزشی</h1><div className="text-xs leading-6" style={{ color: "#CFC9BF" }}>فروشگاه‌های همکار آکادمی ناصری؛ تجهیزات اصل برای تمرین و مسابقه</div></div></div>
      </div>
      {isAdmin && (
        <div className="rounded-2xl p-3 mb-4 flex flex-col gap-2.5" style={{ background: "rgba(23,22,26,.92)", border: "1px dashed #F3EEE6" }}>
          <div className="flex items-center justify-between"><span className="text-sm font-black">نمایش این بخش در منوی کاربران</span><button onClick={toggleEnabled} role="switch" aria-checked={enabled} data-testid="shops-toggle" style={{ width: 52, height: 30, borderRadius: 15, background: enabled ? "#12914A" : "#55535a", position: "relative", transition: "background .2s" }}><span style={{ position: "absolute", top: 3, left: enabled ? 25 : 3, width: 24, height: 24, borderRadius: 12, background: "#fff", transition: "left .2s" }} /></button></div>
          <div className="flex gap-2"><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="اسم فروشگاه جدید" className="flex-1 rounded-xl px-3 py-2 text-sm" style={{ ...F, background: "#0B0B0D", color: "#F3EEE6", border: "1px solid #3a3840", outline: "none" }} /><button onClick={addShop} data-testid="shop-add" className="rounded-xl px-4 text-sm font-black" style={{ background: "#D91E2B", color: "#fff" }}>{busy === "add" ? "…" : "＋ افزودن"}</button></div>
          {msg && <div className="text-xs font-bold" style={{ color: "#F5C84B" }}>{msg}</div>}
        </div>
      )}
      {shops === null && <div className="text-center py-10 text-sm" style={{ color: "#CFC9BF" }}>در حال بارگذاری…</div>}
      {shops && shops.length === 0 && <div className="rounded-2xl p-6 text-center text-sm leading-7" style={{ background: "rgba(23,22,26,.9)", border: "1px solid #3a3840" }}>🏪<br />به‌زودی فروشگاه‌های معتبر همکار این‌جا معرفی می‌شن.</div>}
      <div className="grid grid-cols-2 gap-3">
        {(shops || []).map((s, i) => (
          <div key={s.id} className="relative" style={{ animation: `shIn .55s ${0.07 * i}s both` }}>
            <button onClick={() => { setSelId(s.id); setDraft(s); setMsg(""); }} data-testid={"shop-" + i} className="block w-full text-start active:scale-[0.97] transition-transform">
              <div className="relative overflow-hidden" style={{ aspectRatio: "1 / 1", borderRadius: 22, background: "#1d1b20", border: "1.5px solid rgba(243,238,230,.55)", opacity: s.active ? 1 : 0.55 }}>
                {s.cover ? <img src={abs(s.cover)} alt={s.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div className="flex items-center justify-center h-full" style={{ fontSize: 46 }}>🏪</div>}
                <div className="absolute inset-x-0 bottom-0 px-3 pt-8 pb-2.5" style={{ background: "linear-gradient(180deg,transparent,rgba(0,0,0,.88))" }}><div className="text-sm font-black leading-6">{s.name}</div></div>
                <span className="absolute rounded-full px-2 py-0.5 text-[10px] font-black" style={{ top: 8, right: 8, background: "#12914A", color: "#fff" }}>✓ معتبر</span>
                {!s.active && <span className="absolute rounded-full px-2 py-0.5 text-[10px] font-black" style={{ top: 8, left: 8, background: "#F5C84B", color: "#0B0B0D" }}>غیرفعال</span>}
              </div>
            </button>
            {isAdmin && <div className="absolute flex gap-1" style={{ bottom: 40, left: 6 }}><button onClick={() => move(s.id, -1)} style={{ ...ab, padding: "3px 8px" }}>▲</button><button onClick={() => move(s.id, 1)} style={{ ...ab, padding: "3px 8px" }}>▼</button></div>}
          </div>
        ))}
      </div>
      <div className="rounded-3xl p-4 mt-5 text-center" style={{ background: "rgba(23,22,26,.92)", border: "1px solid #3a3840", animation: "shIn .6s .3s both" }}>
        <div className="text-sm font-black mb-1">صاحب فروشگاه ورزشی هستی؟</div>
        <div className="text-xs leading-6 mb-3" style={{ color: "#CFC9BF" }}>فروشگاهت رو به هزاران ورزشکار این اپ معرفی کن؛ ما هم فروشگاه تو رو تبلیغ می‌کنیم و تو هم اپ ما رو.</div>
        <button onClick={onSupport} className="rounded-xl px-5 py-2.5 text-sm font-black" style={{ background: "#D91E2B", color: "#fff" }}>درخواست همکاری</button>
      </div>
      {hidden}
    </div>
  );
}

const TIPS_EXTRA = [
  "## شروع درست",
  "ترتیب رو رعایت کن: اول گارد، بعد ضربات، بعد جابجایی. جاش رو عوض کنی، بعداً کلی کار دوباره داری.",
  "هر ویدیو رو چند بار ببین، بعد جلوی آینه آهسته تکرار کن؛ دیدن به‌تنهایی کافی نیست.",
  "هر جلسه یه هدف مشخص داشته باش؛ مثلاً «امروز فقط جب و برگشتش».",
  "اگه نمی‌دونی از کجا شروع کنی، از «مسیر من» استفاده کن؛ برنامه‌ی ۱۰۰ روزه رو با سطح و هدف تو می‌چینه.",
  "کم ولی پیوسته بهتر از یه هفته‌ی شدید و بعد رها کردن.",
  "## گرم کردن و سرد کردن",
  "هر جلسه ۵ تا ۱۰ دقیقه گرم کن: طناب سبک، چرخش مفاصل، سایه‌زنی آروم.",
  "شانه، مچ، کمر، زانو و مچ پا رو حتماً گرم کن؛ بیشتر آسیب‌ها از همین‌هاست.",
  "ضربان رو آروم بالا ببر؛ مستقیم سراغ ضربه‌ی محکم نرو.",
  "آخر جلسه ۵ دقیقه راه برو تا ضربان بیاد پایین، بعد کشش ملایم هر عضله ۲۰ تا ۳۰ ثانیه.",
  "شانه، سینه، پشت ران، ساق و ساعد بیشتر از بقیه کشش می‌خوان.",
  "اگه وقت کم داری گرم کردن رو کوتاه کن، ولی حذفش نکن.",
  "## گارد و تکنیک",
  "چونه پایین، آرنج‌ها نزدیک بدن، دست‌ها کنار گونه، نگاه از زیر ابرو.",
  "اول تکنیک، بعد سرعت، آخر قدرت. این ترتیب رو جا به جا نکن.",
  "قدرت ضربه از پا و لگن شروع می‌شه، نه فقط از دست.",
  "بعد از هر ضربه فوراً برگرد؛ برگشت نصف ضربه‌ست.",
  "جلوی آینه یا با فیلم گرفتن از خودت اشتباهاتت رو پیدا کن.",
  "هر هفته یه اشتباه رو اصلاح کن، نه ده تا رو با هم.",
  "## تنفس و تمرکز",
  "با هر ضربه یه بازدم کوتاه بده؛ نفس رو حبس نکن.",
  "بین ترکیب‌ها از بینی نفس عمیق بگیر تا ضربان بیاد پایین.",
  "ریتم نفس رو با قدم‌هات هماهنگ کن.",
  "حواست پرت شد؟ یه نفس بگیر و برگرد روی همون ضربه.",
  "قبل از شروع، یه دقیقه چشم ببند و حرکت‌هایی که می‌خوای انجام بدی رو تصور کن.",
  "وقتی خسته شدی تکنیک رو ول نکن؛ همون‌جا تمرین اصلی شروع می‌شه.",
  "## قدرت و شوک ضربات",
  "«شوک» یعنی تا آخرین لحظه شل باشی و موقع برخورد یه‌دفعه محکم سفت بشی.",
  "مچ همیشه صاف و هم‌خط ساعد باشه.",
  "تمرین «تقویت شوک ضربات» رو هفته‌ای دو سه بار و کوتاه انجام بده.",
  "روی کیسه اول سبک بزن؛ زود سراغ ضربه‌ی کامل نرو.",
  "قدرت عمومی هم لازمه: اسکات، شنا، پلانک و بارفیکس، دو سه بار در هفته.",
  "قدرت بدون سرعت به کار نمی‌آد؛ انفجاری فکر کن.",
  "## ریتم و ترکیب‌زنی",
  "ترکیب‌ها رو با شماره یاد بگیر: ۱ جب، ۲ کراس، ۳ و ۴ هوک، ۵ و ۶ آپرکات.",
  "با دو ضربه شروع کن؛ بعد سه، بعد چهار.",
  "توی «کال‌اوت» و «شدو ریتمیک» بعد از زنگ اجرا کن؛ شمارش معکوس، زمان اجرای توئه.",
  "ریتم رو قبل از سرعت بیار؛ ترکیب روون و شل بهتر از تند و خراب.",
  "بعد از هر ترکیب، گارد و حرکت پا؛ ایستادن و نگاه کردن ممنوع.",
  "ترکیب جدید رو اول آهسته با سایه، بعد روی کیسه امتحان کن.",
  "## دفاع و جابجایی",
  "با هر ضربه‌ای که می‌زنی یه فکر دفاعی هم داشته باش.",
  "اسلیپ و روول از زانو و چرخش کمره، نه خم کردن کمر. چشم‌ها باز.",
  "پایی که به جهت حرکت نزدیک‌تره اول می‌ره و پای دیگه دنبالش.",
  "قدم‌ها کوچیک و روی پنجه باشه؛ نپر و پاها رو روی هم نذار.",
  "روزی ۱۰ دقیقه جابجایی جلوی آینه، تعادلت رو چند برابر می‌کنه.",
  "فاصله رو کنترل کن؛ نه خیلی نزدیک، نه خیلی دور.",
  "## هوازی و دویدن",
  "بخش «دویدن» اپ مسافت، سرعت و مسیرت رو با GPS ثبت می‌کنه؛ بهتره فضای باز و GPS روشن باشه.",
  "بیشتر دویدن‌ها آروم باشه؛ طوری که بتونی جمله بگی.",
  "مسافت یا زمان هفتگی رو بیشتر از ۱۰٪ بالا نبر.",
  "هفته‌ای یه اینتروال یا تمپو کافیه؛ بقیه آرام.",
  "رودورک بوکسوری (راند سخت، استراحت کوتاه) استقامت راند و پاهات رو می‌سازه.",
  "کفش دویدن مناسب بپوش و بعد ۶۰۰ تا ۸۰۰ کیلومتر عوضش کن.",
  "روز بعد از تمرین شدید، دویدن آروم یا پیاده‌روی بهتر از استراحت کامله.",
  "## تغذیه و آب",
  "طول روز آب کافی بنوش و حین تمرین جرعه‌جرعه.",
  "یکی دو ساعت قبل تمرین یه وعده‌ی سبک (کربوهیدرات و کمی پروتئین) بخور؛ با شکم پر تمرین نکن.",
  "بعد تمرین ظرف یکی دو ساعت پروتئین و کربوهیدرات بخور.",
  "پروتئین کافی در طول روز: تخم‌مرغ، مرغ، ماهی، لبنیات و حبوبات.",
  "نوشابه، انرژی‌زا و فست‌فود زیاد، عملکردت رو پایین می‌آره.",
  "کاهش وزن سریع و خشک‌کردن شدید برای مسابقه فقط با مربی و متخصص تغذیه.",
  "مکمل جای غذا رو نمی‌گیره؛ قبل از مصرف با پزشک یا متخصص مشورت کن.",
  "## خواب و ریکاوری",
  "۷ تا ۹ ساعت بخواب؛ عضله موقع خواب ساخته می‌شه.",
  "هر هفته حداقل یک روز استراحت کامل داشته باش.",
  "اگه چند روز پشت هم خسته، بدخواب یا بی‌انگیزه‌ای، تمرین رو سبک‌تر کن.",
  "ضربان استراحت بالا، افت قدرت و دلزدگی نشونه‌ی فشار زیاده.",
  "فوم‌رولر، کشش و پیاده‌روی سبک ریکاوری رو سریع‌تر می‌کنن.",
  "## جلوگیری از آسیب",
  "باند دست و دستکش مناسب رو حتماً استفاده کن، مخصوصاً روی کیسه.",
  "برای اسپارینگ محافظ دهان، کاسک و محافظ کشاله لازمه.",
  "درد عضلانی طبیعیه؛ ولی درد تیز مفصل، سرگیجه، سردرد شدید یا درد قفسه‌ی سینه یعنی بایست و با پزشک مشورت کن.",
  "با درد تمرین نکن؛ استراحت و اگه ادامه داشت به پزشک مراجعه کن.",
  "اسپارینگ فقط با مربی و با شدت کنترل‌شده؛ تا فرم و دفاعت جا نیفتاده نرو.",
  "بعد از ضربه به سر اگه سردرد، سرگیجه یا تهوع داشتی تمرین رو قطع کن و پزشک ببین.",
  "## تجهیزات",
  "برای شروع باند ۳ تا ۴ متری و دستکش ۱۲ تا ۱۶ اونس (بسته به وزن) بگیر.",
  "طناب باید به قدت بخوره؛ وسطش رو زیر پا بذاری، دسته‌ها تا زیر بغل برسن.",
  "کفش سبک با کف نچسب و جوراب نخی.",
  "آینه یا گوشی روی سه‌پایه برای دیدن فرمت خیلی ارزشمنده.",
  "کیسه‌ی سنگین برای قدرت و شوک، کیسه‌ی سرعتی برای ریتم و مچ.",
  "کش مقاومتی و فوم‌رولر برای قدرت و ریکاوری.",
  "## ذهنیت و ثبات",
  "هدف کوچک و دقیق بذار: «تا آخر هفته جب درست» بهتر از «قهرمان می‌شم».",
  "پیشرفتت رو بنویس: ویدیو، وزن، رکورد دویدن و شاخص‌های تمرین.",
  "روز بد طبیعیه؛ با یه تمرین سبک نجاتش بده، نه با حذف کامل.",
  "خودت رو با دیگران مقایسه نکن، با خودت هفته‌ی قبل مقایسه کن.",
  "تمرین رو مثل یه قرار مهم توی برنامه‌ات بذار.",
  "اشتباه کردن بخشی از یادگیریه؛ بخند و دوباره امتحان کن.",
  "## استفاده‌ی بهتر از اپ",
  "«مسیر من»: تنظیمات (سطح، هدف، محدودیت‌ها) رو دقیق پر کن تا برنامه واقعاً مال خودت باشه.",
  "«تمرینات پیشرفته»: کال‌اوت برای واکنش، شدو ریتمیک برای ریتم، شوک برای قدرت و دویدن برای استقامت.",
  "داخل برنامه‌ها روی هر حرکت بزن تا ویدیوی آموزشیش رو ببینی.",
  "هر جا گیر کردی «کمک مربی» رو بخون؛ سوال‌هات احتمالاً اونجا جواب داره.",
  "از «تایمر تمرین» برای راند، استراحت و آماده‌سازی استفاده کن.",
  "تمرین‌هایی که صدا یا ویدیو می‌خوان با اینترنت ضعیف شروع نمی‌شن؛ اتصال رو درست کن.",
  "برای دویدن، اجازه‌ی موقعیت رو بده و صرفه‌جویی باتری رو برای اپ خاموش کن.",
];
const TIPS_ITEMS = [
  tr("## نکات پایه"),
  tr("هر تمرین رو توی یک جلسه انجام بده"),
  tr("هر تمرین رو چند بار ببین تا کامل متوجه نکات ریز بشی"),
  tr("مرحله به مرحله پیش برو، ترتیب آموزش‌ها اصلی‌ترین نکته‌ی آموزشه"),
  tr("می‌تونی با یه حریف هم‌قد و هم‌سن خودت تمرین‌ها رو انجام بدی"),
  tr("حتماً توی یه باشگاه بوکس توی شهر خودت ثبت‌نام کن، چون این تمرینات نیاز به نظر مربی حرفه‌ای هم دارن"),
  tr("حتماً همیشه و هر هفته، تمرینات هفته‌ی گذشته‌ی خودت رو مرور کن"),
  tr("همیشه قبل از تمرین بدنت رو گرم کن"),
  tr("گارد رو هیچ‌وقت پایین نیار"),
  tr("روی تنفس درست حین ضربه تمرکز کن"),
  tr("فوت‌ورک رو جدی بگیر، نه فقط دست‌ها"),
  tr("بعد از هر جلسه، استراحت و ریکاوری کافی داشته باش"),
  tr("حتماً ویدیوهای مسابقات بوکس آماتور و حرفه‌ای رو ببین تا ذهن پویاییت فعال بشه و بدونی داری چیکار می‌کنی"),
  tr("حتماً تمرینات هوازی و کراسفیت رو همراه با آموزش‌ها هفته‌ای دو بار انجام بده تا به یه بوکسور حرفه‌ای تبدیل بشی"),
  ...TIPS_EXTRA,
];

// اسم فصل‌ها: همون عنوانی که ادمین گذاشته؛ اگه عوض نکرده باشه، عنوان پیش‌فرض.
// متن‌های «درباره آکادمی»، «سوالات متداول» و «قوانین» با همین اسم‌ها ساخته می‌شن، پس با تغییر عنوان، همه‌جا خودکار عوض می‌شن.
function resolveChapterTitles(chapterTitles) {
  const out = {};
  for (const k of Object.keys(DEFAULT_CHAPTER_TITLES)) out[k] = (chapterTitles && chapterTitles[k]) || DEFAULT_CHAPTER_TITLES[k];
  return out;
}

function buildAboutText(t) {
  // هر پاراگراف جدا ترجمه می‌شه؛ اسم فصل‌ها جای {basic} و ... می‌شینه
  return [
    tr(`من یزدان ناصری‌ام؛ مربی رسمی فدراسیون بوکس آماتور، کسی که سال‌ها راه بوکس حرفه‌ای رو توی چین و ارمنستان دنبال کرد تا بفهمه اون‌طرف دنیا این ورزش رو چطور جدی می‌گیرن.`, t),
    tr(`همه‌ی تلاشم این بود که یه دوره‌ی آموزشی بسازم که دیگه بهونه‌ای براش نمونه؛ نه اندام خاص می‌خواد، نه سن مشخص، نه قدرت بدنی فوق‌العاده. فقط باید مثل یه کلاس درس، قدم‌به‌قدم پیش بری.`, t),
    tr(`برای رسیدن به این نقطه، ده‌ها ساعت ویدیوی مبارزات مایک تایسون، محمد علی کلی و خیلی از بوکسورهای بزرگ تاریخ رو تحلیل کردم؛ هر مبارزه یه نکته‌ی طلایی داشت. این نکته‌ها رو بردم توی باشگاه خودم، روی شاگردایی با هر سن و شرایطی امتحان کردم، تا وقتی به نتیجه‌ای رسیدم که واقعاً جواب می‌ده.`, t),
    tr(`حالا این اپ با ۶ فصل کامل ({basic}، {advanced}، {extra}، {fight}، {partner} و {focus}) دروازه‌ی ورودت به دنیای بوکسه — از اولین قدم تا آماده شدن برای رینگ.`, t),
    tr(`آرزوی موفقیت دارم برای همه‌ی هم‌وطنام. بیا با هم شروع کنیم.`, t),
  ].join("\n\n");
}


function buildFaqItems(t) {
  return [
  {
    q: tr("آموزش‌ها چرا توی چند فصل هستن؟"),
    a: tr(`یادگیری بوکس مرحله‌به‌مرحله‌ست. سه فصل اول ({basic}، {advanced} و {extra}) پایه‌ها و تکنیک‌ها رو می‌سازه و فصل‌های بعدی تکنیک‌های تخصصی‌تر رو پوشش می‌ده. رعایت ترتیب فصل‌ها بهترین نتیجه رو می‌ده.`, t),
  },
  {
    q: tr("چه چیزهایی رایگانه و چه چیزهایی نیاز به اشتراک داره؟"),
    a: tr("پنج جلسه‌ی اول هر فصل رایگانه. تمرین «تاباتا» از بخش تمرینات تخصصی بوکس هم رایگانه و سه روز اول «مسیر پیشرفت من» هم بدون اشتراک بازه. بقیه‌ی جلسه‌ها و برنامه‌ها با اشتراک باز می‌شن؛ یک اشتراک همه‌ی فصل‌ها و فصل‌های آینده رو باز می‌کنه."),
  },
  {
    q: tr("باکس «ادامه تمرین» توی صفحه‌ی اصلی چی نشون می‌ده؟"),
    a: tr("فقط به پیشرفت فصل اول وصله و جلسه‌ی بعدیِ آخرین جلسه‌ی دیده‌شده‌ی فصل اول رو نشون می‌ده. مثلاً اگه تا جلسه‌ی ۸ فصل اول رسیده باشی، حتی اگه جلسه‌ی ۵ فصل دوم رو هم ببینی، باکس همچنان جلسه‌ی ۹ فصل اول رو نشون می‌ده. با لمس باکس مستقیم به همون جلسه می‌ری."),
  },
  {
    q: tr("«مسیر پیشرفت من» چیه و چطور کار می‌کنه؟"),
    a: tr("یه برنامه‌ی ۱۰۰ روزه‌ست که هر روزش چند مرحله‌ی تمرینی داره. وقتی یه مرحله رو داخل اپ (ویدیو، برنامه‌ی تخصصی یا تمرین لیستی) کامل می‌کنی، خودکار تیک می‌خوره و وقتی همه‌ی مرحله‌های یه روز تموم بشه، همون روز سبز می‌شه. هر هفته مدال می‌گیری و آخر روز صد جام قهرمانی منتظرته. نمودار پیشرفتت هم توی صفحه‌ی خود مسیر و داخل پروفایل دیده می‌شه. سه روز اول رایگانه و ادامه‌ش با اشتراک بازه."),
  },
  {
    q: tr("چرا باید روزانه یک تمرین انجام بدم؟"),
    a: tr("چون بدن و ذهن با تکرار منظم یاد می‌گیره، نه با حجم زیاد و نامنظم. یک جلسه‌ی روزانه باعث می‌شه حرکات توی حافظه‌ی عضلانی‌ت جا بیفته و پیشرفتت پیوسته باشه."),
  },
  {
    q: tr("توی چند ماه نتیجه می‌گیرم؟"),
    a: tr("اگه منظم و طبق ترتیب جلسات پیش بری، معمولاً بین ۳ تا ۴ ماه تغییر محسوسی توی تکنیک، فرم بدنی و اعتمادبه‌نفست می‌بینی. سرعت پیشرفت به تداوم تمرینت بستگی داره."),
  },
  {
    q: tr("بخش «برنامه‌های تخصصی» (تمرینات تخصصی بوکس) چیه؟"),
    a: tr("مجموعه‌ای از برنامه‌های تمرینی کمکی مثل تاباتا، بدنسازی (با وزنه)، کراس‌فیت و آمادگی جسمانی بوکس که کنار آموزش‌ها انجام می‌دی. هر برنامه چند تمرین آماده داره که با تایمر و راهنمای حرکت اجرا می‌شه و با کامل کردنش مرحله‌ی مربوط توی «مسیر پیشرفت من» هم تیک می‌خوره. تاباتا رایگانه و بقیه با اشتراک باز می‌شن."),
  },
  {
    q: tr("«علوم ضروری بوکس» شامل چی می‌شه؟"),
    a: tr("یه مرجع کامل و مصور برای شناخت دنیای بوکس: قوانین مسابقات آماتور و حرفه‌ای، قوانین داوری و قضاوت، انواع مسابقات، مسیر پیشرفت در بوکس حرفه‌ای و موضوع‌های مهم دیگه. از میانبر صفحه‌ی اصلی یا از منو بازش کن."),
  },
  {
    q: tr("«تایمر تمرین» به چه دردی می‌خوره؟"),
    a: tr("یه تایمر راند و استراحت مخصوص بوکسه با حالت‌های آماده (حرفه‌ای، آماتور، کیسه، سایه‌زنی و تاباتا). می‌تونی تعداد راند، زمان راند و استراحت رو خودت هم تنظیم کنی و حین تمرین آزاد (مثل کیسه یا سایه‌زنی) ازش استفاده کنی؛ هشدار پایان راند با صدا و لرزش هم داره."),
  },
  {
    q: tr("چطور یادآور روزانه تنظیم کنم؟"),
    a: tr("از منو وارد «یادآور روزانه» بشو، ساعت دلخواهت رو انتخاب کن و فعالش کن. هر روز همون ساعت یه اعلان می‌گیری که جلسه‌ی بعدیت رو بهت یادآوری می‌کنه. اگه اجازه‌ی اعلان رو ندادی، از تنظیمات گوشی فعالش کن."),
  },
  {
    q: tr("توی پروفایل چه چیزهایی می‌بینم؟"),
    a: tr("اسم و عکس پروفایلت (قابل ویرایش)، تعداد جلسه‌های تمرین، تایم تمرین، سطح بوکسور، نوار پیشرفت کلی، مدال‌های فصل‌ها (مثل گارد طلایی و دستکش طلایی)، وضعیت اشتراک و روزهای باقی‌مونده، و باکس مسیر پیشرفت روزانه با نمودارش."),
  },
  {
    q: tr("«وسایل بوکس» و «کمک مربی» چیه؟"),
    a: tr("«وسایل بوکس» معرفی تجهیزات بوکس مثل دستکش، باندپیچ، کاسک، محافظ دهان، کیسه، طناب و کفشه. «کمک مربی» جواب‌های آماده برای مشکلات رایج تمرینه؛ اگه موقع تمرین به مشکلی خوردی اول اونجا رو ببین."),
  },
  {
    q: tr("اگه مشکل تو تمرین یا اپ داشتم چیکار کنم؟"),
    a: tr("برای مشکل تمرین، «کمک مربی» رو ببین. برای مشکل فنی، پرداخت یا اشتراک از گزینه‌ی «پشتیبانی» توی منو پیام متنی بده؛ جواب همون‌جا برات میاد."),
  },
  {
    q: tr("چطور زبان اپ رو عوض کنم؟"),
    a: tr("از منو گزینه‌ی «تغییر زبان» رو بزن و زبان دلخواهت رو انتخاب کن. زیرنویس ویدیوها هم بسته به زبان انتخابی نمایش داده می‌شه (اگه برای اون ویدیو موجود باشه)."),
  },
  {
    q: tr("آیا می‌تونم دوستام رو دعوت کنم؟"),
    a: tr("بله، از منو «دعوت از دوستان» رو بزن و لینک اپ یا نسخه‌ی وب رو برای دوستانت بفرست."),
  },
  {
    q: tr("نسخه‌ی وب و بروزرسانی اپ چطور کار می‌کنن؟"),
    a: tr("از منو می‌تونی نسخه‌ی وب آکادمی رو از مرورگر باز کنی؛ با همون حسابت وارد می‌شی و پیشرفتت همه‌جا یکیه. گزینه‌ی «بروز رسانی» هم آخرین نسخه‌ی اپ رو بهت نشون می‌ده."),
  },
  {
    q: tr("آیا می‌تونم با یه حساب روی چند گوشی وارد بشم و بدون ثبت‌نام استفاده کنم؟"),
    a: tr("هر حساب فقط روی یه گوشی فعاله و ورود روی گوشی جدید، گوشی قبلی رو از حساب خارج می‌کنه. ورود به‌عنوان مهمان هم ممکنه، ولی پیشرفت و خرید اشتراک فقط با ثبت‌نام ذخیره می‌شه. برای حفظ حقوق آموزش‌ها، اسکرین‌شات و ضبط صفحه توی صفحه‌ی ویدیوها مسدوده."),
  },
  {
    q: tr("بعد از یادگیری چیکار کنم؟"),
    a: tr("بعد از تکمیل فصل‌ها، حتماً توی یه باشگاه بوکس ثبت‌نام کن، زیر نظر یه مربی حرفه‌ای تمرین اسپارینگ (مبارزه‌ی کنترل‌شده) رو شروع کن و در صورت علاقه، برای مسابقات آماتور اقدام کن."),
  },
  {
    q: tr("همراه آموزش‌ها چه ورزش‌هایی می‌تونم انجام بدم؟"),
    a: tr("تمرینات هوازی و کراس‌فیت رو هفته‌ای دو بار همراه آموزش‌ها انجام بده؛ برنامه‌های تخصصی اپ هم برای همین طراحی شدن. این ترکیب استقامت، سرعت و قدرت لازم برای تبدیل شدن به یه بوکسور حرفه‌ای رو بهت می‌ده."),
  },
  {
    q: tr("چطور کاری کنم تمرینای قبلی یادم نره؟"),
    a: tr("طبق نکات کلیدی، هر هفته حتماً تمرینات هفته‌ی قبل رو مرور کن. آموزش پلکانیه و هر تمرین بعدی به قبلی وصله و تکرارش می‌کنه، برای همین فراموش کردنش سخت‌تره."),
  },
];
}


function buildRulesItems(t, plans) {
  const pl = mergePlans(plans);
  return [
  {
    q: tr("هر ایمیل فقط روی یک دستگاه فعاله"),
    a: tr("هر حساب (ایمیل) فقط می‌تونه همزمان روی یک گوشی فعال باشه. اگه با همون ایمیل روی گوشی دیگه‌ای وارد بشی، اون دستگاه جدید جایگزین قبلی می‌شه و گوشی قبلی خودکار از حساب خارج می‌شه."),
  },
  {
    q: tr("کد ورود چقدر اعتبار داره؟"),
    a: tr("کد ۴ رقمی که به ایمیلت ارسال می‌شه فقط تا ۵ دقیقه معتبره و حداکثر ۵ بار می‌تونی واردش کنی. بعد از اون باید یه کد جدید درخواست بدی."),
  },
  {
    q: tr("اشتراک VIP چطور کار می‌کنه؟"),
    a: tr(`با خرید اشتراک ({silverPrice} تومان، {silverMonths} ماهه) از تاریخ خرید به همه‌ی فصل‌ها، از جمله فصل‌های آینده، دسترسی پیدا می‌کنی. بعد از پایان مدت اشتراک، برای ادامه‌ی دسترسی باید تمدید کنی.`, {
      ...t,
      silverPrice: formatPrice(pl.silver.price),
      silverMonths: pl.silver.months.toLocaleString(NUM_LOCALE),
    }),
  },
  {
    q: tr("آیا وجه پرداختی قابل بازگشته؟"),
    a: tr("چون اشتراک دسترسی به محتوای دیجیتاله، وجه پرداخت‌شده برای بازه‌ای که فعال بوده قابل بازگشت نیست. اگه در پرداخت مشکلی (مثل کسر مبلغ بدون فعال شدن اشتراک) پیش اومد، از طریق پشتیبانی اطلاع بده تا بررسی بشه."),
  },
  {
    q: tr("اطلاعاتم کجا نگهداری می‌شه؟"),
    a: tr("ایمیل یا شماره، وضعیت اشتراک، دستگاه فعال و (اگه خودت ثبت کنی) آدرس و سفارش‌هات ذخیره می‌شن. اطلاعات پرداخت و کارت بانکی هیچ‌وقت روی سرور ما ذخیره نمی‌شه؛ پرداخت‌ها مستقیم و امن توسط درگاه بانکی (زرین‌پال) پردازش می‌شن."),
  },
  {
    q: tr("آیا می‌تونم ویدیوها رو دانلود یا بازنشر کنم؟"),
    a: tr("نه. محتوای آموزشی فقط برای استفاده‌ی شخصی داخل همین اپلیکیشنه. دانلود، ضبط، یا بازنشر ویدیوها در جای دیگه (مثل کانال‌ها و شبکه‌های اجتماعی) مجاز نیست."),
  },
  {
    q: tr("آیا این قوانین ممکنه تغییر کنه؟"),
    a: tr("بله، ممکنه با اضافه شدن امکانات جدید به اپ، این قوانین به‌روزرسانی بشن. هر تغییر مهم از همین بخش قابل مشاهده خواهد بود."),
  },
];
}



const COACH_ITEMS = [
  {
    q: tr("من نمی‌تونم توی گارد درست وایسم!"),
    a: tr("جلوی آینه تمرین کن: پاها به اندازه‌ی عرض شونه باز، وزن بدن روی هر دو پا مساوی، و دست‌ها بالا کنار چونه. دوباره جلسه‌ی «ایستادن در گارد پایه» رو ببین و حرکت رو آهسته تکرار کن."),
  },
  {
    q: tr("من نمی‌تونم توی گارد درست به جهت‌ها جابجا بشم!"),
    a: tr("قدم‌ها رو کوچیک بردار و هیچ‌وقت پاهات رو از هم رد نکن. اول بدون دست‌کش فقط روی فوت‌ورک تمرکز کن، بعد گارد رو هم اضافه کن."),
  },
  {
    q: tr("من نمی‌تونم قشنگ شونه‌هامو بچرخونم!"),
    a: tr("چرخش شونه رو اول خیلی آروم و بدون مشت زدن تمرین کن. حواست باشه چرخش از کمر شروع بشه، نه فقط از دست."),
  },
  {
    q: tr("من توی حرکت با چرخش شانه مشکل دارم!"),
    a: tr("فوت‌ورک و چرخش شونه رو جدا جدا تمرین کن تا هرکدوم روون بشه، بعد دوتاشون رو با سرعت کم ترکیب کن."),
  },
  {
    q: tr("من حرکات قبلی رو فراموش کردم!"),
    a: tr("طبق نکات کلیدی، هر هفته تمرینای هفته‌ی قبل رو مرور کن. برگرد به همون جلسه توی برنامه و چندبار دیگه ببینش."),
  },
  {
    q: tr("من نمی‌تونم سرم رو با چرخش ثابت نگه دارم!"),
    a: tr("جلوی آینه یه نقطه رو انتخاب کن و حین چرخش شونه، نگاهت رو ثابت روی همون نقطه نگه دار تا سرت کمتر تکون بخوره."),
  },
  {
    q: tr("من گاردم رو توی حرکات خراب می‌کنم!"),
    a: tr("سرعت حرکت رو کم کن. بعد از هر ضربه یا چرخش، آگاهانه به گارد اولیه برگرد؛ این برگشت باید مثل خود ضربه تمرین بشه."),
  },
  {
    q: tr("من نمی‌تونم پاهامو با شانه بچرخونم!"),
    a: tr("هماهنگی پا و شونه نیاز به تمرین جدا داره. اول فقط چرخش پا، بعد فقط چرخش شونه، در آخر هر دو رو با سرعت خیلی کم با هم انجام بده."),
  },
  {
    q: tr("وقتی جابجا می‌شم باید چقد پام بچرخه!"),
    a: tr("چرخش پا معمولاً کوچیک و کنترل‌شده‌ست، نه زیاد. دوباره ویدیوی همون جلسه رو ببین و زاویه‌ی چرخش پای مربی رو دقیق نگاه کن."),
  },
  {
    q: tr("من نمی‌تونم دستامو توی گارد مستقر کنم!"),
    a: tr("دست‌ها باید نزدیک صورت و چونه باشن و آرنج‌ها چسبیده به بدن. چند دقیقه فقط نگه‌داشتن گارد جلوی آینه رو تمرین کن تا این حالت عادی بشه."),
  },
  {
    q: tr("من ضربه‌هارو درست اجرا نمی‌کنم!"),
    a: tr("سرعت رو فراموش کن، اول فرم درست بساز. جلوی آینه هر ضربه رو خیلی آروم و کامل انجام بده تا مسیر درست دست و چرخش بدن جا بیفته، بعد کم‌کم سرعت بگیر."),
  },
  {
    q: tr("من نمی‌تونم ضربه‌هارو درست به هم بچسبونم!"),
    a: tr("اول هر ضربه رو تنها و تک‌تک تمرین کن تا روون بشه. بعد فقط دو ضربه رو با فاصله‌ی زمانی کم به‌هم وصل کن، وقتی این جا افتاد ترکیب‌های بزرگ‌تر رو اضافه کن."),
  },
  {
    q: tr("من نمی‌تونم درست با جابجایی ضربه بزنم!"),
    a: tr("فوت‌ورک و ضربه رو جدا جدا تمرین کن. اول فقط جابجا شو بدون مشت زدن، بعد فقط ضربه بزن بدون جابجایی، در آخر با سرعت خیلی کم هر دو رو با هم انجام بده."),
  },
  {
    q: tr("من توی هوک مشکل دارم!"),
    a: tr("قدرت هوک از چرخش کمر و لگن میاد، نه فقط دست. آرنجت رو زاویه‌ی ثابت (تقریباً ۹۰ درجه) نگه دار و بذار چرخش بدن دستت رو با خودش بیاره."),
  },
  {
    q: tr("من توی آپرکات مشکل دارم!"),
    a: tr("کمی زانو خم کن و ضربه رو از پا و لگن به سمت بالا هل بده، نه این‌که فقط دستت رو بالا بیاری. فاصله‌ی کوتاه ولی فشار زیاد، رمز آپرکات خوبه."),
  },
  {
    q: tr("من نمی‌تونم درست شوک بدم!"),
    a: tr("شوک یعنی انفجار کوتاه، نه ضربه‌ی طولانی. با طناب قدرت تمرین کن و روی این تمرکز کن که کل بدنت (نه فقط دست) یهو منقبض بشه و سریع برگرده."),
  },
  {
    q: tr("من نمی‌تونم ترکیب‌زنی ذهنی انجام بدم!"),
    a: tr("اول با سایه‌زنی شروع کن: یه حریف فرضی رو تصور کن و فقط با دو ضربه‌ی ساده باهاش تمرین کن. کم‌کم تعداد ضربات ترکیب رو زیاد کن، عجله نکن."),
  },
  {
    q: tr("من نمی‌تونم مشتامو قدرتی بزنم!"),
    a: tr("قدرت مشت از چرخش پا و لگن میاد، نه فقط عضله‌ی بازو. آروم و با تمرکز روی چرخش کامل بدن تمرین کن؛ قدرت واقعی بعد از تکرار زیاد خودش میاد."),
  },
  {
    q: tr("من توی ضربات زیگزاگی مشکل دارم!"),
    a: tr("اول فقط حرکت بالا-پایین بدن رو بدون مشت زدن تمرین کن تا هماهنگ بشه، بعد ضربه رو دقیقاً توی لحظه‌ی درست این حرکت اضافه کن."),
  },
  {
    q: tr("من نمی‌تونم ترکیب زیگزاگی بزنم!"),
    a: tr("هر ضربه‌ی زیگزاگی رو جدا و آروم تمرین کن تا دقیق بشه، بعد فقط دو ضربه رو به‌هم وصل کن. سرعت رو فقط وقتی زیاد کن که دقتت از دست نره."),
  },
];

// «کمک مربی» سه باکس داره (به ترتیب فصل‌های اول تا سوم). هر گزینه‌ی بالا به فصل مربوط به خودش میره:
// پایه گارد: گارد، دست‌ها، چرخش شونه، ثبات سر، مرور حرکات | ضربات: همه‌ی مشکلات ضربه‌زنی | جابجایی: جابجایی در گارد، پا و شونه
const COACH_CHAPTER_KEYS = ["basic", "advanced", "extra"];
const COACH_DEFAULT_INDEXES = {
  basic: [0, 2, 4, 5, 9],
  advanced: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  extra: [1, 3, 6, 7, 8],
};
const COACH_BY_CHAPTER = Object.fromEntries(
  COACH_CHAPTER_KEYS.map((k) => [k, COACH_DEFAULT_INDEXES[k].map((i) => COACH_ITEMS[i])])
);

// ---- سوال و جواب‌های تکمیلی «کمک مربی»: بر اساس عنوان ویدیوهای هر فصل ----
const COACH_MORE = {
  basic: [
    ["گارد اصلاً برای چیه؟ چرا اینقدر رو‌ش تأکید می‌کنید؟", "گارد یعنی «حالت آماده‌باش». توش هم تعادلت حفظ می‌شه، هم سر و بدنت پوشیده‌ست، هم می‌تونی همون لحظه ضربه بزنی یا جابجا بشی. هر چی بعدش یاد می‌گیری، روی همین پایه سوار می‌شه؛ پایه کج باشه، همه‌چی کج می‌شه."],
    ["چپ‌دستم یا راست‌دست؟ کدوم پا باید جلو باشه؟", "راست‌دست‌ها معمولاً پای چپ رو جلو می‌ذارن (ارتدکس) و چپ‌دست‌ها برعکس (ساوت‌پا). دست قوی‌ت می‌ره عقب تا ضربه‌ی قدرتی از پشت بیاد. چند هفته یه حالت رو ثابت نگه دار؛ هی عوضش نکن، چون اولش همه‌چی غریبه‌ست."],
    ["پاهام توی گارد از هم رد می‌شن یا پشت هم قرار می‌گیرن، چیکار کنم؟", "پاها باید روی دو خط موازی باشن، نه روی یه خط. فاصله‌شون یه عرض شونه و نیم کف پاست. با چسب روی زمین دو خط بکش و پاها رو هر بار روی اون بذار. پشت هم بودن تعادلت رو می‌گیره و با اولین حرکت سر، می‌افتی."],
    ["وزنم رو روی کدوم پا بندازم؟ تعادلم خوب نیست.", "وزن رو روی پنجه‌ها و بین دو پا پخش کن؛ حدود پنجاه‌پنجاه، یا کمی بیشتر روی پای جلو. پاشنه‌ی پای عقب کمی بلنده. تست ساده: یکی آروم هلت بده؛ اگه نیفتادی و تونستی فوراً قدم برداری، درسته."],
    ["توی گارد خیلی سفت می‌شم و زود خسته می‌شم.", "سفتی یعنی خستگی. زانوها کمی خم، شونه‌ها شل، دست‌ها سبک. عضله فقط لحظه‌ی ضربه سفت می‌شه و بعدش شل. نفستم حبس نکن؛ آروم و پیوسته نفس بکش. جلوی آینه با تایمر یه دقیقه شل و آماده بمون."],
    ["چونه‌م توی گارد بالا می‌آد.", "چونه رو بیار پایین، نزدیک سینه، انگار یه توپ تنیس بین چونه و سینه‌ته. نگاه از زیر ابرو باشه نه از بالا. با دست‌کش کنار گونه، چونه پشت شونه‌ی جلو قایم می‌شه. همین یه نکته از خیلی از ضربه‌ها نجاتت می‌ده."],
    ["آرنج‌هام از بدنم دور می‌شن و دست‌هام بالا نمی‌مونه.", "آرنج‌ها بچسبن به دنده‌ها تا هم بدنت پوشیده باشه هم دستت راحت‌تر برگرده. دست‌کش‌ها کنار گونه، کمی جلوتر از صورت. اگه آرنج باز بشه، هم شکمت خالی می‌شه هم ضربه‌ات مسیر بلند پیدا می‌کنه."],
    ["گارد پیکابو و فیلی‌شل فرقشون چیه؟ کدوم رو یاد بگیرم؟", "اول گارد پایه رو خوب بیار؛ بعد این دو تا رو به عنوان تنوع اضافه کن. پیکابو دست‌ها رو جلوی صورت می‌چسبونه و برای دفاع سر عالیه. فیلی‌شل شونه‌ی جلو رو سپر می‌کنه و دست‌ها آزادتره. هر کدوم قوت و ضعفی دارن؛ طبق ویدیوهاشون هر دو رو تمرین کن."],
    ["وقتی خسته می‌شم گاردم می‌افته پایین!", "همه‌ی مبتدی‌ها همین رو دارن. راه‌حلش قدرت شونه و عادته: راندهای کوتاه سایه‌زنی با گارد بالا، و هر بار دستت افتاد یه شنا جریمه. قبل و بعد هر ضربه هم دست‌ها رو آگاهانه برگردون کنار چونه تا بشه عادت."],
    ["«ستون‌گیری» یعنی چی؟ ستون بدنم توی گارد کج می‌شه.", "ستون یعنی خط فرضی بین سر، گردن و تنه. کمی خم از لگن، نه از کمر، و سر روی پاها. توی حرکت هم این خط نباید بشکنه. جلوی آینه یه خط روی دیوار بکش و ببین سرت از اون خط بیرون می‌زنه یا نه. با «انقباض دفاعی» هم لحظه‌ی برخورد شکم رو سفت کن و بازدم بده."],
    ["«فرمان بدن» رو نفهمیدم.", "یعنی هر حرکت اول از مرکز بدن (لگن و کمر) فرمان می‌گیره و بعد دست و پا دنبالش می‌آن؛ نه این‌که دست جدا از بدن کار کنه. اگه هنوز جا نیفتاده، ویدیوی «فرمان بدن» رو دوباره ببین و آهسته جلوی آینه همزمانش رو تکرار کن."],
    ["دفاع شانه یعنی چی و کی ازش استفاده کنم؟", "شونه‌ی جلو بالا می‌آد و چونه رو پشتش قایم می‌کنه تا ضربه‌ی مستقیم روی شونه بخوره نه روی صورت. دست‌ها آزاد می‌مونن برای ضدحمله. اولش آهسته و با شریک تمرین کن و حتماً چونه پایین باشه، وگرنه دفاع فایده نداره."],
    ["هنگام جابجایی گاردم باز یا پهن می‌شه.", "قدم‌ها رو کوچیک کن. بعد از هر قدم، پاها باید به همون فاصله‌ی اول برگردن. قانونش: پایی که به جهت حرکت نزدیک‌تره اول می‌ره، پای دیگه دنبالش. پاها رو از زمین بلند نکن؛ سُر بخور روی پنجه."],
    ["سی‌تا جابجایی رو از کجا شروع کنم که گیج نشم؟", "از تک‌جهت‌ها شروع کن: جلو، عقب، چپ، راست؛ هر کدوم بیست تکرار آروم. بعد دوجهتی‌ها و آخر هم ترکیبی‌ها. روزی ده دقیقه کافیه، ولی هر روز. با آینه یا فیلم گرفتن از خودت اشتباهاتت رو می‌بینی."],
    ["موقع چرخش یا جابجایی سرگیجه می‌گیرم.", "اول آروم‌تر برو و نگاهت رو روی یه نقطه ثابت نگه دار. آب بخور و نفست رو حبس نکن. اگه سرگیجه ادامه داشت یا شدید بود، تمرین رو قطع کن و با مربی یا پزشک مشورت کن."],
  ],
  advanced: [
    ["جبم ضعیفه و بی‌جونه.", "جب مثل شلاقه، نه هل دادن. دست مستقیم از گارد بره، آخر مسیر مشت بچرخه و کف دست رو به پایین بشه، شونه به چونه برسه و بعد سریع برگرده. چرخش کوچیک لگن هم کمک می‌کنه. اول سرعت و برگشت، بعد قدرت."],
    ["موقع جب چونه‌م بالا می‌آد یا دست دیگه‌م می‌افته!", "چونه پایین بمونه و شونه‌ی جلو بیاد جلوش رو بگیره. دست پشتی هم کنار چونه بچسبه. بعد از جب هم دست رو مستقیم برگردون به همون مسیر، نه این‌که اون‌طرف بکشی. جلوی آینه ببین چونه‌ت جا می‌مونه یا نه."],
    ["قبل از ضربه دستم رو عقب می‌برم و حریف می‌فهمه.", "این رو «خبر دادن» می‌گن. دست باید از همون جای گارد مستقیم راه بیفته؛ نه پایین بره، نه عقب. جلوی آینه با یه دست‌کش مقابل صورتت ضربه رو بزن و ببین دست قبل از شروع تکون اضافه نمی‌خوره."],
    ["کراسم قدرت نداره و فقط از دستمه.", "قدرت کراس از پای عقب شروع می‌شه: پاشنه‌ی عقب بچرخه، لگن بچرخه، شونه بیاد و آخرش دست. اگه کم بچرخی ضربه‌ات کم‌قدرت می‌شه. بعد ضربه هم سریع برگرد توی گارد. اول بدون مشت این زنجیره‌ی پا-لگن-شونه رو آروم تمرین کن."],
    ["موقع کراس تعادلم به هم می‌خوره و کج می‌شم.", "تنه نباید جلوتر از زانوی جلو بره. وزن رو منتقل کن ولی کامل نیفت جلو؛ پای جلو قفل نشه. بعد از ضربه سریع وزن رو برگردون وسط. با یه ضربه‌ی کوتاه‌تر شروع کن تا تعادلت بیاد."],
    ["هوکم بزرگ و کنده؛ آرنجم چرخ می‌خوره.", "آرنج هم‌سطح مشت و با زاویه‌ی ثابت نگه‌دار، حدود نود درجه. قدرت از چرخش لگن و پاست، نه عقب کشیدن دست. مسیر کوتاه و تا حدود بینی، نه پشت سر. حرکتت شبیه «بیل زدن» نباشه."],
    ["فرق هوک جب و هوک کراس چیه؟", "هوک جب با دست جلوئه: سریع، نزدیک‌تر، با پای جلو به عنوان محور. هوک کراس با دست عقبه: قدرتی‌تر و چرخش لگن بیشتر. اولی برای شروع و باز کردن گارد، دومی برای ضربه‌ی نهایی. هر کدوم رو اول آروم جدا تمرین کن."],
    ["آپرکاتم شبیه بالا کشیدن بازوئه.", "دستت رو قبلش پایین نبر. زانو کمی خم، قدرت از پا و لگن بره بالا، کف مشت رو به صورتت و مسیر کوتاه. آپرکات جب سریع و کوتاه، آپرکات کراس قدرتی‌تره. هر دو فقط وقتی فاصله نزدیکه کارآمدن."],
    ["وقتی عقب می‌رم، ضربه‌هام ضعیف می‌شن.", "قانون طلایی: اول پا، بعد مشت. ضربه رو هم‌زمان با نشستن پای جلو بزن. موقع عقب رفتن ضربه‌ها کوتاه‌تر و سریع‌ترن و وزن نباید بره عقب. جلو و عقب رو جدا تمرین کن، بعد چپ و راست."],
    ["شوک ضربات رو درست انجام می‌دم یا نه؟ از کجا بفهمم؟", "مشتت تا لحظه‌ی آخر باز و شله و فقط آخر مسیر یه‌دفعه محکم بسته می‌شه، مثل گرفتن یه طناب. مچ صاف بمونه و تاب نخوره. اگه فقط هل می‌دی یا از اول مشت بستی، شوک نداری. با طناب سنگین یا حوله‌ی گره‌خورده تمرین کن."],
    ["بعد از شوک دستم دیر برمی‌گرده.", "برگشت نصف ضربه‌ست. همون مسیر رفت رو با همون سرعت برگرد و بعد توی گارد دست رو شل کن. برگشت سریع هم قدرت ضربه‌ی بعدی (مثلاً کراس) رو بیشتر می‌کنه. تمرین «اتصال» توی برنامه برای همینه."],
    ["انتقال وزن رو درست نمی‌فهمم.", "وزن موقع کراس از پای عقب می‌ره روی پای جلو و موقع جب خیلی کم. لازم نیست کامل بیفتی روی پای جلو؛ فقط کافیه لگن بچرخه. بعد از ضربه وزن برمی‌گرده وسط. اول آروم و جلوی آینه، ببین تنه‌ات جلو نمی‌افته."],
    ["تکنیک «زوج و فرد» یعنی چی؟", "ضربات شماره دارن: ۱ جب، ۲ کراس، ۳ هوک جلو، ۴ هوک عقب، ۵ آپرکات جلو، ۶ آپرکات عقب. شماره‌های فرد با دست جلو و زوج با دست عقبن. توی ترکیب‌ها بین فرد و زوج پشت‌سرهم جابجا می‌شی تا دست‌هات متناوب و روون کار کنن."],
    ["ترکیب‌ها یادم نمی‌مونه و ذهنی گیج می‌شم.", "کوچیک شروع کن: دو ضربه، بعد سه، بعد چهار. هر ترکیب رو با شماره بگو یا بشمار. تمرین «کال‌اوت» و «شدو ریتمیک» توی اپ دقیقاً برای این کاره؛ بعد از زنگ اجرا کن، نه هم‌زمان با کد."],
    ["وسط ترکیب نفسم می‌بُره.", "با هر ضربه یه بازدم کوتاه بده (مثل «هیس»). نفس‌ت رو حبس نکن و بین ترکیب‌ها استراحت کن. اگه سرعتت بالاست و نفسی نداری، سرعت رو کم کن؛ اول کیفیت، بعد تعداد."],
    ["مچ دستم موقع ضربه درد می‌گیره.", "مچ باید صاف و هم‌خط ساعد باشه و مشت درست بسته بشه. باندپیچی و دست‌کش مناسب رو جدی بگیر و روی کیسه‌ی سنگین زود نرو. اگه درد ادامه دار بود، استراحت کن و به مربی یا پزشک نشون بده."],
  ],
  extra: [
    ["فرق جابجایی خطی و پرگاری چیه؟", "خطی یعنی روی یه خط مستقیم: جلو، عقب، چپ، راست. پرگاری یعنی دور یه نقطه می‌چرخی، مثل پرگار: یه پا مثل محور می‌مونه و پای دیگه دور می‌چرخه. پرگاری برای عوض کردن زاویه‌ست، خطی برای عوض کردن فاصله."],
    ["فوت‌ورک رو درست انجام نمی‌دم؛ پاهام سنگین می‌شن.", "روی پنجه‌ها باش و پاشنه‌ها کمی بلند. قدم کوچیک، پا چسبیده به زمین و سُر بخور؛ نپر. ضربان قدم‌ها رو با ریتم نفست هماهنگ کن. طناب‌زنی سبک خیلی کمک می‌کنه."],
    ["موقع چرخش زانوم درد می‌گیره.", "پنجه، زانو و لگن باید هم‌جهت بچرخن؛ زانو قفل نشه و نپیچه. چرخش روی توپ پا باشه، نه روی کل کف. آهسته شروع کن و اگه درد ادامه داشت قطع کن و مربی یا پزشک ببین."],
    ["موقع «تغییر گارد» تعادلم رو از دست می‌دم.", "کوچیک و کنترل‌شده تغییر بده؛ سر ثابت و بدن پایین. اول بدون دست و آهسته، بعد با گارد. نذار پاها از هم خیلی دور یا خیلی نزدیک بشن. تمرین چپ-راست جلوی آینه خیلی کمک می‌کنه."],
    ["«گردش دورانی» رو نمی‌تونم و گیج می‌شم.", "قدم‌های ریز بردار و فاصله‌ت با هدف ثابت باشه. پای بیرونی اول می‌ره و پای داخلی دنبالش. نگاهت روی هدف باشه، نه روی پاهات. اول یه جهت چند بار، بعد جهت مخالف."],
    ["وقتی جابجایی‌ها رو ترکیب می‌کنم گم می‌شم.", "دو حرکت ثابت انتخاب کن (مثلاً جلو و چپ) و چند بار تکرار کن؛ بعد سه حرکت. با شمردن یا موزیک ریتم بده. «شدو ریتمیک» توی اپ برای همین مناسبه. سرعت رو وقتی بالا ببر که فرمت خراب نشه."],
    ["اسلیپ چطوره؟ سرم چقدر باید جابجا بشه؟", "اسلیپ یعنی جا خالی دادن از کنار ضربه. فقط به اندازه‌ی یه عرض سر، حدود ده سانت، با چرخش کمر و کمی خم زانو. سر رو از خط ضربه بیرون ببر، نه این‌که بدنت بیفته. چشم‌ها روی حریف و دست‌ها توی گارد بمونه."],
    ["موقع اسلیپ از کمر خم می‌شم یا چشمم رو می‌بندم.", "حرکت از زانو و چرخش کمره، نه خم کردن کمر. چشم‌ها باز و رو به حریف. بعد از اسلیپ همون مسیر برگرد وسط. جلوی آینه یا با یه طناب افقی که سرت زیرش بره تمرین کن."],
    ["پول‌بک که می‌زنم تعادلم رو از دست می‌دم.", "فقط ده تا پانزده سانتی‌متر عقب برو و وزن رو بنداز روی پای عقب؛ از کمر به عقب خم نشو. دست‌ها گارد بمونن. اگه زیاد کش بیای، برگشتنت دیر می‌شه و نمی‌تونی ضدحمله بزنی."],
    ["روول کردن (جا خالی U شکل) رو نمی‌فهمم.", "برای ضربه‌های هوک و کمانی‌ه. زانو خم می‌شی، سر زیر ضربه یه مسیر U می‌کشه و از اون طرف بیرون می‌آد. دست‌ها بالا و نگاه به حریف. اول آروم و بدون حریف، بعد با شریک تمرین کن."],
    ["اسلیپ، روول و پول‌بک رو کِی کدوم بزنم؟", "جب و کراس مستقیم: اسلیپ یا پول‌بک. هوک و کمانی: روول. فاصله‌ی دور: پول‌بک. فاصله‌ی نزدیک: اسلیپ یا روول. اول هر کدوم رو جدا یاد بگیر، بعد ترکیبی‌هاش رو با شریک یا سایه تمرین کن."],
    ["بعد از دفاع نمی‌تونم ضدحمله بزنم.", "دفاع و ضدحمله یک حرکتن، نه دو تا. وقتی اسلیپ یا روول می‌زنی، وزن و لگن آماده‌ی ضربه‌ست. اول بعد از هر دفاع فقط یه جب یا کراس ساده بزن. تمرین‌های ترکیبی «اسلیپ + روول» توی فصل برای همینه."],
    ["پاهام وسط جابجایی زود خسته می‌شن.", "بخشی‌ش قدرت پاست: اسکات، لانج و طناب‌زنی رو توی برنامه‌ها اضافه کن. بخشی هم قدم‌های درشته؛ قدم کوچیک انرژی کمتری می‌خوره. زانو همیشه کمی خم، ولی بیش از حد پایین نرو."],
    ["احساس می‌کنم جابجایی‌هام هماهنگ نیست.", "از خودت فیلم بگیر و کنار ویدیوی مربی بذار. معمولاً می‌بینی قدم بزرگه، گارد باز می‌شه یا سر بالا و پایین می‌ره. یه نکته رو هر هفته اصلاح کن، نه همه‌ش رو با هم."],
  ],
};
Object.keys(COACH_MORE).forEach((k) => {
  COACH_BY_CHAPTER[k] = [...COACH_BY_CHAPTER[k], ...COACH_MORE[k].map(([q, a]) => ({ q: tr(q), a: tr(a) }))];
});


// صفحه‌ی اول «کمک مربی»: سه باکس فصل؛ با زدن هر کدوم، گزینه‌های همون فصل باز می‌شه
function CoachHub({ chapterNames, counts, legacyCount, onOpen, onBack }) {
  const boxes = COACH_CHAPTER_KEYS.map((k, i) => ({ key: k, n: i + 1, title: chapterNames[k], count: counts[k] }));
  if (legacyCount > 0) boxes.push({ key: "legacy", n: boxes.length + 1, title: tr("سایر موارد"), count: legacyCount });
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button
        onClick={onBack}
        style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
        className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-1">
        {tr("مربی کمکی")}
      </h1>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6 mb-4">
        {tr("فصلِ مربوط به مشکلت رو انتخاب کن")}
      </p>
      <div className="flex flex-col gap-3">
        {boxes.map((b) => (
          <button
            key={b.key}
            data-testid={`coach-box-${b.key}`}
            onClick={() => onOpen(b.key)}
            className="rounded-xl p-4 transition-all"
            style={{ background: "#17161A", border: "1px solid #4DA3FF", boxShadow: "0 0 12px rgba(77,163,255,0.45)", textAlign: "start" }}
          >
            <div className="flex items-center gap-3">
              <div className="rounded-full flex items-center justify-center shrink-0" style={{ width: "34px", height: "34px", background: "#44292E" }}>
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-sm font-bold">{b.n.toLocaleString(NUM_LOCALE)}</span>
              </div>
              <div className="flex-1">
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black block">{b.title}</span>
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs block mt-1">
                  {tr("{n} مورد", { n: b.count.toLocaleString(NUM_LOCALE) })}
                </span>
              </div>
              <span style={{ color: "#F3EEE6" }} className="text-sm shrink-0">{APP_DIR === "rtl" ? "‹" : "›"}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- Screen: آکاردئون قابل استفاده مجدد (سوالات متداول / مربی کمکی) ----------
// ---------- ویرایش متن صفحه‌های اطلاعاتی (فقط ادمین) ----------
// نکات کلیدی / سوالات متداول / مربی کمکی / قوانین و مقررات / درباره آکادمی.
// ادمین می‌تونه متن هر باکس (عنوان و توضیح) رو عوض کنه، باکس جدید اضافه یا حذف کنه، یا به متن پیش‌فرض برگرده.
// این بخش عمداً بدون JSX نوشته شده تا کد app.jsx و app.js دقیقاً یکی باشه.
const CONTENT_FONT = { fontFamily: "Vazirmatn, sans-serif" };

async function apiFetchContent() {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-content");
    try {
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/settings/content`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return {};
    return data.content || {};
  } catch {
    return {};
  }
}

async function apiSaveContent(token, section, value) {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-content");
    let all = {};
    try {
      all = stored ? JSON.parse(stored) : {};
    } catch {
      all = {};
    }
    all[section] = value;
    await AppStorage.set("demo-content", JSON.stringify(all));
    return value;
  }
  const res = await apiFetch(`${API_BASE_URL}/settings/content/${section}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(typeof value === "string" ? { text: value } : { items: value }),
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره‌ی متن با خطا مواجه شد"));
  return data.value;
}

async function apiResetContent(token, section) {
  if (DEMO_MODE) {
    const stored = await AppStorage.get("demo-content");
    try {
      const all = stored ? JSON.parse(stored) : {};
      delete all[section];
      await AppStorage.set("demo-content", JSON.stringify(all));
    } catch {
      // نادیده گرفته می‌شه
    }
    return;
  }
  const res = await apiFetch(`${API_BASE_URL}/settings/content/${section}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("بازگشت به متن پیش‌فرض با خطا مواجه شد"));
}

// kind: "qa" (عنوان + توضیح) | "text" (فقط یک متن، مثل نکات کلیدی) | "paragraph" (یک متن بلند، مثل درباره آکادمی)
function ContentEditor({ kind, title, initial, onSave, onReset, onCancel }) {
  const h = React.createElement;
  const isQA = kind === "qa";
  const isPara = kind === "paragraph";
  const [draft, setDraft] = useState(() =>
    isPara
      ? String(initial || "")
      : (initial || []).map((it) => (isQA ? { q: (it && it.q) || "", a: (it && it.a) || "" } : { text: typeof it === "string" ? it : (it && it.text) || "" }))
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(-1);
  const [confirmReset, setConfirmReset] = useState(false);

  const setField = (idx, field, value) => setDraft((d) => d.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));

  const save = async () => {
    setError("");
    let value;
    if (isPara) {
      value = String(draft).trim();
      if (!value) {
        setError(tr("متن نمی‌تونه خالی باشه"));
        return;
      }
    } else {
      const cleaned = [];
      for (const it of draft) {
        if (isQA) {
          const q = it.q.trim();
          const a = it.a.trim();
          if (!q && !a) continue;
          if (!q || !a) {
            setError(tr("برای هر باکس هم عنوان و هم توضیح لازمه"));
            return;
          }
          cleaned.push({ q, a });
        } else {
          const t = it.text.trim();
          if (t) cleaned.push(t);
        }
      }
      value = cleaned;
    }
    setBusy(true);
    try {
      await onSave(value);
      onCancel();
    } catch (e) {
      setError((e && e.message) || tr("ذخیره نشد؛ دوباره امتحان کن"));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onReset();
      onCancel();
    } catch (e) {
      setError((e && e.message) || tr("انجام نشد؛ دوباره امتحان کن"));
      setConfirmReset(false);
    } finally {
      setBusy(false);
    }
  };

  const area = (value, onChange, rows, placeholder, testId) =>
    h("textarea", {
      value,
      rows,
      placeholder,
      dir: APP_DIR,
      "data-testid": testId,
      onChange: (e) => onChange(e.target.value),
      className: "w-full rounded-lg p-2 text-sm leading-7 outline-none",
      style: { ...CONTENT_FONT, color: "#F3EEE6", background: "#0B0B0D", border: "1px solid rgba(77,163,255,0.5)", resize: "vertical" },
    });

  const smallBtn = (label, onClick, style, testId) =>
    h("button", { onClick, disabled: busy, "data-testid": testId, className: "rounded-lg px-3 py-1.5 text-xs font-bold", style: { ...CONTENT_FONT, ...style } }, label);

  const topBar = h(
    "div",
    { className: "flex items-center justify-between gap-2 mb-4" },
    smallBtn(tr("› انصراف"), onCancel, { color: "#0B0B0D", background: "#DAD6CE" }, "content-cancel"),
    smallBtn(busy ? tr("در حال ذخیره…") : tr("ذخیره"), save, { color: "#0B0B0D", background: "#4DA3FF" }, "content-save")
  );

  const cards = isPara
    ? [h("div", { key: "p" }, area(draft, setDraft, 18, tr("متن..."), "content-paragraph"))]
    : draft.map((it, i) =>
        h(
          "div",
          { key: i, className: "rounded-xl p-3 flex flex-col gap-2", style: { background: "#17161A", border: "1px solid #4DA3FF" } },
          h(
            "div",
            { className: "flex items-center justify-between" },
            h("span", { style: { fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }, className: "text-xs font-bold" }, i + 1),
            h(
              "button",
              {
                onClick: () => {
                  if (confirmDel === i) {
                    setDraft((d) => d.filter((_, k) => k !== i));
                    setConfirmDel(-1);
                  } else {
                    setConfirmDel(i);
                  }
                },
                disabled: busy,
                className: "rounded-lg px-2 py-1 text-[11px] font-bold",
                style: { ...CONTENT_FONT, color: "#fff", background: confirmDel === i ? "#D91E2B" : "#3a393e" },
              },
              confirmDel === i ? tr("تایید حذف") : tr("حذف")
            )
          ),
          isQA
            ? [
                h("div", { key: "q" }, area(it.q, (v) => setField(i, "q", v), 2, tr("عنوان (سوال)"), "content-q-" + i)),
                h("div", { key: "a" }, area(it.a, (v) => setField(i, "a", v), 5, tr("توضیح (جواب)"), "content-a-" + i)),
              ]
            : h("div", null, area(it.text, (v) => setField(i, "text", v), 3, tr("متن"), "content-text-" + i))
        )
      );

  return h(
    "div",
    { className: "flex-1 overflow-y-auto px-5 pt-3 pb-10", dir: APP_DIR, "data-testid": "content-editor" },
    topBar,
    h("h1", { style: { ...CONTENT_FONT, color: "#F3EEE6" }, className: "text-lg font-black mb-1" }, tr("ویرایش: ") + title),
    h("p", { style: { ...CONTENT_FONT, color: "#F3EEE6" }, className: "text-xs mb-4 leading-6" }, tr("تغییرها بعد از «ذخیره» برای همه‌ی کاربرها اعمال می‌شه.")),
    error && h("p", { style: { ...CONTENT_FONT, color: "#ff6b6b" }, className: "text-xs mb-3" }, error),
    h("div", { className: "flex flex-col gap-3" }, cards),
    !isPara &&
      h(
        "button",
        {
          onClick: () => setDraft((d) => [...d, isQA ? { q: "", a: "" } : { text: "" }]),
          disabled: busy,
          "data-testid": "content-add",
          className: "w-full rounded-xl py-3 mt-3 text-sm font-bold",
          style: { ...CONTENT_FONT, color: "#4DA3FF", background: "#2D3540", border: "1px dashed #4DA3FF" },
        },
        tr("+ افزودن باکس جدید")
      ),
    h(
      "button",
      {
        onClick: reset,
        disabled: busy,
        "data-testid": "content-reset",
        className: "w-full rounded-xl py-2 mt-6 text-xs font-bold",
        style: { ...CONTENT_FONT, color: confirmReset ? "#fff" : "#8A8790", background: confirmReset ? "#D91E2B" : "transparent", border: "1px solid #3a393e" },
      },
      confirmReset ? tr("مطمئنی؟ دوباره بزن تا همه‌ی ویرایش‌ها پاک بشه") : tr("بازگشت به متن پیش‌فرض اپ")
    )
  );
}

// صفحه‌ی اطلاعاتی + دکمه‌ی «ویرایش» (فقط برای ادمین)
// ---------- راهنمای اپ: پیام خوش‌آمد + حباب راهنمای هر صفحه (مثل پیامک، با فلش کوتاه) ----------
const GUIDE_STORE = { key: "", subs: new Set() };
function setGuideKey(k) { GUIDE_STORE.key = k; GUIDE_STORE.subs.forEach((f) => f()); }
function useGuideKey(k) { useEffect(() => { setGuideKey(k); return () => setGuideKey(""); }, [k]); }
const G_MENU = "#root div.w-12 > button.rounded-lg";
const G_SC = (k) => `[data-testid=shortcut-${k}]`;
const GUIDES = {
  home: [
    { sel: G_MENU, t: "منوی اصلی", x: "همه‌ی بخش‌ها این‌جاست: آموزش‌ها، کمک مربی، نکات کلیدی، قوانین، پروفایل و اشتراک." },
    { sel: G_SC("drills"), t: "تمرینات پیشرفته", x: "کال‌اوت، شدو ریتمیک، تقویت شوک ضربات و دویدن با GPS؛ برای واکنش، ریتم، قدرت و استقامت." },
    { sel: G_SC("programs"), t: "برنامه‌ها", x: "ده‌ها برنامه‌ی آماده: تناسب اندام، قدرت، استقامت، دویدن و بوکس؛ با ویدیوی آموزشی هر حرکت." },
    { sel: G_SC("journey"), t: "مسیر من", x: "برنامه‌ی ۱۰۰ روزه‌ی شخصی. سطح، هدف و محدودیت‌هات رو بده تا برات بچینه." },
    { sel: G_SC("timer"), t: "تایمر تمرین", x: "راند، استراحت و آماده‌سازی دلخواه برای سایه‌زنی و کار با کیسه." },
    { sel: G_SC("boxsci"), t: "علوم بوکس", x: "قوانین مسابقات، داوری، رده‌های وزنی و مسیر حرفه‌ای شدن." },
    { t: "ویدیوهای آموزشی", x: "دوره‌های ویدیویی پایین همین صفحه‌ان. از فصل اول شروع کن و مرحله‌به‌مرحله برو جلو." },
  ],
  menu: [{ t: "منو", x: "از این‌جا به هر بخش می‌رسی. اگه خواستی دوباره راهنما رو ببینی، «راهنمای اپ» همین‌جاست." }],
  drills: [
    { sel: G_SC("cond"), t: "کاندیشنینگ بوکس", x: "برنامه‌های آمادگی جسمانی مخصوص بوکسور: استقامت راند، سرعت و قدرت." },
    { sel: G_SC("callout"), t: "کال‌اوت بوکس", x: "مربی کد صدا می‌زنه؛ بعد از زنگ اجرا کن و تا پایان شمارش معکوس نگه‌دار." },
    { sel: G_SC("rhythm"), t: "شدو ریتمیک", x: "مربی با ریتم کف می‌زنه؛ همون تعداد و ریتم رو با ترکیب دلخواه اجرا کن." },
    { sel: G_SC("shock"), t: "تقویت شوک ضربات", x: "دایره‌ی سبز روشن می‌شه و بوق می‌زنه؛ همون ضربه رو بزن و محکم ببند." },
    { sel: G_SC("run"), t: "دویدن", x: "مسافت، سرعت و مسیر روی نقشه با GPS؛ برنامه‌های اینتروال و استقامتی. (ویژه‌ی اشتراک)" },
  ],
  "drills:hub": [{ t: "کال‌اوت", x: "اول توضیحات هر بخش رو بخون. مربی یه دسته کد پخش می‌کنه، زنگ می‌خوره و شمارش معکوس شروع می‌شه؛ همون‌موقع ترکیب رو اجرا کن." }],
  "drills:cond": [{ t: "کاندیشنینگ", x: "یه برنامه انتخاب کن، سطح و زمان رو ببین و تایمر رو شروع کن. هر حرکت ویدیوی خودش رو داره." }],
  "drills:rhythm": [{ t: "شدو ریتمیک", x: "سطح رو انتخاب کن. هر کف یه ضربه‌ست و مکث، دسته‌ها رو جدا می‌کنه. بعد از زنگ، ترکیب خودت رو اجرا کن." }],
  "drills:shock": [{ t: "شوک ضربات", x: "سه حالت داره: تکی، اتصال دو ضربه‌ی همجنس و حرفه‌ای. دست رو باز نگه دار و موقع برخورد محکم ببند." }],
  "drills:run": [{ t: "دویدن", x: "با لمس «شروع» ثبت می‌شه. بالای صفحه زمان، کیلومتر و سرعت؛ پایین، دکمه‌ی توقف و قفل صفحه. تنظیمات با فلش بالای صفحه باز می‌شه." }],
  programs: [{ t: "برنامه‌های تخصصی", x: "یه دسته انتخاب کن، بعد برنامه‌ی هم‌سطح خودت رو شروع کن. روی هر حرکت بزنی ویدیوی آموزشیش رو می‌بینی." }],
  journey: [{ t: "مسیر ۱۰۰ روزه", x: "اول تنظیمات رو پر کن (سطح، هدف، محدودیت‌ها). هر روز تمرین اون روز رو انجام بده تا مربع‌ها سبز بشن و مدال بگیری." }],
  timer: [{ t: "تایمر تمرین", x: "تعداد راند، مدت هر راند و استراحت رو تنظیم کن. در آخر هر راند هشدار ۱۰ ثانیه‌ای هم می‌شنوی." }],
  boxsci: [{ t: "علوم ضروری بوکس", x: "قوانین، داوری، رده‌های وزنی، انواع مسابقات و مسیر پیشرفت. هر مورد رو باز کن و بخون." }],
  "info-coach": [{ t: "کمک مربی", x: "اگه تو گارد، ضربات یا جابجایی مشکلی داشتی، فصلش رو انتخاب کن؛ سوال‌هات احتمالاً با جواب مربی اون‌جاست." }],
  "info-tips": [{ t: "نکات کلیدی", x: "نکته‌ها دسته‌بندی شدن. می‌تونی جستجو کنی یا هر بخش رو باز کنی؛ بالای صفحه «نکته‌ی امروز» هم هست." }],
  "info-faq": [{ t: "سوالات متداول", x: "جواب سوال‌های رایج درباره‌ی اپ، اشتراک و تمرین‌ها." }],
  "info-gear": [{ t: "وسایل بوکس", x: "هر وسیله رو بزن تا ببینی برای چیه و چطور انتخابش کنی." }],
  "info-rules": [{ t: "قوانین و مقررات", x: "قوانین استفاده از اپ و تمرین ایمن. حتماً یه بار بخونش." }],
  "info-about": [{ t: "درباره‌ی ما", x: "با آکادمی بوکس ناصری و راه‌های ارتباطی آشنا شو." }],
  profile: [{ t: "پروفایل", x: "اسم، عکس و یادآور روزانه رو این‌جا تنظیم کن. زمان تمرین و درس‌های انجام‌شده هم دیده می‌شن." }],
  reminder: [{ t: "یادآور روزانه", x: "ساعت تمرینت رو انتخاب کن تا هر روز یادآوری بشی؛ ثبات از هر چیزی مهم‌تره." }],
  subscription: [{ t: "اشتراک", x: "با اشتراک، تمرینات پیشرفته، دویدن، مسیر من و بقیه‌ی برنامه‌ها کامل باز می‌شن. پلن مناسبت رو انتخاب کن." }],
  shops: [{ t: "فروشگاه‌های معتبر", x: "فروشگاه‌های همکار آکادمی ناصری. روی هر فروشگاه بزن تا عکس‌ها و مشخصاتش رو ببینی و از دکمه‌ی پایین صفحه به اینستاگرام یا سایتش بری." }],
  stats: [{ t: "آمار و دستاوردها", x: "ردیف روزانه، سطح، نمودار هفته و تقویم ۵ هفته‌ی اخیر. هر تمرین ثبت می‌شه و دستاورد باز می‌کنه؛ هدف روزانه رو هم همین‌جا تنظیم کن." }],
  "info-privacy": [{ t: "حریم خصوصی", x: "ببین چه اطلاعاتی ذخیره می‌شه و چرا. دکمه‌های بالای صفحه سابقه‌ی دویدن و آمارت رو پاک می‌کنن." }],
  curriculum: [{ t: "فصل‌های آموزش", x: "درس‌ها به ترتیبن. هر درس رو ببین، تکرار کن و بعد برو سراغ بعدی؛ درس انجام‌شده علامت می‌خوره." }],
  lesson: [{ t: "ویدیوی درس", x: "ویدیو رو چند بار ببین و جلوی آینه تکرار کن. سرعت پخش و زیرنویس از دکمه‌های پایین ویدیو قابل تنظیمه." }],
  "support-list": [{ t: "پشتیبانی", x: "هر سوال یا مشکلی داشتی این‌جا بنویس تا تیم پشتیبانی جواب بده." }],
};
const guideId = (k) => (k.startsWith("curriculum-") ? "curriculum" : k);
const WELCOME_MSGS = [
  (n) => `سلام ${n}! 👋 به آکادمی بوکس ناصری خوش اومدی.`,
  () => "اینجا از گارد و اولین جب تا ترکیب‌های حرفه‌ای رو قدم‌به‌قدم، با ویدیو و تمرین یاد می‌گیری. 🥊",
  () => "تمرین‌های پیشرفته، برنامه‌های آماده، مسیر ۱۰۰ روزه، دویدن با GPS و کمک مربی، همه همین‌جاست.",
  () => "الان یه تور کوتاه بهت نشون می‌دم. بعدش هر صفحه‌ای که بار اول بری، یه پیام راهنما هم داره. 🚀",
];
function GuideLayer({ step, menuOpen, name }) {
  const [seen, setSeen] = useState(null);
  const [override, setOverride] = useState(GUIDE_STORE.key);
  const [idx, setIdx] = useState(-1);
  const [typing, setTyping] = useState(false);
  const [rect, setRect] = useState(null);
  const [welcome, setWelcome] = useState(false);
  const [wn, setWn] = useState(0);
  const [vw, setVw] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => { const f = () => setOverride(GUIDE_STORE.key); GUIDE_STORE.subs.add(f); return () => GUIDE_STORE.subs.delete(f); }, []);
  useEffect(() => { AppStorage.get("guide_seen_v1").then((v) => { try { setSeen(v ? JSON.parse(v) : {}); } catch { setSeen({}); } }); }, []);
  useEffect(() => { const f = () => setVw({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const save = (o) => { setSeen(o); AppStorage.set("guide_seen_v1", JSON.stringify(o)); };
  useEffect(() => { window.__replayGuide = () => { save({}); setIdx(-1); setWn(0); setWelcome(true); }; return () => { window.__replayGuide = null; }; });
  const key = menuOpen ? "menu" : override || step;
  const gid = guideId(key);
  const steps = GUIDES[gid] || GUIDES[key];
  const active = seen && !welcome && steps && !seen[gid] && (key !== "home" || seen.welcome);
  // پیام خوش‌آمد فقط یک بار، روی هوم
  useEffect(() => { if (seen && step === "home" && !menuOpen && !seen.welcome && !welcome) setWelcome(true); }, [seen, step, menuOpen]);
  useEffect(() => {
    if (!welcome) return;
    setWn(0); setTyping(true);
    const timers = [];
    WELCOME_MSGS.forEach((_, i) => { timers.push(setTimeout(() => { setWn(i + 1); setTyping(i < WELCOME_MSGS.length - 1); }, 900 + i * 1500)); });
    return () => timers.forEach(clearTimeout);
  }, [welcome]);
  useEffect(() => {
    if (!active) { setIdx(-1); return; }
    const t = setTimeout(() => { setIdx(0); setTyping(true); }, 700);
    return () => clearTimeout(t);
  }, [active, gid]);
  useEffect(() => {
    if (idx < 0) return;
    setRect(null);
    const st = steps[idx], t1 = setTimeout(() => {
      const el = st.sel && document.querySelector(st.sel);
      if (el) { el.scrollIntoView({ block: "center", behavior: "instant" }); const r = el.getBoundingClientRect(); setRect(r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null); }
      setTyping(true);
    }, 180);
    const t2 = setTimeout(() => setTyping(false), 750);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [idx, gid, vw.w]);
  const finishWelcome = (tour) => { save({ ...seen, welcome: true, ...(tour ? {} : { home: true }) }); setWelcome(false); };
  const done = () => { save({ ...seen, [gid]: true }); setIdx(-1); };
  const skipAll = () => { const o = { welcome: true }; Object.keys(GUIDES).forEach((k) => { o[k] = true; }); save(o); setIdx(-1); setWelcome(false); };
  useBackStep(idx >= 0 || welcome, () => (welcome ? finishWelcome(false) : done()));
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const css = "@keyframes gPop{0%{transform:translateY(18px) scale(.9);opacity:0}70%{transform:translateY(-3px) scale(1.02);opacity:1}100%{transform:none;opacity:1}}@keyframes gArrow{0%,100%{transform:translateY(0)}50%{transform:translateY(6px)}}@keyframes gRing{0%{transform:scale(.97);opacity:.95}100%{transform:scale(1.12);opacity:0}}@keyframes gDot{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}@keyframes gFloat{0%{transform:translateY(0) scale(1);opacity:0}15%{opacity:.7}100%{transform:translateY(-110vh) scale(.5);opacity:0}}@keyframes gHalo{0%,100%{transform:translate(-15%,-8%) scale(1)}50%{transform:translate(30%,22%) scale(1.25)}}@keyframes gShine{0%{transform:translateX(-120%)}100%{transform:translateX(220%)}}@keyframes gLogo{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}";
  const Dots = () => <span className="inline-flex gap-1" aria-label="typing">{[0, 1, 2].map((i) => <i key={i} style={{ width: 7, height: 7, borderRadius: 4, background: "#CFC9BF", display: "inline-block", animation: `gDot 1s ${i * 0.15}s infinite` }} />)}</span>;
  if (welcome) {
    const nm = name || "قهرمان";
    return (
      <div data-testid="welcome" dir={APP_DIR} className="fixed inset-0 flex flex-col items-center px-5 overflow-y-auto" style={{ ...F, zIndex: 6000, background: "radial-gradient(120% 90% at 50% 30%, #1a1014 0%, #070608 60%, #000 100%)", color: "#F3EEE6", paddingTop: "max(28px, env(safe-area-inset-top))", paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
        <style>{css}</style>
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
          {[["0%", "5%", "217,30,43", 0.28, "21s"], ["45%", "45%", "243,238,230", 0.1, "27s"], ["-10%", "60%", "150,20,60", 0.26, "33s"]].map(([l, t, rgb, a, d], i) => <div key={i} style={{ position: "absolute", left: l, top: t, width: 360, height: 360, borderRadius: "50%", background: `radial-gradient(circle, rgba(${rgb},${a}) 0%, transparent 70%)`, animation: `gHalo ${d} ease-in-out infinite` }} />)}
          {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ position: "absolute", bottom: -20, left: `${(i * 37) % 100}%`, width: 4 + (i % 3) * 2, height: 4 + (i % 3) * 2, borderRadius: 4, background: i % 2 ? "#FF4A57" : "#F3EEE6", animation: `gFloat ${9 + (i % 5) * 2}s ${i * 0.7}s linear infinite` }} />)}
        </div>
        <img src="assets/naseri-logo-text.webp" alt="Naseri Boxing Academy" draggable={false} className="relative mt-4" style={{ width: "min(70vw, 280px)", animation: "gLogo .9s cubic-bezier(.2,.9,.3,1.2) both" }} />
        <div className="relative w-full flex flex-col gap-3 mt-6" style={{ maxWidth: 380 }}>
          {WELCOME_MSGS.slice(0, wn).map((m, i) => (
            <div key={i} className="flex gap-2 items-end" style={{ animation: "gPop .55s cubic-bezier(.2,.9,.3,1.2) both" }}>
              <span className="shrink-0 flex items-center justify-center rounded-full text-lg" style={{ width: 36, height: 36, background: "#D91E2B" }}>🥊</span>
              <div className="rounded-2xl px-4 py-3 text-sm leading-7 font-bold" style={{ background: "#1E1D22", border: "1px solid #3a3840", borderBottomRightRadius: 6 }}>{m(nm)}</div>
            </div>
          ))}
          {typing && wn < WELCOME_MSGS.length && (
            <div className="flex gap-2 items-end"><span className="shrink-0 flex items-center justify-center rounded-full text-lg" style={{ width: 36, height: 36, background: "#D91E2B" }}>🥊</span><div className="rounded-2xl px-4 py-3" style={{ background: "#1E1D22", border: "1px solid #3a3840" }}><Dots /></div></div>
          )}
        </div>
        {wn >= WELCOME_MSGS.length && (
          <div className="relative w-full flex flex-col gap-2 mt-6" style={{ maxWidth: 380, animation: "gPop .6s both" }}>
            <button onClick={() => finishWelcome(true)} data-testid="welcome-go" className="relative overflow-hidden rounded-2xl py-4 text-lg font-black" style={{ background: "linear-gradient(90deg,#D91E2B,#FF4A57)", color: "#fff" }}>
              بزن بریم! 🚀
              <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, width: 60, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)", animation: "gShine 2.4s infinite" }} />
            </button>
            <button onClick={() => finishWelcome(false)} className="py-2 text-xs font-bold" style={{ color: "#CFC9BF" }}>بعداً</button>
          </div>
        )}
      </div>
    );
  }
  if (idx < 0 || !steps) return null;
  const st = steps[idx], last = idx === steps.length - 1;
  const bw = Math.min(330, vw.w - 24);
  const cx = rect ? rect.x + rect.w / 2 : vw.w / 2;
  const left = Math.max(12, Math.min(vw.w - bw - 12, cx - bw / 2));
  const below = rect ? rect.y + rect.h / 2 < vw.h * 0.55 : true;
  const top = rect ? (below ? rect.y + rect.h + 22 : undefined) : Math.max(80, vw.h * 0.3);
  const bottom = rect && !below ? vw.h - rect.y + 22 : undefined;
  const pad = 6;
  return (
    <div data-testid="guide" dir={APP_DIR} className="fixed inset-0" style={{ ...F, zIndex: 5000 }}>
      <style>{css}</style>
      {rect ? (<>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: Math.max(0, rect.y - pad), background: "rgba(0,0,0,.72)" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: rect.y + rect.h + pad, bottom: 0, background: "rgba(0,0,0,.72)" }} />
        <div style={{ position: "absolute", left: 0, width: Math.max(0, rect.x - pad), top: rect.y - pad, height: rect.h + pad * 2, background: "rgba(0,0,0,.72)" }} />
        <div style={{ position: "absolute", left: rect.x + rect.w + pad, right: 0, top: rect.y - pad, height: rect.h + pad * 2, background: "rgba(0,0,0,.72)" }} />
        <div style={{ position: "absolute", left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2, borderRadius: 18, border: "3px solid #FF4A57", animation: "gRing 1.4s ease-out infinite" }} />
        <div style={{ position: "absolute", left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2, borderRadius: 18, border: "2px solid #FF4A57" }} />
      </>) : <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.72)" }} />}
      <div key={gid + idx} style={{ position: "absolute", left, top, bottom, width: bw, animation: "gPop .5s cubic-bezier(.2,.9,.3,1.2) both" }}>
        {rect && <div aria-hidden="true" style={{ position: "absolute", [below ? "top" : "bottom"]: -14, left: Math.max(18, Math.min(bw - 30, cx - left - 8)), width: 0, height: 0, borderLeft: "9px solid transparent", borderRight: "9px solid transparent", [below ? "borderBottom" : "borderTop"]: "14px solid #1E1D22", animation: "gArrow 1s ease-in-out infinite", ...(below ? {} : { animationDirection: "reverse" }) }} />}
        <div className="rounded-3xl p-4" style={{ background: "linear-gradient(160deg,#26242A,#17161A)", border: "1px solid #4a4850", color: "#F3EEE6" }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="flex items-center justify-center rounded-full text-base" style={{ width: 32, height: 32, background: "#D91E2B" }}>🥊</span>
            <span className="text-sm font-black flex-1">{st.t}</span>
            <span className="text-[11px]" style={{ color: "#CFC9BF" }}>{idx + 1}/{steps.length}</span>
          </div>
          <div className="text-sm leading-7 min-h-[48px]">{typing ? <Dots /> : st.x}</div>
          <div className="flex items-center gap-2 mt-3">
            <button onClick={() => (last ? done() : setIdx(idx + 1))} data-testid="guide-next" className="flex-1 rounded-xl py-2.5 text-sm font-black" style={{ background: "#D91E2B", color: "#fff" }}>{last ? "فهمیدم ✓" : "بعدی ‹"}</button>
            {!last && <button onClick={done} className="rounded-xl px-3 py-2.5 text-xs font-bold" style={{ background: "#2c2a31", color: "#CFC9BF" }}>رد کردن</button>}
          </div>
          <button onClick={skipAll} className="w-full text-[11px] pt-2" style={{ color: "#8A8790" }}>دیگه راهنما نشون نده</button>
        </div>
      </div>
    </div>
  );
}

function TipsScreen({ title, items, onBack, headerExtra }) {
  const [open, setOpen] = useState(0);
  const [q, setQ] = useState("");
  useBackStep(q !== "", () => setQ(""));
  const sections = useMemo(() => {
    const out = [];
    (items || []).forEach((raw) => {
      const t = typeof raw === "string" ? raw : raw.text;
      if (t.startsWith("## ")) out.push({ title: t.slice(3), tips: [] });
      else { if (!out.length) out.push({ title: "نکات", tips: [] }); out[out.length - 1].tips.push(t); }
    });
    return out;
  }, [items]);
  const all = sections.flatMap((s) => s.tips);
  const today = all[new Date().getDate() % (all.length || 1)];
  const query = q.trim();
  const F = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };
  const shown = sections.map((s, i) => ({ ...s, i, tips: query ? s.tips.filter((t) => t.includes(query) || s.title.includes(query)) : s.tips })).filter((s) => s.tips.length);
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8" dir={APP_DIR}>
      <button onClick={onBack} style={{ ...F, color: "#0B0B0D", background: "#DAD6CE" }} className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block">{tr("› بازگشت")}</button>
      <h1 style={F} className="text-lg font-black mb-1">{title}</h1>
      <div style={{ ...F, color: "#CFC9BF" }} className="text-xs mb-3">{all.length} نکته در {sections.length} بخش</div>
      {headerExtra}
      {today && !query && (
        <div className="rounded-2xl p-4 mb-3" style={{ background: "linear-gradient(135deg,#3a0d12,#17161A)", border: "1px solid #D91E2B" }}>
          <div style={{ ...F, color: "#F5C84B" }} className="text-xs font-black mb-1">💡 {tr("نکته‌ی امروز")}</div>
          <div style={F} className="text-sm leading-7 font-bold">{today}</div>
        </div>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("جستجو در نکات")} className="w-full rounded-xl px-4 py-3 mb-3 text-sm" style={{ ...F, background: "#17161A", border: "1px solid #3a3840", outline: "none" }} />
      {query && !shown.length && <div style={{ ...F, color: "#CFC9BF" }} className="text-sm text-center py-6">چیزی پیدا نشد</div>}
      <div className="flex flex-col gap-3">
        {shown.map((s) => {
          const isOpen = query || open === s.i;
          return (
            <div key={s.i} className="rounded-xl overflow-hidden" style={{ background: "#17161A", border: `1px solid ${isOpen ? "#4DA3FF" : "#3a3840"}` }}>
              <button onClick={() => setOpen(open === s.i ? -1 : s.i)} className="w-full flex items-center gap-3 p-3 text-start" data-testid={"tips-sec-" + s.i}>
                <span className="shrink-0 flex items-center justify-center rounded-full text-xs font-black" style={{ width: 28, height: 28, background: "#3a1014", color: "#FF4A57" }}>{s.i + 1}</span>
                <span style={F} className="flex-1 text-sm font-black">{s.title}</span>
                <span style={{ ...F, color: "#CFC9BF" }} className="text-[11px]">{s.tips.length}</span>
                <span style={{ color: "#CFC9BF" }}>{isOpen ? "▲" : "▼"}</span>
              </button>
              {isOpen && (
                <div className="px-3 pb-3 flex flex-col gap-2" style={{ borderTop: "1px solid #2c2a31", paddingTop: 10 }}>
                  {s.tips.map((t, k) => (
                    <div key={k} className="flex gap-2 items-start">
                      <span style={{ color: "#39FF88", marginTop: 4 }} className="text-xs">✓</span>
                      <span style={F} className="text-sm leading-7">{t}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EditableContent({ kind, title, items, paragraph, isAdmin, onSave, onReset, onBack }) {
  const h = React.createElement;
  const [editing, setEditing] = useState(false);
  useBackStep(editing, () => setEditing(false));
  if (editing) {
    return h(ContentEditor, {
      kind,
      title,
      initial: kind === "paragraph" ? paragraph : items,
      onSave,
      onReset,
      onCancel: () => setEditing(false),
    });
  }
  const editBtn = isAdmin
    ? h(
        "button",
        {
          onClick: () => setEditing(true),
          "data-testid": "content-edit",
          className: "mb-4 rounded-lg px-3 py-1.5 text-xs font-bold",
          style: { ...CONTENT_FONT, color: "#0B0B0D", background: "#4DA3FF" },
        },
        tr("✎ ویرایش و افزودن (ادمین)")
      )
    : null;
  if (kind === "tips") return h(TipsScreen, { title, items, onBack, headerExtra: editBtn });
  if (kind === "qa") return h(AccordionScreen, { title, items, onBack, headerExtra: editBtn });
  return h(InfoScreen, { title, items, paragraph, onBack, headerExtra: editBtn });
}

function AccordionScreen({ title, items, onBack, headerExtra }) {
  const [openIndex, setOpenIndex] = useState(null);
  useBackStep(openIndex !== null, () => setOpenIndex(null));

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button
        onClick={onBack}
        style={{
          color: "#0B0B0D",
          fontFamily: "Vazirmatn, sans-serif",
          background: "#DAD6CE",
        }}
        className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>

      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-4">
        {title}
      </h1>
      {headerExtra}

      <div className="flex flex-col gap-3">
        {items.map((item, i) => {
          const isOpen = openIndex === i;
          return (
            <button
              key={i}
              onClick={() => setOpenIndex(isOpen ? null : i)}
              className="text-right rounded-xl p-3 transition-all"
              style={{
                background: "#17161A",
                border: "1px solid #4DA3FF",
                boxShadow: "0 0 12px rgba(77,163,255,0.45)",
              }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="rounded-full flex items-center justify-center shrink-0"
                  style={{ width: "26px", height: "26px", background: "#44292E" }}
                >
                  <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs font-bold">
                    {i + 1}
                  </span>
                </div>
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold flex-1">
                  {item.q}
                </span>
                <span style={{ color: "#F3EEE6" }} className="text-xs shrink-0">
                  {isOpen ? "▲" : "▼"}
                </span>
              </div>

              {isOpen && (
                <p
                  style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
                  className="text-xs leading-7 mt-3 pt-3"
                >
                  <span style={{ display: "block", borderTop: "1px solid rgba(77,163,255,0.25)", marginBottom: "10px" }} />
                  {item.a}
                </p>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Screen: Admin - User list ----------
// ---------- Screen: پشتیبانی - چت (هم برای کاربر عادی، هم برای ادمین وقتی یه گفتگوی خاص رو باز می‌کنه) ----------
const SUPPORT_BG_STYLE = { backgroundImage: "url(assets/support-bg.webp)", backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat" };

function SupportChatScreen({ title, subtitle, messages, myRole, status, onSend, onBack, onCloseChat, onReopenChat, onNewChat, defaultMessage, authToken, chatId, userIdentifier, onAddressSent }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [statusBusy, setStatusBusy] = useState(false);
  const scrollRef = useRef(null);
  const closed = status === "closed";

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const handleSend = async () => {
    const value = text.trim();
    if (!value || sending || closed) return;
    setSending(true);
    setSendError("");
    try {
      await onSend(value);
      setText("");
    } catch (err) {
      // متن توی فیلد می‌مونه تا کاربر دوباره امتحان کنه؛ دلیل خطا نشون داده می‌شه
      setSendError(err?.message || tr("ارسال پیام با خطا مواجه شد"));
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (fn) => {
    if (statusBusy) return;
    setStatusBusy(true);
    setSendError("");
    try {
      await fn();
    } catch (err) {
      setSendError(err?.message || tr("تغییر وضعیت گفتگو با خطا مواجه شد"));
    } finally {
      setStatusBusy(false);
    }
  };

  // وضعیت گفتگو فقط برای خودِ کاربر و فقط وقتی گفتگو بازه: بر اساس آخرین پیام مشخص می‌شه
  // که پیامش هنوز در حال بررسیه (زرد) یا پشتیبانی جواب داده (آبی)
  const lastMessage = messages.length ? messages[messages.length - 1] : null;
  const showStatusBanner = myRole === "user" && Boolean(lastMessage) && !closed;
  const isAnswered = lastMessage?.sender === "admin" || lastMessage?.sender === "bot";

  return (
    <div className="flex-1 flex flex-col min-h-0" dir={APP_DIR} style={SUPPORT_BG_STYLE}>
      <div className="px-5 pt-3 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-3">
          <button
            onClick={onBack}
            style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
            className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block"
          >
            {tr("› بازگشت")}</button>
          {myRole === "admin" && !closed && onCloseChat && (
            <button
              onClick={() => {
                if (window.confirm(tr("این گفتگو رو بسته اعلام کنی؟ کاربر دیگه نمی‌تونه توش پیام بده."))) changeStatus(onCloseChat);
              }}
              disabled={statusBusy}
              data-testid="close-chat"
              style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6" }}
              className="text-sm rounded-lg px-3 py-1.5 font-bold"
            >
              {tr("بستن گفتگو")}</button>
          )}
          {myRole === "admin" && closed && onReopenChat && (
            <button
              onClick={() => changeStatus(onReopenChat)}
              disabled={statusBusy}
              data-testid="reopen-chat"
              style={{ fontFamily: "Vazirmatn, sans-serif", background: "#17161A", color: "#4DA3FF", border: "1px solid #4DA3FF" }}
              className="text-sm rounded-lg px-3 py-1.5 font-bold"
            >
              {tr("باز کردن دوباره")}</button>
          )}
        </div>
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black">
          {title}
        </h1>
        {subtitle && (
          <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", direction: "ltr" }} className="text-xs mt-1">
            {subtitle}
          </p>
        )}
        {showStatusBanner && (
          <div
            className="mt-3 rounded-xl px-3.5 py-2.5 text-center"
            style={{
              background: isAnswered ? "rgba(28,111,209,0.15)" : "rgba(243,238,230,0.15)",
              border: `1px solid ${isAnswered ? "#1C6FD1" : "#F3EEE6"}`,
            }}
          >
            <span
              style={{ fontFamily: "Vazirmatn, sans-serif", color: isAnswered ? "#1C6FD1" : "#F3EEE6" }}
              className="text-xs font-bold"
            >
              {isAnswered ? tr("✓ پاسخ پشتیبان") : tr("⏳ پیام شما در حال بررسیه")}
            </span>
          </div>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-2 flex flex-col gap-2">
        {messages.length === 0 && (
          <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0" }} className="text-xs text-center mt-10">
            {tr("هنوز پیامی رد و بدل نشده. اولین پیام رو بفرست.")}</p>
        )}
        {messages.map((m, i) => {
          const isMine = m.sender === myRole;
          const showSenderLabel = myRole === "user" && !isMine && m.sender === "bot";
          return (
            <div key={i} className={`flex flex-col ${isMine ? "items-start" : "items-end"}`}>
              {showSenderLabel && (
                <span
                  style={{ fontFamily: "Vazirmatn, sans-serif", color: "#4DA3FF" }}
                  className="text-[10px] font-bold mb-1 px-1"
                >
                  {tr("🤖 پاسخ خودکار")}</span>
              )}
              {m.meta?.kind === "order" ? <ChatOrderCard order={m.meta} /> : (
              <div
                className="rounded-2xl px-3.5 py-2.5"
                style={{
                  maxWidth: "78%",
                  background: isMine ? "#D91E2B" : "#17161A",
                  border: isMine ? "none" : "1px solid #2a292e",
                }}
              >
                <p
                  style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
                  className="text-sm leading-6 whitespace-pre-wrap"
                >
                  {m.message}
                </p>
              </div>
              )}
              {m.createdAt && (
                <span
                  style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0", direction: "ltr" }}
                  className="text-[10px] mt-1 px-1"
                >
                  {formatMessageTime(m.createdAt)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {sendError && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#FF6B76" }} className="text-xs text-center px-4 pb-2 shrink-0 leading-6">
          {sendError}
        </p>
      )}

      {closed ? (
        <div className="px-4 py-3 shrink-0 text-center" style={{ borderTop: "1px solid #2a292e", background: "rgba(11,11,13,0.85)" }}>
          <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold mb-1">
            {tr("این گفتگو بسته شده.")}</p>
          <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0" }} className="text-xs leading-6">
            {myRole === "admin" ? tr("برای پاسخ دادن، اول دوباره بازش کن.") : tr("برای سوال جدید یه گفتگوی تازه شروع کن.")}</p>
          {myRole === "user" && onNewChat && (
            <button
              onClick={onNewChat}
              style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6" }}
              className="rounded-xl px-5 py-2.5 text-sm font-bold mt-3"
            >
              {tr("شروع گفتگوی جدید")}</button>
          )}
        </div>
      ) : (
        <div className="px-4 py-3 flex flex-col gap-2 shrink-0" style={{ borderTop: "1px solid #2a292e" }}>
        <ChatAddressBar authToken={authToken} isAdmin={myRole === "admin"} chatId={chatId} userIdentifier={userIdentifier} onSent={onAddressSent} />
        {defaultMessage && (
          <button
            onClick={() => setText(defaultMessage)}
            data-testid="default-msg-chip"
            className="rounded-xl px-3 py-2 text-xs text-start font-bold leading-6"
            style={{ fontFamily: "Vazirmatn, sans-serif", background: "rgba(77,163,255,0.12)", border: "1px solid rgba(77,163,255,0.55)", color: "#CFE3FF", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
          >
            {tr("پیام پیش‌فرض:")} {defaultMessage}
          </button>
        )}
        <div className="flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSend();
            }}
            placeholder={tr("پیامت رو بنویس...")}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#17161A", border: "1px solid #2a292e" }}
            className="flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none"
          />
          <button
            onClick={handleSend}
            disabled={sending}
            style={{
              fontFamily: "Vazirmatn, sans-serif",
              background: !sending ? "#D91E2B" : "#3a2226",
              color: !sending ? "#F3EEE6" : "#7a5a5d",
            }}
            className="rounded-xl px-4 py-2.5 text-sm font-bold shrink-0"
          >
            {tr("ارسال")}</button>
        </div>
        </div>
      )}
      {myRole === "user" && !closed && (
        <p
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0" }}
          className="text-[11px] text-center leading-5 px-6 pb-3 shrink-0"
        >
          {tr("پاسخ‌گویی تیم پشتیبانی ناصری معمولاً در کوتاه‌ترین زمان ممکن انجام می‌شه و حداکثر ظرف ۷۲ ساعت کاری پاسخ پیام شما داده خواهد شد.")}</p>
      )}
    </div>
  );
}

// ---------- دکمه‌ی شناور و زنده‌ی پشتیبانی (گوشه‌ی پایین صفحه‌ی هوم) ----------
function SupportFab({ onClick, badge }) {
  return (
    <div style={{ position: "absolute", left: 14, bottom: 96, zIndex: 40 }}>
      <style>{`
        @keyframes sfPulse { 0% { transform: scale(1); opacity: 0.55; } 70%, 100% { transform: scale(1.75); opacity: 0; } }
      `}</style>
      <span
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "#22C55E", animation: "sfPulse 2.2s ease-out infinite", pointerEvents: "none" }}
      />
      <span
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "#22C55E", animation: "sfPulse 2.2s ease-out 1.1s infinite", pointerEvents: "none" }}
      />
      <button
        onClick={onClick}
        aria-label={tr("پشتیبانی")}
        data-testid="support-fab"
        className="relative active:scale-95 transition-transform flex items-center justify-center"
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: "linear-gradient(145deg, #34D673 0%, #16A34A 100%)",
          border: "2px solid rgba(255,255,255,0.35)",
          color: "#FFFFFF",
        }}
      >
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
          <rect x="3" y="14" width="4" height="6" rx="2" />
          <rect x="17" y="14" width="4" height="6" rx="2" />
          <path d="M20 20c0 1.5-2 2-5 2h-2" />
        </svg>
        {badge && (
          <span
            data-testid="support-fab-badge"
            style={{ position: "absolute", top: -2, right: -2, width: 14, height: 14, borderRadius: "50%", background: "#D91E2B", border: "2px solid #0B0B0D" }}
          />
        )}
      </button>
    </div>
  );
}

// ---------- پشتیبانی: کارت یک گفتگو توی لیست (هم برای کاربر هم برای ادمین) ----------
function SupportChatCard({ chat, showIdentifier, isAdmin, onOpen }) {
  const closed = chat.status === "closed";
  const waiting = !closed && chat.lastSender === "user"; // کاربر پیام داده و هنوز جواب نگرفته
  const preview = chat.lastMessage || chat.firstMessage || "";
  return (
    <button
      onClick={() => onOpen(chat)}
      className="text-right rounded-xl p-3 w-full"
      style={{ background: "rgba(23,22,26,0.94)", border: `1px solid ${closed ? "#2a292e" : waiting ? "#D91E2B" : "#1C6FD1"}` }}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        {showIdentifier ? (
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", direction: "ltr" }} className="text-sm font-bold truncate">
            {chat.identifier}
          </span>
        ) : (
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold truncate">
            {tr("گفتگوی {n}", { n: Number(chat.id).toLocaleString(NUM_LOCALE) })}
          </span>
        )}
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0"
          style={{
            fontFamily: "Vazirmatn, sans-serif",
            color: closed ? "#9A97A0" : waiting ? "#F3EEE6" : "#8CC4FF",
            background: closed ? "#26252a" : waiting ? "#D91E2B" : "rgba(28,111,209,0.2)",
          }}
        >
          {closed ? tr("بسته‌شده") : isAdmin ? (waiting ? tr("منتظر پاسخ") : tr("فعال")) : waiting ? tr("در انتظار پاسخ") : tr("پاسخ داده شد")}
        </span>
      </div>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs truncate">
        {chat.lastSender === "admin" ? tr("پشتیبان: ") : chat.lastSender === "bot" ? tr("🤖 ") : chat.lastSender === "user" && isAdmin ? "" : chat.lastSender === "user" ? tr("شما: ") : ""}
        {preview}
      </p>
      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0", direction: "ltr", display: "inline-block" }} className="text-[10px] mt-1">
        {formatMessageTime(chat.lastAt)}
      </span>
    </button>
  );
}

// ---------- Screen: پشتیبانی - صفحه‌ی اول کاربر (گفتگوهای فعال و بسته‌شده) ----------
function SupportListScreen({ chats, loading, error, onOpen, onNew, onBack }) {
  const active = chats.filter((c) => c.status !== "closed");
  const closedList = chats.filter((c) => c.status === "closed");
  const head = (text, n) => (
    <h2 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black mt-5 mb-2">
      {text} <span style={{ color: "#9A97A0" }}>({n.toLocaleString(NUM_LOCALE)})</span>
    </h2>
  );
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR} style={SUPPORT_BG_STYLE}>
      <button
        onClick={onBack}
        style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
        className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-3">
        {tr("پشتیبانی")}</h1>
      <div
        data-testid="support-notice"
        className="rounded-xl px-4 py-3.5 mb-3"
        style={{ background: "#FFFFFF", border: "1px solid #DAD6CE" }}
      >
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#0B0B0D" }} className="text-sm font-black mb-1.5">
          {tr("حوزه‌ی خدمات پشتیبانی")}</p>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#2a292e" }} className="text-xs leading-6">
          {tr("پشتیبانی این اپلیکیشن صرفاً برای راهنمایی در نحوه‌ی استفاده از برنامه و گزارش مشکلات فنی، پرداخت و اشتراک در نظر گرفته شده است. این بخش به پرسش‌های ورزشی، تمرینی، تغذیه‌ای و پزشکی پاسخ نمی‌دهد؛ لطفاً برای این موارد به مربی یا متخصص مربوطه مراجعه کنید.")}</p>
      </div>
      <button
        onClick={onNew}
        data-testid="new-chat"
        style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6" }}
        className="w-full rounded-xl py-3.5 text-sm font-bold"
      >
        {tr("＋ گفتگوی جدید")}</button>

      {loading && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm text-center mt-10">
          {tr("در حال بارگذاری…")}</p>
      )}
      {error && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#FF6B76" }} className="text-sm text-center mt-10">{error}</p>
      )}
      {!loading && !error && chats.length === 0 && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0" }} className="text-sm text-center leading-7 mt-10">
          {tr("هنوز گفتگویی نداری. برای سوال یا مشکلت یه گفتگوی جدید شروع کن.")}</p>
      )}

      {!loading && !error && active.length > 0 && (
        <>
          {head(tr("گفتگوهای فعال"), active.length)}
          <div className="flex flex-col gap-2">{active.map((c) => <SupportChatCard key={c.id} chat={c} onOpen={onOpen} />)}</div>
        </>
      )}
      {!loading && !error && closedList.length > 0 && (
        <>
          {head(tr("گفتگوهای بسته‌شده"), closedList.length)}
          <div className="flex flex-col gap-2">{closedList.map((c) => <SupportChatCard key={c.id} chat={c} onOpen={onOpen} />)}</div>
        </>
      )}
    </div>
  );
}

// ---------- Screen: پشتیبانی - لیست گفتگوها (فقط ادمین) ----------
function SupportInboxScreen({ chats, counts, tab, onTab, loading, error, onOpenChat, onBack, defaultMessage, onSaveDefault }) {
  const tabs = [["open", tr("فعال")], ["closed", tr("بسته‌شده")]];
  // ویرایش «پیام پیش‌فرض پشتیبانی» (فقط ادمین؛ این صفحه فقط برای ادمینه)
  const [dmOpen, setDmOpen] = useState(false);
  useBackStep(dmOpen, () => setDmOpen(false));
  const [dmText, setDmText] = useState(defaultMessage || "");
  const [dmBusy, setDmBusy] = useState(false);
  const [dmMsg, setDmMsg] = useState("");
  useEffect(() => { setDmText(defaultMessage || ""); }, [defaultMessage]);
  const saveDm = async () => {
    setDmBusy(true);
    setDmMsg("");
    try {
      await onSaveDefault(dmText);
      setDmMsg("ذخیره شد ✓");
    } catch (e) {
      setDmMsg(e.message || "ذخیره انجام نشد");
    } finally {
      setDmBusy(false);
    }
  };
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR} style={SUPPORT_BG_STYLE}>
      <button
        onClick={onBack}
        style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
        className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-4">
        {tr("پشتیبانی")}</h1>

      <div className="rounded-xl px-3 py-2.5 mb-4" style={{ background: "rgba(23,22,26,0.94)", border: "1px dashed #4DA3FF" }}>
        <button onClick={() => setDmOpen((v) => !v)} data-testid="default-msg-toggle" className="w-full flex items-center justify-between" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}>
          <span className="text-sm font-black">پیام پیش‌فرض پشتیبانی</span>
          <span className="text-xs" style={{ color: defaultMessage ? "#4DA3FF" : "#8A8790" }}>{defaultMessage ? "تنظیم شده" : "تنظیم نشده"} {dmOpen ? "▲" : "▼"}</span>
        </button>
        {dmOpen && (
          <div className="mt-2">
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#CFC9BF" }} className="text-[11px] leading-5 mb-2">
              این متن توی صفحه‌ی چت پشتیبانی (برای کاربرها و خودت) به‌شکل یک دکمه‌ی «پیام پیش‌فرض» نشون داده می‌شه؛ با لمسش متن توی کادر پیام قرار می‌گیره و بعد از ویرایش دلخواه می‌شه فرستادش. برای حذف، کادر رو خالی ذخیره کن.
            </div>
            <textarea
              value={dmText}
              onChange={(e) => setDmText(e.target.value.slice(0, 1000))}
              rows={4}
              data-testid="default-msg-input"
              placeholder="مثلاً: سلام، لطفاً شماره‌ی پیگیری پرداخت یا ایمیل حسابت رو بفرست تا بررسی کنیم."
              className="w-full rounded-xl px-3 py-2 text-sm outline-none"
              style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#0F0E11", border: "1px solid #2a292e", resize: "none" }}
            />
            <div className="flex items-center gap-2 mt-2">
              <button
                onClick={saveDm}
                disabled={dmBusy}
                data-testid="default-msg-save"
                className="rounded-lg px-4 py-2 text-sm font-bold"
                style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6", opacity: dmBusy ? 0.6 : 1 }}
              >{dmBusy ? "..." : "ذخیره"}</button>
              <span className="text-[11px]" style={{ fontFamily: "Vazirmatn, sans-serif", color: dmMsg.indexOf("✓") >= 0 ? "#4DA3FF" : "#FF6B76" }}>{dmMsg}</span>
              <span className="text-[11px] ms-auto" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#8A8790" }} dir="ltr">{dmText.length}/1000</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex rounded-xl p-1 mb-4" style={{ background: "rgba(23,22,26,0.94)", border: "1px solid #2a292e" }}>
        {tabs.map(([k, l]) => (
          <button
            key={k}
            data-testid={`inbox-tab-${k}`}
            onClick={() => onTab(k)}
            className="flex-1 rounded-lg py-2 text-sm font-bold"
            style={{ fontFamily: "Vazirmatn, sans-serif", background: tab === k ? "#D91E2B" : "transparent", color: tab === k ? "#F3EEE6" : "#8A8790" }}
          >
            {l} ({Number(counts?.[k] || 0).toLocaleString(NUM_LOCALE)})
          </button>
        ))}
      </div>

      {loading && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm text-center mt-10">
          {tr("در حال بارگذاری…")}</p>
      )}
      {error && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#FF6B76" }} className="text-sm text-center mt-10">
          {error}
        </p>
      )}
      {!loading && !error && chats.length === 0 && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A97A0" }} className="text-sm text-center mt-10">
          {tab === "closed" ? tr("هنوز گفتگوی بسته‌شده‌ای نیست.") : tr("هیچ گفتگوی فعالی نیست.")}</p>
      )}

      <div className="flex flex-col gap-2">
        {chats.map((c) => (
          <SupportChatCard key={c.id} chat={c} showIdentifier isAdmin onOpen={onOpenChat} />
        ))}
      </div>
    </div>
  );
}

function AdminUsersScreen({ authToken, onBack }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiFetchUsers(authToken)
      .then(({ users, total }) => {
        if (cancelled) return;
        setUsers(users);
        setTotal(total);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || tr("دریافت لیست کاربران با خطا مواجه شد"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const planLabel = { none: tr("بدون اشتراک"), silver: tr("اشتراک ویژه"), gold: tr("اشتراک ویژه") };

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button
        onClick={onBack}
        style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }}
        className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>

      <div className="flex items-center justify-between mb-4">
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black">
          {tr("لیست کاربران")}</h1>
        <span
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#424245" }}
          className="text-xs font-bold rounded-full px-3 py-1"
        >
          {tr("{n} نفر", { n: total.toLocaleString("en-US") })}
        </span>
      </div>

      {loading && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm text-center mt-10">
          {tr("در حال بارگذاری…")}</p>
      )}
      {error && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-sm text-center mt-10">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {users.map((u) => {
          // «فعال» یعنی پول پرداخت کرده و اشتراکش هنوز منقضی نشده - نه اینکه صرفاً وارد اپ شده
          const isActivePaid =
            (u.plan === "silver" || u.plan === "gold") && u.planExpiresAt && u.planExpiresAt > Date.now();
          return (
            <div
              key={u.identifier}
              className="rounded-xl p-3"
              style={{ background: "#17161A", border: "1px solid #2a292e" }}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", direction: "ltr" }}
                  className="text-sm font-bold"
                >
                  {u.identifier}{u.name ? ` · ${u.name}` : ""}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {u.isAdmin && (
                    <span
                      style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#424245" }}
                      className="text-[10px] font-bold rounded-full px-2 py-0.5"
                    >
                      {tr("ادمین")}</span>
                  )}
                  {isActivePaid && (
                    <span
                      style={{ fontFamily: "Vazirmatn, sans-serif", color: "#1C6FD1", background: "#283342" }}
                      className="text-[10px] font-bold rounded-full px-2 py-0.5 flex items-center gap-1"
                    >
                      <span style={{ background: "#1C6FD1" }} className="w-1.5 h-1.5 rounded-full" />
                      {tr("فعال")}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
                  {planLabel[u.plan] || u.plan}
                  {u.planExpiresAt ? tr(" · تا {date}", { date: formatExpiryDate(u.planExpiresAt) }) : ""}
                </span>
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs">
                  {formatExpiryDate(u.createdAt)}
                </span>
              </div>
              {(u.journeyDays > 0) && (
                <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#4DA3FF" }} className="text-[11px] mt-1">{`مسیر ۱۰۰ روزه: ${u.journeyDays} روز • ${u.journeyMedals || 0} مدال`}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
function InfoScreen({ title, items, paragraph, onBack, headerExtra }) {
  const [expandedItem, setExpandedItem] = useState(null);
  useBackStep(Boolean(expandedItem), () => setExpandedItem(null));

  if (expandedItem) {
    return (
      <div className="flex-1 flex flex-col px-5 pt-3 pb-6" dir={APP_DIR}>
        <button
          onClick={() => setExpandedItem(null)}
          style={{
          color: "#0B0B0D",
          fontFamily: "Vazirmatn, sans-serif",
          background: "#DAD6CE",
        }}
          className="text-sm mb-4 self-start rounded-lg px-3 py-1.5 font-bold inline-block"
        >
          {tr("› بازگشت")}</button>

        <div className="flex-1 flex flex-col items-center justify-center">
          <div
            className="relative w-full rounded-2xl overflow-hidden mb-5"
            style={{ aspectRatio: "1 / 1", background: "#0B0B0D", border: "1px solid #4DA3FF", boxShadow: "0 0 20px rgba(77,163,255,0.4)" }}
          >
            <img src={expandedItem.image} alt={expandedItem.text} className="w-full h-full object-contain" />
          </div>
          <h2 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black text-center">
            {expandedItem.text}
          </h2>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button
        onClick={onBack}
        style={{
          color: "#0B0B0D",
          fontFamily: "Vazirmatn, sans-serif",
          background: "#DAD6CE",
        }}
        className="text-sm mb-4 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>

      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-4">
        {title}
      </h1>
      {headerExtra}

      {paragraph && (
        <p
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", whiteSpace: "pre-line" }}
          className="text-sm leading-8"
        >
          {paragraph}
        </p>
      )}

      {items && (
        <div className="flex flex-col gap-3">
          {items.map((raw, i) => {
            const item = typeof raw === "string" ? { text: raw } : raw;
            const Wrapper = item.image ? "button" : "div";
            return (
              <Wrapper
                key={i}
                onClick={item.image ? () => setExpandedItem(item) : undefined}
                className="flex items-center gap-3 rounded-xl p-3"
                style={{
                  background: "#17161A",
                  border: "1px solid #4DA3FF",
                  boxShadow: "0 0 12px rgba(77,163,255,0.45)",
                }}
              >
                {item.image ? (
                  <div
                    className="rounded-lg overflow-hidden shrink-0"
                    style={{ width: "44px", height: "44px", background: "#0B0B0D" }}
                  >
                    <img src={item.image} alt={item.text} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div
                    className="rounded-full flex items-center justify-center shrink-0"
                    style={{ width: "26px", height: "26px", background: "#44292E" }}
                  >
                    <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs font-bold">
                      {i + 1}
                    </span>
                  </div>
                )}
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm">
                  {item.text}
                </span>
              </Wrapper>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- آمار تفکیکی کاربران (فقط ادمین، داخل باکس منو) ----------
// مهمان = ورود با رمز یکبار مصرف | ثابت = ثبت‌نام‌شده با رمز عبور | اشتراک فعال = خریداران اشتراکِ منقضی‌نشده
function AdminStatsRows({ stats }) {
  const rows = [
    { key: "online", label: tr("آنلاین الان"), hint: tr("اپ بازِ کاربران"), value: stats?.onlineNow, color: "#3DE08A" },
    { key: "guestdev", label: tr("کاربران مهمان"), hint: tr("ورود بدون ثبت‌نام"), value: stats?.guestDevices, color: "#F3EEE6" },
    { key: "registered", label: tr("کاربران ثابت"), hint: tr("ثبت‌نام‌شده"), value: stats?.registeredUsers, color: "#4DA3FF" },
    { key: "subscribed", label: tr("اشتراک فعال"), hint: tr("خریداران اشتراک"), value: stats?.activeSubscriptions, color: "#4DA3FF" },
  ];
  return (
    <div
      data-testid="admin-stats"
      className="w-full mt-3 pt-3 flex flex-col gap-2"
      style={{ borderTop: "1px solid rgba(77,163,255,0.25)" }}
    >
      {rows.map((r) => (
        <div key={r.key} data-testid={`admin-stat-${r.key}`} className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 min-w-0">
            <span className="rounded-full shrink-0" style={{ width: "8px", height: "8px", background: r.color }} />
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold whitespace-nowrap">
              {r.label}
            </span>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-[10px] truncate">
              {r.hint}
            </span>
          </span>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: r.color }} className="text-sm font-bold shrink-0">
            {r.value == null ? "—" : Number(r.value).toLocaleString("en-US")}
          </span>
        </div>
      ))}
    </div>
  );
}

function MenuPlanIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="3.5" width="14" height="17.5" rx="2.2" fill="currentColor" fillOpacity="0.2"/><path d="M9 3.5V2.6h6v.9M8.6 9.2h6.8M8.6 13h6.8M8.6 16.8h4"/><circle cx="6.9" cy="9.2" r=".5"/><circle cx="6.9" cy="13" r=".5"/>
    </svg>
  );
}

// ---------- ویدیوی حرکت‌ها (ادمین آپلود می‌کنه؛ تکراری و بی‌صدا پخش می‌شه) ----------
// کلید ویدیو از «اسم اصلی» حرکت ساخته می‌شه تا یه حرکت (مثلاً «برپی») که تو چند برنامه هست، یه بار آپلود بشه.
function pgCore(name) {
  return String(name || "")
    .replace(/\(.*?\)/g, " ")
    .split("—")[0]
    .replace(/^[\s\d۰-۹]+/, "")
    .replace(/[\d۰-۹]+\s*(دقیقه|ثانیه)?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function pgKey(name) {
  const core = pgCore(name);
  let h = 5381;
  for (let i = 0; i < core.length; i++) h = ((h * 33) ^ core.charCodeAt(i)) >>> 0;
  return "e" + h.toString(36);
}
async function apiFetchExerciseVideos() {
  if (DEMO_MODE) return {};
  try {
    const res = await apiFetch(`${API_BASE_URL}/exercise-videos`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) return null;
    const out = {};
    for (const [k, url] of Object.entries(data.videos || {})) out[k] = toAbsoluteVideoUrl(url);
    return out;
  } catch {
    return null;
  }
}
async function apiUploadExerciseVideo(key, file, token) {
  const form = new FormData();
  form.append("video", file);
  const res = await apiFetch(`${API_BASE_URL}/exercise-videos/${key}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("آپلود ویدیو با خطا مواجه شد"));
  return toAbsoluteVideoUrl(data.url);
}
async function apiDeleteExerciseVideo(key, token) {
  const res = await apiFetch(`${API_BASE_URL}/exercise-videos/${key}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
}

// ویدیوی تکرارشونده‌ی یه حرکت (بی‌صدا، خودکار، حلقه‌ای)
function ExerciseClip({ name, exVideos, height = 170 }) {
  const url = exVideos && (exVideos[pgKey(exKeyName(name))] || exVideos[pgKey(name)]);
  useScreenSecure(Boolean(url) && !window.__isAdminViewer);
  if (!url) return null;
  return (
    <video key={url} src={url} autoPlay loop muted playsInline preload="auto" controlsList="nodownload noplaybackrate" disablePictureInPicture
      className="rounded-xl mb-2" style={{ display: "block", width: "100%", height: "auto", maxHeight: "55vh", objectFit: "contain", background: "transparent", border: "1px solid #2a292e" }} />
  );
}

// پنل ادمین: آپلود/جایگزینی/حذف ویدیوی هر حرکت یک برنامه
function ExerciseVideoAdmin({ names, exVideos, authToken, onChanged }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const uniq = [];
  const seen = new Set();
  names.forEach((raw) => { const n = exKeyName(raw); const k = pgKey(n); if (!seen.has(k)) { seen.add(k); uniq.push({ k, label: pgCore(n) || n }); } });
  const pick = (k) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "video/*";
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      setErr(""); setBusy(k);
      try { const url = await apiUploadExerciseVideo(k, f, authToken); onChanged(k, url); }
      catch (e) { setErr(e.message || "خطا"); }
      finally { setBusy(""); }
    };
    input.click();
  };
  const del = async (k) => {
    setErr(""); setBusy(k);
    try { await apiDeleteExerciseVideo(k, authToken); onChanged(k, null); }
    catch (e) { setErr(e.message || "خطا"); }
    finally { setBusy(""); }
  };
  return (
    <div className="rounded-xl p-3 mb-4" style={{ background: "#17161A", border: "1px dashed #F3EEE6" }}>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black mb-2">ویدیوی حرکت‌ها (فقط ادمین)</div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-[10px] leading-4 mb-2">ویدیو کوتاه (۵ تا ۱۰ ثانیه) بذار؛ توی اپ بی‌صدا و تکراری پخش می‌شه. ویدیوی هر حرکت توی همه‌ی برنامه‌ها مشترکه.</div>
      {uniq.map(({ k, label }) => (
        <div key={k} className="flex items-center justify-between gap-2 py-1.5" style={{ borderTop: "1px solid #2a292e" }}>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs flex-1">{label}</span>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: exVideos && exVideos[k] ? "#4DA3FF" : "#8A8790" }} className="text-[10px]">{exVideos && exVideos[k] ? "دارد ✓" : "ندارد"}</span>
          <button disabled={busy === k} onClick={() => pick(k)} className="rounded-lg px-2.5 py-1 text-[11px] font-bold" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#F3EEE6", color: "#0B0B0D", opacity: busy === k ? 0.6 : 1 }}>
            {busy === k ? "..." : exVideos && exVideos[k] ? "جایگزینی" : "آپلود"}
          </button>
          {exVideos && exVideos[k] && (
            <button disabled={busy === k} onClick={() => del(k)} className="rounded-lg px-2 py-1 text-[11px] font-bold" style={{ background: "#3a1418", color: "#FF6B76" }}>حذف</button>
          )}
        </div>
      ))}
      {err && <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#FF6B76" }} className="text-xs mt-2">{err}</div>}
    </div>
  );
}

// ---------- برنامه‌های تمرینی ----------
// سه نوع برنامه: interval (تایمر کار/استراحت قدم‌به‌قدم)، amrap (شمارش معکوس + شمارنده‌ی دور)، list (ست و تکرار + تایمر استراحت)
const PG_PREP = 10;
function pgBuildSteps(p) {
  const steps = [{ type: "prep", name: "آماده شو", dur: PG_PREP }];
  const blocks = p.blocks || [];
  blocks.forEach((b, bi) => {
    for (let r = 1; r <= b.rounds; r++) {
      b.ex.forEach((ex, ei) => {
        steps.push({ type: "work", name: ex, dur: b.work, round: r, rounds: b.rounds });
        const lastOfBlock = r === b.rounds && ei === b.ex.length - 1;
        if (!lastOfBlock && b.rest > 0) steps.push({ type: "rest", name: "استراحت", dur: b.rest, next: null });
      });
    }
    if (b.restAfter && bi < blocks.length - 1) steps.push({ type: "rest", name: "استراحت", dur: b.restAfter, next: null });
  });
  steps.forEach((s, i) => {
    if (s.type === "rest") {
      const nx = steps.slice(i + 1).find((x) => x.type === "work");
      s.next = nx ? nx.name : null;
    }
  });
  return steps;
}
const pgTotal = (steps) => steps.reduce((a, s) => a + s.dur, 0);
const pgMin = (steps) => Math.max(1, Math.round(pgTotal(steps) / 60));

const PG_SAFETY = "قبل از شروع ۵ دقیقه گرم کن (چرخش مفاصل، طناب سبک). اگه بیماری قلبی/مفصلی داری یا درد داری، با پزشک مشورت کن. تمرین رو با تکنیک درست انجام بده، نه با سرعت بی‌پروا.";

const PG_DATA = [
  {
    id: "tabata", img: "assets/prog-tabata.webp", icon: "⚡", color: "#FF5A36", title: "تاباتا",
    desc: "هر حرکت ۲۰ ثانیه تمام قدرت، ۱۰ ثانیه استراحت؛ ۸ دور = ۴ دقیقه. کوتاه ولی خیلی سنگین.",
    programs: [
      { id: "tb-full", name: "تاباتا تمام‌بدن", level: "متوسط", mode: "interval", desc: "۴ بلوک ۴ دقیقه‌ای؛ بین بلوک‌ها ۶۰ ثانیه استراحت.",
        blocks: [
          { ex: ["پرش اسکات", "کوهنورد (Mountain Climber)"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["شنا", "پلانک‌جک"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["لانج جهشی", "بالا آوردن زانو"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["برپی", "دراز و نشست"], work: 20, rest: 10, rounds: 4 },
        ] },
      { id: "tb-legs", name: "تاباتا پا و باسن", level: "متوسط", mode: "interval", desc: "۳ بلوک؛ پاها رو خسته می‌کنه.",
        blocks: [
          { ex: ["اسکات وزن بدن", "لانج متناوب"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["اسکات پرشی", "پل باسن"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["اسکی‌باز (Skater)", "دیوار‌نشین (Wall Sit)"], work: 20, rest: 10, rounds: 4 },
        ] },
      { id: "tb-upper", name: "تاباتا بالاتنه و شکم", level: "مبتدی", mode: "interval", desc: "شنا و حرکات شکم؛ اگه شنا سخته روی زانو انجام بده.",
        blocks: [
          { ex: ["شنا (روی زانو هم اوکیه)", "پلانک"], work: 20, rest: 10, rounds: 4, restAfter: 45 },
          { ex: ["دراز و نشست", "کوهنورد"], work: 20, rest: 10, rounds: 4, restAfter: 45 },
          { ex: ["شنا الماسی", "بالا آوردن پا"], work: 20, rest: 10, rounds: 4 },
        ] },
      { id: "tb-box", name: "تاباتا بوکس", level: "پیشرفته", mode: "interval", desc: "ضربه‌های سریع و کاندیشنینگ مخصوص بوکسور.",
        blocks: [
          { ex: ["جَب-کراس سریع (شَدو)", "برپی"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["هوک و آپرکات (شَدو)", "پرش اسکات"], work: 20, rest: 10, rounds: 4, restAfter: 60 },
          { ex: ["حرکت پا + جَب (سایه‌بوکس)", "کوهنورد"], work: 20, rest: 10, rounds: 4 },
        ] },
    ],
  },
  {
    id: "hiit", img: "assets/prog-hiit.webp", icon: "🔥", color: "#F3EEE6", title: "HIIT (تمرین تناوبی شدید)",
    desc: "تناوب بین تلاش شدید و استراحت کوتاه. چربی‌سوزی بالا در زمان کم.",
    programs: [
      { id: "hiit-beg", name: "HIIT مبتدی ۱۵ دقیقه", level: "مبتدی", mode: "interval", desc: "۳۰ ثانیه کار / ۳۰ ثانیه استراحت، ۳ دور ۵ حرکتی.",
        blocks: [{ ex: ["جامپینگ‌جک", "اسکات وزن بدن", "شنا روی زانو", "کوهنورد آرام", "پلانک"], work: 30, rest: 30, rounds: 3 }] },
      { id: "hiit-mid", name: "HIIT متوسط ۲۰ دقیقه", level: "متوسط", mode: "interval", desc: "۴۰ ثانیه کار / ۲۰ ثانیه استراحت، ۴ دور ۵ حرکتی.",
        blocks: [{ ex: ["برپی", "اسکات پرشی", "شنا", "کوهنورد", "لانج جهشی"], work: 40, rest: 20, rounds: 4 }] },
      { id: "hiit-adv", name: "HIIT پیشرفته ۲۵ دقیقه", level: "پیشرفته", mode: "interval", desc: "۴۵ ثانیه کار / ۱۵ ثانیه استراحت، ۵ دور ۵ حرکتی.",
        blocks: [{ ex: ["برپی با شنا", "پرش جعبه‌ای (یا اسکات پرشی)", "شنا انفجاری", "کوهنورد سریع", "دراز و نشست V"], work: 45, rest: 15, rounds: 5 }] },
      { id: "hiit-sprint", name: "HIIT دویدن (اسپرینت)", level: "متوسط", mode: "interval", desc: "۳۰ ثانیه دوی سریع / ۹۰ ثانیه راه رفتن، ۸ دور.",
        blocks: [{ ex: ["دوی سریع"], work: 30, rest: 90, rounds: 8 }] },
    ],
  },
  {
    id: "crossfit", img: "assets/prog-crossfit.webp", icon: "🏋️", color: "#4DA3FF", title: "کراس‌فیت",
    desc: "تمرین‌های عملکردی با شدت بالا و متنوع (WOD). با شمارش دور یا زمان انجام می‌شن.",
    programs: [
      { id: "cf-amrap", name: "AMRAP ۱۲ دقیقه", level: "متوسط", mode: "amrap", total: 720,
        desc: "تا ۱۲ دقیقه هر چند دور که می‌تونی. دورها رو بشمار.",
        items: ["۱۰ اسکات هوایی", "۱۰ شنا", "۱۰ دراز و نشست", "۱۰ پرش اسکات"] },
      { id: "cf-cindy", name: "WOD «سیندی» ۲۰ دقیقه", level: "پیشرفته", mode: "amrap", total: 1200,
        desc: "WOD معروف کراس‌فیت: ۲۰ دقیقه AMRAP.",
        items: ["۵ بارفیکس (یا بارفیکس کمکی)", "۱۰ شنا", "۱۵ اسکات هوایی"] },
      { id: "cf-emom", name: "EMOM ۱۰ دقیقه", level: "متوسط", mode: "interval", desc: "هر دقیقه یک حرکت: اون رو ۴۰ ثانیه انجام بده و ۲۰ ثانیه استراحت کن.",
        blocks: [{ ex: ["۱۲ برپی", "۱۵ اسکات پرشی", "۱۰ شنا", "۲۰ کوهنورد", "۱۵ لانج"], work: 40, rest: 20, rounds: 2 }] },
      { id: "cf-chipper", name: "چیپر (۵ حرکت پشت‌سرهم)", level: "پیشرفته", mode: "list", desc: "هر حرکت رو به ترتیب تموم کن، زمانت رو یادداشت کن و دفعه بعد بشکونش.",
        items: ["۵۰ جامپینگ‌جک", "۴۰ اسکات هوایی", "۳۰ دراز و نشست", "۲۰ شنا", "۱۰ برپی"], rest: 0 },
    ],
  },
  {
    id: "fitness", img: "assets/prog-fitness.webp", icon: "💪", color: "#4DA3FF", title: "فیتنس و تمام‌بدن",
    desc: "برنامه‌های عمومی برای تناسب اندام، قدرت پایه و آمادگی جسمانی.",
    programs: [
      { id: "ft-circuit", name: "سیرکویت تمام‌بدن (۲۰ دقیقه)", level: "مبتدی", mode: "interval", desc: "۴۰ ثانیه کار / ۲۰ ثانیه استراحت، ۳ دور ۶ حرکتی.",
        blocks: [{ ex: ["اسکات", "شنا (زانو هم اوکیه)", "لانج متناوب", "پلانک", "جامپینگ‌جک", "پل باسن"], work: 40, rest: 20, rounds: 3 }] },
      { id: "ft-home", name: "تمرین خانگی بدون وسیله", level: "مبتدی", mode: "list", desc: "۳ ست از هر حرکت، بین ست‌ها ۶۰ ثانیه استراحت.", rest: 60,
        items: ["اسکات — ۳×۱۵", "شنا — ۳×۱۰", "لانج — ۳×۱۲ برای هر پا", "پلانک — ۳×۳۰ ثانیه", "پل باسن — ۳×۱۵", "دراز و نشست — ۳×۱۵"] },
      { id: "ft-core", name: "شکم و مرکز بدن (۱۰ دقیقه)", level: "متوسط", mode: "interval", desc: "۴۵ ثانیه کار / ۱۵ ثانیه استراحت.",
        blocks: [{ ex: ["پلانک", "دراز و نشست دوچرخه‌ای", "بالا آوردن پا", "پلانک کناری راست", "پلانک کناری چپ", "کوهنورد"], work: 45, rest: 15, rounds: 2 }] },
    ],
  },
  {
    id: "bodybuilding", img: "assets/prog-bodybuilding.webp", icon: "🏆", color: "#D91E2B", title: "بدنسازی (با وزنه)",
    desc: "برنامه‌های تقسیم‌بندی‌شده برای افزایش حجم و قدرت. وزنه رو طوری انتخاب کن که ۲-۳ تکرار آخر سخت باشه.",
    programs: [
      { id: "bb-full", name: "تمام‌بدن ۳ روز در هفته", level: "مبتدی", mode: "list", desc: "شنبه / دوشنبه / چهارشنبه. بین ست‌ها ۹۰ ثانیه استراحت.", rest: 90,
        items: ["اسکات با هالتر — ۳×۸", "پرس سینه — ۳×۸", "زیربغل سیم‌کش — ۳×۱۰", "پرس سرشانه — ۳×۱۰", "جلو بازو — ۲×۱۲", "پشت بازو — ۲×۱۲", "پلانک — ۳×۴۵ ثانیه"] },
      { id: "bb-push", name: "روز Push (سینه، شانه، پشت بازو)", level: "متوسط", mode: "list", desc: "بین ست‌ها ۹۰ ثانیه.", rest: 90,
        items: ["پرس سینه هالتر — ۴×۸", "پرس بالا سینه دمبل — ۳×۱۰", "پرس سرشانه — ۴×۱۰", "نشر از جانب — ۳×۱۵", "پشت بازو سیم‌کش — ۳×۱۲", "دیپ — ۳×۱۰"] },
      { id: "bb-pull", name: "روز Pull (پشت، جلو بازو)", level: "متوسط", mode: "list", desc: "بین ست‌ها ۹۰ ثانیه.", rest: 90,
        items: ["بارفیکس (یا لت‌پول) — ۴×۸", "زیربغل هالتر خم — ۴×۸", "زیربغل سیم‌کش — ۳×۱۰", "فِیس‌پول — ۳×۱۵", "جلو بازو هالتر — ۳×۱۰", "جلو بازو چکشی — ۳×۱۲"] },
      { id: "bb-legs", name: "روز Legs (پا)", level: "متوسط", mode: "list", desc: "بین ست‌ها ۱۲۰ ثانیه.", rest: 120,
        items: ["اسکات — ۴×۸", "پرس پا — ۴×۱۰", "رومانیایی ددلیفت — ۳×۱۰", "جلو پا — ۳×۱۲", "پشت پا — ۳×۱۲", "ساق پا — ۴×۱۵"] },
      { id: "bb-upper", name: "بالاتنه (Upper) — حجم و قدرت", level: "متوسط", mode: "list", desc: "روز بالاتنه در تقسیم ۴ روزه. بین ست‌ها ۹۰ ثانیه.", rest: 90,
        items: ["پرس سینه هالتر — ۴×۸", "زیربغل هالتر خم — ۴×۸", "پرس سرشانه دمبل — ۳×۱۰", "لت‌پول — ۳×۱۰", "نشر از جانب — ۳×۱۵", "جلو بازو هالتر — ۳×۱۰", "پشت بازو سیم‌کش — ۳×۱۲"] },
      { id: "bb-lower", name: "پایین‌تنه (Lower) — حجم و قدرت", level: "متوسط", mode: "list", desc: "روز پایین‌تنه در تقسیم ۴ روزه. بین ست‌ها ۱۲۰ ثانیه.", rest: 120,
        items: ["اسکات هالتر — ۴×۸", "رومانیایی ددلیفت — ۴×۸", "پرس پا — ۳×۱۲", "لانج واکینگ با دمبل — ۳×۱۰ هر پا", "پشت پا — ۳×۱۲", "ساق پا — ۴×۱۵"] },
      { id: "bb-531", name: "قدرت ۵×۵ (اسکات، پرس، ددلیفت)", level: "پیشرفته", mode: "list", desc: "برنامه‌ی قدرتی: وزنه‌ی سنگین و تکرار کم. بین ست‌ها ۱۸۰ ثانیه. تکنیک رو فدا نکن و حتماً هم‌تمرین داشته باش.", rest: 180,
        items: ["اسکات هالتر — ۵×۵", "پرس سینه هالتر — ۵×۵", "ددلیفت — ۳×۵", "پرس سرشانه ایستاده — ۳×۸", "بارفیکس با وزنه — ۳×۶"] },
      { id: "bb-glute", name: "پایین‌تنه و باسن (مخصوص بانوان)", level: "مبتدی", mode: "list", desc: "تمرکز روی باسن و پا؛ بین ست‌ها ۷۵ ثانیه.", rest: 75,
        items: ["هیپ‌تراست — ۴×۱۲", "اسکات سومو — ۴×۱۲", "رومانیایی ددلیفت با دمبل — ۳×۱۲", "لانج عقب — ۳×۱۰ هر پا", "کیک‌بک سیم‌کش — ۳×۱۵ هر پا", "ابداکشن (بازکردن ران) — ۳×۲۰"] },
      { id: "bb-dropset", name: "پمپ بازو و شانه (دراپ‌ست)", level: "پیشرفته", mode: "list", desc: "هر حرکت ۳ ست؛ ست آخر دراپ‌ست (۲۰٪ وزنه کم کن و تا ناتوانی ادامه بده). بین ست‌ها ۶۰ ثانیه.", rest: 60,
        items: ["پرس سرشانه دمبل — ۴×۱۰", "نشر از جانب — ۴×۱۵", "نشر خم به عقب — ۳×۱۵", "جلو بازو هالتر ز — ۴×۱۰", "جلو بازو چکشی — ۳×۱۲", "پشت بازو سیم‌کش — ۴×۱۲", "پشت بازو پشت‌سر دمبل — ۳×۱۲"] },
      { id: "bb-fighter", name: "قدرت مخصوص بوکسور (۳ روز)", level: "متوسط", mode: "list", desc: "قدرت انفجاری برای ضربه‌ی محکم‌تر، بدون حجم اضافه. بین ست‌ها ۹۰ ثانیه.", rest: 90,
        items: ["پرتاب توپ مدیسین به دیوار — ۴×۸", "اسکات پرشی — ۴×۶", "ددلیفت — ۴×۵", "پرس سینه دمبل (سریع بالا) — ۴×۶", "بارفیکس — ۴×۶", "چرخش مدیسین‌بال (پرتاب چرخشی) — ۳×۱۰ هر طرف", "پلانک — ۳×۶۰ ثانیه"] },
    ],
  },
  {
    id: "cardio", img: "assets/prog-cardio.webp", icon: "🏃", color: "#4DA3FF", title: "ورزش‌های هوازی",
    desc: "تقویت قلب و ریه و چربی‌سوزی؛ پایه‌ی آمادگی بوکسور.",
    programs: [
      { id: "cd-walkrun", name: "راه رفتن/دویدن مبتدی (۲۵ دقیقه)", level: "مبتدی", mode: "interval", desc: "۱ دقیقه دویدن آرام، ۲ دقیقه راه رفتن؛ ۸ بار.",
        blocks: [{ ex: ["دویدن آرام"], work: 60, rest: 120, rounds: 8 }] },
      { id: "cd-rope", name: "طناب‌زنی تناوبی (۱۵ دقیقه)", level: "متوسط", mode: "interval", desc: "۶۰ ثانیه طناب / ۳۰ ثانیه استراحت، ۱۰ دور.",
        blocks: [{ ex: ["طناب‌زنی"], work: 60, rest: 30, rounds: 10 }] },
      { id: "cd-liss", name: "هوازی ملایم (۳۰ دقیقه)", level: "مبتدی", mode: "interval", desc: "حرکت پیوسته با شدت متوسط؛ باید بتونی صحبت کنی.",
        blocks: [{ ex: ["راه سریع / دوی نرم / دوچرخه"], work: 1800, rest: 0, rounds: 1 }] },
      { id: "cd-stairs", name: "پله و پرش (۱۲ دقیقه)", level: "متوسط", mode: "interval", desc: "۴۰ ثانیه کار / ۲۰ ثانیه استراحت.",
        blocks: [{ ex: ["بالا رفتن از پله", "پرش اسکات", "زانو بالا (درجا)"], work: 40, rest: 20, rounds: 4 }] },
    ],
  },
  {
    id: "boxing", img: "assets/prog-boxing.webp", icon: "🥊", color: "#D91E2B", title: "کاندیشنینگ بوکس",
    desc: "تمرین‌های آمادگی مخصوص بوکسور: استقامت راند، سرعت دست و پا و قدرت مرکز بدن.",
    programs: [
      { id: "bx-rounds", name: "۶ راند سایه‌بوکسینگ", level: "مبتدی", mode: "interval", desc: "۳ دقیقه راند / ۱ دقیقه استراحت. هر راند روی یک تمرکز.",
        blocks: [{ ex: ["راند ۱: جَب و حرکت پا", "راند ۲: جَب-کراس", "راند ۳: هوک", "راند ۴: دفاع و ضدحمله", "راند ۵: ترکیب‌ها", "راند ۶: تمام قدرت"], work: 180, rest: 60, rounds: 1 }] },
      { id: "bx-circuit", name: "سیرکویت کاندیشنینگ", level: "متوسط", mode: "interval", desc: "۴۰ ثانیه کار / ۲۰ ثانیه استراحت، ۴ دور.",
        blocks: [{ ex: ["طناب", "برپی", "سایه‌بوکس سریع", "اسکات پرشی", "پلانک", "چرخش روسی (شکم)"], work: 40, rest: 20, rounds: 4 }] },
      { id: "bx-speed", name: "سرعت دست و پا", level: "متوسط", mode: "interval", desc: "۳۰ ثانیه حداکثر سرعت / ۳۰ ثانیه استراحت، ۳ دور.",
        blocks: [{ ex: ["جَب سریع", "نردبان چابکی (یا جابه‌جایی پا)", "کراس-هوک سریع", "پرش طناب دوبل"], work: 30, rest: 30, rounds: 3 }] },
      { id: "bx-neck", name: "گردن و شانه (محافظ ضربه)", level: "مبتدی", mode: "list", desc: "برای مقاومت در برابر ضربه. بین ست‌ها ۶۰ ثانیه.", rest: 60,
        items: ["پل گردن (ملایم) — ۳×۱۰ ثانیه", "شراگ شانه — ۳×۱۵", "نشر از جانب — ۳×۱۵", "چرخش شانه با کش — ۳×۱۵"] },
      { id: "bx-combo1", name: "ترکیب ضربات: مبتدی (۶ راند)", level: "مبتدی", mode: "interval", desc: "سیستم شماره‌گذاری: ۱=جَب ۲=کراس ۳=هوک جلو ۴=هوک عقب ۵=آپرکات جلو ۶=آپرکات عقب. راند ۳ دقیقه / استراحت ۱ دقیقه.",
        blocks: [{ ex: ["راند ۱: ۱-۲ آروم و دقیق", "راند ۲: ۱-۱-۲", "راند ۳: ۱-۲-۳ (جَب-کراس-هوک)", "راند ۴: ۱-۲-۳-۲", "راند ۵: ۱-۲ + اسلیپ", "راند ۶: همه‌ی ترکیب‌ها با ریتم"], work: 180, rest: 60, rounds: 1 }] },
      { id: "bx-combo2", name: "ترکیب ضربات: پیشرفته (۸ راند)", level: "پیشرفته", mode: "interval", desc: "سیستم شماره‌گذاری: ۱=جَب ۲=کراس ۳=هوک جلو ۴=هوک عقب ۵=آپرکات جلو ۶=آپرکات عقب. هر راند یک ترکیب بلند + دفاع. راند ۳ دقیقه / استراحت ۴۵ ثانیه.",
        blocks: [{ ex: ["راند ۱: ۱-۲-۳-۲ (گرم‌کردن سرعتی)", "راند ۲: ۱-۲-۵-۶-۳-۲", "راند ۳: ۱-۲-اسلیپ-۲-۳-۲", "راند ۴: ۲-۳-رول-۳-۴-۵-۳", "راند ۵: ۱-۱-۲-باب‌ویو-۳-۴-۳", "راند ۶: ۱-۲-۳-پولبک-۲-۳-۲", "راند ۷: ۱-اسلیپ-۲-رول-۳-۲-پیوت", "راند ۸: همه‌چی! بدون توقف"], work: 180, rest: 45, rounds: 1 }] },
      { id: "bx-head", name: "رقص سر و جاخالی (اسلیپ، رول)", level: "متوسط", mode: "interval", desc: "دفاع با سر و بدن: اسلیپ = جاخالی کناری، رول = چرخش U شکل زیر ضربه، باب‌ویو = خم شدن، پولبک = عقب کشیدن سر. دست‌ها بالا، چانه پایین.",
        blocks: [{ ex: ["اسلیپ راست و چپ بدون ضربه", "رول چپ-راست (U شکل)", "باب‌ویو و بالا آمدن", "اسلیپ-اسلیپ-رول + جَب", "پولبک + ضدحمله ۱-۲", "رقص سر آزاد روی ریتم موزیک"], work: 40, rest: 20, rounds: 4, restAfter: 45 }] },
      { id: "bx-counter", name: "ضدحمله: جاخالی + ضربه", level: "پیشرفته", mode: "interval", desc: "هر جاخالی رو بلافاصله با ضربه تموم کن؛ سرعت واکنش مهم‌ترین چیزه. ۴۵ ثانیه کار / ۱۵ ثانیه استراحت.",
        blocks: [{ ex: ["اسلیپ راست ← ۲-۳", "پولبک ← ۱-۲", "رول چپ ← هوک بدن ۳ ← ۲", "پَری ← ۲ ← ۳", "باب‌ویو ← ۳-۲-۳ از زیر", "اسلیپ-رول ← ۱-۲-۳-۲"], work: 45, rest: 15, rounds: 4, restAfter: 60 }] },
      { id: "bx-bag", name: "کیسه‌ی سنگین: قدرت و ترکیب (۶ راند)", level: "متوسط", mode: "interval", desc: "سیستم شماره‌گذاری: ۱=جَب ۲=کراس ۳=هوک جلو ۴=هوک عقب ۵=آپرکات جلو ۶=آپرکات عقب. روی کیسه‌ی بوکس. راند ۳ دقیقه / استراحت ۶۰ ثانیه.",
        blocks: [{ ex: ["راند ۱: جَب سنگین + کار پا دور کیسه", "راند ۲: ۱-۲ با تمام قدرت", "راند ۳: ۱-۲-۳ و خروج با پیوت", "راند ۴: ضربات بدن ۳ بدن - ۳ سر - ۲", "راند ۵: آپرکات ۵-۶ پشت‌سرهم", "راند ۶: ۱۰ ثانیه قدرت کامل / ۵ ثانیه آرام"], work: 180, rest: 60, rounds: 1 }] },
      { id: "bx-pro", name: "کاندیشن حرفه‌ای (سیرکویت بوکس)", level: "پیشرفته", mode: "interval", desc: "ترکیب ضربه، دفاع و قدرت در یک سیرکویت. ۴۰ ثانیه کار / ۲۰ ثانیه استراحت، ۵ دور.",
        blocks: [{ ex: ["ترکیب ۱-۲-۳-۲ سریع", "اسلیپ-رول-اسلیپ ریتمیک", "برپی + جَب-کراس", "پیوت و ضربه (چپ/راست)", "طناب دوبل یا سایه‌بوکس سریع", "آپرکات ۵-۶ پشت‌سرهم"], work: 40, rest: 20, rounds: 5, restAfter: 60 }] },
      { id: "bx-footwork", name: "کار پا و زاویه گرفتن", level: "مبتدی", mode: "interval", desc: "پایه‌ی همه‌ی ترکیب‌ها: تعادل و حرکت. ۴۰ ثانیه کار / ۲۰ ثانیه استراحت.",
        blocks: [{ ex: ["قدم و کشیدن (Step-Drag) جلو و عقب", "چرخش دور حریف ساعتگرد با جَب", "چرخش دور حریف پادساعتگرد با جَب", "پیوت چپ و راست", "In & Out: جلو جَب، عقب خروج", "زیگزاگ و رقص سر"], work: 40, rest: 20, rounds: 3, restAfter: 45 }] },
    ],
  },
  {
    id: "calisthenics", img: "assets/prog-calisthenics.webp", icon: "🤸", color: "#4DA3FF", title: "تمرین با وزن بدن",
    desc: "قدرت و کنترل بدن بدون وسیله — هر جا و هر زمان.",
    programs: [
      { id: "cal-beg", name: "پایه (۳ روز در هفته)", level: "مبتدی", mode: "list", desc: "۳ ست، بین ست‌ها ۶۰ ثانیه.", rest: 60,
        items: ["شنا — ۳×۸", "اسکات — ۳×۱۵", "بارفیکس منفی/کمکی — ۳×۵", "دیپ روی صندلی — ۳×۱۰", "پلانک — ۳×۳۰ ثانیه"] },
      { id: "cal-adv", name: "پیشرفته", level: "پیشرفته", mode: "list", desc: "۴ ست، بین ست‌ها ۹۰ ثانیه.", rest: 90,
        items: ["شنا یک‌دست/الماسی — ۴×۱۰", "بارفیکس — ۴×۸", "دیپ موازی — ۴×۱۰", "اسکات تک‌پا (پیستول) — ۴×۶", "اِل‌سیت — ۴×۱۵ ثانیه"] },
    ],
  },
  {
    id: "recovery", img: "assets/prog-recovery.webp", icon: "🧘", color: "#8FA3B8", title: "کشش و ریکاوری",
    desc: "بعد از تمرین یا روزهای استراحت؛ انعطاف و جلوگیری از آسیب.",
    programs: [
      { id: "rc-full", name: "کشش تمام‌بدن (۱۰ دقیقه)", level: "مبتدی", mode: "interval", desc: "هر حرکت ۳۰ ثانیه، ۱۰ ثانیه تعویض.",
        blocks: [{ ex: ["کشش گردن", "کشش شانه", "کشش سینه", "کشش پشت (گربه-گاو)", "کشش جلو ران", "کشش پشت ران", "کشش ساق", "کشش باسن"], work: 30, rest: 10, rounds: 2 }] },
      { id: "rc-warm", name: "گرم‌کردن (۵ دقیقه)", level: "مبتدی", mode: "interval", desc: "قبل از هر تمرین. ۳۰ ثانیه برای هر حرکت.",
        blocks: [{ ex: ["چرخش گردن و شانه", "چرخش مچ و آرنج", "چرخش کمر", "زانو بالا (درجا)", "پاشنه به باسن", "جامپینگ‌جک سبک"], work: 30, rest: 5, rounds: 1 }] },
    ],
  },
];

// ترتیب نمایش باکس‌ها (دو ستون): تاباتا اولی و بقیه به این ترتیب
const PG_ORDER = ["tabata", "bodybuilding", "crossfit", "fitness", "hiit", "cardio", "boxing", "calisthenics", "recovery"];
PG_DATA.sort((a, b) => PG_ORDER.indexOf(a.id) - PG_ORDER.indexOf(b.id));
// فقط تاباتا برای همه بازه؛ بقیه با اشتراک دوره اول (یا ادمین)
// ---- برنامه‌های بدون بوکس (تعریف فشرده) ----
const pgI = (name, level, work, rest, rounds, sets, desc) => ({ name, level, mode: "interval", desc, blocks: sets.split("|").map((x, i, a) => ({ ex: x.split("،"), work, rest, rounds, restAfter: i < a.length - 1 ? 60 : 0 })) });
const pgL = (name, level, items, desc, rest = 60) => ({ name, level, mode: "list", desc, items: items.split("،"), rest });
const pgR = (name, level, spec, desc, times = 1) => {
  const seg = (x) => { const [label, min] = x.split(":"); return { ex: [`${label} (${min} دقیقه)`], work: Math.round(Number(min) * 60), rest: 0, rounds: 1 }; };
  const [warm, main, cool] = spec.split("|");
  return { name, level, mode: "interval", desc, blocks: [seg(warm), ...Array.from({ length: times }, () => main.split("،").map(seg)).flat(), seg(cool)] };
};
const PG_MORE = [
  { id: "shape", img: "assets/prog-fitness.webp", icon: "✨", title: "تناسب اندام", desc: "فرم‌دهی و چربی‌سوزی بدون بوکس؛ برای خانه و باشگاه.", programs: [
    pgI("فرم‌دهی تمام‌بدن مبتدی", "مبتدی", 30, 30, 3, "اسکات وزن بدن،شنا روی زانو،پل باسن،پلانک،جامپینگ‌جک", "پایه‌ی تناسب؛ ۳ روز در هفته."),
    pgI("چربی‌سوز ۲۰ دقیقه‌ای", "متوسط", 40, 20, 3, "اسکات پرشی،کوهنورد،لانج متناوب،برپی بدون پرش،بالا آوردن زانو|شنا،دراز و نشست دوچرخه،پلانک‌جک", "ضربان بالا، بدون وسیله."),
    pgI("شکم و پهلو", "متوسط", 30, 15, 3, "کرانچ،دوچرخه،بالا آوردن پا،پلانک پهلو راست،پلانک پهلو چپ،چرخش روسی", "عضلات مرکزی محکم و خوش‌فرم."),
    pgI("باسن و ران", "مبتدی", 40, 20, 3, "پل باسن،اسکات سومو،کیک‌بک راست،کیک‌بک چپ،لانج عقب،دیوارنشین", "فشار کنترل‌شده؛ زانو از نوک پا جلو نزند."),
    pgL("بالاتنه‌ی خوش‌فرم", "متوسط", "۴×۱۰ شنا،۳×۱۲ دیپ روی صندلی،۴×۱۲ ردیف با کوله‌ی سنگین،۳×۱۵ نشر جانب با بطری،۳×۱۲ شنا پایک،۳×۱۵ سوپرمن", "سینه، پشت، شانه و بازو."),
    pgL("باشگاه: فشاری (سینه، شانه، پشت‌بازو)", "متوسط", "۴×۸ پرس سینه هالتر،۳×۱۰ پرس بالاسینه دمبل،۳×۱۰ پرس سرشانه،۳×۱۵ نشر جانب،۳×۱۲ پشت‌بازو سیم‌کش", "وزنه‌ای انتخاب کن که ۲ تکرار ذخیره بماند.", 90),
    pgL("باشگاه: کششی (پشت و جلوبازو)", "متوسط", "۴×۸ زیربغل هالتر خم،۳×۱۰ لت از جلو،۳×۱۲ قایقی سیم‌کش،۳×۱۵ فیس‌پول،۳×۱۲ جلوبازو دمبل", "کتف‌ها را کامل جمع کن.", 90),
    pgL("باشگاه: پا و باسن", "پیشرفته", "۵×۵ اسکات هالتر،۴×۸ ددلیفت رومانیایی،۳×۱۰ اسکات بلغاری هر پا،۳×۱۲ پرس پا،۴×۱۵ ساق ایستاده", "اول فرم درست، بعد وزنه.", 120),
    pgI("صبحگاهی ۱۰ دقیقه", "مبتدی", 40, 10, 2, "درجا زدن،چرخش مفاصل،اسکات آرام،گربه و گاو،پل باسن،پلانک", "شروع سبک روز."),
    pgI("کشش و انعطاف", "مبتدی", 45, 10, 2, "کشش همسترینگ،کشش چهارسر راست،کشش چهارسر چپ،کشش باسن،کشش سینه،حالت کودک", "بعد از تمرین یا روز استراحت."),
  ] },
  { id: "stamina", img: "assets/prog-cardio.webp", icon: "🫀", title: "افزایش استقامت", desc: "قلب و ریه‌ی قوی‌تر بدون بوکس.", programs: [
    pgI("استقامت پایه", "مبتدی", 45, 15, 3, "درجا دویدن،جامپینگ‌جک آرام،پله زدن،اسکی‌باز آرام،بالا آوردن زانو", "آرام و پیوسته؛ بتوانی حرف بزنی."),
    pgI("طناب‌زنی پایه", "مبتدی", 30, 30, 10, "طناب جفت‌پا", "۱۰ نوبت؛ مچ‌ها کار کنند نه شانه."),
    pgI("طناب‌زنی پیشرفته", "پیشرفته", 60, 20, 4, "طناب جفت‌پا،طناب تک‌پا متناوب،طناب زانو بلند|طناب سرعتی،دابل‌آندر یا تک سریع", "ریتم را حفظ کن."),
    pgI("هوازی بدون دویدن", "متوسط", 45, 15, 4, "پله زدن،اسکی‌باز،کوهنورد،جامپینگ‌جک،درجا دویدن تند", "مناسب فضای کوچک."),
    pgI("تاباتای استقامتی", "پیشرفته", 20, 10, 8, "برپی|اسکات پرشی|کوهنورد|زانو بلند", "۴ بلوک تمام‌توان."),
    pgL("نردبان استقامت", "متوسط", "۱۰ برپی،۲۰ اسکات،۳۰ کوهنورد،۴۰ جامپینگ‌جک،۳۰ کوهنورد،۲۰ اسکات،۱۰ برپی", "بدون توقف؛ زمانت را ثبت کن.", 30),
    pgI("دوچرخه/تردمیل تناوبی", "متوسط", 60, 60, 10, "دوچرخه یا تردمیل تند", "۱ دقیقه سخت، ۱ دقیقه آرام؛ اول ۵ دقیقه گرم کن."),
  ] },
  { id: "power", img: "assets/prog-calisthenics.webp", icon: "🏋️", title: "قدرت و استقامت", desc: "عضله‌ای که هم قوی باشد هم دیر خسته شود.", programs: [
    pgL("پایه‌ی قدرت بدون وسیله", "مبتدی", "۳×۱۲ اسکات،۳×۸ شنا،۳×۱۰ لانج هر پا،۳×۱۲ پل باسن،۳×۱۰ سوپرمن،۳×۳۰ ثانیه پلانک", "هر هفته ۱–۲ تکرار اضافه کن."),
    pgI("سیرکویت قدرتی", "متوسط", 40, 20, 4, "اسکات پرشی،شنا،لانج متناوب،دیپ صندلی،پلانک لمس شانه", "۴ دور کامل."),
    pgL("قدرت کامل هالتر A", "متوسط", "۵×۵ اسکات،۵×۵ پرس سینه،۵×۵ زیربغل هالتر،۳×۴۵ ثانیه پلانک", "با B یک روز در میان؛ هر جلسه ۲.۵ کیلو اضافه.", 150),
    pgL("قدرت کامل هالتر B", "متوسط", "۵×۵ اسکات،۵×۵ پرس سرشانه،۳×۵ ددلیفت،۳×۸ بارفیکس", "فرم خراب شد، وزنه را کم کن.", 150),
    pgL("صد تکرار", "پیشرفته", "۱۰۰ اسکات،۱۰۰ شنا (در چند نوبت)،۱۰۰ دراز و نشست،۱۰۰ لانج", "تقسیم کن، ولی همه را تمام کن."),
    pgL("بارفیکس از صفر", "مبتدی", "۴×۲۰ ثانیه آویزان،۴×۸ ردیف معکوس،۵×۳ بارفیکس منفی،۳×۱۲ جلوبازو", "۳ روز در هفته تا اولین بارفیکس.", 90),
    pgI("کتل‌بل/دمبل قدرتی", "پیشرفته", 40, 20, 4, "سوئینگ،گابلت اسکات،پرس تک‌دست راست،پرس تک‌دست چپ،ردیف خم", "کمر صاف، قدرت از لگن."),
    pgI("مرکز بدن فولادی", "متوسط", 40, 20, 3, "پلانک،هالو هولد،پلانک پهلو راست،پلانک پهلو چپ،ددباگ،سوپرمن", "نفس را حبس نکن."),
  ] },
  { id: "running", img: "assets/prog-running.webp", icon: "🏃", title: "برنامه‌های دویدن", desc: "از شروع تا ۱۰ کیلومتر. برای ثبت کیلومتر، از «دویدن» در تمرینات پیشرفته استفاده کن.", programs: [
    pgR("راه‌دوی هفته‌ی ۱", "مبتدی", "پیاده‌روی تند:5|آهسته بدو:1،راه برو:1.5|سرد کردن:5", "۳ روز در هفته.", 8),
    pgR("راه‌دوی هفته‌ی ۳", "مبتدی", "پیاده‌روی تند:5|آهسته بدو:3،راه برو:2|سرد کردن:5", "وقتی هفته‌ی ۱ راحت شد.", 4),
    pgR("راه‌دوی هفته‌ی ۶", "مبتدی", "پیاده‌روی تند:5|آهسته بدو:8،راه برو:2|سرد کردن:5", "قدم بعد: ۳۰ دقیقه پیوسته.", 3),
    pgR("۳۰ دقیقه پیوسته", "متوسط", "پیاده‌روی تند:5|دوی آرام:30|سرد کردن:5", "هدف حدود ۵ کیلومتر."),
    pgR("اینتروال ۴۰۰", "متوسط", "گرم کردن:10|تند:2،آرام:2|سرد کردن:5", "سرعتی که در همه‌ی تکرارها ثابت بماند.", 6),
    pgR("تمپو ۲۰ دقیقه", "متوسط", "گرم کردن:10|تمپو:20|سرد کردن:10", "سخت ولی کنترل‌شده."),
    pgR("هرمی", "پیشرفته", "گرم کردن:10|تند:1،آرام:1،تند:2،آرام:1.5،تند:3،آرام:2،تند:2،آرام:1.5،تند:1،آرام:1|سرد کردن:8", "۱-۲-۳-۲-۱ دقیقه."),
    pgR("VO2max چهار در چهار", "پیشرفته", "گرم کردن:10|خیلی تند:4،آرام:3|سرد کردن:5", "حدود ۹۰٪ ضربان بیشینه.", 4),
    pgR("اسپرینت ۳۰ ثانیه", "پیشرفته", "گرم کردن:10|اسپرینت:0.5،راه برو:2|سرد کردن:8", "حتماً کامل گرم کن.", 8),
    pgR("استقامتی ۱۰ کیلومتر", "پیشرفته", "گرم کردن:5|دوی آرام:65|سرد کردن:5", "هفته‌ای یک بار."),
    pgL("برنامه‌ی هفتگی ۵ کیلومتر", "مبتدی", "شنبه: ۲۵ دقیقه آرام،دوشنبه: اینتروال ۶×۱ دقیقه،چهارشنبه: ۳۰ دقیقه آرام،جمعه: دوی طولانی ۴۰ دقیقه", "۸ هفته؛ هر هفته حداکثر ۱۰٪ اضافه.", 0),
    pgL("برنامه‌ی هفتگی ۱۰ کیلومتر", "پیشرفته", "شنبه: ۴۰ دقیقه آرام،یکشنبه: تمپو ۲۰ دقیقه،سه‌شنبه: ۶×۸۰۰ متر،پنجشنبه: ۳۰ دقیقه ریکاوری،جمعه: ۷۰ دقیقه طولانی", "۱۰ هفته؛ هفته‌ی چهارم سبک‌تر.", 0),
  ] },
];
PG_MORE.forEach((c) => c.programs.forEach((p, i) => { p.id = c.id + "-" + i; }));
PG_DATA.push(...PG_MORE);

// ---- بدون دستگاه و هالتر ----
const NO_GYM = /هالتر|سیم‌کش|پرس پا|لت‌پول|لت از جلو|جلو پا(?! )|جلو پا$|پشت پا|هیپ‌تراست|فلای سینه|ابداکشن|قایقی|ف[ِ]?یس‌پول|ساق ایستاده|اسمیت|دستگاه|تردمیل|دوچرخه یا/;
const isGymEx = (n) => NO_GYM.test(n) || (/ددلیفت|پرس سینه|پرس بالا ?سینه|پرس سرشانه|اسکات هالتر/.test(n) && !/دمبل|کتل|بطری/.test(n));
function removeGymPrograms() {
  const i = PG_DATA.findIndex((c) => c.id === "bodybuilding");
  if (i >= 0) PG_DATA.splice(i, 1);
  PG_DATA.forEach((c) => {
    c.programs = c.programs.filter((p) => {
      const all = p.items || p.blocks?.flatMap((b) => b.ex) || [];
      if (/باشگاه|هالتر|تردمیل/.test(p.name) || (all.length && all.filter(isGymEx).length * 3 >= all.length)) return false;
      if (p.items) p.items = p.items.filter((x) => !isGymEx(x));
      if (p.blocks) p.blocks = p.blocks.map((b) => ({ ...b, ex: b.ex.filter((x) => !isGymEx(x)) })).filter((b) => b.ex.length);
      return true;
    });
  });
}
// ---- یک اسم واحد برای هر حرکت (برای فیلم‌برداری) ----
const EX_ALIAS = { "نشر از جانب": "نشر جانب با دمبل", "نشر از جانب با دمبل": "نشر جانب با دمبل", "نشر جانب با بطری": "نشر جانب با بطری آب", "گابلت اسکات": "اسکات گابلت", "ردیف خم": "ردیف خم دمبل", "جلوبازو": "جلو بازو دمبل", "شراگ شانه": "شراگ دمبل", "سوئینگ": "سوئینگ کتل‌بل", "لانج": "لانج عقب", "درجا زدن": "درجا دویدن", "سایه‌بوکس خیلی": "سایه‌بوکس", "دددباگ": "ددباگ", "دیوار‌نشین": "دیوارنشین", "اسکات وزن بدن": "اسکات", "اسکات هوایی": "اسکات", "اسکات آرام": "اسکات", "دیپ صندلی": "دیپ روی صندلی", "دراز و نشست دوچرخه": "دراز و نشست دوچرخه‌ای", "دوچرخه": "دراز و نشست دوچرخه‌ای", "پلانک پهلو راست": "پلانک کناری راست", "پلانک پهلو چپ": "پلانک کناری چپ", "پلانک لمس شانه": "پلانک با لمس شانه", "بالا آوردن زانو": "زانو بالا", "زانو بلند": "زانو بالا", "پرش اسکات": "اسکات پرشی", "طناب": "طناب‌زنی", "پرش طناب دوبل": "طناب دوبل", "دابل‌آندر یا تک سریع": "طناب دوبل", "دراز و نشست V": "V-up", "جلو بازو": "جلو بازو دمبل", "پشت بازو": "پشت بازو پشت‌سر دمبل", "پرس سرشانه": "پرس سرشانه دمبل", "کشش پشت": "کشش پشت (گربه-گاو)", "گربه و گاو": "کشش پشت (گربه-گاو)", "کشش شانه و سینه": "کشش شانه", "تنفس عمیق": "تنفس و ریکاوری", "شنا استاندارد": "شنا", "برپی کامل": "برپی" };
function exBase(name) {
  let c = pgCore(name).replace(/^[×x]\s*/, "").replace(/^(هر پا)\s*/, "").replace(/ هر پا$/, "");
  if (c.startsWith("راند نمونه:")) return c;
  if (c.startsWith("ترکیب")) return "راند نمونه: ترکیب‌زنی";
  c = c.split("←")[0].replace(/( -)+$/, "").replace(" - ", " ").trim();
  if (c.startsWith("راند")) {
    const kind = ["ریتمیک", "سرعتی", "استقامتی", "همه‌چی", "کار پا", "چرخش دور", "دفاع", "ضربات بدن", "قدرت"].find((k) => c.includes(k));
    return "راند نمونه: " + ({ "همه‌چی": "تمام قدرت", "چرخش دور": "کار پا" }[kind] || kind || "ترکیب‌زنی");
  }
  const test = c.match(/^تست (شنا|اسکات|پلانک|طناب)/);
  if (test) c = test[1];
  c = EX_ALIAS[c] || c;
  if (c.includes("(")) return c;
  c = c.replace(/ (خیلی سبک|سریع|آرام|سبک|با مکث|آهسته|روی ریتم موزیک)$/, (m) => (/^(دوی|دویدن|گرم‌کردن|سرد کردن|پیاده‌روی|راه)/.test(c) ? m : ""));
  return EX_ALIAS[c] || c;
}
const exKeyName = (n) => (exBase(n).includes("(") ? exBase(n).replace(/[()]/g, "") : exBase(n));
function allExerciseNames() {
  const set = new Set();
  const scan = (p) => [...(p.items || []), ...(p.blocks || []).flatMap((b) => b.ex)].forEach((x) => set.add(exKeyName(x)));
  PG_DATA.filter((c) => c.id !== "running").forEach((c) => c.programs.forEach(scan));
  for (const track of ["strength", "aerobic", "endurance", "fitness", "stamina", "power"])
    for (const level of [0, 1, 2]) for (const goal of ["fit", "fatloss", "muscle", "fight"]) for (const equip of ["none", "gym"]) for (const gender of ["m", "f"]) for (const freq of [2, 3, 7])
      for (let n = 1; n <= 100; n++) jrBuildDay({ track, level, goal, equip, gender, freq, minutes: 90 }, n).blocks?.forEach((b) => b.program && scan(b.program));
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b, "fa"));
}
function ExerciseLibrary({ authToken }) {
  const [open, setOpen] = useState(false);
  const [vids, setVids] = useState({});
  const names = useMemo(() => (open ? allExerciseNames() : []), [open]);
  useBackStep(open, () => setOpen(false));
  useEffect(() => { if (open) apiFetchExerciseVideos().then((m) => m && setVids(m)); }, [open]);
  return (
    <div className="mb-3">
      <button onClick={() => setOpen(!open)} data-testid="ex-library" className="w-full rounded-xl py-3 text-sm font-black" style={{ ...JR_FONT, background: "#17161A", color: "#F3EEE6", border: "1px dashed #4DA3FF" }}>🎥 ویدیوی همه‌ی حرکت‌ها (ادمین){open ? ` — ${names.filter((n) => vids[pgKey(n)]).length} از ${names.length}` : ""}</button>
      {open && <ExerciseVideoAdmin names={names} exVideos={vids} authToken={authToken} onChanged={(k, url) => setVids((v) => ({ ...v, [k]: url ? toAbsoluteVideoUrl(url) : undefined }))} />}
    </div>
  );
}

// ---- تنظیمات دقیق‌تر برنامه‌ی مسیر ----
const JR_MORE = {
  intensity: ["شدت تمرین", [["light", "سبک"], ["normal", "معمولی"], ["hard", "سنگین"]]],
  restPref: ["استراحت بین ست‌ها", [["short", "کوتاه"], ["normal", "معمولی"], ["long", "بلند"]]],
  focus: ["تمرکز اضافه", [["none", "متعادل"], ["upper", "بالاتنه"], ["lower", "پا و باسن"], ["core", "شکم و مرکز"]]],
};
const JR_LIMITS = [["knee", "زانو", /پرش|پرشی|لانج|تک‌پا|برپی|جامپ|زانو بالا|دویدن|دوی|جهشی/], ["back", "کمر", /ددلیفت|سوپرمن|برپی|دراز و نشست|V-up|چرخش روسی|بالا آوردن پا|سوئینگ/], ["shoulder", "شانه", /شنا|دیپ|پرس|بارفیکس|پلانک|نشر/], ["wrist", "مچ دست", /شنا|دیپ|برپی|پلانک|کوهنورد/]];
const JR_FOCUS = { upper: ["شنا", "ردیف با حوله", "دیپ روی صندلی"], lower: ["اسکات", "پل باسن", "لانج عقب"], core: ["پلانک", "ددباگ", "چرخش روسی"] };
function jrPersonal(cfg, blocks) {
  const limits = JR_LIMITS.filter(([id]) => (cfg.limits || []).includes(id));
  const safe = (x) => limits.reduce((v, [id, , rx]) => (rx.test(v) ? (id === "back" ? "ددباگ" : "پل باسن") : v), x);
  const uniq = (a) => [...new Set(a)];
  const step = cfg.intensity === "hard" ? 1 : cfg.intensity === "light" ? -1 : 0;
  const rest = cfg.restPref === "short" ? 0.7 : cfg.restPref === "long" ? 1.4 : 1;
  const sets = (x) => (step ? x.replace(/^([۰-۹])(×)/, (m, d, t) => "۰۱۲۳۴۵۶۷۸۹"[Math.max(1, Math.min(8, "۰۱۲۳۴۵۶۷۸۹".indexOf(d) + step))] + t) : x);
  const list = [...blocks];
  if (JR_FOCUS[cfg.focus]) list.splice(list.length - 1, 0, { title: "تمرکز اضافه", minutes: 6, program: { id: "jr-focus", name: "تمرکز اضافه", mode: "list", rest: 45, items: JR_FOCUS[cfg.focus].map((x) => "۳×۱۲ " + x) } });
  return list.map((b) => {
    const p = b.program;
    if (!p) return b;
    return { ...b, program: { ...p,
      ...(p.items && { items: uniq(p.items.map((x) => sets(limits.length ? safe(x) : x))) }),
      ...(p.rest > 0 && { rest: Math.round(p.rest * rest) }),
      ...(p.blocks && { blocks: p.blocks.map((k) => ({ ...k, ex: limits.length ? uniq(k.ex.map(safe)) : k.ex, ...(k.rounds && { rounds: Math.max(1, k.rounds + step) }), ...(k.rest > 0 && { rest: Math.round(k.rest * rest) }) })) }),
    } };
  });
}
function JrMore({ cfg, setOpt }) {
  const chip = (on) => ({ ...JR_FONT, background: on ? "#4DA3FF" : "#0B0B0D", color: on ? "#fff" : "#CFC9BF", border: `1px solid ${on ? "#4DA3FF" : "#3a3940"}` });
  const head = (t) => <div style={{ ...JR_FONT, color: "#E8B33D" }} className="text-[11px] font-black mb-1.5">{t}</div>;
  const age = cfg.age || 25, h = cfg.height || 175, w = cfg.weight || 70;
  const bmi = w / (h / 100) ** 2, hr = 220 - age;
  const limits = cfg.limits || [];
  return (
    <div className="flex flex-col gap-3">
      {Object.entries(JR_MORE).map(([k, [title, opts]]) => (
        <div key={k}>{head(title)}<div className="flex flex-wrap gap-1.5">{opts.map(([v, l]) => <button key={v} onClick={() => setOpt(k, v)} className="rounded-full px-3 py-1.5 text-xs font-bold" style={chip((cfg[k] || opts[k === "focus" ? 0 : 1][0]) === v)}>{l}</button>)}</div></div>
      ))}
      <div>{head("محدودیت یا درد (حرکت‌های پرفشارش جایگزین می‌شن)")}<div className="flex flex-wrap gap-1.5">{JR_LIMITS.map(([id, l]) => <button key={id} data-testid={"limit-" + id} onClick={() => setOpt("limits", limits.includes(id) ? limits.filter((x) => x !== id) : [...limits, id])} className="rounded-full px-3 py-1.5 text-xs font-bold" style={chip(limits.includes(id))}>{l}</button>)}</div></div>
      <TimerStepper label="سن" value={age} min={12} max={75} step={1} onChange={(v) => setOpt("age", v)} />
      <TimerStepper label="قد (سانتی‌متر)" value={h} min={130} max={215} step={1} onChange={(v) => setOpt("height", v)} />
      <TimerStepper label="وزن (کیلو)" value={w} min={35} max={160} step={1} onChange={(v) => setOpt("weight", v)} />
      <div className="rounded-xl p-3 text-[11px] leading-6" data-testid="jr-stats" style={{ ...JR_FONT, color: "#F3EEE6", background: "#0B0B0D", border: "1px solid #3a3940" }}>
        شاخص توده‌ی بدنی: <b>{bmi.toFixed(1)}</b> ({bmi < 18.5 ? "کم‌وزن" : bmi < 25 ? "طبیعی" : bmi < 30 ? "اضافه‌وزن" : "بالا"}) — برای ورزشکار عضلانی دقیق نیست.<br />
        ضربان هدف چربی‌سوزی: <b>{Math.round(hr * 0.6)} تا {Math.round(hr * 0.7)}</b> • هوازی: <b>{Math.round(hr * 0.7)} تا {Math.round(hr * 0.85)}</b><br />
        کالری تقریبی هر جلسه: <b>{Math.round((6 * 3.5 * w / 200) * (cfg.minutes || 45))}</b> • حجم هفته: <b>{(Number(cfg.freq) === 7 ? 6 : Number(cfg.freq) || 3) * (cfg.minutes || 45)}</b> دقیقه
        {(limits.length > 0 || age < 16 || age > 55) && <div style={{ color: "#F5A524" }}>قبل از شروع با پزشک یا مربی مشورت کن؛ جایگزینی خودکار جای تشخیص پزشکی را نمی‌گیرد.</div>}
      </div>
    </div>
  );
}

removeGymPrograms();
const PG_FREE = ["tabata"];
PG_DATA.forEach((c, i) => { c.color = ["#D91E2B", "#4DA3FF", "#F3EEE6"][i % 3]; });

const PG_LEVEL_COLOR = { "مبتدی": "#4DA3FF", "متوسط": "#F3EEE6", "پیشرفته": "#D91E2B" };
const fmtMMSS = (sec) => { const s = Math.max(0, Math.ceil(sec)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

// پخش‌کننده‌ی تایمر مشترک: لیستی از مرحله‌ها (steps) رو یکی‌یکی اجرا می‌کنه
function ProgramPlayer({ title, steps, onExit, extra, exVideos, onComplete }) {
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(steps[0] ? steps[0].dur : 0);
  const [mode, setMode] = useState("idle"); // idle | running | paused | done
  const audioRef = useRef(null);
  const endRef = useRef(0);
  const idxRef = useRef(0);
  const modeRef = useRef("idle");
  const lastTickRef = useRef(-1);
  const getAudio = () => { if (!audioRef.current) audioRef.current = makeTimerAudio(); return audioRef.current; };
  const beep = (fn) => { try { fn(getAudio()); } catch {} };
  const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
  const setM = (m) => { modeRef.current = m; setMode(m); };
  const completedRef = useRef(false);
  const gate = useTrainGate();
  const t0Ref = useRef(Date.now());
  useEffect(() => { if (mode === "done" && !completedRef.current) { completedRef.current = true; logActivity("workout", { min: Math.min(120, (Date.now() - t0Ref.current) / 60000) }); onComplete && onComplete(); } }, [mode]);

  const enter = (i) => {
    idxRef.current = i;
    setIdx(i);
    const s = steps[i];
    endRef.current = Date.now() + s.dur * 1000;
    lastTickRef.current = -1;
    setLeft(s.dur);
    if (s.type === "work") { beep((a) => a.bell(1)); buzz(300); }
    else if (s.type === "rest") { beep((a) => a.bell(2)); buzz([150, 80, 150]); }
  };

  useEffect(() => {
    if (mode !== "running") return undefined;
    const id = setInterval(() => {
      if (modeRef.current !== "running") return;
      const rem = (endRef.current - Date.now()) / 1000;
      const whole = Math.ceil(rem);
      if (rem <= 0) {
        const n = idxRef.current + 1;
        if (n >= steps.length) { setLeft(0); setM("done"); beep((a) => a.bell(3)); buzz([300, 120, 300, 120, 600]); }
        else enter(n);
        return;
      }
      setLeft(rem);
      if (whole <= 3 && whole !== lastTickRef.current) { lastTickRef.current = whole; beep((a) => a.tick()); }
    }, 100);
    return () => clearInterval(id);
  }, [mode]);

  useEffect(() => () => { modeRef.current = "idle"; try { audioRef.current && audioRef.current.close(); } catch {} }, []);

  const start = () => { beep((a) => a.unlock()); gate.run(() => { enter(0); setM("running"); }); };
  const pause = () => { endRef.current = endRef.current - Date.now(); setM("paused"); };   // باقیمونده رو نگه می‌داره
  const resume = () => { beep((a) => a.unlock()); endRef.current = Date.now() + endRef.current; setM("running"); };
  const skip = () => { const n = idxRef.current + 1; if (n >= steps.length) { setM("done"); setLeft(0); beep((a) => a.bell(3)); } else enter(n); };
  const prev = () => { enter(Math.max(0, idxRef.current - 1)); };
  const reset = () => { setM("idle"); setIdx(0); setLeft(steps[0] ? steps[0].dur : 0); };

  const s = steps[idx] || steps[0];
  const colorOf = { prep: "#4DA3FF", work: "#D91E2B", rest: "#4DA3FF" };
  const col = mode === "done" ? "#F3EEE6" : colorOf[s.type] || "#D91E2B";
  const nextWork = s.type === "rest" ? s.next : (steps.slice(idx + 1).find((x) => x.type === "work") || {}).name;
  const R = 104, C = 2 * Math.PI * R;
  const prog = s ? 1 - Math.min(1, Math.max(0, left / s.dur)) : 1;
  const workSteps = steps.filter((x) => x.type === "work");
  const workDone = steps.slice(0, idx).filter((x) => x.type === "work").length;

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6 flex flex-col" dir={APP_DIR}
      style={{ background: mode !== "idle" ? `radial-gradient(ellipse at 50% 28%, ${col}33 0%, rgba(11,11,13,0) 65%)` : undefined, transition: "background .4s" }}>
      <div className="flex items-center justify-between mb-3">
        <button onClick={onExit} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block">{"› بازگشت"}</button>
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">{`حدود ${pgMin(steps)} دقیقه`}</span>
      </div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-center text-base font-black mb-2">{title}</div>

      <div className="flex flex-col items-center my-2">
        <div className="relative" style={{ width: 240, height: 240 }}>
          <svg width="240" height="240" viewBox="0 0 240 240" style={{ transform: "rotate(-90deg)" }}>
            <circle cx="120" cy="120" r={R} stroke="#222127" strokeWidth="12" fill="none" />
            <circle cx="120" cy="120" r={R} stroke={col} strokeWidth="12" fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (mode === "idle" ? 0 : prog))} style={{ filter: `drop-shadow(0 0 8px ${col})` }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: col }} className="text-xs font-black mb-1">
              {mode === "done" ? "تمرین تموم شد 🎉" : mode === "idle" ? "آماده؟" : s.type === "prep" ? "آماده‌سازی" : s.type === "rest" ? "استراحت" : "تمرین"}
            </div>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: `0 0 18px ${col}88` }} className="text-5xl font-bold">{mode === "idle" ? fmtMMSS(steps[0].dur) : fmtMMSS(left)}</div>
          </div>
        </div>
        {mode !== "idle" && mode !== "done" && (
          <div className="w-full mt-3">
            <ExerciseClip name={s.type === "work" ? s.name : (s.type === "rest" ? s.next : (steps.find((x) => x.type === "work") || {}).name)} exVideos={exVideos} />
          </div>
        )}
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-center text-lg font-black mt-3 leading-8 min-h-[3.5rem]">
          {mode === "idle" ? "برای شروع بزن" : mode === "done" ? "آفرین! یه کم کشش بده." : s.type === "rest" ? (s.next ? `بعدی: ${s.next}` : "نفس بگیر") : s.name}
        </div>
        {mode !== "idle" && mode !== "done" && s.type === "work" && s.rounds > 1 && (
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">{`دور ${s.round} از ${s.rounds}`}</div>
        )}
        {mode !== "idle" && mode !== "done" && nextWork && s.type === "work" && (
          <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs mt-1">{`بعدی: ${nextWork}`}</div>
        )}
        {workSteps.length > 1 && <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs mt-1">{`${Math.min(workDone + (s && s.type === "work" ? 1 : 0), workSteps.length)} / ${workSteps.length} حرکت`}</div>}
      </div>

      <div className="flex items-center justify-center gap-3 mt-3">
        {mode === "idle" && (
          <button onClick={start} className="rounded-2xl px-10 py-3.5 text-base" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "linear-gradient(135deg,#1C6FD1,#4DA3FF)", color: "#fff", boxShadow: "0 0 18px rgba(77,163,255,0.5)" }}>شروع</button>
        )}
        {mode === "running" && (<>
          <button onClick={prev} className="rounded-2xl px-4 py-3.5 text-sm" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "#2a292e", color: "#F3EEE6" }}>قبلی</button>
          <button onClick={pause} className="rounded-2xl px-8 py-3.5 text-base" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "#F3EEE6", color: "#0B0B0D" }}>توقف</button>
          <button onClick={skip} className="rounded-2xl px-4 py-3.5 text-sm" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "#2a292e", color: "#F3EEE6" }}>بعدی</button>
        </>)}
        {mode === "paused" && (<>
          <button onClick={resume} className="rounded-2xl px-8 py-3.5 text-base" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "linear-gradient(135deg,#1C6FD1,#4DA3FF)", color: "#fff" }}>ادامه</button>
          <button onClick={reset} className="rounded-2xl px-5 py-3.5 text-sm" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "#2a292e", color: "#F3EEE6" }}>از اول</button>
        </>)}
        {mode === "done" && (
          <button onClick={reset} className="rounded-2xl px-8 py-3.5 text-base" style={{ fontFamily: "Vazirmatn, sans-serif", fontWeight: 900, background: "#F3EEE6", color: "#0B0B0D" }}>دوباره</button>
        )}
      </div>
      {extra}
      {gate.node}
    </div>
  );
}

// پیش‌نمایش ترتیب حرکت‌ها (قبل از شروع)
function ProgramMoveList({ steps }) {
  const works = steps.filter((x) => x.type === "work");
  return (
    <div className="rounded-xl p-3 mb-4" style={{ background: "#17161A", border: "1px solid #2a292e" }}>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black mb-2">{`حرکت‌ها (${works.length})`}</div>
      <div className="flex flex-col gap-1">
        {works.map((w, i) => (
          <div key={i} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6">{`${i + 1}. ${w.name} — ${w.dur >= 60 ? Math.round(w.dur / 60) + " دقیقه" : w.dur + " ثانیه"}`}</div>
        ))}
      </div>
    </div>
  );
}

// AMRAP: شمارش معکوس کل زمان + شمارنده‌ی دور
function AmrapPlayer({ program, onExit, exVideos }) {
  const steps = useMemo(() => [{ type: "prep", name: "آماده شو", dur: PG_PREP }, { type: "work", name: "AMRAP", dur: program.total, round: 1, rounds: 1 }], [program]);
  const [rounds, setRounds] = useState(0);
  const extra = (
    <div className="mt-4 rounded-xl p-3" style={{ background: "#17161A", border: "1px solid #4DA3FF" }}>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#4DA3FF" }} className="text-xs font-black mb-2">در هر دور:</div>
      {program.items.map((it, i) => (<div key={i}><ExerciseClip name={it} exVideos={exVideos} height={120} /><div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm leading-7">{it}</div></div>))}
      <div className="flex items-center justify-center gap-4 mt-3">
        <button onClick={() => setRounds((r) => Math.max(0, r - 1))} className="rounded-xl w-11 h-11 text-xl font-black" style={{ background: "#2a292e", color: "#F3EEE6" }}>−</button>
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-3xl font-bold w-24 text-center">{rounds}<span style={{ fontFamily: "Vazirmatn, sans-serif", fontSize: 12, color: "#F3EEE6" }}>{" دور"}</span></div>
        <button onClick={() => setRounds((r) => r + 1)} className="rounded-xl w-11 h-11 text-xl font-black" style={{ background: "#4DA3FF", color: "#0B0B0D" }}>+</button>
      </div>
    </div>
  );
  return <ProgramPlayer title={program.name} steps={steps} onExit={onExit} extra={extra} exVideos={exVideos} />;
}

// برنامه‌ی ست و تکرار: چک‌لیست + تایمر استراحت
function ListWorkout({ program, onExit, exVideos, onComplete }) {
  const t0Ref = useRef(Date.now());
  const [done, setDone] = useState({});
  const completedRef = useRef(false);
  const [restLeft, setRestLeft] = useState(0);
  const audioRef = useRef(null);
  const restSec = program.rest || 60;
  useEffect(() => {
    if (restLeft <= 0) return undefined;
    const id = setTimeout(() => {
      const n = restLeft - 1;
      if (n <= 3 && n > 0) { try { (audioRef.current || (audioRef.current = makeTimerAudio())).tick(); } catch {} }
      if (n === 0) { try { (audioRef.current || (audioRef.current = makeTimerAudio())).bell(1); navigator.vibrate && navigator.vibrate(300); } catch {} }
      setRestLeft(n);
    }, 1000);
    return () => clearTimeout(id);
  }, [restLeft]);
  useEffect(() => () => { try { audioRef.current && audioRef.current.close(); } catch {} }, []);
  const startRest = () => { try { (audioRef.current || (audioRef.current = makeTimerAudio())).unlock(); } catch {} setRestLeft(restSec); };
  const count = Object.values(done).filter(Boolean).length;
  useEffect(() => { if (count >= program.items.length && count > 0 && !completedRef.current) { completedRef.current = true; logActivity("workout", { min: Math.min(120, (Date.now() - t0Ref.current) / 60000) }); onComplete && onComplete(); } }, [count]);
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <button onClick={onExit} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block mb-3">{"› بازگشت"}</button>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black mb-1">{program.name}</div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6 mb-3">{program.desc}</div>
      <div className="flex flex-col gap-2 mb-4">
        {program.items.map((it, i) => (
          <div key={i}>
          <ExerciseClip name={it} exVideos={exVideos} height={150} />
          <button onClick={() => setDone((d) => ({ ...d, [i]: !d[i] }))} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-right"
            style={{ background: done[i] ? "rgba(77,163,255,0.12)" : "#17161A", border: `1px solid ${done[i] ? "#4DA3FF" : "#2a292e"}` }}>
            <span className="rounded-full flex items-center justify-center shrink-0" style={{ width: 24, height: 24, border: `2px solid ${done[i] ? "#4DA3FF" : "#55535a"}`, background: done[i] ? "#4DA3FF" : "transparent", color: "#0B0B0D", fontWeight: 900, fontSize: 14 }}>{done[i] ? "✓" : ""}</span>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: done[i] ? "#8A8790" : "#F3EEE6", textDecoration: done[i] ? "line-through" : "none" }} className="text-sm font-bold">{it}</span>
          </button>
          </div>
        ))}
      </div>
      <div className="rounded-2xl p-4 text-center" style={{ background: "#17161A", border: "1px solid #4DA3FF", boxShadow: "0 0 14px rgba(77,163,255,0.3)" }}>
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#4DA3FF" }} className="text-xs font-black mb-1">{`تایمر استراحت بین ست‌ها (${restSec} ثانیه)`}</div>
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-4xl font-bold mb-2">{fmtMMSS(restLeft || restSec)}</div>
        {restLeft > 0 ? (
          <button onClick={() => setRestLeft(0)} className="rounded-xl px-6 py-2.5 text-sm font-bold" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#2a292e", color: "#F3EEE6" }}>لغو</button>
        ) : (
          <button onClick={startRest} className="rounded-xl px-6 py-2.5 text-sm font-bold" style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(135deg,#1C6FD1,#4DA3FF)", color: "#fff" }}>شروع استراحت</button>
        )}
      </div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs text-center mt-3">{`${count} از ${program.items.length} حرکت انجام شد`}</div>
    </div>
  );
}

function ProgramsScreen({ onBack, isAdmin, authToken, plan, onSubscribe, initialCat, solo }) {
  const canOpen = (c) => isAdmin || PG_FREE.includes(c.id) || hasSub(plan);
  const initC = initialCat ? PG_DATA.find((x) => x.id === initialCat) : null;
  const [lockedCat, setLockedCat] = useState(initC && !canOpen(initC) ? initC : null);
  const [exVideos, setExVideos] = useState({});
  useEffect(() => { let alive = true; apiFetchExerciseVideos().then((m) => { if (alive && m) setExVideos(m); }); return () => { alive = false; }; }, []);
  const onVideoChanged = (k, url) => setExVideos((m) => { const n = { ...m }; if (url) n[k] = url; else delete n[k]; return n; });
  const [cat, setCat] = useState(initC && canOpen(initC) ? initC : null);
  const [prog, setProg] = useState(null);
  const [playing, setPlaying] = useState(false);
  useBackStep(Boolean(cat) && !solo, () => setCat(null));
  useBackStep(Boolean(prog), () => setProg(null));
  useBackStep(playing, () => setPlaying(false));
  useBackStep(Boolean(lockedCat), () => setLockedCat(null));
  const gate = useTrainGate();
  const startProgram = () => gate.run(() => {
    apiFetchExerciseVideos().then((m) => { if (m) setExVideos(m); }); // اگه قبلاً به‌خاطر نت ضعیف نیومده بودن
    setPlaying(true);
  });
  // دکمه‌ی بازگشت گوشی داخل «تمرینات پیشرفته»: مرحله‌به‌مرحله برگرده
  useEffect(() => {
    if (!solo) return;
    window.__condBack = () => {
      if (playing) { setPlaying(false); return true; }
      if (prog) { setProg(null); return true; }
      return false;
    };
    return () => { window.__condBack = null; };
  }, [solo, playing, prog]);

  const hdr = (backFn, title) => (
    <div className="flex items-center justify-between mb-3">
      <button onClick={backFn} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block">{"› بازگشت"}</button>
      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black">{title}</span>
    </div>
  );

  // ۱) پخش‌کننده
  if (prog && playing) {
    if (prog.mode === "amrap") return <AmrapPlayer program={prog} onExit={() => setPlaying(false)} exVideos={exVideos} />;
    if (prog.mode === "list") return <ListWorkout program={prog} onExit={() => setPlaying(false)} exVideos={exVideos} />;
    return <ProgramPlayer title={prog.name} steps={pgBuildSteps(prog)} onExit={() => setPlaying(false)} exVideos={exVideos} />;
  }

  // ۲) جزئیات برنامه
  if (prog) {
    const steps = prog.mode === "interval" ? pgBuildSteps(prog) : null;
    return (
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
        {hdr(() => setProg(null), cat.title)}
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-1">{prog.name}</div>
        <div className="flex items-center gap-2 mb-2">
          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ fontFamily: "Vazirmatn, sans-serif", background: `color-mix(in srgb, ${PG_LEVEL_COLOR[prog.level]} 13%, #17161A)`, color: PG_LEVEL_COLOR[prog.level], border: `1px solid ${PG_LEVEL_COLOR[prog.level]}` }}>{prog.level}</span>
          {steps && <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">{`حدود ${pgMin(steps)} دقیقه`}</span>}
          {prog.mode === "amrap" && <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">{`${Math.round(prog.total / 60)} دقیقه`}</span>}
        </div>
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm leading-7 mb-4">{prog.desc}</div>
        {steps && <ProgramMoveList steps={steps} />}
        {prog.mode !== "interval" && (
          <div className="rounded-xl p-3 mb-4" style={{ background: "#17161A", border: "1px solid #2a292e" }}>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-black mb-2">{prog.mode === "amrap" ? "حرکت‌های هر دور" : "حرکت‌ها"}</div>
            {prog.items.map((it, i) => (<div key={i} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6">{`${i + 1}. ${it}`}</div>))}
          </div>
        )}
        {isAdmin && (
          <ExerciseVideoAdmin
            names={prog.mode === "interval" ? pgBuildSteps(prog).filter((x) => x.type === "work").map((x) => x.name) : prog.items}
            exVideos={exVideos} authToken={authToken} onChanged={onVideoChanged}
          />
        )}
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-[11px] leading-5 mb-4">{PG_SAFETY}</div>
        {gate.node}
        <button onClick={startProgram} className="w-full rounded-xl py-3.5 text-sm font-bold" style={{ fontFamily: "Vazirmatn, sans-serif", background: `linear-gradient(135deg, ${cat.color}, ${cat.color}CC)`, color: "#fff", boxShadow: `0 0 18px ${cat.color}77` }}>شروع تمرین</button>
      </div>
    );
  }

  // ۳) لیست برنامه‌های یک سیستم
  if (cat) {
    return (
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
        {hdr(solo ? onBack : () => setCat(null), solo ? tr("تمرینات پیشرفته") : "برنامه‌های تمرینی")}
        <div className="flex items-center gap-3 mb-2">
          <span style={{ fontSize: 30 }}>{cat.icon}</span>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: cat.color }} className="text-lg font-black">{cat.title}</span>
        </div>
        <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm leading-7 mb-4">{cat.desc}</div>
        <div className="flex flex-col gap-2.5">
          {cat.programs.map((p) => (
            <button key={p.id} onClick={() => setProg(p)} className="rounded-xl px-4 py-3.5 text-right flex items-center justify-between gap-3" style={{ background: "#17161A", border: `1px solid ${cat.color}`, boxShadow: `0 0 12px ${cat.color}44` }}>
              <span className="flex flex-col gap-1">
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black">{p.name}</span>
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: PG_LEVEL_COLOR[p.level] }} className="text-[11px] font-bold">{p.level}</span>
              </span>
              <span style={{ color: cat.color, fontSize: 22 }}>{"‹"}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ۴) لیست سیستم‌های تمرینی (باکس‌ها)
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} style={{ color: "#0B0B0D", fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE" }} className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block">{"› بازگشت"}</button>
      </div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xl font-black mb-1">برنامه‌های تمرینی</div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6 mb-4">سیستم تمرینی مورد نظرت رو انتخاب کن و با تایمر همراه تمرین کن.</div>
      {isAdmin && <ExerciseLibrary authToken={authToken} />}
        <div className="grid grid-cols-2 gap-3">
        {PG_DATA.filter((c) => c.id !== "boxing").map((c) => (
          <button key={c.id} onClick={() => (canOpen(c) ? setCat(c) : setLockedCat(c))} className="relative rounded-2xl p-3.5 text-center flex flex-col items-center justify-center gap-2" style={{ minHeight: 190, opacity: canOpen(c) ? 1 : 0.85, background: `linear-gradient(145deg, color-mix(in srgb, ${c.color} 15%, #17161A), #17161A 70%)`, border: `1px solid ${c.color}`, boxShadow: `0 0 16px ${c.color}55, inset 0 0 14px ${c.color}18` }}>
            {c.img ? (
              <img src={c.img} alt="" draggable={false} style={{ height: 112, width: "auto", maxWidth: "100%", objectFit: "contain", filter: `drop-shadow(0 4px 10px ${c.color}66)` }} />
            ) : (
              <span style={{ fontSize: 56, height: 112, display: "flex", alignItems: "center", filter: `drop-shadow(0 0 8px ${c.color})` }}>{c.icon}</span>
            )}
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black leading-5">{c.title}</span>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: c.color }} className="text-[10px] font-bold">{`${c.programs.length} برنامه`}</span>
            {!canOpen(c) && <span className="absolute top-2 left-2 text-base" style={{ filter: "drop-shadow(0 0 4px #000)" }}>🔒</span>}
            {PG_FREE.includes(c.id) && !isAdmin && !hasSub(plan) && <span className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9px] font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#4DA3FF", color: "#0B0B0D" }}>رایگان</span>}
          </button>
        ))}
      </div>
      <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-[11px] leading-5 mt-5">{PG_SAFETY}</div>
      {lockedCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.75)" }} onClick={() => setLockedCat(null)}>
          <div className="w-full rounded-2xl p-5 text-center" dir={APP_DIR} style={{ maxWidth: 320, background: "#17161A", border: "1px solid #F3EEE6", boxShadow: "0 0 22px rgba(243,238,230,0.35)" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 38 }}>🔒</div>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black mt-1 mb-2">{lockedCat.title}</div>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm leading-7 mb-4">این بخش با خرید «اشتراک» باز می‌شه. فقط تاباتا برای همه رایگانه.</div>
            <button onClick={() => { setLockedCat(null); onSubscribe && onSubscribe(); }} className="w-full rounded-xl py-3 text-sm font-bold mb-2" style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(135deg, #8F1019, #D91E2B)", color: "#FFFFFF" }}>مشاهده اشتراک</button>
            <button onClick={() => setLockedCat(null)} className="w-full rounded-xl py-2.5 text-sm font-bold" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#2a292e", color: "#F3EEE6" }}>بستن</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- مسیر پیشرفت ۱۰۰ روزه: موتور ساخت برنامه ----------
const JR_WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const jrFa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const JR_DEFAULT = { level: 0, track: "strength", freq: 7, gender: "m", goal: "fit", equip: "none", minutes: 45 };
const JR_TOTAL_DAYS = 100;

// ---- بانک تمرین‌ها ----
const JR_POOL = {
  none: {
    push: [
      ["شنا روی زانو", "شنا با شیب (دست روی میز)", "شنا دست‌پهن روی زانو", "شنا استاندارد (هر چقدر می‌تونی)", "دیپ روی صندلی"],
      ["شنا استاندارد", "شنا الماسی", "شنا پایه‌بلند", "دیپ روی صندلی", "شنا با مکث پایین"],
      ["شنا انفجاری", "شنا الماسی", "شنا پایک (شانه)", "شنا پایه‌بلند", "شنا آهسته (۳ ثانیه پایین)"],
    ],
    pull: [
      ["ردیف معکوس زیر میز", "سوپرمن", "ردیف با حوله", "جلو بازو با حوله (مقاومتی)"],
      ["ردیف معکوس زیر میز", "بارفیکس منفی (آهسته پایین)", "سوپرمن با مکث", "جلو بازو با حوله (مقاومتی)"],
      ["بارفیکس", "بارفیکس منفی آهسته", "ردیف تک‌دست با کیف سنگین", "سوپرمن با مکث"],
    ],
    legs: [
      ["اسکات", "لانج عقب", "پل باسن", "اسکات دیوار", "ساق پا ایستاده"],
      ["اسکات بلغاری", "لانج جهشی", "پل باسن تک‌پا", "اسکات با مکث", "ساق پا تک‌پا"],
      ["اسکات پرشی", "اسکات تک‌پا (پیستول با کمک)", "لانج واکینگ", "پل باسن تک‌پا با مکث", "اسکات بلغاری آهسته"],
    ],
    glute: ["پل باسن", "کیک‌بک چهارنقطه", "حرکت پا به‌پهلو (خوابیده)", "اسکات سومو", "پل باسن تک‌پا"],
    shoulder: ["نشر جانب با بطری آب", "شنا پایک", "چرخش شانه با حوله", "شراگ با کیف"],
  },
  gym: {
    push: [["پرس سینه دمبل", "پرس سرشانه دمبل", "نشر از جانب با دمبل", "پشت بازو پشت‌سر دمبل", "شنا"], ["پرس سینه دمبل", "پرس بالا سینه دمبل", "پرس سرشانه دمبل", "نشر از جانب با دمبل", "دیپ", "شنا الماسی"], ["پرس بالا سینه دمبل", "پرس سرشانه دمبل", "دیپ با وزنه", "قفسه سینه دمبل", "شنا پایه‌بلند", "نشر از جانب با دمبل"]],
    pull: [["ردیف تک‌دست دمبل", "ردیف خم دمبل", "جلو بازو دمبل", "نشر خم به عقب"], ["ردیف تک‌دست دمبل", "بارفیکس", "ردیف خم دمبل", "نشر خم به عقب", "جلو بازو چکشی"], ["بارفیکس", "ردیف تک‌دست دمبل", "ردیف خم دمبل", "جلو بازو چکشی", "شراگ دمبل"]],
    legs: [["اسکات گابلت", "لانج دمبل", "رومانیایی ددلیفت با دمبل", "پل باسن", "ساق پا ایستاده"], ["اسکات گابلت", "اسکات بلغاری", "رومانیایی ددلیفت با دمبل", "لانج دمبل", "پل باسن تک‌پا"], ["اسکات بلغاری", "لانج واکینگ با دمبل", "رومانیایی ددلیفت با دمبل", "اسکات گابلت", "ساق پا تک‌پا"]],
    glute: ["پل باسن با دمبل", "اسکات سومو", "کیک‌بک چهارنقطه", "رومانیایی ددلیفت با دمبل", "پل باسن تک‌پا"],
    shoulder: ["نشر از جانب با دمبل", "پرس سرشانه دمبل", "نشر خم به عقب", "شراگ دمبل"],
  },
};
const JR_POWER = {
  none: ["شنا انفجاری", "اسکات پرشی", "برپی", "پرش روی پله/جعبه", "چرخش پرتاب کیف شنی"],
  gym: ["پرتاب توپ مدیسین به دیوار", "سوئینگ کتل‌بل", "اسکات پرشی سبک", "چرخش مدیسین‌بال (پرتاب چرخشی)"],
};
const JR_CORE = [
  ["پلانک", "دراز و نشست دوچرخه‌ای", "بالا آوردن پا", "پلانک کناری راست", "پلانک کناری چپ", "دددباگ (Dead Bug)"],
  ["پلانک", "چرخش روسی", "بالا آوردن پا", "پلانک با لمس شانه", "کوهنورد آرام", "پلانک کناری راست", "پلانک کناری چپ"],
  ["پلانک با لمس شانه", "V-up", "چرخش روسی با وزنه", "کوهنورد سریع", "بالا آوردن پا آویزان (یا روی زمین)", "پلانک کناری با بالا بردن پا"],
];
const JR_HIIT = [
  ["جامپینگ‌جک", "اسکات", "شنا روی زانو", "کوهنورد آرام", "پلانک‌جک", "زانو بالا", "لانج متناوب"],
  ["برپی (نیم)", "اسکات پرشی", "شنا", "کوهنورد", "لانج جهشی", "اسکی‌باز", "زانو بالا سریع"],
  ["برپی کامل", "اسکات پرشی", "شنا انفجاری", "کوهنورد سریع", "لانج جهشی", "V-up", "برپی با شنا"],
];
const JR_BOXCOND = ["سایه‌بوکس سریع", "طناب‌زنی", "جَب-کراس سرعتی", "هوک-آپرکات پیوسته", "اسلیپ-رول ریتمیک", "برپی", "پیوت و ضربه", "زانو بالا + جَب"];
const JR_WARM = ["چرخش گردن و شانه", "چرخش مچ و آرنج", "چرخش کمر و لگن", "زانو بالا (درجا)", "پاشنه به باسن", "جامپینگ‌جک سبک", "سایه‌بوکس خیلی سبک"];
const JR_COOL = ["کشش گردن", "کشش شانه و سینه", "کشش پشت (گربه-گاو)", "کشش جلو ران", "کشش پشت ران", "کشش ساق", "کشش باسن", "تنفس عمیق (ریکاوری)"];

// ---- ضربات و دفاع (سیستم شماره‌گذاری بوکس: ۱=جَب ۲=کراس ۳=هوک جلو ۴=هوک عقب ۵=آپرکات جلو ۶=آپرکات عقب) ----
const JR_COMBOS = [
  ["۱-۲ (جَب-کراس)", "۱-۱-۲", "۱-۲-۳ (جَب-کراس-هوک)", "۲-۳-۲", "۱-۲-۵-۲", "۱-۲ و بعدش خروج با پا"],
  ["۱-۲-۳-۲", "۱-۲-۳-۴", "۱-۲-اسلیپ-۲", "۱-۱-۲-۳-۲", "۲-۳-۶-۳", "۱-۲-رول-۳-۲", "۱-۲-۵-۶-۳"],
  ["۱-۲-۳-۲-رول-۳-۴", "۱-۲-اسلیپ-۲-۳-۲", "۱-۲-۵-۶-۳-۲", "۱-۱-۲-باب‌ویو-۳-۴-۳", "۱-۲-۳-پولبک-۲-۳-۲", "۲-۳-رول-۳-۴-۵-۳", "۱-اسلیپ-۲-رول-۳-۲-پیوت"],
];
const JR_DEFENSE = ["اسلیپ (جاخالی کناری) راست و چپ", "رول (چرخش زیر ضربه‌ی خیالی) به‌شکل U", "باب‌ویو (خم شدن و حرکت زیر ضربه)", "پولبک (عقب کشیدن سر)", "پَری و بلاک (دفع ضربه با دست)", "شولدر رول (چرخش شانه)", "پیوت و زاویه گرفتن"];
const JR_FOOTWORK = ["کار پا: قدم و کشیدن (Step-Drag)", "چرخش دور حریف (ساعتگرد)", "چرخش دور حریف (پادساعتگرد)", "جلو و عقب (In & Out) همراه جَب", "پیوت چپ و راست", "حرکت زیگزاگ (رقص سر و کار پا)"];
const JR_HEADMOVE = ["رقص سر: اسلیپ-اسلیپ-رول بدون ضربه", "رقص سر + جَب بعد هر جاخالی", "رول-باب‌ویو پشت‌سرهم و ریتمیک", "رقص سر با دست‌های بالا (روی ریتم موزیک)"];
const JR_COUNTER = ["اسلیپ راست ← ضدحمله ۲-۳", "پولبک ← ۱-۲ ضد", "رول چپ ← هوک بدن ۳ ← ۲", "پَری ← ۲ ← ۳", "باب‌ویو ← ۳-۲-۳ از زیر"];
const JR_POWERRND = ["قدرت: ۲-۳ سنگین (۱۰ ثانیه تمام قدرت / ۵ ثانیه آرام)", "راند سرعت: ۱-۱-۲ سریع", "ضربات بدن: ۳ بدن-۳ سر-۲", "آپرکات‌های پشت‌سرهم ۵-۶ با ریتم", "ترکیب‌های سنگین ۱-۲-۳-۲ با پرتاب وزن بدن"];
const JR_TIPS = [
  "قبل از تمرین ۱ تا ۲ ساعت قبل یه وعده سبک بخور و حین تمرین آب کافی بنوش.",
  "خواب ۷ تا ۸ ساعته نصف نتیجه‌ی تمرینه؛ امشب زودتر بخواب.",
  "پروتئین کافی (تخم‌مرغ، مرغ، ماهی، حبوبات) بعد از تمرین عضلات رو بازسازی می‌کنه.",
  "تکنیک مهم‌تر از سرعته؛ ضربه‌هات رو کنترل‌شده بزن.",
  "اگه درد مفصل داشتی، حرکت رو قطع کن و استراحت بده.",
  "دست‌ها همیشه نزدیک چانه و چانه پایین؛ حتی وقتی خسته‌ای.",
  "نفس رو با ضربه خارج کن (ش‌ش‌ش) تا زودتر خسته نشی.",
  "هر هفته یه ذره سخت‌تر؛ ولی هیچ‌وقت تمرین رو با خستگی شدید و درد ادامه نده.",
  "یه لیوان آب بعد از بیدار شدن، انرژی روزت رو بالا می‌بره.",
  "نتایجت رو یادداشت کن؛ دیدن پیشرفت بهترین انگیزه‌ست.",
];

// ---- پارامترهای شدت: سطح × فاز ----
// فازها: ۱-۳ پایه‌ریزی | ۵-۷ ساخت | ۹-۱۱ تشدید | ۱۳-۱۵ اوج؛ هفته‌های ۴ و ۸ و ۱۲ هفته‌ی کم‌فشار (ریکاوری)
function jrParams(cfg, w) {
  const L = cfg.level;
  const deload = w % 4 === 0 && w < 15;
  const ph = w <= 3 ? 0 : w <= 7 ? 1 : w <= 11 ? 2 : 3;
  const roundSec = [[120, 120, 150, 150], [150, 180, 180, 180], [180, 180, 180, 180]][L][ph];
  const roundRest = [60, 60, 45][L] - (ph === 3 && L === 2 ? 5 : 0);
  let sets = [[2, 3, 3, 3], [3, 3, 4, 4], [3, 4, 4, 5]][L][ph] - (deload ? 1 : 0);
  let reps = [[12, 12, 10, 10], [12, 10, 8, 8], [10, 8, 6, 6]][L][ph];
  let rest = [60, 75, 90][L];
  if (cfg.goal === "fatloss") { reps += 3; rest -= 15; }
  else if (cfg.goal === "muscle") { rest += 15; reps = Math.max(6, reps); }
  else if (cfg.goal === "fight") { reps = Math.max(5, reps - 2); }
  const hw = [[[30, 30], [35, 25], [40, 20], [40, 20]], [[40, 20], [40, 20], [45, 15], [45, 15]], [[45, 15], [45, 15], [50, 10], [50, 10]]][L][ph];
  const endMin = [[15, 20, 25, 30], [20, 25, 35, 40], [30, 40, 45, 55]][L][ph] * (deload ? 0.7 : 1);
  return { L, w, ph, deload, roundSec, roundRest, sets: Math.max(2, sets), reps, rest, hiitWork: hw[0], hiitRest: hw[1], endMin: Math.round(endMin), plankSec: 30 + ph * 8 + L * 6 };
}

const jrClamp = (v, a, b) => Math.max(a, Math.min(b, v));
function jrPick(arr, k, seed) {
  const out = [];
  const n = arr.length;
  for (let i = 0; i < Math.min(k, n); i++) out.push(arr[(seed * 2 + i) % n]);
  return out;
}

// ---- بلوک‌ساز‌ها: هرکدوم {title, kind, program, minutes} برمی‌گردونن ----
// program برای پخش‌کننده: interval → {name, mode:"interval", blocks}  |  list → {name, mode:"list", items, rest, desc}
function jrMinutes(program) {
  if (program.mode === "interval") {
    const steps = pgBuildSteps(program);
    return Math.max(1, Math.round(steps.reduce((a, s) => a + s.dur, 0) / 60));
  }
  const sets = program._sets || 3;
  return Math.round(program.items.length * (sets * (0.75 + (program.rest || 60) / 60)));
}
function jrIntervalBlock(title, blocks, desc) {
  const program = { name: title, mode: "interval", blocks, desc: desc || "" };
  return { title, kind: "interval", program, minutes: jrMinutes(program) };
}

function jrWarm() {
  return jrIntervalBlock("گرم‌کردن", [{ ex: JR_WARM, work: 35, rest: 5, rounds: 1 }], "بدنت رو آماده کن؛ این بخش رو حذف نکن.");
}
function jrCool() {
  return jrIntervalBlock("سردکردن و کشش", [{ ex: JR_COOL.slice(0, 6), work: 30, rest: 5, rounds: 1 }], "ضربان رو پایین بیار و عضلات رو بکش.");
}

function jrStrength(kind, cfg, P, seed, budget) {
  const eq = cfg.equip === "gym" ? "gym" : "none";
  const pool = JR_POOL[eq];
  const L = cfg.level;
  const f = cfg.gender === "f";
  let list = [];
  const take = (arr, k) => jrPick(arr, k, seed);
  if (kind === "push") list = take(pool.push[L], 5);
  else if (kind === "pull") list = take(pool.pull[L], 5);
  else if (kind === "legs") list = take(f ? [...pool.glute.slice(0, 2), ...pool.legs[L]] : pool.legs[L], 5);
  else if (kind === "upper") list = [...take(pool.push[L], 3), ...take(pool.pull[L], 3)];
  else if (kind === "lower") list = [...take(pool.legs[L], 4), ...take(pool.glute, 2)];
  else if (kind === "circuit") list = [...take(pool.legs[L], 2), ...take(pool.push[L], 2), ...take(pool.pull[L], 2)];
  else list = [pool.legs[L][seed % pool.legs[L].length], pool.push[L][seed % pool.push[L].length], pool.pull[L][seed % pool.pull[L].length], pool.legs[L][(seed + 1) % pool.legs[L].length], pool.push[L][(seed + 2) % pool.push[L].length], pool.pull[L][(seed + 1) % pool.pull[L].length]];
  // نیم‌نگاه جنسیتی: بانوان ← تمرکز روی پایین‌تنه و مرکز بدن؛ آقایان ← شانه و بازو
  if (f && (kind === "push" || kind === "upper")) list.push(take(pool.glute, 1)[0]);
  if (!f && (kind === "pull" || kind === "push" || kind === "upper")) list.push(take(pool.shoulder, 1)[0]);
  const seen = new Set();
  list = list.filter((x) => (seen.has(x) ? false : (seen.add(x), true)));
  const perEx = P.sets * (0.75 + P.rest / 60);
  const n = jrClamp(Math.floor(budget / perEx), 3, Math.min(6, list.length));
  list = list.slice(0, n);
  const isTimed = (nm) => /^پلانک/.test(nm) || /مکث$/.test(nm) && false;
  const items = list.map((nm) => (isTimed(nm) ? `${nm} — ${jrFa(P.sets)}×${jrFa(P.plankSec)} ثانیه` : `${nm} — ${jrFa(P.sets)}×${jrFa(P.reps)}`));
  const names = { push: "قدرت: هل دادن (سینه، شانه، پشت بازو)", pull: "قدرت: کشیدن (پشت و جلو بازو)", legs: "قدرت: پا و باسن", upper: "قدرت: بالاتنه", lower: "قدرت: پایین‌تنه و باسن", circuit: "قدرت: سیرکویت تمام‌بدن", full: "قدرت: تمام‌بدن" };
  const title = names[kind] || "قدرت";
  const desc = `${jrFa(P.sets)} ست، بین ست‌ها ${jrFa(P.rest)} ثانیه استراحت. وزنه رو طوری انتخاب کن که ۲ تکرار آخر سخت باشه ولی تکنیک خراب نشه.${P.deload ? " (هفته‌ی سبک: وزنه و ست کمتر)" : ""}`;
  const program = { name: title, mode: "list", items, rest: P.rest, desc, _sets: P.sets };
  return { title, kind: "list", program, minutes: jrMinutes(program) };
}

function jrCore(cfg, P, seed, budget) {
  const L = cfg.level;
  const work = [35, 40, 45][L] + P.ph * 2;
  const rest = 15;
  const per = (work + rest) / 60;
  const rounds = jrClamp(Math.floor(budget / (per * 5)), 1, 3);
  const ex = jrPick(JR_CORE[L], 5, seed);
  return jrIntervalBlock("شکم و مرکز بدن", [{ ex, work, rest, rounds }], "مرکز بدن = قدرت ضربه و تعادل.");
}

function jrHiit(cfg, P, seed, budget, boxy) {
  const L = cfg.level;
  const pool = boxy ? [...JR_BOXCOND, ...JR_HIIT[L].slice(0, 3)] : JR_HIIT[L];
  const ex = jrPick(pool, 5, seed);
  const per = (5 * (P.hiitWork + P.hiitRest)) / 60;
  const rounds = jrClamp(Math.floor(budget / per), 1, 5);
  const title = boxy ? "کاندیشنینگ تناوبی بوکس" : `HIIT ${jrFa(P.hiitWork)}/${jrFa(P.hiitRest)}`;
  return jrIntervalBlock(title, [{ ex, work: P.hiitWork, rest: P.hiitRest, rounds, restAfter: 45 }], "تا جای ممکن شدید کار کن؛ استراحت‌ها رو کامل بگیر.");
}

function jrTabata(cfg, P, seed, budget) {
  const L = cfg.level;
  const pool = JR_HIIT[L];
  const nBlocks = jrClamp(Math.floor(budget / 5), 1, 3);
  const blocks = [];
  for (let i = 0; i < nBlocks; i++) blocks.push({ ex: [pool[(seed + i * 2) % pool.length], pool[(seed + i * 2 + 1) % pool.length]], work: 20, rest: 10, rounds: 4, restAfter: 60 });
  return jrIntervalBlock("تاباتا", blocks, "۲۰ ثانیه تمام قدرت، ۱۰ ثانیه استراحت.");
}

function jrEndurance(kind, cfg, P, budget) {
  const L = cfg.level;
  const total = Math.round(jrClamp(Math.min(P.endMin, budget), 8, 70));
  if (kind === "tempo") {
    const hard = Math.max(4, total - 10);
    const p = { name: "تمپو", mode: "interval", blocks: [{ ex: ["گرم‌کردن آرام (۵ دقیقه)"], work: 300, rest: 0, rounds: 1 }, { ex: [`تمپو: شدت نسبتاً سخت (${jrFa(hard)} دقیقه)`], work: hard * 60, rest: 0, rounds: 1 }, { ex: ["سرد کردن آرام (۵ دقیقه)"], work: 300, rest: 0, rounds: 1 }], desc: "شدتی که فقط جمله‌های کوتاه بتونی بگی." };
    return { title: "دویدن/طناب تمپو", kind: "interval", program: p, minutes: jrMinutes(p) };
  }
  if (kind === "intervals") {
    const hardMin = [1, 2, 3][L];
    const n = jrClamp(Math.floor(budget / (hardMin + 1.5)), 3, 8);
    const p = { name: "تناوبی استقامتی", mode: "interval", blocks: [{ ex: ["شدت بالا (دویدن/طناب/دوچرخه)"], work: hardMin * 60, rest: 90, rounds: n }], desc: "هر دور شدید، بعدش آرام راه برو." };
    return { title: `تناوبی استقامتی ${jrFa(n)}×${jrFa(hardMin)} دقیقه`, kind: "interval", program: p, minutes: jrMinutes(p) };
  }
  if (kind === "ladder") {
    const p = { name: "نردبان", mode: "interval", blocks: [{ ex: ["۱ دقیقه سخت", "۲ دقیقه سخت", "۳ دقیقه سخت", "۲ دقیقه سخت", "۱ دقیقه سخت"], work: 120, rest: 90, rounds: 1 }], desc: "سرعت رو با زمان تنظیم کن؛ استراحت: راه رفتن." };
    return { title: "نردبان شدت (۱-۲-۳-۲-۱)", kind: "interval", program: p, minutes: jrMinutes(p) };
  }
  const p = { name: "استقامتی ملایم", mode: "interval", blocks: [{ ex: ["دویدن آرام / طناب / دوچرخه (باید بتونی صحبت کنی)"], work: total * 60, rest: 0, rounds: 1 }], desc: "شدت متوسط و پیوسته؛ پایه‌ی استقامت بوکسور." };
  return { title: `استقامت ملایم ${jrFa(total)} دقیقه`, kind: "interval", program: p, minutes: jrMinutes(p) };
}

// ---- راندهای بوکس: تکنیک، ترکیب، دفاع (رقص سر)، ضربه‌ی قدرتی، هوازی، استقامتی ----
function jrBoxing(style, cfg, P, seed, budget) {
  const L = cfg.level;
  const per = (P.roundSec + P.roundRest) / 60;
  let n = jrClamp(Math.floor(budget / per), 2, 12);
  if (P.deload) n = Math.max(2, n - 1);
  const combos = JR_COMBOS[L];
  const c = (i) => combos[(seed + i) % combos.length];
  const pickFrom = (arr, i) => arr[(seed + i) % arr.length];
  const rounds = [];
  for (let i = 0; i < n; i++) {
    let t;
    if (i === 0) t = "گرم‌کردن سبک (۷۰٪ قدرت): جَب و کار پا";
    else if (style === "technique") t = [`ترکیب ${c(i)}`, pickFrom(JR_FOOTWORK, i), `ترکیب ${c(i + 1)} + ${pickFrom(JR_DEFENSE, i)}`][i % 3];
    else if (style === "combos") t = `ترکیب ${c(i)} → ${c(i + 2)} (پشت‌سرهم)`;
    else if (style === "defense") t = [pickFrom(JR_DEFENSE, i), pickFrom(JR_HEADMOVE, i), pickFrom(JR_COUNTER, i)][i % 3];
    else if (style === "power") t = pickFrom(JR_POWERRND, i);
    else if (style === "cardio") t = [`سرعتی: ${c(i)} + طناب‌زنی بین ترکیب‌ها`, "سایه‌بوکس پرتحرک و بدون توقف", `ریتمیک: ${c(i)} + ${pickFrom(JR_HEADMOVE, i)}`][i % 3];
    else t = [`استقامتی: ${c(i)} با ریتم ثابت`, pickFrom(JR_FOOTWORK, i) + " + جَب-کراس مداوم", `ترکیب ${c(i + 1)} + ${pickFrom(JR_DEFENSE, i)}`][i % 3];
    rounds.push(`راند ${jrFa(i + 1)}: ${t}`);
  }
  if (n >= 4 && L >= 1 && style !== "defense") rounds[n - 1] = `راند ${jrFa(n)} (آخر): همه‌چی! ترکیب ${c(0)} + ${c(3)} با تمام قدرت`;
  const titles = { technique: "بوکس: تکنیک و کار پا", combos: "بوکس: ترکیب ضربات", defense: "بوکس: دفاع و رقص سر (اسلیپ، رول)", power: "بوکس: ضربات قدرتی", cardio: "بوکس هوازی (راندهای سریع)", stamina: "بوکس استقامتی (راندهای بلند)" };
  const title = titles[style];
  const desc = "سیستم شماره‌گذاری: ۱=جَب ۲=کراس ۳=هوک جلو ۴=هوک عقب ۵=آپرکات جلو ۶=آپرکات عقب. روی کیسه یا سایه‌بوکس انجام بده.";
  return jrIntervalBlock(title, [{ ex: rounds, work: P.roundSec, rest: P.roundRest, rounds: 1 }], desc);
}

function jrRecovery(seed) {
  const p = { name: "ریکاوری فعال", mode: "interval", blocks: [{ ex: ["پیاده‌روی سبک (۱۵ دقیقه)"], work: 900, rest: 0, rounds: 1 }, { ex: JR_COOL, work: 40, rest: 5, rounds: 1 }], desc: "فشار نیار؛ هدف: بازسازی عضلات و رفع خستگی." };
  return { title: "ریکاوری فعال", kind: "interval", program: p, minutes: jrMinutes(p) };
}
function jrRestDay(seed) {
  const p = { name: "استراحت فعال", mode: "interval", blocks: [{ ex: ["پیاده‌روی سبک (۲۰ دقیقه)"], work: 1200, rest: 0, rounds: 1 }, { ex: JR_COOL.slice(0, 6), work: 35, rest: 5, rounds: 1 }], desc: "امروز روز استراحته؛ فقط ۲۰ دقیقه راه برو و کشش بده. این هم یه جلسه حساب می‌شه!" };
  return { title: "استراحت فعال", kind: "interval", program: p, minutes: jrMinutes(p) };
}
function jrTestBlock(P) {
  const p = {
    name: "تست‌های هفته", mode: "interval",
    blocks: [{ ex: ["تست شنا: حداکثر تکرار در ۶۰ ثانیه", "تست اسکات: حداکثر تکرار در ۶۰ ثانیه", "تست پلانک: تا حداکثر زمان (۶۰ ثانیه)", "تست طناب یا درجا دویدن سرعتی ۶۰ ثانیه"], work: 60, rest: 90, rounds: 1 }],
    desc: "هر تست رو با تمام قدرت انجام بده و نتیجه‌ات رو بعدش ثبت کن.",
  };
  return { title: "تست‌های هفته", kind: "interval", program: p, minutes: jrMinutes(p) };
}

// ---- الگوی هفتگی: برای هر نوع برنامه (track) و تعداد روز تمرین در هفته (freq) ----
// اسلات‌ها: ۰=شنبه ... ۶=جمعه؛ هر روز لیست بلوک‌های اصلی (به ترتیب اولویت) یا "R" (ریکاوری)
const JR_WEEK = {
  fitness: {
    7: [["S:push", "K:core"], ["S:legs", "C:hiit"], ["E:steady", "K:core"], ["S:pull", "C:tabata"], ["S:circuit", "K:core"], ["E:steady"], ["R"]],
    3: { 0: ["S:full", "K:core"], 2: ["S:circuit", "C:hiit"], 4: ["S:lower", "E:steady"] },
    2: { 0: ["S:full", "C:hiit"], 3: ["S:circuit", "K:core"] },
  },
  stamina: {
    7: [["E:tempo", "K:core"], ["C:hiit", "K:core"], ["E:intervals"], ["S:circuit"], ["E:steady", "K:core"], ["C:tabata", "E:steady"], ["R"]],
    3: { 0: ["E:tempo", "K:core"], 2: ["C:hiit", "S:circuit"], 4: ["E:intervals", "K:core"] },
    2: { 0: ["E:steady", "C:hiit"], 3: ["E:intervals", "S:circuit"] },
  },
  power: {
    7: [["S:push", "C:tabata"], ["S:legs", "K:core"], ["E:intervals"], ["S:pull", "C:hiit"], ["S:full", "K:core"], ["S:circuit", "E:steady"], ["R"]],
    3: { 0: ["S:full", "C:tabata"], 2: ["S:lower", "K:core"], 4: ["S:circuit", "E:intervals"] },
    2: { 0: ["S:full", "C:hiit"], 3: ["S:circuit", "E:steady"] },
  },
  strength: {
    7: [["S:push", "B:technique"], ["S:legs", "C:hiit"], ["B:combos", "K:core"], ["S:pull", "C:tabata"], ["B:power", "S:circuit"], ["E:steady", "K:core"], ["R"]],
    3: { 0: ["S:full", "B:technique"], 2: ["B:combos", "C:hiit", "K:core"], 4: ["S:lower", "B:power"] },
    2: { 0: ["S:full", "B:technique"], 3: ["B:combos", "C:hiit", "K:core"] },
  },
  aerobic: {
    7: [["B:cardio", "K:core"], ["C:hiitbox", "K:core"], ["B:technique", "B:combos"], ["E:steady", "K:core"], ["B:power", "C:tabata"], ["S:circuit", "C:hiit"], ["R"]],
    3: { 0: ["B:cardio", "C:hiitbox"], 2: ["B:technique", "C:hiit", "K:core"], 4: ["E:steady", "S:circuit"] },
    2: { 0: ["B:cardio", "C:hiitbox"], 3: ["E:steady", "B:technique"] },
  },
  endurance: {
    7: [["E:tempo", "K:core"], ["B:stamina", "K:core"], ["E:intervals", "K:core"], ["B:technique", "S:circuit"], ["E:steady", "B:combos"], ["B:stamina", "C:hiit"], ["R"]],
    3: { 0: ["E:tempo", "B:technique"], 2: ["B:stamina", "S:circuit"], 4: ["E:intervals", "K:core"] },
    2: { 0: ["B:stamina", "E:steady"], 3: ["E:intervals", "S:circuit"] },
  },
};

function jrSlotTokens(cfg, wd) {
  const t = JR_WEEK[cfg.track] || JR_WEEK.strength;
  const f = Number(cfg.freq);
  if (f === 7) return t[7][wd];
  const m = t[f] || t[3];
  return m[wd] || null;
}

const JR_NOBOX = ["fitness", "stamina", "power"];
const JR_BOXY = /بوکس|ضربه|مشت|جَب|جب |کراس|هوک|آپرکات|گارد/;
function jrNoBox(block) {
  const fix = (x) => (JR_BOXY.test(x) ? "جامپینگ‌جک" : x);
  const p = block.program;
  if (!p) return block;
  const word = (t) => (t ? t.replace(/سایه‌بوکس/g, "درجا دویدن").replace(/بوکسور/g, "ورزشکار").replace(/ ?بوکس/g, "") : t);
  return { ...block, title: word(block.title), program: { ...p, name: word(p.name), desc: word(p.desc), ...(p.blocks && { blocks: p.blocks.map((b) => ({ ...b, ex: b.ex.map(fix) })) }), ...(p.items && { items: p.items.map(fix) }) } };
}

function jrBuildDay(cfgIn, n) {
  const cfg = { ...JR_DEFAULT, ...cfgIn };
  const wd = (n - 1) % 7;
  const w = Math.ceil(n / 7);
  const P = jrParams(cfg, w);
  const seed = w * 3 + wd;
  const tip = JR_TIPS[(n - 1) % JR_TIPS.length];
  const base = { n, w, wd, weekday: JR_WEEKDAYS[wd], tip, deload: P.deload };
  if (n === JR_TOTAL_DAYS) {
    const blocks = [jrWarm(), jrTestBlock(P), jrCool()].map((b) => (JR_NOBOX.includes(cfg.track) ? jrNoBox(b) : b));
    return { ...base, type: "final", title: "روز آخر: تست نهایی ۱۰۰ روزه", summary: "آخرین چالش! نتیجه‌ات رو با هفته‌ی اول مقایسه کن.", blocks, minutes: blocks.reduce((a, b) => a + b.minutes, 0) };
  }
  const tokens = jrSlotTokens(cfg, wd);
  if (!tokens) {
    const b = jrRestDay(seed);
    return { ...base, type: "rest", title: "استراحت فعال", summary: "امروز روز استراحته؛ پیاده‌روی سبک و کشش. این روز هم باید ثبت بشه.", blocks: [b], minutes: b.minutes };
  }
  if (tokens[0] === "R") {
    const b = jrRecovery(seed);
    return { ...base, type: "recovery", title: "ریکاوری فعال", summary: "امروز بدنت رو بازسازی کن تا هفته‌ی بعد قوی‌تر باشی.", blocks: [b], minutes: b.minutes };
  }
  const D = Number(cfg.minutes) || 45;
  const mainBudget = Math.max(12, D - 9);
  const weights = tokens.length === 1 ? [1] : tokens.length === 2 ? [0.58, 0.42] : [0.45, 0.32, 0.23];
  const blocks = [jrWarm()];
  tokens.forEach((tk, i) => {
    const [kind, sub] = tk.split(":");
    const budget = mainBudget * weights[i];
    let b = null;
    if (kind === "S") b = jrStrength(sub, cfg, P, seed + i, budget);
    else if (kind === "B") b = jrBoxing(sub, cfg, P, seed + i, budget);
    else if (kind === "C") b = sub === "tabata" ? jrTabata(cfg, P, seed + i, budget) : jrHiit(cfg, P, seed + i, budget, sub === "hiitbox");
    else if (kind === "E") b = jrEndurance(sub, cfg, P, budget);
    else if (kind === "K") b = jrCore(cfg, P, seed + i, budget);
    if (b) blocks.push(b);
  });
  blocks.push(jrCool());
  if (JR_NOBOX.includes(cfg.track)) blocks.forEach((b, i) => { blocks[i] = jrNoBox(b); });
  blocks.splice(0, blocks.length, ...jrPersonal(cfg, blocks));
  const mains = blocks.slice(1, -1);
  const title = mains.map((b) => b.title).slice(0, 2).join(" + ");
  const phases = ["پایه‌ریزی", "ساخت", "تشدید", "اوج"];
  const summary = `هفته ${jrFa(w)} • فاز ${phases[P.ph]}${P.deload ? " (هفته‌ی سبک)" : ""} • حدود ${jrFa(blocks.reduce((a, b) => a + b.minutes, 0))} دقیقه`;
  return { ...base, type: "train", title, summary, blocks, minutes: blocks.reduce((a, b) => a + b.minutes, 0) };
}

// ساختار نودهای مسیر: ۷ روز، بعدش یک دایره‌ی طلایی (جلسه‌ی ویژه + مدال)؛ آخر کار جام قهرمانی
function jrNodes() {
  const nodes = [];
  for (let n = 1; n <= JR_TOTAL_DAYS; n++) {
    nodes.push({ kind: "day", n });
    if (n % 7 === 0 && n < JR_TOTAL_DAYS) nodes.push({ kind: "gold", w: n / 7 });
  }
  nodes.push({ kind: "trophy" });
  return nodes;
}

// ---------- صفحه‌ی «مسیر پیشرفت من» ----------
const JR_STORE = "journey_v1";
const JR_OPTS = {
  level: [[0, "مبتدی"], [1, "متوسط"], [2, "پیشرفته"]],
  track: [["strength", "بوکس + قدرتی"], ["aerobic", "بوکس هوازی"], ["endurance", "بوکس استقامتی"], ["fitness", "تناسب اندام (بدون بوکس)"], ["stamina", "استقامت (بدون بوکس)"], ["power", "قدرت و استقامت (بدون بوکس)"]],
  freq: [[7, "هر روز"], [3, "۳ روز در هفته"], [2, "۲ روز در هفته"]],
  gender: [["m", "مرد"], ["f", "زن"]],
  goal: [["fit", "تناسب اندام"], ["fatloss", "چربی‌سوزی"], ["muscle", "عضله‌سازی"], ["fight", "آمادگی مسابقه"]],
  equip: [["none", "بدون وسیله (خونه)"], ["gym", "دمبل و بارفیکس"]],
  minutes: [[30, "۳۰ دقیقه"], [45, "۴۵ دقیقه"], [60, "۶۰ دقیقه"], [90, "۹۰ دقیقه"]],
};
const JR_LABELS = { level: "سطح", track: "نوع برنامه", freq: "تعداد روز تمرین", gender: "جنسیت", goal: "هدف", equip: "امکانات", minutes: "زمان هر جلسه" };
const JR_FONT = { fontFamily: "Vazirmatn, sans-serif" };

function jrGoldDay(w) {
  const blocks = [jrWarm(), jrTestBlock(), jrCool()];
  return { type: "gold", n: 0, w, title: `جلسه‌ی طلایی هفته ${jrFa(w)}`, summary: "تست‌های هفته + مدال طلا 🏅", tip: "نتایجت رو ثبت کن تا پیشرفتت رو ببینی.", blocks, minutes: blocks.reduce((a, b) => a + b.minutes, 0) };
}

const JR_FREE_DAYS = 3;
const jrStoreKey = (accountId) => JR_STORE + "_" + String(accountId || "guest");
const jrDoneT = (v) => (v && typeof v === "object" ? Number(v.t) || 0 : Number(v) || 0);
const jrDoneM = (v) => (v && typeof v === "object" ? Number(v.m) || 0 : 0);
function jrMerge(a, b) {
  const d = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) if (!d[k]) d[k] = v;
  return d;
}
// بارگذاری پیشرفت: اول از گوشی، بعد (اگه وارد شده باشه) ادغام با سرور
async function jrLoadState(accountId, token, isGuest) {
  let local = { cfg: null, done: {}, res: {}, blk: {} };
  try { const v = await AppStorage.get(jrStoreKey(accountId)); if (v) { const o = JSON.parse(v); local = { cfg: o.cfg || null, done: o.done || {}, res: o.res || {}, blk: o.blk || {} }; } } catch {}
  let synced = false;
  if (token && !isGuest) {
    const sv = await apiFetchJourney(token);
    if (sv) {
      local = { ...local, cfg: local.cfg || sv.cfg || null, done: jrMerge(local.done, sv.done), res: { ...(sv.res || {}), ...local.res } };
      synced = true;
    }
  }
  return { ...local, synced };
}

function jrDayStats(done) {
  const keys = Object.keys(done || {});
  const days = keys.filter((k) => k[0] === "d").length;
  const medals = keys.filter((k) => k[0] === "g").length;
  const minutes = keys.reduce((a, k) => a + jrDoneM(done[k]), 0);
  const dayKey = (t) => { const x = new Date(t); return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
  const byDay = {};
  keys.forEach((k) => { const t = jrDoneT(done[k]); if (t) { const dk = dayKey(t); byDay[dk] = (byDay[dk] || 0) + jrDoneM(done[k]); } });
  const last14 = [];
  for (let i = 13; i >= 0; i--) { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - i); last14.push({ date: t, v: byDay[dayKey(t)] || 0 }); }
  let streak = 0;
  for (let i = last14.length - 1; i >= 0; i--) { if (last14[i].v > 0 || (byDay[dayKey(last14[i].date)] !== undefined)) streak++; else if (i === last14.length - 1) continue; else break; }
  const weeks = [];
  for (let w = 1; w <= 15; w++) { let c = 0; for (let d = 1; d <= 7; d++) { if (done["d" + ((w - 1) * 7 + d)]) c++; } weeks.push({ w, c, gold: !!done["g" + w] }); }
  return { days, medals, minutes, last14, streak, weeks };
}

function JourneyChartBox({ done, onOpen }) {
  const st = jrDayStats(done);
  const max = Math.max(30, ...st.last14.map((x) => x.v));
  const W = 320, H = 120, pad = 18, bw = (W - pad * 2) / 14;
  const dn = ["ی", "د", "س", "چ", "پ", "ج", "ش"];
  const pct = Math.round((st.days / JR_TOTAL_DAYS) * 100);
  return (
    <div className="rounded-2xl p-4" style={{ background: "#17161A", border: "1px solid #4DA3FF88", boxShadow: "0 0 16px #4DA3FF33" }}>
      <div className="flex items-center justify-between mb-3">
        <span style={{ ...JR_FONT, color: "#4DA3FF" }} className="text-sm font-black">📈 مسیر پیشرفت ۱۰۰ روزه</span>
        {onOpen && <button onClick={onOpen} className="rounded-lg px-2.5 py-1 text-[11px] font-bold" style={{ ...JR_FONT, background: "#4DA3FF22", color: "#4DA3FF", border: "1px solid #4DA3FF" }}>ادامه تمرین ›</button>}
      </div>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[[jrFa(st.days), "روز انجام‌شده", "#3DE08A"], [jrFa(st.medals), "مدال طلا", "#E8B33D"], [jrFa(st.streak), "روز پیاپی", "#D91E2B"], [jrFa(st.minutes), "دقیقه تمرین", "#4DA3FF"]].map(([v, l, c]) => (
          <div key={l} className="rounded-xl py-2 text-center" style={{ background: "#0B0B0D", border: `1px solid ${c}55` }}>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: c }} className="text-lg font-bold leading-6">{v}</div>
            <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[9px]">{l}</div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 mb-1">
        <div className="flex-1 rounded-full overflow-hidden" style={{ height: 8, background: "#222127" }}><div style={{ width: pct + "%", height: "100%", background: "linear-gradient(90deg,#1FA855,#3DE08A)" }} /></div>
        <span style={{ ...JR_FONT, color: "#3DE08A" }} className="text-[11px] font-black">{jrFa(pct)}٪</span>
      </div>
      <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px] font-bold mt-3 mb-1">تمرین ۱۴ روز اخیر (دقیقه)</div>
      <svg viewBox={`0 0 ${W} ${H + 22}`} width="100%" style={{ display: "block", direction: "ltr" }}>
        <defs><linearGradient id="jrbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4DA3FF" /><stop offset="100%" stopColor="#1c6fd1" /></linearGradient></defs>
        {[0, 0.5, 1].map((f) => (<line key={f} x1={pad} x2={W - pad} y1={H - f * (H - 14)} y2={H - f * (H - 14)} stroke="#2a292e" strokeWidth="1" strokeDasharray="3 3" />))}
        {st.last14.map((x, i) => {
          const h = x.v > 0 ? Math.max(5, (x.v / max) * (H - 14)) : 2;
          const cx = pad + i * bw + bw / 2;
          const today = i === 13;
          return (
            <g key={i}>
              <rect x={cx - bw * 0.32} y={H - h} width={bw * 0.64} height={h} rx="3" fill={x.v > 0 ? "url(#jrbar)" : "#2a292e"} style={x.v > 0 ? { filter: "drop-shadow(0 0 4px #4DA3FF88)" } : undefined} />
              {x.v > 0 && <text x={cx} y={H - h - 3} textAnchor="middle" fontSize="7" fill="#CFC9BF">{x.v}</text>}
              <text x={cx} y={H + 11} textAnchor="middle" fontSize="8" fill={today ? "#E8B33D" : "#8A8790"} fontWeight={today ? "700" : "400"}>{dn[(x.date.getDay() + 1) % 7]}</text>
              <text x={cx} y={H + 20} textAnchor="middle" fontSize="6.5" fill="#55535a">{x.date.getDate()}</text>
            </g>
          );
        })}
      </svg>
      <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px] font-bold mt-2 mb-1">هفته‌ها (روزهای انجام‌شده از ۷)</div>
      <div className="flex items-end gap-1" style={{ height: 44, direction: "ltr" }}>
        {st.weeks.map((w) => (
          <div key={w.w} className="flex-1 flex flex-col items-center justify-end gap-0.5" style={{ height: "100%" }}>
            <div style={{ width: "100%", height: Math.max(3, (w.c / 7) * 30), borderRadius: 3, background: w.c === 7 ? "linear-gradient(180deg,#3DE08A,#1FA855)" : w.c > 0 ? "#2f8f5a" : "#2a292e" }} />
            <span style={{ fontSize: 7, color: w.gold ? "#E8B33D" : "#55535a" }}>{w.gold ? "🏅" : jrFa(w.w)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function JourneyScreen({ onBack, authToken, isGuest, isAdmin, plan, accountId, onSubscribe }) {
  const isPaid = Boolean(isAdmin) || plan === "silver" || plan === "gold";
  const [cfg, setCfg] = useState(JR_DEFAULT);
  const [done, setDone] = useState({});
  const [runPreset, setRunPreset] = useState(null);
  const [runTags, setRunTags] = useState([]);
  useEffect(() => { AppStorage.get(runKey(accountId)).then((v) => { try { if (v) setRunTags(JSON.parse(v).map((h) => h.tag)); } catch {} }); }, [accountId, runPreset]);
  const [res, setRes] = useState({});
  const [blk, setBlk] = useState({});
  const [ready, setReady] = useState(false);
  const [showSet, setShowSet] = useState(false);
  const [sel, setSel] = useState(null);
  const [play, setPlay] = useState(null);
  const [reward, setReward] = useState(null);
  const [lockModal, setLockModal] = useState(false);
  useBackStep(Boolean(sel), () => setSel(null));
  useBackStep(Boolean(play), () => setPlay(null));
  useBackStep(Boolean(runPreset), () => setRunPreset(null));
  useBackStep(Boolean(reward), () => setReward(null));
  useBackStep(lockModal, () => setLockModal(false));
  const [exVideos, setExVideos] = useState({});
  const stateRef = useRef({});
  stateRef.current = { cfg, done, res, blk };
  useEffect(() => { let alive = true; apiFetchExerciseVideos().then((m) => { if (alive && m) setExVideos(m); }); return () => { alive = false; }; }, []);
  const gate = useTrainGate();
  useEffect(() => {
    let alive = true;
    jrLoadState(accountId, authToken, isGuest).then((o) => {
      if (!alive) return;
      if (o.cfg) { setCfg({ ...JR_DEFAULT, ...o.cfg }); } else setShowSet(true);
      setDone(o.done); setRes(o.res); setBlk(o.blk);
      setReady(true);
      if (o.synced) apiPutJourney(authToken, { cfg: o.cfg || undefined, done: o.done, res: o.res });
    });
    return () => { alive = false; };
  }, []);
  const save = (c, d, r, b) => {
    AppStorage.set(jrStoreKey(accountId), JSON.stringify({ cfg: c, done: d, res: r, blk: b }));
    if (authToken && !isGuest) apiPutJourney(authToken, { cfg: c, done: d, res: r });
  };
  const setOpt = (k, v) => { const c = { ...cfg, [k]: v }; setCfg(c); save(c, done, res, blk); };

  const nodes = useMemo(() => jrNodes(), []);
  const doneDays = Object.keys(done).filter((k) => k[0] === "d").length;
  const firstUndone = (() => { for (let n = 1; n <= JR_TOTAL_DAYS; n++) if (!done["d" + n]) return n; return 0; })();
  const goldCount = Object.keys(done).filter((k) => k[0] === "g").length;
  const locked = (nd) => !isPaid && (nd.kind !== "day" || nd.n > JR_FREE_DAYS);
  const openNode = (nd) => { if (locked(nd)) { setLockModal(true); return; } setSel(nd.kind === "gold" ? { kind: "gold", w: nd.w } : { kind: "day", n: nd.n }); };

  const dayOf = (s) => (s.kind === "gold" ? jrGoldDay(s.w) : jrBuildDay(cfg, s.n));
  const keyOf = (s) => (s.kind === "gold" ? "g" + s.w : "d" + s.n);

  // هر بخش که تموم شد، خودکار تیک می‌خوره؛ وقتی همه‌ی بخش‌ها تموم شدن، خود روز سبز می‌شه
  const completeBlock = (s, i) => {
    const { cfg: c, done: d, res: r, blk: b } = stateRef.current;
    const key = keyOf(s);
    const day = dayOf(s);
    const cur = new Set(b[key] || []);
    cur.add(i);
    const nb = { ...b, [key]: [...cur] };
    let nd = d;
    let rw = null;
    if (cur.size >= day.blocks.length && !d[key]) {
      nd = { ...d, [key]: { t: Date.now(), m: day.minutes || 0 } };
      rw = s.kind === "gold" ? "gold" : s.n === JR_TOTAL_DAYS ? "trophy" : "day";
    }
    setBlk(nb); setDone(nd);
    save(c, nd, r, nb);
    if (rw && rw !== "day") setReward(rw);
    if (rw) setSel(null);
  };

  const btn = (onClick, label, extra) => (<button onClick={onClick} style={{ ...JR_FONT, color: "#0B0B0D", background: "#DAD6CE", ...extra }} className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block">{label}</button>);

  if (!ready) return <div className="flex-1 flex items-center justify-center" style={{ ...JR_FONT, color: "#F3EEE6" }}>...</div>;

  if (play) {
    const prog = play.block.program;
    const exit = () => setPlay(null);
    const onComplete = () => completeBlock(play.s, play.i);
    if (prog.mode === "list") return <ListWorkout program={prog} onExit={exit} exVideos={exVideos} onComplete={onComplete} />;
    return <ProgramPlayer title={prog.name} steps={pgBuildSteps(prog)} onExit={exit} exVideos={exVideos} onComplete={onComplete} />;
  }

  if (runPreset) return <RunScreen authToken={authToken} preset={runPreset} isAdmin={isAdmin} isPaid={plan === "silver" || plan === "gold"} accountId={accountId} onSubscribe={onSubscribe} onBack={() => setRunPreset(null)} />;

  if (sel) {
    const isGold = sel.kind === "gold";
    const day = dayOf(sel);
    const key = keyOf(sel);
    const isDone = !!done[key];
    const doneBlocks = new Set(isDone ? day.blocks.map((_, i) => i) : blk[key] || []);
    const col = isGold ? "#E8B33D" : isDone ? "#3DE08A" : "#4DA3FF";
    const r = res[key] || {};
    const setR = (f, v) => { const nr = { ...res, [key]: { ...(res[key] || {}), [f]: v } }; setRes(nr); save(cfg, done, nr, blk); };
    return (
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8" dir={APP_DIR}>
        {gate.node}
        <div className="mb-3">{btn(() => setSel(null), "› بازگشت")}</div>
        <div style={{ ...JR_FONT, color: col }} className="text-xs font-black mb-1">{isGold ? "جلسه‌ی ویژه" : `روز ${jrFa(day.n)} • ${day.weekday}`}{isDone ? " • ✓ انجام شد" : ""}</div>
        <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-lg font-black mb-1">{day.title}</div>
        <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-xs leading-6 mb-3">{day.summary}{day.minutes ? ` • حدود ${jrFa(day.minutes)} دقیقه` : ""}</div>
        <div style={{ ...JR_FONT, color: "#8FA3B8" }} className="text-[11px] leading-6 mb-3">هر بخش که تموم بشه خودکار تیک می‌خوره؛ با تموم شدن همه‌ی بخش‌ها این روز سبز می‌شه.</div>
        <div className="flex flex-col gap-2.5 mb-4">
          {day.blocks.map((b, i) => {
            const names = b.kind === "list" ? b.program.items : [...new Set(b.program.blocks.flatMap((x) => x.ex))];
            const ok = doneBlocks.has(i);
            return (
              <div key={i} className="rounded-xl p-3" style={{ background: ok ? "rgba(61,224,138,0.10)" : "#17161A", border: `1px solid ${ok ? "#3DE08A" : col + "66"}` }}>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="flex items-center gap-2">
                    <span className="rounded-full flex items-center justify-center shrink-0" style={{ width: 22, height: 22, border: `2px solid ${ok ? "#3DE08A" : "#55535a"}`, background: ok ? "#3DE08A" : "transparent", color: "#0B0B0D", fontWeight: 900, fontSize: 13 }}>{ok ? "✓" : ""}</span>
                    <span style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-sm font-black">{`${jrFa(i + 1)}. ${b.title}`}</span>
                  </span>
                  <span style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px]">{`${jrFa(b.minutes)} دقیقه`}</span>
                </div>
                <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px] leading-5 mb-2">{names.slice(0, 7).join(" • ")}{names.length > 7 ? " ..." : ""}</div>
                <button onClick={() => gate.run(() => { apiFetchExerciseVideos().then((m) => { if (m) setExVideos(m); }); setPlay({ block: b, i, s: sel }); })} className="w-full rounded-lg py-2 text-xs font-bold" style={{ ...JR_FONT, background: `color-mix(in srgb, ${ok ? "#3DE08A" : col} 13%, #17161A)`, color: ok ? "#3DE08A" : col, border: `1px solid ${ok ? "#3DE08A" : col}` }}>{ok ? "تکرار این بخش ▶" : "شروع این بخش ▶"}</button>
              </div>
            );
          })}
        </div>
        {!isGold && day.type === "train" && (() => {
          const rp = jrRunFor(day, cfg);
          const ran = runTags.includes(rp.tag);
          const paid = isAdmin || plan === "silver" || plan === "gold";
          return (
            <div className="rounded-xl p-3 mb-4" data-testid="jr-run" style={{ background: "#17161A", border: `1px solid ${ran ? "#3DE08A" : "#D91E2B"}` }}>
              <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-sm font-black">{`🏃 دویدن امروز (اختیاری): ${RUN_TYPES[rp.type].name}${rp.min ? ` ${jrFa(rp.min)} دقیقه` : ""}`}{ran ? " ✓" : ""}</div>
              <div style={{ ...JR_FONT, color: "#CFC9BF" }} className="text-[11px] leading-5 my-1.5">{RUN_TYPES[rp.type].tip}</div>
              <button onClick={() => (paid ? setRunPreset(rp) : onSubscribe && onSubscribe())} className="w-full rounded-lg py-2 text-xs font-bold" style={{ ...JR_FONT, background: "#D91E2B", color: "#fff" }}>{paid ? "باز کردن دویدن" : "🔒 خرید اشتراک"}</button>
            </div>
          );
        })()}
        {isGold && (
          <div className="rounded-xl p-3 mb-4" style={{ background: "#17161A", border: "1px solid #E8B33D66" }}>
            <div style={{ ...JR_FONT, color: "#E8B33D" }} className="text-xs font-black mb-2">نتایج تست‌هات (اختیاری)</div>
            <div className="grid grid-cols-3 gap-2">
              {[["push", "شنا"], ["squat", "اسکات"], ["plank", "پلانک (ثانیه)"]].map(([f, l]) => (
                <label key={f} className="flex flex-col gap-1">
                  <span style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[10px]">{l}</span>
                  <input type="number" inputMode="numeric" value={r[f] || ""} onChange={(e) => setR(f, e.target.value)} className="rounded-lg px-2 py-1.5 text-sm text-center" style={{ background: "#0B0B0D", color: "#F3EEE6", border: "1px solid #2a292e", width: "100%" }} />
                </label>
              ))}
            </div>
          </div>
        )}
        <div style={{ ...JR_FONT, color: "#8FA3B8" }} className="text-[11px] leading-6 mb-4">{"💡 " + day.tip}</div>
        <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px] leading-5">{PG_SAFETY}</div>
      </div>
    );
  }

  // ---- مربع‌های کوچک مسیر ۱۰۰ روزه (هر هفته یک ردیف: ۷ روز + مربع طلایی/جام) ----
  const SQ = { width: "100%", aspectRatio: "1 / 1", borderRadius: 7 };
  const lockIcon = (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="8" height="8" style={{ position: "absolute", top: 2, insetInlineEnd: 2, opacity: 0.85 }} fill="#E8B33D"><path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-7-2a2 2 0 0 1 4 0v2h-4V7z" /></svg>
  );
  const daySq = (n) => {
    const nd = { kind: "day", n };
    const lk = locked(nd);
    const dn = !!done["d" + n];
    const cur = n === firstUndone;
    const look = dn
      ? { background: "linear-gradient(145deg,#1FA855,#3DE08A)", border: "1px solid #6CF0A8", color: "#05230F", boxShadow: "0 0 7px rgba(61,224,138,0.45), inset 0 1px 0 rgba(255,255,255,0.35)" }
      : cur
      ? { background: "linear-gradient(145deg,rgba(28,111,209,0.45),rgba(77,163,255,0.28))", border: "1.5px solid #4DA3FF", color: "#FFFFFF", boxShadow: "0 0 10px rgba(77,163,255,0.8)", animation: "jrCur 1.8s ease-in-out infinite" }
      : { background: "rgba(255,255,255,0.045)", border: "1px solid rgba(255,255,255,0.10)", color: "#CFC9BF", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)" };
    return (
      <button key={"d" + n} data-testid={"jr-d" + n} data-state={dn ? "done" : cur ? "cur" : lk ? "locked" : "todo"} onClick={() => openNode(nd)} className="relative flex items-center justify-center leading-none" style={{ ...SQ, ...look, opacity: lk && !dn ? 0.55 : 1, fontFamily: "Vazirmatn, sans-serif", fontSize: dn ? 13 : 10.5, fontWeight: 800, padding: 0 }}>
        {dn ? "✓" : jrFa(n)}
        {lk && !dn && lockIcon}
      </button>
    );
  };
  const goldSq = (w) => {
    const nd = { kind: "gold", w };
    const lk = locked(nd);
    const dn = !!done["g" + w];
    return (
      <button key={"g" + w} data-testid={"jr-g" + w} data-state={dn ? "done" : lk ? "locked" : "todo"} onClick={() => openNode(nd)} className="relative flex items-center justify-center" style={{ ...SQ, padding: 0, background: dn ? "linear-gradient(145deg,#B8860B,#FFD76A)" : "linear-gradient(145deg,rgba(90,64,8,0.75),rgba(150,108,16,0.45))", border: `1px solid ${dn ? "#FFE9A3" : "rgba(232,179,61,0.7)"}`, boxShadow: dn ? "0 0 9px rgba(255,215,106,0.7), inset 0 1px 0 rgba(255,255,255,0.4)" : "0 0 5px rgba(232,179,61,0.25)", opacity: lk ? 0.7 : 1 }}>
        <img src={MEDAL_GOLD_SRC} alt="" draggable={false} style={{ width: "74%", height: "74%", objectFit: "contain", opacity: dn ? 1 : 0.8 }} />
        {lk && lockIcon}
      </button>
    );
  };
  const trophySq = () => {
    const nd = { kind: "trophy" };
    const lk = locked(nd);
    const ok = !!done["d" + JR_TOTAL_DAYS];
    return (
      <button key="trophy" data-testid="jr-trophy" data-state={ok ? "done" : lk ? "locked" : "todo"} onClick={() => (lk ? setLockModal(true) : ok && setReward("trophy"))} className="relative flex items-center justify-center" style={{ ...SQ, padding: 0, fontSize: 15, background: ok ? "linear-gradient(145deg,#B8860B,#FFD76A)" : "rgba(255,255,255,0.045)", border: `1px solid ${ok ? "#FFE9A3" : "rgba(255,215,106,0.35)"}`, boxShadow: ok ? "0 0 10px rgba(255,215,106,0.8)" : "none", opacity: ok ? 1 : 0.6 }}>
        🏆{lk && lockIcon}
      </button>
    );
  };
  const JR_WD_SHORT = ({
    fa: ["ش", "ی", "د", "س", "چ", "پ", "ج"],
    ar: ["سب", "أح", "إث", "ثل", "أر", "خم", "جم"],
    en: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"],
    tr: ["Cts", "Paz", "Pzt", "Sal", "Çar", "Per", "Cum"],
    zh: ["六", "日", "一", "二", "三", "四", "五"],
  })[APP_LANG] || ["ش", "ی", "د", "س", "چ", "پ", "ج"];
  const JR_COLS = "40px repeat(7, minmax(0, 1fr)) minmax(0, 1fr)";
  const jrStats = jrDayStats(done);
  const curWeek = firstUndone ? Math.ceil(firstUndone / 7) : 15;
  const weekRows = [];
  for (let w = 1; w <= 15; w++) {
    let cnt = 0;
    const cells = [];
    for (let d = 1; d <= 7; d++) {
      const n = (w - 1) * 7 + d;
      if (n <= JR_TOTAL_DAYS) { if (done["d" + n]) cnt++; cells.push(daySq(n)); }
      else cells.push(<span key={"e" + d} aria-hidden="true" style={{ ...SQ, visibility: "hidden" }} />);
    }
    const full = cnt === Math.min(7, JR_TOTAL_DAYS - (w - 1) * 7);
    const isCur = w === curWeek;
    weekRows.push(
      <div key={w} data-testid={"jr-week-" + w} className="grid items-center" style={{ gridTemplateColumns: JR_COLS, gap: 5, padding: "3px 4px", borderRadius: 11, background: isCur ? "rgba(77,163,255,0.08)" : "transparent", border: `1px solid ${isCur ? "rgba(77,163,255,0.28)" : "transparent"}` }}>
        <div className="flex flex-col items-center justify-center leading-none" style={{ ...JR_FONT }}>
          <span style={{ fontSize: 9, color: "#B9B6AF", fontWeight: 700 }}>{"هفته"}<span style={{ marginInlineStart: 3, color: isCur ? "#4DA3FF" : "#F3EEE6", fontWeight: 900 }}>{jrFa(w)}</span></span>
          <span dir="ltr" style={{ fontSize: 8.5, marginTop: 3, color: full ? "#3DE08A" : cnt > 0 ? "#8FD9AE" : "#6B6972", fontWeight: 800 }}>{jrFa(cnt)}/{jrFa(w === 15 ? 2 : 7)}</span>
        </div>
        {cells}
        {w < 15 ? goldSq(w) : trophySq()}
      </div>
    );
  }

  const summary = JR_OPTS.level.find((x) => x[0] === cfg.level)[1] + " • " + JR_OPTS.track.find((x) => x[0] === cfg.track)[1] + " • " + JR_OPTS.freq.find((x) => x[0] === Number(cfg.freq))[1];
  const pct = Math.round((doneDays / JR_TOTAL_DAYS) * 100);
  const nextNode = firstUndone ? { kind: "day", n: firstUndone } : null;

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-8" dir={APP_DIR}>
      <div className="mb-3">{btn(onBack, "› بازگشت")}</div>
      <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-xl font-black mb-1">مسیر پیشرفت من</div>
      <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-xs leading-6 mb-3">۱۰۰ روز، هفته‌به‌هفته. با کامل کردن همه‌ی بخش‌های هر روز، مربع اون روز سبز می‌شه؛ هر ۷ روز یه جلسه‌ی طلایی با مدال منتظرته.{!isPaid ? ` ${jrFa(JR_FREE_DAYS)} روز اول رایگانه و ادامه‌ی مسیر با اشتراک باز می‌شه.` : ""}</div>

      <div className="rounded-2xl p-3 mb-3" style={{ background: "#17161A", border: "1px solid #4DA3FF88", boxShadow: "0 0 14px #4DA3FF33" }}>
        <button onClick={() => setShowSet((s) => !s)} className="w-full flex items-center justify-between gap-2 text-right">
          <span className="flex flex-col gap-0.5">
            <span style={{ ...JR_FONT, color: "#4DA3FF" }} className="text-sm font-black">⚙️ تنظیم برنامه‌ی تمرینی</span>
            <span style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px]">{summary}</span>
          </span>
          <span style={{ color: "#4DA3FF", fontSize: 18 }}>{showSet ? "▲" : "▼"}</span>
        </button>
        {showSet && (
          <div className="mt-3 flex flex-col gap-3">
            {Object.keys(JR_OPTS).map((k) => (
              <div key={k}>
                <div style={{ ...JR_FONT, color: "#E8B33D" }} className="text-[11px] font-black mb-1.5">{JR_LABELS[k]}</div>
                <div className="flex flex-wrap gap-1.5">
                  {JR_OPTS[k].map(([v, l]) => {
                    const on = String(cfg[k]) === String(v);
                    return (<button key={String(v)} onClick={() => setOpt(k, v)} className="rounded-full px-3 py-1.5 text-xs font-bold" style={{ ...JR_FONT, background: on ? "linear-gradient(135deg,#1c6fd1,#4DA3FF)" : "#0B0B0D", color: on ? "#fff" : "#CFC9BF", border: `1px solid ${on ? "#4DA3FF" : "#3a3940"}` }}>{l}</button>);
                  })}
                </div>
              </div>
            ))}
            <JrMore cfg={cfg} setOpt={setOpt} />
            <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-[11px] leading-5">با تغییر تنظیمات، روزهای انجام‌نشده بر اساس انتخاب جدیدت دوباره ساخته می‌شن و روزهای سبز شده می‌مونن.</div>
            <button onClick={() => { setShowSet(false); save(cfg, done, res, blk); }} className="rounded-xl py-2.5 text-sm font-bold" style={{ ...JR_FONT, background: "linear-gradient(135deg,#1C6FD1,#4DA3FF)", color: "#fff" }}>ذخیره و بستن</button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1 rounded-full overflow-hidden" style={{ height: 8, background: "#222127" }}><div style={{ width: pct + "%", height: "100%", background: "linear-gradient(90deg,#1FA855,#3DE08A)" }} /></div>
        <span dir="rtl" style={{ ...JR_FONT, color: "#3DE08A", whiteSpace: "nowrap" }} className="text-xs font-black">{`${jrFa(doneDays)} از ${jrFa(JR_TOTAL_DAYS)} روز · ${jrFa(goldCount)} مدال`}</span>
      </div>
      {nextNode && (
        <button onClick={() => openNode(nextNode)} className="w-full rounded-xl py-3 text-sm font-bold mb-4" style={{ ...JR_FONT, background: "linear-gradient(135deg,#1c6fd1,#4DA3FF)", color: "#fff", boxShadow: "0 0 16px #4DA3FF66" }}>{`تمرین امروز: روز ${jrFa(firstUndone)} ▶`}</button>
      )}

      <style>{"@keyframes jrCur{0%,100%{box-shadow:0 0 6px rgba(77,163,255,0.55)}50%{box-shadow:0 0 14px rgba(77,163,255,0.95)}}@media (prefers-reduced-motion: reduce){[data-testid^=jr-d]{animation:none!important}}"}</style>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[[jrFa(jrStats.days), "روز انجام‌شده", "#3DE08A"], [jrFa(jrStats.medals), "مدال طلا", "#E8B33D"], [jrFa(jrStats.streak), "روز پیاپی", "#FF5A64"], [jrFa(jrStats.minutes), "دقیقه تمرین", "#4DA3FF"]].map(([v, l, c]) => (
          <div key={l} className="rounded-xl py-2 text-center" style={{ background: "linear-gradient(160deg, rgba(30,30,35,0.9), rgba(12,12,15,0.95))", border: "1px solid rgba(255,255,255,0.08)", boxShadow: `inset 0 -2px 0 ${c}88` }}>
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: c }} className="text-lg font-black leading-6">{v}</div>
            <div style={{ ...JR_FONT, color: "#CFC9BF" }} className="text-[9px]">{l}</div>
          </div>
        ))}
      </div>
      <div data-testid="jr-grid" className="rounded-2xl" style={{ padding: "10px 8px 8px", background: "linear-gradient(160deg, rgba(28,28,33,0.92), rgba(10,10,13,0.96))", border: "1px solid rgba(255,255,255,0.09)", boxShadow: "0 10px 26px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08)" }}>
        <div className="grid items-center mb-1.5" style={{ gridTemplateColumns: JR_COLS, gap: 5, padding: "0 5px" }} aria-hidden="true">
          <span />
          {JR_WD_SHORT.map((x, i) => (<span key={i} style={{ ...JR_FONT, fontSize: 9, fontWeight: 800, color: "#8A8790", textAlign: "center" }}>{x}</span>))}
          <span style={{ textAlign: "center", fontSize: 10 }}>🏅</span>
        </div>
        <div className="flex flex-col" style={{ gap: 3 }}>{weekRows}</div>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-2 mt-4 justify-center items-center" style={{ ...JR_FONT, color: "#CFC9BF", fontSize: 10 }}>
        {[
          ["linear-gradient(145deg,#1FA855,#3DE08A)", "1px solid #6CF0A8", "انجام‌شده"],
          ["rgba(77,163,255,0.3)", "1.5px solid #4DA3FF", "روز فعلی"],
          ["linear-gradient(145deg,#B8860B,#FFD76A)", "1px solid #FFE9A3", "جلسه‌ی طلایی + مدال"],
          ["rgba(255,255,255,0.08)", "1px solid rgba(255,215,106,0.5)", "جام ۱۰۰ روز"],
        ].map(([bg, bd, l]) => (
          <span key={l} className="inline-flex items-center gap-1.5"><span style={{ width: 11, height: 11, borderRadius: 3, background: bg, border: bd, display: "inline-block" }} /><span>{l}</span></span>
        ))}
        <span className="inline-flex items-center gap-1.5"><svg aria-hidden="true" viewBox="0 0 24 24" width="11" height="11" fill="#E8B33D"><path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-7-2a2 2 0 0 1 4 0v2h-4V7z" /></svg><span>نیازمند اشتراک</span></span>
      </div>

      {lockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.75)" }} onClick={() => setLockModal(false)}>
          <div className="w-full rounded-2xl p-5 text-center" dir={APP_DIR} style={{ maxWidth: 320, background: "#17161A", border: "1px solid #E8B33D", boxShadow: "0 0 22px rgba(232,179,61,0.35)" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 38 }}>🔒</div>
            <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-base font-black mt-1 mb-2">ادامه‌ی مسیر ۱۰۰ روزه</div>
            <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-sm leading-7 mb-4">{`${jrFa(JR_FREE_DAYS)} روز اول رایگانه. برای باز شدن بقیه‌ی روزها و جلسه‌های طلایی، اشتراک بخر.`}</div>
            <button onClick={() => { setLockModal(false); onSubscribe && onSubscribe(); }} className="w-full rounded-xl py-3 text-sm font-bold mb-2" style={{ ...JR_FONT, background: "linear-gradient(135deg, #7A4300, #B86A00)", color: "#FFF6D8" }}>مشاهده اشتراک</button>
            <button onClick={() => setLockModal(false)} className="w-full rounded-xl py-2.5 text-sm font-bold" style={{ ...JR_FONT, background: "#2a292e", color: "#F3EEE6" }}>بستن</button>
          </div>
        </div>
      )}

      {reward && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.8)" }} onClick={() => setReward(null)}>
          <div className="w-full rounded-2xl p-6 text-center" dir={APP_DIR} style={{ maxWidth: 320, background: "#17161A", border: "1px solid #E8B33D", boxShadow: "0 0 28px rgba(232,179,61,0.5)" }} onClick={(e) => e.stopPropagation()}>
            {reward === "gold" ? <img src={MEDAL_GOLD_SRC} alt="" style={{ width: 120, height: 120, objectFit: "contain", margin: "0 auto", filter: "drop-shadow(0 0 14px #E8B33D)" }} /> : <div style={{ fontSize: 80 }}>🏆</div>}
            <div style={{ ...JR_FONT, color: "#FFD76A" }} className="text-lg font-black mt-2 mb-1">{reward === "gold" ? "مدال طلا گرفتی!" : "قهرمان ۱۰۰ روزه شدی!"}</div>
            <div style={{ ...JR_FONT, color: "#F3EEE6" }} className="text-sm leading-7 mb-4">{reward === "gold" ? "یک هفته‌ی دیگه رو با قدرت تموم کردی. ادامه بده!" : "۱۰۰ روز تمرین مداوم یعنی تو یه بوکسور واقعی‌ای. افتخار می‌کنیم!"}</div>
            <button onClick={() => setReward(null)} className="w-full rounded-xl py-3 text-sm font-bold" style={{ ...JR_FONT, background: "linear-gradient(135deg,#B8860B,#E8B33D)", color: "#2a1a00" }}>ادامه</button>
          </div>
        </div>
      )}
    </div>
  );
}

// باکس پیشرفت روزانه در صفحه‌ی حساب کاربری
function JourneyProfileBox({ accountId, authToken, isGuest, onOpen }) {
  const [done, setDone] = useState(null);
  useEffect(() => { let alive = true; jrLoadState(accountId, authToken, isGuest).then((o) => { if (alive) setDone(o.done); }); return () => { alive = false; }; }, []);
  if (!done) return null;
  return <JourneyChartBox done={done} onOpen={onOpen} />;
}

function MenuJourneyIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} style={style}>
      <circle cx="5" cy="18" r="2.2" /><circle cx="12" cy="10" r="2.2" /><circle cx="19" cy="4.5" r="2.2" /><path d="M6.8 16.6 10.3 11.6M13.8 8.6 17.4 6" />
    </svg>
  );
}

// ---------- علوم ضروری بوکس ----------
const BS_SRC_NOTE = "منبع و دقت: این بخش بر پایه‌ی قوانین یکپارچه‌ی بوکس حرفه‌ای (Unified Rules / ABC)، مقررات سازمان‌های WBC، WBA، IBF، WBO و قوانین بوکس آماتور سبک المپیک (World Boxing / IBA) تنظیم شده. جزئیات (مثل وزن دستکش یا تعداد قاضی) بین فدراسیون‌ها، کمیسیون‌ها و کشورها کمی فرق می‌کنه؛ برای مسابقه‌ی رسمی همیشه آخرین آیین‌نامه‌ی فدراسیون خودتون رو ببینید.";

const BS_TOPICS = [
  {
    id: "amateur-rules", icon: "🥊", color: "#4DA3FF", title: "قوانین مسابقات آماتور", sub: "آیین‌نامه‌ی سبک المپیک",
    blocks: [
      { t: "p", x: "بوکس آماتور (سبک المپیک) برای مهارت، ایمنی و امتیاز‌گیری دقیق طراحی شده؛ هدف اول ناک‌اوت نیست، ضربه‌ی تمیز و درست روی ناحیه‌ی مجاز و برتری فنی و تاکتیکیه." },
      { t: "h", x: "ساختار مسابقه" },
      { t: "svg", k: "timeline" },
      { t: "ul", x: [
        "بزرگسالان (نخبه) زن و مرد: ۳ راند ۳ دقیقه‌ای با ۱ دقیقه استراحت بین راندها.",
        "رده‌های سنی پایین‌تر راندهای کوتاه‌تر دارن؛ مثلاً در آیین‌نامه‌ی WBC نوجوانان ۳ راند ۲ دقیقه‌ای و رده‌های کوچک‌تر ۳ راند ۱ تا ۱٫۵ دقیقه‌ای هستن.",
        "رده‌های سنی متداول: نوجوانان (حدود ۱۵ تا ۱۶ سال)، جوانان (۱۷ تا ۱۸ سال) و بزرگسالان/نخبه (۱۹ تا ۴۰ سال). محدوده‌ی دقیق سن بین فدراسیون‌ها کمی متفاوته.",
        "مسابقه با تعیین قرعه و حذفیِ تک‌حذفی برگزار می‌شه؛ بازنده از جدول خارج می‌شه.",
      ] },
      { t: "h", x: "ناحیه‌ی مجاز ضربه" },
      { t: "svg", k: "body" },
      { t: "p", x: "فقط ضربه‌ای امتیاز داره که با قسمت سفید (بند انگشتی) دستکش بسته، روی جلو و کناره‌های سر یا تنه‌ی بالای کمربند، تمیز و با قدرت فرود بیاد. ضربه‌ی روی بازوی حریف، با دستکش باز، یا ضربه‌ی بدون نیرو امتیاز نمی‌گیره." },
      { t: "h", x: "امتیازدهی" },
      { t: "ul", x: [
        "سیستم «۱۰ امتیازی اجباری» (10-point must): برنده‌ی راند ۱۰ و بازنده معمولاً ۹ می‌گیره؛ مساوی در راند مجاز نیست.",
        "دو ضربه‌ی سنگین/ناک‌داون یا برتری کامل می‌تونه راند ۱۰-۸ و حتی ۱۰-۷ بشه.",
        "قاضی‌ها حداکثر ۵ نفر هستن (بعضی آیین‌نامه‌ها ۳ نفر) و جدا از هم امتیاز می‌دن.",
        "معیارها به ترتیب: تعداد ضربات باکیفیت روی ناحیه‌ی مجاز، برتری فنی و تاکتیکی، رقابتی‌بودن (تهاجم هوشمند) و رعایت قوانین.",
        "امتیاز کسرشده بابت خطا، به نفع بوکسور خطاخورده ثبت می‌شه.",
      ] },
      { t: "h", x: "تجهیزات اجباری" },
      { t: "ul", x: [
        "دستکش: ۱۰ اونس (۲۸۴ گرم) تا حدود ۶۴ کیلو و ۱۲ اونس (۳۴۰ گرم) برای وزن‌های بالاتر در آیین‌نامه‌ی WBC؛ سایر فدراسیون‌ها کمی متفاوت‌ان.",
        "کلاه ایمنی: در آیین‌نامه‌ی WBC همه‌ی رده‌ها اجباریه. در المپیک و مسابقات رده‌ی بزرگسالان فدراسیون جهانی، سال‌هاست بدون کلاه برگزار می‌شه (حذف از ۲۰۱۶ برای مردان به دلیل آمار ضربه‌ی مغزی).",
        "محافظ دندان (ماوس‌گارد)، محافظ کشاله و لباس یک‌رنگ قرمز یا آبی، پابند/بانداژ مجاز.",
        "کمربند مسابقه: خط رسمی پایین ناحیه‌ی مجاز رو مشخص می‌کنه.",
      ] },
      { t: "h", x: "اخطار و کسر امتیاز" },
      { t: "ul", x: [
        "طبق آیین‌نامه‌ی WBC فقط ۲ اخطار در ۳ راند مجازه؛ اخطار سوم یعنی رد صلاحیت (DQ).",
        "اخطار علنی (Public warning): داور مسابقه رو متوقف می‌کنه، خطا رو نشون می‌ده و ۱ امتیاز از خاطی کم می‌شه.",
        "افتادن ماوس‌گارد یا خارج‌کردن عمدی اون: اخطار، بعد کسر امتیاز و در تکرار رد صلاحیت.",
      ] },
      { t: "h", x: "شمارش محافظتی (Standing count)" },
      { t: "p", x: "وقتی بوکسور سرپا ولی گیج و بی‌دفاعه، داور مسابقه رو متوقف و شمارش محافظتی می‌کنه. در آیین‌نامه‌ی WBC: جوانان و بانوان حداکثر ۲ شمارش در راند و ۳ در مسابقه؛ بزرگسالان مرد حداکثر ۳ در راند و ۴ در مسابقه. بیشتر از این معمولاً یعنی توقف مسابقه (RSC)." },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "pro-rules", icon: "🏆", color: "#F3EEE6", title: "قوانین مسابقات حرفه‌ای", sub: "قوانین یکپارچه‌ی بوکس حرفه‌ای",
    blocks: [
      { t: "p", x: "بوکس حرفه‌ای تحت نظر کمیسیون‌های ورزشی (مثل Nevada یا New York در آمریکا، BBBofC در بریتانیا) و سازمان‌های جهانی برگزار می‌شه. بیشتر مقررات بر اساس «قوانین یکپارچه‌ی بوکس» و رهنمودهای انجمن کمیسیون‌های بوکس (ABC) تنظیم شده." },
      { t: "h", x: "تعداد و طول راندها" },
      { t: "ul", x: [
        "مسابقه‌ها ۴، ۶، ۸، ۱۰ یا ۱۲ راند برنامه‌ریزی می‌شن. مبارزه‌ی عنوان قهرمانی جهان معمولاً ۱۲ رانده.",
        "هر راند ۳ دقیقه و بین راندها ۱ دقیقه استراحت. در بعضی مسابقات بانوان راندها ۲ دقیقه‌ای و تا ۱۰ راند بود؛ امروز برخی کمیسیون‌ها و سازمان‌ها راند ۳ دقیقه‌ای رو هم اجرا می‌کنن.",
        "در بوکس حرفه‌ای کلاه ایمنی استفاده نمی‌شه و لباس مسابقه شورت/تن‌پوش بدون پوشش بالاتنه‌ست.",
      ] },
      { t: "h", x: "تجهیزات" },
      { t: "ul", x: [
        "وزن دستکش معمولاً ۸ اونس تا وزن ولترویت (۱۴۷ پوند / ۶۶٫۷ کیلو) و ۱۰ اونس برای وزن‌های بالاتر؛ بعضی کمیسیون‌ها برای مبارزه‌های غیرعنوانی یا شرایط خاص ۱۰ اونس رو اجباری می‌کنن.",
        "بانداژ دست زیر نظر نماینده‌ی کمیسیون بسته و مهر می‌شه؛ مقدار گاز و چسب محدود و مشخصه.",
        "محافظ دندان و محافظ کشاله اجباریه. مواد روی صورت (مثل وازلین) فقط در حد مجاز و توسط کورنر.",
      ] },
      { t: "h", x: "نقش‌ها در رینگ" },
      { t: "ul", x: [
        "داور رینگ (Referee): تنها مرجع داخل رینگ؛ قوانین رو اجرا، اخطار و کسر امتیاز اعمال، شمارش و توقف مسابقه رو انجام می‌ده.",
        "قاضی‌ها: ۳ نفر که از سه سمت مختلف رینگ می‌شینن و مستقل امتیاز می‌دن.",
        "پزشک رینگ: در همه‌ی مسابقات حاضره؛ می‌تونه توقف رو توصیه کنه ولی تصمیم نهایی با داوره.",
        "کورنر (سکند‌ها): مربی اصلی (Chief second)، کات‌من (مراقب بریدگی) و دستیار؛ مربی می‌تونه حوله رو برای توقف مسابقه بندازه.",
        "ناظر کمیسیون و سرپرست مسابقه: صلاحیت وزن‌کشی، تجهیزات و قرارداد رو بررسی می‌کنن.",
      ] },
      { t: "h", x: "توزین و آمادگی" },
      { t: "ul", x: [
        "وزن‌کشی معمولاً یک روز قبل از مسابقه انجام می‌شه. نرسیدن به وزن مجاز می‌تونه جریمه‌ی مالی، لغو عنوان یا لغو مسابقه رو به همراه داشته باشه.",
        "بعضی سازمان‌ها برای جلوگیری از افزایش وزن خطرناک بین توزین و مسابقه، حد مجاز یا وزن‌کشی مجدد در روز مسابقه دارن.",
        "معاینه‌ی پزشکی قبل از مسابقه: چشم، علائم حیاتی و شرایط عمومی؛ و آزمایش‌های دوره‌ای لازم برای مجوز.",
      ] },
      { t: "h", x: "ناک‌داون و شمارش" },
      { t: "ul", x: [
        "اگر به‌خاطر ضربه‌ی مجاز هر قسمتی از بدن غیر از کف پاها به زمین برسه، یا بی‌دفاع به طناب‌ها آویزون بمونه، ناک‌داون محسوبه.",
        "شمارش تا ۱۰ انجام می‌شه و بوکسور باید قبل از ۱۰ ایستاده و آماده‌ی ادامه باشه. بعد از ناک‌داون، «شمارش اجباری ۸» (Mandatory eight count) وجود داره حتی اگه سریع بلند بشه.",
        "زنگ پایان راند باعث نجات بوکسوری که ناک‌داون شده نمی‌شه (در راند آخر هم همین‌طور).",
        "قانون «سه ناک‌داون در یک راند = توقف مسابقه» فقط در بعضی کمیسیون‌ها اجرا می‌شه و سازمان‌های اصلی (WBC، WBA، IBF، WBO) در عناوین جهانی معمولاً اجرا نمی‌کنن.",
        "اگه بوکسور از رینگ بیرون بیفته، ۲۰ ثانیه فرصت داره بدون کمک برگرده.",
      ] },
      { t: "h", x: "جریمه و خطا" },
      { t: "p", x: "جزئیات خطاها در بخش «خطاها و جریمه‌ها» اومده. خلاصه: اخطار کلامی، بعد کسر امتیاز (معمولاً ۱ یا ۲ امتیاز) و در موارد شدید رد صلاحیت." },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "judging", icon: "⚖️", color: "#4DA3FF", title: "قوانین داوری و قضاوت مسابقات", sub: "امتیازدهی، معیارها و نمونه‌ی برگه",
    blocks: [
      { t: "p", x: "نتیجه‌ی مسابقه‌هایی که با ناک‌اوت یا توقف تموم نمی‌شن از روی برگه‌ی امتیاز قاضی‌ها مشخص می‌شه. فهمیدن منطق امتیازدهی بهت کمک می‌کنه استراتژی‌ات رو با راند‌به‌راند بودن مسابقه تنظیم کنی." },
      { t: "h", x: "سیستم ۱۰ امتیازی اجباری" },
      { t: "table", head: ["نتیجه‌ی راند", "امتیاز", "چه موقع؟"], rows: [
        ["۱۰-۹", "رایج‌ترین", "برتری مشخص ولی نه کامل"],
        ["۱۰-۸", "برتری شدید", "یک ناک‌داون یا کنترل کامل راند"],
        ["۱۰-۷", "بسیار نادر", "دو ناک‌داون یا برتری مطلق"],
        ["۱۰-۱۰", "خیلی نادر", "راند کاملاً مساوی"],
        ["۹-۹", "نادر", "برنده‌ی راند خودش هم یک ناک‌داون یا کسر امتیاز داشته"],
      ] },
      { t: "h", x: "معیارهای قضاوت (به ترتیب اولویت)" },
      { t: "ol", x: [
        "ضربه‌ی تمیز و مؤثر (Clean punching): ضربه‌ی درست، روی ناحیه‌ی مجاز، با قدرت و بدون مسدود شدن.",
        "تهاجم مؤثر (Effective aggressiveness): تهاجمی که منجر به ضربه‌ی تمیز بشه؛ فقط جلو رفتن امتیاز نیست.",
        "کنترل رینگ (Ring generalship): تعیین سرعت و محل مبارزه، مجبور کردن حریف به عکس‌العمل.",
        "دفاع (Defense): جاخالی، بلاک، حرکت پا؛ دفاع به‌تنهایی راند رو نمی‌بره ولی در تساوی‌ها تعیین‌کننده‌ست.",
      ] },
      { t: "h", x: "نمونه‌ی برگه‌ی امتیاز ۱۲ راندی" },
      { t: "table", head: ["", "قاضی ۱", "قاضی ۲", "قاضی ۳"], rows: [
        ["راندهای ۱ تا ۴", "۴۰-۳۶", "۳۹-۳۷", "۴۰-۳۶"],
        ["راندهای ۵ تا ۸", "۳۸-۳۸", "۳۸-۳۸", "۳۷-۳۹"],
        ["راندهای ۹ تا ۱۲", "۳۹-۳۷", "۳۸-۳۸", "۳۹-۳۷"],
        ["مجموع", "۱۱۷-۱۱۱", "۱۱۵-۱۱۳", "۱۱۶-۱۱۲"],
      ] },
      { t: "p", x: "قاعده‌ی کلی: اگه هر ۱۲ راند را ۱۰-۹ به نفع یک نفر بدیم، حاصل ۱۲۰-۱۰۸ می‌شه. هر امتیاز کسرشده، از مجموع بوکسور خاطی کم می‌شه." },
      { t: "h", x: "انواع تصمیم قضات" },
      { t: "kv", x: [
        ["تصمیم یکپارچه (Unanimous)", "هر ۳ قاضی یک نفر رو برنده می‌دونن."],
        ["تصمیم دوتکه (Split)", "دو قاضی یک نفر و قاضی سوم نفر مقابل رو برنده اعلام می‌کنه."],
        ["تصمیم اکثریت (Majority)", "دو قاضی یک نفر رو برنده می‌دونن و سومی مساوی داده."],
        ["تساوی", "تساوی یکپارچه، دوتکه یا اکثریت؛ بسته به برگه‌ها."],
        ["تصمیم فنی (Technical decision)", "اگه خطای تصادفی (مثل سرزنی) مسابقه رو بعد از تعداد کافی راند متوقف کنه، برگه‌ها تعیین‌کننده‌ن. در بسیاری از مقررات حداقل ۴ راند کامل لازمه؛ قبلش «بدون نتیجه» (No Contest) می‌شه."],
      ] },
      { t: "h", x: "بوکس آماتور: تفاوت‌ها" },
      { t: "ul", x: [
        "تعداد قاضی‌ها تا ۵ نفره.",
        "تاکید بیشتر روی تعداد ضربات باکیفیت روی ناحیه‌ی مجاز نسبت به تهاجم.",
        "امتیاز راند: ۱۰-۹ و در موارد خاص ۱۰-۸ یا ۱۰-۷.",
      ] },
      { t: "h", x: "رفتار داور رینگ" },
      { t: "ul", x: [
        "فرمان‌های اصلی: «Stop»، «Box»، «Break» و «Time».",
        "داور باید قبل از شروع، تجهیزات و آمادگی بوکسورها رو بررسی و دستورها رو بگه.",
        "در صورت دیدن خطر جدی، داور حق توقف مسابقه رو بدون هماهنگی با دیگران داره.",
      ] },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
];
const BS_TOPICS_2 = [
  {
    id: "career", icon: "🚀", color: "#4DA3FF", title: "مسیر پیشرفت در بوکس حرفه‌ای", sub: "از آماتور تا قهرمانی جهان",
    blocks: [
      { t: "p", x: "هیچ مسیر یگانه‌ای وجود نداره، ولی ساختار رایج پیشرفت در بوکس حرفه‌ای مثل یک نردبانه: هر پله با رکورد، رتبه‌بندی و مدیریت درست حریف‌ها باز می‌شه." },
      { t: "svg", k: "ladder" },
      { t: "h", x: "مراحل مسیر" },
      { t: "ol", x: [
        "پایه‌ی آماتور (توصیه‌شده): تجربه‌ی مبارزه‌ی آماتور هرچه بیشتر بهتر؛ قهرمانی‌های ملی/قاره‌ای یا تیم ملی؛ پایه‌ی فنی و تحمل مسابقه رو می‌سازه.",
        "گرفتن مجوز حرفه‌ای: ثبت نزد کمیسیون/فدراسیون، معاینات پزشکی کامل (چشم، مغز، قلب، آزمایش خون) و قرارداد با مدیر و مروج.",
        "شروع حرفه‌ای: اولین مبارزه‌ها ۴ راندی با حریف‌های هم‌سطح یا کم‌تجربه برای ساخت رکورد و اعتمادبه‌نفس.",
        "افزایش راند: ۶ راندی، بعد ۸ راندی و ۱۰ راندی با حریف‌های قوی‌تر؛ مرحله‌ی «پروسپکت» (Prospect).",
        "عنوان‌های منطقه‌ای و ملی: کمربندهای ملی، قاره‌ای و رده‌های نقره‌ای/بین‌المللی سازمان‌ها (مثل WBC Silver) که وارد رتبه‌بندی جهانی می‌کنه.",
        "رتبه‌بندی جهانی: ورود به ۱۵ نفر برتر سازمان‌ها (WBC، WBA، IBF، WBO و …).",
        "مبارزه‌ی حذفی (Eliminator) و چالشگر اجباری (Mandatory challenger): برنده فرصت چالش با قهرمانی که کمربند رو داره رو می‌گیره.",
        "مبارزه‌ی عنوان جهانی و دفاع از کمربند؛ قهرمان باید طبق مقررات ظرف مدت مشخص با چالشگر اجباری مبارزه کنه.",
        "یکپارچه‌سازی (Unification): دو قهرمان سازمان‌های مختلف برای یکی کردن کمربندها مبارزه می‌کنن؛ جمع کردن ۴ کمربند اصلی یعنی «قهرمان بلامنازع» (Undisputed).",
      ] },
      { t: "h", x: "نقش مدیر، مروج و مربی" },
      { t: "ul", x: [
        "مروج (Promoter): برگزارکننده‌ی مسابقه و معمولاً قرارداد‌دهنده؛ سالن، پخش تلویزیونی و پول مسابقه رو فراهم می‌کنه.",
        "مدیر (Manager): مذاکره‌ی قراردادها و انتخاب مسیر؛ سهم مدیر معمولاً تا حدود یک‌سوم پول مسابقه است و مربی حدود ۱۰٪، ولی به قرارداد و قوانین هر کشور/ایالت بستگی داره.",
        "مربی و تیم کورنر: برنامه‌ی تمرین، استراتژی راند‌به‌راند، کنترل بریدگی‌ها و سلامت.",
      ] },
      { t: "h", x: "اصول بقا و رشد" },
      { t: "ul", x: [
        "رکورد (برد-باخت-مساوی) مهمه ولی کیفیت حریف‌ها مهم‌تره؛ ۲۰ برد با حریف ضعیف ارزش کمتری از ۱۰ برد با حریف‌های رتبه‌دار داره.",
        "بین مبارزه‌ها فاصله‌ی ریکاوری رعایت کن؛ بعد از ناک‌اوت، کمیسیون‌ها معمولاً ۳۰ تا ۹۰ روز تعلیق پزشکی می‌ذارن.",
        "وزن‌گیری سالم: رده‌ی وزنی‌ای انتخاب کن که بدون کم‌آبی شدید بهش برسی؛ کم‌آبی شدید خطر مغزی و افت عملکرده.",
        "به همه‌ی شروط قرارداد توجه کن: شروط تجدید مسابقه (Rematch clause)، حق انتخاب (Option) و پایان قرارداد.",
      ] },
      { t: "note", x: "نکته: بوکس حرفه‌ای پرخطره؛ آمادگی بدنی، معاینات پزشکی منظم و تیم قابل اعتماد، مهم‌ترین سرمایه‌ی مسیر حرفه‌ای هستن." },
    ],
  },
  {
    id: "amateur-types", icon: "🥇", color: "#4DA3FF", title: "انواع مسابقات بوکس آماتور", sub: "از باشگاهی تا المپیک",
    blocks: [
      { t: "p", x: "مسابقه‌های آماتور بر اساس اهمیت و سطح به چند دسته تقسیم می‌شن. هر چقدر بالاتر بری، سطح رقابت و شرایط انتخاب بوکسور سخت‌تره." },
      { t: "kv", x: [
        ["مسابقه‌ی باشگاهی و دوستانه (Local / Exhibition)", "تمرین مسابقه‌ای با داور و قوانین رسمی ولی معمولاً بدون حذفی؛ مناسب تجربه‌ی اول."],
        ["مسابقه‌ی دوتیمه (Dual)", "دو باشگاه، استان یا کشور مقابل هم تیم می‌بندن و بوکسورها هم‌وزن با هم می‌جنگن."],
        ["تورنمنت (Tournament)", "مسابقه‌ی حذفی در چند روز؛ دسته‌ی A یا B بسته به اهمیت و ارتباط با انتخابی‌های جهانی/المپیک."],
        ["لیگ و جام (Cup / League)", "مسابقه‌های باشگاهی/استانی/ملی با امتیاز تیمی."],
        ["قهرمانی‌ها (Championships)", "قهرمانی کشوری، آسیا، اروپا، جهان؛ ورود معمولاً با سهمیه یا انتخابی."],
        ["بازی‌های چندرشته‌ای (Games)", "المپیک، بازی‌های آسیایی، همبستگی اسلامی و بازی‌های قاره‌ای؛ مهم‌ترین رویدادهای چهارساله."],
        ["مسابقات سنی", "نوجوانان، جوانان، بزرگسالان، دانش‌آموزی و دانشجویی (مثل جام‌ها و المپیاد‌ها)."],
        ["گلدن گلاوز (Golden Gloves)", "تورنمنت سنتی آماتور در آمریکا؛ معمولاً فقط برنده‌ها مدال می‌گیرن."],
      ] },
      { t: "h", x: "المپیک و مسیر آینده" },
      { t: "ul", x: [
        "در المپیک پاریس ۲۰۲۴ بوکس ۱۳ وزن داشت (۷ مردان، ۶ بانوان).",
        "سازمان جهانی بوکس (World Boxing) در سال ۲۰۲۳ تأسیس شد و در فوریه‌ی ۲۰۲۵ شناسایی موقت کمیته‌ی بین‌المللی المپیک (IOC) رو گرفت؛ IBA (فدراسیون قبلی AIBA) در سال ۲۰۲۳ از سوی IOC کنار گذاشته شد.",
        "در مارس ۲۰۲۵ بوکس رسماً در برنامه‌ی المپیک لس‌آنجلس ۲۰۲۸ تأیید شد؛ آوریل ۲۰۲۵ تساوی جنسیتی با ۷ وزن مردان و ۷ وزن بانوان و ۱۲۴+۱۲۴ سهمیه اعلام شد.",
        "مسیر سهمیه: قهرمانی جهان (آوریل ۲۰۲۷)، انتخابی‌های قاره‌ای ۲۰۲۸، دو انتخابی جهانی و سهمیه‌های میزبان و جهانی (یونیورسالیتی). سهمیه‌ها متعلق به خود بوکسوره (نه کشور).",
      ] },
      { t: "h", x: "نحوه‌ی مدال‌دهی" },
      { t: "p", x: "در بیشتر مسابقه‌های سبک المپیک: طلا برای برنده‌ی فینال، نقره برای بازنده‌ی فینال و برنز برای دو بازنده‌ی نیمه‌نهایی." },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "pro-types", icon: "💰", color: "#F3EEE6", title: "انواع مسابقات بوکس حرفه‌ای", sub: "کارت مسابقه، عنوان و فرمت‌ها",
    blocks: [
      { t: "p", x: "هر شب مسابقه‌ی حرفه‌ای (Fight card) مجموعه‌ای از مبارزه‌هاست که از مبتدی‌ها تا مبارزه‌ی اصلی شب مرتب می‌شن." },
      { t: "kv", x: [
        ["مبارزه‌ی مقدماتی (Prelim)", "اول شب و معمولاً ۴ تا ۶ راند؛ بوکسورهای تازه‌کار و جوان."],
        ["انتهای کارت (Undercard)", "مبارزه‌های ۶ تا ۱۰ راندی قبل از مبارزه‌ی اصلی؛ اغلب با بوکسورهای رتبه‌دار."],
        ["مبارزه‌ی اصلی (Main event)", "مبارزه‌ی پایانی و اصلی شب؛ معمولاً ۱۰ تا ۱۲ راند و عنوان قهرمانی."],
        ["مبارزه‌ی عنوان خالی (Vacant title)", "کمربندی که قهرمان نداره؛ دو رتبه‌دار برتر برای گرفتنش می‌جنگن."],
        ["دفاع از عنوان (Title defense)", "قهرمان از کمربندش دفاع می‌کنه؛ مبارزه‌ی اجباری و اختیاری."],
        ["مبارزه‌ی یکپارچه‌سازی (Unification)", "قهرمانان سازمان‌های مختلف برای یکی کردن عنوان‌ها."],
        ["مبارزه‌ی حذفی (Eliminator)", "برنده، چالشگر اجباری قهرمان می‌شه."],
        ["عنوان موقت (Interim)", "وقتی قهرمان اصلی مصدوم یا مشغول مبارزه‌ی دیگره، سازمان عنوان موقت می‌ده."],
        ["مسابقه‌ی انتقامی (Rematch) و سه‌گانه (Trilogy)", "برگزاری مجدد بعد از یک مبارزه‌ی نزدیک یا جنجالی؛ سه مبارزه‌ی پشت‌سرهم."],
        ["مبارزه با وزن مشخص (Catchweight)", "توافق دو طرف روی وزنی غیر از رده‌های رسمی."],
        ["مبارزه‌ی نمایشی (Exhibition)", "بدون برنده‌ی رسمی و معمولاً بدون ثبت در رکورد؛ قوانین مخصوص خودش رو داره."],
      ] },
      { t: "h", x: "فرمت‌های اقتصادی" },
      { t: "ul", x: [
        "مسابقه‌ی تلویزیونی/پرداخت به‌ازای تماشا (PPV): مبارزه‌های بزرگ با درآمد بالا.",
        "مبارزه‌های باشگاهی و منطقه‌ای: کارت‌های کوچک برای ساخت رکورد.",
        "مسابقه‌ی نیمه‌حرفه‌ای (Semi-pro / Pro-Am): فرمت‌هایی که بین آماتور و حرفه‌ای قرار دارن؛ قوانین بسته به برگزارکننده فرق می‌کنه.",
      ] },
      { t: "h", x: "سازمان‌ها و کمربندها" },
      { t: "ul", x: [
        "چهار سازمان اصلی جهانی: WBC (شورای جهانی بوکس)، WBA (انجمن جهانی بوکس)، IBF (فدراسیون بین‌المللی بوکس) و WBO (سازمان جهانی بوکس).",
        "سازمان‌های دیگر مثل IBO و کمربند «ذی‌رینگ» (The Ring) هم وجود دارن اما اعتبار بین‌المللی «چهار کمربند اصلی» بیشتره.",
        "هر سازمان رتبه‌بندی و قوانین خودش رو داره؛ ممکنه چند قهرمان مختلف در یک وزن وجود داشته باشه (مثلاً سوپر/معمولی/موقت در WBA).",
        "قهرمان بلامنازع (Undisputed): کسی که کمربند هر ۴ سازمان اصلی رو هم‌زمان در یک وزن داشته باشه.",
      ] },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "weights", icon: "⚖️", color: "#4DA3FF", title: "رده‌های وزنی", sub: "حرفه‌ای و المپیک",
    blocks: [
      { t: "p", x: "رده‌ی وزنی تضمین می‌کنه دو بوکسور از نظر جثه برابر باشن. وزن‌کشی دقیق و رعایت سقف هر رده اجباریه." },
      { t: "h", x: "رده‌های حرفه‌ای (بر حسب پوند و کیلوگرم)" },
      { t: "svg", k: "weights" },
      { t: "h", x: "رده‌های المپیک و آماتور (کیلوگرم)" },
      { t: "table", head: ["مردان (LA28)", "بانوان (LA28)"], rows: [
        ["تا ۵۵ کیلو (خروسی)", "تا ۵۱ کیلو (پرواز)"],
        ["تا ۶۰ کیلو (سبک)", "تا ۵۴ کیلو (خروسی)"],
        ["تا ۶۵ کیلو (نیم‌متوسط)", "تا ۵۷ کیلو (پر)"],
        ["تا ۷۰ کیلو (سبک‌متوسط)", "تا ۶۰ کیلو (سبک)"],
        ["تا ۸۰ کیلو (نیم‌سنگین)", "تا ۶۵ کیلو (نیم‌متوسط)"],
        ["تا ۹۰ کیلو (سنگین)", "تا ۷۰ کیلو (سبک‌متوسط)"],
        ["بالای ۹۰ کیلو (فوق‌سنگین)", "تا ۷۵ کیلو (متوسط)"],
      ] },
      { t: "p", x: "نمونه رده‌های دیگر در آیین‌نامه‌ی WBC برای بزرگسالان مردان: ۵۰، ۵۵، ۶۰، ۶۵، ۷۰، ۷۵، ۸۰، ۸۵، ۹۰ و ۹۰+ کیلوگرم؛ برای بانوان ۴۸، ۵۱، ۵۴، ۵۷، ۶۰، ۶۵، ۷۰، ۷۵، ۸۰ و ۸۰+ کیلوگرم." },
      { t: "h", x: "نکات وزن‌کشی" },
      { t: "ul", x: [
        "کم‌آبی شدید برای رسیدن به وزن، ریسک ضربه‌ی مغزی و افت قدرت رو بالا می‌بره.",
        "بازگشت بیش از حد وزن بعد از توزین (ریهیدریشن شدید) خطرناکه و تعادل و دوام رو خراب می‌کنه؛ بعضی سازمان‌ها برای اون سقف دارن.",
        "با مربی و متخصص تغذیه، رده‌ای انتخاب کن که با کاهش وزن تدریجی و سالم بهش برسی.",
      ] },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "fouls", icon: "🚫", color: "#FF5C5C", title: "خطاها و جریمه‌ها", sub: "کارهای ممنوع در رینگ",
    blocks: [
      { t: "p", x: "رعایت قوانین فقط برای جلوگیری از جریمه نیست؛ حفظ سلامت خودت و حریفه. لیست زیر خطاهای رایج در آیین‌نامه‌ی آماتور و حرفه‌ای رو جمع کرده." },
      { t: "ul", x: [
        "ضربه یا نگه‌داشتن زیر کمربند.",
        "ضربه به پشت سر (Rabbit punch)، پشت گردن و ناحیه‌ی کلیه‌ها (Kidney punch).",
        "ضربه با سر، شانه، ساعد یا آرنج و کشیدن سر روی طناب‌ها.",
        "ضربه با دستکش باز، داخل دستکش، مچ یا کناره‌ی دست.",
        "ضربه به حریفی که به زمین افتاده یا در حال بلند شدنه.",
        "نگه‌داشتن و ضربه زدن (Holding and hitting) یا هل دادن و ضربه زدن.",
        "گرفتن یا قلاب کردن دست و سر حریف؛ کلینچ طولانی بدون فعالیت.",
        "تکیه به طناب‌ها یا حمله با نگه‌داشتن طناب.",
        "ضربه بعد از اعلام «بریک» یا بعد از زنگ پایان راند.",
        "خم شدن خطرناک و پایین‌تر از کمر.",
        "ناسزا، رفتار تحریک‌آمیز یا اعتراض به داور.",
        "عمداً انداختن یا برداشتن ماوس‌گارد.",
        "فرار و پشت کردن به حریف برای اجتناب از ضربه (در آماتور).",
      ] },
      { t: "h", x: "پیامدها" },
      { t: "kv", x: [
        ["اخطار (Warning)", "اولین واکنش داور برای خطای معمولی."],
        ["کسر امتیاز", "معمولاً ۱ امتیاز برای تکرار یا خطای عمدی؛ در بوکس حرفه‌ای خطای عمدی مجروح‌کننده می‌تونه ۲ امتیاز کسر داشته باشه."],
        ["رد صلاحیت (DQ)", "برای خطاهای فاحش، تکرار بعد از چند اخطار یا ضربه‌ی عمدی بسیار خطرناک."],
        ["تعلیق و جریمه‌ی مالی", "کمیسیون یا سازمان می‌تونه علاوه بر نتیجه، بوکسور رو جریمه یا تعلیق کنه."],
      ] },
      { t: "h", x: "ضربه‌ی غیرقانونی به زیر کمربند" },
      { t: "p", x: "قربانی ضربه‌ی پایین‌ حداکثر تا ۵ دقیقه فرصت ریکاوری می‌گیره (حرفه‌ای). تکرار ضربه‌ی پایین باعث کسر امتیاز یا رد صلاحیت می‌شه." },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "results", icon: "📋", color: "#4DA3FF", title: "پایان مسابقه و انواع نتیجه", sub: "KO، TKO، تصمیم و موارد خاص",
    blocks: [
      { t: "kv", x: [
        ["KO (ناک‌اوت)", "بوکسور قبل از شمارش ۱۰ بلند نمی‌شه یا ادامه نمی‌ده."],
        ["TKO / RSC (توقف فنی)", "داور، پزشک یا کورنر مسابقه رو متوقف می‌کنه. در آماتور: RSC، RSC-I (آسیب)، RSC-H (ضربه‌ی سر) و …"],
        ["انصراف (RET/ABD)", "کورنر با حوله یا بوکسور اعلام می‌کنه ادامه نمی‌ده."],
        ["تصمیم قضات", "یکپارچه، دوتکه یا اکثریت بر اساس برگه‌ها."],
        ["رد صلاحیت (DQ)", "برای خطای فاحش یا تکرار خطا."],
        ["تساوی (Draw)", "برگه‌ها مساوی؛ بدون برنده."],
        ["بدون نتیجه (NC)", "مسابقه به دلیل حادثه یا شرایط خاص بی‌اعتبار می‌شه؛ مثلاً توقف زودهنگام بر اثر سرزنی تصادفی."],
        ["بدون تصمیم (ND)", "مسابقه‌ی غیر رسمی یا بدون اعلام برنده."],
        ["WO (ورود نکردن)", "در آماتور اگر حریف حاضر نشه، برنده‌ی بدون مبارزه اعلام می‌شه."],
      ] },
      { t: "h", x: "اتفاق‌های خاص" },
      { t: "ul", x: [
        "سرزنی تصادفی (Accidental headbutt): نتیجه به نوع و زمان توقف بستگی داره؛ معمولاً پس از تعداد مشخصی راند، برگه‌ها حکم می‌کنن.",
        "بریدگی (Cut): داور و پزشک تصمیم می‌گیرن؛ اگه ادامه خطرناک باشه مسابقه متوقف می‌شه.",
        "بوکسور از رینگ بیفته: ۲۰ ثانیه فرصت بازگشت (حرفه‌ای).",
      ] },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "ring", icon: "🏟️", color: "#D91E2B", title: "رینگ و تجهیزات مسابقه", sub: "ابعاد، گوشه‌ها و دستکش",
    blocks: [
      { t: "svg", k: "ring" },
      { t: "ul", x: [
        "رینگ حرفه‌ای: مربع ۱۶ تا ۲۴ فوت (حدود ۴٫۹ تا ۷٫۳ متر) داخل طناب‌ها؛ آماتور حدود ۴٫۹ تا ۶٫۱ متر. کف رینگ ۳ تا ۴ فوت بالاتر از زمین و با پوشش نرم زیر برزنت.",
        "طناب‌ها ۳ تا ۵ رشته و با روکش نرم‌اند؛ گوشه‌ها پد دارن.",
        "گوشه‌ها: یک گوشه‌ی قرمز، یک آبی و دو گوشه‌ی خنثی (سفید) برای زمان ناک‌داون و استراحت بوکسورها.",
        "قاضی‌ها بیرون رینگ و در سمت‌های مختلف می‌شینن تا زاویه‌ی دید متفاوت داشته باشن.",
        "دستکش: وزن و مدل بر اساس رده‌ی وزنی و مقررات تعیین می‌شه؛ ۸ تا ۱۲ اونس رایجه.",
        "بانداژ دست: برای محافظت از انگشت‌ها، مچ و استخوان‌های کف دست؛ باید پیش از مسابقه بازرسی بشه.",
      ] },
      { t: "note", x: BS_SRC_NOTE },
    ],
  },
  {
    id: "health", icon: "🩺", color: "#4DA3FF", title: "ایمنی و سلامت", sub: "پزشکی، ضربه‌ی مغزی و ریکاوری",
    blocks: [
      { t: "ul", x: [
        "قبل از هر مسابقه معاینه‌ی پزشکی انجام بده؛ بدون تأیید پزشک رینگ نمی‌شه وارد مسابقه شد.",
        "ضربه‌ی مغزی (Concussion) رو جدی بگیر: سردرد، گیجی، تاری دید، تهوع و فراموشی نشانه‌ی خطرن؛ تمرین و مسابقه رو متوقف و به پزشک مراجعه کن.",
        "بعد از ناک‌اوت یا ضربه‌ی شدید حداقل ۲۸ تا ۹۰ روز استراحت از اسپارینگ و مسابقه (بسته به کمیسیون) لازمه.",
        "اسپارینگ سنگین رو محدود کن و همیشه از کلاه، ماوس‌گارد و دستکش مناسب استفاده کن.",
        "آب، الکترولیت و خواب کافی؛ کاهش وزن سریع و بی‌برنامه ممنوع.",
        "قبل و بعد از تمرین گرم‌کردن و سردکردن رو انجام بده و برای مفاصل و مچ‌ها حرکات تقویتی بزن.",
        "مصرف مواد ممنوع (دوپینگ) هم از نظر سلامت و هم قانونی خطرناکه؛ آزمایش‌های ضددوپینگ در مسابقات رسمی انجام می‌شه.",
      ] },
      { t: "note", x: "این مطالب آموزشی هستن و جایگزین نظر پزشک نیستن. اگه علائمی مثل سردرد شدید یا تاری دید بعد از تمرین داشتی، سریع به پزشک مراجعه کن." },
    ],
  },
  {
    id: "glossary", icon: "📖", color: "#F3EEE6", title: "فرهنگ اصطلاحات بوکس", sub: "169 اصطلاح، دسته‌بندی‌شده",
    blocks: [
      { t: "h", x: "ضربه‌ها (Punches)" },
      { t: "kv", x: [
        ["Jab (جَب)", "ضربه‌ی مستقیم و سریع دست جلو؛ پایه‌ی حمله و کنترل فاصله."],
        ["Cross (کراس)", "ضربه‌ی مستقیم و قدرتمند دست عقب؛ با چرخش لگن و شونه زده می‌شه."],
        ["One-two (وان‌تو)", "ترکیب پایه‌ی جب و کراس پشت سر هم (ضربه‌ی ۱ و ۲)."],
        ["Hook (هوک)", "ضربه‌ی قوسی از کنار با آرنج خم‌شده، به سر یا بدن."],
        ["Lead hook / Rear hook", "هوک با دست جلو / هوک با دست عقب."],
        ["Uppercut (آپرکات)", "ضربه‌ی رو به بالا از زیر چانه یا بدن؛ برای فاصله‌ی نزدیک."],
        ["Overhand (اُورهَند)", "ضربه‌ی قوسی از بالای سر حریف، معمولاً با دست عقب؛ برای ضدحمله به جب حریف."],
        ["Straight (استریت)", "هر ضربه‌ی مستقیم؛ اغلب منظور کراس یا جب است."],
        ["Body shot (بادی‌شات)", "ضربه به بدن؛ معمولاً برای تحلیل بردن نفس و انرژی حریف."],
        ["Liver shot (لیور‌شات)", "هوک به سمت راست بدن حریف زیر دنده‌ها (محل کبد)؛ می‌تونه بوکسور رو بی‌حرکت کنه."],
        ["Solar plexus (سولار پلکسوس)", "گودی شکم زیر استخوان جناغ؛ ضربه‌ی دقیق به اینجا نفس رو می‌بُره."],
        ["Check hook (چک هوک)", "هوکی که همزمان با چرخیدن و کنار کشیدن، به حریفِ در حال هجوم می‌زنی."],
        ["Shovel hook (شاول هوک)", "ترکیبی بین هوک و آپرکات از زاویه‌ی پایین، مخصوص بدن."],
        ["Haymaker (هی‌میکر)", "ضربه‌ی بزرگ و پرچرخش با تمام قدرت؛ پرقدرته ولی خطر باز شدن گارد داره."],
        ["Bolo punch (بولو)", "ضربه‌ی دورانی و فریبنده که از پایین با چرخش بزرگ دست میاد؛ بیشتر نمایشیه."],
        ["Combination (کامبینیشن)", "چند ضربه‌ی پشت‌سرهم و هماهنگ."],
        ["Flurry (فلوری)", "رگبار ضربات سریع و پیاپی."],
        ["Double jab (دابل جب)", "دو جب پشت سر هم؛ برای رسیدن به فاصله یا باز کردن گارد."],
        ["Power punch (پاور پانچ)", "ضربه‌ی سنگین با تمام وزن بدن."],
        ["Counterpunch (کانترپانچ)", "ضربه‌ای که بلافاصله بعد از حمله‌ی حریف می‌زنی."],
        ["Sucker punch (ساکر پانچ)", "ضربه‌ی غافلگیرکننده وقتی حریف آماده نیست یا حواسش نیست."],
        ["Feint (فینت)", "حرکت فریب؛ وانمود به ضربه یا حرکت برای گرفتن واکنش حریف."],
        ["Rabbit punch (رَبیت پانچ)", "ضربه به پشت سر یا گردن؛ غیرقانونی و خطرناک."],
      ] },
      { t: "h", x: "دفاع و جاخالی" },
      { t: "kv", x: [
        ["Guard (گارد)", "حالت دفاعی پایه با دست‌های بالا برای محافظت از سر و بدن."],
        ["High guard (هایگارد)", "گارد با دست‌ها چسبیده به سر؛ پوشش کامل صورت."],
        ["Peek-a-boo (پیک‌اِ‌بو)", "گارد بسته با مشت‌ها جلوی صورت و حرکت دائمی سر؛ سبک کاس دامتو."],
        ["Philly shell (فیلی شل)", "دفاع با چرخاندن شانه‌ی جلو برای منحرف کردن ضربه؛ دست جلو روی شکم و دست عقب کنار چانه (Shoulder roll)."],
        ["Slip (اسلیپ)", "جاخالی کناری از ضربه‌ی مستقیم."],
        ["Roll / Bob & Weave (رول / باب‌ویو)", "چرخش یا خم‌شدن زیر ضربه‌ی قوسی."],
        ["Duck (داک)", "خم شدن سریع زیر ضربه."],
        ["Pull back (پولبک)", "عقب بردن سر برای دور شدن از ضربه (Lean back)."],
        ["Parry (پَری)", "کنار زدن ضربه‌ی مستقیم با کف دست."],
        ["Block (بلاک)", "گرفتن ضربه با دست یا بازو."],
        ["Cover up (کاورآپ)", "جمع کردن کامل گارد و محافظت از خود زیر حمله‌ی حریف."],
        ["Catch (کَچ)", "گرفتن ضربه‌ی حریف با دستکش یا کف دست."],
        ["Clinch (کلینچ)", "گرفتن حریف برای قطع حمله؛ بیش از حد مجاز خطاست."],
        ["Tie up (تای‌آپ)", "بستن دست‌های حریف در فاصله‌ی نزدیک."],
        ["Counter (ضدحمله)", "ضربه‌ای که بلافاصله بعد از ضربه یا جاخالی حریف می‌زنی."],
        ["Rope-a-dope (راپ‌ا‌دوپ)", "تکیه به طناب و دفاع، تا حریف خسته بشه و بعد ضدحمله؛ معروف‌شده با محمدعلی."],
      ] },
      { t: "h", x: "حرکت و پاکار" },
      { t: "kv", x: [
        ["Footwork (فوت‌ورک)", "پاکار؛ نحوه‌ی جابجایی و تعادل پاها."],
        ["Stance (استنس)", "حالت ایستادن و نحوه‌ی قرارگیری پاها."],
        ["Orthodox / Southpaw", "استایل راست‌دست (پای چپ جلو) / چپ‌دست (پای راست جلو)."],
        ["Switch-hitter (سوییچ)", "بوکسوری که بین استایل راست و چپ جابجا می‌شه."],
        ["Pivot (پیوت)", "چرخش روی پای جلو برای تغییر زاویه و دور شدن از ضربه."],
        ["Angle (آنگل)", "گرفتن زاویه نسبت به حریف برای ضربه‌ی بهتر و دفاع راحت‌تر."],
        ["Shuffle (شافل)", "جابجایی کوتاه و سریع با پای جلو و عقب."],
        ["Step-in / Step-out", "قدم به داخل برای حمله / قدم به بیرون برای خروج از دسترس."],
        ["Circling (سیرکلینگ)", "چرخیدن دور حریف به‌جای عقب رفتن مستقیم."],
        ["Cutting off the ring", "بستن مسیر فرار حریف و محدود کردن فضای رینگ."],
        ["Backpedal (بک‌پدل)", "عقب رفتن مستقیم؛ معمولاً اشتباه تاکتیکی چون حریف رو به جلو داره."],
        ["Distance (دیستنس)", "فاصله‌ی دو بوکسور؛ بلند، متوسط و نزدیک."],
        ["Range (رِنج)", "محدوده‌ی ضربه‌زنی؛ بلند، متوسط یا نزدیک."],
        ["Timing (تایمینگ)", "زمان‌بندی درست ضربه یا دفاع."],
        ["Tempo / Rhythm", "ریتم و سرعت مبارزه."],
      ] },
      { t: "h", x: "سبک مبارزه" },
      { t: "kv", x: [
        ["Out-boxer (اوت‌باکسر)", "بوکسور فاصله‌ی دور؛ با جب و پاکار امتیاز می‌گیره."],
        ["Boxer-puncher (باکسر‌پانچر)", "ترکیبی از تکنیک و قدرت ضربه."],
        ["Slugger / Brawler", "بوکسور پرقدرت که به ضربه‌های سنگین و درگیری متکی‌ست."],
        ["Swarmer / Pressure fighter", "بوکسور فشاری؛ با حمله‌ی مداوم حریف رو مجبور به دفاع می‌کنه."],
        ["Counterpuncher (کانترپانچر)", "بوکسوری که صبر می‌کنه و روی اشتباه حریف ضربه می‌زنه."],
        ["Infighter (این‌فایتر)", "بوکسور فاصله‌ی نزدیک."],
        ["Inside / Outside fighting", "مبارزه در فاصله‌ی نزدیک / دور."],
        ["Ring generalship", "کنترل رینگ و تعیین ریتم مبارزه."],
        ["Fight IQ / Ring IQ", "هوش مبارزه؛ تصمیم‌گیری درست در موقعیت‌های مختلف."],
      ] },
      { t: "h", x: "تمرین و وسایل" },
      { t: "kv", x: [
        ["Shadowboxing (شدوباکسینگ)", "تمرین ضربه و حرکت جلوی آینه یا هوا، بدون حریف."],
        ["Sparring (اسپارینگ)", "تمرین مبارزه با حریف."],
        ["Technical sparring", "اسپارینگ سبک و کنترل‌شده برای تمرین تکنیک."],
        ["Heavy bag (هوی بگ)", "کیسه‌ی سنگین؛ برای تمرین قدرت و ترکیب ضربات."],
        ["Speed bag (اسپید بگ)", "توپ سرعت؛ برای ریتم و هماهنگی دست و چشم."],
        ["Double-end bag", "توپ دوسر کشی؛ برای دقت و واکنش."],
        ["Mitts / Focus mitts", "دستکش تمرینی مربی؛ برای تمرین ترکیب ضربه، دقت و دفاع."],
        ["Roadwork (رودورک)", "دویدن و تمرین هوازی؛ پایه‌ی آمادگی بوکسور."],
        ["Skipping / Jump rope", "طناب‌زنی؛ برای هماهنگی، پاکار و استقامت."],
        ["Conditioning", "آمادگی جسمانی کلی؛ قدرت، استقامت و سرعت."],
        ["Training camp (کمپ)", "دوره‌ی آماده‌سازی چندهفته‌ای قبل از مسابقه."],
        ["Hand wraps (باندپیچی)", "نوار دست برای محافظت از مچ و انگشتان."],
        ["Gloves (دستکش)", "دستکش بوکس؛ وزن آن بر اساس رده‌ی وزنی و نوع مسابقه فرق داره."],
        ["Mouthguard (ماوس‌گارد)", "محافظ دهان و دندان."],
        ["Headgear (هدگیر)", "کلاه محافظ سر؛ در تمرین و آماتور."],
        ["Groin protector (کاپ)", "محافظ ناحیه‌ی کشاله‌ی ران."],
      ] },
      { t: "h", x: "مسابقه و عنوان" },
      { t: "kv", x: [
        ["Bout (بات)", "یک مسابقه‌ی بوکس."],
        ["Round (راند)", "هر دوره‌ی مسابقه؛ بین هر دو راند یک دقیقه استراحت هست."],
        ["Bell (بِل)", "زنگ شروع و پایان راند."],
        ["Ring / Ropes / Canvas", "رینگ / طناب‌ها / کف رینگ."],
        ["Corner (کورنر)", "گوشه‌ی بوکسور که بین راندها اونجا استراحت می‌کنه."],
        ["Corner man / Second", "نفرات کورنر که بین راندها به بوکسور کمک می‌کنن."],
        ["Trainer (ترینر)", "مربی اصلی بوکسور."],
        ["Cutman (کات‌من)", "مراقب بریدگی و تورم در کورنر."],
        ["Manager (منیجر)", "مدیر برنامه‌ی بوکسور؛ قرارداد و مسابقات رو هماهنگ می‌کنه."],
        ["Promoter (پروموتر)", "برگزارکننده و سازنده‌ی مسابقه."],
        ["Matchmaker (مچ‌میکر)", "کسی که حریف مناسب برای مسابقه رو انتخاب می‌کنه."],
        ["Fight card", "فهرست همه‌ی مسابقات یک شب."],
        ["Undercard (آندرکارت)", "مسابقات مقدماتی قبل از مسابقه‌ی اصلی."],
        ["Main event (مین ایونت)", "مسابقه‌ی اصلی شب."],
        ["Co-main event", "دومین مسابقه‌ی مهم شب."],
        ["Weigh-in (وزن‌کشی)", "وزن‌کشی رسمی، معمولاً روز قبل از مسابقه."],
        ["Face-off (فیس‌آف)", "رو در رویی دو بوکسور روی صحنه‌ی وزن‌کشی."],
        ["Purse (پرس)", "پول مسابقه‌ی بوکسور."],
        ["Pay-per-view (PPV)", "پخش پولی مسابقه؛ بیننده برای دیدنش جدا هزینه می‌ده."],
        ["Prospect", "بوکسور جوان آینده‌دار."],
        ["Contender (کانتندر)", "رقیب جدی برای رسیدن به عنوان."],
        ["Journeyman", "بوکسور باتجربه‌ای که اغلب نقش حریف تست را بازی می‌کنه."],
        ["Gatekeeper (گیت‌کیپر)", "بوکسور باتجربه‌ای که قبل از رسیدن به سطح بالا باید ازش عبور کرد."],
        ["Tune-up fight", "مسابقه‌ی آماده‌سازی؛ معمولاً با حریف آسان‌تر قبل از مسابقه‌ی بزرگ."],
        ["Title fight", "مسابقه‌ی عنوان قهرمانی."],
        ["Champion / Challenger", "قهرمان / چالشگر."],
        ["Mandatory challenger", "چالشگر اجباری عنوان."],
        ["Defense (دفاع از عنوان)", "مسابقه‌ای که قهرمان برای حفظ کمربندش انجام می‌ده."],
        ["Unification bout", "مسابقه‌ی یکپارچه‌سازی؛ قهرمان‌های سازمان‌های مختلف برای جمع کردن کمربندها."],
        ["Interim champion", "قهرمان موقت تا برگشتن قهرمان اصلی."],
        ["Vacant title", "عنوان خالی؛ بدون قهرمان."],
        ["Lineal champion", "قهرمان اصلی با زنجیره‌ی پیروزی از قهرمان قبلی."],
        ["Rematch (ری‌مچ)", "مسابقه‌ی مجدد با همان حریف."],
        ["Pound-for-pound", "رتبه‌بندی بهترین‌ها بدون در نظر گرفتن وزن."],
        ["Sanctioning body", "سازمان معتبر بوکس مثل WBC، WBA، IBF و WBO."],
        ["Commission (کمیسیون)", "نهاد قانونی که مسابقه‌ها رو تایید و نظارت می‌کنه."],
      ] },
      { t: "h", x: "وزن و بدن" },
      { t: "kv", x: [
        ["Weight class", "رده‌ی وزنی."],
        ["Catchweight (کچ‌ویت)", "وزن توافقی بین دو بوکسور، خارج از رده‌های رسمی."],
        ["Making weight", "رسیدن به وزن مجاز در وزن‌کشی."],
        ["Cutting weight", "کاهش سریع وزن قبل از وزن‌کشی؛ اگه اصولی نباشه خطرناکه."],
        ["Rehydration (ریهیدریشن)", "جبران آب و املاح بدن بعد از وزن‌کشی."],
        ["Reach (ریچ)", "طول بازو؛ مزیت مهم در فاصله‌ی دور."],
        ["Chin (چین)", "چانه؛ منظور توانایی تحمل ضربه‌ی روی سر."],
        ["Glass jaw (گلس جاو)", "بوکسوری که با یک ضربه‌ی کوچک به راحتی از پا می‌افته."],
        ["Iron chin (آیرن چین)", "بوکسور با تحمل ضربه‌ی بسیار بالا."],
        ["Stamina / Gas tank", "استقامت؛ توان ادامه دادن در راندهای آخر."],
        ["Gassed (گسد)", "خسته و بی‌نفس شدن."],
        ["Hand speed", "سرعت دست‌ها."],
        ["Power (پاور)", "قدرت ضربه."],
        ["Heart (هارت)", "اراده و روحیه‌ی جنگندگی."],
      ] },
      { t: "h", x: "داوری و نتیجه" },
      { t: "kv", x: [
        ["Referee (داور)", "داور وسط رینگ؛ مسابقه رو کنترل می‌کنه و ایمنی رو تضمین می‌کنه."],
        ["Judges (قاضی‌ها)", "داوران کنار رینگ که امتیاز می‌دن."],
        ["Ringside doctor", "پزشک کنار رینگ؛ می‌تونه مسابقه رو متوقف کنه."],
        ["Scorecard (اسکورکارت)", "کارت امتیازدهی هر قاضی."],
        ["10-point must system", "سیستم ۱۰ امتیازی؛ برنده‌ی راند ۱۰ و بازنده ۹ یا کمتر می‌گیره."],
        ["10-9 / 10-8 round", "راند معمولی / راندی که با یک یا دو ناک‌داون یا برتری کامل بازنده امتیاز کمتری می‌گیره."],
        ["Clean punching", "ضربه‌ی تمیز و دقیق که به ناحیه‌ی مجاز می‌خوره؛ معیار اصلی امتیاز."],
        ["Effective aggression", "حمله‌ی مؤثر؛ حمله‌ای که نتیجه داشته باشه، نه فقط جلو رفتن."],
        ["Knockdown (ناک‌داون)", "به زمین رفتن بوکسور بر اثر ضربه."],
        ["Count (کانت)", "شمارش داور برای بوکسور زمین‌خورده تا ۱۰."],
        ["Standing eight count", "شمارش ۸ بدون زمین خوردن؛ وقتی داور بوکسور آسیب‌دیده رو چک می‌کنه (در برخی قوانین)."],
        ["KO (ناک‌اوت)", "بوکسور بعد از ۱۰ شمارش نتونه بلند بشه."],
        ["TKO (توقف فنی)", "توقف مسابقه توسط داور یا پزشک چون بوکسور نمی‌تونه ادامه بده."],
        ["RTD (انصراف)", "بوکسور یا کورنر قبل از شروع راند بعد انصراف می‌دن."],
        ["Technical decision", "مسابقه به‌خاطر اتفاقی مثل بریدگی نیمه‌کاره می‌مونه و با امتیاز تا اون لحظه تصمیم‌گیری می‌شه."],
        ["Unanimous decision (UD)", "هر سه قاضی یک بوکسور رو برنده اعلام می‌کنن."],
        ["Split decision (SD)", "قاضی‌ها اختلاف نظر دارن؛ دو نفر به یک بوکسور و یکی به دیگری رای می‌ده."],
        ["Majority decision (MD)", "دو قاضی یک برنده و قاضی سوم مساوی می‌ده."],
        ["Draw (مساوی)", "نتیجه‌ی مساوی؛ می‌تونه اکثریتی، اختلافی یا یکپارچه باشه."],
        ["No contest (NC)", "مسابقه بدون نتیجه؛ مثلاً بعد از اتفاق غیرعمدی در راندهای اول."],
        ["DQ (رد صلاحیت)", "رد صلاحیت بوکسور به‌خاطر خطای فاحش."],
        ["Saved by the bell", "زنگ راند درست قبل از ناک‌اوت نجاتش داد."],
        ["Throw in the towel", "پرتاب حوله از کورنر؛ علامت انصراف و توقف مسابقه."],
        ["Stoppage (استاپیج)", "توقف مسابقه توسط داور."],
        ["Low blow", "ضربه‌ی غیرقانونی زیر کمربند."],
        ["Holding (هولدینگ)", "گرفتن و نگه‌داشتن حریف؛ خطا محسوب می‌شه."],
        ["Headbutt (هدباتینگ)", "برخورد عمدی یا غیرعمدی سر؛ باعث بریدگی می‌شه."],
        ["Break (بریک)", "فرمان داور برای جدا شدن از کلینچ."],
        ["Box / Stop / Time", "فرمان شروع یا ادامه / توقف / توقف ساعت."],
        ["Protect yourself at all times", "همیشه از خودت محافظت کن؛ جمله‌ی معروف داور قبل از شروع مسابقه."],
      ] },
      { t: "h", x: "اصطلاحات تفسیر مسابقه" },
      { t: "kv", x: [
        ["Hurt (هرت)", "بوکسور آسیب دیده و ضربه رو حس کرده."],
        ["Stunned / Wobbled / Buzzed", "گیج شدن، تلوتلو خوردن یا لحظه‌ای بی‌تعادلی بر اثر ضربه."],
        ["On the ropes", "گیر افتادن روی طناب‌ها."],
        ["Backing up", "عقب رفتن زیر فشار حریف."],
        ["Dropped (دراپ)", "به زمین رفتن."],
        ["Take the count", "ماندن روی زمین و پذیرفتن شمارش."],
        ["Ring rust", "کم‌فروغی بعد از مدت طولانی دوری از مسابقه."],
        ["Sweet science", "علم شیرین؛ لقب بوکس به‌خاطر ظرافت تاکتیکی."],
        ["Cauliflower ear", "گوش گل‌کلمی؛ ورم دائمی گوش بر اثر ضربه‌ی مکرر."],
        ["Hematoma (هماتوم)", "تجمع خون زیر پوست؛ ورم و کبودی بعد از ضربه."],
      ] },
    ],
  },
];
const BSF = { fontFamily: "Vazirmatn, sans-serif" };
const BS_PRO_WEIGHTS = [
  ["مینی‌مام (Minimumweight)", 105, 47.6], ["لایت‌فلای (Light flyweight)", 108, 49.0], ["فلای (Flyweight)", 112, 50.8], ["سوپرفلای (Super flyweight)", 115, 52.2],
  ["بنتم (Bantamweight)", 118, 53.5], ["سوپربنتم (Super bantamweight)", 122, 55.3], ["فدر (Featherweight)", 126, 57.2], ["سوپرفدر (Super featherweight)", 130, 59.0],
  ["لایت (Lightweight)", 135, 61.2], ["سوپرلایت (Super lightweight)", 140, 63.5], ["ولتر (Welterweight)", 147, 66.7], ["سوپرولتر (Super welterweight)", 154, 69.9],
  ["میدل (Middleweight)", 160, 72.6], ["سوپرمیدل (Super middleweight)", 168, 76.2], ["لایت‌هوی (Light heavyweight)", 175, 79.4], ["کروزر (Cruiserweight)", 200, 90.7], ["هوی (Heavyweight)", 201, 90.7],
];

function BsRingSvg() {
  return (
    <svg viewBox="0 0 320 300" width="100%" style={{ display: "block" }}>
      <rect x="0" y="0" width="320" height="300" rx="16" fill="#0F0F12" />
      <rect x="55" y="45" width="210" height="210" fill="#1b1b22" stroke="#3a3940" />
      {[0, 8, 16].map((d) => (<rect key={d} x={55 + d} y={45 + d} width={210 - d * 2} height={210 - d * 2} fill="none" stroke={d === 0 ? "#D91E2B" : d === 8 ? "#DAD6CE" : "#4DA3FF"} strokeWidth="2" opacity="0.8" />))}
      <circle cx="55" cy="255" r="11" fill="#D91E2B" /><circle cx="265" cy="45" r="11" fill="#4DA3FF" />
      <circle cx="55" cy="45" r="11" fill="#DAD6CE" /><circle cx="265" cy="255" r="11" fill="#DAD6CE" />
      <text x="55" y="283" textAnchor="middle" fontSize="11" fill="#FF6B76" style={BSF} fontWeight="700">گوشه‌ی قرمز</text>
      <text x="265" y="30" textAnchor="middle" fontSize="11" fill="#8CC4FF" style={BSF} fontWeight="700">گوشه‌ی آبی</text>
      <text x="55" y="30" textAnchor="middle" fontSize="10" fill="#CFC9BF" style={BSF}>خنثی</text>
      <text x="265" y="283" textAnchor="middle" fontSize="10" fill="#CFC9BF" style={BSF}>خنثی</text>
      <circle cx="140" cy="150" r="9" fill="#D91E2B" /><circle cx="180" cy="150" r="9" fill="#4DA3FF" /><circle cx="160" cy="125" r="7" fill="#F3EEE6" />
      <text x="160" y="112" textAnchor="middle" fontSize="10" fill="#F3EEE6" style={BSF} fontWeight="700">داور</text>
      <text x="160" y="195" textAnchor="middle" fontSize="9" fill="#8A8790" style={BSF}>مرکز رینگ</text>
      <rect x="146" y="6" width="28" height="14" rx="3" fill="#2a2a32" /><text x="160" y="16" textAnchor="middle" fontSize="8" fill="#4DA3FF" style={BSF}>قاضی ۱</text>
      <rect x="2" y="143" width="34" height="14" rx="3" fill="#2a2a32" /><text x="19" y="153" textAnchor="middle" fontSize="8" fill="#4DA3FF" style={BSF}>قاضی ۲</text>
      <rect x="284" y="143" width="34" height="14" rx="3" fill="#2a2a32" /><text x="301" y="153" textAnchor="middle" fontSize="8" fill="#4DA3FF" style={BSF}>قاضی ۳</text>
    </svg>
  );
}

function BsBodySvg() {
  return (
    <svg viewBox="0 0 320 260" width="100%" style={{ display: "block", direction: "ltr" }}>
      <rect x="0" y="0" width="320" height="260" rx="16" fill="#0F0F12" />
      <g transform="translate(40,10)">
        <circle cx="60" cy="30" r="22" fill="#4DA3FF" opacity="0.55" stroke="#4DA3FF" />
        <rect x="52" y="50" width="16" height="12" fill="#3a3940" />
        <rect x="28" y="62" width="64" height="80" rx="14" fill="#4DA3FF" opacity="0.4" stroke="#4DA3FF" />
        <rect x="6" y="66" width="20" height="70" rx="10" fill="#2a292e" stroke="#4a4950" /><rect x="94" y="66" width="20" height="70" rx="10" fill="#2a292e" stroke="#4a4950" />
        <rect x="28" y="142" width="64" height="34" rx="8" fill="#D91E2B" opacity="0.45" stroke="#D91E2B" />
        <rect x="32" y="176" width="24" height="70" rx="8" fill="#2a292e" stroke="#4a4950" /><rect x="64" y="176" width="24" height="70" rx="8" fill="#2a292e" stroke="#4a4950" />
        <line x1="14" y1="142" x2="106" y2="142" stroke="#F3EEE6" strokeWidth="2.5" strokeDasharray="5 3" />
      </g>
      <text x="190" textAnchor="start" y="52" fontSize="12" fill="#4DA3FF" style={BSF} fontWeight="700">✓ ناحیه‌ی مجاز</text>
      <text x="190" textAnchor="start" y="70" fontSize="10" fill="#CFC9BF" style={BSF}>جلو و کناره‌ی سر</text>
      <text x="190" textAnchor="start" y="86" fontSize="10" fill="#CFC9BF" style={BSF}>تنه‌ی بالای کمربند</text>
      <text x="190" textAnchor="start" y="136" fontSize="11" fill="#F3EEE6" style={BSF} fontWeight="700">خط کمربند</text>
      <text x="190" textAnchor="start" y="166" fontSize="12" fill="#FF6B76" style={BSF} fontWeight="700">✕ ممنوع</text>
      <text x="190" textAnchor="start" y="184" fontSize="10" fill="#CFC9BF" style={BSF}>زیر کمربند</text>
      <text x="190" textAnchor="start" y="200" fontSize="10" fill="#CFC9BF" style={BSF}>پشت سر و گردن</text>
      <text x="190" textAnchor="start" y="216" fontSize="10" fill="#CFC9BF" style={BSF}>کلیه‌ها و کمر</text>
    </svg>
  );
}

function BsTimelineSvg() {
  const box = (n, c) => <div key={n} className="rounded-md text-center" style={{ flex: 1, padding: "6px 0", background: c + "33", border: `1px solid ${c}`, color: c, fontSize: 10, ...BSF, fontWeight: 700 }}>{n}</div>;
  return (
    <div className="rounded-xl p-3 mb-3" style={{ background: "#0F0F12", border: "1px solid #2a292e" }}>
      <div style={{ ...BSF, color: "#8CC4FF", fontSize: 11, fontWeight: 800 }} className="mb-1.5">آماتور بزرگسالان: ۳ راند × ۳ دقیقه</div>
      <div className="flex gap-1 mb-3">{[1, 2, 3].map((i) => box("راند " + jrFa(i), "#4DA3FF"))}</div>
      <div style={{ ...BSF, color: "#F3EEE6", fontSize: 11, fontWeight: 800 }} className="mb-1.5">حرفه‌ای عنوان قهرمانی: تا ۱۲ راند × ۳ دقیقه</div>
      <div className="flex gap-0.5">{Array.from({ length: 12 }, (_, i) => box(jrFa(i + 1), "#F3EEE6"))}</div>
      <div style={{ ...BSF, color: "#F3EEE6", fontSize: 10 }} className="mt-2">بین هر راند ۱ دقیقه استراحت</div>
    </div>
  );
}

function BsWeightsSvg() {
  const max = 91;
  return (
    <div className="rounded-xl p-3 mb-3" style={{ background: "#0F0F12", border: "1px solid #2a292e" }}>
      {BS_PRO_WEIGHTS.map(([n, lb, kg], i) => (
        <div key={i} className="flex items-center gap-2 mb-1.5" style={{ direction: "ltr" }}>
          <div style={{ width: 118, textAlign: "left", fontSize: 8.5, color: "#F3EEE6", ...BSF }}>{n}</div>
          <div className="flex-1 rounded-sm" style={{ height: 10, background: "#1b1b22" }}>
            <div style={{ width: (kg / max) * 100 + "%", height: "100%", borderRadius: 2, background: `linear-gradient(90deg,#1c6fd1,${i > 14 ? "#D91E2B" : "#4DA3FF"})` }} />
          </div>
          <div style={{ width: 62, fontSize: 9, color: "#F3EEE6", fontFamily: "Vazirmatn, sans-serif" }}>{i === 16 ? "200+ lb" : lb + " lb"} • {i === 16 ? "+90.7" : kg}</div>
        </div>
      ))}
      <div style={{ ...BSF, color: "#F3EEE6", fontSize: 10 }} className="mt-2">سقف هر رده بر اساس پوند (lb) و کیلوگرم؛ برخی سازمان‌ها رده‌های اضافه (مثل بریج‌ر ۲۲۴ پوند) هم دارن.</div>
    </div>
  );
}

function BsLadder() {
  const steps = [["قهرمان جهان / یکپارچه‌سازی", "#FFFFFF"], ["مبارزه‌ی عنوان جهانی", "#F3EEE6"], ["حذفی و چالشگر اجباری", "#D91E2B"], ["رتبه‌ی ۱۵ نفر برتر جهان", "#D91E2B"], ["عناوین قاره‌ای و ملی", "#4DA3FF"], ["۸ تا ۱۰ راندی با رتبه‌داران", "#4DA3FF"], ["۴ و ۶ راندی ابتدایی", "#4DA3FF"], ["مجوز و مبارزه‌ی حرفه‌ای اول", "#4DA3FF"], ["پایه‌ی آماتور", "#8A8790"]];
  return (
    <div className="flex flex-col items-center gap-1.5 mb-3">
      {steps.map(([t, c], i) => (
        <div key={i} className="text-center rounded-lg" style={{ width: `${46 + i * 6.5}%`, padding: "8px 4px", background: c + "26", border: `1px solid ${c}`, color: c, fontSize: 11, fontWeight: 800, ...BSF }}>{t}</div>
      ))}
    </div>
  );
}

function BsBlocks({ blocks, color }) {
  return (
    <div className="flex flex-col gap-2">
      {blocks.map((b, i) => {
        if (b.t === "h") return <div key={i} style={{ ...BSF, color }} className="text-sm font-black mt-4 mb-0.5">{b.x}</div>;
        if (b.t === "p") return <p key={i} style={{ ...BSF, color: "#F3EEE6" }} className="text-[13px] leading-7">{b.x}</p>;
        if (b.t === "ul") return (<ul key={i} className="flex flex-col gap-1.5">{b.x.map((x, j) => (<li key={j} className="flex gap-2 text-[13px] leading-7" style={{ ...BSF, color: "#F3EEE6" }}><span style={{ color }}>•</span><span>{x}</span></li>))}</ul>);
        if (b.t === "ol") return (<ol key={i} className="flex flex-col gap-1.5">{b.x.map((x, j) => (<li key={j} className="flex gap-2 text-[13px] leading-7" style={{ ...BSF, color: "#F3EEE6" }}><span style={{ color, fontWeight: 900, minWidth: 18 }}>{jrFa(j + 1)}.</span><span>{x}</span></li>))}</ol>);
        if (b.t === "note") return (<div key={i} className="rounded-xl p-3 mt-3 text-[11px] leading-6" style={{ ...BSF, background: "#3A3B3E", border: "1px solid rgba(243,238,230,0.4)", color: "#F3EEE6" }}>ℹ️ {b.x}</div>);
        if (b.t === "kv") return (<div key={i} className="flex flex-col gap-2">{b.x.map(([k, v], j) => (<div key={j} className="rounded-xl p-3" style={{ background: "#17161A", border: `1px solid ${color}55` }}><div style={{ ...BSF, color }} className="text-[13px] font-black mb-0.5">{k}</div><div style={{ ...BSF, color: "#F3EEE6" }} className="text-xs leading-6">{v}</div></div>))}</div>);
        if (b.t === "table") return (
          <div key={i} className="rounded-xl overflow-hidden" style={{ border: `1px solid ${color}55` }}>
            <table style={{ width: "100%", borderCollapse: "collapse", ...BSF }}>
              <thead><tr>{b.head.map((h, j) => (<th key={j} style={{ background: color + "26", color, fontSize: 11, padding: "8px 6px", textAlign: "center" }}>{h}</th>))}</tr></thead>
              <tbody>{b.rows.map((r, j) => (<tr key={j} style={{ background: j % 2 ? "#141418" : "#17161A" }}>{r.map((c, k) => (<td key={k} style={{ color: "#F3EEE6", fontSize: 11.5, padding: "8px 6px", textAlign: "center", borderTop: "1px solid #24232a" }}>{c}</td>))}</tr>))}</tbody>
            </table>
          </div>
        );
        if (b.t === "svg") { const C = { ring: BsRingSvg, body: BsBodySvg, timeline: BsTimelineSvg, weights: BsWeightsSvg, ladder: BsLadder }[b.k]; return <div key={i} className="my-2"><C /></div>; }
        return null;
      })}
    </div>
  );
}

function BoxingScienceScreen({ onBack }) {
  const topics = [...BS_TOPICS, ...BS_TOPICS_2];
  const [open, setOpen] = useState(null);
  useBackStep(Boolean(open), () => setOpen(null));
  const back = (fn) => (<button onClick={fn} style={{ color: "#0B0B0D", ...BSF, background: "#DAD6CE" }} className="text-sm rounded-lg px-3 py-1.5 font-bold inline-block mb-3">{"› بازگشت"}</button>);
  if (open) {
    const t = topics.find((x) => x.id === open);
    return (
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10" dir={APP_DIR}>
        {back(() => setOpen(null))}
        <div className="flex items-center gap-3 mb-3">
          <span style={{ fontSize: 34 }}>{t.icon}</span>
          <div><div style={{ ...BSF, color: t.color }} className="text-lg font-black leading-7">{t.title}</div><div style={{ ...BSF, color: "#F3EEE6" }} className="text-[11px]">{t.sub}</div></div>
        </div>
        <BsBlocks blocks={t.blocks} color={t.color} />
      </div>
    );
  }
  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-10" dir={APP_DIR}>
      {back(onBack)}
      <div style={{ ...BSF, color: "#F3EEE6" }} className="text-xl font-black mb-1">علوم ضروری بوکس</div>
      <div style={{ ...BSF, color: "#F3EEE6" }} className="text-xs leading-6 mb-4">قوانین، داوری، رده‌های وزنی، مسیر حرفه‌ای و هر چیزی که یک بوکسور باید بدونه.</div>
      <div className="flex flex-col gap-2.5">
        {topics.map((t) => (
          <button key={t.id} onClick={() => setOpen(t.id)} className="rounded-xl px-4 py-3.5 text-right flex items-center gap-3" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${t.color} 12%, #17161A), #17161A 65%)`, border: `1px solid ${t.color}`, boxShadow: `0 0 12px ${t.color}44` }}>
            <span style={{ fontSize: 28 }}>{t.icon}</span>
            <span className="flex-1 flex flex-col gap-0.5"><span style={{ ...BSF, color: "#F3EEE6" }} className="text-sm font-black">{t.title}</span><span style={{ ...BSF, color: t.color }} className="text-[11px] font-bold">{t.sub}</span></span>
            <span style={{ color: t.color, fontSize: 22 }}>{"‹"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function MenuBookIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} style={style}>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /><path d="M9 8h6M9 12h6" />
    </svg>
  );
}


const HM_CHAPTERS = [
  { key: "basic", img: "CHAPTER1_IMAGE_SRC", arr: "CURRICULUM_BASIC", color: "#4DA3FF" },
  { key: "advanced", img: "CHAPTER2_IMAGE_SRC", arr: "CURRICULUM_ADVANCED", color: "#D91E2B" },
  { key: "extra", img: "CHAPTER3_IMAGE_SRC", arr: "CURRICULUM_EXTRA", color: "#F3EEE6" },
  { key: "fight", img: "CHAPTER4_IMAGE_SRC", arr: "CURRICULUM_FIGHT", color: "#4DA3FF", gated: true },
  { key: "fightb", img: "CHAPTER4_IMAGE_SRC", arr: "CURRICULUM_FIGHT", color: "#D91E2B", gated: true },
  { key: "partner", img: "CHAPTER5_IMAGE_SRC", arr: "CURRICULUM_PARTNER", color: "#D91E2B", gated: true },
  { key: "focus", img: "CHAPTER6_IMAGE_SRC", arr: "CURRICULUM_FOCUS", color: "#F3EEE6", gated: true },
];
function hmChapterData(k) {
  const m = { CHAPTER1_IMAGE_SRC, CHAPTER2_IMAGE_SRC, CHAPTER3_IMAGE_SRC, CHAPTER4_IMAGE_SRC, CHAPTER5_IMAGE_SRC, CHAPTER6_IMAGE_SRC, CURRICULUM_BASIC, CURRICULUM_ADVANCED, CURRICULUM_EXTRA, CURRICULUM_FIGHT, CURRICULUM_PARTNER, CURRICULUM_FOCUS };
  return { img: m[k.img], arr: m[k.arr] || [] };
}
function HmSectionTitle({ title, sub, color, gold }) {
  return (
    <div className="flex items-end justify-between mb-2.5 px-0.5">
      <div className="flex items-center gap-2">
        <span style={{ width: 4, height: 18, borderRadius: 3, background: `linear-gradient(180deg, ${color || "#D91E2B"}, transparent)`, boxShadow: `0 0 10px ${color || "#D91E2B"}` }} />
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", ...(gold ? { background: "linear-gradient(180deg, #FFF3B8 0%, #F2CF5E 38%, #B98A22 62%, #F8DF84 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", filter: "drop-shadow(0 1px 4px rgba(0,0,0,0.7))" } : {}) }} className={gold ? "text-2xl font-black" : "text-base font-black"}>{title}</span>
      </div>
      {sub && <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-[11px]">{sub}</span>}
    </div>
  );
}
async function apiFetchBanners(group = "top") {
  if (DEMO_MODE) return [];
  try {
    const res = await apiFetch(`${API_BASE_URL}/banners?group=${group}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) return null;
    return (data.banners || []).map((b) => ({ id: b.id, url: toAbsoluteVideoUrl(b.url) }));
  } catch {
    return null;
  }
}
// عکس رو قبل از آپلود کوچیک می‌کنه (حداکثر ۱۴۰۰ پیکسل عرض) تا از سقف حجم رد نشه
function shrinkImageFile(file, maxW = 1400) {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, maxW / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => resolve(b ? new File([b], "banner.jpg", { type: "image/jpeg" }) : file), "image/jpeg", 0.88);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    } catch { resolve(file); }
  });
}
async function apiUploadBanner(file, token, replaceId, group = "top") {
  const form = new FormData();
  form.append("image", file);
  const res = await apiFetch(`${API_BASE_URL}/banners?group=${group}${replaceId ? `&replace=${replaceId}` : ""}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("آپلود عکس با خطا مواجه شد"));
  return (data.banners || []).map((b) => ({ id: b.id, url: toAbsoluteVideoUrl(b.url) }));
}
async function apiDeleteBanner(id, token, group = "top") {
  const res = await apiFetch(`${API_BASE_URL}/banners/${id}?group=${group}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) triggerAuthFailure();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || tr("ذخیره انجام نشد"));
  return (data.banners || []).map((b) => ({ id: b.id, url: toAbsoluteVideoUrl(b.url) }));
}
// بنرهای تبلیغاتی بالای صفحه‌ی هوم؛ ادمین می‌تونه عکس جدید اضافه کنه، عوض کنه یا حذف کنه
const BANNER_SIZE = { top: "۱۴۰۰ × ۵۳۳", mid: "۱۴۰۰ × ۵۳۳", sub: "۱۲۰۰ × ۶۰۰" };
function HmBanners({ isAdmin, authToken, group = "top", auto = true, fallback = null }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const addRef = useRef(null);
  const repRef = useRef(null);
  const repId = useRef("");
  const scrollRef = useRef(null);
  const pausedRef = useRef(0);
  const n = (list || []).length;
  // حرکت خودکار بی‌نهایت: بعد از آخرین بنر، کپی بنر اول میاد و بعد بی‌صدا به بنر اول واقعی می‌پره
  useEffect(() => {
    const el = scrollRef.current;
    if (!auto || !el || n < 2) return undefined;
    const pause = () => { pausedRef.current = Date.now() + 6000; };
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("wheel", pause, { passive: true });
    const deltaTo = (k) => {
      const er = el.getBoundingClientRect(), kr = k.getBoundingClientRect();
      return getComputedStyle(el).direction === "rtl" ? kr.right - er.right : kr.left - er.left;
    };
    const current = (kids) => {
      const er = el.getBoundingClientRect();
      let cur = 0, best = 1e9;
      kids.forEach((k, i) => { const kr = k.getBoundingClientRect(); const m = Math.min(Math.abs(kr.left - er.left), Math.abs(kr.right - er.right)); if (m < best) { best = m; cur = i; } });
      return cur;
    };
    const timer = setInterval(() => {
      if (Date.now() < pausedRef.current) return;
      const kids = Array.from(el.children);
      if (kids.length < n + 1) return;
      let cur = current(kids);
      if (cur >= n) { el.scrollBy({ left: deltaTo(kids[0]), behavior: "auto" }); cur = 0; }
      el.scrollBy({ left: deltaTo(kids[cur + 1]), behavior: "smooth" });
      if (cur + 1 === n) setTimeout(() => { if (Date.now() >= pausedRef.current && el.children[0]) el.scrollBy({ left: deltaTo(el.children[0]), behavior: "auto" }); }, 900);
    }, 3800);
    return () => { clearInterval(timer); el.removeEventListener("touchstart", pause); el.removeEventListener("wheel", pause); };
  }, [n, auto]);
  useEffect(() => { let alive = true; apiFetchBanners(group).then((l) => alive && l && setList(l)); return () => { alive = false; }; }, []);
  const pick = async (e, replaceId) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr(""); setBusy(replaceId || "new");
    try { setList(await apiUploadBanner(await shrinkImageFile(f), authToken, replaceId, group)); }
    catch (x) { setErr(x.message || "خطا"); }
    finally { setBusy(""); }
  };
  const del = async (id) => {
    if (!window.confirm(tr("این بنر حذف بشه؟"))) return;
    setErr(""); setBusy(id);
    try { setList(await apiDeleteBanner(id, authToken, group)); }
    catch (x) { setErr(x.message || "خطا"); }
    finally { setBusy(""); }
  };
  const items = list || [];
  if (!items.length && !isAdmin) return fallback;
  const card = { flex: "0 0 100%", width: "100%", aspectRatio: group === "sub" ? "2 / 1" : "21 / 8", scrollSnapAlign: "start" };
  return (
    <div className="mb-4" style={{ margin: "0 -20px 16px", padding: "12px 20px 12px", background: "transparent" }}>
      <div ref={scrollRef} className="flex gap-3 overflow-x-auto" style={{ scrollSnapType: isAdmin || !auto ? "x mandatory" : "none", overflowX: isAdmin || !auto ? "auto" : "hidden", touchAction: isAdmin || !auto ? "pan-x pan-y" : "pan-y", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
        {items.map((b) => (
          <div key={b.id} className="relative shrink-0 rounded-2xl overflow-hidden" style={{ ...card, background: "#2B2C30", border: "1px solid rgba(243,238,230,0.4)" }}>
            <img src={b.url} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover" />
            {isAdmin && (
              <div className="absolute top-2 left-2 flex gap-1.5">
                <button disabled={!!busy} onClick={() => { repId.current = b.id; repRef.current?.click(); }} className="rounded-lg px-2.5 py-1 text-[11px] font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#F3EEE6", color: "#0B0B0D" }}>{busy === b.id ? "..." : tr("تعویض عکس")}</button>
                <button disabled={!!busy} onClick={() => del(b.id)} className="rounded-lg px-2.5 py-1 text-[11px] font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#fff" }}>{tr("حذف")}</button>
              </div>
            )}
          </div>
        ))}
        {auto && items.length > 1 && (
          <div key="loop-clone" aria-hidden="true" className="relative shrink-0 rounded-2xl overflow-hidden" style={{ ...card, background: "#2B2C30", border: "1px solid rgba(243,238,230,0.4)" }}>
            <img src={items[0].url} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover" />
          </div>
        )}
        {isAdmin && (
          <button disabled={!!busy} onClick={() => addRef.current?.click()} className="shrink-0 rounded-2xl flex flex-col items-center justify-center gap-1" style={{ ...card, background: "#2B2C30", border: "1.5px dashed rgba(243,238,230,0.6)", color: "#F3EEE6", fontFamily: "Vazirmatn, sans-serif" }}>
            <span style={{ fontSize: 30, lineHeight: 1 }}>{busy === "new" ? "..." : "+"}</span>
            <span className="text-xs font-black">{tr("افزودن بنر تبلیغاتی")}</span>
            <span className="text-[11px] font-black" style={{ color: "#F5C84B" }}>اندازه عکس: {BANNER_SIZE[group]} پیکسل</span>
          </button>
        )}
      </div>
      {!items.length && fallback}
      {isAdmin && err && <div className="mt-1.5 text-[11px] text-center" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#FF6B76" }}>{err}</div>}
      {isAdmin && (
        <>
          <input ref={addRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e, "")} />
          <input ref={repRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e, repId.current)} />
        </>
      )}
    </div>
  );
}
function HmRow({ children, auto }) {
  const ref = useRef(null);
  const kidsArr = React.Children.toArray(children);
  const n = kidsArr.length;
  useEffect(() => {
    if (!auto || n < 2) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    let pausedUntil = 0;
    const pause = () => { pausedUntil = Date.now() + 6000; };
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("wheel", pause, { passive: true });
    const deltaTo = (k) => {
      const er = el.getBoundingClientRect(), kr = k.getBoundingClientRect();
      return getComputedStyle(el).direction === "rtl" ? kr.right - er.right + 20 : kr.left - er.left - 20;
    };
    // بی‌نهایت: بعد از آخرین کارت، کپی کارت اول میاد و بعد بی‌صدا به کارت اول واقعی می‌پره
    const timer = setInterval(() => {
      if (Date.now() < pausedUntil) return;
      const kids = Array.from(el.children);
      if (kids.length < n + 1) return;
      const er = el.getBoundingClientRect();
      let cur = 0, best = 1e9;
      kids.forEach((k, i) => { const kr = k.getBoundingClientRect(); const m = Math.min(Math.abs(kr.left - er.left - 20), Math.abs(kr.right - er.right + 20)); if (m < best) { best = m; cur = i; } });
      if (cur >= n) { el.scrollBy({ left: deltaTo(kids[0]), behavior: "auto" }); cur = 0; }
      el.scrollBy({ left: deltaTo(kids[cur + 1]), behavior: "smooth" });
      if (cur + 1 === n) setTimeout(() => { if (Date.now() >= pausedUntil && el.children[0]) el.scrollBy({ left: deltaTo(el.children[0]), behavior: "auto" }); }, 900);
    }, 3800);
    return () => {
      clearInterval(timer);
      el.removeEventListener("touchstart", pause);
      el.removeEventListener("wheel", pause);
    };
  }, [auto, n]);
  return (
    <div className="relative" style={{ margin: "0 -20px", padding: "14px 0 6px", background: "transparent" }}>
      <div ref={ref} className="relative flex gap-3 overflow-x-auto pb-3 px-5" style={{ scrollSnapType: "x mandatory", scrollPaddingInline: "20px", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
        {kidsArr}
        {auto && n > 1 && React.cloneElement(kidsArr[0], { key: "loop-clone" })}
      </div>
    </div>
  );
}
// باکس «ادامه تمرین» صفحه‌ی هوم: شیشه‌ی مات مشکی (نیمه‌شفاف + بلور)، نوار قرمز کنار، پیشرفت درخشان و دکمه‌ی پخش
function HmHero({ lesson, chapterTitle, percent, onContinue }) {
  const pc = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <button
      onClick={onContinue}
      dir={APP_DIR}
      data-testid="home-continue"
      className="relative w-full overflow-hidden block active:scale-[0.985] transition-transform"
      style={{
        textAlign: "start",
        borderRadius: 20,
        padding: "13px 16px 13px 16px",
        background: "linear-gradient(160deg, rgba(20,20,24,0.86) 0%, rgba(3,3,5,0.93) 100%)",
        WebkitBackdropFilter: "blur(16px) saturate(120%)",
        backdropFilter: "blur(16px) saturate(120%)",
        border: "1px solid rgba(255,255,255,0.11)",
        boxShadow: "0 10px 28px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.5)",
      }}
    >
      {/* براق ملایم بالای شیشه */}
      <span aria-hidden="true" style={{ position: "absolute", insetInline: 0, top: 0, height: "46%", background: "linear-gradient(180deg, rgba(255,255,255,0.07), rgba(255,255,255,0))", pointerEvents: "none" }} />
      {/* نوار قرمز لبه‌ی شروع */}
      <span aria-hidden="true" style={{ position: "absolute", insetInlineStart: 0, top: 16, bottom: 16, width: 3, borderRadius: 3, background: "linear-gradient(180deg,#FF4B57,#D91E2B)", boxShadow: "0 0 10px rgba(217,30,43,0.8)" }} />
      <div className="relative flex items-center justify-between gap-2 mb-1" style={{ paddingInlineStart: 6 }}>
        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#B9B6AF", letterSpacing: 0 }} className="text-[11px] font-bold truncate">{chapterTitle}</span>
        <span className="rounded-full px-3 py-1 text-[10px] font-black shrink-0" style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(135deg,#E9323E,#B5131E)", color: "#fff", boxShadow: "0 0 12px rgba(217,30,43,0.55)" }}>{lesson ? "ادامه تمرین" : "شروع مسیر"}</span>
      </div>
      <div className="relative" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F7F4EE", paddingInlineStart: 6 }}>
        <div className="text-[17px] font-black leading-7 mb-2.5">{lesson ? lesson.title : "مسیر پیشرفت ۱۰۰ روزه"}</div>
      </div>
      <div className="relative flex items-center gap-3" style={{ paddingInlineStart: 6 }}>
        <div className="flex-1">
          <div className="rounded-full overflow-hidden" style={{ height: 7, background: "rgba(255,255,255,0.12)", boxShadow: "inset 0 1px 2px rgba(0,0,0,0.6)" }}>
            <div style={{ width: pc + "%", height: "100%", borderRadius: 7, background: "linear-gradient(90deg,#1FA855,#3DE08A)", boxShadow: "0 0 10px rgba(61,224,138,0.7)" }} />
          </div>
        </div>
        <span dir="ltr" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#E9E6E0", minWidth: 34, textAlign: "center" }} className="text-xs font-black">{pc}%</span>
        <span className="rounded-full flex items-center justify-center shrink-0" style={{ width: 40, height: 40, background: "linear-gradient(135deg,#E9323E,#B5131E)", color: "#fff", fontSize: 13, boxShadow: "0 0 0 3px rgba(217,30,43,0.22), 0 0 16px rgba(217,30,43,0.6)" }}>
          <span style={{ transform: APP_DIR === "rtl" ? "scaleX(-1)" : "none", display: "inline-block", paddingInlineStart: 2 }}>▶</span>
        </span>
      </div>
    </button>
  );
}
// کلیدهای میانبر صفحه‌ی هوم: هر کلید یک مستطیل به عرض صفحه (هم‌اندازه‌ی ردیف قبلی ≈ ۹۰ پیکسل) با شیشه‌ی مات نوک‌مدادی؛
// عکس اول سمت شروعِ زبان (در فارسی و عربی راست، در بقیه‌ی زبان‌ها چپ) و اسم کنار عکس
const HM_SC_GLASS = {
  background: "repeating-linear-gradient(115deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 2px, transparent 2px, transparent 6px), linear-gradient(145deg, rgba(96,99,107,0.58) 0%, rgba(56,58,64,0.64) 52%, rgba(34,35,40,0.7) 100%)",
  WebkitBackdropFilter: "blur(14px) saturate(115%)",
  backdropFilter: "blur(14px) saturate(115%)",
  border: "1px solid rgba(255,255,255,0.16)",
  boxShadow: "0 6px 18px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(0,0,0,0.35)",
};
// لایت یخی روشن (دکمه‌های داخل «تمرینات پیشرفته»)
const HM_SC_ICE = { border: "1.5px solid #9BE3FF" }; // درخشش یخی توی index.html (کلاس hm-ice)
function HmShortcuts({ items }) {
  return (
    <div className="flex flex-col gap-2.5" style={{ padding: "8px 0 4px" }}>
      {items.map((it) => (
        <button
          key={it.key}
          onClick={it.onClick}
          dir={APP_DIR}
          data-testid={"shortcut-" + it.key}
          className={"w-full flex items-center gap-3.5 active:scale-[0.98] transition-transform" + (it.ice ? " hm-ice" : "")}
          style={{ ...HM_SC_GLASS, height: 90, padding: "0 14px", borderRadius: 18, textAlign: "start", ...(it.ice ? HM_SC_ICE : null) }}
        >
          <img src={it.img} alt="" draggable={false} style={{ width: 70, height: 70, flexShrink: 0, objectFit: "contain", filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.55))" }} />
          <span
            style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(180deg, #FFFFFF 0%, #DDE3EA 38%, #8A94A0 62%, #F4F7FA 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", filter: "drop-shadow(0 1px 4px rgba(0,0,0,0.7))", textAlign: "start" }}
            className={"flex-1 font-black leading-8 " + (it.ice ? "text-[21px]" : "text-[17px]")}
          >
            {it.label}
          </span>
          {it.locked && <span aria-hidden="true" style={{ fontSize: 16 }}>🔒</span>}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(243,238,230,0.55)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: APP_DIR === "rtl" ? "scaleX(-1)" : "none" }} aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      ))}
    </div>
  );
}

// ---------- کتابخانه‌ی آفلاین: ویدیوها در حافظه‌ی خصوصی خود اپ (در گالری و فایل‌منیجر دیده نمی‌شن) ----------
const offFS = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Filesystem : null);
const offlineAvailable = () => Boolean(offFS());
const offKey = (acc) => `offlib-${acc}`;
const offDir = (acc) => `offlib/${String(acc).replace(/[^a-zA-Z0-9]/g, "_")}`;
function offAllowed(lib, key) {
  if (lib.isAdmin) return true;
  const now = Date.now();
  if (now < (lib.seen || 0) - 864e5) return false; // عقب کشیدن ساعت گوشی
  if (lib.planExpiresAt && now > lib.planExpiresAt) return false;
  return hasSub(lib.plan);
}

function OfflineLibrary({ user, authToken, chapters, videos, visibility, onBack }) {
  const [acc, setAcc] = useState(user?.identifier || null);
  const [lib, setLib] = useState(null);
  const [busy, setBusy] = useState(null); // { key, done, total }
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(null);
  const [play, setPlay] = useState(null); // { src, id }
  const cancel = useRef(false);
  const libRef = useRef(null);
  useScreenSecure(Boolean(play) && !user?.isAdmin);
  useBackStep(Boolean(play), () => setPlay(null));

  const save = (next) => { libRef.current = next; setLib(next); AppStorage.set(offKey(next.acc), JSON.stringify(next)); };

  useEffect(() => {
    let alive = true;
    (async () => {
      const id = user?.identifier || (await AppStorage.get("offlib-owner"));
      if (!alive) return;
      if (!id) { setLib({ items: {} }); return; }
      let o = null;
      try { o = JSON.parse(await AppStorage.get(offKey(id))); } catch {}
      o = { items: {}, ...(o || {}), acc: id };
      if (user?.identifier) Object.assign(o, { plan: user.plan, planExpiresAt: user.planExpiresAt, isAdmin: Boolean(user.isAdmin), seen: Date.now() });
      else o.seen = Math.max(o.seen || 0, Date.now());
      if (alive) { setAcc(id); save(o); }
    })();
    return () => { alive = false; cancel.current = true; window.Capacitor?.Plugins?.KeepAwake?.allowSleep?.(); };
  }, []);

  const download = async (ch) => {
    const FS = offFS();
    if (!FS || busy || !acc) return;
    cancel.current = false;
    setMsg("");
    setBusy({ key: ch.key, done: 0, total: 0 });
    window.Capacitor?.Plugins?.KeepAwake?.keepAwake?.();
    let failed = 0;
    try {
      const fresh = (await apiFetchVideos(authToken)) || videos; // لینک امضادار تازه
      const list = ch.items.filter((it) => fresh[`${ch.key}-${it.n}`]);
      const dir = offDir(acc);
      try { await FS.mkdir({ path: dir, directory: "DATA", recursive: true }); } catch {}
      for (let i = 0; i < list.length && !cancel.current; i++) {
        const it = list[i], id = `${ch.key}-${it.n}`, url = fresh[id];
        setBusy({ key: ch.key, done: i, total: list.length });
        if (libRef.current.items[id]) continue;
        const ext = (url.split("?")[0].match(/\.(mp4|mov|m4v|webm)$/i) || [".mp4"])[0];
        const path = `${dir}/${id}${ext}`;
        try {
          await FS.downloadFile({ url, path: `${path}.part`, directory: "DATA" });
          const st = await FS.stat({ path: `${path}.part`, directory: "DATA" });
          if (!(st.size > 20000)) throw new Error("bad file");
          await FS.rename({ from: `${path}.part`, to: path, directory: "DATA" });
          save({ ...libRef.current, items: { ...libRef.current.items, [id]: { key: ch.key, ch: ch.title, n: it.n, t: it.t, path, size: st.size } } });
        } catch {
          failed++;
          try { await FS.deleteFile({ path: `${path}.part`, directory: "DATA" }); } catch {}
        }
      }
    } catch { failed++; }
    window.Capacitor?.Plugins?.KeepAwake?.allowSleep?.();
    if (failed) setMsg(tr("دانلود کامل نشد؛ دوباره بزن تا ادامه بده."));
    setBusy(null);
  };

  const remove = async (key) => {
    const items = { ...libRef.current.items };
    for (const [id, v] of Object.entries(items)) {
      if (v.key !== key) continue;
      try { await offFS().deleteFile({ path: v.path, directory: "DATA" }); } catch {}
      delete items[id];
    }
    save({ ...libRef.current, items });
  };

  const watch = async (id, v) => {
    if (!offAllowed(lib, v.key)) { setMsg(tr("اشتراک تو تمام شده؛ برای تماشا تمدیدش کن.")); return; }
    const { uri } = await offFS().getUri({ path: v.path, directory: "DATA" });
    setPlay({ id, src: window.Capacitor.convertFileSrc(uri) });
  };

  const items = Object.entries(lib?.items || {});
  const online = Boolean(user?.identifier && authToken);
  const shown = (online ? chapters : [...new Set(items.map(([, v]) => v.key))].map((key) => ({ key, title: items.find(([, v]) => v.key === key)[1].ch, items: [] })))
    .filter((c) => !online || items.some(([, v]) => v.key === c.key) || (offAllowed({ ...(lib || {}), plan: user.plan, planExpiresAt: user.planExpiresAt, isAdmin: user.isAdmin, seen: 0 }, c.key) && (user.isAdmin || !NEW_CHAPTER_KEYS.includes(c.key) || visibility?.[c.key]) && c.items.some((it) => videos[`${c.key}-${it.n}`])));
  const btn = (bg) => ({ background: bg, color: "#fff", borderRadius: 10, padding: "7px 14px", fontSize: 12, fontWeight: 900 });
  return (
    <div data-testid="offline-lib" dir={APP_DIR} className="fixed inset-0 overflow-y-auto" style={{ zIndex: 6400, background: "#0B0B0D", color: "#F3EEE6", fontFamily: "Vazirmatn, sans-serif", padding: "calc(14px + env(safe-area-inset-top)) 16px 40px" }}>
      <div className="flex items-center justify-between mb-3"><button onClick={onBack} style={btn("#2B2C30")}>{tr("› بازگشت")}</button><h1 className="text-base font-black">{tr("کتابخانه آفلاین")}</h1></div>
      <div className="text-xs leading-6 mb-3" style={{ color: "#CFC9BF" }}>{tr("ویدیوها فقط داخل همین اپ ذخیره می‌شن. تا پایان دانلود در این صفحه بمان.")}</div>
      {msg && <div className="text-xs font-black mb-3" style={{ color: "#F5C84B" }}>{msg}</div>}
      {play && <div className="mb-3"><VideoPlayer key={play.id} src={play.src} storageScope={acc} subKey={play.id} subVersion={0} local /></div>}
      {lib && !shown.length && <div className="text-sm text-center mt-10">{tr("هنوز فصلی دانلود نشده.")}</div>}
      {shown.map((c) => {
        const mine = items.filter(([, v]) => v.key === c.key).sort((a, b) => a[1].n - b[1].n);
        const mb = Math.round(mine.reduce((a, [, v]) => a + v.size, 0) / 1048576);
        const loading = busy?.key === c.key;
        return (
          <div key={c.key} className="rounded-2xl p-3 mb-3" style={{ background: "#17161A", border: "1px solid #3a3840" }}>
            <button onClick={() => setOpen(open === c.key ? null : c.key)} className="w-full flex justify-between text-sm font-black mb-2"><span>{c.title}</span><span dir="ltr" style={{ color: "#8CC4FF" }}>{mine.length} ▾ {mb} MB</span></button>
            <div className="flex gap-2 items-center">
              {online && (loading ? <button onClick={() => { cancel.current = true; }} style={btn("#55535a")}>{tr("توقف")}</button> : <button disabled={Boolean(busy)} onClick={() => download(c)} style={{ ...btn("#1E6FD9"), opacity: busy ? 0.4 : 1 }}>⬇ {tr("دانلود فصل")}</button>)}
              {mine.length > 0 && !busy && <button onClick={() => { setPlay(null); remove(c.key); }} style={btn("#D91E2B")}>{tr("حذف")}</button>}
              {loading && <span className="text-xs" dir="ltr">{busy.done} / {busy.total}</span>}
            </div>
            {open === c.key && mine.map(([id, v]) => <button key={id} onClick={() => watch(id, v)} className="w-full text-start text-xs py-2.5 mt-1" style={{ borderTop: "1px solid #2c2a31" }}>▶ {v.n}. {v.t}</button>)}
          </div>
        );
      })}
    </div>
  );
}

function HomeScreen({ aPlusEnabled, onToggleAPlus, onNavigate, menuOpen, setMenuOpen, onLogout, isAdmin, accountName, accountContact, onOpenAccount, memberCount, realMemberCount, adminStats, onSetMemberCount, chapterVisibility, onToggleChapterVisibility, onOpenSupport, chapterTitles, supportStatus, onInviteFriends, isGuest, onGuestLogin, completed, nextLesson, onContinue, onOpenProgramCat, plan, authToken, shopsOn }) {
  const [editingCount, setEditingCount] = useState(false);
  const [countDraft, setCountDraft] = useState(String(memberCount));
  const [inviteOpen, setInviteOpen] = useState(false); // انتخاب نوع لینک دعوت
  const [langOpen, setLangOpen] = useState(false); // پنجره‌ی انتخاب زبان
  useBackStep(editingCount, () => setEditingCount(false));
  useBackStep(inviteOpen, () => setInviteOpen(false));
  useBackStep(langOpen, () => setLangOpen(false));
  const [savingCount, setSavingCount] = useState(false);

  useEffect(() => {
    if (!editingCount) setCountDraft(String(memberCount));
  }, [memberCount]);

  const menuItems = [
    { color: "#4DA3FF", key: "journey", label: tr("مسیر پیشرفت من"), icon: MenuJourneyIcon },
    { color: "#4DA3FF", key: "programs", label: tr("برنامه‌های تخصصی"), icon: MenuPlanIcon },
    { color: "#F3EEE6", key: "boxsci", label: tr("علوم ضروری بوکس"), icon: MenuBookIcon },
    { color: "#F5C84B", key: "shops", label: tr("فروشگاه‌های معتبر ورزشی"), icon: MenuShopIcon },
    { color: "#F5C84B", key: "addresses", label: tr("آدرس‌های من"), icon: MenuShopIcon },
    { color: "#4DA3FF", key: "info-coach", label: tr("کمک مربی"), icon: MenuCoachIcon },
    { color: "#F3EEE6", key: "info-tips", label: tr("نکات کلیدی"), icon: MenuTipIcon },
    { color: "#D91E2B", key: "timer", label: tr("تایمر تمرین"), icon: MenuTimerIcon },
    { color: "#D91E2B", key: "drills", label: tr("تمرینات پیشرفته"), icon: MenuDrillIcon },
    { color: "#F3EEE6", key: "reminder", label: tr("یادآور روزانه"), icon: MenuBellIcon },
    { color: "#4DA3FF", key: "info-faq", label: tr("سوالات متداول"), icon: MenuQuestionIcon },
    { color: "#D91E2B", key: "info-gear", label: tr("وسایل بوکس"), icon: MenuGloveIcon },
    { color: "#8FA3B8", key: "info-rules", label: tr("قوانین و مقررات"), icon: MenuRulesIcon },
    { color: "#39FF88", key: "stats", label: tr("آمار و دستاوردها"), icon: MenuTipIcon },
    { color: "#F5C84B", key: "guide", label: tr("راهنمای اپ"), icon: MenuTipIcon },
    { color: "#D91E2B", key: "invite", label: tr("دعوت از دوستان"), icon: MenuInviteIcon },
    { color: "#4DA3FF", key: "language", label: tr("تغییر زبان") + " / Language", icon: MenuGlobeIcon },
    // پشتیبانی برای همه‌ی کاربران بازه (فقط متنی)؛ مهمان قبل از ارسال پیام باید وارد حساب بشه
    { color: "#4DA3FF", key: "support", label: tr("پشتیبانی"), icon: MenuSupportIcon },
    { color: "#4DA3FF", key: "info-about", label: tr("درباره آکادمی Naseri"), icon: MenuAboutIcon },
    { color: "#4DA3FF", key: "info-privacy", label: tr("حریم خصوصی"), icon: MenuAboutIcon },
    ...(isAdmin ? [{ color: "#4DA3FF", key: "admin-users", label: tr("لیست کاربران"), icon: MenuUsersIcon }] : []),
    ...(isAdmin ? [{ color: "#4DA3FF", key: "admin-announce", label: tr("ارسال اعلان به کاربران"), icon: MenuUpdateIcon }] : []),
    ...(isAdmin ? [{ color: "#4DA3FF", key: "admin-update", label: tr("بروزرسانی اپ"), icon: MenuUpdateIcon }] : []),
    { color: "#4DA3FF", key: "webapp", label: tr("نسخه وب / iOS"), icon: MenuPhoneIcon },
  ];
  const membersBox = (
            <div
              className="flex flex-wrap items-center justify-between rounded-xl px-3 py-3"
              style={{
                background: "#2D3540",
                border: "1px solid rgba(77,163,255,0.4)",
                boxShadow: "0 0 22px rgba(77,163,255,0.35), inset 0 0 14px rgba(77,163,255,0.08)",
              }}
            >
              {editingCount ? (
                <div className="flex items-center gap-2 w-full">
                  <input
                    value={countDraft}
                    onChange={(e) => setCountDraft(e.target.value.replace(/[^\d]/g, ""))}
                    inputMode="numeric"
                    autoFocus
                    style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
                    className="bg-transparent outline-none flex-1 text-sm"
                  />
                  <button
                    disabled={savingCount}
                    onClick={async () => {
                      setSavingCount(true);
                      try {
                        await onSetMemberCount?.(Number(countDraft) || 0);
                        setEditingCount(false);
                      } catch {
                        // خطای شبکه - فرم باز می‌مونه
                      } finally {
                        setSavingCount(false);
                      }
                    }}
                    style={{ fontFamily: "Vazirmatn, sans-serif", color: "#0B0B0D", background: "#4DA3FF" }}
                    className="rounded-lg px-2.5 py-1 text-xs font-bold shrink-0"
                  >
                    {savingCount ? "..." : tr("ذخیره")}
                  </button>
                </div>
              ) : (
                <>
                  <span className="flex items-center gap-2">
                    <span
                      className="active-dot rounded-full shrink-0"
                      style={{ width: "8px", height: "8px", background: "#4DA3FF" }}
                    />
                    <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#4DA3FF" }} className="text-xs font-bold">
                      {tr("اعضای فعال اپ")}</span>
                  </span>
                  <div className="flex flex-col items-end gap-0.5">
                    <div className="flex items-center gap-2">
                      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">
                        {Number(memberCount).toLocaleString("en-US")}
                      </span>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setCountDraft(String(memberCount));
                            setEditingCount(true);
                          }}
                        >
                          <PencilIcon className="w-3.5 h-3.5" style={{ color: "#4DA3FF" }} />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
              {/* فقط برای ادمین: آمار تفکیکی کاربران */}
              {isAdmin && <AdminStatsRows stats={adminStats} />}
            </div>
  );

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      {inviteOpen && (
        <div
          data-testid="invite-modal"
          className="absolute inset-0 z-50 flex items-center justify-center px-6"
          style={{ background: "rgba(0,0,0,0.75)" }}
          onClick={() => setInviteOpen(false)}
        >
          <div
            dir={APP_DIR}
            className="w-full rounded-2xl p-4"
            style={{ background: "#17161A", border: "1px solid #D91E2B", boxShadow: "0 0 22px rgba(217,30,43,0.35)", maxWidth: "320px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black text-center mb-3">{tr("دعوت از دوستان")}</div>
            <button
              onClick={() => { setInviteOpen(false); onInviteFriends?.("android"); }}
              className="w-full rounded-xl py-3 mb-2.5 text-sm font-bold"
              style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(135deg,#1C6FD1,#4DA3FF)", color: "#fff" }}
            >{tr("اشتراک‌گذاری نسخه اندروید")}</button>
            <button
              onClick={() => { setInviteOpen(false); onInviteFriends?.("web"); }}
              className="w-full rounded-xl py-3 text-sm font-bold"
              style={{ fontFamily: "Vazirmatn, sans-serif", background: "linear-gradient(135deg,#1E6FD9,#4DA3FF)", color: "#fff" }}
            >{tr("اشتراک‌گذاری نسخه وب / iOS")}</button>
          </div>
        </div>
      )}
      {langOpen && (
        <div
          data-testid="language-modal"
          className="absolute inset-0 z-50 flex items-center justify-center px-6"
          style={{ background: "rgba(0,0,0,0.75)" }}
          onClick={() => setLangOpen(false)}
        >
          <div
            dir="ltr"
            className="w-full rounded-2xl p-4"
            style={{ background: "#17161A", border: "1px solid #4DA3FF", boxShadow: "0 0 22px rgba(77,163,255,0.35)", maxWidth: "320px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black mb-3 text-center">
              {tr("زبان برنامه")} / Language
            </p>
            <div className="flex flex-col gap-2">
              {APP_LANGS.map((l) => (
                <button
                  key={l.code}
                  data-testid={`lang-${l.code}`}
                  onClick={() => (l.code === APP_LANG ? setLangOpen(false) : setAppLanguage(l.code))}
                  className="flex items-center justify-between rounded-xl px-4 py-3"
                  style={{
                    fontFamily: "Vazirmatn, sans-serif",
                    color: l.code === APP_LANG ? "#0B0B0D" : "#F3EEE6",
                    background: l.code === APP_LANG ? "#4DA3FF" : "#0B0B0D",
                    border: "1px solid rgba(77,163,255,0.5)",
                  }}
                >
                  <span className="text-sm font-bold">{l.name}</span>
                  {l.code === APP_LANG && <span>✓</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
        <div className="flex items-center justify-between mb-1 gap-2">
          <div className="w-12 flex items-center shrink-0">
            <button
              onClick={() => setMenuOpen(true)}
              className="rounded-lg flex items-center justify-center"
              style={{ width: "32px", height: "32px", background: "#F3EEE6", border: "1px solid #F3EEE6" }}
            >
              <MenuIcon className="w-4 h-4" style={{ color: "#0B0B0D" }} />
            </button>
          </div>
          {/* عنوان وسط صفحه‌ی هوم؛ اگه صفحه خیلی باریک بود خودش به دو خط می‌شکنه (Naseri / Boxing Academy) */}
          <div className="flex-1 min-w-0 flex items-center justify-center">
            <img src="assets/naseri-logo-text.webp" alt="Naseri Boxing Academy" draggable={false} style={{ height: 56, width: "auto", maxWidth: "100%", objectFit: "contain", filter: "drop-shadow(0 2px 10px rgba(217,30,43,0.35))" }} />
          </div>
          <div className="w-12 flex items-center justify-end shrink-0">
            <img src={SPLASH_LOGO_SRC} alt="NASERI" className="w-12 h-12 object-contain" />
          </div>
        </div>

        <RopeDivider />

        {isGuest && (
          <button
            onClick={onGuestLogin}
            data-testid="guest-banner"
            className="w-full rounded-xl px-3 py-2.5 mt-3 flex items-center justify-between gap-2"
            style={{ background: "#3E3E41", border: "1px solid rgba(243,238,230,0.5)" }}
          >
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", lineHeight: 1.7 }} className="text-xs font-bold text-right">
              {tr("برای ذخیره‌ی پیشرفت و خرید اشتراک وارد شوید")}
            </span>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", background: "#F3EEE6", color: "#0B0B0D" }} className="rounded-lg px-3 py-1 text-xs font-black shrink-0">
              {tr("ورود / ثبت‌نام")}
            </span>
          </button>
        )}

        <div className="mt-4">
          {(() => {
            const done = completed || {};
            let tot = 0, dn = 0;
            HM_CHAPTERS.forEach((c) => { const arr = hmChapterData(c).arr; arr.forEach((it) => { if (it.t && it.t !== PLACEHOLDER_LESSON_TITLE) { tot++; if (done[`${c.key}-${it.n}`]) dn++; } }); });
            const pct = tot ? Math.round((dn / tot) * 100) : 0;
            const heroCh = HM_CHAPTERS.find((c) => c.key === nextLesson?.curriculumKey) || HM_CHAPTERS[0];
            const titles = (k) => chapterTitles?.[k] || DEFAULT_CHAPTER_TITLES[k];
            return (
              <>
                <StreakPill onOpen={() => onNavigate("stats")} />
                <HmBanners isAdmin={isAdmin} authToken={authToken} />
                <HmHero lesson={nextLesson} chapterTitle={nextLesson ? titles(nextLesson.curriculumKey) : ""} percent={pct} onContinue={onContinue} />

                <div className="mt-5">
                  <HmShortcuts items={[
                    { key: "drills", label: tr("تمرینات پیشرفته"), img: "assets/sc-drills.webp?v=37", onClick: () => onNavigate("drills") },
                    { key: "programs", label: tr("برنامه من"), img: "assets/sc-programs.webp?v=37", onClick: () => onNavigate("programs") },
                    { key: "journey", label: tr("مسیر من"), img: "assets/sc-journey.webp?v=37", onClick: () => onNavigate("journey") },
                    { key: "timer", label: tr("تایمر"), img: "assets/sc-timer.webp?v=37", onClick: () => onNavigate("timer") },
                    { key: "boxsci", label: tr("علوم بوکس"), img: "assets/sc-boxsci.webp?v=37", onClick: () => onNavigate("boxsci") },
                  ]} />
                </div>

                {offlineAvailable() && (isAdmin || plan === "silver" || plan === "gold") && (
                  <button onClick={() => window.__openOffline?.()} data-testid="offline-open" className="w-full mt-6 rounded-2xl py-3.5 text-sm font-black" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#fff", background: "linear-gradient(135deg,#1E6FD9,#0F3F85)", border: "1px solid #5B9CF0" }}>⬇ {tr("دانلود کتابخانه آفلاین فصل‌ها")}</button>
                )}
                <div className="mt-6">
                  <HmSectionTitle title="فصل‌های اصلی" sub="سه فصل اول" color="#F2CF5E" gold />
                  <HmRow tone="blue" auto>
                    {HM_CHAPTERS.filter((c) => !c.gated).map((c) => {
                      const { img, arr } = hmChapterData(c);
                      const real = arr.filter((it) => it.t && it.t !== PLACEHOLDER_LESSON_TITLE);
                      const d = real.filter((it) => done[`${c.key}-${it.n}`]).length;
                      const cp = real.length ? Math.round((d / real.length) * 100) : 0;
                      const soon = c.gated && !isAdmin && !chapterVisibility?.[c.key];
                      return (
                        <div key={c.key} className="relative shrink-0" style={{ width: "calc(100vw - 40px)", maxWidth: 420, scrollSnapAlign: "start" }}>
                          <button onClick={soon ? undefined : () => onNavigate("curriculum-" + c.key)} className="relative block w-full active:scale-95 transition-transform" style={{ aspectRatio: "16 / 9", background: "transparent", border: "none", borderRadius: 28, overflow: "hidden", cursor: soon ? "default" : "pointer" }}>
                            <img src={img} alt={titles(c.key)} draggable={false} className="absolute inset-0 w-full h-full object-contain" style={{ filter: "drop-shadow(0 8px 14px rgba(0,0,0,0.6))" }} />
                            <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(11,11,13,0.7) 0%, rgba(11,11,13,0.05) 45%, transparent 100%)" }} />
                            {soon && <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.55)" }} />}
                            <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 rounded-tr-2xl" style={{ borderColor: "#D91E2B" }} />
                            <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 rounded-bl-2xl" style={{ borderColor: "#F3EEE6" }} />
                            <div className="absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: c.color, color: "#0B0B0D" }}>{String(HM_CHAPTERS.indexOf(c) + 1).padStart(2, "0")}</div>
                            {soon && <div className="absolute inset-0 flex flex-col items-center justify-center gap-1"><span style={{ fontSize: 28 }}>🔒</span><span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 2px 8px #000" }} className="text-xl font-black">به‌زودی</span></div>}
                            {!soon && <div className="absolute bottom-0 inset-x-0" style={{ height: 4, background: "#505154" }}><div style={{ width: cp + "%", height: "100%", background: "linear-gradient(90deg,#1FA855,#3DE08A)" }} /></div>}
                          </button>
                          <div className="flex flex-col items-center mt-2 gap-0.5 text-center">
                            {CHAPTER_LABEL_IMG[c.key] ? <img src={CHAPTER_LABEL_IMG[c.key]} alt={titles(c.key)} draggable={false} style={{ height: 32, width: "auto" }} /> : <h3 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black">{titles(c.key)}</h3>}
                            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: soon ? "#D0CCC4" : "#8CC4FF" }} className="text-[11px] font-black">{soon ? "" : `${d} از ${real.length} جلسه`}</span>
                          </div>
                          {isAdmin && c.gated && (
                            <ChapterVisibilityToggle visible={Boolean(chapterVisibility?.[c.key])} onToggle={(v) => onToggleChapterVisibility?.(c.key, v)} />
                          )}
                        </div>
                      );
                    })}
                  </HmRow>
                </div>

                <div className="mt-6"><HmBanners isAdmin={isAdmin} authToken={authToken} group="mid" auto={false} /></div>
                <div className="mt-6">
                  <HmSectionTitle title="تمرینات تخصصی بوکس" sub="تاباتا رایگانه" color="#F2CF5E" gold />
                  <HmRow tone="red" auto>
                    {PG_DATA.filter((c) => c.id !== "boxing").map((c) => {
                      const open = isAdmin || PG_FREE.includes(c.id) || hasSub(plan);
                      return (
                        <div key={c.id} className="shrink-0 flex flex-col items-center gap-2" style={{ width: 232, scrollSnapAlign: "start" }}>
                        <button onClick={() => onOpenProgramCat?.(c.id)} className="relative w-full flex items-center justify-center active:scale-95 transition-transform" style={{ height: 276, background: "transparent", border: "none" }}>
                          {c.img ? <img src={c.img} alt="" draggable={false} style={{ height: 256, width: "92%", objectFit: "contain", filter: `drop-shadow(0 8px 16px ${c.color}66) drop-shadow(0 6px 12px rgba(0,0,0,0.55))` }} /> : <span style={{ fontSize: 140, height: 256, display: "flex", alignItems: "center" }}>{c.icon}</span>}
                          {!open && <span className="absolute top-2 left-2 text-sm">🔒</span>}
                          {PG_FREE.includes(c.id) && !isAdmin && !hasSub(plan) && <span className="absolute top-2 left-2 rounded-full px-1.5 py-0.5 text-[8px] font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: "#4DA3FF", color: "#0B0B0D" }}>رایگان</span>}
                        </button>
                        <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black leading-6 text-center">{c.title}</span>
                      </div>
                      );
                    })}
                  </HmRow>
                </div>
                {(aPlusEnabled || isAdmin) && (
                <div className="mt-6">
                  {isAdmin && <div className="px-1"><APlusSwitch enabled={aPlusEnabled} onToggle={onToggleAPlus} /></div>}
                  <HmSectionTitle title="فصل‌های تخصصی" sub="فصل‌های ۴ تا ۷" color="#F2CF5E" gold />
                  <HmRow tone="blue" auto>
                    {HM_CHAPTERS.filter((c) => c.gated).map((c) => {
                      const { img, arr } = hmChapterData(c);
                      const real = arr.filter((it) => it.t && it.t !== PLACEHOLDER_LESSON_TITLE);
                      const d = real.filter((it) => done[`${c.key}-${it.n}`]).length;
                      const cp = real.length ? Math.round((d / real.length) * 100) : 0;
                      const soon = c.gated && !isAdmin && !chapterVisibility?.[c.key];
                      return (
                        <div key={c.key} className="relative shrink-0" style={{ width: "calc(100vw - 40px)", maxWidth: 420, scrollSnapAlign: "start" }}>
                          <button onClick={soon ? undefined : () => onNavigate("curriculum-" + c.key)} className="relative block w-full active:scale-95 transition-transform" style={{ aspectRatio: "16 / 9", background: "transparent", border: "none", borderRadius: 28, overflow: "hidden", cursor: soon ? "default" : "pointer" }}>
                            <img src={img} alt={titles(c.key)} draggable={false} className="absolute inset-0 w-full h-full object-contain" style={{ filter: "drop-shadow(0 8px 14px rgba(0,0,0,0.6))" }} />
                            <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(11,11,13,0.7) 0%, rgba(11,11,13,0.05) 45%, transparent 100%)" }} />
                            {soon && <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.55)" }} />}
                            <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 rounded-tr-2xl" style={{ borderColor: "#D91E2B" }} />
                            <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 rounded-bl-2xl" style={{ borderColor: "#F3EEE6" }} />
                            <div className="absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-black" style={{ fontFamily: "Vazirmatn, sans-serif", background: c.color, color: "#0B0B0D" }}>{String(HM_CHAPTERS.indexOf(c) + 1).padStart(2, "0")}</div>
                            {soon && <div className="absolute inset-0 flex flex-col items-center justify-center gap-1"><span style={{ fontSize: 28 }}>🔒</span><span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", textShadow: "0 2px 8px #000" }} className="text-xl font-black">به‌زودی</span></div>}
                            {!soon && <div className="absolute bottom-0 inset-x-0" style={{ height: 4, background: "#505154" }}><div style={{ width: cp + "%", height: "100%", background: "linear-gradient(90deg,#1FA855,#3DE08A)" }} /></div>}
                          </button>
                          <div className="flex flex-col items-center mt-2 gap-0.5 text-center">
                            <h3 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black">{titles(c.key)}</h3>
                            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: soon ? "#D0CCC4" : "#8CC4FF" }} className="text-[11px] font-black">{soon ? "" : `${d} از ${real.length} جلسه`}</span>
                          </div>
                          {isAdmin && c.gated && (
                            <ChapterVisibilityToggle visible={Boolean(chapterVisibility?.[c.key])} onToggle={(v) => onToggleChapterVisibility?.(c.key, v)} />
                          )}
                        </div>
                      );
                    })}
                  </HmRow>
                </div>
                )}

              </>
            );
          })()}
        </div>
      </div>

      {menuOpen && (
        <div
          className="fixed inset-0"
          style={{ background: "rgba(0,0,0,0.55)", zIndex: 30 }}
          onClick={() => setMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-0 ${APP_DIR === "rtl" ? "right-0" : "left-0"} h-full flex flex-col px-5 pt-5 pb-24 overflow-y-auto [&>*]:shrink-0`}
            style={{ width: "62%", background: "#111013", [APP_DIR === "rtl" ? "borderLeft" : "borderRight"]: "1px solid #2a292e", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch" }}
            dir={APP_DIR}
          >
            <div className="flex items-center justify-between mb-6">
              <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", letterSpacing: "0.1em" }} className="text-xs font-semibold">
                {tr("منو")}</span>
              <button onClick={() => setMenuOpen(false)}>
                <CloseIcon className="w-5 h-5" style={{ color: "#F3EEE6" }} />
              </button>
            </div>

            {/* باکس حساب کاربری: با کلیک می‌ره به صفحه‌ی حساب کاربری */}
            <button
              data-testid="menu-account-box"
              onClick={onOpenAccount}
              className="w-full flex items-center gap-3 rounded-2xl px-4 py-5 mb-4 text-right"
              style={{
                background: "linear-gradient(135deg, #FFFFFF 0%, #E3F6FD 52%, #BFE6F5 100%)",
                border: "1px solid #FFFFFF",
                boxShadow: "0 0 26px rgba(230,248,255,0.6), 0 0 52px rgba(77,163,255,0.4), inset 0 0 18px rgba(255,255,255,0.9)",
              }}
            >
              <div
                className="rounded-full flex items-center justify-center shrink-0"
                style={{ width: "54px", height: "54px", background: "#334963", border: "1.5px solid #4DA3FF", boxShadow: "0 0 12px rgba(77,163,255,0.5)" }}
              >
                <UserIcon className="w-7 h-7" style={{ color: "#1C4FB0" }} />
              </div>
              <div className="flex-1 min-w-0">
                <div style={{ fontFamily: "Vazirmatn, sans-serif", color: "#3C5A8A", fontSize: "12px", fontWeight: 700 }}>{tr("حساب کاربری")}</div>
                <div data-testid="menu-account-name" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#0B1F45" }} className="text-base font-black truncate">
                  {accountName || tr("نام کاربر")}
                </div>
                <div data-testid="menu-account-contact" dir="ltr" style={{ fontFamily: "Vazirmatn, sans-serif", color: "#1D3F7A", letterSpacing: "0.05em", textAlign: "right" }} className="text-sm truncate">
                  {accountContact || ""}
                </div>
              </div>
              <span style={{ color: "#1C4FB0", fontSize: "24px", lineHeight: 1 }}>‹</span>
            </button>


            <div className="mb-4">{membersBox}</div>

            <div className="flex flex-col gap-2">
              {menuItems.filter((it) => it.key !== "shops" || shopsOn || isAdmin).map((item) => {
                const Icon = item.icon;
                const dotColor =
                  item.key === "support" && supportStatus === "pending"
                    ? "#F3EEE6"
                    : item.key === "support" && supportStatus === "answered"
                    ? "#1C6FD1"
                    : null;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      setMenuOpen(false);
                      if (item.key === "support") {
                        onOpenSupport?.();
                      } else if (item.key === "guide") {
                        window.__replayGuide && window.__replayGuide();
                      } else if (item.key === "invite") {
                        setInviteOpen(true);
                      } else if (item.key === "webapp") {
                        openExternalUrl(WEB_APP_URL);
                      } else if (item.key === "language") {
                        setLangOpen(true);
                      } else {
                        onNavigate(item.key);
                      }
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 relative"
                    style={{
                      background: "#17161A",
                      border: "1px solid #4DA3FF",
                      boxShadow: "0 0 12px rgba(77,163,255,0.45)",
                    }}
                  >
                    <span className="shrink-0 flex items-center justify-center" style={{ color: item.color || "#D91E2B", filter: `drop-shadow(0 0 5px ${(item.color || "#D91E2B")}99)` }}>
                      <Icon className="w-6 h-6" style={{ color: item.color || "#D91E2B" }} />
                    </span>
                    <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-bold">
                      {item.label}
                    </span>
                    {dotColor && (
                      <span
                        style={{ background: dotColor, boxShadow: `0 0 6px ${dotColor}` }}
                        className="absolute top-2 left-2 w-2.5 h-2.5 rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="h-4" />
            <button
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-3 mt-auto mb-2"
              style={{ background: "#3C2A2F", border: "1px solid rgba(217,30,43,0.4)" }}
            >
              <LogoutIcon className="w-5 h-5" style={{ color: "#D91E2B" }} />
              <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-sm font-bold">
                {isGuest ? tr("ورود / ثبت‌نام") : tr("خروج از حساب کاربری")}</span>
            </button>
            <ContactUs />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- ارتباط با ما (پایین منو) ----------
const CONTACT_EMAIL = ["Naseri.boxing.academy", "gmail.com"].join("@");
const CONTACT_TELEGRAM_ID = "@Nasseri_boxing_academy";

function GmailLogo({ className }) {
  return (
    <svg viewBox="0 0 48 36" className={className} aria-hidden="true">
      <rect x="0" y="0" width="48" height="36" rx="4" fill="#FFFFFF" />
      <path d="M0 6.5 V33 a3 3 0 0 0 3 3 H9 V14.5 Z" fill="#4285F4" />
      <path d="M48 6.5 V33 a3 3 0 0 1 -3 3 H39 V14.5 Z" fill="#34A853" />
      <path d="M0 6.5 a3 3 0 0 1 3 -3.5 h1.2 L24 17.5 L43.8 3 H45 a3 3 0 0 1 3 3.5 L39 14.5 L24 25.5 L9 14.5 Z" fill="#EA4335" />
      <path d="M48 6.5 L39 14.5 V8 Z" fill="#FBBC04" />
      <path d="M0 6.5 L9 14.5 V8 Z" fill="#C5221F" />
    </svg>
  );
}

function TelegramLogo({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#2AABEE" />
      <path d="M5.2 11.6 L18.6 6.2 L16.3 17.6 L12.2 14.6 L9.7 17 L9.3 13.2 Z" fill="#FFFFFF" />
      <path d="M9.3 13.2 L16.1 8.3 L10.2 14.3 Z" fill="#C8DAEA" />
    </svg>
  );
}

// بدون باکس: یه تیتر کوچیک و دو خط (آیکون + متن) که با لمس، جیمیل یا تلگرام باز می‌شه
function ContactUs() {
  const row = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", letterSpacing: "0.02em" };
  return (
    <div data-testid="contact-us" className="mt-4 mb-4 flex flex-col items-start text-right">
      <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold mb-2">
        {tr("ارتباط با ما")}</span>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        data-testid="contact-email"
        className="flex items-center gap-2 py-1.5"
        style={{ textDecoration: "none" }}
      >
        <GmailLogo className="w-5 h-4 shrink-0" />
        <span dir="ltr" style={row} className="text-xs break-all">
          {CONTACT_EMAIL}
        </span>
      </a>
      <a
        href={`https://t.me/${CONTACT_TELEGRAM_ID.slice(1)}`}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="contact-telegram"
        className="flex items-center gap-2 py-1.5"
        style={{ textDecoration: "none" }}
      >
        <TelegramLogo className="w-5 h-5 shrink-0" />
        <span dir="ltr" style={row} className="text-xs">
          {CONTACT_TELEGRAM_ID}
        </span>
      </a>
    </div>
  );
}

// ---------- Curriculum data (basic-to-intermediate) ----------
const CURRICULUM_BASIC = [
  { n: 1, t: tr("تئوری و مفهوم گارد") },
  { n: 2, t: tr("ایستادن در گارد") },
  { n: 3, t: tr("استقرار پاها") },
  { n: 4, t: tr("استقرار دست‌ها و گارد پایه") },
  { n: 5, t: tr("گارد پیکابو") },
  { n: 6, t: tr("گارد فیلی شل") },
  { n: 7, t: tr("نکته‌های گارد") },
  { n: 8, t: tr("چرخش شانه‌ها") },
  { n: 9, t: tr("ثبات سر") },
  { n: 10, t: tr("فرمان بدن") },
  { n: 11, t: tr("ستون‌گیری در گارد") },
  { n: 12, t: tr("حرکت پایه در گارد") },
  { n: 13, t: tr("چرخش شانه در جابجایی") },
  { n: 14, t: tr("دفاع شانه") },
  { n: 15, t: tr("حفظ ستون گارد در جابجایی") },
  { n: 16, t: tr("ستون‌گیری و انقباض دفاعی") },
  { n: 17, t: tr("مفهوم جابجایی و تغییر در گاردها") },
  { n: 18, t: tr("توضیحات تکمیلی تمرینات") },
  { n: 19, t: tr("جابجایی به جلو") },
  { n: 20, t: tr("جابجایی به عقب") },
  { n: 21, t: tr("جابجایی به چپ") },
  { n: 22, t: tr("جابجایی به راست") },
  { n: 23, t: tr("جابجایی جلو و عقب") },
  { n: 24, t: tr("جابجایی جلو و چپ") },
  { n: 25, t: tr("جابجایی جلو و راست") },
  { n: 26, t: tr("جابجایی عقب به جلو") },
  { n: 27, t: tr("جابجایی عقب به چپ") },
  { n: 28, t: tr("جابجایی عقب به راست") },
  { n: 29, t: tr("جابجایی چپ به عقب و جلو") },
  { n: 30, t: tr("جابجایی راست به عقب و جلو") },
];

// ---------- Curriculum data (فصل دو - آموزش ضربات) ----------
const CURRICULUM_ADVANCED = [
  { n: 1, t: tr("توضیحات فصل") },
  { n: 2, t: tr("معرفی ضربات دست") },
  { n: 3, t: tr("ضربه جب") },
  { n: 4, t: tr("ضربه کراس") },
  { n: 5, t: tr("هوک جب") },
  { n: 6, t: tr("هوک کراس") },
  { n: 7, t: tr("آپرکات جب") },
  { n: 8, t: tr("آپرکات کراس") },
  { n: 9, t: tr("ضربات در جابجایی، جلو، عقب") },
  { n: 10, t: tr("ضربات در جابجایی چپ، راست") },
  { n: 11, t: tr("مفهوم شوک ضربات") },
  { n: 12, t: tr("اجرای شوک ضربات") },
  { n: 13, t: tr("مفهوم اتصال، برگشت ضربات") },
  { n: 14, t: tr("اجرای اتصال ضربات") },
  { n: 15, t: tr("انتقال وزن بدن") },
  { n: 16, t: tr("اجرای شوک و انتقال قدرت") },
  { n: 17, t: tr("ضربات زیگزاگی") },
  { n: 18, t: tr("تکنیک زوج و فرد") },
  { n: 19, t: tr("اجرای تکنیک زوج و فرد") },
  { n: 20, t: tr("تمرین (ترکیب زنی ثابت)") },
  { n: 21, t: tr("تمرین (ترکیب زنی ثابت)") },
  { n: 22, t: tr("تمرین (ترکیب زنی ثابت)") },
  { n: 23, t: tr("تمرین (ترکیب زنی ثابت)") },
  { n: 24, t: tr("تمرین (ترکیب زنی ثابت)") },
  { n: 25, t: tr("تمرین (ترکیب زنی در جابجایی)") },
  { n: 26, t: tr("تمرین (ترکیب زنی در جابجایی)") },
  { n: 27, t: tr("تمرین (ترکیب زنی در جابجایی)") },
  { n: 28, t: tr("تمرین (ترکیب زنی در جابجایی)") },
  { n: 29, t: tr("تمرین (ترکیب زنی در جابجایی)") },
  { n: 30, t: tr("تمرین (ترکیب زنی در جابجایی)") },
];

// ---------- Curriculum data (فصل سه - آموزش جابجایی) ----------
const CURRICULUM_EXTRA = [
  { n: 1, t: tr("توضیحات فصل") },
  { n: 2, t: tr("توضیح جابجایی پایین تنه") },
  { n: 3, t: tr("جابجایی خطی") },
  { n: 4, t: tr("جابجایی پرگاری") },
  { n: 5, t: tr("فوتورک") },
  { n: 6, t: tr("تغییر گارد") },
  { n: 7, t: tr("گردش دورانی") },
  { n: 8, t: tr("تلفیق جابجایی‌ها") },
  { n: 9, t: tr("تلفیق جابجایی‌ها") },
  { n: 10, t: tr("جابجایی‌های بالاتنه") },
  { n: 11, t: tr("اسلیپ") },
  { n: 12, t: tr("پول بک") },
  { n: 13, t: tr("روول کردن") },
  { n: 14, t: tr("تمرین (اسلیپ)") },
  { n: 15, t: tr("تمرین (روول کردن)") },
  { n: 16, t: tr("تمرین (پول بک)") },
  { n: 17, t: tr("تمرین (اسلیپ + روول)") },
  { n: 18, t: tr("تمرین (پول بک + اسلیپ + روول)") },
  { n: 19, t: tr("تمرین (جابجایی‌های پایین تنه)") },
  { n: 20, t: tr("تمرین (جابجایی‌های پایین تنه)") },
  { n: 21, t: tr("تمرین (جابجایی‌های پایین تنه)") },
  { n: 22, t: tr("تمرین (جابجایی‌های پایین تنه)") },
  { n: 23, t: tr("تمرین (جابجایی‌های پایین تنه)") },
  { n: 24, t: tr("تمرین (جابجایی‌های پایین تنه)") },
  { n: 25, t: tr("تمرین (اسلیپ + پول بک)") },
  { n: 26, t: tr("تمرین (اسلیپ روول)") },
  { n: 27, t: tr("تمرین (جابجایی‌های بالاتنه)") },
  { n: 28, t: tr("تمرین (جابجایی‌های بالاتنه)") },
  { n: 29, t: tr("تمرین (جابجایی‌های بالاتنه)") },
  { n: 30, t: tr("تمرین (جابجایی‌های بالاتنه)") },
];

// ---------- Curriculum data (فصل دوم - سه فصل جدید، در انتظار عنوان و محتوا) ----------
const CURRICULUM_FIGHT = Array.from({ length: 30 }, (_, i) => ({
  n: i + 1,
  t: tr("در انتظار محتوا"),
}));

const CURRICULUM_PARTNER = Array.from({ length: 30 }, (_, i) => ({
  n: i + 1,
  t: tr("در انتظار محتوا"),
}));

const CURRICULUM_FOCUS = Array.from({ length: 30 }, (_, i) => ({
  n: i + 1,
  t: tr("در انتظار محتوا"),
}));

const HIGHLIGHT_YELLOW = new Set([30]);

// عنوان پیش‌فرض فصل‌ها (اگه ادمین از توی اپ عوضش نکرده باشه همین‌ها نشون داده می‌شن)
// برچسب‌های تصویری فصل‌های دوره A (به‌جای اسم متنی زیر پوستر)
const CHAPTER_LABEL_IMG = { basic: "assets/ch-label-basic.webp", advanced: "assets/ch-label-punch.webp", extra: "assets/ch-label-footwork.webp" };
const DEFAULT_CHAPTER_TITLES = {
  basic: tr("آموزش پایه گارد"),
  advanced: tr("آموزش ضربات"),
  extra: tr("آموزش جابجایی"),
  fight: tr("تکنیک‌های تخصصی بوکس"),
  fightb: tr("تکنیک‌های تخصصی بوکس ۲"),
  partner: tr("اسپارینگ / تمرین مبارزه"),
  focus: tr("قالب استایل / مبارزه"),
};

// متن و لینک دعوت از دوستان - وقتی لینک واقعی اپ (کافه‌بازار، صفحه‌ی دانلود مستقیم و ...) رو آماده کردی، همینجا جایگزینش کن
const INVITE_SHARE_TITLE = tr("آموزش بوکس حرفه‌ای");
const INVITE_SHARE_TEXT_ANDROID = tr("🥇اولین اپلیکیشن آموزش بوکس حرفه ای 🥇\nحتما امتحانش کن 🌹");
const WEB_APP_URL = "https://naseri-group-iran.ir/app/";
const INVITE_SHARE_WEB_TEXT = tr("🥇اولین اپلیکیشن آموزش بوکس حرفه ای 🥇\nنسخه وب / iOS (آیفون): لینک رو توی Safari باز کن و Add to Home Screen بزن 🌹");
const INVITE_SHARE_URL_ANDROID = "http://cafebazaar.ir/app/?id=ir.naseri.boxingapp&ref=share";

function PlayIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}
function PauseIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}
function MuteIcon({ className, muted }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      {muted ? (
        <path d="M16 9l5 6M21 9l-5 6" />
      ) : (
        <path d="M16.5 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14" />
      )}
    </svg>
  );
}
function ExpandIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}
function UploadCloudIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 18a4 4 0 0 1-1-7.9A5 5 0 0 1 16 8a4 4 0 0 1 1 7.9" />
      <path d="M12 12v7M9 15l3-3 3 3" />
    </svg>
  );
}

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

// ---------- Professional Video Player ----------
const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];
const SEEK_STEP_SECONDS = 10;
const CONTROLS_HIDE_MS = 3000;
const DOUBLE_TAP_MS = 280;

// عکس پیش‌نمایش هر ویدیو (یه فریم از خود ویدیو) - بعد از یه‌بار ساخته شدن توی همین نشست نگه داشته می‌شه
const videoPosterCache = new Map();
const POSTER_MAX_WIDTH = 640;

// یه فریم از ویدیو رو با یه عنصر <video> مخفی می‌گیره و به‌صورت عکس برمی‌گردونه.
// اگه سرور اجازه‌ی CORS نده یا هر مشکلی پیش بیاد، null برمی‌گردونه و پلیر مثل قبل کار می‌کنه.
const POSTER_PROBE_TIMEOUT_MS = 4000;

// روی گوشی‌های کم‌رم (۲ گیگ یا کمتر) عکس پیش‌نمایش گرفته نمی‌شه تا فشاری روی حافظه و دیکودر ویدیو نیاد
function shouldCapturePoster() {
  const memory = typeof navigator !== "undefined" ? navigator.deviceMemory : undefined;
  return !(memory && memory <= 2);
}

function captureVideoPoster(src, isCancelled, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const probe = document.createElement("video");
    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      probe.onloadedmetadata = null;
      probe.onseeked = null;
      probe.onerror = null;
      probe.removeAttribute("src");
      try {
        probe.load();
      } catch {
        // مهم نیست
      }
      resolve(value);
    };
    timer = setTimeout(() => finish(null), timeoutMs);
    probe.crossOrigin = "anonymous";
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (isCancelled?.()) return finish(null);
      const target = Math.min(1, Math.max(0.05, (probe.duration || 1) * 0.1));
      try {
        probe.currentTime = target;
      } catch {
        finish(null);
      }
    };
    probe.onseeked = () => {
      try {
        const w = probe.videoWidth;
        const h = probe.videoHeight;
        if (!w || !h) return finish(null);
        const scale = Math.min(1, POSTER_MAX_WIDTH / w);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        canvas.getContext("2d").drawImage(probe, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.72));
      } catch {
        // کنوس به‌خاطر CORS قفل شد
        finish(null);
      }
    };
    probe.onerror = () => finish(null);
    probe.src = src;
  });
}

function SkipIcon({ className, forward }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {forward ? (
        <>
          <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
          <path d="M21 3v5h-5" />
        </>
      ) : (
        <>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </>
      )}
      <text x="12" y="15.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="currentColor" stroke="none" fontFamily="Vazirmatn, sans-serif">
        10
      </text>
    </svg>
  );
}

function ReplayIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function ShrinkIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
    </svg>
  );
}

function VideoPlayer({ src, onComplete, onTick, storageScope, subKey, subVersion, local }) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const barRef = useRef(null);
  const tapTimerRef = useRef(null);
  const flashTimerRef = useRef(null);
  const noteTimerRef = useRef(null);
  const lastTapRef = useRef(0);
  const draggingRef = useRef(false);
  const lastTimeRef = useRef(0);
  const lastSavedRef = useRef(0);
  const endedRef = useRef(false);
  const pendingSeekRef = useRef(0);
  const speedRef = useRef(1);
  const playIntentRef = useRef(false); // کاربر قبل از آماده شدن ویدیو دکمه‌ی پخش رو زده

  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [subLangs, setSubLangs] = useState([]); // زبان‌های زیرنویسِ موجود برای این ویدیو
  const [subPref, setSubPref] = useState("auto"); // "auto" (زبان اپ) | "off" | کد زبان
  const [subCues, setSubCues] = useState([]);
  const [subMenuOpen, setSubMenuOpen] = useState(false);
  const [subHint, setSubHint] = useState(false); // «زیرنویس موجوده» وقتی زیرنویس هست ولی روشن نیست
  const [showControls, setShowControls] = useState(true);
  const [interactionTick, setInteractionTick] = useState(0);
  const [dragRatio, setDragRatio] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  useBackStep(isFullscreen, () => toggleFullscreen());
  useBackStep(speedMenuOpen || subMenuOpen, () => { setSpeedMenuOpen(false); setSubMenuOpen(false); });
  const [flash, setFlash] = useState(null); // { side: "back" | "fwd", total }
  const [resumeNote, setResumeNote] = useState("");
  const [poster, setPoster] = useState(() => videoPosterCache.get(src) || null);
  // ویدیوی اصلی فقط بعد از تموم شدن (و آزاد شدن) ویدیوی مخفیِ عکس پیش‌نمایش لود می‌شه؛ یعنی هیچ‌وقت دو دیکودر همزمان باز نیست
  const [mediaReady, setMediaReady] = useState(() => videoPosterCache.has(src) || !shouldCapturePoster());

  // رفرنس‌هایی که داخل تایمرها (closure قدیمی) هم مقدار تازه رو نشون بدن
  const playingRef = useRef(false);
  const showControlsRef = useRef(true);
  const speedMenuOpenRef = useRef(false);
  playingRef.current = playing;
  showControlsRef.current = showControls;
  speedMenuOpenRef.current = speedMenuOpen;

  // زبانِ زیرنویسِ فعال: «خودکار» یعنی زبان اپ (برای فارسی، چون صدای ویدیو فارسیه، پیش‌فرض خاموشه)
  const activeSubLang =
    subPref === "off"
      ? null
      : subPref === "auto"
        ? APP_LANG !== "fa" && subLangs.includes(APP_LANG)
          ? APP_LANG
          : null
        : subLangs.includes(subPref)
          ? subPref
          : null;

  useEffect(() => {
    AppStorage.get("video-sub").then((v) => {
      if (v === "off" || v === "auto" || SUB_LANG_CODE_RE.test(String(v))) setSubPref(v);
    });
  }, []);

  useEffect(() => {
    let alive = true;
    setSubLangs([]);
    apiFetchSubLangs(subKey).then((l) => alive && setSubLangs(l));
    return () => {
      alive = false;
    };
  }, [subKey, subVersion]);

  useEffect(() => {
    let alive = true;
    setSubCues([]);
    if (!activeSubLang) return undefined;
    apiFetchSubText(subKey, activeSubLang).then((t) => alive && setSubCues(parseSrt(t)));
    return () => {
      alive = false;
    };
  }, [subKey, activeSubLang, subVersion]);

  // اگه برای این ویدیو زیرنویس هست ولی الان روشن نیست (مثلاً اپ فارسیه)، چند ثانیه یادآوری می‌کنیم که دکمه‌ی CC هست
  useEffect(() => {
    if (subLangs.length === 0 || activeSubLang || subPref === "off") return undefined;
    setSubHint(true);
    const timer = setTimeout(() => setSubHint(false), 5000);
    return () => clearTimeout(timer);
  }, [subLangs, subPref, activeSubLang]);

  const currentCue = activeSubLang ? subCues.find((c) => current >= c.start && current <= c.end) : null;

  const posKey = storageScope ? accountKey(storageScope, `video-pos:${src}`) : `video-pos:${src}`;

  const netState = useConnectivity();
  const prevNetStateRef = useRef(netState);
  const [slowBuffer, setSlowBuffer] = useState(false);

  const revealControls = () => {
    setShowControls(true);
    setInteractionTick((t) => t + 1);
  };

  // وقتی منبع ویدیو عوض شد (جلسه‌ی دیگه)، همه‌چیز از اول
  useEffect(() => {
    setPlaying(false);
    setEnded(false);
    setCurrent(0);
    setDuration(0);
    setBufferedPct(0);
    setBuffering(false);
    setError(false);
    setShowControls(true);
    setSpeedMenuOpen(false);
    setSubMenuOpen(false);
    setDragRatio(null);
    setResumeNote("");
    endedRef.current = false;
    lastTimeRef.current = 0;
    lastSavedRef.current = 0;
    pendingSeekRef.current = 0;
    // موقع خروج از جلسه (یا عوض شدن ویدیو)، آخرین نقطه‌ی تماشا رو ذخیره می‌کنیم
    return () => {
      const t = Math.floor(lastTimeRef.current);
      if (!endedRef.current && t >= 5) AppStorage.set(posKey, String(t));
    };
  }, [src]);

  // عکس پیش‌نمایش: قبل از پخش، یه فریم از خود ویدیو نشون داده می‌شه (به‌جای صفحه‌ی خالی)
  useEffect(() => {
    const cached = videoPosterCache.get(src);
    setPoster(cached || null);
    if (cached || !shouldCapturePoster()) {
      setMediaReady(true);
      return;
    }
    setMediaReady(false);
    playIntentRef.current = false;
    let cancelled = false;
    captureVideoPoster(src, () => cancelled, POSTER_PROBE_TIMEOUT_MS).then((url) => {
      if (cancelled) return;
      if (url) {
        videoPosterCache.set(src, url);
        setPoster(url);
      }
      setMediaReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  // اگه کاربر قبل از آماده شدن ویدیو «پخش» رو زده بود، حالا شروع می‌شه
  useEffect(() => {
    if (mediaReady && playIntentRef.current) {
      playIntentRef.current = false;
      videoRef.current?.play()?.catch?.(() => {});
    }
  }, [mediaReady]);

  // سرعت پخش انتخاب‌شده‌ی قبلی (مثلاً ۰.۷۵ برای دیدن آهسته‌ی تکنیک) بین جلسات یادش می‌مونه
  const applySpeed = (value) => {
    speedRef.current = value;
    setSpeed(value);
    const v = videoRef.current;
    if (v) {
      v.defaultPlaybackRate = value;
      v.playbackRate = value;
    }
  };

  useEffect(() => {
    AppStorage.get("video-speed").then((stored) => {
      const n = Number(stored);
      if (PLAYBACK_SPEEDS.includes(n)) applySpeed(n);
    });
  }, []);

  // هر ثانیه‌ای که ویدیو واقعاً در حال پخشه، به تایم تمرین اضافه می‌شه
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => onTick?.(), 1000);
    return () => clearInterval(id);
  }, [playing]);

  // کنترل‌ها وقتی ویدیو در حال پخشه و کاربر کاری نمی‌کنه، بعد از چند ثانیه خودکار مخفی می‌شن
  useEffect(() => {
    if (!showControls || !playing || speedMenuOpen || dragRatio !== null) return;
    const id = setTimeout(() => setShowControls(false), CONTROLS_HIDE_MS);
    return () => clearTimeout(id);
  }, [showControls, playing, speedMenuOpen, dragRatio, interactionTick]);

  // وقتی اپ می‌ره پس‌زمینه، ویدیو متوقف می‌شه
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) videoRef.current?.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // وضعیت تمام‌صفحه + قفل افقی (اگه گوشی/وب‌ویو اجازه بده)
  useEffect(() => {
    const onChange = () => {
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(active);
      if (!active) {
        try {
          screen.orientation?.unlock?.();
        } catch {
          // مهم نیست
        }
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(tapTimerRef.current);
      clearTimeout(flashTimerRef.current);
      clearTimeout(noteTimerRef.current);
    };
  }, []);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    // هنوز منتظر آماده شدن ویدیو هستیم (عکس پیش‌نمایش در حال ساخته شدنه)؛ پخش به‌محض آماده شدن شروع می‌شه
    if (!mediaReady) {
      playIntentRef.current = true;
      return;
    }
    if (v.ended) v.currentTime = 0;
    if (v.paused || v.ended) {
      v.play()?.catch?.(() => {});
    } else {
      v.pause();
    }
  };

  const showSkipFlash = (side, seconds) => {
    setFlash((f) => ({ side, total: f && f.side === side ? f.total + seconds : seconds }));
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlash(null), 700);
  };

  const skip = (delta) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + delta), v.duration);
    lastTimeRef.current = v.currentTime;
    setCurrent(v.currentTime);
    showSkipFlash(delta < 0 ? "back" : "fwd", Math.abs(delta));
  };

  // لمس روی خود ویدیو: یک‌بار = نمایش/مخفی کنترل‌ها (یا پخش اگه متوقفه)، دوبار سریع = جلو/عقب یا پخش/توقف
  const handleSurfaceTap = (e) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width;
    const now = Date.now();

    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      clearTimeout(tapTimerRef.current);
      if (x < 0.35) skip(-SEEK_STEP_SECONDS);
      else if (x > 0.65) skip(SEEK_STEP_SECONDS);
      else togglePlay();
      return;
    }

    lastTapRef.current = now;
    clearTimeout(tapTimerRef.current);
    tapTimerRef.current = setTimeout(() => {
      if (speedMenuOpenRef.current) {
        setSpeedMenuOpen(false);
        return;
      }
      if (!playingRef.current) {
        togglePlay();
        return;
      }
      if (showControlsRef.current) setShowControls(false);
      else revealControls();
    }, DOUBLE_TAP_MS);
  };

  const updateBuffered = () => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const t = v.currentTime;
    let end = 0;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= t + 0.5 && v.buffered.end(i) >= t) end = v.buffered.end(i);
    }
    setBufferedPct((end / v.duration) * 100);
  };

  const persistPosition = () => {
    const t = Math.floor(lastTimeRef.current);
    if (t < 5) return;
    lastSavedRef.current = t;
    AppStorage.set(posKey, String(t));
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    lastTimeRef.current = v.currentTime;
    if (!draggingRef.current) setCurrent(v.currentTime);
    updateBuffered();
    if (Math.abs(v.currentTime - lastSavedRef.current) >= 5) persistPosition();
  };

  const onLoadedMeta = async () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration);
    v.defaultPlaybackRate = speedRef.current;
    v.playbackRate = speedRef.current;

    // بعد از خطا و «تلاش مجدد»: از همون نقطه‌ای که بودیم ادامه بده
    if (pendingSeekRef.current > 0) {
      v.currentTime = pendingSeekRef.current;
      pendingSeekRef.current = 0;
      return;
    }
    // ادامه از جایی که دفعه‌ی قبل ول کرده بود
    const stored = Number(await AppStorage.get(posKey));
    if (stored > 5 && v.duration && stored < v.duration - 5 && v.currentTime < 1) {
      v.currentTime = stored;
      setCurrent(stored);
      setResumeNote(tr("ادامه از {time}", { time: formatTime(stored) }));
      clearTimeout(noteTimerRef.current);
      noteTimerRef.current = setTimeout(() => setResumeNote(""), 3000);
    }
  };

  const handleRetry = () => {
    const v = videoRef.current;
    if (!v) return;
    pendingSeekRef.current = lastTimeRef.current;
    setError(false);
    setBuffering(true);
    v.load();
    v.play()?.catch?.(() => {});
  };

  // اگه ویدیو به‌خاطر قطعی اینترنت خطا داده بود، با برگشتن اینترنت خودکار دوباره تلاش می‌کنه
  useEffect(() => {
    const was = prevNetStateRef.current;
    prevNetStateRef.current = netState;
    if (error && was !== "ok" && netState === "ok") {
      const id = setTimeout(handleRetry, 500);
      return () => clearTimeout(id);
    }
  }, [netState]);

  // اگه بافر شدن بیشتر از چند ثانیه طول بکشه، یعنی اینترنت ضعیفه
  useEffect(() => {
    if (!buffering) {
      setSlowBuffer(false);
      return;
    }
    const id = setTimeout(() => {
      setSlowBuffer(true);
      pingServer();
    }, 6000);
    return () => clearTimeout(id);
  }, [buffering]);

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    revealControls();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    revealControls();
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const request = el.requestFullscreen || el.webkitRequestFullscreen;
        if (!request) return;
        await request.call(el);
        try {
          await screen.orientation?.lock?.("landscape");
        } catch {
          // قفل افقی روی همه‌ی دستگاه‌ها پشتیبانی نمی‌شه - مشکلی نیست
        }
      }
    } catch {
      // مرورگر/وب‌ویو اجازه‌ی تمام‌صفحه نداد
    }
  };

  // ---- نوار پیشرفت: کشیدن با انگشت ----
  const ratioFromPointer = (e) => {
    const rect = barRef.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  };
  const onBarPointerDown = (e) => {
    if (!duration) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    draggingRef.current = true;
    setDragRatio(ratioFromPointer(e));
    revealControls();
  };
  const onBarPointerMove = (e) => {
    if (draggingRef.current) setDragRatio(ratioFromPointer(e));
  };
  const finishBarDrag = (e, commit) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const v = videoRef.current;
    if (commit && v && v.duration) {
      const target = ratioFromPointer(e) * v.duration;
      v.currentTime = target;
      lastTimeRef.current = target;
      setCurrent(target);
    }
    setDragRatio(null);
    revealControls();
  };

  const progressPct = dragRatio !== null ? dragRatio * 100 : duration ? (current / duration) * 100 : 0;
  const displayTime = dragRatio !== null ? dragRatio * duration : current;
  const controlsVisible = showControls || !playing || error;
  const uiPointer = controlsVisible ? "auto" : "none";
  const roundBtn = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "9999px",
    background: "rgba(11,11,13,0.55)",
    border: "1px solid rgba(243,238,230,0.18)",
    color: "#F3EEE6",
  };

  return (
    <div
      ref={containerRef}
      data-fast-tap="true"
      dir="ltr"
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        background: "#000",
        aspectRatio: "16 / 9",
        borderRadius: isFullscreen ? 0 : "12px",
        touchAction: "manipulation",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <style>{`
        @keyframes vpSpin { to { transform: rotate(360deg); } }
        @keyframes vpFlash { 0% { opacity: 0; transform: scale(0.9); } 15% { opacity: 1; transform: scale(1); } 100% { opacity: 0.9; } }
      `}</style>

      <video
        ref={videoRef}
        src={mediaReady ? `${src}#t=0.1` : undefined}
        poster={poster || undefined}
        preload="metadata"
        controlsList="nodownload noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        onTimeUpdate={onTimeUpdate}
        onProgress={updateBuffered}
        onLoadedMetadata={onLoadedMeta}
        onPlay={() => {
          setPlaying(true);
          setEnded(false);
          endedRef.current = false;
        }}
        onPause={() => {
          setPlaying(false);
          persistPosition();
        }}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onSeeking={() => setBuffering(true)}
        onSeeked={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onError={() => {
          setBuffering(false);
          setPlaying(false);
          setError(true);
          pingServer(); // ببین خطا از قطعی اینترنته یا نه
        }}
        onEnded={() => {
          setPlaying(false);
          setEnded(true);
          endedRef.current = true;
          AppStorage.remove(posKey);
          lastSavedRef.current = 0;
          onComplete?.();
        }}
        onContextMenu={(e) => e.preventDefault()}
        controlsList="nodownload noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        playsInline
      />

      {/* لایه‌ی لمس روی ویدیو: تپ ساده / دوتپ برای جلو و عقب */}
      <div
        onClick={handleSurfaceTap}
        style={{ position: "absolute", inset: 0 }}
      />

      {/* زیرنویس */}
      {currentCue && !error && (
        <div
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: controlsVisible ? 58 : 12,
            transition: "bottom 200ms",
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <span
            dir={subLangIsRtl(activeSubLang) ? "rtl" : "ltr"}
            style={{
              fontFamily: subLangIsRtl(activeSubLang) ? "Vazirmatn, sans-serif" : "system-ui, sans-serif",
              fontSize: isFullscreen ? 18 : 13,
              lineHeight: 1.6,
              color: "#fff",
              background: "rgba(0,0,0,0.7)",
              borderRadius: 6,
              padding: "2px 10px",
              textAlign: "center",
              whiteSpace: "pre-line",
              maxWidth: "100%",
              textShadow: "0 1px 2px rgba(0,0,0,0.9)",
            }}
          >
            {currentCue.text}
          </span>
        </div>
      )}

      {/* گوشه‌های طناب رینگ، مثل بقیه‌ی اپ */}
      <div style={{ position: "absolute", top: 8, right: 8, width: 14, height: 14, borderTop: "2px solid #D91E2B", borderRight: "2px solid #D91E2B", pointerEvents: "none" }} />
      <div style={{ position: "absolute", bottom: 8, left: 8, width: 14, height: 14, borderBottom: "2px solid #F3EEE6", borderLeft: "2px solid #F3EEE6", pointerEvents: "none" }} />

      {/* بازخورد دوتپ: ۱۰ ثانیه جلو/عقب */}
      {flash && (
        <div
          key={flash.total + flash.side}
          style={{
            position: "absolute",
            top: "50%",
            [flash.side === "back" ? "left" : "right"]: "10%",
            transform: "translateY(-50%)",
            pointerEvents: "none",
            animation: "vpFlash 700ms ease-out both",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
            color: "#F3EEE6",
            textShadow: "0 1px 4px rgba(0,0,0,0.9)",
          }}
        >
          <SkipIcon forward={flash.side === "fwd"} className="w-8 h-8" />
          <span style={{ fontFamily: "Vazirmatn, sans-serif", fontSize: 11, fontWeight: 700 }}>
            {tr("{n} ثانیه", { n: flash.total.toLocaleString(NUM_LOCALE) })}
          </span>
        </div>
      )}

      {/* یادآوری زیرنویس */}
      {subHint && !resumeNote && !error && (
        <div
          style={{
            position: "absolute",
            top: 10,
            left: "50%",
            transform: "translateX(-50%)",
            pointerEvents: "none",
            background: "rgba(11,11,13,0.8)",
            border: "1px solid rgba(77,163,255,0.5)",
            borderRadius: 9999,
            padding: "4px 12px",
            fontFamily: "Vazirmatn, sans-serif",
            fontSize: 11,
            color: "#4DA3FF",
            whiteSpace: "nowrap",
          }}
        >
          {tr("زیرنویس موجوده؛ با دکمه‌ی CC روشنش کن")}
        </div>
      )}

      {/* پیام «ادامه از ...» */}
      {resumeNote && (
        <div
          style={{
            position: "absolute",
            top: 10,
            left: "50%",
            transform: "translateX(-50%)",
            pointerEvents: "none",
            background: "rgba(11,11,13,0.8)",
            border: "1px solid rgba(243,238,230,0.5)",
            borderRadius: 9999,
            padding: "4px 12px",
            fontFamily: "Vazirmatn, sans-serif",
            fontSize: 11,
            color: "#F3EEE6",
            whiteSpace: "nowrap",
          }}
        >
          {resumeNote}
        </div>
      )}

      {/* حالت خطا */}
      {error && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            background: "rgba(11,11,13,0.88)",
            textAlign: "center",
            padding: 16,
          }}
        >
          {netState !== "ok" && <WifiOffIcon className="w-7 h-7" style={{ color: "#D91E2B" }} />}
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 13 }}>
            {netState === "blocked"
              ? NETWORK_BLOCKED_MESSAGE
              : netState === "offline"
                ? NETWORK_OFFLINE_MESSAGE
                : netState === "weak"
                  ? tr("اینترنت ضعیف است")
                  : tr("پخش ویدیو با مشکل مواجه شد. دوباره امتحان کن.")}
          </span>
          {netState !== "blocked" && (
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 11 }}>{NETWORK_VPN_HINT}</span>
          )}
          {netState !== "ok" && (
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 11 }}>
              {tr("وقتی اتصال برقرار شد، پخش خودکار ادامه پیدا می‌کنه")}</span>
          )}
          <button
            onClick={handleRetry}
            style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6", fontSize: 12, fontWeight: 700, borderRadius: 8, padding: "8px 18px", marginTop: 4 }}
          >
            {tr("تلاش مجدد")}</button>
        </div>
      )}

      {/* اسپینر بافر + هشدار اینترنت */}
      {(buffering || !mediaReady) && !error && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, pointerEvents: "none" }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              border: "3px solid rgba(243,238,230,0.25)",
              borderTopColor: "#F3EEE6",
              animation: "vpSpin 0.8s linear infinite",
            }}
          />
          {!local && (netState === "offline" || netState === "blocked" || slowBuffer || netState === "weak") && (
            <span
              style={{
                fontFamily: "Vazirmatn, sans-serif",
                fontSize: 12,
                color: "#F3EEE6",
                background: "rgba(11,11,13,0.78)",
                border: `1px solid ${netState === "offline" ? "#D91E2B" : "#F3EEE6"}`,
                borderRadius: 9999,
                padding: "3px 12px",
              }}
            >
              {netState === "blocked" ? NETWORK_BLOCKED_MESSAGE : netState === "offline" ? NETWORK_OFFLINE_MESSAGE : tr("اینترنت ضعیف است")}
            </span>
          )}
        </div>
      )}

      {/* دکمه‌های وسط: ۱۰ ثانیه عقب / پخش و توقف / ۱۰ ثانیه جلو */}
      {!error && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 22,
            pointerEvents: "none",
            opacity: controlsVisible && !buffering ? 1 : 0,
            transition: "opacity 200ms",
          }}
        >
          <button
            onClick={() => {
              skip(-SEEK_STEP_SECONDS);
              revealControls();
            }}
            aria-label={tr("۱۰ ثانیه عقب")}
            style={{ ...roundBtn, width: 40, height: 40, pointerEvents: uiPointer }}
          >
            <SkipIcon className="w-6 h-6" />
          </button>
          <button
            onClick={() => {
              togglePlay();
              revealControls();
            }}
            aria-label={playing ? tr("توقف") : tr("پخش")}
            style={{
              width: 58,
              height: 58,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "9999px",
              background: "rgba(217,30,43,0.92)",
              boxShadow: "0 0 20px rgba(217,30,43,0.55)",
              color: "#F3EEE6",
              pointerEvents: uiPointer,
            }}
          >
            {ended ? (
              <ReplayIcon className="w-6 h-6" style={{ color: "#F3EEE6" }} />
            ) : playing ? (
              <PauseIcon className="w-6 h-6" style={{ color: "#F3EEE6" }} />
            ) : (
              <PlayIcon className="w-6 h-6" style={{ color: "#F3EEE6", marginRight: "-2px" }} />
            )}
          </button>
          <button
            onClick={() => {
              skip(SEEK_STEP_SECONDS);
              revealControls();
            }}
            aria-label={tr("۱۰ ثانیه جلو")}
            style={{ ...roundBtn, width: 40, height: 40, pointerEvents: uiPointer }}
          >
            <SkipIcon forward className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* منوی زیرنویس */}
      {subMenuOpen && controlsVisible && subLangs.length > 0 && (
        <div
          style={{
            position: "absolute",
            right: 52,
            bottom: 52,
            display: "flex",
            flexDirection: "column",
            background: "rgba(23,22,26,0.96)",
            border: "1px solid #2a292e",
            borderRadius: 10,
            overflow: "hidden",
            zIndex: 3,
            minWidth: 110,
          }}
        >
          {[{ code: "off", label: tr("خاموش") }, ...subLangs.map((c) => ({ code: c, label: subLangName(c) }))].map((o) => {
            const selected = o.code === "off" ? subPref === "off" || !activeSubLang : activeSubLang === o.code;
            return (
              <button
                key={o.code}
                onClick={() => {
                  setSubPref(o.code);
                  AppStorage.set("video-sub", o.code);
                  setSubMenuOpen(false);
                  revealControls();
                }}
                style={{
                  fontFamily: "Vazirmatn, sans-serif",
                  fontSize: 12,
                  padding: "6px 16px",
                  color: selected ? "#F3EEE6" : "#DAD6CE",
                  fontWeight: selected ? 700 : 400,
                  background: selected ? "rgba(243,238,230,0.12)" : "transparent",
                  textAlign: "center",
                }}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      )}

      {/* منوی سرعت پخش */}
      {speedMenuOpen && controlsVisible && (
        <div
          style={{
            position: "absolute",
            right: 10,
            bottom: 52,
            display: "flex",
            flexDirection: "column",
            background: "rgba(23,22,26,0.96)",
            border: "1px solid #2a292e",
            borderRadius: 10,
            overflow: "hidden",
            zIndex: 2,
          }}
        >
          {PLAYBACK_SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => {
                applySpeed(s);
                AppStorage.set("video-speed", String(s));
                setSpeedMenuOpen(false);
                revealControls();
              }}
              style={{
                fontFamily: "Vazirmatn, sans-serif",
                fontSize: 12,
                padding: "5px 18px",
                color: s === speed ? "#F3EEE6" : "#DAD6CE",
                fontWeight: s === speed ? 700 : 400,
                background: s === speed ? "rgba(243,238,230,0.12)" : "transparent",
                textAlign: "center",
              }}
            >
              {s}x
            </button>
          ))}
        </div>
      )}

      {/* نوار پایین: پیشرفت + زمان + صدا + سرعت + تمام‌صفحه */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          padding: "22px 12px 6px",
          background: "linear-gradient(to top, rgba(0,0,0,0.88), transparent)",
          opacity: controlsVisible ? 1 : 0,
          transition: "opacity 200ms",
          pointerEvents: "none",
        }}
      >
        <div
          ref={barRef}
          onPointerDown={onBarPointerDown}
          onPointerMove={onBarPointerMove}
          onPointerUp={(e) => finishBarDrag(e, true)}
          onPointerCancel={(e) => finishBarDrag(e, false)}
          style={{ height: 24, display: "flex", alignItems: "center", cursor: "pointer", touchAction: "none", pointerEvents: uiPointer, position: "relative" }}
        >
          <div
            style={{
              position: "relative",
              width: "100%",
              height: dragRatio !== null ? 6 : 4,
              borderRadius: 9999,
              background: "#5F6063",
              transition: "height 120ms",
            }}
          >
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${bufferedPct}%`, borderRadius: 9999, background: "rgba(255,255,255,0.35)" }} />
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${progressPct}%`, borderRadius: 9999, background: "linear-gradient(90deg,#1FA855,#3DE08A)" }} />
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: `${progressPct}%`,
                width: dragRatio !== null ? 16 : 12,
                height: dragRatio !== null ? 16 : 12,
                borderRadius: "50%",
                background: "#F3EEE6",
                boxShadow: "0 0 8px rgba(243,238,230,0.7)",
                transform: "translate(-50%,-50%)",
                transition: "width 120ms, height 120ms",
              }}
            />
            {dragRatio !== null && (
              <div
                style={{
                  position: "absolute",
                  bottom: 18,
                  left: `${Math.min(92, Math.max(8, progressPct))}%`,
                  transform: "translateX(-50%)",
                  background: "rgba(11,11,13,0.92)",
                  border: "1px solid #F3EEE6",
                  borderRadius: 6,
                  padding: "2px 7px",
                  fontFamily: "Vazirmatn, sans-serif",
                  fontSize: 11,
                  color: "#F3EEE6",
                  whiteSpace: "nowrap",
                }}
              >
                {formatTime(displayTime)}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: uiPointer }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button onClick={toggleMute} aria-label={muted ? tr("پخش صدا") : tr("بی‌صدا")} style={{ padding: 4, color: "#F3EEE6" }}>
              <MuteIcon className="w-5 h-5" muted={muted} style={{ color: "#F3EEE6" }} />
            </button>
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: 11 }}>
              {formatTime(displayTime)} / {formatTime(duration)}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {subLangs.length > 0 && (
              <button
                onClick={() => {
                  setSubMenuOpen((o) => !o);
                  setSpeedMenuOpen(false);
                  revealControls();
                }}
                aria-label={tr("زیرنویس")}
                style={{ padding: 4, color: activeSubLang ? "#F3EEE6" : "#F3EEE6" }}
              >
                <CcIcon className="w-5 h-5" style={{ color: activeSubLang ? "#F3EEE6" : "#F3EEE6" }} />
              </button>
            )}
            <button
              onClick={() => {
                setSpeedMenuOpen((o) => !o);
                setSubMenuOpen(false);
                revealControls();
              }}
              aria-label={tr("سرعت پخش")}
              style={{
                fontFamily: "Vazirmatn, sans-serif",
                fontSize: 12,
                fontWeight: 700,
                color: speed === 1 ? "#F3EEE6" : "#F3EEE6",
                border: `1px solid ${speed === 1 ? "rgba(243,238,230,0.35)" : "#F3EEE6"}`,
                borderRadius: 6,
                padding: "2px 8px",
              }}
            >
              {speed}x
            </button>
            <button onClick={toggleFullscreen} aria-label={tr("تمام‌صفحه")} style={{ padding: 4, color: "#F3EEE6" }}>
              {isFullscreen ? (
                <ShrinkIcon className="w-5 h-5" style={{ color: "#F3EEE6" }} />
              ) : (
                <ExpandIcon className="w-5 h-5" style={{ color: "#F3EEE6" }} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Screen: Lesson detail with video ----------
// جلوی اسکرین‌شات و ضبط صفحه رو با فلگ امنیتی اندروید می‌گیره - فقط وقتی از این استفاده کن که واقعاً لازمه
function setScreenCaptureBlocked(blocked) {
  const PS = window.Capacitor?.Plugins?.PrivacyScreen;
  if (!PS) return;
  if (blocked) PS.enable?.().catch(() => {});
  else PS.disable?.().catch(() => {});
}

// محافظت فقط وقتی ویدیو روی صفحه‌ست (شمارنده، تا چند ویدیو همدیگه رو خاموش نکنن)
let secureHolders = 0;
function useScreenSecure(active) {
  useEffect(() => {
    if (!active) return undefined;
    if (secureHolders++ === 0) setScreenCaptureBlocked(true);
    return () => { if (--secureHolders === 0) setScreenCaptureBlocked(false); };
  }, [active]);
}

function LessonScreen({ item, videoSrc, curriculumKey, isAdmin, authToken, accountId, videosStatus, onRetryVideos, onUploaded, onRename, onComplete, onPracticeTick, onBack }) {
  const connectivityState = useConnectivity();
  const fileRef = useRef(null);
  const isHi = HIGHLIGHT_YELLOW.has(item.n);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  useBackStep(Boolean(editingTitle), () => setEditingTitle(false));
  const [titleDraft, setTitleDraft] = useState(item.t);
  const [savingTitle, setSavingTitle] = useState(false);
  const [subVersion, setSubVersion] = useState(0);
  const [adminSubLangs, setAdminSubLangs] = useState([]);
  const [subBusy, setSubBusy] = useState("");
  const subFileRef = useRef(null);
  const subTargetRef = useRef("en");
  const [extraLangChoice, setExtraLangChoice] = useState(""); // کد زبانِ انتخاب‌شده برای افزودن | "__custom"
  const [customLangCode, setCustomLangCode] = useState("");
  const [registryLangs, setRegistryLangs] = useState([]); // زبان‌های اضافه‌ی سراسری (برای همه‌ی جلسه‌ها)
  const lessonSubKey = `${curriculumKey === "fightb" ? "fight" : curriculumKey}-${item.n}`;

  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    apiFetchSubLangs(lessonSubKey).then((l) => alive && setAdminSubLangs(l));
    apiFetchSubLanguages().then((l) => alive && setRegistryLangs(l));
    return () => {
      alive = false;
    };
  }, [isAdmin, lessonSubKey, subVersion]);

  const handleSubFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const lang = subTargetRef.current;
    setError("");
    setSubBusy(lang);
    try {
      await apiUploadSub(lessonSubKey, lang, file, authToken);
      setSubVersion((v) => v + 1);
    } catch (err) {
      setError(err.message || tr("آپلود زیرنویس با خطا مواجه شد"));
    } finally {
      setSubBusy("");
    }
  };

  const handleSubDelete = async (lang) => {
    setError("");
    setSubBusy(lang);
    try {
      await apiDeleteSub(lessonSubKey, lang, authToken);
      setSubVersion((v) => v + 1);
    } catch (err) {
      setError(err.message || tr("حذف زیرنویس با خطا مواجه شد"));
    } finally {
      setSubBusy("");
    }
  };

  // تا وقتی کاربر توی صفحه‌ی ویدیوئه، اسکرین‌شات و ضبط صفحه مسدود می‌شه؛ با خروج از این صفحه دوباره آزاد می‌شه
  useScreenSecure(!isAdmin); // ادمین آزاده اسکرین‌شات و ضبط صفحه بگیره

  // نسخه‌ی وب: مرورگر اجازه‌ی مسدودسازی واقعی نمی‌ده؛ اینجا حداکثر کاری که می‌شه کرد برای کاربرهای عادی (نه ادمین):
  // با PrintScreen / Win+Shift+S / Ctrl+P / تب مخفی‌شدن ویدیو موقتاً مخفی می‌شه و کلیپ‌بورد پاک می‌شه
  useEffect(() => {
    if (isAdmin || window.Capacitor?.Plugins?.PrivacyScreen) return undefined;
    const st = document.createElement("style");
    st.textContent = ".cap-hide video { visibility: hidden !important; } @media print { video, .cap-video { display: none !important; } body { display: none !important; } }";
    document.head.appendChild(st);
    let t = 0;
    const hideFor = (ms) => {
      document.body.classList.add("cap-hide");
      clearTimeout(t);
      t = setTimeout(() => document.body.classList.remove("cap-hide"), ms);
    };
    const onKey = (e) => {
      const k = (e.key || "").toLowerCase();
      if (k === "printscreen" || e.keyCode === 44) {
        hideFor(2000);
        try { navigator.clipboard?.writeText(""); } catch {}
      } else if ((e.metaKey && e.shiftKey && k === "s") || (e.metaKey && e.shiftKey && (k === "3" || k === "4" || k === "5")) || (e.ctrlKey && (k === "p" || k === "s"))) {
        hideFor(2500);
        if (k === "p" || k === "s") e.preventDefault();
      }
    };
    const onVis = () => { if (document.hidden) document.body.classList.add("cap-hide"); else hideFor(300); };
    const onCtx = (e) => { if (e.target?.closest?.("video")) e.preventDefault(); };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("contextmenu", onCtx);
    return () => {
      clearTimeout(t);
      document.body.classList.remove("cap-hide");
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("contextmenu", onCtx);
      st.remove();
    };
  }, [isAdmin]);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setProgress(0);
    setUploading(true);

    const form = new FormData();
    form.append("video", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/videos/${curriculumKey}/${item.n}`);
    xhr.setRequestHeader("Authorization", `Bearer ${authToken}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      setUploading(false);
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.ok) {
          onUploaded(toAbsoluteVideoUrl(data.url));
        } else {
          setError(data.error || tr("آپلود ویدیو با خطا مواجه شد"));
        }
      } catch {
        setError(tr("آپلود ویدیو با خطا مواجه شد"));
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setError(NETWORK_OFFLINE_MESSAGE);
      pingServer();
    };

    xhr.send(form);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6" dir={APP_DIR}>
      <button
        onClick={onBack}
        style={{
          color: "#0B0B0D",
          fontFamily: "Vazirmatn, sans-serif",
          background: "#DAD6CE",
        }}
        className="text-sm mb-3 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>

      <div className="flex items-center gap-2 mb-4">
        <div
          className="rounded-full flex items-center justify-center shrink-0"
          style={{
            width: "28px",
            height: "28px",
            background: isHi ? "#F3EEE6" : "#17161A",
            border: `1.5px solid ${isHi ? "#F3EEE6" : "#D91E2B"}`,
          }}
        >
          <span
            style={{
              fontFamily: "Vazirmatn, sans-serif",
              color: isHi ? "#0B0B0D" : "#F3EEE6",
              fontSize: "11px",
            }}
            className="font-bold"
          >
            {item.n}
          </span>
        </div>
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-base font-black leading-6 flex-1">
          {item.t}
        </h1>
        {isAdmin && !editingTitle && (
          <button
            onClick={() => {
              setTitleDraft(item.t);
              setEditingTitle(true);
            }}
            className="shrink-0 rounded-full p-1.5"
            style={{ background: "#17161A", border: "1px solid #2a292e" }}
          >
            <PencilIcon className="w-3.5 h-3.5" style={{ color: "#F3EEE6" }} />
          </button>
        )}
      </div>

      {isAdmin && editingTitle && (
        <div
          className="flex items-center gap-2 mb-4 rounded-xl px-3 py-2 border"
          style={{ background: "#17161A", borderColor: "#2a292e" }}
        >
          <input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
            className="bg-transparent outline-none flex-1 text-sm"
            autoFocus
          />
          <button
            disabled={savingTitle || !titleDraft.trim()}
            onClick={async () => {
              setSavingTitle(true);
              try {
                await onRename?.(titleDraft.trim());
                setEditingTitle(false);
              } catch {
                // خطای شبکه - فرم باز می‌مونه تا دوباره امتحان کنه
              } finally {
                setSavingTitle(false);
              }
            }}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#D91E2B" }}
            className="rounded-lg px-3 py-1.5 text-xs font-bold shrink-0"
          >
            {savingTitle ? "..." : tr("ذخیره")}
          </button>
          <button
            onClick={() => setEditingTitle(false)}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
            className="text-xs shrink-0"
          >
            {tr("انصراف")}</button>
        </div>
      )}

      {videoSrc ? (
        <VideoPlayer src={videoSrc} onComplete={onComplete} onTick={onPracticeTick} storageScope={accountId} subKey={`${curriculumKey}-${item.n}`} subVersion={subVersion} />
      ) : uploading ? (
        <div
          className="relative w-full rounded-xl flex flex-col items-center justify-center gap-3 border"
          style={{ aspectRatio: "16 / 9", background: "#141317", borderColor: "#2a292e" }}
        >
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-bold">
            {progress}%
          </span>
          <div className="w-2/3 rounded-full overflow-hidden" style={{ height: "5px", background: "#2a292e" }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${progress}%`, background: "linear-gradient(90deg,#1FA855,#3DE08A)" }}
            />
          </div>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
            {tr("در حال آپلود ویدیو…")}</span>
        </div>
      ) : connectivityState !== "ok" ? (
        <div
          className="relative w-full rounded-xl flex flex-col items-center justify-center gap-2 border px-4 text-center"
          style={{ aspectRatio: "16 / 9", background: "#141317", borderColor: "#2a292e" }}
        >
          <WifiOffIcon className="w-8 h-8" style={{ color: "#D91E2B" }} />
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm">
            {connectivityState === "blocked" ? NETWORK_BLOCKED_MESSAGE : connectivityState === "weak" ? tr("اینترنت ضعیف است") : NETWORK_OFFLINE_MESSAGE}
          </span>
          {connectivityState !== "blocked" && (
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
              {NETWORK_VPN_HINT}
            </span>
          )}
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs">
            {tr("وقتی اتصال برقرار شد، ویدیو خودکار بارگذاری می‌شه")}</span>
        </div>
      ) : videosStatus === "loading" ? (
        <div
          className="relative w-full rounded-xl flex flex-col items-center justify-center gap-2 border px-4 text-center"
          style={{ aspectRatio: "16 / 9", background: "#141317", borderColor: "#2a292e" }}
        >
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm">
            {tr("در حال دریافت لیست ویدیوها…")}</span>
        </div>
      ) : videosStatus === "error" ? (
        <div
          data-testid="videos-load-failed"
          className="relative w-full rounded-xl flex flex-col items-center justify-center gap-2 border px-4 text-center"
          style={{ aspectRatio: "16 / 9", background: "#141317", borderColor: "#2a292e" }}
        >
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm">
            {tr("لیست ویدیوها دریافت نشد")}</span>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6">
            {tr("اینترنت دستگاه را چک کنید و {hint}", { hint: NETWORK_VPN_HINT })}
          </span>
          <button
            onClick={onRetryVideos}
            style={{ fontFamily: "Vazirmatn, sans-serif", background: "#D91E2B", color: "#F3EEE6" }}
            className="rounded-lg px-5 py-2 text-xs font-bold"
          >
            {tr("تلاش دوباره")}</button>
        </div>
      ) : isAdmin ? (
        <button
          onClick={() => fileRef.current?.click()}
          className="relative w-full rounded-xl flex flex-col items-center justify-center gap-2 border"
          style={{ aspectRatio: "16 / 9", background: "#141317", borderColor: "#2a292e" }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(135deg, transparent 0 16px, rgba(217,30,43,0.06) 16px 17px, transparent 17px 33px)",
            }}
          />
          <div
            className="relative rounded-full flex items-center justify-center"
            style={{ width: "48px", height: "48px", background: "#3F292F", border: "1px solid rgba(217,30,43,0.4)" }}
          >
            <UploadCloudIcon className="w-6 h-6" style={{ color: "#D91E2B" }} />
          </div>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="relative text-xs">
            {tr("آپلود ویدیوی این جلسه")}</span>
        </button>
      ) : (
        <div
          className="relative w-full rounded-xl flex flex-col items-center justify-center gap-2 border"
          style={{ aspectRatio: "16 / 9", background: "#141317", borderColor: "#2a292e" }}
        >
          <GloveIcon className="w-8 h-8" style={{ color: "#3a393e" }} />
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs">
            {tr("ویدیوی این جلسه هنوز اضافه نشده")}</span>
        </div>
      )}
      <input ref={fileRef} type="file" accept="video/*" onChange={handleFile} className="hidden" />
      <input ref={subFileRef} type="file" accept=".srt,text/plain,application/x-subrip" onChange={handleSubFile} className="hidden" />

      {isAdmin && videoSrc && (
        <div className="mt-3 rounded-xl border px-3 py-3" style={{ background: "#141317", borderColor: "#2a292e" }}>
          <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold mb-2">
            {tr("زیرنویس‌های این جلسه")}
          </p>
          {[...SUB_LANG_CODES, ...[...new Set([...registryLangs, ...adminSubLangs])].filter((c) => !SUB_LANG_CODES.includes(c)).sort()].map((code) => {
            const has = adminSubLangs.includes(code);
            return (
              <div key={code} className="flex items-center justify-between py-1.5">
                <span style={{ fontFamily: "Vazirmatn, sans-serif", color: has ? "#F3EEE6" : "#8A8790" }} className="text-xs">
                  {subLangName(code)} {has ? "✓" : ""}
                </span>
                <span className="flex items-center gap-3">
                  <button
                    disabled={subBusy !== ""}
                    onClick={() => {
                      subTargetRef.current = code;
                      subFileRef.current?.click();
                    }}
                    style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#D91E2B", opacity: subBusy ? 0.5 : 1 }}
                    className="rounded-lg px-3 py-1 text-xs font-bold"
                  >
                    {subBusy === code ? "..." : has ? tr("جایگزین کردن") : tr("آپلود SRT")}
                  </button>
                  {has && (
                    <button
                      disabled={subBusy !== ""}
                      onClick={() => handleSubDelete(code)}
                      style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
                      className="text-xs"
                    >
                      {tr("حذف")}
                    </button>
                  )}
                  {!has && !SUB_LANG_CODES.includes(code) && (
                    <button
                      disabled={subBusy !== ""}
                      onClick={async () => {
                        setError("");
                        try {
                          setRegistryLangs(await apiSetSubLanguage(code, authToken, true));
                        } catch (err) {
                          setError(err.message || tr("حذف زیرنویس با خطا مواجه شد"));
                        }
                      }}
                      aria-label={tr("حذف از لیست")}
                      style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
                      className="text-xs"
                    >
                      ✕
                    </button>
                  )}
                </span>
              </div>
            );
          })}

          <div className="mt-3 pt-3" style={{ borderTop: "1px solid #2a292e" }}>
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs mb-2">
              {tr("افزودن زبان دیگر")}
            </p>
            <div className="flex items-center gap-2">
              <select
                value={extraLangChoice}
                onChange={(e) => setExtraLangChoice(e.target.value)}
                style={{ fontFamily: "Vazirmatn, sans-serif", background: "#0B0B0D", color: "#F3EEE6", border: "1px solid #2a292e" }}
                className="flex-1 rounded-lg px-2 py-1.5 text-xs outline-none"
              >
                <option value="">{tr("انتخاب زبان…")}</option>
                {SUB_EXTRA_LANG_CODES.filter((c) => !adminSubLangs.includes(c)).map((c) => (
                  <option key={c} value={c}>
                    {SUB_LANG_TABLE[c][0]} — {SUB_LANG_TABLE[c][1]}
                  </option>
                ))}
                <option value="__custom">{tr("کد زبان دیگر…")}</option>
              </select>
              <button
                disabled={subBusy !== "" || !extraLangChoice || (extraLangChoice === "__custom" && !customLangCode.trim())}
                onClick={async () => {
                  const code = (extraLangChoice === "__custom" ? customLangCode : extraLangChoice).trim().toLowerCase();
                  if (!SUB_LANG_CODE_RE.test(code)) {
                    setError(tr("کد زبان معتبر نیست (مثلاً es یا pt-br)"));
                    return;
                  }
                  setError("");
                  try {
                    setRegistryLangs(await apiSetSubLanguage(code, authToken, false));
                    setExtraLangChoice("");
                    setCustomLangCode("");
                  } catch (err) {
                    setError(err.message || tr("آپلود زیرنویس با خطا مواجه شد"));
                  }
                }}
                style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#D91E2B", opacity: subBusy !== "" || !extraLangChoice ? 0.5 : 1 }}
                className="rounded-lg px-3 py-1.5 text-xs font-bold shrink-0"
              >
                {tr("افزودن زبان")}
              </button>
            </div>
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-[11px] leading-5 mt-2">
              {tr("زبانِ اضافه‌شده برای همه‌ی جلسه‌ها در همین لیست ظاهر می‌شه؛ فایل زیرنویس رو برای هر جلسه جدا آپلود کن.")}
            </p>
            {extraLangChoice === "__custom" && (
              <input
                value={customLangCode}
                onChange={(e) => setCustomLangCode(e.target.value.slice(0, 12))}
                placeholder={tr("کد زبان (مثلاً es یا pt-br)")}
                dir="ltr"
                style={{ fontFamily: "Vazirmatn, sans-serif", background: "#0B0B0D", color: "#F3EEE6", border: "1px solid #2a292e" }}
                className="w-full rounded-lg px-3 py-1.5 text-xs outline-none mt-2"
              />
            )}
          </div>
        </div>
      )}

      {error && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs text-center mt-2">
          {error}
        </p>
      )}

      {videoSrc && isAdmin && !uploading && (
        <button
          onClick={() => fileRef.current?.click()}
          style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", border: "1px solid #2a292e" }}
          className="mt-3 w-full rounded-lg py-2.5 text-xs"
        >
          {tr("تعویض ویدیو")}</button>
      )}

      <div className="mt-6 rounded-xl p-4" style={{ background: "#17161A", border: "1px solid #232227" }}>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs leading-6">
          {tr("© تمامی حقوق این ویدیو متعلق به آکادمی آموزش بوکس ناصری است. هرگونه کپی‌برداری، دانلود یا بازنشر آن بدون اجازه‌ی کتبی، پیگرد قانونی دارد.")}</p>
      </div>
    </div>
  );
}

// ---------- Screen: Curriculum grid (50 boxes, 10 rows x 5) ----------
const FREE_LESSONS_COUNT = 5;

function CurriculumScreen({ title, items, onBack, onSelect, hasVideo, plan, onLockedSelect, isCompleted, curriculumKey, isAdmin, onRename }) {
  // یک اشتراک همه‌ی فصل‌ها را باز می‌کند
  // ادمین خودش همیشه به همه‌ی فصل‌ها دسترسی داره، نیازی به خرید اشتراک نداره
  const hasAccess = isAdmin || hasSub(plan);
  const [editingTitle, setEditingTitle] = useState(false);
  useBackStep(Boolean(editingTitle), () => setEditingTitle(false));
  const [titleDraft, setTitleDraft] = useState(title);
  const [savingTitle, setSavingTitle] = useState(false);

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6" dir={APP_DIR}>
      <button
        onClick={onBack}
        style={{
          color: "#0B0B0D",
          fontFamily: "Vazirmatn, sans-serif",
          background: "#DAD6CE",
        }}
        className="text-sm mb-3 rounded-lg px-3 py-1.5 font-bold inline-block"
      >
        {tr("› بازگشت")}</button>

      <div className="flex items-center justify-center gap-2 mb-1">
        <h1
          style={{
            fontFamily: "Vazirmatn, sans-serif",
            color: "#F3EEE6",
            textShadow: "0 0 12px rgba(77,163,255,0.85), 0 0 24px rgba(77,163,255,0.5)",
          }}
          className="text-base font-black text-center leading-6"
        >
          {title}
        </h1>
        {isAdmin && !editingTitle && (
          <button
            onClick={() => {
              setTitleDraft(title);
              setEditingTitle(true);
            }}
            className="shrink-0 rounded-full p-1.5"
            style={{ background: "#17161A", border: "1px solid #2a292e" }}
          >
            <PencilIcon className="w-3.5 h-3.5" style={{ color: "#F3EEE6" }} />
          </button>
        )}
      </div>

      {isAdmin && editingTitle && (
        <div
          className="flex items-center gap-2 mb-3 rounded-xl px-3 py-2 border"
          style={{ background: "#17161A", borderColor: "#2a292e" }}
        >
          <input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
            className="bg-transparent outline-none flex-1 text-sm"
            autoFocus
          />
          <button
            disabled={savingTitle || !titleDraft.trim()}
            onClick={async () => {
              setSavingTitle(true);
              try {
                await onRename?.(titleDraft.trim());
                setEditingTitle(false);
              } catch {
                // خطای شبکه - فرم باز می‌مونه تا دوباره امتحان کنه
              } finally {
                setSavingTitle(false);
              }
            }}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#D91E2B" }}
            className="rounded-lg px-3 py-1.5 text-xs font-bold shrink-0"
          >
            {savingTitle ? "..." : tr("ذخیره")}
          </button>
          <button
            onClick={() => setEditingTitle(false)}
            style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
            className="text-xs shrink-0"
          >
            {tr("انصراف")}</button>
        </div>
      )}
      <div className="w-full rounded-full mb-4" style={{ background: "#D91E2B", height: "3px" }} />

      {(() => {
        const total = items.length;
        const doneCount = items.filter((it) => isCompleted?.(it.n)).length;
        const pct = total ? Math.round((doneCount / total) * 100) : 0;
        return (
          <div className="mb-4 rounded-2xl px-4 py-3" style={{ background: "linear-gradient(160deg, #23252B 0%, #17181C 100%)", border: "1px solid #34363d", boxShadow: "0 6px 18px rgba(0,0,0,0.35)" }}>
            <div className="flex items-center justify-between mb-2">
              <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xs font-bold">{tr("{a} از {b} جلسه تکمیل شد", { a: doneCount, b: total })}</span>
              <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F2CF5E" }} className="text-sm font-bold">{pct}%</span>
            </div>
            <div className="w-full rounded-full overflow-hidden" style={{ background: "#0E0F12", height: "7px" }}>
              <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: "linear-gradient(90deg, #2FD27A, #8FF0B8)", boxShadow: "0 0 10px rgba(47,210,122,0.6)", transition: "width .5s" }} />
            </div>
          </div>
        );
      })()}

      <div className="flex flex-col gap-3">
        <style>{`@keyframes lessonPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(242,207,94,0.0), 0 6px 16px rgba(0,0,0,0.4); } 50% { box-shadow: 0 0 18px 2px rgba(242,207,94,0.45), 0 6px 16px rgba(0,0,0,0.4); } }`}</style>
        {(() => {
          const nextN = (items.find((it) => !isCompleted?.(it.n) && !(it.n > FREE_LESSONS_COUNT && !hasAccess)) || {}).n;
          return items.map((it) => {
            const hasVid = hasVideo?.(it.n);
            const locked = it.n > FREE_LESSONS_COUNT && !hasAccess;
            const done = isCompleted?.(it.n);
            const isNext = it.n === nextN;
            const accent = done ? "#2FD27A" : locked ? "#6B7280" : isNext ? "#F2CF5E" : "#5BB4FF";
            const free = it.n <= FREE_LESSONS_COUNT && !hasAccess;
            return (
              <button
                key={it.n}
                onClick={() => (locked ? onLockedSelect?.() : onSelect(it))}
                className="relative w-full rounded-2xl overflow-hidden flex items-center gap-3 px-3 active:scale-[0.98] transition-transform"
                style={{
                  height: "78px",
                  background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 14%, #2B2D33) 0%, #22242A 45%, #17181C 100%)`,
                  border: `1px solid color-mix(in srgb, ${accent} 55%, #2a2b30)`,
                  boxShadow: "0 6px 16px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.07)",
                  animation: isNext ? "lessonPulse 2.6s ease-in-out infinite" : "none",
                  opacity: locked ? 0.82 : 1,
                }}
              >
                <img src={SPLASH_LOGO_SRC} alt="" draggable={false} className="absolute pointer-events-none" style={{ left: "46%", top: "50%", height: "110%", width: "auto", transform: "translate(-50%, -50%)", opacity: 0.07 }} />
                <div className="absolute pointer-events-none" style={{ top: 10, bottom: 10, insetInlineStart: 0, width: 4, borderRadius: 4, background: accent, boxShadow: `0 0 10px ${accent}` }} />
                <div className="relative shrink-0 flex items-center justify-center" style={{ width: 46, height: 46, borderRadius: 14, background: done ? "linear-gradient(145deg, #3BE08A, #168F4F)" : `linear-gradient(145deg, #34363D, #1A1B1F)`, border: `1.5px solid ${accent}`, boxShadow: `0 0 12px color-mix(in srgb, ${accent} 45%, transparent), inset 0 1px 0 rgba(255,255,255,0.15)` }}>
                  {done ? <CheckIcon className="w-6 h-6" style={{ color: "#06260F" }} /> : <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", fontSize: "22px", lineHeight: 1 }} className="font-bold">{it.n}</span>}
                </div>
                <div className="relative flex-1 min-w-0 flex flex-col items-start gap-1">
                  <span
                    style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "linear-gradient(180deg, #FFF3B8 0%, #F2CF5E 38%, #B98A22 62%, #F8DF84 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", fontSize: "15px", lineHeight: 1.5, fontWeight: 800 }}
                    className="text-start break-words"
                  >
                    {it.t}
                  </span>
                  {(free || isNext) && (
                    <span style={{ fontFamily: "Vazirmatn, sans-serif", fontSize: "10px", fontWeight: 800, color: isNext ? "#1A1405" : "#04210F", background: isNext ? "linear-gradient(90deg, #F8DF84, #F2CF5E)" : "linear-gradient(90deg, #8FF0B8, #2FD27A)", borderRadius: 999, padding: "1px 8px" }}>
                      {isNext ? tr("جلسه‌ی بعدی") : tr("رایگان")}
                    </span>
                  )}
                </div>
                <div className="relative shrink-0 flex items-center justify-center">
                  {locked ? (
                    <div className="rounded-full flex items-center justify-center" style={{ width: 38, height: 38, background: "rgba(107,114,128,0.25)", border: "1px solid rgba(107,114,128,0.6)", fontSize: 18 }}>🔒</div>
                  ) : done ? (
                    <div className="rounded-full flex items-center justify-center" style={{ width: 38, height: 38, background: "rgba(47,210,122,0.16)", border: "1px solid rgba(47,210,122,0.6)" }}>
                      <CheckIcon className="w-5 h-5" style={{ color: "#2FD27A" }} />
                    </div>
                  ) : (
                    hasVid && (
                      <div className="rounded-full flex items-center justify-center" style={{ width: 40, height: 40, background: isNext ? "linear-gradient(145deg, #FFE08A, #E8B33D)" : "linear-gradient(145deg, #F2F8FD, #BFD6E8)", boxShadow: `0 0 12px color-mix(in srgb, ${accent} 55%, transparent)` }}>
                        <div style={{ width: 0, height: 0, borderTop: "8px solid transparent", borderBottom: "8px solid transparent", borderInlineStart: "12px solid #1E1F22", marginInlineStart: "3px" }} />
                      </div>
                    )
                  )}
                </div>
              </button>
            );
          });
        })()}
      </div>
    </div>
  );
}

function CheckIcon({ className, style }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

// ---------- Screen: Subscription / VIP ----------
// ---------- باکس‌های «زنده» اشتراک نقره‌ای/طلایی ----------
// فقط opacity و transform انیمیشن داره (سبک برای گوشی) و با «کاهش حرکت» در تنظیمات گوشی خاموش می‌شه
const PLAN_TONES = {
  silver: {
    background: "linear-gradient(145deg, #FFFFFF 0%, #E6EBF4 46%, #C9D2E0 100%)",
    border: "1px solid rgba(255,255,255,0.95)",
    shadow: "0 0 28px rgba(170,200,255,0.55), 0 0 56px rgba(190,210,245,0.35), 0 8px 26px rgba(0,0,0,0.45), inset 0 0 20px rgba(255,255,255,0.9)",
    glow: "rgba(150,185,255,0.45)",
    shine: "rgba(255,255,255,0.85)",
    spark: "#6E86C8",
  },
  gold: {
    background: "linear-gradient(145deg, #FFF6D0 0%, #FFE28A 46%, #F5BE45 100%)",
    border: "1px solid rgba(255,244,200,0.95)",
    shadow: "0 0 30px rgba(255,190,60,0.6), 0 0 60px rgba(255,170,40,0.35), 0 8px 26px rgba(0,0,0,0.45), inset 0 0 20px rgba(255,255,255,0.7)",
    glow: "rgba(255,200,80,0.55)",
    shine: "rgba(255,255,255,0.8)",
    spark: "#C27A00",
  },
};

const PLAN_CARD_CSS = `
  .plan-glow { position: absolute; inset: 0; pointer-events: none; animation: planGlow 3.6s ease-in-out infinite; will-change: opacity; }
  .plan-shine { position: absolute; top: 0; bottom: 0; left: 0; width: 38%; pointer-events: none; transform: translateX(-140%) skewX(-18deg); animation: planShine 5.5s ease-in-out infinite; will-change: transform; }
  .plan-spark { position: absolute; pointer-events: none; font-size: 12px; opacity: 0; animation: planSpark 3s ease-in-out infinite; }
  .plan-float { display: inline-block; animation: planFloat 2.6s ease-in-out infinite; }
  .plan-cta { animation: planCta 2.6s ease-in-out infinite; will-change: transform; }
  @keyframes planGlow { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
  @keyframes planShine { 0% { transform: translateX(-140%) skewX(-18deg); } 55%, 100% { transform: translateX(380%) skewX(-18deg); } }
  @keyframes planSpark { 0%, 100% { opacity: 0; transform: scale(0.6); } 50% { opacity: 1; transform: scale(1.15); } }
  @keyframes planFloat { 0%, 100% { transform: translateY(-2px); } 50% { transform: translateY(2px); } }
  @keyframes planCta { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.025); } }
  @media (prefers-reduced-motion: reduce) {
    .plan-glow, .plan-shine, .plan-spark, .plan-float, .plan-cta { animation: none !important; }
    .plan-glow { opacity: 0.8; }
  }
`;

function PlanCard({ tone, delay = 0, className = "", children }) {
  const t = PLAN_TONES[tone];
  const sparks = [
    { top: "14px", right: "18px", d: 0 },
    { top: "64px", left: "16px", d: 1.1 },
    { bottom: "96px", right: "26px", d: 2 },
  ];
  return (
    <div data-testid={`plan-card-${tone}`} className={`relative rounded-2xl overflow-hidden ${className}`} style={{ background: t.background, border: t.border, boxShadow: t.shadow }}>
      <div className="plan-glow" style={{ background: `radial-gradient(ellipse at 50% -15%, ${t.glow}, transparent 64%)`, animationDelay: `${delay}s` }} />
      <div className="plan-shine" style={{ background: `linear-gradient(90deg, transparent, ${t.shine}, transparent)`, animationDelay: `${delay}s` }} />
      {ready && sparks.map((sp, i) => (
        <span key={i} className="plan-spark" style={{ top: sp.top, bottom: sp.bottom, left: sp.left, right: sp.right, color: t.spark, animationDelay: `${sp.d + delay}s` }}>
          ✦
        </span>
      ))}
      <div className="relative p-5">{children}</div>
    </div>
  );
}

const GRAD_WHITE = { background: "linear-gradient(180deg, #FFFFFF 0%, #ECEFF5 45%, #A9B0BD 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent" };
const PLAN_FRAME_CSS = `
  
  .pf-mask { position: absolute; inset: 0; pointer-events: none; -webkit-mask-size: 100% 100%; mask-size: 100% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; overflow: hidden; }
  .pf-sweep { position: absolute; top: -10%; bottom: -10%; left: 0; width: 34%; transform: translateX(-160%) skewX(-18deg); animation: pfSweep 9s ease-in-out infinite; will-change: transform; background: linear-gradient(90deg, transparent, rgba(var(--pf-a),0.2), rgba(255,255,255,0.4), rgba(var(--pf-a),0.2), transparent); }
  .pf-pulse { position: absolute; inset: 0; animation: pfPulse 3.4s ease-in-out infinite; will-change: opacity; background: radial-gradient(ellipse at 50% 0%, rgba(var(--pf-b),0.55), transparent 55%), radial-gradient(ellipse at 50% 100%, rgba(var(--pf-c),0.4), transparent 55%); }
  .pf-spark { position: absolute; pointer-events: none; color: #FFE9A0; font-size: 13px; opacity: 0; animation: pfSpark 3s ease-in-out infinite; text-shadow: 0 0 8px #FFC83C; }
  .pf-neon { text-shadow: 0 0 8px #39FF14, 0 0 18px rgba(57,255,20,0.8); }
  .pf-live .pf-neon { animation: pfNeon 2.2s ease-in-out infinite; }
  @keyframes pfSweep { 0% { transform: translateX(-160%) skewX(-18deg); } 60%, 100% { transform: translateX(420%) skewX(-18deg); } }
  @keyframes pfPulse { 0%, 100% { opacity: 0.1; } 50% { opacity: 0.5; } }
  @keyframes pfSpark { 0%, 100% { opacity: 0; transform: scale(0.6); } 50% { opacity: 1; transform: scale(1.2); } }
  @keyframes pfNeon { 0%, 100% { text-shadow: 0 0 6px #39FF14, 0 0 14px rgba(57,255,20,0.7); } 50% { text-shadow: 0 0 10px #39FF14, 0 0 26px rgba(57,255,20,1); } }
  @media (prefers-reduced-motion: reduce) { .pf-sweep, .pf-pulse, .pf-spark, .pf-neon { animation: none !important; } .pf-pulse { opacity: 0.4; } }
`;

// قاب طلایی اشتراک: عکس قاب، متن‌ها داخل بخش مشکی، و نور زنده‌ای که دقیقاً به شکل قاب بریده می‌شه (mask)
const PLAN_TIERS = {
  gold: { a: "255,236,170", b: "255,200,70", c: "255,170,40", spark: "#FFE9A0", sparkGlow: "#FFC83C" },
  silver: { a: "235,240,255", b: "200,210,235", c: "170,185,220", spark: "#F2F6FF", sparkGlow: "#BFD0F5" },
  bronze: { a: "255,214,170", b: "255,160,90", c: "230,120,50", spark: "#FFD9B0", sparkGlow: "#FF9A50" },
};
function PlanFrame({ img, delay = 0, className = "", edit, tier = "gold", label, children }) {
  const T = PLAN_TIERS[tier] || PLAN_TIERS.gold;
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(false); // انیمیشن فقط وقتی باکس روی صفحه دیده می‌شه (برای سبک شدن اسکرول)
  const boxRef = useRef(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { setLive(true); return; }
    const io = new IntersectionObserver((es) => setLive(es.some((e) => e.isIntersecting)), { threshold: 0, rootMargin: "0px 35% 0px 35%" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const ratio = img.includes("second") ? "1000 / 1613" : "1000 / 1627"; // جا از قبل رزرو می‌شه تا موقع لود عکس صفحه نپره
  const maskStyle = { WebkitMaskImage: `url(${img})`, maskImage: `url(${img})` };
  const sparks = [{ top: "3%", left: "47%", d: 0 }, { top: "22%", right: "9%", d: 1.1 }, { top: "24%", left: "8%", d: 2 }, { bottom: "6%", right: "14%", d: 0.6 }];
  return (
    <div ref={boxRef} className={`relative ${className}${live ? " pf-live" : ""}`} style={{ aspectRatio: ratio, "--pf-a": T.a, "--pf-b": T.b, "--pf-c": T.c }}>
      <img src={img} alt="" draggable={false} onLoad={() => setReady(true)} ref={(el) => { if (el && el.complete && !ready) setReady(true); }} style={{ display: "block", width: "100%", height: "100%" }} />
      {live && (
        <div className="pf-mask" style={{ ...maskStyle, opacity: ready ? 1 : 0 }}>
          <div className="pf-pulse" />
          <div className="pf-sweep" />
        </div>
      )}
      {live && sparks.map((sp, i) => (
        <span key={i} className="pf-spark" style={{ top: sp.top, bottom: sp.bottom, left: sp.left, right: sp.right, animationDelay: `${sp.d + delay}s`, color: T.spark, textShadow: `0 0 8px ${T.sparkGlow}` }}>✦</span>
      ))}
      {ready && edit}
      {label && (
        <div className="absolute flex items-center justify-center" style={{ top: "28.2%", height: "5.6%", left: "30%", right: "30%", opacity: ready ? 1 : 0 }}>
          <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "#16110A", textShadow: "0 1px 0 rgba(255,255,255,0.35)" }} className="text-lg font-black">{label}</span>
        </div>
      )}
      <div className="absolute flex flex-col items-center justify-center text-center" style={{ top: "38%", bottom: "8%", left: "12%", right: "12%", opacity: ready ? 1 : 0, transition: "opacity .3s" }}>
        {children}
      </div>
    </div>
  );
}

const DEFAULT_PROMO_TEXT = tr("🔥 مسیر قهرمانی از همین‌جا شروع می‌شه!\nهمین حالا اشتراکت رو بگیر و تمرین رو شروع کن");
const PROMO_TEXT_MAX = 100;

// باکس تبلیغاتی بالای صفحه‌ی اشتراک: وسط‌چین، ارتفاع دو خط، گرادیان نئونی با بک‌لایت. ادمین می‌تونه متنش رو عوض کنه.
function PromoBanner({ text, isAdmin, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const shown = text || DEFAULT_PROMO_TEXT;

  const save = async (value) => {
    setSaving(true);
    setError("");
    try {
      await onSave(value);
      setEditing(false);
    } catch (err) {
      setError(err.message || tr("ذخیره نشد"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="promo-banner"
      className="relative w-full rounded-2xl overflow-hidden mb-4"
      style={{
        // پس‌زمینه‌ی نوک‌مدادی: خاکستریِ گرافیتی با بافت خط‌های مورب ریز
        // پس‌زمینه‌ی نوک‌مدادی: خاکستریِ گرافیتی با بافت خط‌های مورب ریز
        background: "repeating-linear-gradient(135deg, rgba(255,255,255,0.045) 0 2px, transparent 2px 7px), linear-gradient(160deg, #5a5e66 0%, #3d4046 42%, #2b2d31 100%)",
        border: "1.5px solid #8b8f98",
        boxShadow: "0 8px 22px rgba(0,0,0,0.5), 0 0 22px rgba(242,207,94,0.22), inset 0 1px 0 rgba(255,255,255,0.25), inset 0 -10px 24px rgba(0,0,0,0.35)",
      }}
    >
      <style>{`
        @keyframes promoPulse { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.95; } }
        @keyframes promoShine { 0% { transform: translateX(-130%) skewX(-18deg); } 60%, 100% { transform: translateX(260%) skewX(-18deg); } }
        @media (prefers-reduced-motion: reduce) { .promo-anim { animation: none !important; } }
      `}</style>
      <div
        className="promo-anim absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(242,207,94,0.35), transparent 62%)", animation: "promoPulse 3.2s ease-in-out infinite", willChange: "opacity" }}
      />
      <div
        className="promo-anim absolute top-0 bottom-0 pointer-events-none"
        style={{ width: "40%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.16), transparent)", animation: "promoShine 4.5s ease-in-out infinite", willChange: "transform" }}
      />

      {editing ? (
        <div className="relative p-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, PROMO_TEXT_MAX))}
            rows={2}
            maxLength={PROMO_TEXT_MAX}
            dir={APP_DIR}
            placeholder={tr("متن تبلیغاتی (حداکثر دو خط)")}
            style={{ fontFamily: "Vazirmatn, sans-serif", background: "rgba(11,11,13,0.45)", color: "#fff", border: "1px solid rgba(255,255,255,0.35)", lineHeight: 1.75, resize: "none" }}
            className="w-full rounded-xl px-3 py-2 text-sm text-center outline-none"
          />
          <div className="flex items-center justify-between mt-2 gap-2">
            <span style={{ fontFamily: "Vazirmatn, sans-serif", color: "rgba(255,255,255,0.8)" }} className="text-xs">
              {draft.length}/{PROMO_TEXT_MAX}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => save("")}
                disabled={saving}
                style={{ fontFamily: "Vazirmatn, sans-serif", color: "#fff", border: "1px solid rgba(255,255,255,0.45)" }}
                className="rounded-lg px-3 py-1.5 text-xs"
              >
                {tr("متن پیش‌فرض")}</button>
              <button
                onClick={() => setEditing(false)}
                disabled={saving}
                style={{ fontFamily: "Vazirmatn, sans-serif", color: "#fff", border: "1px solid rgba(255,255,255,0.45)" }}
                className="rounded-lg px-3 py-1.5 text-xs"
              >
                {tr("انصراف")}</button>
              <button
                onClick={() => save(draft)}
                disabled={saving}
                style={{ fontFamily: "Vazirmatn, sans-serif", background: "#F2CF5E", color: "#1A1405" }}
                className="rounded-lg px-4 py-1.5 text-xs font-black"
              >
                {saving ? "…" : tr("ذخیره")}
              </button>
            </div>
          </div>
          {error && (
            <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#FFE4E6" }} className="text-xs mt-2 text-center">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="relative flex items-center justify-center px-12" style={{ minHeight: "150px", padding: "26px 48px" }}>
          <p
            data-testid="promo-text"
            style={{
              fontFamily: "Vazirmatn, sans-serif",
              lineHeight: 1.9,
              fontSize: "19px",
              fontWeight: 900,
              textAlign: "center",
              whiteSpace: "pre-line",
              // طلایی برجسته: گرادیان فلزی + سایه‌ی عمق
              background: "linear-gradient(180deg, #FFF6C8 0%, #F6D56A 32%, #C8921F 58%, #F9E08C 100%)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 2px 0 #6b4a0c) drop-shadow(0 4px 8px rgba(0,0,0,0.65))",
            }}
          >
            {shown}
          </p>
          {isAdmin && (
            <button
              onClick={() => {
                setDraft(text || DEFAULT_PROMO_TEXT);
                setError("");
                setEditing(true);
              }}
              aria-label={tr("ویرایش متن تبلیغاتی")}
              className="absolute rounded-full flex items-center justify-center"
              style={{ top: "8px", left: "8px", width: "28px", height: "28px", background: "rgba(11,11,13,0.4)", border: "1px solid rgba(255,255,255,0.4)", color: "#fff" }}
            >
              <PencilIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// دکمه‌ی مدادِ گوشه‌ی باکس اشتراک (فقط ادمین)
function PlanEditButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      aria-label={tr("ویرایش")}
      className="absolute rounded-full flex items-center justify-center"
      style={{ top: "10px", left: "10px", width: "30px", height: "30px", background: "rgba(11,11,13,0.55)", border: "1px solid rgba(255,255,255,0.4)", color: "#fff", zIndex: 5 }}
    >
      <PencilIcon className="w-4 h-4" />
    </button>
  );
}

// پنجره‌ی ویرایش قیمت و متن یک باکس اشتراک (فقط ادمین)
function PlanEditor({ planKey, initial, onSave, onReset, onClose }) {
  const [draft, setDraft] = useState({
    title: initial.title || "",
    months: String(initial.months),
    price: String(initial.price),
    badge: initial.badge || "",
    description: initial.description || "",
    buttonText: initial.buttonText || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const fieldStyle = { fontFamily: "Vazirmatn, sans-serif", background: "#0B0B0D", color: "#F3EEE6", border: "1px solid #2a292e" };
  const labelStyle = { fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" };

  const save = async () => {
    setError("");
    const price = parseNumberInput(draft.price);
    const months = parseNumberInput(draft.months);
    if (price < 1000) {
      setError(tr("قیمت باید حداقل ۱,۰۰۰ تومان باشه"));
      return;
    }
    if (months < 1 || months > 60) {
      setError(tr("مدت اعتبار باید بین ۱ تا ۶۰ ماه باشه"));
      return;
    }
    setBusy(true);
    try {
      await onSave({
        title: draft.title,
        months,
        price,
        badge: draft.badge,
        description: draft.description,
        buttonText: draft.buttonText,
      });
      onClose();
    } catch (err) {
      setError(err.message || tr("ذخیره نشد"));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    setError("");
    try {
      await onReset();
      onClose();
    } catch (err) {
      setError(err.message || tr("ذخیره نشد"));
      setBusy(false);
    }
  };

  const Field = ({ label, hint, children }) => (
    <label className="block mb-3">
      <span style={labelStyle} className="text-xs block mb-1">{label}</span>
      {children}
      {hint && <span style={{ ...labelStyle, color: "#55535a" }} className="text-[11px] block mt-1">{hint}</span>}
    </label>
  );

  return (
    <div className="fixed inset-0 flex items-end justify-center" style={{ background: "rgba(0,0,0,0.7)", zIndex: 60 }} dir={APP_DIR}>
      <div className="w-full rounded-t-2xl px-4 pt-4 pb-6 overflow-y-auto" style={{ background: "#141317", border: "1px solid #2a292e", maxHeight: "88%", maxWidth: 480 }}>
        <h2 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm font-black mb-1">
          {planKey === "silver" ? tr("ویرایش باکس طلایی") : planKey === "silver6" ? tr("ویرایش باکس نقره‌ای") : tr("ویرایش باکس برنزی")}
        </h2>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#E8B33D" }} className="text-[11px] leading-5 mb-4">
          {tr("قیمت جدید همون لحظه برای خرید از درگاه پرداخت (زرین‌پال) هم اعمال می‌شه. فیلدهای متنی خالی = متن پیش‌فرض اپ (به زبان کاربر).")}
        </p>

        <Field label={tr("قیمت (تومان)")}>
          <input value={draft.price} onChange={(e) => set("price", e.target.value)} inputMode="numeric" dir="ltr" style={fieldStyle} className="w-full rounded-lg px-3 py-2 text-sm outline-none" />
        </Field>
        <Field label={tr("مدت اعتبار (ماه)")}>
          <input value={draft.months} onChange={(e) => set("months", e.target.value)} inputMode="numeric" dir="ltr" style={fieldStyle} className="w-full rounded-lg px-3 py-2 text-sm outline-none" />
        </Field>
        <Field label={tr("عنوان باکس")}>
          <input value={draft.title} onChange={(e) => set("title", e.target.value.slice(0, 40))} dir={APP_DIR} style={fieldStyle} className="w-full rounded-lg px-3 py-2 text-sm outline-none" />
        </Field>
        <Field label={tr("متن باکس سبز (زیر قیمت)")} hint={tr("برای پنهان کردن باکس سبز، فقط - بنویس")}>
          <input value={draft.badge} onChange={(e) => set("badge", e.target.value.slice(0, 30))} dir={APP_DIR} style={fieldStyle} className="w-full rounded-lg px-3 py-2 text-sm outline-none" />
        </Field>
        <Field label={tr("توضیح (زیر برچسب)")}>
          <textarea value={draft.description} onChange={(e) => set("description", e.target.value.slice(0, 200))} rows={3} dir={APP_DIR} style={fieldStyle} className="w-full rounded-lg px-3 py-2 text-sm outline-none" />
        </Field>
        <Field label={tr("متن دکمه‌ی خرید")}>
          <input value={draft.buttonText} onChange={(e) => set("buttonText", e.target.value.slice(0, 30))} dir={APP_DIR} style={fieldStyle} className="w-full rounded-lg px-3 py-2 text-sm outline-none" />
        </Field>

        {error && <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs mb-2">{error}</p>}

        <div className="flex items-center gap-2 mt-2">
          <button onClick={save} disabled={busy} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", background: "#D91E2B", opacity: busy ? 0.6 : 1 }} className="flex-1 rounded-xl py-2.5 text-sm font-bold">
            {busy ? "..." : tr("ذخیره")}
          </button>
          <button onClick={onClose} disabled={busy} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", border: "1px solid #2a292e" }} className="rounded-xl px-4 py-2.5 text-sm">
            {tr("انصراف")}
          </button>
        </div>
        <button
          onClick={() => (confirmReset ? reset() : setConfirmReset(true))}
          disabled={busy}
          style={{ fontFamily: "Vazirmatn, sans-serif", color: confirmReset ? "#D91E2B" : "#8A8790" }}
          className="w-full text-xs mt-3"
        >
          {confirmReset ? tr("مطمئنی؟ دوباره بزن تا به قیمت و متن پیش‌فرض برگرده") : tr("بازگشت به قیمت و متن پیش‌فرض")}
        </button>
      </div>
    </div>
  );
}

// ---------- کد تخفیف ----------
async function discApi(token, method, path, body) {
  if (DEMO_MODE || !token) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/discounts${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data : { ok: false, error: data.error || "خطا در ارتباط با سرور" };
  } catch { return { ok: false, error: "اینترنت را بررسی کن" }; }
}
const DC_CSS = "@keyframes dcSpin{to{transform:rotate(360deg)}}@keyframes dcText{0%{background-position:0% 50%}100%{background-position:200% 50%}}@keyframes dcSpark{0%{transform:translateY(0) scale(.4);opacity:0}25%{opacity:1}100%{transform:translateY(-70px) scale(1);opacity:0}}@keyframes dcSweep{0%{transform:translateX(-140%) skewX(-18deg)}100%{transform:translateX(280%) skewX(-18deg)}}@keyframes dcTick{0%{transform:rotateX(-80deg);opacity:.2}100%{transform:none;opacity:1}}@keyframes dcPulse{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:1;transform:scale(1.08)}}@keyframes dcIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}";
const faDate = (ms) => new Date(ms).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
function DcTile({ v, l }) {
  return (
    <div className="flex-1 text-center rounded-xl py-2" style={{ background: "rgba(0,0,0,.55)", border: "1px solid rgba(245,200,75,.35)" }}>
      <div key={v} dir="ltr" className="text-2xl font-black" style={{ color: "#FFE9A8", animation: "dcTick .35s both", fontVariantNumeric: "tabular-nums" }}>{String(v).padStart(2, "0").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d])}</div>
      <div className="text-[10px]" style={{ color: "#CFC9BF" }}>{l}</div>
    </div>
  );
}
function DiscountSection({ authToken, isLoggedIn, applied, setApplied }) {
  const [camp, setCamp] = useState(null);
  const [off, setOff] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  useEffect(() => { if (isLoggedIn) discApi(authToken, "GET", "/active").then((r) => { if (r?.ok) { setOff(r.now - Date.now()); setCamp(r.campaign); } }); }, [isLoggedIn, authToken]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = camp ? camp.endsAt - (now + off) : 0;
  useEffect(() => { if (camp && left <= 0) { setCamp(null); if (applied && applied.code === camp.code) setApplied(null); } }, [left <= 0]);
  const apply = async (c) => {
    const v = (c ?? code).trim();
    if (!v) { setMsg({ e: true, t: "کد تخفیف را وارد کن" }); return; }
    if (!isLoggedIn) { setMsg({ e: true, t: "اول باید وارد حسابت بشی" }); return; }
    setBusy(true); setMsg(null);
    const r = await discApi(authToken, "POST", "/check", { code: v });
    setBusy(false);
    if (r?.ok) { setApplied({ code: r.code, percent: r.percent, title: r.title, endsAt: r.endsAt, prices: r.prices, off: r.now - Date.now() }); setMsg({ e: false, t: `کد ${r.code} اعمال شد: ${r.percent.toLocaleString("fa-IR")}٪ تخفیف روی اشتراک‌ها` }); setCode(""); }
    else setMsg({ e: true, t: r?.error || "خطا" });
  };
  const copy = () => { try { navigator.clipboard?.writeText(camp.code); } catch {} setCopied(true); setTimeout(() => setCopied(false), 1600); };
  const d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, m = Math.floor(left / 6e4) % 60, sc = Math.floor(left / 1000) % 60;
  return (
    <div className="mb-5 flex flex-col gap-3" dir={APP_DIR} style={F}>
      <style>{DC_CSS}</style>
      {camp && (
        <>
          <div className="relative rounded-3xl overflow-hidden" style={{ padding: 3, animation: "dcIn .6s both" }}>
            <div aria-hidden="true" style={{ position: "absolute", inset: "-60%", background: "conic-gradient(from 0deg,#FFE9A8,#D91E2B,#4DA3FF,#F5C84B,#D91E2B,#FFE9A8)", animation: "dcSpin 5s linear infinite" }} />
            <div className="relative rounded-3xl text-center px-4 py-6 overflow-hidden" style={{ background: "radial-gradient(120% 120% at 50% 0%,#3a0d12 0%,#12090b 70%)" }}>
              {Array.from({ length: 9 }, (_, i) => <i key={i} aria-hidden="true" style={{ position: "absolute", bottom: 8, left: `${8 + i * 11}%`, color: i % 2 ? "#FFE9A8" : "#FF7A8A", fontSize: 12 + (i % 3) * 3, fontStyle: "normal", animation: `dcSpark ${2.4 + (i % 4) * 0.5}s ${i * 0.35}s infinite` }}>✦</i>)}
              <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, width: 70, background: "linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent)", animation: "dcSweep 3.4s infinite" }} />
              <div className="relative text-[11px] font-black tracking-widest mb-1" style={{ color: "#FF7A8A" }}>🔥 پیشنهاد ویژه 🔥</div>
              <div data-testid="dc-title" className="relative font-black leading-tight" style={{ fontSize: 34, background: "linear-gradient(90deg,#FFF3B0,#F5C542,#FF4A57,#FFF3B0)", backgroundSize: "200% 100%", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", animation: "dcText 3s linear infinite" }}>{camp.title || "جشنواره تخفیف"}</div>
              {camp.subtitle && <div className="relative text-xs mt-2 leading-6" style={{ color: "#E9DFD0" }}>{camp.subtitle}</div>}
            </div>
          </div>
          <div className="flex gap-3" style={{ animation: "dcIn .6s .1s both" }}>
            <div className="flex-1 rounded-2xl p-3 text-center" style={{ background: "linear-gradient(160deg,#0f2a1a,#0B0B0D)", border: "1px solid #12914A" }}>
              <div className="text-[11px]" style={{ color: "#9FE6BE" }}>درصد تخفیف</div>
              <div data-testid="dc-percent" className="text-4xl font-black" style={{ color: "#3DE08A", animation: "dcPulse 2s infinite" }}>٪{camp.percent.toLocaleString("fa-IR")}</div>
            </div>
            <div className="flex-[1.4] rounded-2xl p-3 text-center" style={{ background: "linear-gradient(160deg,#1c1710,#0B0B0D)", border: "1px dashed #F5C84B" }}>
              <div className="text-[11px]" style={{ color: "#F5C84B" }}>کد تخفیف</div>
              {camp.code ? <>
                <div data-testid="dc-code" dir="ltr" className="text-2xl font-black tracking-widest my-0.5" style={{ color: "#FFE9A8" }}>{camp.code}</div>
                <div className="flex gap-1.5 justify-center"><button onClick={copy} className="rounded-lg px-3 py-1 text-[11px] font-black" style={{ background: "#2c2a31", color: "#F3EEE6" }}>{copied ? "کپی شد ✓" : "کپی"}</button><button onClick={() => apply(camp.code)} data-testid="dc-use" className="rounded-lg px-3 py-1 text-[11px] font-black" style={{ background: "#D91E2B", color: "#fff" }}>اعمال</button></div>
              </> : <div className="text-xs leading-6 py-2" style={{ color: "#CFC9BF" }}>کد را از مربی یا کانال بگیر</div>}
            </div>
          </div>
          <div className="rounded-2xl p-3" style={{ background: "linear-gradient(160deg,#17161A,#0B0B0D)", border: "1px solid #3a3840", animation: "dcIn .6s .2s both" }}>
            <div className="flex justify-between text-[11px] mb-2"><span style={{ color: "#FF7A8A" }} className="font-black">⏳ تا پایان تخفیف</span><span style={{ color: "#CFC9BF" }}>{faDate(camp.endsAt)}</span></div>
            <div className="flex gap-2" dir="rtl"><DcTile v={d} l="روز" /><DcTile v={h} l="ساعت" /><DcTile v={m} l="دقیقه" /><DcTile v={sc} l="ثانیه" /></div>
          </div>
        </>
      )}
      <div className="rounded-2xl p-3" style={{ background: "#17161A", border: `1px solid ${applied ? "#12914A" : "#3a3840"}` }}>
        {applied ? (
          <div className="flex items-center gap-2"><span style={{ fontSize: 22 }}>✅</span><div className="flex-1"><div className="text-sm font-black" style={{ color: "#3DE08A" }} data-testid="dc-applied">کد {applied.code} • ٪{applied.percent.toLocaleString("fa-IR")} تخفیف اعمال شد</div><div className="text-[11px]" style={{ color: "#CFC9BF" }}>قیمت‌های جدید زیر دیده می‌شن و همین مبلغ به درگاه می‌ره.</div></div><button onClick={() => { setApplied(null); setMsg(null); }} className="rounded-lg px-3 py-1.5 text-xs font-black" style={{ background: "#2c2a31", color: "#F3EEE6" }}>حذف</button></div>
        ) : (
          <>
            <div className="text-xs font-black mb-2" style={{ color: "#F3EEE6" }}>🏷 کد تخفیف داری؟</div>
            <div className="flex gap-2"><input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && apply()} dir="ltr" placeholder="CODE" data-testid="dc-input" className="flex-1 rounded-xl px-3 py-2.5 text-base font-black tracking-widest" style={{ ...F, background: "#0B0B0D", color: "#FFE9A8", border: "1px solid #3a3840", outline: "none", textTransform: "uppercase" }} /><button onClick={() => apply()} disabled={busy} data-testid="dc-apply" className="rounded-xl px-5 text-sm font-black" style={{ background: "linear-gradient(90deg,#D91E2B,#FF4A57)", color: "#fff", opacity: busy ? 0.6 : 1 }}>{busy ? "…" : "اعمال"}</button></div>
          </>
        )}
        {msg && <div className="text-xs font-bold mt-2" data-testid="dc-msg" style={{ color: msg.e ? "#FF6B76" : "#3DE08A" }}>{msg.t}</div>}
      </div>
    </div>
  );
}
function DiscountAdmin({ authToken }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [planKeys, setPlanKeys] = useState([]);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState("");
  useBackStep(Boolean(f), () => setF(null));
  const load = () => discApi(authToken, "GET", "/admin").then((r) => { if (r?.ok) { setItems(r.items); setPlanKeys(r.plans); } });
  useEffect(() => { if (open) load(); }, [open]);
  const loc = (ms) => new Date(ms - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const blank = () => ({ code: "", title: "", subtitle: "", percent: 20, startsAt: Date.now(), endsAt: Date.now() + 7 * 864e5, maxUses: 0, perUser: true, active: true, featured: true, showCode: true, plans: [] });
  const save = async () => {
    setMsg("");
    const body = { ...f, percent: Number(f.percent), maxUses: Number(f.maxUses) || 0 };
    const r = f.id ? await discApi(authToken, "PUT", "/admin/" + f.id, body) : await discApi(authToken, "POST", "/admin", body);
    if (r?.ok) { setF(null); load(); } else setMsg(r?.error || "خطا");
  };
  const toggle = async (it, k) => { await discApi(authToken, "PUT", "/admin/" + it.id, { [k]: !it[k] }); load(); };
  const del = async (it) => { await discApi(authToken, "DELETE", "/admin/" + it.id); load(); };
  const F = { fontFamily: "Vazirmatn, sans-serif" };
  const inp = { ...F, width: "100%", borderRadius: 10, border: "1px solid #3a3840", background: "#0B0B0D", color: "#F3EEE6", padding: "8px 10px", fontSize: 13, outline: "none" };
  const btn = { ...F, borderRadius: 8, padding: "5px 10px", fontSize: 11, fontWeight: 800, background: "#2c2a31", color: "#F3EEE6" };
  const lab = (t, c) => <label className="flex flex-col gap-1 text-[11px] font-bold" style={{ color: "#CFC9BF" }}>{t}{c}</label>;
  return (
    <div className="mt-4 rounded-2xl p-3" style={{ background: "#17161A", border: "1px dashed #F3EEE6", ...F, color: "#F3EEE6" }}>
      <button onClick={() => setOpen(!open)} data-testid="dc-admin-open" className="w-full flex items-center justify-between text-sm font-black"><span>🏷 مدیریت کدهای تخفیف (ادمین)</span><span>{open ? "▲" : "▼"}</span></button>
      {open && !f && (
        <div className="mt-3 flex flex-col gap-2">
          <button onClick={() => { setF(blank()); setMsg(""); }} data-testid="dc-new" style={{ ...btn, background: "#D91E2B", padding: "9px" }}>＋ کد تخفیف جدید</button>
          {items.length === 0 && <div className="text-xs text-center py-3" style={{ color: "#CFC9BF" }}>هنوز کدی نساخته‌ای.</div>}
          {items.map((it) => (
            <div key={it.id} className="rounded-xl p-2.5" style={{ background: "#0B0B0D", border: `1px solid ${it.active ? "#3a3840" : "#55252a"}` }}>
              <div className="flex items-center gap-2"><b dir="ltr" style={{ color: "#FFE9A8" }}>{it.code}</b><span className="text-xs" style={{ color: "#3DE08A" }}>٪{it.percent.toLocaleString("fa-IR")}</span><span className="text-xs flex-1 truncate">{it.title}</span>{it.featured && <span className="text-[10px] rounded-full px-2" style={{ background: "#F5C84B", color: "#0B0B0D" }}>بنر</span>}</div>
              <div className="text-[11px] mt-1" style={{ color: "#CFC9BF" }}>تا {faDate(it.endsAt)} • استفاده: {it.uses.toLocaleString("fa-IR")}{it.maxUses ? ` از ${it.maxUses.toLocaleString("fa-IR")}` : ""}</div>
              <div className="flex gap-1.5 mt-2 flex-wrap"><button style={btn} onClick={() => { setF({ ...it }); setMsg(""); }}>✎ ویرایش</button><button style={btn} onClick={() => toggle(it, "active")}>{it.active ? "غیرفعال کن" : "فعال کن"}</button><button style={btn} onClick={() => toggle(it, "featured")}>{it.featured ? "حذف از بنر" : "نمایش در بنر"}</button><button style={{ ...btn, color: "#FF6B76" }} onClick={() => del(it)}>🗑</button></div>
            </div>
          ))}
        </div>
      )}
      {open && f && (
        <div className="mt-3 flex flex-col gap-2.5" data-testid="dc-form">
          {lab("نام تخفیف (عنوان بزرگ بنر)", <input style={inp} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثلاً جشنواره یلدا" />)}
          {lab("توضیح کوتاه زیر عنوان", <input style={inp} value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} placeholder="مثلاً فقط تا آخر هفته" />)}
          <div className="flex gap-2">{lab("کد (انگلیسی)", <input dir="ltr" style={{ ...inp, textTransform: "uppercase" }} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} data-testid="dc-f-code" />)}{lab("درصد (۱ تا ۹۰)", <input type="number" style={inp} value={f.percent} onChange={(e) => setF({ ...f, percent: e.target.value })} data-testid="dc-f-percent" />)}</div>
          {lab("شروع", <input type="datetime-local" style={inp} value={loc(f.startsAt)} onChange={(e) => e.target.value && setF({ ...f, startsAt: new Date(e.target.value).getTime() })} />)}
          {lab("پایان (شمارش معکوس تا این لحظه)", <input type="datetime-local" style={inp} value={loc(f.endsAt)} onChange={(e) => e.target.value && setF({ ...f, endsAt: new Date(e.target.value).getTime() })} />)}
          {lab("حداکثر دفعات استفاده (۰ = نامحدود)", <input type="number" style={inp} value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} />)}
          <div className="text-[11px] font-bold" style={{ color: "#CFC9BF" }}>اشتراک‌هایی که کد برایشان کار می‌کند (هیچ‌کدام = همه)</div>
          <div className="flex flex-wrap gap-1.5">{planKeys.map((k) => <button key={k} onClick={() => setF({ ...f, plans: f.plans.includes(k) ? f.plans.filter((x) => x !== k) : [...f.plans, k] })} style={{ ...btn, background: f.plans.includes(k) ? "#12914A" : "#2c2a31" }}>{k}</button>)}</div>
          {[["perUser", "هر کاربر فقط یک بار بتواند استفاده کند"], ["active", "فعال"], ["featured", "نمایش بنر و شمارش معکوس برای همه"], ["showCode", "نمایش خود کد داخل بنر"]].map(([k, t]) => <label key={k} className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={Boolean(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{t}</label>)}
          <div className="flex gap-2"><button onClick={save} data-testid="dc-save" style={{ ...btn, background: "#12914A", padding: "9px 18px" }}>ذخیره</button><button onClick={() => setF(null)} style={btn}>انصراف</button></div>
          {msg && <div className="text-xs font-bold" style={{ color: "#FF6B76" }}>{msg}</div>}
        </div>
      )}
    </div>
  );
}

function SubscriptionScreen({ aPlusEnabled, onToggleAPlus, plan, planExpiresAt, authToken, isLoggedIn, onRequireLogin, onPlanConfirmed, chapterVisibility, chapterTitles, promoText, plans, isAdmin, onSavePromoText, onSavePlan, onResetPlan }) {
  const pl = mergePlans(plans);
  const [editingPlan, setEditingPlan] = useState(null); // یکی از PLAN_KEYS یا null
  useBackStep(Boolean(editingPlan), () => setEditingPlan(null));
  // اسم فصل‌ها همون اسمیه که ادمین توی صفحه‌ی اصلی گذاشته (با تغییرش، این‌جا هم خودکار عوض می‌شه)
  const chapterName = (key) => chapterTitles?.[key] || DEFAULT_CHAPTER_TITLES[key];
  const chapterNames = ["basic", "advanced", "extra"].map(chapterName).join(tr("، "));
  const [loadingPlan, setLoadingPlan] = useState(null); // "silver" | null
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(null); // کد تخفیف اعمال‌شده

  useEffect(() => {
    if (!isLoggedIn || plan !== "none") return;
    apiCheckPlanStatus(authToken).then(({ plan: confirmed, planExpiresAt: expiresAt }) => {
      if (confirmed && confirmed !== "none") onPlanConfirmed?.(confirmed, expiresAt);
    });
  }, [isLoggedIn, plan, authToken]);


  const handleBuy = async (planKey) => {
    setError("");
    if (!isLoggedIn) {
      if (onRequireLogin) { onRequireLogin(); return; }
      setError(tr("اول باید وارد حسابت بشی"));
      return;
    }
    setLoadingPlan(planKey);

    if (DEMO_MODE) {
      // چون سرور واقعی وصل نیست، خرید رو فقط شبیه‌سازی می‌کنیم تا بتونی قفل شدن/باز شدن فصل‌ها رو تست کنی
      await new Promise((r) => setTimeout(r, 500));
      const twoYearsFromNow = Date.now() + 2 * 365 * 24 * 60 * 60 * 1000;
      onPlanConfirmed?.("silver", twoYearsFromNow);
      setLoadingPlan(null);
      return;
    }

    try {
      const url = await apiCreatePayment(authToken, planKey, applied && applied.prices[planKey] ? applied.code : "");
      window.location.href = url;
    } catch (err) {
      setError(err.message || tr("اتصال به درگاه پرداخت با خطا مواجه شد"));
    } finally {
      setLoadingPlan(null);
    }
  };

  const badgeSrc = hasSub(plan) ? "assets/medal-sub-gold.webp" : "assets/medal-sub-bronze.webp";
  const badgeLabel = hasSub(plan) ? tr("اشتراک ویژه") : tr("اشتراک برنزی");

  const renderPlanBody = (k, names) => {
    const p = pl[k];
        const active = hasSub(plan);
    const loading = loadingPlan === k;
    const canBuy = true;
    const ff = { fontFamily: "Vazirmatn, sans-serif" };
    const dp = applied?.prices?.[k];
    return (
      <>
        <p style={{ ...ff, background: "linear-gradient(180deg, #FFF3B0 0%, #F5C542 45%, #B8801A 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", filter: "drop-shadow(0 0 6px rgba(255,190,50,0.45))" }} className="text-xl font-black leading-tight mb-1">
          {tr("({n} ماهه)", { n: p.months.toLocaleString(NUM_LOCALE) })}</p>
        <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0">
          {dp && <span data-testid={"old-" + k} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#9A98A0", textDecoration: "line-through", textDecorationColor: "#FF4A57", textDecorationThickness: 2 }} className="basis-full text-center text-lg font-black">{formatPrice(dp.original)}</span>}
          <span data-testid={"price-" + k} style={{ fontFamily: "Vazirmatn, sans-serif", color: "#3DE08A", textShadow: "0 0 12px rgba(61,224,138,0.45)" }} className="text-[32px] leading-tight font-black">
            {formatPrice(dp ? dp.final : p.price)}</span>
          <span style={{ ...ff, color: "#FFFFFF" }} className="text-sm font-black">{tr("تومان")}</span>
        </div>
        {p.badge !== "-" && (
          <span style={{ ...ff, color: "#39FF14" }} className="pf-neon text-sm font-black mt-0.5">
            {p.badge || tr("دسترسی کامل")}</span>
        )}
        <p style={{ ...ff, ...GRAD_WHITE, fontWeight: 800 }} className="text-xs leading-5 mt-1 mb-2">
          {p.description || tr("همه‌ی فصل‌ها ({names}) و فصل‌های آینده", { names })}
        </p>
        <div className="w-full">
          {active ? (
            <div className="rounded-xl py-2 text-center" style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,200,70,0.6)" }}>
              <span style={{ ...ff, color: "#FFFFFF" }} className="text-sm font-black">
                {tr("اشتراک تو فعاله ✓")}</span>
              {planExpiresAt && (
                <p style={{ ...ff, color: "#E9ECF2" }} className="text-xs font-bold mt-0.5">
                  {tr("معتبر تا {date}", { date: formatExpiryDate(planExpiresAt) })}</p>
              )}
            </div>
          ) : canBuy ? (
            <button
              onClick={() => handleBuy(k)}
              disabled={loading}
              style={{ ...ff, background: loading ? "#1f3a28" : "linear-gradient(135deg, #1FA855, #2fd37a)", color: loading ? "#5a7a63" : "#FFFFFF", boxShadow: loading ? "none" : "0 0 16px rgba(47,211,122,0.5)" }}
              className={`w-full rounded-xl py-2.5 font-black text-sm ${loading ? "" : "plan-cta"}`}
            >
              {loading ? tr("در حال اتصال به درگاه…") : p.buttonText || tr("خرید اشتراک")}
            </button>
          ) : (
            <button disabled style={{ ...ff, background: "rgba(107,114,128,0.5)", color: "#D5D9E0", cursor: "not-allowed" }} className="w-full rounded-xl py-2.5 font-black text-sm">
              {tr("به‌زودی فعال می‌شه")}</button>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 pt-3 pb-6" dir={APP_DIR}>
      <div className="flex flex-col items-center text-center mb-6 mt-2">
        <div className="relative flex items-center justify-center mb-3">
          <div
            className="absolute rounded-full"
            style={{
              width: "180px",
              height: "180px",
              background: "radial-gradient(circle, rgba(95,211,232,0.28) 0%, rgba(95,211,232,0.12) 45%, transparent 72%)",
              filter: "blur(2px)",
            }}
          />
          <div
            className="relative w-36 h-36 rounded-full flex items-center justify-center overflow-hidden"
            style={{
              background: "conic-gradient(from 90deg, #E8B33D, #D91E2B, #E8B33D)",
              padding: "3px",
            }}
          >
            <div className="w-full h-full rounded-full overflow-hidden" style={{ background: "#0B0B0D" }}>
              <img src={badgeSrc} alt={plan} className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
        <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-xl font-black mb-3">
          {badgeLabel}
        </h1>
        <div style={{ alignSelf: "stretch", margin: "4px -20px 12px", padding: "12px 20px", background: "transparent" }}>
          <HmBanners isAdmin={isAdmin} authToken={authToken} group="sub" fallback={<PromoBanner text={promoText} isAdmin={isAdmin} onSave={onSavePromoText} />} />
        </div>
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6", maxWidth: "280px" }} className="text-xs leading-6">
          {tr("دسترسی به دوره‌های آموزشی رو با یکی از این پلن‌ها باز کن")}</p>
      </div>

      <DiscountSection authToken={authToken} isLoggedIn={isLoggedIn} applied={applied} setApplied={setApplied} />
      <style>{PLAN_CARD_CSS + PLAN_FRAME_CSS}</style>

      {/* پلن‌ها: قاب طلایی */}
      {/* سه باکس دوره اول: زیر هم، با اسکرول عمودی صفحه، روی پس‌زمینه‌ی نوک‌مدادی */}
      <div dir={APP_DIR} style={{ margin: "0 -20px 20px", padding: "18px 20px", display: "flex", flexDirection: "column", gap: 18, background: "transparent", borderTop: "1px solid #6a6f78", borderBottom: "1px solid #1a1b1e", boxShadow: "inset 0 8px 18px rgba(0,0,0,0.35), inset 0 -8px 18px rgba(0,0,0,0.35)" }}>
        <PlanFrame img="assets/plan-first.webp" edit={isAdmin && <PlanEditButton onClick={() => setEditingPlan("silver")} />}>
          {renderPlanBody("silver", chapterNames)}
        </PlanFrame>
        <PlanFrame img="assets/plan-silver.webp" tier="silver" label={tr("نقره‌ای")} delay={0.8} edit={isAdmin && <PlanEditButton onClick={() => setEditingPlan("silver6")} />}>
          {renderPlanBody("silver6", chapterNames)}
        </PlanFrame>
        <PlanFrame img="assets/plan-bronze.webp" tier="bronze" label={tr("برنزی")} delay={1.2} edit={isAdmin && <PlanEditButton onClick={() => setEditingPlan("bronze3")} />}>
          {renderPlanBody("bronze3", chapterNames)}
        </PlanFrame>
      </div>
      {error && (
        <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#D91E2B" }} className="text-xs text-center mt-2">
          {error}
        </p>
      )}

      {isAdmin && <DiscountAdmin authToken={authToken} />}
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#55535a" }} className="text-xs text-center leading-6 mt-5">
        {tr("پرداخت از طریق درگاه امن زرین‌پال انجام می‌شود.")}</p>

      {editingPlan && (
        <PlanEditor
          planKey={editingPlan}
          initial={pl[editingPlan]}
          onSave={(value) => onSavePlan(editingPlan, value)}
          onReset={() => onResetPlan(editingPlan)}
          onClose={() => setEditingPlan(null)}
        />
      )}
    </div>
  );
}

// ---------- Screen: Coming soon placeholder ----------
function ComingSoonScreen({ title, onBack }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-8 text-center" dir={APP_DIR}>
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center mb-5"
        style={{ background: "#424245", border: "1px solid rgba(243,238,230,0.4)" }}
      >
        <BeltIcon className="w-7 h-7" style={{ color: "#F3EEE6" }} />
      </div>
      <h1 style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-lg font-black mb-2">
        {title}
      </h1>
      <p style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }} className="text-sm leading-7 mb-8">
        {tr("سرفصل‌های این بخش به‌زودی اضافه می‌شود.")}</p>
      <button
        onClick={onBack}
        style={{ fontFamily: "Vazirmatn, sans-serif", background: "#DAD6CE", color: "#0B0B0D" }}
        className="rounded-xl py-3 px-8 font-bold text-sm"
      >
        {tr("بازگشت")}</button>
    </div>
  );
}

function UserIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20c1.5-4 4-5.5 7.5-5.5s6 1.5 7.5 5.5" />
    </svg>
  );
}

function HomeIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 3l9 8h-2.5v9h-5v-6h-3v6h-5v-9H3z" />
    </svg>
  );
}

function BottomTabs({ active, onNavigate }) {
  const tab = (key, img, alt, raised) => (
    <button
      onClick={() => onNavigate?.(key)}
      aria-label={alt}
      className="flex flex-col items-center justify-self-center active:scale-95 transition-transform"
      style={{ marginTop: raised ? "-22px" : 0 }}
    >
      <img
        src={img}
        alt={alt}
        draggable={false}
        style={{
          height: raised ? 76 : 64,
          width: "auto",
          opacity: active === key ? 1 : 0.72,
          filter: active === key ? "drop-shadow(0 0 8px rgba(243,238,230,0.55))" : "none",
          transition: "all .2s",
        }}
      />
    </button>
  );
  return (
    <div
      className="relative grid pt-2 pb-2 border-t shrink-0"
      style={{ background: "#0B0B0D", borderColor: "#1c1b1f", gridTemplateColumns: "1fr 1fr 1fr" }}
      dir={APP_DIR}
    >
      {tab("profile", "assets/nav-profile.webp", tr("پنل حساب کاربری"), false)}
      {tab("home", "assets/nav-home-silver.webp", "home", true)}
      {tab("subscription", "assets/nav-sub.webp", tr("اشتراک"), false)}
    </div>
  );
}

// ---------- یادآور تمرین: اسم جلسه‌ی بعدی ----------
const CHAPTER_ORDER = ["basic", "advanced", "extra", "fight", "fightb", "partner", "focus"];
const PLACEHOLDER_LESSON_TITLE = tr("در انتظار محتوا");
const REMINDER_NOTIFICATION_ID = 1001;

// کاربر آخرین بار کدوم جلسه رو باز کرده، جلسه‌ی بعدیش کدومه؟
// - اگه هنوز هیچ جلسه‌ای باز نکرده: اولین جلسه‌ی مسیر
// - اگه آخر یه فصل باشه: اولین جلسه‌ی فصل بعدی (فقط فصل‌هایی که برای کاربر در دسترسن و محتوا دارن)
// - اگه چیزی بعدش نمونده: null
function computeNextLesson(lastLesson, chaptersByKey, availableKeys) {
  const isReal = (it) => Boolean(it && it.t && it.t !== PLACEHOLDER_LESSON_TITLE);
  const toResult = (key, it) => ({ curriculumKey: key, n: it.n, title: it.t });
  const firstRealOfChaptersAfter = (afterIndex) => {
    for (let i = afterIndex + 1; i < CHAPTER_ORDER.length; i++) {
      const key = CHAPTER_ORDER[i];
      if (!availableKeys.includes(key)) continue;
      const first = (chaptersByKey[key] || [])[0];
      if (isReal(first)) return toResult(key, first);
    }
    return null;
  };

  if (!lastLesson) return firstRealOfChaptersAfter(-1);

  const items = chaptersByKey[lastLesson.curriculumKey] || [];
  const following = items.find((it) => it.n === lastLesson.n + 1);
  if (isReal(following)) return toResult(lastLesson.curriculumKey, following);
  return firstRealOfChaptersAfter(CHAPTER_ORDER.indexOf(lastLesson.curriculumKey));
}

function buildReminderText(next) {
  if (!next) {
    return { title: tr("وقت مرور تمرینه 🥊"), body: tr("همه‌ی جلسه‌های فعلی رو دیدی؛ امروز یه مرور سریع تمرین‌های قبلی بکن") };
  }
  return {
    title: tr("وقت تمرینه 🥊"),
    body: tr("جلسه‌ی {n}: «{title}» منتظرته", { n: next.n.toLocaleString(NUM_LOCALE), title: next.title }),
  };
}

// نزدیک‌ترین زمان آینده‌ی ساعت انتخاب‌شده (امروز یا فردا)
function nextReminderDate(timeStr) {
  const [hh, mm] = String(timeStr || "18:00").split(":").map(Number);
  const now = new Date();
  const target = new Date();
  target.setHours(Number.isNaN(hh) ? 18 : hh, Number.isNaN(mm) ? 0 : mm, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target;
}

let browserReminderTimer = null;

// لغو یادآور زمان‌بندی‌شده (موقع خروج از حساب، تا یادآور کاربر قبلی برای حساب بعدی نیاد)
async function cancelReminder() {
  clearTimeout(browserReminderTimer);
  const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
  if (!LocalNotifications) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_NOTIFICATION_ID }] });
  } catch {
    // مهم نیست
  }
}

// یادآور رو (دوباره) تنظیم می‌کنه. askPermission فقط وقتی true باشه که کاربر خودش دکمه‌ی «تنظیم» رو زده
// خروجی: "scheduled" | "denied" | "invalid"
async function armReminder(timeStr, next, askPermission) {
  if (!/^\d{1,2}:\d{2}$/.test(String(timeStr || ""))) return "invalid";
  const target = nextReminderDate(timeStr);
  const text = buildReminderText(next);

  // روی خود گوشی: نوتیفیکیشن واقعی اندروید که حتی وقتی اپ بسته‌ست هم نمایش داده می‌شه
  const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
  if (LocalNotifications) {
    try {
      let perm = await LocalNotifications.checkPermissions();
      if (perm.display !== "granted" && askPermission) perm = await LocalNotifications.requestPermissions();
      if (perm.display !== "granted") return "denied";
      await LocalNotifications.cancel({ notifications: [{ id: REMINDER_NOTIFICATION_ID }] });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: REMINDER_NOTIFICATION_ID,
            title: text.title,
            body: text.body,
            schedule: { at: target, allowWhileIdle: true },
            smallIcon: "ic_stat_glove",
          },
        ],
      });
      return "scheduled";
    } catch {
      // اگه پلاگین در دسترس نبود (مثلاً پیش‌نمایش مرورگری)، برو سراغ روش مرورگر
    }
  }

  // فالبک پیش‌نمایش/مرورگر (بدون Capacitor)
  if (askPermission && typeof Notification !== "undefined" && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      // اگه درخواست مجوز رد شد، همچنان با الرت ساده کار می‌کنه
    }
  }
  clearTimeout(browserReminderTimer);
  browserReminderTimer = setTimeout(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(text.title, { body: text.body, icon: SPLASH_LOGO_SRC });
        return;
      } catch {
        // برو سراغ الرت ساده
      }
    }
    alert(`${text.title}\n${text.body}`);
  }, target.getTime() - Date.now());
  return "scheduled";
}

// ---------- سبز شدن زنجیره‌ای جلسه‌ها (پلکانی) ----------
// جلسه‌ی n هر فصل فقط وقتی «دیده‌شده» حساب می‌شه که همه‌ی جلسه‌های قبلیِ همون فصل (از شماره‌ی ۱) دیده شده باشن.
// مثلاً کاربر تا ۷ دیده؛ ویدیوی ۲۰ رو ببینه سبز نمی‌شه. بعد از ۷ فقط ۸ می‌تونه سبز بشه، بعد ۹ و همین‌طور.
// جلسه‌ای که هنوز ویدیو نداره (ادمین آپلود نکرده) زنجیره رو قفل نمی‌کنه.
const CHAPTER_ITEMS = {
  basic: CURRICULUM_BASIC,
  advanced: CURRICULUM_ADVANCED,
  extra: CURRICULUM_EXTRA,
  fight: CURRICULUM_FIGHT,
  fightb: CURRICULUM_FIGHT,
  partner: CURRICULUM_PARTNER,
  focus: CURRICULUM_FOCUS,
};

// آیا الان مجازه جلسه‌ی n این فصل «دیده‌شده» ثبت بشه؟ (یعنی همه‌ی جلسه‌های قبلیِ دارای ویدیو دیده شدن)
function canCompleteLesson(storedCompleted, videos, curriculumKey, n) {
  const items = CHAPTER_ITEMS[curriculumKey] || [];
  for (const it of items) {
    if (it.n >= n) break;
    const key = `${curriculumKey}-${it.n}`;
    if (videos?.[key] && !storedCompleted[key]) return false;
  }
  return true;
}

// از روی چیزی که ذخیره شده، فقط زنجیره‌ی پیوسته از شماره‌ی ۱ هر فصل رو «سبز» حساب می‌کنه
// (درصد پیشرفت، مدال‌ها، تعداد جلسات و رنگ مربع‌ها همه از همین استفاده می‌کنن)
function computeChainedCompletions(storedCompleted, videos) {
  const out = {};
  for (const [curriculumKey, items] of Object.entries(CHAPTER_ITEMS)) {
    for (const it of items) {
      const key = `${curriculumKey}-${it.n}`;
      if (storedCompleted[key]) out[key] = true;
      else if (videos?.[key]) break; // اولین جلسه‌ی دیده‌نشده‌ی دارای ویدیو، زنجیره رو قطع می‌کنه
    }
  }
  return out;
}

// ده جلسه‌ی اول فصل سوم هرکدوم ۲٪، بقیه‌ی جلسات هرکدوم ۱٪
function computeProgressPercent(completedLessons) {
  let percent = 0;
  for (const key of Object.keys(completedLessons)) {
    const [curriculumKey, nStr] = key.split("-");
    const n = Number(nStr);
    percent += curriculumKey === "extra" && n <= 10 ? 2 : 1;
  }
  return Math.min(percent, 100);
}

// مسیر برگشت هر صفحه با دکمه‌ی برگشت گوشی رو مشخص می‌کنه.
// type "root" یعنی اینجا دیگه جای برگشتی نیست - دو بار پشت‌سرهم زدن یعنی خروج کامل از اپ.
function getHardwareBackDestination(step, activeLesson, isAdmin, activeSupportIdentifier) {
  switch (step) {
    case "otp":
      return { type: "step", step: "signup" };
    case "curriculum-basic":
    case "curriculum-advanced":
    case "curriculum-extra":
    case "curriculum-fight":
    case "curriculum-fightb":
    case "curriculum-partner":
    case "curriculum-focus":
    case "profile":
    case "stats":
    case "subscription":
      return { type: "step", step: "home" };
    case "lesson":
      return { type: "step", step: `curriculum-${activeLesson?.curriculumKey || "basic"}` };
    case "timer":
    case "drills":
    case "programs":
    case "journey":
    case "boxsci":
    case "reminder":
    case "info-gear":
    case "info-tips":
    case "info-about":
    case "info-privacy":
    case "shops":
    case "info-faq":
    case "info-coach":
    case "info-rules":
    case "admin-users":
    case "admin-update":
    case "admin-announce":
    case "support-inbox":
    case "support-list":
      return { type: "stepAndMenu", step: "home" };
    case "support-chat":
      return { type: "step", step: isAdmin ? "support-inbox" : "support-list" };
    default:
      return { type: "root" };
  }
}

function App() {
  useFonts();
  useDisableZoom();
  const [step, setStep] = useState("splash"); // splash | signup | otp | home | profile
  const [contact, setContact] = useState("");
  const [contactMethod, setContactMethod] = useState("email"); // "email" | "phone"
  const [legacyAuth, setLegacyAuth] = useState(false); // true = صفحه‌ی ورود با ایمیل/کد پیامکی (روش قبلی)
  const [code, setCode] = useState(["", "", "", ""]);
  const [videos, setVideos] = useState({}); // key: `${curriculumKey}-${n}` -> permanent URL
  const [activeLesson, setActiveLesson] = useState(null); // { curriculumKey, item }
  const [authToken, setAuthToken] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [shopsOn, setShopsOn] = useState(false);
  useEffect(() => { if (authToken && !authUser?.isGuest) shopsApi(authToken, "GET", "").then((r) => { if (r?.ok) setShopsOn(r.enabled); }); }, [authToken]);
  useBackStep(privacyOpen, () => setPrivacyOpen(false));
  const [offOpen, setOffOpen] = useState(false);
  useBackStep(offOpen, () => setOffOpen(false));
  useEffect(() => { window.__openOffline = () => setOffOpen(true); return () => { window.__openOffline = null; }; }, []);
  useEffect(() => { window.__openPrivacy = () => setPrivacyOpen(true); return () => { window.__openPrivacy = null; }; }, []);
  useEffect(() => { setActivityAccount(authUser?.identifier || "guest", authToken); }, [authUser?.identifier, authToken]);
  const [bootGate, setBootGate] = useState("checking"); // checking | offline | ok
  const [gateChecking, setGateChecking] = useState(false);
  const runBootCheck = async (reloadOnOk) => {
    setGateChecking(true);
    const ok = await checkServerReachable();
    setGateChecking(false);
    if (ok) { if (reloadOnOk) { try { window.location.reload(); return; } catch {} } setBootGate("ok"); }
    else setBootGate("offline");
  };
  useEffect(() => { runBootCheck(false); }, []);
  const [sessionChecked, setSessionChecked] = useState(false); // تا وقتی بررسی نشده، هیچ صفحه‌ای (نه ورود نه خانه) نشون داده نمی‌شه
  const [completedLessons, setCompletedLessons] = useState({}); // key: `${curriculumKey}-${n}` -> true
  const [profileName, setProfileName] = useState("");
  const [profileImage, setProfileImage] = useState(null);
  const [practiceSeconds, setPracticeSeconds] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [programsCat, setProgramsCat] = useState(null);
  useEffect(() => { if (step !== "programs") setProgramsCat(null); }, [step]);
  const [deviceId, setDeviceId] = useState(null);
  const [lessonTitlesRaw, setLessonTitles] = useState({}); // key: `${curriculumKey}-${n}` -> عنوان ویرایش‌شده
  const [memberCount, setMemberCount] = useState(0);
  const [realMemberCount, setRealMemberCount] = useState(null); // فقط برای ادمین پر می‌شه
  const [adminStats, setAdminStats] = useState(null); // آمار تفکیکی (مهمان / ثابت / اشتراک فعال)؛ فقط برای ادمین
  const [videosStatus, setVideosStatus] = useState("loading"); // "loading" | "ok" | "error" (لیست ویدیوها از سرور)
  const [coachChapter, setCoachChapter] = useState(null); // null = صفحه‌ی سه باکسِ کمک مربی | "basic" | "advanced" | "extra" | "legacy"
  const [plansRaw, setPlans] = useState(DEFAULT_PLANS); // قیمت و متن باکس‌های اشتراک
  const [appUpdateRaw, setAppUpdate] = useState(DEFAULT_APP_UPDATE);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  // پیام بروزرسانی روزی یک بار نشون داده می‌شه (روز میلادی محلی)
  const todayKey = useMemo(() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }, []);
  const [updateSeenDay] = useState(() => { try { return localStorage.getItem("appUpdateSeenDay") || ""; } catch { return ""; } });
  const [appBuild, setAppBuild] = useState(0);
  useEffect(() => { loadAppBuild().then(setAppBuild); }, []);
  const [promoTextRaw, setPromoText] = useState(""); // متن تبلیغاتی صفحه‌ی اشتراک (خالی = پیش‌فرض)
  const [chapterVisibility, setChapterVisibility] = useState({ fight: false, fightb: false, partner: false, focus: false });
  const [aPlusEnabled, setAPlusEnabled] = useState(false); // دوره A+ پیش‌فرض مخفیه تا ادمین فعالش کنه
  const [chapterTitlesRaw, setChapterTitles] = useState({});
  const [contentOverridesRaw, setContentOverrides] = useState({});
  // ترجمه‌ی خودکار متن‌های ویرایش‌شده‌ی ادمین (برای ادمین، متن اصلی نشون داده می‌شه)
  const [dynVer, setDynVer] = useState(0);
  useEffect(() => {
    if (APP_LANG === "fa") return;
    AppStorage.get(`dyn-tr-${APP_LANG}`).then((v) => {
      try { if (v) { Object.assign(DYN_TABLE, JSON.parse(v)); setDynVer((x) => x + 1); } } catch {}
    });
  }, []);
  const showRaw = Boolean(authUser?.isAdmin);
  const T = (v) => (showRaw ? v : dynTr(v));
  const lessonTitles = useMemo(() => T(lessonTitlesRaw), [lessonTitlesRaw, dynVer, showRaw]);
  const plans = useMemo(() => T(plansRaw), [plansRaw, dynVer, showRaw]);
  const appUpdate = useMemo(() => T(appUpdateRaw), [appUpdateRaw, dynVer, showRaw]);
  const updateVisible = step === "home" && appUpdate.enabled && appBuild > 0 && Number(appUpdate.latest) > appBuild;
  useEffect(() => {
    if (updateVisible) { try { localStorage.setItem("appUpdateSeenDay", todayKey); } catch {} }
  }, [updateVisible, todayKey]);
  const promoText = useMemo(() => T(promoTextRaw), [promoTextRaw, dynVer, showRaw]);
  const chapterTitles = useMemo(() => T(chapterTitlesRaw), [chapterTitlesRaw, dynVer, showRaw]);
  const contentOverrides = useMemo(() => T(contentOverridesRaw), [contentOverridesRaw, dynVer, showRaw]); // متن‌های ویرایش‌شده‌ی ادمین (نکات / سوالات / مربی / قوانین / درباره)
  const [supportMessages, setSupportMessages] = useState([]);
  const [supportChats, setSupportChats] = useState([]); // کاربر: گفتگوهای خودش | ادمین: گفتگوهای تب فعلی
  const [supportCounts, setSupportCounts] = useState({ open: 0, closed: 0 });
  const [supportDefaultMsg, setSupportDefaultMsg] = useState(""); // پیام پیش‌فرضی که ادمین برای پشتیبانی تنظیم کرده
  const [supportTab, setSupportTab] = useState("open"); // تب صندوق ادمین: "open" | "closed"
  const [activeChat, setActiveChat] = useState(null); // { id (null = گفتگوی جدید)، status, identifier? }
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportError, setSupportError] = useState("");
  const [activeSupportIdentifier, setActiveSupportIdentifier] = useState(null); // null = گفتگوی خودِ کاربر
  const [supportStatus, setSupportStatus] = useState(null); // null | "pending" | "answered" - برای نقطه‌ی رنگی روی گزینه‌ی پشتیبانی توی منو
  const [exitHint, setExitHint] = useState(false);
  const lastPersistedPracticeRef = useRef(0);
  const lastBackPressRef = useRef(0);
  const [lastBasic, setLastBasic] = useState(null); // آخرین جلسه‌ی فصل ۱ که دیده شده (برای باکس «ادامه تمرین» هوم)
  const [lastLesson, setLastLesson] = useState(null); // آخرین جلسه‌ای که کاربر بازش کرده: { curriculumKey, n }
  useEffect(() => {
    if (step !== "info-coach") setCoachChapter(null);
  }, [step]);

  const [reminder, setReminder] = useState({ enabled: false, time: "18:00" });
  const [remindersLoaded, setRemindersLoaded] = useState(false);

  // دکمه‌ی برگشت فیزیکی/اشاره‌ای گوشی: توی هر صفحه یه قدم برمی‌گرده عقب،
  // فقط توی صفحه‌ی اصلی دوبار پشت‌سرهم زدنش باعث خروج کامل از اپ می‌شه.
  // از ref استفاده می‌کنیم تا فقط یه‌بار (موقع باز شدن اپ) لیسنر ثبت بشه، نه هر بار عوض شدن صفحه.
  // مسیر طی‌شده: برگشت گوشی همون صفحه‌ی قبلی رو می‌آره
  const navRef = useRef({ step, menuOpen });
  const histRef = useRef([]);
  const goingBackRef = useRef(false);
  useEffect(() => {
    const prev = navRef.current;
    navRef.current = { step, menuOpen };
    if (prev.step === step) return;
    if (goingBackRef.current) { goingBackRef.current = false; if (step === "home") histRef.current = []; return; }
    if (step === "home" || step === "signup" || step === "splash") { histRef.current = []; return; }
    const i = histRef.current.findIndex((h) => h.step === step);
    if (i >= 0) histRef.current = histRef.current.slice(0, i);
    else histRef.current.push(prev);
  });
  const lastEventRef = useRef(0);

  const backStateRef = useRef({ step, activeLesson, menuOpen, isAdmin: authUser?.isAdmin, activeSupportIdentifier, coachChapter });
  backStateRef.current = { step, activeLesson, menuOpen, isAdmin: authUser?.isAdmin, activeSupportIdentifier, coachChapter };

  useEffect(() => {
    const runBackAction = () => {
      // اندروید برای هر بار فشردن دو رویداد می‌فرسته؛ دومی رو نادیده بگیر
      if (Date.now() - lastEventRef.current < 250) return;
      lastEventRef.current = Date.now();
      const { step: curStep, activeLesson: curLesson, menuOpen: curMenuOpen, isAdmin: curIsAdmin, activeSupportIdentifier: curSupportId } = backStateRef.current;
      if (curMenuOpen) {
        setMenuOpen(false);
        return;
      }
      if (BACK_STACK.length) {
        BACK_STACK[BACK_STACK.length - 1]();
        return;
      }
      if (curStep === "info-coach" && backStateRef.current.coachChapter) {
        setCoachChapter(null);
        return;
      }
      const prev = histRef.current.pop();
      if (prev) {
        goingBackRef.current = true;
        setStep(prev.step);
        if (prev.menuOpen) setMenuOpen(true);
        return;
      }
      const dest = getHardwareBackDestination(curStep, curLesson, curIsAdmin, curSupportId);
      if (dest.type === "step") {
        setStep(dest.step);
        return;
      }
      if (dest.type === "stepAndMenu") {
        setStep(dest.step);
        setMenuOpen(true);
        return;
      }
      // root: دو بار پشت‌سرهم توی ۲ ثانیه یعنی خروج کامل
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        window.Capacitor?.Plugins?.App?.exitApp?.();
      } else {
        lastBackPressRef.current = now;
        setExitHint(true);
        setTimeout(() => setExitHint(false), 2000);
      }
    };

    let removeListener = null;
    let cancelled = false;

    // راه اصلی: پلاگین App خود Capacitor
    Promise.resolve(window.Capacitor?.Plugins?.App?.addListener?.("backButton", runBackAction))
      .then((handle) => {
        if (cancelled) handle?.remove?.();
        else removeListener = () => handle?.remove?.();
      })
      .catch(() => {});

    // راه پشتیبان: برخی نسخه‌های Capacitor برای سازگاری با کوردوا این ایونت رو هم می‌شنون
    document.addEventListener("backbutton", runBackAction, false);

    const web = !window.Capacitor?.isNativePlatform?.();
    let armed = false;
    const arm = () => { if (!armed) { window.history.pushState({ nb: 1 }, ""); armed = true; } };
    const onPop = () => {
      armed = false;
      const before = lastBackPressRef.current;
      const wasExit = Date.now() - before < 2000;
      runBackAction();
      if (wasExit && lastBackPressRef.current === before && !BACK_STACK.length && backStateRef.current.step === "home" && !backStateRef.current.menuOpen) window.history.back();
      else arm();
    };
    if (web) { document.addEventListener("pointerdown", arm, true); window.addEventListener("popstate", onPop); }

    return () => {
      cancelled = true;
      removeListener?.();
      document.removeEventListener("backbutton", runBackAction, false);
      document.removeEventListener("pointerdown", arm, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);


  // ساخت/بازیابی شناسه‌ی یکتای همین دستگاه (برای قفل تک‌دستگاهی)
  useEffect(() => {
    getOrCreateDeviceId().then(setDeviceId);
  }, []);

  // اگه کاربر قبلاً (تا ۳۰ روز پیش) روی همین دستگاه وارد شده، مستقیم ببرش خانه
  // نکته: تا این بررسی تموم نشه هیچ صفحه‌ای رندر نمی‌شه، وگرنه یه لحظه صفحه‌ی ورود دیده می‌شه و بعد خونه - همون باگی که رفع شد
  useEffect(() => {
    (async () => {
      const minDelay = new Promise((resolve) => setTimeout(resolve, 5000)); // تاخیر مصنوعی تا نوار لودینگ کامل دیده بشه
      const [session] = await Promise.all([loadSession(), minDelay]);
      if (session) {
        setAuthToken(session.token);
        setAuthUser(session.user);
        setStep("home");
      } else if ((await AppStorage.get("guest-mode")) === "1") {
        setAuthUser(GUEST_USER);
        setStep("home");
      }
      setSessionChecked(true);
    })();
  }, []);

  // اگه توکن روی سرور نامعتبر شد (منقضی/دستکاری‌شده)، از همه‌جا خارجش کن
  useEffect(() => {
    onAuthFailure = () => {
      setAuthToken(null);
      setAuthUser(null);
      setStep("signup");
      clearSession();
    };
    return () => {
      onAuthFailure = null;
    };
  }, []);

  // لیست ویدیوها + عنوان‌های ویرایش‌شده‌ی جلسات + عدد «اعضای فعال» + فصل‌های باز شده؛
  // این‌ها برای همه یکسانن و روی سرور ذخیره می‌شن
  const loadVideoList = () => {
    apiFetchVideos(authToken).then((list) => {
      if (list) {
        const withAlias = { ...list };
        Object.keys(list).forEach((k) => { if (k.startsWith("fight-")) { const a = "fightb-" + k.slice(6); if (!withAlias[a]) withAlias[a] = list[k]; } });
        setVideos(withAlias);
        setVideosStatus("ok");
      } else {
        // اگه قبلاً یه‌بار موفق گرفته بودیم، همون لیست قبلی می‌مونه
        setVideosStatus((prev) => (prev === "ok" ? "ok" : "error"));
      }
    });
  };

  const handleRetryVideos = () => {
    setVideosStatus("loading");
    loadVideoList();
  };

  // لینک ویدیوها موقتیه (۴ ساعت)؛ با عوض شدن ورود/اشتراک و هر ۳ ساعت و وقتی اپ دوباره دیده می‌شه تازه می‌شه
  useEffect(() => {
    const lastLoad = { t: Date.now() };
    loadVideoList();
    const refresh = () => { lastLoad.t = Date.now(); loadVideoList(); };
    const iv = setInterval(refresh, 3 * 60 * 60 * 1000);
    const onVis = () => { if (document.visibilityState === "visible" && Date.now() - lastLoad.t > 60 * 60 * 1000) refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", onVis); };
  }, [authToken, authUser?.plan, authUser?.isAdmin]);

  // لمس اعلان پیام جدید پشتیبانی (نوار بالای گوشی) ← باز شدن صفحه‌ی همون گفتگو
  const supportTapRef = useRef(() => {});
  const pendingSupportTapRef = useRef(null);
  useEffect(() => {
    const LN = window.Capacitor?.Plugins?.LocalNotifications;
    if (!LN || !LN.addListener) return;
    let handle = null;
    let gone = false;
    Promise.resolve(LN.addListener("localNotificationActionPerformed", (ev) => {
      const extra = ev && ev.notification && ev.notification.extra;
      if (extra && extra.kind === "support") supportTapRef.current(extra);
    })).then((h) => { if (gone) { try { h.remove(); } catch {} } else handle = h; }).catch(() => {});
    return () => { gone = true; try { handle && handle.remove(); } catch {} };
  }, []);

  // هشدار پیام جدید پشتیبانی: فقط برای ادمین. اپ ادمین هر ۲۰ ثانیه چک می‌کنه (باز یا پس‌زمینه) و نوتیفیکیشن محلی نشون می‌ده
  useEffect(() => {
    if (!authToken || !authUser?.isAdmin || DEMO_MODE) return;
    let stopped = false;
    let busy = false;
    const LN = window.Capacitor?.Plugins?.LocalNotifications;
    const KEY = "support_alert_last_id";
    const readLast = () => { try { const v = Number(localStorage.getItem(KEY)); return localStorage.getItem(KEY) !== null && Number.isFinite(v) && v >= 0 ? v : -1; } catch { return -1; } };
    const writeLast = (v) => { try { localStorage.setItem(KEY, String(v)); } catch {} };
    const notify = async (alerts) => {
      const title = tr("پیام جدید پشتیبانی");
      const body = alerts.length > 1 ? tr("{n} پیام جدید از کاربران رسیده", { n: alerts.length }) : alerts[0].message;
      // با لمس اعلان: اگه همه‌ی پیام‌ها مال یک گفتگو بودن همون گفتگو باز می‌شه، وگرنه صندوق پشتیبانی
      const lastA = alerts[alerts.length - 1];
      const sameChat = alerts.every((x) => x.chatId === lastA.chatId);
      const extra = { kind: "support", chatId: sameChat ? lastA.chatId : null, identifier: sameChat ? lastA.identifier : null };
      if (LN) {
        try {
          let perm = await LN.checkPermissions();
          if (perm.display !== "granted") perm = await LN.requestPermissions();
          if (perm.display !== "granted") return;
          await LN.schedule({ notifications: [{ id: 7100 + (alerts[alerts.length - 1].id % 800), title, body, smallIcon: "ic_stat_glove", extra, schedule: { at: new Date(Date.now() + 500), allowWhileIdle: true } }] });
        } catch {}
        return;
      }
      if (typeof Notification !== "undefined") {
        try {
          if (Notification.permission === "default") await Notification.requestPermission();
          if (Notification.permission === "granted") {
            const n = new Notification(title, { body });
            n.onclick = () => { try { window.focus(); n.close(); } catch {} supportTapRef.current(extra); };
          }
        } catch {}
      }
    };
    const tick = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const after = readLast();
        const data = await supportApi(authToken, `admin/alerts?after=${after}`);
        if (stopped) return;
        if (after >= 0 && data.alerts?.length) await notify(data.alerts);
        if (data.lastId > after) writeLast(data.lastId);
      } catch {} finally { busy = false; }
    };
    tick();
    const iv = setInterval(tick, 20000);
    const onVis = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stopped = true; clearInterval(iv); document.removeEventListener("visibilitychange", onVis); };
  }, [authToken, authUser?.isAdmin]);

  const loadPublicData = () => {
    loadVideoList();
    apiFetchLessonTitles().then(setLessonTitles);
    apiFetchMemberCount().then(setMemberCount);
    apiFetchChapterVisibility().then(setChapterVisibility);
    apiFetchAPlus().then(setAPlusEnabled);
    apiFetchChapterTitles().then(setChapterTitles);
    apiFetchPromoText().then(setPromoText);
    apiFetchAppUpdate().then(setAppUpdate);
    apiFetchPlans().then(setPlans);
    apiFetchContent().then(setContentOverrides);
    apiFetchDynTranslations().then((m) => {
      if (m) { Object.assign(DYN_TABLE, m); setDynVer((x) => x + 1); }
    });
  };

  const handleSaveContent = async (section, value) => {
    const saved = await apiSaveContent(authToken, section, value);
    setContentOverrides((prev) => ({ ...prev, [section]: saved }));
  };

  const handleResetContent = async (section) => {
    await apiResetContent(authToken, section);
    setContentOverrides((prev) => {
      const next = { ...prev };
      delete next[section];
      return next;
    });
  };

  const handleSavePlan = async (key, plan) => {
    setPlans(await apiSavePlan(authToken, key, plan));
  };

  const handleResetPlan = async (key) => {
    setPlans(await apiResetPlan(authToken, key));
  };

  const handleSavePromoText = async (text) => {
    const saved = await apiSetPromoText(authToken, text);
    setPromoText(saved);
  };

  // وقتی اپ می‌ره پس‌زمینه، تغییرات پیشرفت فوراً به سرور فرستاده می‌شه
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
        flushSync();
      }
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, []);

  // وقتی پروفایل یا صفحه‌ی اشتراک باز می‌شه، وضعیت و تاریخ پایان اشتراک از سرور تازه گرفته می‌شه
  useEffect(() => {
    if ((step !== "profile" && step !== "subscription") || !authToken) return;
    apiFetchPlanStatus(authToken).then((status) => {
      if (!status) return;
      setAuthUser((u) => {
        if (!u || (u.plan === status.plan && (u.planExpiresAt || null) === (status.planExpiresAt || null))) return u;
        const next = { ...u, plan: status.plan, planExpiresAt: status.planExpiresAt };
        saveSession(authToken, next);
        return next;
      });
    });
  }, [step, authToken]);

  // عدد واقعی کاربرها - فقط اگه کاربر ادمینه (برای بقیه اصلاً درخواستی فرستاده نمی‌شه)
  const loadAdminStats = () => {
    if (!authUser?.isAdmin || !authToken) return;
    apiFetchAdminStats(authToken).then((stats) => {
      if (stats) {
        setRealMemberCount(stats.totalUsers);
        setAdminStats(stats);
      }
    });
  };

  // موقع باز شدن اپ
  useEffect(() => {
    loadPublicData();
  }, []);

  // تعداد کل مخاطبان خودش به‌روز می‌شه (هر ۶۰ ثانیه، وقتی اپ جلوی چشمه)
  useEffect(() => {
    const iv = setInterval(() => { if (document.visibilityState === "visible") apiFetchMemberCount().then(setMemberCount); }, 60000);
    return () => clearInterval(iv);
  }, []);

  // حضور آنلاین: تا وقتی اپ جلوی چشم کاربره (غیر ادمین) هر ۳۰ ثانیه پینگ می‌فرسته؛ ادمین حساب نمی‌شه
  useEffect(() => {
    if (DEMO_MODE || authUser?.isAdmin) return;
    let cid = "";
    try { cid = localStorage.getItem("presence_cid") || ""; if (!cid) { cid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9_-]/g, ""); localStorage.setItem("presence_cid", cid); } } catch { cid = String(Math.random()).slice(2) + Date.now(); }
    // هر دستگاه با clientId خودش پینگ می‌ده. وقتی اپ میره پس‌زمینه یا بسته میشه، خروج صریح می‌فرسته تا عدد فوری درست بشه
    // (پنجره‌ی انقضا فقط برای وقتیه که اپ بی‌صدا کشته شده باشه).
    let inForeground = document.visibilityState === "visible";
    const send = (path, withAuth) => fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(withAuth && authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
      body: JSON.stringify({ clientId: cid }),
      keepalive: true,
    }).catch(() => {});
    const ping = () => { if (inForeground) send("/presence/ping", true); };
    const leave = () => { inForeground = false; send("/presence/leave", false); };
    const onForeground = () => { inForeground = true; ping(); };
    const onVis = () => { if (document.visibilityState === "visible") onForeground(); else leave(); };
    ping();
    const iv = setInterval(ping, 30000);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", leave);
    let stateHandle = null;
    try {
      const CapApp = window.Capacitor?.Plugins?.App;
      if (CapApp?.addListener) Promise.resolve(CapApp.addListener("appStateChange", (st) => { if (st?.isActive) onForeground(); else leave(); })).then((h) => { stateHandle = h; }).catch(() => {});
    } catch {}
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", leave);
      try { stateHandle?.remove?.(); } catch {}
    };
  }, [authUser?.isAdmin, authToken]);

  // ادمین: عدد آنلاین‌ها هر ۱۵ ثانیه تازه می‌شه
  useEffect(() => {
    if (!authUser?.isAdmin || !authToken || DEMO_MODE) return;
    const iv = setInterval(() => { if (document.visibilityState === "visible") loadAdminStats(); }, 15000);
    return () => clearInterval(iv);
  }, [authUser?.isAdmin, authToken]);

  useEffect(() => {
    if (!authUser?.isAdmin) {
      setRealMemberCount(null);
      setAdminStats(null);
    }
    loadAdminStats();
  }, [authUser?.isAdmin, authToken]);

  // هر بار که ادمین منوی کناری رو باز می‌کنه، عدد تازه گرفته می‌شه
  useEffect(() => {
    if (menuOpen) loadAdminStats();
  }, [menuOpen]);

  // اگه اینترنت قطع/ضعیف بود و برگشت، دوباره از سرور می‌گیریم (وگرنه کاربر «ویدیو اضافه نشده» می‌دید)
  const appConnectivity = useConnectivity();
  const prevAppConnectivityRef = useRef(appConnectivity);
  useEffect(() => {
    const was = prevAppConnectivityRef.current;
    prevAppConnectivityRef.current = appConnectivity;
    if (was !== "ok" && appConnectivity === "ok") {
      loadPublicData();
      loadAdminStats();
      // اینترنت برگشت: پیشرفت‌های ارسال‌نشده بره، و اگه اولین دریافت از سرور انجام نشده بود دوباره تلاش بشه
      if (accountIdRef.current && loadedAccountRef.current === accountIdRef.current) {
        if (!serverSyncedRef.current) reconcileProgress(accountIdRef.current);
        else flushSync();
      }
    }
  }, [appConnectivity]);

  const handleRenameLesson = async (curriculumKey, n, newTitle) => {
    const key = `${curriculumKey}-${n}`;
    const saved = await apiSetLessonTitle(curriculumKey, n, newTitle, authToken);
    setLessonTitles((prev) => ({ ...prev, [key]: saved }));
  };

  const handleRenameChapter = async (curriculumKey, newTitle) => {
    const saved = await apiSetChapterTitle(curriculumKey, newTitle, authToken);
    setChapterTitles((prev) => ({ ...prev, [curriculumKey]: saved }));
  };

  const handleSetMemberCount = async (newCount) => {
    const saved = await apiSetMemberCount(newCount, authToken);
    setMemberCount(saved);
  };

  const handleToggleAPlus = async (enabled) => {
    const saved = await apiSetAPlus(enabled, authToken);
    setAPlusEnabled(saved);
  };

  const handleToggleChapterVisibility = async (key, visible) => {
    const saved = await apiSetChapterVisibility(key, visible, authToken);
    setChapterVisibility((prev) => ({ ...prev, [key]: saved }));
  };

  const refreshSupportStatus = async () => {
    if (!authToken || authUser?.isGuest) {
      setSupportStatus(null);
      return;
    }
    try {
      if (authUser?.isAdmin) {
        const { chats } = await apiAdminChats(authToken, "open");
        if (chats.length === 0) setSupportStatus(null);
        else if (chats.some((c) => c.lastSender === "user")) setSupportStatus("pending");
        else setSupportStatus("answered");
      } else {
        const open = (await apiMyChats(authToken)).filter((c) => c.status === "open");
        if (open.length === 0) setSupportStatus(null);
        else if (open.some((c) => c.lastSender === "user")) setSupportStatus("pending");
        else setSupportStatus("answered");
      }
    } catch {
      // خطای شبکه - نقطه‌ی رنگی فعلی رو دست‌نخورده می‌ذاریم
    }
  };

  // موقع ورود کاربر (یا ادمین)، وضعیت پشتیبانی رو می‌گیریم تا نقطه‌ی رنگی روی گزینه‌ی منو نشون داده بشه
  useEffect(() => {
    refreshSupportStatus();
  }, [authToken, authUser?.isAdmin]);

  // پیام پیش‌فرض پشتیبانی: هر بار وارد صفحه‌های پشتیبانی می‌شیم تازه گرفته می‌شه
  useEffect(() => {
    if (!authToken || DEMO_MODE || authUser?.isGuest) return;
    if (step !== "support-list" && step !== "support-inbox" && step !== "support-chat") return;
    let alive = true;
    apiSupportDefaultMessage(authToken).then((m) => { if (alive) setSupportDefaultMsg(m); }).catch(() => {});
    return () => { alive = false; };
  }, [step, authToken]);

  // ----- کاربر: صفحه‌ی اول پشتیبانی (لیست گفتگوهای فعال و بسته‌شده) -----
  const openSupportList = async () => {
    setActiveChat(null);
    setActiveSupportIdentifier(null);
    setStep("support-list");
    setSupportLoading(true);
    setSupportError("");
    try {
      const chats = await apiMyChats(authToken);
      setSupportChats(chats);
      const open = chats.filter((c) => c.status === "open");
      setSupportStatus(open.length === 0 ? null : open.some((c) => c.lastSender === "user") ? "pending" : "answered");
    } catch (err) {
      setSupportError(err.message || tr("دریافت لیست گفتگوها با خطا مواجه شد"));
    } finally {
      setSupportLoading(false);
    }
  };

  const openMyChat = async (chat) => {
    setActiveChat({ id: chat.id, status: chat.status });
    setActiveSupportIdentifier(null);
    setSupportMessages([]);
    setSupportError("");
    setStep("support-chat");
    try {
      const data = await apiMyChat(authToken, chat.id);
      setSupportMessages(data.messages || []);
      setActiveChat({ id: chat.id, status: data.chat?.status || chat.status });
    } catch (err) {
      setSupportError(err.message || tr("دریافت گفتگو با خطا مواجه شد"));
    }
  };

  const startNewChat = () => {
    setActiveChat({ id: null, status: "open" });
    setActiveSupportIdentifier(null);
    setSupportMessages([]);
    setSupportError("");
    setStep("support-chat");
  };

  // ----- ادمین: صندوق گفتگوها با دو تب «فعال» و «بسته‌شده» -----
  const openSupportInbox = async (tab = supportTab) => {
    setSupportTab(tab);
    setActiveChat(null);
    setActiveSupportIdentifier(null);
    setStep("support-inbox");
    setSupportLoading(true);
    setSupportError("");
    try {
      const data = await apiAdminChats(authToken, tab);
      setSupportChats(data.chats || []);
      setSupportCounts(data.counts || { open: 0, closed: 0 });
      if (tab === "open") {
        const list = data.chats || [];
        setSupportStatus(list.length === 0 ? null : list.some((c) => c.lastSender === "user") ? "pending" : "answered");
      }
    } catch (err) {
      setSupportError(err.message || tr("دریافت لیست گفتگوها با خطا مواجه شد"));
    } finally {
      setSupportLoading(false);
    }
  };

  const openAdminChat = async (chat) => {
    setActiveChat({ id: chat.id, status: chat.status, identifier: chat.identifier });
    setActiveSupportIdentifier(chat.identifier);
    setSupportMessages([]);
    setSupportError("");
    setStep("support-chat");
    try {
      const data = await apiAdminChat(authToken, chat.id);
      setSupportMessages(data.messages || []);
      setActiveChat({ id: chat.id, status: data.chat?.status || chat.status, identifier: chat.identifier });
    } catch (err) {
      setSupportError(err.message || tr("دریافت گفتگو با خطا مواجه شد"));
    }
  };

  const handleChatStatus = async (action) => {
    if (!activeChat?.id) return;
    await apiAdminChatStatus(authToken, activeChat.id, action);
    setActiveChat((c) => (c ? { ...c, status: action === "close" ? "closed" : "open" } : c));
    refreshSupportStatus();
  };

  const handleOpenSupport = () => {
    if (authUser?.isGuest) { handleLeaveGuest(); return; }
    if (authUser?.isAdmin) openSupportInbox("open");
    else openSupportList();
  };

  // لمس اعلان پشتیبانی: اگه هنوز وارد نشده‌ایم (اپ تازه باز شده)، بعد از ورود انجام می‌شه
  supportTapRef.current = (extra) => {
    if (!authToken || !authUser?.isAdmin) { pendingSupportTapRef.current = extra; return; }
    pendingSupportTapRef.current = null;
    setMenuOpen(false);
    if (extra && extra.chatId !== null && extra.chatId !== undefined && extra.chatId !== "") {
      openAdminChat({ id: extra.chatId, status: "open", identifier: extra.identifier });
    } else {
      openSupportInbox("open");
    }
  };
  useEffect(() => {
    if (authToken && authUser?.isAdmin && pendingSupportTapRef.current) supportTapRef.current(pendingSupportTapRef.current);
  }, [authToken, authUser?.isAdmin]);

  const handleInviteFriends = async (kind = "android") => {
    const isWeb = kind === "web";
    const INVITE_SHARE_TEXT = isWeb ? INVITE_SHARE_WEB_TEXT : INVITE_SHARE_TEXT_ANDROID;
    const INVITE_SHARE_URL = isWeb ? WEB_APP_URL : INVITE_SHARE_URL_ANDROID;
    try {
      const NativeShare = window.Capacitor?.Plugins?.Share;
      if (NativeShare?.share) {
        await NativeShare.share({
          title: INVITE_SHARE_TITLE,
          text: INVITE_SHARE_TEXT,
          url: INVITE_SHARE_URL,
          dialogTitle: tr("دعوت از دوستان"),
        });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: INVITE_SHARE_TITLE, text: INVITE_SHARE_TEXT, url: INVITE_SHARE_URL });
        return;
      }
      await navigator.clipboard.writeText(`${INVITE_SHARE_TEXT} ${INVITE_SHARE_URL}`);
      window.alert(tr("متن دعوت کپی شد؛ می‌تونی الان برای دوستت بفرستیش."));
    } catch {
      // کاربر دیالوگ اشتراک‌گذاری رو لغو کرده - نیازی به نمایش خطا نیست
    }
  };

  const handleSendSupportMessage = async (text) => {
    if (!activeChat) return;
    try {
      if (authUser?.isAdmin && activeChat.id) {
        await apiAdminChatReply(authToken, activeChat.id, text);
        setSupportMessages((prev) => [...prev, { sender: "admin", message: text, createdAt: Date.now() }]);
        refreshSupportStatus();
        return;
      }
      let botReply;
      if (!activeChat.id) {
        // اولین پیام: گفتگوی جدید ساخته می‌شه
        const data = await apiStartChat(authToken, text);
        botReply = data.botReply || null;
        setActiveChat({ id: data.chat.id, status: "open" });
      } else {
        const data = await apiChatSend(authToken, activeChat.id, text);
        botReply = data.botReply || null;
      }
      setSupportMessages((prev) => {
        const next = [...prev, { sender: "user", message: text, createdAt: Date.now() }];
        if (botReply) next.push(botReply);
        return next;
      });
      // اگه ربات جواب داد یعنی همون لحظه پاسخ داده شده، وگرنه هنوز منتظر پشتیبانه
      setSupportStatus(botReply ? "answered" : "pending");
    } catch (err) {
      if (err.code === "CHAT_CLOSED") setActiveChat((c) => (c ? { ...c, status: "closed" } : c));
      throw err;
    }
  };

  // آرایه‌های اصلی رو با عنوان‌های احتمالاً ویرایش‌شده ترکیب می‌کنیم
  const curriculumBasicMerged = CURRICULUM_BASIC.map((it) => ({
    ...it,
    t: lessonTitles[`basic-${it.n}`] || it.t,
  }));
  const curriculumAdvancedMerged = CURRICULUM_ADVANCED.map((it) => ({
    ...it,
    t: lessonTitles[`advanced-${it.n}`] || it.t,
  }));
  const curriculumExtraMerged = CURRICULUM_EXTRA.map((it) => ({
    ...it,
    t: lessonTitles[`extra-${it.n}`] || it.t,
  }));
  const curriculumFightMerged = CURRICULUM_FIGHT.map((it) => ({
    ...it,
    t: lessonTitles[`fight-${it.n}`] || it.t,
  }));
  const curriculumFightbMerged = CURRICULUM_FIGHT.map((it) => ({
    ...it,
    t: lessonTitles[`fightb-${it.n}`] || lessonTitles[`fight-${it.n}`] || it.t,
  }));
  const curriculumPartnerMerged = CURRICULUM_PARTNER.map((it) => ({
    ...it,
    t: lessonTitles[`partner-${it.n}`] || it.t,
  }));
  const curriculumFocusMerged = CURRICULUM_FOCUS.map((it) => ({
    ...it,
    t: lessonTitles[`focus-${it.n}`] || it.t,
  }));

  // ---- اطلاعات جدا برای هر حساب ----
  // با عوض شدن حساب (خروج / ورود با حساب دیگه) اطلاعات حساب قبلی از حافظه پاک می‌شه
  // و اطلاعات همون حسابِ جدید از روی گوشی لود می‌شه.
  const accountId = authUser?.identifier || null;
  const accountIdRef = useRef(null);
  window.__isAdminViewer = Boolean(authUser?.isAdmin);
  useEffect(() => { if (accountId) AppStorage.set("offlib-owner", accountId); }, [accountId]);
  accountIdRef.current = accountId;
  const loadedAccountRef = useRef(null);

  // ذخیره‌ی اطلاعات حساب فعلی (فقط بعد از این‌که اطلاعات همین حساب لود شده؛ تا چیزی روی اطلاعات حساب دیگه نشینه)
  const saveAccountData = (base, value) => {
    const id = accountIdRef.current;
    if (!id || loadedAccountRef.current !== id) return;
    return AppStorage.set(accountKey(id, base), value);
  };

  // ---- ذخیره‌ی پیشرفت روی سرور ----
  // روی گوشی (کش) + سرور: با عوض کردن گوشی، پیشرفت از سرور برمی‌گرده.
  // تغییرها اول توی صف (روی گوشی) نگه داشته می‌شن و بعد به سرور می‌رن؛ اگه اینترنت نبود، بعداً خودکار ارسال می‌شن.
  const authTokenRef = useRef(null);
  authTokenRef.current = authToken;
  const completedRef = useRef({});
  completedRef.current = completedLessons;
  const practiceRef = useRef(0);
  practiceRef.current = practiceSeconds;
  const lastLessonRef = useRef(null);
  lastLessonRef.current = lastLesson;
  const profileNameRef = useRef("");
  profileNameRef.current = profileName;
  const profileImageRef = useRef(null);
  profileImageRef.current = profileImage;
  const syncPendingRef = useRef({});
  const syncTimerRef = useRef(null);
  const syncingRef = useRef(false);
  const serverSyncedRef = useRef(false);

  const persistPending = () => saveAccountData("sync-pending", JSON.stringify(syncPendingRef.current));

  const flushSync = async () => {
    const id = accountIdRef.current;
    const token = authTokenRef.current;
    if (!id || !token || loadedAccountRef.current !== id || syncingRef.current) return;
    if (Object.keys(syncPendingRef.current).length === 0) return;
    syncingRef.current = true;
    const sent = syncPendingRef.current;
    syncPendingRef.current = {};
    const result = await apiPutProgress(token, sent);
    syncingRef.current = false;
    if (accountIdRef.current !== id) return; // حساب عوض شده؛ نسخه‌ی ذخیره‌شده‌ی صف برای همون حساب می‌مونه
    if (!result) syncPendingRef.current = mergePendingSync(sent, syncPendingRef.current);
    persistPending();
    if (result && Object.keys(syncPendingRef.current).length > 0) scheduleSync(300);
  };

  const scheduleSync = (delay = 1500, keepExisting = false) => {
    if (keepExisting && syncTimerRef.current) return;
    clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      syncTimerRef.current = null;
      flushSync();
    }, delay);
  };

  const queueSync = (partial, delay = 1500, keepExisting = false) => {
    syncPendingRef.current = mergePendingSync(syncPendingRef.current, partial);
    persistPending();
    scheduleSync(delay, keepExisting);
  };

  // موقع ورود (یا باز شدن اپ): اول چیزهایی که قبلاً ارسال نشده می‌رن، بعد پیشرفت سرور گرفته و با اطلاعات این گوشی ادغام می‌شه
  const reconcileProgress = async (id) => {
    const token = authTokenRef.current;
    if (!token || accountIdRef.current !== id) return;
    if (Object.keys(syncPendingRef.current).length > 0) await flushSync();
    const server = await apiFetchProgress(token);
    if (!server || accountIdRef.current !== id) return;

    const mergedCompleted = { ...server.completed, ...completedRef.current };
    const mergedPractice = Math.max(server.practiceSeconds || 0, practiceRef.current);
    const mergedLast = server.lastLesson || lastLessonRef.current;
    const mergedName = server.profile?.name || profileNameRef.current;
    const mergedImage = profileImageRef.current; // عکس فقط محلیه (روی سرور ذخیره نمی‌شه)

    setCompletedLessons(mergedCompleted);
    saveAccountData("completed-lessons", JSON.stringify(mergedCompleted));
    setPracticeSeconds(mergedPractice);
    lastPersistedPracticeRef.current = mergedPractice;
    saveAccountData("practice-seconds", String(mergedPractice));
    if (mergedLast) {
      setLastLesson(mergedLast);
      saveAccountData("last-lesson", JSON.stringify(mergedLast));
    }
    setProfileName(mergedName || "");
    setProfileImage(mergedImage || null);
    if (mergedName || mergedImage) saveAccountData("profile-info", JSON.stringify({ name: mergedName || "", image: mergedImage || null }));

    // چیزی که فقط روی این گوشی بود (مثلاً پیشرفت قبل از این آپدیت) به سرور می‌ره
    const push = {};
    const onlyLocal = Object.keys(mergedCompleted).filter((key) => !server.completed?.[key]);
    if (onlyLocal.length > 0) push.completed = Object.fromEntries(onlyLocal.map((key) => [key, true]));
    if (mergedPractice > (server.practiceSeconds || 0)) push.practiceSeconds = mergedPractice;
    if (!server.lastLesson && mergedLast) push.lastLesson = mergedLast;
    if (!server.profile?.name && mergedName) push.profile = { name: mergedName };
    serverSyncedRef.current = true;
    if (Object.keys(push).length > 0) queueSync(push, 200);
  };

  useEffect(() => {
    loadedAccountRef.current = null;
    serverSyncedRef.current = false;
    clearTimeout(syncTimerRef.current);
    syncTimerRef.current = null;
    syncPendingRef.current = {};
    setRemindersLoaded(false);
    setCompletedLessons({});
    setPracticeSeconds(0);
    lastPersistedPracticeRef.current = 0;
    setProfileName("");
    setProfileImage(null);
    setLastLesson(null);
    setLastBasic(null);
    setReminder({ enabled: false, time: "18:00" });
    if (!accountId) {
      cancelReminder();
      return;
    }

    let cancelled = false;
    (async () => {
      await purgeLegacyAccountData();
      const [lastRaw, reminderRaw, completedRaw, practiceRaw, profileRaw, pendingRaw, lastBasicRaw] = await Promise.all(
        ACCOUNT_DATA_KEYS.map((key) => AppStorage.get(accountKey(accountId, key)))
      );
      if (cancelled) return;
      const parse = (raw) => {
        try {
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null; // مقدار خراب بود، نادیده می‌گیریم
        }
      };
      const last = parse(lastRaw);
      if (last?.curriculumKey && last?.n) setLastLesson(last);
      const lb = parse(lastBasicRaw);
      if (lb?.n) setLastBasic(lb); else if (last?.curriculumKey === "basic" && last?.n) setLastBasic({ n: last.n });
      const savedReminder = parse(reminderRaw);
      if (savedReminder?.time) setReminder({ enabled: Boolean(savedReminder.enabled), time: savedReminder.time });
      const completed = parse(completedRaw);
      if (completed && typeof completed === "object") setCompletedLessons(completed);
      const seconds = Number(practiceRaw) || 0;
      setPracticeSeconds(seconds);
      lastPersistedPracticeRef.current = seconds;
      const profile = parse(profileRaw);
      if (profile?.name) setProfileName(profile.name);
      if (profile?.image) setProfileImage(profile.image);
      const pending = parse(pendingRaw);
      if (pending && typeof pending === "object") syncPendingRef.current = pending;
      loadedAccountRef.current = accountId;
      setRemindersLoaded(true);
      // پیشرفت واقعی از سرور (با عوض کردن گوشی همین‌جا برمی‌گرده)
      completedRef.current = completed && typeof completed === "object" ? completed : {};
      practiceRef.current = seconds;
      lastLessonRef.current = last?.curriculumKey && last?.n ? last : null;
      profileNameRef.current = profile?.name || "";
      profileImageRef.current = profile?.image || null;
      reconcileProgress(accountId);
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  // جلسه‌ی بعدی کاربر: فصل‌های جدید فقط وقتی حساب می‌شن که برای کاربر باز شده باشن (یا ادمین باشه)
  const availableChapterKeys = [
    "basic",
    "advanced",
    "extra",
    ...NEW_CHAPTER_KEYS.filter((k) => authUser?.isAdmin || (aPlusEnabled && chapterVisibility?.[k])),
  ];
  const nextLesson = computeNextLesson(
    lastLesson,
    {
      basic: curriculumBasicMerged,
      advanced: curriculumAdvancedMerged,
      extra: curriculumExtraMerged,
      fight: curriculumFightMerged,
      fightb: curriculumFightbMerged,
      partner: curriculumPartnerMerged,
      focus: curriculumFocusMerged,
    },
    availableChapterKeys
  );
  // باکس «ادامه تمرین» هوم فقط به پیشرفت فصل ۱ وصله: بعد از آخرین جلسه‌ی دیده‌شده‌ی فصل ۱؛ دیدن جلسه‌های فصل‌های دیگه روش اثر نداره
  const heroLesson = (() => {
    const items = curriculumBasicMerged || [];
    const isReal = (it) => Boolean(it && it.t && it.t !== PLACEHOLDER_LESSON_TITLE);
    // اولین جلسه‌ی فصل ۱ که هنوز کامل دیده نشده (سبز نشده)؛ جلسه‌ی نیمه‌دیده هم همین حساب می‌شه
    const chained = computeChainedCompletions(completedLessons, videos);
    const pick = items.find((it) => isReal(it) && !chained[`basic-${it.n}`]);
    if (isReal(pick)) return { curriculumKey: "basic", n: pick.n, title: pick.t };
    return nextLesson;
  })();

  // هر بار که کاربر جلسه‌ی دیگه‌ای باز کنه (یا اسم جلسه عوض شه یا اپ دوباره باز شه)، متن نوتیف با جلسه‌ی بعدیِ تازه دوباره تنظیم می‌شه
  // اعلان‌های ادمین: موقع باز شدن اپ (و برگشت به اپ) اعلان‌های جدید رو می‌گیره و زمان‌بندی می‌کنه
  useEffect(() => {
    syncAnnouncements();
    const onVis = () => { if (document.visibilityState === "visible") syncAnnouncements(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (!remindersLoaded || !reminder.enabled) return;
    armReminder(reminder.time, nextLesson, false);
  }, [remindersLoaded, reminder.enabled, reminder.time, nextLesson?.curriculumKey, nextLesson?.n, nextLesson?.title]);

  const handleDisableReminder = async () => {
    await cancelReminder();
    const next = { ...reminder, enabled: false };
    setReminder(next);
    saveAccountData("reminder", JSON.stringify(next));
  };

  const handleSetReminder = async (time) => {
    const status = await armReminder(time, nextLesson, true);
    if (status !== "scheduled") return status;
    const next = { enabled: true, time };
    setReminder(next);
    saveAccountData("reminder", JSON.stringify(next));
    return status;
  };

  const handlePracticeTick = () => {
    setPracticeSeconds((s) => {
      const next = s + 1;
      // برای جلوگیری از ذخیره‌ی مکرر، هر ۱۰ ثانیه یک‌بار ذخیره می‌کنیم
      if (next - lastPersistedPracticeRef.current >= 10) {
        lastPersistedPracticeRef.current = next;
        saveAccountData("practice-seconds", String(next));
        queueSync({ practiceSeconds: next }, 30000, true); // حداکثر هر ۳۰ ثانیه یک‌بار به سرور
      }
      return next;
    });
  };

  const saveProfileInfo = async (next) => {
    await saveAccountData("profile-info", JSON.stringify(next));
  };

  const handleNameChange = (name) => {
    setProfileName(name);
    saveProfileInfo({ name, image: profileImage });
    queueSync({ profile: { name } });
  };

  const handleImageChange = (image) => {
    // عکس پروفایل فقط روی همین گوشی می‌مونه و عمداً به سرور فرستاده نمی‌شه
    setProfileImage(image);
    saveProfileInfo({ name: profileName, image });
  };

  const openLesson = (curriculumKey, item) => {
    // ادمین خودش همیشه به همه‌ی فصل‌ها دسترسی داره، نیازی به خرید اشتراک نداره
    const hasAccess = authUser?.isAdmin || hasSub(authUser?.plan);
    if (item.n > FREE_LESSONS_COUNT && !hasAccess) {
      setStep("subscription");
      return;
    }
    const record = { curriculumKey, n: item.n };
    setLastLesson(record);
    if (curriculumKey === "basic") { setLastBasic({ n: item.n }); saveAccountData("last-basic", JSON.stringify({ n: item.n })); }
    saveAccountData("last-lesson", JSON.stringify(record));
    queueSync({ lastLesson: record });
    setActiveLesson({ curriculumKey, item });
    setStep("lesson");
  };

  const lessonKey = activeLesson ? `${activeLesson.curriculumKey}-${activeLesson.item.n}` : null;

  // فقط زنجیره‌ی پیوسته از جلسه‌ی ۱ هر فصل سبز/شمرده می‌شه
  const effectiveCompleted = computeChainedCompletions(completedLessons, videos);

  const handleLessonComplete = async () => {
    if (!lessonKey || completedLessons[lessonKey]) return; // قبلاً شمرده شده
    // زنجیره‌ای: اگه جلسه‌های قبلی این فصل هنوز کامل دیده نشدن، این جلسه سبز/شمرده نمی‌شه
    if (!canCompleteLesson(completedLessons, videos, activeLesson.curriculumKey, activeLesson.item.n)) return;
    const updated = { ...completedLessons, [lessonKey]: true };
    setCompletedLessons(updated);
    logActivity("lesson", { min: 5 });
    await saveAccountData("completed-lessons", JSON.stringify(updated));
    queueSync({ completed: { [lessonKey]: true } });
  };

  const handleSendOtp = async () => {
    if (DEMO_MODE) {
      setStep("otp");
      return;
    }
    await apiSendOtp(contact, contactMethod);
    setStep("otp");
  };

  const handleResendOtp = async () => {
    if (DEMO_MODE) return;
    await apiSendOtp(contact, contactMethod);
  };

  const handleVerifyOtp = async (typedCode, force) => {
    if (DEMO_MODE) {
      const normalized = normalizeIdentifier(contact, contactMethod);
      const demoUser = { identifier: normalized, isAdmin: DEMO_ADMIN_IDENTIFIERS.includes(normalized), plan: "none" };
      setAuthToken("demo-token");
      setAuthUser(demoUser);
      setStep("home");
      saveSession("demo-token", demoUser);
      return;
    }
    const data = await apiVerifyOtp(contact, contactMethod, typedCode, deviceId, force);
    AppStorage.remove("guest-mode");
    setAuthToken(data.token);
    setAuthUser(data.user);
    setStep("home");
    saveSession(data.token, data.user);
  };

  // ورود/ثبت‌نام/بازیابی رمز با شماره موبایل + رمز عبور (نتیجه‌ی موفق از سرور)
  const handleAuthSuccess = (data) => {
    AppStorage.remove("guest-mode");
    setAuthToken(data.token);
    setAuthUser(data.user);
    setStep("home");
    saveSession(data.token, data.user);
  };

  const handleUseLegacyAuth = (prefillPhone) => {
    if (prefillPhone) {
      setContactMethod("phone");
      setContact(prefillPhone);
    }
    setLegacyAuth(true);
  };

  // هر ۲۰ ثانیه چک می‌کنیم که آیا حساب هنوز روی همین دستگاهه یا یه گوشی دیگه واردش شده
  useEffect(() => {
    if (!authToken || DEMO_MODE || !deviceId) return;
    const id = setInterval(async () => {
      const active = await apiCheckSession(authToken, deviceId);
      if (!active) {
        clearInterval(id);
        alert(tr("اپلیکیشن بر روی دستگاه دیگر فعال است"));
        setAuthToken(null);
        setAuthUser(null);
        setStep("signup");
        clearSession();
      }
    }, 20000);
    return () => clearInterval(id);
  }, [authToken, deviceId]);

  // ورود به‌عنوان مهمان: بدون پیامک و بدون ثبت‌نام؛ فقط محتوای رایگان، پیشرفت فقط روی همین گوشی
  const handleGuestLogin = () => {
    setAuthToken(null);
    setAuthUser(GUEST_USER);
    setStep("home");
    AppStorage.set("guest-mode", "1");
    apiGuestVisit(deviceId);
  };
  // مهمان وقتی می‌خواد وارد حساب بشه یا بخره
  const handleLeaveGuest = () => {
    AppStorage.remove("guest-mode");
    setAuthUser(null);
    setAuthToken(null);
    setMenuOpen(false);
    setStep("signup");
  };

  const handleLogout = async () => {
    AppStorage.set("offlib-owner", "");
    if (authUser?.isGuest) { handleLeaveGuest(); return; }
    // قبل از خروج، تغییرات ارسال‌نشده‌ی پیشرفت رو (حداکثر ۲.۵ ثانیه) به سرور می‌فرستیم
    clearTimeout(syncTimerRef.current);
    syncTimerRef.current = null;
    await Promise.race([flushSync(), new Promise((resolve) => setTimeout(resolve, 2500))]);
    setAuthToken(null);
    setAuthUser(null);
    setLegacyAuth(false);
    setContact("");
    setCode(["", "", "", ""]);
    setStep("signup");
    clearSession();
  };

  return (
    <div
      className="w-full"
      style={{
        height: "100vh",
        background:
          "radial-gradient(circle at 50% 0%, #1a1418 0%, #0B0B0D 55%)",
        touchAction: "pan-y",
      }}
    >
        <style>{`
          @keyframes screenPunchIn {
            0% { opacity: 0; transform: scale(1.08); }
            100% { opacity: 1; transform: scale(1); }
          }
          .screen-enter {
            animation: screenPunchIn 200ms ease-out both;
          }
          @keyframes activeDotPulse {
            0% { box-shadow: 0 0 0 0 rgba(77,163,255,0.55); }
            70% { box-shadow: 0 0 0 6px rgba(77,163,255,0); }
            100% { box-shadow: 0 0 0 0 rgba(77,163,255,0); }
          }
          .active-dot {
            animation: activeDotPulse 1.8s ease-out infinite;
          }
        `}</style>
        <IosInstallHint />
        <GuideLayer step={step} menuOpen={menuOpen} name={profileName} />
        <AchievementToast />
        {offOpen && <OfflineLibrary user={authUser} authToken={authToken} onBack={() => setOffOpen(false)} videos={videos} visibility={chapterVisibility}
          chapters={["extra", "basic", "advanced", "fight", "fightb", "partner", "focus"].map((key) => ({ key, title: chapterTitles?.[key] || DEFAULT_CHAPTER_TITLES[key], items: ({ extra: curriculumExtraMerged, basic: curriculumBasicMerged, advanced: curriculumAdvancedMerged, fight: curriculumFightMerged, fightb: curriculumFightbMerged, partner: curriculumPartnerMerged, focus: curriculumFocusMerged })[key] || [] }))} />}
        {privacyOpen && <div className="fixed inset-0 flex flex-col" style={{ zIndex: 6500, background: "#0B0B0D" }}><PrivacyScreen authToken={authToken} onBack={() => setPrivacyOpen(false)} /></div>}
        <PhoneMock bgImage={getScreenBackground(step)} fullBg={usesHomeBg(step)} pencil={!(usesHomeBg(step) || step === "subscription" || step === "profile" || step === "lesson" || (typeof step === "string" && step.startsWith("curriculum-")))}>
          <TopNotch />
          <NetworkBanner />
          {bootGate === "offline" ? (
            <OfflineGateScreen checking={gateChecking} onRetry={() => runBootCheck(true)} />
          ) : bootGate === "checking" ? (
            <div className="flex-1" style={{ background: "#0B0B0D" }} />
          ) : (
          <div key={step} className="screen-enter flex-1 flex flex-col min-h-0">
          {step === "splash" && (
            <SplashScreen loading={!sessionChecked} onStart={() => setStep("signup")} />
          )}
          {step === "signup" && !legacyAuth && (
            <PasswordAuthFlow deviceId={deviceId} onSuccess={handleAuthSuccess} onUseLegacy={handleUseLegacyAuth} onGuest={handleGuestLogin} />
          )}
          {step === "signup" && legacyAuth && (
            <SignupScreen
              contact={contact}
              setContact={setContact}
              method={contactMethod}
              setMethod={setContactMethod}
              onSubmit={handleSendOtp}
              onUsePassword={() => setLegacyAuth(false)}
            />
          )}
          {step === "otp" && (
            <OtpScreen
              contact={contact}
              method={contactMethod}
              code={code}
              setCode={setCode}
              onVerify={{
                next: handleVerifyOtp,
                resend: handleResendOtp,
                back: () => setStep("signup"),
              }}
            />
          )}
          {step === "home" && (
            <HomeScreen
              shopsOn={shopsOn}
              onNavigate={setStep}
              menuOpen={menuOpen}
              setMenuOpen={setMenuOpen}
              onLogout={handleLogout}
              isAdmin={Boolean(authUser?.isAdmin)}
              memberCount={memberCount}
              realMemberCount={realMemberCount}
              adminStats={adminStats}
              accountName={profileName}
              accountContact={authUser?.identifier}
              isGuest={Boolean(authUser?.isGuest)}
              onGuestLogin={handleLeaveGuest}
              onOpenAccount={() => {
                if (authUser?.isGuest) { handleLeaveGuest(); return; }
                setMenuOpen(false);
                setStep("profile");
              }}
              onSetMemberCount={handleSetMemberCount}
              aPlusEnabled={aPlusEnabled}
              onToggleAPlus={handleToggleAPlus}
              chapterVisibility={chapterVisibility}
              onToggleChapterVisibility={handleToggleChapterVisibility}
              onOpenSupport={handleOpenSupport}
              chapterTitles={chapterTitles}
              supportStatus={supportStatus}
              onInviteFriends={handleInviteFriends}
              completed={effectiveCompleted}
              nextLesson={heroLesson}
              plan={authUser?.plan || "none"}
              authToken={authToken}
              onOpenProgramCat={(id) => { setProgramsCat(id); setStep("programs"); }}
              onContinue={() => {
                const byKey = { basic: curriculumBasicMerged, advanced: curriculumAdvancedMerged, extra: curriculumExtraMerged, fight: curriculumFightMerged, fightb: curriculumFightbMerged, partner: curriculumPartnerMerged, focus: curriculumFocusMerged };
                const item = heroLesson ? (byKey[heroLesson.curriculumKey] || []).find((i) => i.n === heroLesson.n) : null;
                if (item) openLesson(heroLesson.curriculumKey, item); else setStep("journey");
              }}
            />
          )}
          {step === "home" && appUpdate.enabled && appBuild > 0 && Number(appUpdate.latest) > appBuild && (appUpdate.force || (!updateDismissed && updateSeenDay !== todayKey)) && (
            <UpdateModal update={appUpdate} onLater={() => setUpdateDismissed(true)} />
          )}
          {step === "admin-announce" && <AdminAnnounceScreen authToken={authToken} onBack={() => { setStep("home"); setMenuOpen(true); }} />}
          {step === "admin-update" && (
            <AdminUpdateScreen
              update={appUpdate}
              build={appBuild}
              authToken={authToken}
              onCheck={async () => { const u = await apiCheckAppUpdate(authToken); setAppUpdate(u); return u; }}
              onSave={async (u) => { const saved = await apiSaveAppUpdate(authToken, u); setAppUpdate(saved); }}
              onBack={() => { setStep("home"); setMenuOpen(true); }}
            />
          )}
          {step === "reminder" && (
            <ReminderScreen
              reminder={reminder}
              nextLesson={nextLesson}
              onSet={handleSetReminder}
              onDisable={handleDisableReminder}
              onBack={() => { setStep("home"); setMenuOpen(true); }}
            />
          )}
          {step === "boxsci" && <BoxingScienceScreen onBack={() => { setStep("home"); setMenuOpen(true); }} />}
          {step === "journey" && <JourneyScreen isAdmin={Boolean(authUser?.isAdmin)} isGuest={Boolean(authUser?.isGuest)} plan={authUser?.plan || "none"} authToken={authToken} accountId={authUser?.identifier} onSubscribe={() => setStep("subscription")} onBack={() => { setStep("home"); setMenuOpen(true); }} />}
          {step === "programs" && (
            <ProgramsScreen initialCat={programsCat} isAdmin={Boolean(authUser?.isAdmin)} authToken={authToken} plan={authUser?.plan || "none"} onSubscribe={() => setStep("subscription")} onBack={() => { setStep("home"); setMenuOpen(true); }} />
          )}
          {step === "timer" && (
            <TimerScreen onBack={() => { setStep("home"); setMenuOpen(true); }} />
          )}
          {step === "drills" && (
            <DrillsScreen isAdmin={Boolean(authUser?.isAdmin)} isPaid={authUser?.plan === "silver" || authUser?.plan === "gold"} plan={authUser?.plan || "none"} accountId={authUser?.identifier} onSubscribe={() => setStep("subscription")} authToken={authToken} onBack={() => { setStep("home"); setMenuOpen(true); }} />
          )}
          {step === "info-gear" && (
            <InfoScreen
              title={tr("وسایل بوکس")}
              items={GEAR_ITEMS}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "info-tips" && (
            <EditableContent
              kind="tips"
              title={tr("نکات کلیدی")}
              items={contentOverrides.tips || TIPS_ITEMS}
              isAdmin={Boolean(authUser?.isAdmin)}
              onSave={(v) => handleSaveContent("tips", v)}
              onReset={() => handleResetContent("tips")}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "stats" && <StatsScreen onBack={() => setStep("home")} />}
          {step === "shops" && <ShopsScreen isAdmin={Boolean(authUser?.isAdmin)} authToken={authToken} accountId={authUser?.identifier} onSupport={handleOpenSupport} onOpenChat={(id) => openMyChat({ id, status: "open" })} onEnabledChange={setShopsOn} onBack={() => { setStep("home"); setMenuOpen(true); }} />}
          {step === "addresses" && <AddressesScreen authToken={authToken} isGuest={Boolean(authUser?.isGuest)} onBack={() => { setStep("home"); setMenuOpen(true); }} />}
          {step === "info-privacy" && <PrivacyScreen authToken={authToken} onBack={() => { setStep("home"); setMenuOpen(true); }} />}
          {step === "info-about" && (
            <EditableContent
              kind="paragraph"
              title={tr("درباره آکادمی Naseri")}
              paragraph={contentOverrides.about || buildAboutText(resolveChapterTitles(chapterTitles))}
              isAdmin={Boolean(authUser?.isAdmin)}
              onSave={(v) => handleSaveContent("about", v)}
              onReset={() => handleResetContent("about")}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "info-faq" && (
            <EditableContent
              kind="qa"
              title={tr("سوالات متداول")}
              items={contentOverrides.faq || buildFaqItems(resolveChapterTitles(chapterTitles))}
              isAdmin={Boolean(authUser?.isAdmin)}
              onSave={(v) => handleSaveContent("faq", v)}
              onReset={() => handleResetContent("faq")}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "info-coach" &&
            (() => {
              const chapterNames = resolveChapterTitles(chapterTitles);
              const itemsFor = (k) => contentOverrides[`coach_${k}`] || COACH_BY_CHAPTER[k];
              const goHome = () => {
                setStep("home");
                setMenuOpen(true);
              };
              if (!coachChapter) {
                return (
                  <CoachHub
                    chapterNames={chapterNames}
                    counts={Object.fromEntries(COACH_CHAPTER_KEYS.map((k) => [k, itemsFor(k).length]))}
                    legacyCount={Array.isArray(contentOverrides.coach) ? contentOverrides.coach.length : 0}
                    onOpen={setCoachChapter}
                    onBack={goHome}
                  />
                );
              }
              const section = coachChapter === "legacy" ? "coach" : `coach_${coachChapter}`;
              return (
                <EditableContent
                  key={coachChapter}
                  kind="qa"
                  title={coachChapter === "legacy" ? tr("سایر موارد") : chapterNames[coachChapter]}
                  items={coachChapter === "legacy" ? contentOverrides.coach || [] : itemsFor(coachChapter)}
                  isAdmin={Boolean(authUser?.isAdmin)}
                  onSave={(v) => handleSaveContent(section, v)}
                  onReset={() => handleResetContent(section)}
                  onBack={() => setCoachChapter(null)}
                />
              );
            })()}
          {step === "info-rules" && (
            <EditableContent
              kind="qa"
              title={tr("قوانین و مقررات")}
              items={contentOverrides.rules || buildRulesItems(resolveChapterTitles(chapterTitles), plans)}
              isAdmin={Boolean(authUser?.isAdmin)}
              onSave={(v) => handleSaveContent("rules", v)}
              onReset={() => handleResetContent("rules")}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "admin-users" && (
            <AdminUsersScreen
              authToken={authToken}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "support-list" && (
            <SupportListScreen
              chats={supportChats}
              loading={supportLoading}
              error={supportError}
              onOpen={openMyChat}
              onNew={startNewChat}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "support-inbox" && (
            <SupportInboxScreen
              chats={supportChats}
              counts={supportCounts}
              tab={supportTab}
              onTab={(t) => openSupportInbox(t)}
              loading={supportLoading}
              error={supportError}
              onOpenChat={openAdminChat}
              defaultMessage={supportDefaultMsg}
              onSaveDefault={async (m) => { const saved = await apiSaveSupportDefaultMessage(authToken, m); setSupportDefaultMsg(saved); }}
              onBack={() => {
                setStep("home");
                setMenuOpen(true);
              }}
            />
          )}
          {step === "support-chat" && (
            <SupportChatScreen
              title={tr("پشتیبانی")}
              subtitle={authUser?.isAdmin && activeChat?.identifier ? activeChat.identifier : null}
              messages={supportMessages}
              myRole={authUser?.isAdmin ? "admin" : "user"}
              status={activeChat?.status || "open"}
              onSend={handleSendSupportMessage}
              onCloseChat={authUser?.isAdmin ? () => handleChatStatus("close") : undefined}
              onReopenChat={authUser?.isAdmin ? () => handleChatStatus("reopen") : undefined}
              onNewChat={startNewChat}
              defaultMessage={supportDefaultMsg}
              authToken={authToken}
              chatId={activeChat?.id}
              userIdentifier={activeChat?.identifier}
              onAddressSent={(message) => { setSupportMessages((prev) => [...prev, { sender: "user", message, createdAt: Date.now() }]); setSupportStatus("pending"); }}
              onBack={() => {
                if (authUser?.isAdmin) openSupportInbox(activeChat?.status === "closed" ? "closed" : supportTab);
                else openSupportList();
              }}
            />
          )}
          {step === "curriculum-extra" && (
            <CurriculumScreen
              title={chapterTitles?.extra || DEFAULT_CHAPTER_TITLES.extra}
              items={curriculumExtraMerged}
              curriculumKey="extra"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("extra", item)}
              hasVideo={(n) => Boolean(videos[`extra-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`extra-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("extra", newTitle)}
            />
          )}
          {step === "curriculum-basic" && (
            <CurriculumScreen
              title={chapterTitles?.basic || DEFAULT_CHAPTER_TITLES.basic}
              items={curriculumBasicMerged}
              curriculumKey="basic"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("basic", item)}
              hasVideo={(n) => Boolean(videos[`basic-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`basic-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("basic", newTitle)}
            />
          )}
          {step === "curriculum-advanced" && (
            <CurriculumScreen
              title={chapterTitles?.advanced || DEFAULT_CHAPTER_TITLES.advanced}
              items={curriculumAdvancedMerged}
              curriculumKey="advanced"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("advanced", item)}
              hasVideo={(n) => Boolean(videos[`advanced-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`advanced-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("advanced", newTitle)}
            />
          )}
          {step === "curriculum-fight" && (
            <CurriculumScreen
              title={chapterTitles?.fight || DEFAULT_CHAPTER_TITLES.fight}
              items={curriculumFightMerged}
              curriculumKey="fight"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("fight", item)}
              hasVideo={(n) => Boolean(videos[`fight-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`fight-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("fight", newTitle)}
            />
          )}
          {step === "curriculum-fightb" && (
            <CurriculumScreen
              title={chapterTitles?.fightb || DEFAULT_CHAPTER_TITLES.fightb}
              items={curriculumFightbMerged}
              curriculumKey="fightb"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("fightb", item)}
              hasVideo={(n) => Boolean(videos[`fightb-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`fightb-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("fightb", newTitle)}
            />
          )}
          {step === "curriculum-partner" && (
            <CurriculumScreen
              title={chapterTitles?.partner || DEFAULT_CHAPTER_TITLES.partner}
              items={curriculumPartnerMerged}
              curriculumKey="partner"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("partner", item)}
              hasVideo={(n) => Boolean(videos[`partner-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`partner-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("partner", newTitle)}
            />
          )}
          {step === "curriculum-focus" && (
            <CurriculumScreen
              title={chapterTitles?.focus || DEFAULT_CHAPTER_TITLES.focus}
              items={curriculumFocusMerged}
              curriculumKey="focus"
              onBack={() => setStep("home")}
              onSelect={(item) => openLesson("focus", item)}
              hasVideo={(n) => Boolean(videos[`focus-${n}`])}
              isCompleted={(n) => Boolean(effectiveCompleted[`focus-${n}`])}
              plan={authUser?.plan || "none"}
              onLockedSelect={() => setStep("subscription")}
              isAdmin={Boolean(authUser?.isAdmin)}
              onRename={(newTitle) => handleRenameChapter("focus", newTitle)}
            />
          )}
          {step === "lesson" && activeLesson && (
            <LessonScreen
              item={activeLesson.item}
              videoSrc={videos[lessonKey]}
              curriculumKey={activeLesson.curriculumKey}
              isAdmin={Boolean(authUser?.isAdmin)}
              authToken={authToken}
              accountId={accountId}
              videosStatus={videosStatus}
              onRetryVideos={handleRetryVideos}
              onUploaded={(url) => setVideos((v) => ({ ...v, [lessonKey]: url }))}
              onRename={(newTitle) => handleRenameLesson(activeLesson.curriculumKey, activeLesson.item.n, newTitle)}
              onComplete={handleLessonComplete}
              onPracticeTick={handlePracticeTick}
              onBack={() => setStep(`curriculum-${activeLesson.curriculumKey}`)}
            />
          )}
          {step === "profile" && (
            <ProfileScreen
              sessionsCount={Object.keys(effectiveCompleted).length}
              progressPercent={computeProgressPercent(effectiveCompleted)}
              practiceMinutes={Math.floor(practiceSeconds / 60)}
              profileName={profileName}
              profileImage={profileImage}
              onNameChange={handleNameChange}
              onImageChange={handleImageChange}
              nextLesson={nextLesson}
              reminder={reminder}
              onSetReminder={handleSetReminder}
              plan={authUser?.plan || "none"}
              planExpiresAt={authUser?.planExpiresAt || null}
              accountContact={authUser?.identifier}
              authToken={authToken}
              isGuest={Boolean(authUser?.isGuest)}
              onOpenJourney={() => setStep("journey")}
              badgeUnlocked={{
                basic: CURRICULUM_BASIC.every((it) => effectiveCompleted[`basic-${it.n}`]),
                advanced: CURRICULUM_ADVANCED.every((it) => effectiveCompleted[`advanced-${it.n}`]),
                extra: CURRICULUM_EXTRA.every((it) => effectiveCompleted[`extra-${it.n}`]),
                fight: CURRICULUM_FIGHT.every((it) => effectiveCompleted[`fight-${it.n}`]),
                partner: CURRICULUM_PARTNER.every((it) => effectiveCompleted[`partner-${it.n}`]),
                focus: CURRICULUM_FOCUS.every((it) => effectiveCompleted[`focus-${it.n}`]),
              }}
            />
          )}
          {step === "subscription" && (
            <SubscriptionScreen
              plan={authUser?.plan || "none"}
              planExpiresAt={authUser?.planExpiresAt || null}
              authToken={authToken}
              isLoggedIn={Boolean(authToken)}
              onRequireLogin={authUser?.isGuest ? handleLeaveGuest : null}
              aPlusEnabled={aPlusEnabled}
              onToggleAPlus={handleToggleAPlus}
              chapterVisibility={chapterVisibility}
              chapterTitles={chapterTitles}
              promoText={promoText}
              plans={plans}
              isAdmin={Boolean(authUser?.isAdmin)}
              onSavePromoText={handleSavePromoText}
              onSavePlan={handleSavePlan}
              onResetPlan={handleResetPlan}
              onPlanConfirmed={(newPlan, expiresAt) => {
                setAuthUser((u) => {
                  const next = { ...u, plan: newPlan, planExpiresAt: expiresAt || u?.planExpiresAt || null };
                  saveSession(authToken, next);
                  return next;
                });
              }}
            />
          )}
          </div>
          )}
          {bootGate === "ok" && (step === "home" || step === "profile" || step === "subscription") && (
            <BottomTabs active={step} onNavigate={setStep} />
          )}
          {bootGate === "ok" && step === "home" && !menuOpen && (
            <SupportFab
              onClick={handleOpenSupport}
              badge={authUser?.isAdmin ? supportStatus === "pending" : supportStatus === "answered"}
            />
          )}
          {exitHint && (
            <div
              className="absolute left-1/2 -translate-x-1/2"
              style={{
                bottom: "84px",
                background: "rgba(23,22,26,0.95)",
                border: "1px solid #2a292e",
                zIndex: 50,
              }}
            >
              <p
                style={{ fontFamily: "Vazirmatn, sans-serif", color: "#F3EEE6" }}
                className="text-xs px-4 py-2 rounded-full whitespace-nowrap"
              >
                {tr("برای خروج دوباره بزنید")}</p>
            </div>
          )}
        </PhoneMock>
    </div>
  );
}

const rootEl = document.getElementById("root");
ReactDOM.createRoot(rootEl).render(<App />);
