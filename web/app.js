import {
  subjectChoices, subjKey, makePost, fetchBase, fetchCurrent, makeDict, buildLessons, computeState, dayLabel, regularItems,
  changeKey, ymd, addDays, mondayOf, atTime, DAY_SHORT, DAY_FULL, pad, DEFAULT_OPTIONS,
  DEFAULT_SCHOOL, parseEduLink, hmText,
} from "./core.js";
import { PRESETS, resolveTheme, applyTheme, gradOf } from "./theme.js";
import { t, setLang, translateDom, translateText } from "./i18n.js";
import { widgetCfg, widgetHTML, sampleCtx, fitWidgets, W_STYLES, W_TOPS, W_TABLES, W_COUNTS, W_LAYOUTS, layoutOf, bottomsOf, WIDGET_DEFAULT } from "./widget.js";

const CHECK_MIN = 30;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const longDate = (d) => `${DAY_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };

// ---------- хранилище ----------
const store = {
  get(k, fb) { try { const v = localStorage.getItem("uroki." + k); return v == null ? fb : JSON.parse(v); } catch { return fb; } },
  set(k, v) { try { localStorage.setItem("uroki." + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem("uroki." + k); } catch {} },
};

// ---------- мост к приложению (Android / iOS) ----------
const native = (() => {
  if (window.AndroidBridge) {
    const pending = {};
    let seq = 0;
    window.__nativeResolve = (id, ok, b64) => {
      const p = pending[id]; delete pending[id];
      if (!p) return;
      const text = b64 ? new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))) : "";
      ok ? p.res(text) : p.rej(new Error(text || "Ошибка сети"));
    };
    return {
      kind: "android",
      post: (url, body) => new Promise((res, rej) => { const id = ++seq; pending[id] = { res, rej }; window.AndroidBridge.post(String(id), url, body); }),
      saveSettings: (s) => window.AndroidBridge.saveSettings(JSON.stringify(s)),
      setBackground: (imgs) => window.AndroidBridge.setBackground(imgs ? JSON.stringify(imgs) : ""),
      getTahvel: async () => (window.AndroidBridge.getTahvel ? window.AndroidBridge.getTahvel() : ""),
      syncTahvel: () => window.AndroidBridge.syncTahvel && window.AndroidBridge.syncTahvel(),
      copy: (text) => window.AndroidBridge.copyText && window.AndroidBridge.copyText(text),
    };
  }
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge;
  if (h) {
    return {
      kind: "ios",
      post: (url, body) => h.postMessage({ type: "post", url, body }),
      saveSettings: (s) => h.postMessage({ type: "settings", json: JSON.stringify(s) }),
      setBackground: (imgs) => h.postMessage({ type: "background", json: imgs ? JSON.stringify(imgs) : "" }),
      getTahvel: async () => { try { return (await h.postMessage({ type: "getTahvel" })) || ""; } catch { return ""; } },
      syncTahvel: () => h.postMessage({ type: "syncTahvel" }),
      copy: (text) => h.postMessage({ type: "copy", text }),
    };
  }
  return null;
})();

// ---------- состояние ----------
let dict, icons;
let settings = { ...DEFAULT_OPTIONS, school: DEFAULT_SCHOOL, ...store.get("settings", {}) };
let base = store.get("base." + settings.school, null);
let current = null;
let view = store.get("view", "home");
let weekOffset = 0;
let selectedDate = null;
let regularDow = null;
let changesScope = "mine";
let schoolChanges = null;
let theme = resolveTheme(settings.theme);
let webSchools = null;
let cardBgUrl = null;
let animateNext = true;   // анимировать следующую отрисовку (переход на экран, смена дня)

const post = () => makePost(native.post, settings.school);
async function getJSON(url) {
  const r = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
const dataUrl = (p) => `data/${settings.school}/${p}`;

// ---------- загрузка ----------
async function loadBase(force) {
  const fresh = base && Date.now() - base.fetched < 24 * 3600e3;
  if (fresh && !force) return base;
  try {
    base = native ? await fetchBase(post()) : await getJSON(dataUrl("base.json"));
    store.set("base." + settings.school, base);
  } catch (e) {
    if (!base) throw e;
  }
  return base;
}

async function loadCurrentFor(id, force, quiet) {
  const key = `cur.${settings.school}.${id}`;
  const cached = store.get(key, null);
  if (cached && !force && Date.now() - cached.fetched < (CHECK_MIN - 2) * 60e3) return cached;
  try {
    const cur = native ? await fetchCurrent(post(), id) : await getJSON(dataUrl(`cur/${encodeURIComponent(id)}.json`));
    if (!quiet) store.set(key, cur);
    return cur;
  } catch (e) {
    if (cached) return { ...cached, offline: true };
    throw e;
  }
}

async function loadCurrent(force) {
  if (!settings.classId) return (current = null);
  current = await loadCurrentFor(settings.classId, force);
  if (current.offline) toast("Нет связи. Показано сохранённое расписание.");
  else detectNewChanges(settings.classId, current.items);
  return current;
}

function detectNewChanges(id, items) {
  const key = `seen.${settings.school}.${id}`;
  const seen = store.get(key, null);
  const today = ymd(new Date());
  const ch = items.filter((it) => (it.ch || it.rm) && it.date >= today);
  store.set(key, ch.map(changeKey));
  if (!seen) return;
  const fresh = ch.filter((it) => !seen.includes(changeKey(it)) && it.date <= ymd(addDays(new Date(), 2)));
  if (!fresh.length) return;
  const lines = fresh.slice(0, 4).map((it) => {
    const n = dict.subjectName(base.subjects[it.subj] || it.name || "Урок", settings.lang);
    return `${dayLabel(it.date, new Date())}, ${it.s.replace(/^0/, "")}: ${n}${it.rm ? " — отменён" : ""}`;
  });
  toast("Новые замены\n" + lines.join("\n"), 8000);
}

// ---------- иконки ----------
const path = (id) => icons.icons[id] || icons.icons.book;
const ic = (id) => `<svg data-i="${id}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path(id)}"/></svg>`;
function hydrate(root = document) {
  root.querySelectorAll("svg[data-i]:not([viewBox])").forEach((s) => {
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = `<path d="${path(s.dataset.i)}"/>`;
  });
}

// ---------- общие куски ----------
const cls = () => base && base.classes.find((c) => c.id === settings.classId);
const lessonsNow = () => (base && current && settings.classId ? buildLessons(base, settings.classId, settings, current.items, dict) : []);

// Уроки дня с переменами между ними (по реальному времени звонков)
function withBreaks(day, now) {
  const act = day.filter((l) => !l.removed);
  return day.map((l) => {
    let gap = "";
    const i = act.indexOf(l);
    if (settings.showBreaks !== false && i > 0 && !l.isBreak && !act[i - 1].isBreak) {
      const prev = act[i - 1];
      const min = Math.round((l.start - prev.end) / 60000);
      if (min > 0) {
        const cur = now >= prev.end && now < l.start;
        const len = `${min} мин`;
        gap = `<li class="gap${cur ? " now" : ""}${now >= l.start ? " past" : ""}"><span>${min >= 40 ? "Окно" : "Перемена"} · ${len}</span><small>${prev.endText}–${l.startText}</small></li>`;
      }
    }
    return gap + item(l, now);
  }).join("");
}

// ---------- поделиться днём: картинка в цветах темы ----------
// ---------- файлы: календарь ----------
async function shareFile(text, name, mime) {
  const b64 = btoa(unescape(encodeURIComponent(text)));
  if (window.AndroidBridge && window.AndroidBridge.shareFile) return window.AndroidBridge.shareFile(b64, name, mime);
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge;
  if (h) { try { await h.postMessage({ type: "shareFile", b64, name, mime }); return; } catch {} }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function buildIcs(now = new Date()) {
  const today = ymd(now);
  const ls = lessonsNow().filter((l) => !l.isBreak && !l.removed && l.date >= today);
  const utc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const x = (v) => String(v || "").replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
  const fold = (line) => { const out = []; let r = line; while (r.length > 70) { out.push(r.slice(0, 70)); r = " " + r.slice(70); } out.push(r); return out.join("\r\n"); };
  const upd = base && base.fetched ? new Date(base.fetched) : now;
  const updText = `${t("Обновлено")} ${upd.toLocaleString(settings.lang === "en" ? "en-GB" : settings.lang === "et" ? "et-EE" : "ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
  const c = cls();
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Uroki//Timetable//RU", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${x(t("Уроки") + (c ? " · " + c.name : ""))}`, "X-PUBLISHED-TTL:PT12H"];
  for (const l of ls) {
    const note = noteOf(l);
    const desc = [l.teacher, l.groups.length ? l.groups.join(", ") : "", note ? (note.test ? t("Контрольная") + ": " : "") + note.text : "", l.changed ? t("замена") : "", updText].filter(Boolean).join("\n");
    lines.push("BEGIN:VEVENT", `UID:${l.date}-${l.startText.replace(":", "")}-${settings.classId}@uroki`, `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(l.start)}`, `DTEND:${utc(l.end)}`,
      `SUMMARY:${x((l.changed ? "↺ " : "") + (note && note.test ? "✎ " : "") + l.subject)}`,
      l.room ? `LOCATION:${x(t("каб.") + " " + l.room)}` : "", `DESCRIPTION:${x(desc)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return { text: lines.filter(Boolean).map(fold).join("\r\n") + "\r\n", count: ls.length };
}
async function exportCalendar() {
  const { text, count } = buildIcs();
  if (!count) return toast("Нет будущих уроков для календаря", 3500, "err");
  await shareFile(text, `uroki-${(cls() || {}).name || "class"}.ics`.replace(/[^A-Za-z0-9._-]/g, "_"), "text/calendar");
  toast(`${count} ${plural(count, "урок", "урока", "уроков")} в календарь. После замен выгрузи ещё раз`, 5000, "ok");
}

async function shareDay(dateStr) {
  const now = new Date();
  const ls = lessonsNow().filter((l) => l.date === dateStr && !l.removed && !l.isBreak);
  if (!ls.length) return;
  try { await document.fonts.ready; } catch {}
  const W = 1080, rowH = 132, top = 330, H = Math.max(1350, top + ls.length * (rowH + 18) + 170);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const F = (w, px) => `${w} ${px}px Manrope, system-ui, sans-serif`;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  // фон со свечением, как в приложении
  g.fillStyle = theme.bg; g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W * 0.3, -80, 40, W * 0.3, -80, 900);
  grad.addColorStop(0, getComputedStyle(document.documentElement).getPropertyValue("--glow").trim() || theme.brown);
  grad.addColorStop(1, theme.bg);
  g.fillStyle = grad; g.fillRect(0, 0, W, 900);
  // заголовок
  const d = atTime(dateStr, "00:00");
  g.fillStyle = theme.text; g.font = F(800, 88);
  g.fillText(translateText(DAY_FULL[d.getDay()]), 72, 170);
  g.font = F(700, 40); g.fillStyle = theme.muted;
  const c0 = cls();
  g.fillText([translateText(longDate(d).split(", ").pop()), c0 && c0.name].filter(Boolean).join(" · "), 72, 236);
  // уроки
  ls.forEach((l, i) => {
    const y = top + i * (rowH + 18);
    const cur = l.start <= now && now < l.end;
    rr(56, y, W - 112, rowH, 40); g.fillStyle = cur ? theme.accent : theme.card; g.fill();
    rr(80, y + 22, 88, 88, 28); g.fillStyle = cur ? theme.onAccent : theme.brown; g.globalAlpha = cur ? 0.12 : 1; g.fill(); g.globalAlpha = 1;
    g.save(); g.translate(98, y + 40); g.scale(52 / 24, 52 / 24);
    g.strokeStyle = cur ? theme.onAccent : theme.onBrown; g.lineWidth = 1.8; g.lineCap = "round"; g.lineJoin = "round";
    g.stroke(new Path2D(path(l.icon))); g.restore();
    const ink = cur ? theme.onAccent : theme.text;
    g.fillStyle = ink; g.font = F(800, 42);
    let name = l.subject; while (g.measureText(name).width > 560 && name.length > 4) name = name.slice(0, -2) + "…";
    g.fillText(name, 196, y + 62);
    g.font = F(600, 32); g.fillStyle = cur ? ink : theme.muted; g.globalAlpha = cur ? 0.75 : 1;
    let sub = [l.room && translateText("каб. ") + l.room, l.teacher, l.changed ? translateText("замена") : ""].filter(Boolean).join(" · ");
    g.fillText(sub, 196, y + 106); g.globalAlpha = 1;
    g.textAlign = "right"; g.fillStyle = ink; g.font = F(800, 42); g.fillText(l.startText, W - 88, y + 62);
    g.font = F(600, 32); g.fillStyle = cur ? ink : theme.muted; g.fillText(l.endText, W - 88, y + 106); g.textAlign = "left";
  });
  g.font = F(700, 30); g.fillStyle = theme.muted; g.textAlign = "center";
  g.fillText("Уроки · " + settings.school.replace(".edupage.org", ""), W / 2, H - 70);
  const dataUrl = c.toDataURL("image/png");
  const b64 = dataUrl.split(",")[1];
  const file = `uroki-${dateStr}.png`;
  if (window.AndroidBridge && window.AndroidBridge.shareImage) return window.AndroidBridge.shareImage(b64, file);
  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge) {
    try { await window.webkit.messageHandlers.bridge.postMessage({ type: "shareImage", b64, name: file }); return; } catch {}
  }
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const f = new File([blob], file, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f] });
  } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = dataUrl; a.download = file; a.click();
}

// ---------- Tahvel: оценки, пропуски, опоздания, задания (только в приложении) ----------
let tahvel = null;
async function loadTahvel() {
  if (!native || !native.getTahvel) return;
  try { const txt = await native.getTahvel(); tahvel = txt ? JSON.parse(txt) : null; } catch { tahvel = null; }
  // старые выгрузки: название предмета попало в описание оценки
  if (tahvel && Array.isArray(tahvel.grades)) tahvel.grades.forEach((g) => { if (!g.subject && g.text && !g.type) { g.subject = g.text; g.text = ""; } });
}
window.__tahvelUpdated = async () => {
  const before = tahvel && tahvel.fetched;
  await loadTahvel();
  if (tahvel && tahvel.fetched !== before && (view === "diary" || view === "home")) render();
};
const usesTahvel = () => diaryFor().includes("tahvel");
const ABS = { late: "Опоздание", unexcused: "Без причины", excused: "По уважительной", absent: "Пропуск" };
const shortDate = (ds) => { if (!/^\d{4}-\d\d-\d\d$/.test(ds)) return ds || ""; const d = atTime(ds, "00:00"); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

// ---------- Допуск к стипендии: средний балл ≥ 3,7 и прогулов меньше 25 % ----------
const STIP = { avg: 3.7, miss: 25 };
const yearStartOf = (now) => (now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1) + "-09-01";
const numGrades = (list) => list.map((g) => Number(String(g.grade).replace(",", "."))).filter((x) => x >= 1 && x <= 5);
// Сколько уроков прошло с 1 сентября: из журналов Tahvel, а если их нет — примерно по обычному расписанию
// Учебные периоды школы (Techno TLN: 4 периода в году) и каникулы — для стипендии
const SCHOOL_CAL = {
  techno: {
    periods: [["2026-09-01", "2026-11-08"], ["2026-11-09", "2027-01-31"], ["2027-02-01", "2027-04-11"], ["2027-04-12", "2027-06-20"]],
    holidays: [["2026-12-21", "2027-01-03"], ["2027-06-21", "2027-08-31"]],
  },
};
const schoolCal = () => (/techno/i.test(settings.school || "") ? SCHOOL_CAL.techno : null);
const inHoliday = (ds, cal) => !!(cal && cal.holidays.some(([a, b]) => ds >= a && ds <= b));
// выбранный диапазон: весь год или период (по умолчанию — текущий период)
function stipRange(d, now, force) {
  const today = ymd(now), cal = schoolCal();
  const yFrom = (d && d.yearStart) || yearStartOf(now);
  const periods = cal ? cal.periods.filter(([a, b]) => b >= yFrom && a <= addDaysStr(yFrom, 366)) : [];
  let pick = force || store.get("stipPeriod", "auto");
  if (pick === "auto") { const i = periods.findIndex(([a, b]) => today >= a && today <= b); pick = i >= 0 ? String(i + 1) : "year"; }
  const i = Number(pick) - 1;
  if (pick !== "year" && periods[i]) return { key: pick, from: periods[i][0], to: periods[i][1], periods, today };
  return { key: "year", from: yFrom, to: addDaysStr(yFrom, 365), periods, today };
}
const inRange = (x, r) => x.date && x.date >= r.from && x.date <= r.to;
// Сколько уроков прошло в диапазоне: из журналов Tahvel, а если их нет — примерно по обычному расписанию без каникул
function lessonsSoFar(d, now, r) {
  r = r || stipRange(d, now);
  const to = r.to < r.today ? r.to : r.today;
  if (to < r.from) return { n: 0, exact: false };
  const skipped = d ? d.absences.filter((x) => inRange(x, r)).reduce((a, x) => a + (x.kind === "late" ? 0 : Number(x.lessons) || 1), 0) : 0;
  if (d && d.lessonDays && d.journals && d.journals.got > 0) {
    const n = Object.entries(d.lessonDays).reduce((a, [ds, k]) => a + (ds >= r.from && ds <= to ? k : 0), 0);
    if (n > 0 && n >= skipped) return { n, exact: true };
  }
  if (!base || !settings.classId) return { n: 0, exact: false };
  const cal = schoolCal();
  let n = 0;
  for (let m = mondayOf(atTime(r.from, "12:00")); ymd(m) <= to; m = addDays(m, 7)) {
    n += buildLessons(base, settings.classId, settings, regularItems(base, settings.classId, m), dict)
      .filter((l) => !l.isBreak && !l.removed && l.date >= r.from && l.date <= to && !inHoliday(l.date, cal)).length;
  }
  return { n, exact: false };
}
function stipendState(d, now, force) {
  const r = stipRange(d, now, force);
  const g = d.grades.filter((x) => inRange(x, r)), ab = d.absences.filter((x) => inRange(x, r));
  const nums = numGrades(g);
  const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
  const skip = ab.filter((a) => a.kind === "unexcused" || a.kind === "absent").reduce((a, x) => a + (Number(x.lessons) || 1), 0);
  const tot = lessonsSoFar(d, now, r);
  const pct = tot.n ? (skip / tot.n) * 100 : null;
  const avgOk = avg !== null && avg >= STIP.avg - 1e-9;
  const missOk = pct !== null && pct < STIP.miss;
  return { r, grades: g, absences: ab, avg, nGrades: nums.length, skip, total: tot.n, exact: tot.exact, pct, avgOk, missOk, ok: avgOk && missOk };
}
const fmt1 = (x, k = 2) => x.toFixed(k).replace(/\.?0+$/, "").replace(".", ",");
function stipendBlock(d, now) {
  const s = stipendState(d, now);
  const known = s.avg !== null && s.pct !== null;
  const verdict = !known ? "Пока не посчитать" : s.ok ? "Проходишь" : "Пока не проходишь";
  const bar = (v, max, good) => `<i class="sbar ${good ? "ok" : "bad"}"><i style="width:${Math.max(2, Math.min(100, (v / max) * 100)).toFixed(1)}%"></i></i>`;
  const needAvg = s.avg !== null && !s.avgOk ? `<small class="note">До 3,7 не хватает ${fmt1(STIP.avg - s.avg)}</small>` : "";
  const room = s.pct !== null && s.missOk ? Math.max(0, Math.ceil(s.total * STIP.miss / 100) - 1 - s.skip) : 0;
  const dm = (ds) => ds.slice(8, 10) + "." + ds.slice(5, 7);
  const per = s.r.periods.length ? `<div class="chips stip-per">${[["year", "Год"], ...s.r.periods.map((_, i) => [String(i + 1), `${i + 1} период`])]
    .map(([k, t]) => { const ps = stipendState(d, now, k); return `<button class="chip ${k === s.r.key ? "on" : ""}" data-sp="${k}">${t}<small class="${ps.avg !== null && !ps.avgOk ? "lowv" : ""}">${ps.avg !== null ? fmt1(ps.avg) : "—"}</small></button>`; }).join("")}</div>` : "";
  return `<section class="block stip ${known ? (s.ok ? "ok" : "bad") : ""}" data-go="dstip">
    <div class="block-h">${ic("ui_star")}Стипендия<span class="stip-v">${verdict}</span></div>
    ${per}<small class="note stip-range">${s.r.key === "year" ? "Учебный год" : `${s.r.key} период`} · ${dm(s.r.from)}–${dm(s.r.to)}${s.r.today < s.r.from ? " · ещё не начался" : ""}</small>
    <div class="srow"><div class="sl"><span>Средний балл</span><b>${s.avg !== null ? fmt1(s.avg) : "—"} <small>/ нужно ≥ 3,7</small></b></div>
      ${s.avg !== null ? bar(s.avg - 1, 4, s.avgOk) : ""}${needAvg}</div>
    <div class="srow"><div class="sl"><span>Прогулы</span><b>${s.pct !== null ? fmt1(s.pct, 1) + " %" : "—"} <small>/ нужно &lt; 25 %</small></b></div>
      ${s.pct !== null ? bar(s.pct, STIP.miss, s.missOk) : ""}
      <small class="note">${s.skip} ${s.total ? `/ ${s.exact ? "" : "≈"}${s.total} уроков` : "уроков"} без уважительной причины${s.pct !== null && s.missOk ? ` · можно ещё ${room}` : ""}</small></div>
  </section>`;
}

function bindStipPeriods(el) {
  el.querySelectorAll("[data-sp]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); store.set("stipPeriod", b.dataset.sp); render(); }));
}

function renderDiary(now) {
  const el = $("#view-diary");
  const d = tahvel;
  const head = `<h1 class="title">Дневник<br>Tahvel</h1>`;
  if (!native) {
    el.innerHTML = head + `<section class="block"><div class="block-h">${ic("ui_school")}Только в приложении</div>
      <small class="note">Оценки, пропуски и задания из Tahvel приложение берёт прямо на телефоне после твоего входа. На сайте это невозможно — открой Tahvel напрямую.</small>
      <div class="row diary-row"><button class="pill white" data-diary="tahvel">Открыть Tahvel</button></div></section>`;
    bindDiaryButtons(el);
    return;
  }
  const avg = d ? avgOf(d.grades) : "—";
  const late = d ? d.absences.filter((a) => a.kind === "late").length : 0;
  const miss = d ? d.absences.filter((a) => a.kind !== "late").length : 0;
  const today = ymd(now);
  const tasks = d ? d.tasks.filter((x) => !x.date || x.date >= addDaysStr(today, -7)) : [];
  const upd = d ? new Date(d.fetched) : null;
  el.innerHTML = head + `
    <small class="note dnote">${upd ? `Обновлено ${dayLabel(ymd(upd), now).toLowerCase()} в ${pad(upd.getHours())}:${pad(upd.getMinutes())}` : "Ещё не загружено. Нажми «Обновить» и войди в Tahvel (Smart-ID, ID-карта или HarID)."}</small>
    <div class="pills">
      <button class="pill white" id="tvSync">${ic("ui_refresh")}Обновить</button>
      <button class="pill brown" data-diary="tahvel">Открыть Tahvel</button>
    </div>
    ${d ? `<div class="dstats">
      <button class="dstat" data-go="dgrades"><b>${avg}</b><span>Средний балл</span></button>
      <button class="dstat" data-go="dabs"><b>${miss}</b><span>Пропуски</span></button>
      <button class="dstat" data-go="dabs"><b>${late}</b><span>Опоздания</span></button>
    </div>
    ${stipendBlock(d, now)}
    ${dSection("dtasks", "ui_list", "Задания", tasks.slice(0, 5).map(taskRow).join(""), tasks.length, "Заданий нет.")}
    ${dSection("dgrades", "ui_star", "Оценки", d.grades.slice(0, 5).map(gradeRow).join(""), d.grades.length, "Оценок нет.")}
    ${dSection("dabs", "ui_clock", "Пропуски и опоздания", d.absences.slice(0, 5).map(absRow).join(""), d.absences.length, "Пропусков нет.")}` : ""}
    ${d && !d.grades.length && !d.absences.length && !d.tasks.length ? `<section class="block"><small class="note">Tahvel ответил, но записей не нашлось. Открой в Tahvel страницы «Päevik» и «Õppetulemused», потом нажми «Обновить». Не помогло — нажми «Диагностика» и пришли текст разработчику: там только названия полей, без оценок и имён.</small>
      <div class="row diary-row"><button class="pill dark" id="tvDiag">Диагностика</button></div></section>` : d ? `<div class="row diary-row"><button class="pill dark" id="tvDiag">Диагностика</button></div>` : ""}`;
  $("#tvSync").onclick = () => native.syncTahvel();
  bindStipPeriods(el);
  const dg = $("#tvDiag");
  if (dg) dg.onclick = () => { native.copy(JSON.stringify({ v: 1, counts: { g: d.grades.length, a: d.absences.length, t: d.tasks.length, l: d.lessons || 0 }, journals: d.journals || null, oldest: d.grades.length ? d.grades[d.grades.length - 1].date : "", schema: d.schema || {} })); toast("Диагностика скопирована"); };
  bindDiaryButtons(el);
}
// строки списков дневника (общие для «Дневника» и отдельных экранов)
const taskRow = (x) => `<li class="item"><div class="t52">${ic(iconForSubj(x.subject))}</div>
  <div><div class="nm"><span>${esc(subjTr(x.subject) || "Задание")}</span></div><div class="hw tv">${esc(x.text)}</div></div>
  <div class="amt">${esc(shortDate(x.date))}</div></li>`;
const TYPE_TR = { "Tund": ["Урок", "Lesson"], "Hindamine": ["Оценивание", "Assessment"], "Iseseisev töö": ["Самостоятельная", "Independent work"], "Eksam": ["Экзамен", "Exam"], "Lõpptulemus": ["Итог", "Final result"], "Perioodi hinne": ["Оценка за период", "Period grade"], "Praktiline töö": ["Практическая", "Practical work"], "Kontrolltöö": ["Контрольная", "Test"], "Õpiväljund": ["Результат обучения", "Learning outcome"] };
const typeTr = (x) => (!x ? "" : /^[A-Z_]+$/.test(x) ? "" : TYPE_TR[x] && settings.lang !== "et" ? TYPE_TR[x][settings.lang === "en" ? 1 : 0] : x);
const noUrl = (t) => String(t || "").replace(/\s*[-–—]?\s*https?:\/\/\S+/g, "").trim();
const gradeRow = (g) => `<li class="item" data-subj="${esc(g.subject || "")}"><div class="t52 grade g${gradeClass(g.grade)}">${esc(g.grade)}</div>
  <div><div class="nm"><span>${esc(subjTr(g.subject) || "Без предмета")}</span></div><div class="sb">${esc([typeTr(g.type), noUrl(g.text)].filter(Boolean).join(" · "))}</div></div>
  <div class="amt">${esc(shortDate(g.date))}</div></li>`;
const absRow = (a) => `<li class="item"><div class="t52 abs ${a.kind}">${a.kind === "late" ? "H" : "P"}</div>
  <div><div class="nm"><span>${esc(subjTr(a.subject) || "—")}</span></div><div class="sb">${ABS[a.kind] || ""}</div></div>
  <div class="amt">${esc(shortDate(a.date))}</div></li>`;
const dSection = (go, icon, title, rows, total, empty) => `<section class="block dsec" data-go="${go}">
  <div class="block-h">${ic(icon)}${title}${total ? `<span class="dall">${total > 5 ? `Все ${total}` : "Открыть"}<i class="dchev">›</i></span>` : ""}</div>
  ${rows ? `<ul class="items">${rows}</ul>` : `<small class="note">${empty}</small>`}</section>`;
const avgOf = (list) => {
  const n = list.map((g) => Number(String(g.grade).replace(",", "."))).filter((x) => x >= 1 && x <= 5);
  return n.length ? (n.reduce((a, b) => a + b, 0) / n.length).toFixed(2).replace(/\.?0+$/, "").replace(".", ",") : "—";
};
let dFilter = "";
let dSubj = "", dSubjBack = "dgrades";
const avgNum = (list) => { const n = numGrades(list); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null; };
// строка предмета: нажимаешь — открываются все его оценки
const subjRow = (d, x, list) => { const g = (list || d.grades).filter((y) => y.subject === x), a = avgNum(g);
  return `<li class="item subj-row" data-subj="${esc(x)}"><div class="t52">${ic(iconForSubj(x))}</div>
    <div><div class="nm"><span>${esc(subjTr(x))}</span></div><div class="sb">${g.length} ${g.length % 10 === 1 && g.length % 100 !== 11 ? "оценка" : [2, 3, 4].includes(g.length % 10) && ![12, 13, 14].includes(g.length % 100) ? "оценки" : "оценок"} · ${g.slice(0, 8).map((y) => esc(y.grade)).join(" ")}</div></div>
    <div class="amt ${a !== null && a < STIP.avg ? "lowv" : ""}">${a !== null ? fmt1(a) : "—"}<i class="dchev">›</i></div></li>`; };
const subjectsOf = (d) => [...new Set(d.grades.map((g) => g.subject).filter(Boolean))].sort((a, b) => subjTr(a).localeCompare(subjTr(b)));

// Отдельные экраны: все задания / все оценки / все пропуски
function renderDList(now) {
  const el = $("#view-dlist");
  const d = tahvel;
  const kind = view;
  const T = kind === "dsubj" ? esc(subjTr(dSubj) || "Предмет") : { dtasks: "Задания", dgrades: "Оценки", dabs: "Пропуски и опоздания", dstip: "Стипендия" }[kind];
  let body = "";
  if (!d) body = `<small class="note">Сначала обнови дневник.</small>`;
  else if (kind === "dtasks") {
    const today = ymd(now);
    const next = d.tasks.filter((x) => x.date && x.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
    const past = d.tasks.filter((x) => !x.date || x.date < today);
    body = (next.length ? `<section class="block"><div class="block-h">${ic("ui_calendar")}Скоро</div><ul class="items">${next.map(taskRow).join("")}</ul></section>` : "")
      + (past.length ? `<section class="block"><div class="block-h">${ic("ui_list")}Раньше</div><ul class="items">${past.map(taskRow).join("")}</ul></section>` : "")
      || `<small class="note">Заданий нет.</small>`;
  } else if (kind === "dsubj") {
    const g = d.grades.filter((x) => x.subject === dSubj);
    const a = avgNum(g);
    const ab = d.absences.filter((x) => x.subject === dSubj);
    const skip = ab.filter((x) => x.kind === "unexcused" || x.kind === "absent").reduce((n, x) => n + (Number(x.lessons) || 1), 0);
    const late = ab.filter((x) => x.kind === "late").length;
    const dist = [5, 4, 3, 2, 1].map((v) => [v, numGrades(g).filter((y) => Math.round(y) === v).length]);
    const mx = Math.max(1, ...dist.map((x) => x[1]));
    const chron = [...g].reverse();
    const rr = stipRange(d, now, "year").periods;
    const perSubj = rr.length ? `<div class="dstats four">${rr.map((p, i) => { const v = avgNum(g.filter((y) => y.date >= p[0] && y.date <= p[1])); return `<div class="dstat ${v !== null && v < STIP.avg ? "low" : ""}"><b>${v !== null ? fmt1(v) : "—"}</b><span>${i + 1} период</span></div>`; }).join("")}</div>` : "";
    body = perSubj + `<div class="dstats two"><div class="dstat ${a !== null && a < STIP.avg ? "low" : ""}"><b>${a !== null ? fmt1(a) : "—"}</b><span>Средний за год · нужно ≥ 3,7</span></div><div class="dstat"><b>${g.length}</b><span>Оценок за год</span></div></div>
      ${g.length ? `<section class="block"><div class="block-h">${ic("ui_star")}По порядку</div><div class="gseq">${chron.map((y) => `<span class="gchip g${gradeClass(y.grade)}" title="${esc(shortDate(y.date))}">${esc(y.grade)}</span>`).join("")}</div>
        <div class="gdist">${dist.map(([v, n]) => `<div><span>${v}</span><i class="sbar ${v >= 4 ? "ok" : v === 3 ? "mid" : "bad"}"><i style="width:${((n / mx) * 100).toFixed(1)}%"></i></i><b>${n}</b></div>`).join("")}</div></section>` : ""}
      <section class="block"><div class="block-h">${ic("ui_list")}Оценки</div>${g.length ? `<ul class="items">${g.map((y) => `<li class="item"><div class="t52 grade g${gradeClass(y.grade)}">${esc(y.grade)}</div>
        <div><div class="nm"><span>${esc(noUrl(y.text) || typeTr(y.type) || "Оценка")}</span></div>${typeTr(y.type) && y.text ? `<div class="sb">${esc(typeTr(y.type))}</div>` : ""}</div>
        <div class="amt">${esc(shortDate(y.date))}</div></li>`).join("")}</ul>` : `<small class="note">Оценок нет.</small>`}</section>
      <section class="block"><div class="block-h">${ic("ui_clock")}Пропуски и опоздания<span class="dall">${skip} без причины · ${late} опозд.</span></div>${ab.length ? `<ul class="items">${ab.map(absRow).join("")}</ul>` : `<small class="note">Пропусков нет.</small>`}</section>`;
  } else if (kind === "dstip") {
    const s = stipendState(d, now);
    const subs = [...new Set(s.grades.map((g) => g.subject).filter(Boolean))]
      .map((x) => { const n = numGrades(s.grades.filter((g) => g.subject === x)); return [x, n.length ? n.reduce((a, b) => a + b, 0) / n.length : null]; })
      .filter((x) => x[1] !== null).sort((a, b) => a[1] - b[1]);
    const miss = {};
    s.absences.filter((a) => a.kind === "unexcused" || a.kind === "absent").forEach((a) => { const k = a.subject || "—"; miss[k] = (miss[k] || 0) + (Number(a.lessons) || 1); });
    const topMiss = Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const perRows = s.r.periods.map((p, i) => {
      const ps = stipendState(d, now, String(i + 1));
      const started = ps.r.today >= ps.r.from;
      return `<li class="prow ${!started ? "future" : ps.avg !== null && ps.pct !== null ? (ps.ok ? "ok" : "bad") : ""}" data-sp="${i + 1}"><b>${i + 1}</b>
        <span class="pd">${p[0].slice(8, 10)}.${p[0].slice(5, 7)}–${p[1].slice(8, 10)}.${p[1].slice(5, 7)}</span>
        <span class="pv ${ps.avg !== null && !ps.avgOk ? "lowv" : ""}">${ps.avg !== null ? fmt1(ps.avg) : "—"}</span>
        <span class="pv ${ps.pct !== null && !ps.missOk ? "lowv" : ""}">${ps.pct !== null ? fmt1(ps.pct, 1) + " %" : "—"}</span>
        <i class="pdot"></i></li>`;
    }).join("");
    body = stipendBlock(d, now).replace(' data-go="dstip"', "") + (perRows ? `<section class="block"><div class="block-h">${ic("ui_calendar")}По периодам</div>
      <div class="phead"><span></span><span></span><span>Средний</span><span>Прогулы</span><span></span></div><ul class="plist">${perRows}</ul></section>` : "") + `
      <div class="dstats two"><div class="dstat"><b>${s.nGrades}</b><span>${s.r.key === "year" ? "Оценок за год" : "Оценок за период"}</span></div><div class="dstat"><b>${s.skip}</b><span>${s.r.key === "year" ? "Прогулов за год" : "Прогулов за период"}</span></div></div>
      ${subs.length ? `<section class="block"><div class="block-h">${ic("ui_filter")}Средний по предметам</div><ul class="items">${subs.map(([k]) => subjRow(d, k, s.grades)).join("")}</ul></section>` : ""}
      ${topMiss.length ? `<section class="block"><div class="block-h">${ic("ui_clock")}Прогулы по предметам</div><ul class="tlist">${topMiss.map(([k, n]) => `<li><span class="t36">${ic(iconForSubj(k))}</span><b>${esc(subjTr(k))}</b><span>${n}</span></li>`).join("")}</ul></section>` : ""}
      <small class="note">Считается ${s.r.key === "year" ? "за учебный год" : `за ${s.r.key} период`}, ${esc(s.r.from.slice(8, 10) + "." + s.r.from.slice(5, 7))}–${esc(s.r.to.slice(8, 10) + "." + s.r.to.slice(5, 7))}: оценки и пропуски из Tahvel. Средний — простое среднее всех оценок, прогулы — пропуски без уважительной причины, опоздания не считаются. ${s.exact ? "Число уроков взято из журналов Tahvel." : schoolCal() ? "Число уроков посчитано примерно по обычному расписанию без каникул; отменённые уроки и e-õppe päev не учтены." : "Число уроков посчитано примерно по обычному расписанию, каникулы не вычтены, поэтому настоящий процент может быть выше."} Точные правила — у школы.</small>`;
  } else if (kind === "dgrades") {
    const subs = [...new Set(d.grades.map((g) => g.subject).filter(Boolean))].sort((a, b) => subjTr(a).localeCompare(subjTr(b)));
    const list = dFilter ? d.grades.filter((g) => g.subject === dFilter) : d.grades;
    body = `<div class="dstats one"><div class="dstat"><b>${avgOf(list)}</b><span>${dFilter ? esc(subjTr(dFilter)) : "Средний балл"} · ${list.length}</span></div></div>
      ${subs.length ? `<section class="block"><div class="block-h">${ic("ui_list")}Предметы</div><ul class="items">${subs.map((x) => subjRow(d, x)).join("")}</ul></section>` : ""}
      <small class="note">Простое среднее по оценкам из Tahvel, не официальная итоговая оценка</small>
      <section class="block"><div class="block-h">${ic("ui_star")}Все оценки</div>${list.length ? `<ul class="items">${list.map(gradeRow).join("")}</ul>` : `<small class="note">Оценок нет.</small>`}</section>`;
  } else {
    const late = d.absences.filter((a) => a.kind === "late"), miss = d.absences.filter((a) => a.kind !== "late");
    const bySubj = {};
    d.absences.forEach((a) => { const k = a.subject || "—"; bySubj[k] = (bySubj[k] || 0) + 1; });
    const top = Object.entries(bySubj).sort((a, b) => b[1] - a[1]).slice(0, 6);
    body = `<div class="dstats two"><div class="dstat"><b>${miss.length}</b><span>Пропуски</span></div><div class="dstat"><b>${late.length}</b><span>Опоздания</span></div></div>
      ${top.length ? `<section class="block"><div class="block-h">${ic("ui_filter")}Больше всего</div><ul class="tlist">${top.map(([k, n]) => `<li><span class="t36">${ic(iconForSubj(k))}</span><b>${esc(subjTr(k))}</b><span>${n}</span></li>`).join("")}</ul></section>` : ""}
      <section class="block">${d.absences.length ? `<ul class="items">${d.absences.map(absRow).join("")}</ul>` : `<small class="note">Пропусков нет.</small>`}</section>`;
  }
  el.innerHTML = `<div class="topbar"><button class="rbtn" data-go="${kind === "dsubj" ? dSubjBack : "diary"}" aria-label="Назад">${ic("ui_back")}</button>${gearBtn()}</div>
    <h1 class="title">${kind === "dsubj" ? `<span class="subj-ic">${ic(iconForSubj(dSubj))}</span>` : ""}${T}</h1>${body}`;
  el.querySelectorAll("[data-df]").forEach((b) => (b.onclick = () => { dFilter = b.dataset.df; render(); }));
  bindStipPeriods(el);
  if (kind !== "dsubj") el.querySelectorAll("[data-subj]").forEach((b) => b.dataset.subj && (b.onclick = () => { dSubj = b.dataset.subj; dSubjBack = kind; go("dsubj"); }));
}

const addDaysStr = (ds, n) => ymd(addDays(atTime(ds, "00:00"), n));
const subjTr = (name) => (name && dict && dict.subjectName ? dict.subjectName(name, settings.lang) : name || "");
const iconForSubj = (name) => (name && dict && dict.iconFor ? dict.iconFor(name) : "book");
const gradeClass = (g) => { const n = Number(g); return n >= 4 || /^A$/i.test(g) ? "ok" : n === 3 ? "mid" : n >= 1 || /^(MA|X)$/i.test(g) ? "bad" : "ok"; };

// ---------- свои ДЗ и заметки к уроку ----------
const noteKey = (l) => `${settings.school}|${settings.classId}|${l.date}|${l.startText}`;
const notes = () => store.get("notes", {});
const noteOf = (l) => (l && !l.isBreak ? notes()[noteKey(l)] || "" : "");
function setNote(key, text) {
  const n = notes();
  if (text.trim()) n[key] = { text: text.trim().slice(0, 500), subject: (n[key] && n[key].subject) || "" };
  else delete n[key];
  store.set("notes", n);
}
function editNote(l, fromHome = false) {
  const key = noteKey(l);
  const cur = notes()[key];
  const dlg = document.createElement("div");
  dlg.className = "note-dlg";
  dlg.innerHTML = `<div class="note-box block" role="dialog" aria-modal="true" aria-label="Заметка к уроку">
      <div class="block-h">${ic(l.icon)}${esc(l.subject)}</div>
      <small class="note">${dayLabel(l.date, new Date())} · ${l.startText}–${l.endText}${l.room ? " · каб. " + esc(l.room) : ""}${l.teacher ? " · " + esc(l.teacher) : ""}</small>
      <textarea id="noteText" rows="4" maxlength="500" placeholder="Что задано: упр. 5 стр. 40, взять линейку…">${esc(cur ? cur.text : "")}</textarea>
      <label class="toggle"><input type="checkbox" id="noteTest" ${cur && cur.test ? "checked" : ""}> <span>Контрольная или тест</span></label>
      <div class="row"><button class="pill white" id="noteSave">Сохранить</button>${cur ? `<button class="pill brown" id="noteDel">Удалить</button>` : ""}
        <button class="pill dark" id="noteCancel">Отмена</button></div>
      ${fromHome ? `<button class="pill brown" id="noteWeek">${ic("ui_calendar")}${t("Этот день в неделе")}</button>` : ""}
      ${l.hideKey ? `<button class="linkbtn" id="noteHide">Скрыть этот урок (каждую неделю)</button>` : ""}
      ${diaryButtonsHtml()}
    </div>`;
  document.body.appendChild(dlg);
  translateDom(dlg);
  const close = () => dlg.remove();
  dlg.onclick = (e) => { if (e.target === dlg) close(); };
  $("#noteCancel").onclick = close;
  $("#noteSave").onclick = () => {
    const isTest = $("#noteTest").checked;
    setNote(key, $("#noteText").value || (isTest ? t("Контрольная") : ""));
    const n = notes(); if (n[key]) { n[key].subject = l.subject; n[key].test = isTest || undefined; store.set("notes", n); }
    close(); render(); toast(isTest ? "Контрольная отмечена, отсчёт на главной" : "Заметка сохранена", 3500, "ok");
  };
  if (cur) $("#noteDel").onclick = () => { setNote(key, ""); close(); render(); };
  if (fromHome) $("#noteWeek").onclick = () => { close(); selectedDate = l.date; weekOffset = Math.round((mondayOf(atTime(l.date, "12:00")) - mondayOf(new Date())) / 6048e5) > 0 ? 1 : 0; go("week"); };
  if (l.hideKey) $("#noteHide").onclick = () => {
    const h = (settings.hidden = settings.hidden || {});
    const list = (h[settings.classId] = h[settings.classId] || []);
    if (!list.includes(l.hideKey)) list.push(l.hideKey);
    saveSettings(); close(); render(); toast("Урок скрыт. Вернуть: Настройки → Показ");
  };
  bindDiaryButtons(dlg);
  if (!fromHome) setTimeout(() => $("#noteText").focus(), 50);
}

// ---------- eKool / Tahvel ----------
const DIARIES = {
  ekool: { name: "eKool", url: "https://ekool.eu/", icon: "book" },
  tahvel: { name: "Tahvel", url: "https://tahvel.edu.ee/", icon: "literature" },
};
function diaryFor() {
  if (settings.diary && settings.diary !== "auto") return settings.diary === "none" ? [] : [settings.diary];
  return /techno|tehnikum|kutse|kolledz/i.test(settings.school) ? ["tahvel"] : ["ekool"];
}
function diaryButtonsHtml() {
  const list = diaryFor();
  if (!list.length) return "";
  return `<div class="row diary-row">${list.map((d) => d === "tahvel" && native && native.getTahvel
    ? `<button class="pill dark diary-btn" data-go="diary">${ic(DIARIES[d].icon)}Оценки и пропуски · Tahvel</button>`
    : `<button class="pill dark diary-btn" data-diary="${d}">${ic(DIARIES[d].icon)}ДЗ и оценки в ${DIARIES[d].name}</button>`).join("")}</div>`;
}
function openDiary(d) {
  const url = DIARIES[d].url;
  if (window.AndroidBridge && window.AndroidBridge.openDiary) window.AndroidBridge.openDiary(url);
  else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge) window.webkit.messageHandlers.bridge.postMessage({ type: "openDiary", url });
  else window.open(url, "_blank", "noopener");
}
function bindDiaryButtons(root) { root.querySelectorAll("[data-diary]").forEach((b) => (b.onclick = () => openDiary(b.dataset.diary))); }

function item(l, now, extra = "") {
  const state = [
    now && l.end <= now ? "past" : "",
    now && l.start <= now && now < l.end && !l.removed ? "now" : "",
    l.removed ? "removed" : "",
  ].join(" ");
  const tag = l.removed ? `<span class="tag rm">отменён</span>` : l.changed ? `<span class="tag chg">замена</span>` : "";
  const sub = [extra, l.room && `каб. ${esc(l.room)}`, l.isBreak ? "" : `${l.period} урок`, l.groups.length && esc(l.groups.join(", "))].filter(Boolean).join(" · ");
  const nt = noteOf(l);
  return `<li class="item ${state}" data-note="${esc(noteKey(l))}"><div class="t52">${ic(l.icon)}</div>
    <div><div class="nm"><span>${esc(l.subject)}</span>${tag}</div><div class="sb">${sub}</div>${l.teacher && settings.showTeachers !== false ? `<div class="tch">${esc(l.teacher)}</div>` : ""}${nt ? `<div class="hw${nt.test ? " test" : ""}">${ic(nt.test ? "ui_flag" : "ui_list")}<span>${esc(nt.text)}</span></div>` : ""}</div>
    <div class="amt">${l.startText}<small>${l.endText}</small></div></li>`;
}

const gearBtn = () => `<button class="rbtn" data-go="settings" aria-label="Настройки">${ic("ui_gear")}</button>`;
function topbar(right = gearBtn(), back = "home") {
  return `<div class="topbar"><button class="rbtn" data-go="${back}" aria-label="Назад">${ic("ui_back")}</button>${right}</div>`;
}

// ---------- профиль ----------
function avatarHtml(c) {
  const img = store.get("avatar", null);
  if (img) return `<img src="${img}" alt="">`;
  const name = (settings.profile && settings.profile.name || "").trim();
  if (name) return esc(name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase());
  return esc(c ? c.name.replace(/\s+/g, "").slice(0, 4) : "?");
}

// ---------- ГЛАВНАЯ ----------
function renderHome(now) {
  const el = $("#view-home");
  const c = cls();
  const name = (settings.profile && settings.profile.name || "").trim();
  const hdr = `<div class="hdr">
      <button class="avatar" data-go="profile" aria-label="Профиль">${avatarHtml(c)}</button>
      <div class="hello"><b>${c ? esc(c.name) : "Уроки"}</b><small>${longDate(now)}</small></div>
      ${gearBtn()}
    </div>`;
  if (!c) {
    el.innerHTML = hdr + `
      <div class="hold">
        <div class="lesson${cardBgUrl ? " photo" : ""}"${cardBgUrl ? ` style="background-image:url(${cardBgUrl})"` : ""}>
          <div class="ls-art">${ic("ui_school")}</div>
          <div class="ls-top"><span class="ls-status idle">Начнём</span></div>
          <div class="ls-subj">Выбери свой класс</div>
          <div class="ls-note">${esc(settings.school)}</div>
        </div>
        <div class="actions"><button class="act accent" data-go="profile">${ic("ui_school")}Выбрать класс</button>
        <button class="act brown" data-go="profile">${ic("ui_link")}Другая школа</button></div>
      </div>`;
    return;
  }
  const lessons = lessonsNow();
  const st = computeState(lessons, now);
  const today = ymd(now);
  const todayL = lessons.filter((l) => l.date === today && !l.removed && !l.isBreak);
  const passed = todayL.filter((l) => l.end <= now).length;
  const pct = todayL.length ? Math.round((passed / todayL.length) * 100) : 0;
  const changes = lessons.filter((l) => (l.changed || l.removed) && l.date >= today).length;

  const upd = base && base.fetched ? new Date(base.fetched) : null;
  let label = "Расписание обновлено", bigHtml = upd ? `${String(upd.getHours()).padStart(2, "0")}:${String(upd.getMinutes()).padStart(2, "0")}<small> ${dayLabel(ymd(upd), now).toLowerCase()}</small>` : "—";
  let card = `<div class="ls-top"><span class="ls-status idle">Свободно</span></div>
    <div class="ls-subj">Уроков пока нет</div><div class="ls-empty">На ближайшие две недели в расписании пусто</div>`;
  if (st) {
    const l = st.lesson;
    const isNow = st.mode === "now";
    const left = Math.max(0, Math.ceil((l.end - now) / 60e3));
    const until = Math.max(0, Math.ceil((l.start - now) / 60e3));
    label = isNow ? `Сейчас идёт · ещё ${left} мин` : `${l.isBreak ? "Дальше" : "Следующий урок"} · ${dayLabel(l.date, now).toLowerCase()}`;
    bigHtml = `${l.startText}<small> – ${l.endText}</small>`;
    const C = 2 * Math.PI * 44;
    const frac = isNow ? Math.min(1, Math.max(0, (l.end - now) / (l.end - l.start))) : 1;
    const today = l.date === ymd(now);
    let ringNum, ringCap;
    if (isNow) { ringNum = left; ringCap = "мин"; }
    else if (today && until < 100) { ringNum = until; ringCap = "мин до"; }
    else if (today) { ringNum = Math.round(until / 60); ringCap = "ч до"; }
    else { ringNum = l.startText; ringCap = dayLabel(l.date, now).toLowerCase(); }
    card = `
      <div class="ls-top">
        <span class="ls-status${isNow ? " on" : " idle"}">${isNow ? "Сейчас" : l.isBreak ? "Дальше" : "Следующий"}</span>
        ${l.changed ? `<span class="ls-chg">замена</span>` : ""}
        <span class="ls-num">${l.isBreak ? "" : esc(l.period) + " урок"}</span>
      </div>
      <div class="ls-body">
        <div>
          <div class="ls-subj">${esc(l.subject)}</div>
          ${l.room ? `<div class="ls-room"><small>кабинет</small><b>${esc(l.room)}</b></div>` : ""}
        </div>
        <div class="ls-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="tr" cx="50" cy="50" r="44"/><circle class="pr" cx="50" cy="50" r="44"
          stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/></svg><div><b${typeof ringNum === "number" ? ` data-count="${ringNum}"` : ""}>${ringNum}</b><small>${ringCap}</small></div></div>
      </div>
      <div class="ls-cells">
        <div><small>начало</small><b>${l.startText}</b></div>
        <div><small>конец</small><b>${l.endText}</b></div>
        <div><small>${l.groups.length ? "группа" : "день"}</small><b>${esc(l.groups.length ? l.groups.join(", ") : dayLabel(l.date, now))}</b></div>
      </div>`;
  }
  const next = st ? st.rest.find((x) => !x.isBreak) || st.rest[0] : null;
  el.innerHTML = hdr + `
    <div class="bal-wrap">
      <div class="bal-label">${label}</div>
      <div class="bal"><div class="coin">${ic(st ? st.lesson.icon : "ui_clock")}</div><div class="big">${bigHtml}</div>
</div>
    </div>
    <div class="hold">
      <div class="lesson${cardBgUrl ? " photo" : ""}${st && !st.lesson.isBreak ? " tap" : ""}"${cardBgUrl ? ` style="background-image:url(${cardBgUrl})"` : ""}${st && !st.lesson.isBreak ? ` id="lessonCard" role="button" tabindex="0" aria-label="Подробнее об уроке"` : ""}>${card}</div>
    </div>
    ${changes ? `<button class="chg-strip" data-go="changes"><i></i><span>${changes} ${plural(changes, "замена", "замены", "замен")} ${t("в расписании")}</span>${ic("ui_arrow")}</button>` : ""}
    ${st ? `<div class="tiles">
      <div class="tile dark">
        <div class="tile-h"><span class="dotic">${ic("ui_calendar")}</span>Уроки<br>сегодня</div>
        ${todayL.length ? `<div class="ring"><svg viewBox="0 0 100 100"><circle class="tr" cx="50" cy="50" r="42"/><circle class="pr" cx="50" cy="50" r="42"
          stroke-dasharray="${2 * Math.PI * 42}" stroke-dashoffset="${2 * Math.PI * 42 * (1 - pct / 100)}"/></svg><b><span data-count="${pct}">${pct}</span><small>%</small></b></div>` : `<div class="big2 quiet">Выходной</div>`}
        ${todayL.length ? `<div class="cap">Прошло: <b>${passed}/${todayL.length}</b> ${plural(todayL.length, "урока", "уроков", "уроков")}</div>` : ""}
      </div>
      <div class="tile brown">
        <div class="tile-h">Дальше</div>
        ${next ? `<div class="big2">${esc(next.subject)}</div><div class="meta">${next.startText}${next.room ? " · каб. " + esc(next.room) : ""}</div>`
              : `<div class="big2">Это последний урок</div>`}
      </div>
    </div>` : ""}`;
  const lc = $("#lessonCard");
  if (lc) { const open = () => editNote(st.lesson, true); lc.onclick = open; lc.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }; }
  renderHomework(el, now);
  renderBells(el, now);
}

// ---------- «Что задано» и кнопки дневника на главной ----------
function upcomingTests(now) {
  const today = ymd(now);
  return Object.entries(notes()).filter(([, v]) => v && v.test).map(([k, v]) => {
    const [sc, cl, date, time] = k.split("|");
    return { key: k, sc, cl, date, time, v };
  }).filter((x) => x.sc === settings.school && x.cl === String(settings.classId) && x.date >= today)
    .sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
}
function daysUntil(date, now) { return Math.round((atTime(date, "12:00") - atTime(ymd(now), "12:00")) / 864e5); }
function renderTests(el, now) {
  const list = upcomingTests(now).slice(0, 4);
  if (!list.length) return;
  const box = document.createElement("section");
  box.className = "block tests";
  box.innerHTML = `<div class="block-h">Контрольные</div><ul class="items">${list.map((x) => {
    const n = daysUntil(x.date, now);
    const when = n === 0 ? t("сегодня") : n === 1 ? t("завтра") : `${n} ${plural(n, "день", "дня", "дней")}`;
    const subj = x.v.subject || "";
    return `<li class="item${n <= 1 ? " soon" : ""}" data-note="${esc(x.key)}"><div class="t52">${ic(iconForSubj(subj))}</div>
      <div><div class="nm"><span>${esc(subj)}</span></div><div class="sb">${dayLabel(x.date, now)} · ${hmText(x.time)}</div>${x.v.text ? `<div class="hw test">${ic("ui_flag")}<span>${esc(x.v.text)}</span></div>` : ""}</div>
      <div class="cd">${n > 1 ? `<b>${n}</b><small>${plural(n, "день", "дня", "дней")}</small>` : `<b class="w">${when}</b>`}</div></li>`;
  }).join("")}</ul>`;
  el.appendChild(box);
}
function renderHomework(el, now) {
  renderTests(el, now);
  const today = ymd(now);
  const all = lessonsNow().filter((l) => l.date >= today && !l.removed && noteOf(l) && !noteOf(l).test).slice(0, 6);
  const tv = tahvel && usesTahvel() ? tahvel.tasks.filter((x) => x.date && x.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 5) : [];
  const box = document.createElement("section");
  box.className = "block hw-block";
  box.innerHTML = `<div class="block-h">${ic("ui_list")}Что задано</div>
    ${all.length ? `<ul class="items">${all.map((l) => `<li class="item" data-note="${esc(noteKey(l))}"><div class="t52">${ic(l.icon)}</div>
      <div><div class="nm"><span>${esc(l.subject)}</span></div><div class="sb">${dayLabel(l.date, now)} · ${l.startText}</div><div class="hw">${esc(noteOf(l).text)}</div></div><div></div></li>`).join("")}</ul>`
      : tv.length ? "" : `<small class="note">Нажми на урок в «Неделе», чтобы записать ДЗ или заметку.</small>`}
    ${tv.length ? `<ul class="items">${tv.map((x) => `<li class="item" data-go="diary"><div class="t52">${ic(iconForSubj(x.subject))}</div>
      <div><div class="nm"><span>${esc(subjTr(x.subject) || "Tahvel")}</span><span class="tag tvtag">Tahvel</span></div><div class="sb">${dayLabel(x.date, now)}</div><div class="hw">${esc(x.text)}</div></div><div></div></li>`).join("")}</ul>` : ""}
    ${diaryButtonsHtml()}`;
  el.appendChild(box);
  bindDiaryButtons(box);
}

// ---------- звонки и отсчёт до перемены ----------
let bellTimer = null;
function renderBells(el, now) {
  clearInterval(bellTimer);
  const per = Object.values(base.periods || {}).filter((p) => p.start && p.end)
    .map((p) => ({ name: p.name, s: p.start, e: p.end }))
    .sort((a, b) => (a.s < b.s ? -1 : 1));
  if (!per.length) return;
  const today = ymd(now);
  const hasToday = lessonsNow().some((l) => l.date === today && !l.removed && !l.isBreak);
  const at = (hm) => atTime(today, hm);
  const rows = per.map((p, i) => {
    const next = per[i + 1];
    const brk = next ? Math.round((at(next.s) - at(p.e)) / 60e3) : 0;
    return `<li class="bell" data-s="${p.s}" data-e="${p.e}"><b>${esc(p.name)}</b><span>${hmText(p.s)}–${hmText(p.e)}</span>${brk > 0 ? `<small>${brk} ${t("min")}</small>` : ""}</li>`;
  }).join("");
  const box = document.createElement("section");
  box.className = "block bells" + (store.get("bellsOpen", false) ? " open" : "");
  box.innerHTML = `<button class="bells-top" aria-expanded="${store.get("bellsOpen", false)}"><div><div class="stat-label" id="bellLabel"></div><div class="bell-count" id="bellCount">—</div></div>
    <span class="bells-more">${t("звонки")} <i>⌄</i></span><span class="bell-ic">${ic("bell")}</span></button><ol class="bell-list">${rows}</ol>`;
  box.querySelector(".bells-top").onclick = () => {
    const open = !box.classList.contains("open");
    box.classList.toggle("open", open); store.set("bellsOpen", open);
    box.querySelector(".bells-top").setAttribute("aria-expanded", open);
  };
  el.appendChild(box);
  const tick = () => {
    const n = new Date();
    let target = null, label = t("bellsDone");
    if (!hasToday) { $("#bellLabel").textContent = "Сегодня звонков нет"; $("#bellCount").hidden = true; return; }
    for (let i = 0; i < per.length; i++) {
      const s = at(per[i].s), e = at(per[i].e);
      if (n < s) { target = s; label = i === 0 ? t("toFirst") : t("toLesson"); break; }
      if (n < e) { target = e; label = t("toBell"); break; }
    }
    box.querySelectorAll(".bell").forEach((li) => {
      const s = at(li.dataset.s), e = at(li.dataset.e);
      li.classList.toggle("past", e <= n);
      li.classList.toggle("cur", s <= n && n < e);
    });
    $("#bellLabel").textContent = label;
    $("#bellCount").hidden = !target;
    if (!target) return;
    const sec = Math.max(0, Math.round((target - n) / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    $("#bellCount").textContent = h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
  };
  tick();
  bellTimer = setInterval(() => { if (view === "home") tick(); else clearInterval(bellTimer); }, 1000);
}

// ---------- НЕДЕЛЯ ----------
function renderWeek(now) {
  const el = $("#view-week");
  const lessons = lessonsNow();
  const mon = addDays(mondayOf(now), weekOffset * 7);
  const today = ymd(now);
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i);
    if ((i >= 5) && !lessons.some((l) => l.date === ymd(d))) continue;
    dates.push(ymd(d));
  }
  if (!selectedDate || !dates.includes(selectedDate)) {
    const st = computeState(lessons, now);
    selectedDate = weekOffset === 0 && st && dates.includes(st.lesson.date) ? st.lesson.date : dates.find((d) => d >= today) || dates[0];
  }
  const marks = new Set(lessons.filter((l) => l.changed || l.removed).map((l) => l.date));
  const sel = atTime(selectedDate, "00:00");
  const day = lessons.filter((l) => l.date === selectedDate);
  el.innerHTML = weekHead() + `
    <div class="seg wk-seg">
      <button class="${weekOffset === 0 ? "on" : ""}" data-week="0">Эта</button>
      <button class="${weekOffset === 1 ? "on" : ""}" data-week="1">Следующая</button>
      <button data-go="regular">Обычная</button>
    </div>
    <div class="week">${dates.map((ds) => {
      const d = atTime(ds, "00:00");
      const c = [ds === selectedDate ? "sel" : "", ds < today ? "past" : "", ds === today ? "today" : "", marks.has(ds) ? "chg" : ""].join(" ");
      return `<div><div class="wd">${DAY_SHORT[d.getDay()]}</div><button class="dtile ${c}" data-d="${ds}" aria-label="${longDate(d)}">${d.getDate()}</button></div>`;
    }).join("")}</div>
    <div class="sechdr">${ic("ui_calendar")}<span>${longDate(sel)}</span>
      ${weekOffset !== 0 || selectedDate !== today ? `<button class="pill brown sm" data-today>${t("Сегодня")}</button>` : ""}</div>
    <ul class="items">${day.length ? withBreaks(day, now) : `<li class="empty">Уроков нет</li>`}</ul>`;
  el.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { selectedDate = b.dataset.d; render(); }));
  el.querySelectorAll("[data-week]").forEach((b) => (b.onclick = () => { weekOffset = Number(b.dataset.week); selectedDate = null; render(); }));
  const td = $("[data-today]", el);
  if (td) td.onclick = () => { weekOffset = 0; selectedDate = null; render(); };
}

function weekHead() {
  return `<div class="wk-head"><h1 class="title">${t("Неделя")}</h1>
    <button class="rbtn" data-go="friend" aria-label="${t("withFriend")}">${ic("group")}</button>
    <button class="rbtn" data-more aria-label="${t("Ещё")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button></div>`;
}
/** Окошко снизу: закрывается тапом мимо, кнопкой «назад» и смахиванием вниз. */
function openSheet(html, { label = "", onClose } = {}) {
  closeSheet();
  const wrap = document.createElement("div");
  wrap.className = "sheet-wrap";
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><i class="sheet-grip" aria-hidden="true"></i>${html}</div>`;
  document.body.appendChild(wrap);
  translateDom(wrap);
  requestAnimationFrame(() => wrap.classList.add("on"));
  const sheet = wrap.firstElementChild;
  let y0 = null;
  sheet.addEventListener("touchstart", (e) => { y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sheet.addEventListener("touchmove", (e) => { if (y0 == null) return; const d = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translateY(${d}px)`; }, { passive: true });
  sheet.addEventListener("touchend", (e) => { if (y0 == null) return; const d = e.changedTouches[0].clientY - y0; y0 = null; sheet.style.transform = ""; if (d > 90) closeSheet(); });
  wrap.onclick = (e) => { if (e.target === wrap) closeSheet(); };
  wrap._onClose = onClose;
  return sheet;
}
function closeSheet() {
  const w = document.querySelector(".sheet-wrap");
  if (!w) return false;
  if (w._onClose) w._onClose();
  w.remove();
  return true;
}
function openWeekMenu() {
  const now = new Date();
  const ds = view === "week" ? selectedDate : null;
  const hasDay = ds && lessonsNow().some((l) => l.date === ds && !l.removed);
  const sheet = openSheet(`<div class="menu-list">
    ${hasDay ? `<button data-m="share">${ic("ui_share")}<span>${t("Поделиться днём")}<small>${longDate(atTime(ds, "00:00"))}</small></span></button>` : ""}
    <button data-m="ics">${ic("ui_download")}<span>${t("В календарь телефона")}<small>${t("Файл .ics на две недели")}</small></span></button>
    <button data-m="groups">${ic("ui_filter")}<span>${t("Мои группы")}<small>${t("Чужие уроки спрячутся")}</small></span></button>
  </div>`, { label: t("Ещё") });
  sheet.onclick = (e) => {
    const b = e.target.closest("[data-m]");
    if (!b) return;
    closeSheet();
    if (b.dataset.m === "share") shareDay(ds);
    else if (b.dataset.m === "ics") exportCalendar();
    else openGroups();
  };
  void now;
}
function openGroups() {
  const box = $("#groupFields");
  const home = box.parentElement, next = box.nextSibling;
  fillGroups();
  const sheet = openSheet(`<div class="sheet-h"><b>${t("Мои группы")}</b><button class="pill white sm" data-close>${t("Готово")}</button></div>
    <small class="note">${t("Уроки чужих групп спрячутся из расписания")}</small><div class="sheet-body"></div>`, {
    label: t("Мои группы"),
    onClose: () => { home.insertBefore(box, next); render(); },
  });
  if (!box.children.length) box.innerHTML = `<p class="note">${t("В этом классе нет деления на группы")}</p>`;
  sheet.querySelector(".sheet-body").appendChild(box);
  sheet.querySelector("[data-close]").onclick = closeSheet;
}

// ---------- ЗАМЕНЫ ----------
function changeRowsFor(items, classId) {
  return buildLessons(base, classId, { ...settings, groups: {}, subjGroups: {}, subjPick: {} }, items, dict).filter((l) => l.changed || l.removed);
}

function renderChanges(now) {
  const el = $("#view-changes");
  const today = ymd(now);
  let rows = [];
  if (changesScope === "mine") rows = lessonsNow().filter((l) => (l.changed || l.removed) && l.date >= today).map((l) => ({ l, cls: "" }));
  else if (schoolChanges) rows = schoolChanges.rows.filter((r) => r.l.date >= today);
  let list = "";
  if (changesScope === "school" && !schoolChanges) list = `<li class="empty" id="schoolLoading">Загружаю замены всех классов…</li>`;
  else if (!rows.length) list = `<li class="empty">Замен нет${changesScope === "mine" ? " у твоего класса" : ""}</li>`;
  else {
    rows.sort((a, b) => a.l.start - b.l.start || a.cls.localeCompare(b.cls, "ru", { numeric: true }));
    let last = "";
    for (const { l, cls } of rows) {
      if (l.date !== last) {
        last = l.date;
        list += `</ul><div class="sechdr">${ic("ui_calendar")}<span>${dayLabel(l.date, now)} · ${atTime(l.date, "00:00").getDate()} ${MONTHS[atTime(l.date, "00:00").getMonth()]}</span></div><ul class="items">`;
      }
      list += item(l, null, cls ? `<b class="cls">${esc(cls)}</b>` : "");
    }
  }
  el.innerHTML = `
    <h1 class="title">Замены<small>${rows.length ? `${rows.length} ${plural(rows.length, "изменение", "изменения", "изменений")} впереди` : "Обновляются автоматически"}</small></h1>
    <div class="pills">
      <button class="pill ${changesScope === "mine" ? "white" : "brown"}" data-scope="mine">Мой класс</button>
      <button class="pill ${changesScope === "school" ? "white" : "brown"}" data-scope="school">Вся школа</button>
    </div>
    <ul class="items">${list}</ul>`;
  el.querySelectorAll("[data-scope]").forEach((b) => (b.onclick = () => {
    if (b.dataset.scope === changesScope) return;
    changesScope = b.dataset.scope;
    render();
    if (changesScope === "school") loadSchoolChanges(false);
  }));
}

async function loadSchoolChanges(force) {
  if (schoolChanges && !force && Date.now() - schoolChanges.fetched < (CHECK_MIN - 2) * 60e3) return render();
  const rows = [];
  const classes = base.classes;
  let done = 0;
  const work = classes.map((c) => async () => {
    try {
      const cur = c.id === settings.classId && current ? current : await loadCurrentFor(c.id, false, c.id !== settings.classId);
      changeRowsFor(cur.items, c.id).forEach((l) => rows.push({ l, cls: c.name }));
    } catch {}
    done++;
    const el = $("#schoolLoading");
    if (el) el.textContent = `Загружаю замены всех классов… ${done}/${classes.length}`;
  });
  await Promise.all(Array.from({ length: native ? 4 : 8 }, async () => { while (work.length) await work.shift()(); }));
  schoolChanges = { fetched: Date.now(), rows };
  if (view === "changes") render();
}

// ---------- ОБЫЧНОЕ ----------
function renderRegular(now) {
  const el = $("#view-regular");
  const mon = mondayOf(now);
  const lessons = buildLessons(base, settings.classId, settings, regularItems(base, settings.classId, mon), dict);
  const days = [0, 1, 2, 3, 4, 5, 6].filter((i) => i < 5 || lessons.some((l) => l.date === ymd(addDays(mon, i))));
  if (regularDow == null || !days.includes(regularDow)) regularDow = Math.min(4, (now.getDay() + 6) % 7);
  const ds = ymd(addDays(mon, regularDow));
  const day = lessons.filter((l) => l.date === ds);
  const n = day.filter((l) => !l.isBreak).length;
  el.innerHTML = weekHead() + `
    <div class="seg wk-seg">
      <button data-week-go="0">Эта</button>
      <button data-week-go="1">Следующая</button>
      <button class="on">Обычная</button>
    </div>
    <div class="chips">${days.map((i) => {
      const d = addDays(mon, i);
      return `<button class="chip ${i === regularDow ? "sel" : ""}" data-dow="${i}">${DAY_SHORT[d.getDay()]}</button>`;
    }).join("")}</div>
    <div><div class="stat-label">Уроков в этот день · без замен</div>
      <div class="stat"><span data-count="${n}">${n}</span> ${plural(n, "урок", "урока", "уроков")}</div></div>
    <div class="dayrail">${days.map((i) => {
      const dl = lessons.filter((l) => l.date === ymd(addDays(mon, i)) && !l.isBreak);
      const max = Math.max(...days.map((k) => lessons.filter((l) => l.date === ymd(addDays(mon, k)) && !l.isBreak).length), 1);
      const bars = dl.map((l) => `<i class="${l.changed ? "hi" : ""}" style="height:${Math.max(18, Math.round(((l.end - l.start) / 60e3 / 100) * 100))}%"></i>`).join("");
      return `<button class="dcard ${i === regularDow ? "sel" : ""}" data-dow="${i}">
        <h3>${DAY_FULL[addDays(mon, i).getDay()]}</h3>
        <div class="cnt">${dl.length} <small>${plural(dl.length, "урок", "урока", "уроков")}</small></div>
        <div class="bars" style="width:${Math.round((dl.length / max) * 100)}%">${bars}</div></button>`;
    }).join("")}</div>
    <ul class="items">${day.length ? day.map((l) => item(l, null)).join("") : `<li class="empty">Уроков нет</li>`}</ul>
    ${base.ttName ? `<p class="foot">Расписание: ${esc(base.ttName)}</p>` : ""}`;
  el.querySelectorAll("[data-dow]").forEach((b) => (b.onclick = () => { regularDow = Number(b.dataset.dow); render(); }));
  el.querySelectorAll("[data-week-go]").forEach((b) => (b.onclick = () => { weekOffset = Number(b.dataset.weekGo); selectedDate = null; go("week"); }));
}

// ---------- ссылка и QR для друга ----------
const SITE = "https://kkostyy.github.io/Timetable-/";
const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
function myFriendLink() {
  const site = !native && /github\.io$/.test(location.hostname) ? location.origin + location.pathname : SITE;
  const g = settings.groups || {};
  return `${site}#f=${b64u(JSON.stringify({ s: settings.school, c: settings.classId, g: Object.keys(g).length ? g : undefined }))}`;
}
function applyFriendLink(text) {
  const m = /#f=([A-Za-z0-9_-]+)/.exec(text || "");
  if (!m) return false;
  let o; try { o = JSON.parse(unb64u(m[1])); } catch { toast("Ссылка не читается", 3500, "err"); return true; }
  if (!o || !o.c) { toast("Ссылка не читается", 3500, "err"); return true; }
  if (o.s !== settings.school) { toast(`Друг из другой школы (${o.s}). Сравнение работает внутри одной школы`, 5000, "err"); return true; }
  settings.friend = { classId: String(o.c), groups: o.g || {} };
  friendCur = null; saveSettings();
  toast("Расписание друга добавлено", 3500, "ok");
  go("friend"); loadFriend();
  return true;
}
function showMyQr() {
  const link = myFriendLink();
  let svg = "";
  try { const q = window.qrcode(0, "M"); q.addData(link); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 3, scalable: true }); } catch {}
  const c = cls();
  const dlg = document.createElement("div");
  dlg.className = "note-dlg";
  dlg.innerHTML = `<div class="note-box block qr-box" role="dialog" aria-modal="true" aria-label="Мой QR-код">
      <div class="block-h">Мой QR-код</div>
      <small class="note">Друг наводит камеру, открывается сайт и сравнение с тобой. В ссылке только школа, класс${Object.keys(settings.groups || {}).length ? " и группы" : ""}.</small>
      <div class="qr">${svg}<span>${esc(c ? c.name : "")}</span></div>
      <div class="row"><button class="pill white" id="qrCopy">Копировать</button><button class="pill dark" id="qrClose">Готово</button></div>
    </div>`;
  document.body.appendChild(dlg);
  translateDom(dlg);
  const close = () => dlg.remove();
  dlg.onclick = (e) => { if (e.target === dlg) close(); };
  $("#qrClose").onclick = close;
  $("#qrCopy").onclick = async () => {
    try { if (native && native.copy) native.copy(link); else await navigator.clipboard.writeText(link); toast("Ссылка скопирована", 3000, "ok"); }
    catch { toast(link, 8000); }
  };
}

// ---------- СРАВНЕНИЕ С ДРУГОМ ----------
let friendDate = null;
let friendCur = null;
async function loadFriend() {
  const id = settings.friend && settings.friend.classId;
  friendCur = null;
  if (!id) return render();
  try { friendCur = await loadCurrentFor(id, false, true); } catch { toast(t("noNet")); }
  if (view === "friend") render();
}
function renderFriend(now) {
  const el = $("#view-friend");
  const fid = settings.friend && settings.friend.classId;
  const mon = mondayOf(now);
  const dates = [0, 1, 2, 3, 4].map((i) => ymd(addDays(mon, i + (now.getDay() === 6 || now.getDay() === 0 ? 7 : 0))));
  if (!friendDate || !dates.includes(friendDate)) friendDate = dates.find((d) => d >= ymd(now)) || dates[0];
  const opts = base.classes.map((c) => `<option value="${esc(c.id)}" ${c.id === fid ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  let body = `<p class="empty">${t("pickFriend")}</p>`;
  if (fid && friendCur) {
    const mine = lessonsNow().filter((l) => l.date === friendDate && !l.removed);
    const his = buildLessons(base, fid, { ...settings, groups: (settings.friend && settings.friend.groups) || {} }, friendCur.items, dict)
      .filter((l) => l.date === friendDate && !l.removed);
    const per = Object.values(base.periods).filter((p) => p.start && p.end).sort((a, b) => (a.start < b.start ? -1 : 1));
    const at = (hm) => atTime(friendDate, hm);
    const busy = (list, s, e) => list.find((l) => l.start < e && l.end > s && !l.isBreak);
    let free = 0, together = 0;
    const firstStart = (l) => (l.length ? l[0].start : null);
    const rows = per.map((p) => {
      const s = at(p.start), e = at(p.end);
      const a = busy(mine, s, e), b = busy(his, s, e);
      const inDay = (list) => list.length && s >= firstStart(list) && e <= list[list.length - 1].end;
      if (!a && !b && !inDay(mine) && !inDay(his)) return "";
      let cls = "", tag = "";
      if (!a && !b) { cls = "both-free"; tag = t("bothFree"); free++; }
      else if (a && b && a.subject === b.subject && a.room === b.room) { cls = "together"; tag = t("together"); together++; }
      const cell = (l) => (l ? `<div class="fc">${ic(l.icon)}<span><b>${esc(l.subject)}</b><small>${esc(l.room || "")}</small></span></div>` : `<div class="fc free">${t("free")}</div>`);
      return `<li class="frow ${cls}"><div class="ft"><b>${hmText(p.start)}</b><small>${hmText(p.end)}</small></div>${cell(a)}${cell(b)}${tag ? `<i class="ftag">${tag}</i>` : ""}</li>`;
    }).join("");
    const endOf = (list) => (list.length ? list[list.length - 1].endText : "—");
    const fname = (base.classes.find((c) => c.id === fid) || {}).name || "";
    body = `
      <div class="fsum">
        <div class="fs"><b data-count="${free}">${free}</b><small>${t("commonFree")}</small></div>
        <div class="fs"><b data-count="${together}">${together}</b><small>${t("togetherCnt")}</small></div>
        <div class="fs"><b>${endOf(mine)} / ${endOf(his)}</b><small>${t("endTimes")}</small></div>
      </div>
      <div class="fhead"><span></span><b>${t("me")}</b><b>${esc(fname)}</b></div>
      <ul class="frows">${rows || `<li class="empty">${t("noLessons")}</li>`}</ul>`;
  } else if (fid) body = `<p class="empty">${t("loading")}</p>`;
  el.innerHTML = topbar("<span></span>", "week") + `
    <h1 class="title">${t("withFriend")}</h1>
    <div class="fqr"><button class="act accent" id="myQr">${ic("ui_qr")}Мой QR-код</button>
      <div class="link-row"><input id="friendLink" type="url" inputmode="url" placeholder="Ссылка друга" autocomplete="off"><button class="sq brown" id="friendLinkGo" aria-label="Открыть ссылку">${ic("ui_arrow")}</button></div></div>
    <label class="field"><span>${t("friendClass")}</span><select id="friendSel"><option value="">—</option>${opts}</select></label>
    <div class="chips">${dates.map((ds) => { const d = atTime(ds, "00:00");
      return `<button class="chip ${ds === friendDate ? "sel" : ""}" data-fd="${ds}">${DAY_SHORT[d.getDay()]} ${d.getDate()}</button>`; }).join("")}</div>
    ${body}`;
  $("#myQr").onclick = showMyQr;
  $("#friendLinkGo").onclick = () => { if (!applyFriendLink($("#friendLink").value)) toast("Вставь ссылку вида …#f=…", 3500, "err"); };
  $("#friendSel").onchange = (e) => { settings.friend = { classId: e.target.value || null, groups: {} }; saveSettings(); loadFriend(); };
  el.querySelectorAll("[data-fd]").forEach((b) => (b.onclick = () => { friendDate = b.dataset.fd; render(); }));
  if (fid && !friendCur) loadFriend();
}

// ---------- навигация и отрисовка ----------
function go(v) {
  if (v === view) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  animateNext = true;
  if (!settings.classId && ["week", "changes", "regular"].includes(v)) v = "profile";
  if (v === "dgrades" && view === "diary") dFilter = "";
  view = v;
  store.set("view", ["settings", "profile", "widget"].includes(v) ? "home" : ["dtasks", "dgrades", "dabs", "dstip", "dsubj"].includes(v) ? "diary" : v);
  closeSheet();
  if (v === "settings" || v === "profile") openSettings();
  if (v === "widget") { readPlaced(); fillWidget(); }
  if (v === "changes" && changesScope === "school") loadSchoolChanges(false);
  render();
  window.scrollTo({ top: 0 });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-go]");
  if (b) { go(b.dataset.go); return; }
  const sh = e.target.closest("[data-share]");
  if (sh) { shareDay(sh.dataset.share); return; }
  if (e.target.closest("[data-ics]")) { exportCalendar(); return; }
  if (e.target.closest("[data-more]")) { openWeekMenu(); return; }
  const it = e.target.closest(".item[data-note]");
  if (it && !it.classList.contains("removed")) {
    const l = lessonsNow().find((x) => noteKey(x) === it.dataset.note && !x.removed);
    if (l && !l.isBreak) editNote(l);
  }
});

const PARENT = { widget: "settings", settings: "home", profile: "home", friend: "week", regular: "week", week: "home", changes: "home", diary: "home",
  dtasks: "diary", dgrades: "diary", dabs: "diary", dstip: "diary" };
window.__back = () => {
  if (closeStandby()) return 1;
  if (closeSheet()) return 1;
  const nd = document.querySelector(".note-dlg");
  if (nd) { nd.remove(); return 1; }
  const p = view === "dsubj" ? dSubjBack : PARENT[view];
  if (!p) return 0;
  go(p);
  return 1;
};

function render() {
  const now = new Date();
  const vv = ["dtasks", "dgrades", "dabs", "dstip", "dsubj"].includes(view) ? "dlist" : view;
  document.querySelectorAll(".view").forEach((s) => (s.hidden = s.dataset.view !== vv));
  const tabOf = vv === "dlist" ? "diary" : vv === "regular" || vv === "friend" ? "week" : view;
  document.querySelectorAll("#tabbar [data-go]").forEach((b) => b.classList.toggle("on", b.dataset.go === tabOf));
  // кнопка «Оценки» — в приложении, когда школа ведёт дневник в Tahvel (или он уже загружен)
  $("#diaryTab").hidden = !(native && native.getTahvel && (usesTahvel() || tahvel));
  const today = ymd(now);
  const hasChanges = lessonsNow().some((l) => (l.changed || l.removed) && l.date >= today);
  $("#changesDot").hidden = !hasChanges;
  if (view === "home") renderHome(now);
  else if (view === "diary") renderDiary(now);
  else if (["dtasks", "dgrades", "dabs", "dstip", "dsubj"].includes(view)) renderDList(now);
  else if (!base || !settings.classId) { /* настройки */ }
  else if (view === "week") renderWeek(now);
  else if (view === "changes") renderChanges(now);
  else if (view === "regular") renderRegular(now);
  else if (view === "friend") renderFriend(now);
  hydrate();
  translateDom(document.body);
  const cur = document.querySelector(`.view[data-view="${vv}"]`);
  if (!animateNext && cur) { clearTimeout(cur._animT); cur.classList.remove("anim"); }
  if (animateNext) { animateNext = false; animateView(cur); }
}

// Анимации: блоки по очереди, числа «досчитываются»
function animateView(el) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.remove("anim");
  void el.offsetWidth;
  [...el.children].forEach((c, i) => c.style.setProperty("--i", i));
  for (const sel of [".item", ".dtile", ".chip", ".dcard", ".tile", ".act", ".sw", ".frow", ".bell"]) {
    el.querySelectorAll(sel).forEach((c, j) => c.style.setProperty("--j", j));
  }
  el.querySelectorAll(".dcard").forEach((d) => d.querySelectorAll(".bars i").forEach((b, k) => b.style.setProperty("--k", k)));
  el.querySelectorAll(".ring .pr, .ls-ring .pr").forEach((c) => c.style.setProperty("--c", c.getAttribute("stroke-dasharray")));
  el.querySelectorAll("[data-count]").forEach((n) => {
    const to = Number(n.dataset.count);
    if (!isFinite(to)) return;
    const t0 = performance.now(), dur = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      n.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    n.textContent = "0";
    requestAnimationFrame(step);
  });
  el.classList.add("anim");
  clearTimeout(el._animT);
  el._animT = setTimeout(() => el.classList.remove("anim"), 2200);
}

// ---------- тост ----------
let toastT;
function toast(text, ms = 3500, kind = "info") {
  const t = $("#toast");
  t.className = "toast " + kind;
  t.innerHTML = `<i class="tic">${ic(kind === "ok" ? "ui_check" : kind === "err" ? "ui_plus" : "ui_clock")}</i><span></span>`;
  t.querySelector("span").textContent = translateText(text);
  t.hidden = false;
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), ms);
}

// ---------- настройки ----------
function saveSettings() {
  store.set("settings", settings);
  if (native && base) {
    const wc = widgetCtx(new Date());
    native.saveSettings({ ...settings, className: (cls() || {}).name || "", resolvedTheme: theme, widgetPhoto: !!store.get("bg", null), widgetStats: widgetStats(),
      widgetBells: wc.bells || [], widgetAvg: wc.real ? widgetAvgSeries() : [] });
  }
}

// ---------- конструктор виджета ----------
function widgetStats() {
  if (!tahvel || !Array.isArray(tahvel.grades)) return null;
  try {
    const s = stipendState(tahvel, new Date());
    return { avg: s.avg !== null ? fmt1(s.avg) : "—", miss: s.pct !== null ? fmt1(s.pct, 1) + " %" : "—", missSub: s.total ? `${s.skip} из ${s.exact ? "" : "≈"}${s.total}` : "" };
  } catch { return null; }
}
/** Как менялся средний балл: после каждой оценки, последние 12 точек. */
function widgetAvgSeries() {
  if (!tahvel || !Array.isArray(tahvel.grades)) return [];
  try {
    const r = stipendState(tahvel, new Date()).r;
    const g = tahvel.grades.filter((x) => inRange(x, r)).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const out = []; let sum = 0, n = 0;
    g.forEach((x) => { const v = numGrades([x])[0]; if (v) { sum += v; n++; out.push(Math.round((sum / n) * 100) / 100); } });
    if (out.length <= 12) return out;
    return Array.from({ length: 12 }, (_, i) => out[Math.round((i / 11) * (out.length - 1))]);
  } catch { return []; }
}
/** Неделя для блока «Неделя»: дни × уроки, у каждой клетки своё состояние. */
function widgetWeek(lessons, now) {
  let mon = mondayOf(now);
  if (now.getDay() === 6 || now.getDay() === 0) mon = addDays(mon, 7);
  const out = [];
  for (let i = 0; i < 5; i++) {
    const date = ymd(addDays(mon, i));
    const day = lessons.filter((l) => l.date === date && !l.isBreak);
    const cells = [];
    // по порядку уроков в дне: сдвоенные уроки иначе дают дыры
    day.filter((l) => !l.removed || !day.some((x) => !x.removed && x.startText === l.startText)).forEach((l) => {
      const k = cells.length;
      if (k > 9) return;
      const v = l.removed ? "r" : l.start <= now && now < l.end ? "now" : l.end <= now ? "x" : l.changed ? "c" : "n";
      if (!cells[k] || cells[k] === "r") cells[k] = v;
    });
    for (let k = 0; k < cells.length; k++) cells[k] = cells[k] || "";
    out.push({ lab: t(DAY_SHORT[(i + 1) % 7] || ["ПН", "ВТ", "СР", "ЧТ", "ПТ"][i]).toUpperCase(), today: date === ymd(now), cells });
  }
  return out;
}
function widgetCtx(now) {
  const lessons = lessonsNow();
  const st = computeState(lessons, now);
  if (!st) return sampleCtx(now);
  const later = lessons.filter((l) => !l.removed && !l.isBreak && l.date > st.lesson.date);
  const nd = later.length ? later[0].date : null;
  return {
    st, now, nextDay: nd ? later.filter((l) => l.date === nd) : [], nextDayLabel: nd ? dayLabel(nd, now) : "",
    dayLabel: (l) => dayLabel(l.date, now), stats: widgetStats() || { avg: "—", miss: "—", missSub: "" }, real: true,
    avgSeries: widgetAvgSeries(), week: widgetWeek(lessons, now),
    bells: Object.values(base?.periods || {}).filter((p) => p.start && p.end).sort((a, b) => (a.start.padStart(5, "0") < b.start.padStart(5, "0") ? -1 : 1))
      .slice(0, 10).map((p) => ({ name: p.name, s: p.start, e: p.end })),
  };
}
let wgSize = "large";
let wgSlot = "tl";
const WG_SLOT_NAME = { tl: "верх · слева", tr: "верх · справа", table: "низ", t2: "низ 2", t3: "низ 3" };
const WG_BLOCKS = [
  ...W_TOPS.filter(([v]) => v !== "none").map(([v, n]) => [v, n, "top"]),
  ...W_TABLES.filter(([v]) => v !== "none").map(([v, n]) => [v, n, "table"]),
];
const WG_NEW = new Set(["day", "route", "avg", "week", "pribor", "agenda", "forest"]);
// готовые наборы: стиль + блоки
const WG_PRESETS = [
  ["Классика", { ...WIDGET_DEFAULT }],
  ["Повестка", { style: "forest", tl: "none", tr: "none", table: "agenda", t2: "none", t3: "none", count: "bell" }],
  ["Приборы", { style: "pribor", tl: "ring", tr: "day", table: "week", count: "bell" }],
  ["Дорога", { style: "clean", tl: "route", tr: "countdown", table: "next", count: "bell" }],
  ["Учёба", { style: "paper", tl: "lesson", tr: "ring", table: "avg", count: "day" }],
];
let wgInst = null; // id виджета на экране Android, который сейчас настраиваем
let wgList = [];
const wgCfg = () => widgetCfg(settings, wgSize, wgInst);
const SIZE_NAME = { large: "4×4", medium: "4×2", small: "2×2" };
/** Какие виджеты «Уроки» стоят на экране телефона (только Android). */
function readPlaced() {
  try { wgList = window.AndroidBridge && window.AndroidBridge.getWidgets ? JSON.parse(window.AndroidBridge.getWidgets() || "[]") : []; } catch { wgList = []; }
  if (wgInst != null && !wgList.some((x) => x.id === wgInst)) wgInst = null;
}
window.__editWidget = (id) => {
  readPlaced();
  const w = wgList.find((x) => x.id === Number(id));
  if (w) { wgInst = w.id; wgSize = w.kind; }
  go("widget"); fillWidget();
};
function fillWidget() {
  const el = $("#wgBlock");
  if (!el) return;
  const cfg = wgCfg();
  const c = widgetCtx(new Date());
  const photo = cardBgUrl || null;
  if (wgSize === "medium" && wgSlot !== "tl" && wgSlot !== "tr" && (cfg.tl !== "none" || cfg.tr !== "none")) wgSlot = "tl";
  if (!["tl", "tr", "table", "t2", "t3"].includes(wgSlot)) wgSlot = "tl";
  el.querySelector("#wgSize").querySelectorAll("button").forEach((b) => b.classList.toggle("on", wgInst == null && b.dataset.v === wgSize));
  $("#wgInst").hidden = !wgList.length;
  $("#wgInst").innerHTML = wgList.length ? `<span class="wg-inst-h">${t("На экране")}</span>` + wgList.map((x, i) => `<button class="chip${wgInst === x.id ? " on" : ""}" data-inst="${x.id}" data-kind="${x.kind}">${t("Виджет")} ${i + 1} · ${SIZE_NAME[x.kind]}${widgetHasOwn(x.id) ? " •" : ""}</button>`).join("") : "";
  $("#wgPrev").innerHTML = widgetHTML(cfg, c, wgSize, photo, wgSize !== "small");
  $("#wgPrev").querySelectorAll(".wg-slot").forEach((x) => x.classList.toggle("sel", x.dataset.slot === wgSlot));
  // раскладка: у среднего нет низа, у маленького — один блок
  const lays = wgSize === "small" ? [] : W_LAYOUTS.filter(([v]) => wgSize === "large" || !v.includes("+") || v === "0+1");
  const lay = layoutOf(cfg);
  $("#wgLayout").innerHTML = lays.map(([v, name]) => `<button class="wg-lay${lay === v ? " on" : ""}" data-lay="${v}" aria-pressed="${lay === v}"><span class="wg-lay-i l${v.replace("+", "p")}"><i></i><i></i><i></i><i></i></span>${t(name)}</button>`).join("");
  $("#wgLayoutH").hidden = !lays.length;
  const timed = [cfg.tl, cfg.tr].some((b) => b === "ring" || b === "countdown");
  $("#wgCountH").hidden = !timed;
  $("#wgCount").hidden = !timed;
  $("#wgCount").innerHTML = W_COUNTS.map(([v, name]) => `<button class="${cfg.count === v ? "on" : ""}" data-cnt="${v}">${t(name)}</button>`).join("");
  $("#wgPresets").innerHTML = WG_PRESETS.map(([name, p], i) => `<button class="wg-opt" data-preset="${i}"><span class="wg-thumb large">${widgetHTML({ ...cfg, ...p }, c, "large", photo)}</span><span class="wg-name">${t(name)}</span></button>`).join("");
  $("#wgSizeNote").textContent = wgInst != null ? t("Настройки только для этого виджета на экране.") + (widgetHasOwn(wgInst) ? "" : " " + t("Пока он как все такого размера.")) : t(`Настройки для размера ${SIZE_NAME[wgSize]}. У каждого размера свои.`);
  $("#wgReset").hidden = !(wgInst != null && widgetHasOwn(wgInst));
  const box = el.querySelector('.wg-opts[data-wk="style"]');
  // миниатюра — весь виджет в этом стиле
  box.innerHTML = W_STYLES.map(([v, name]) => `<button class="wg-opt${cfg.style === v ? " on" : ""}" data-wv="${v}" aria-pressed="${cfg.style === v}">
    <span class="wg-thumb large">${widgetHTML({ ...cfg, style: v }, c, "large", photo)}</span><span class="wg-name">${t(name)}${WG_NEW.has(v) ? ` <i class="wg-new">NEW</i>` : ""}</span></button>`).join("");
  const where = (v) => ["tl", "tr", "table", "t2", "t3"].find((k) => cfg[k] === v && (!["t2", "t3"].includes(k) || cfg.table !== "none"));
  const blocks = WG_BLOCKS.filter(([, , kind]) => wgSize === "large" || kind === "top" || wgSize === "medium");
  $("#wgBlocks").innerHTML = blocks.map(([v, name, kind]) => {
    const at = where(v);
    const mini = kind === "top" ? { ...cfg, tl: v, tr: "none", table: "none" } : { ...cfg, tl: "none", tr: "none", table: v };
    return `<div class="wg-brow${at ? " on" : ""}" data-b="${v}" data-kind="${kind}" role="button" tabindex="0">
      <span class="wg-mini">${widgetHTML(mini, c, "medium", photo)}</span>
      <span class="wg-bname">${t(name)}${WG_NEW.has(v) ? ` <i class="wg-new">NEW</i>` : ""}</span>
      ${at ? `<span class="wg-badge">${WG_SLOT_NAME[at]}</span>` : ""}
      <span class="wg-sw${at ? " on" : ""}" role="switch" aria-checked="${!!at}"></span></div>`;
  }).join("");
  fitWidgets(el);
}
const widgetHasOwn = (id) => !!(settings.widget && settings.widget.inst && settings.widget.inst[id]);
function setWidget(next) {
  const w = { ...(settings.widget || {}) };
  if (wgInst != null) {
    w.inst = { ...(w.inst || {}), [wgInst]: next };
    settings.widget = w; saveSettings(); fillWidget();
    if (native) toast("Виджет обновлён", 1800, "ok");
    return;
  }
  w.per = { ...(w.per || {}), [wgSize]: next };
  // большой — основной: его читают старые версии виджета
  if (wgSize === "large") Object.assign(w, { style: next.style, tl: next.tl, tr: next.tr, table: next.table, count: next.count });
  settings.widget = w;
  saveSettings();
  fillWidget();
  if (native) toast("Виджет обновлён", 1800, "ok");
}
function setLayout(v) {
  const cfg = { ...wgCfg() };
  const [top, bot] = v.split("+").map(Number);
  const tops = [cfg.tl, cfg.tr].filter((b) => b !== "none");
  const first = tops[0] || "lesson";
  const second = tops[1] || ["ring", "countdown", "day", "lesson"].find((b) => b !== first);
  Object.assign(cfg, { tl: top ? first : "none", tr: top === 2 ? second : "none" });
  const have = bottomsOf(cfg), used = [...have];
  const pool = ["next", "stats", "avg", "week", "days", "bells"];
  ["table", "t2", "t3"].forEach((k, i) => {
    if (bot > i) { const b = have[i] || pool.find((x) => !used.includes(x)); used.push(b); cfg[k] = b; } else cfg[k] = "none";
  });
  if (!bot) cfg.table = "none";
  wgSlot = top ? "tl" : "table";
  setWidget(cfg);
}
function placeBlock(v, kind, forceOff) {
  const cfg = { ...wgCfg() };
  const BOT = ["table", "t2", "t3"];
  const at = ["tl", "tr", ...BOT].find((k) => cfg[k] === v);
  if (forceOff || (at && at === wgSlot)) {
    if (at === "table" && cfg.t2 !== "none") { cfg.table = cfg.t2; cfg.t2 = cfg.t3; cfg.t3 = "none"; } // сдвигаем низ влево
    else if (at === "t2") { cfg.t2 = cfg.t3; cfg.t3 = "none"; }
    else if (at) cfg[at] = "none";
    return setWidget(cfg);
  }
  const isBot = (k) => BOT.includes(k);
  const fits = (k) => (kind === "table" ? isBot(k) : !isBot(k));
  let slot = fits(wgSlot) ? wgSlot : kind === "table" ? "table" : cfg.tl === "none" ? "tl" : cfg.tr === "none" ? "tr" : "tl";
  if (kind === "table" && wgSize === "medium") { cfg.tl = "none"; cfg.tr = "none"; slot = "table"; }
  if (at && at !== slot) cfg[at] = fits(at) && kind === "top" ? cfg[slot] : "none"; // переставляем местами
  cfg[slot] = v;
  wgSlot = slot;
  setWidget(cfg);
}
$("#wgBlock").addEventListener("click", (e) => {
  const sz = e.target.closest("#wgSize button");
  if (sz) { wgSize = sz.dataset.v; wgInst = null; fillWidget(); return; }
  const ins = e.target.closest("[data-inst]");
  if (ins) { wgInst = Number(ins.dataset.inst); wgSize = ins.dataset.kind; fillWidget(); return; }
  if (e.target.closest("#wgReset")) {
    const w = { ...(settings.widget || {}) }; const inst = { ...(w.inst || {}) }; delete inst[wgInst]; w.inst = inst;
    settings.widget = w; saveSettings(); fillWidget(); return;
  }
  const sl = e.target.closest(".wg-slot");
  if (sl) { wgSlot = sl.dataset.slot; fillWidget(); return; }
  if (e.target.closest("#wgSwap")) { const c0 = wgCfg(); return setWidget({ ...c0, tl: c0.tr, tr: c0.tl }); }
  const ly = e.target.closest("[data-lay]");
  if (ly) return setLayout(ly.dataset.lay);
  const cn = e.target.closest("[data-cnt]");
  if (cn) return setWidget({ ...wgCfg(), count: cn.dataset.cnt });
  const pr = e.target.closest("[data-preset]");
  if (pr) return setWidget({ ...WG_PRESETS[+pr.dataset.preset][1] });
  const row = e.target.closest(".wg-brow");
  if (row) {
    const sw = e.target.closest(".wg-sw");
    const on = row.classList.contains("on");
    return placeBlock(row.dataset.b, row.dataset.kind, sw && on);
  }
  const b = e.target.closest(".wg-opt");
  if (!b) return;
  setWidget({ ...wgCfg(), style: b.dataset.wv });
});
$("#wgBlock").addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.closest(".wg-brow")) { e.preventDefault(); e.target.closest(".wg-brow").click(); }
});

// ---------- режим ожидания: телефон лёжа на зарядке ----------
$("#wgStandby").onclick = () => openStandby();
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeStandby(); });
let sbTimer = null, sbLock = null;
function standbyHTML() {
  const now = new Date();
  const c = widgetCtx(now);
  const cfg = { ...wgCfg(), style: "pribor", table: "none" };
  const l = c.st.lesson;
  const hm = `${now.getHours()}:${pad(now.getMinutes())}`;
  const date = now.toLocaleDateString(settings.lang === "et" ? "et-EE" : settings.lang === "en" ? "en-GB" : "ru-RU", { weekday: "long", day: "numeric", month: "long" });
  const nxt = (c.st.rest || []).find((x) => !x.isBreak && !x.removed);
  return `<div class="sb-cap sb-clock"><b>${hm}</b><small>${esc(date)}</small></div>
    <div class="sb-cap sb-w">${widgetHTML({ ...cfg, tl: "lesson", tr: "ring" }, c, "medium")}
      <div class="sb-next">${nxt ? `<span>${t("Потом")}</span><b>${esc(nxt.subject || "")}</b><span class="mono">${nxt.startText}${nxt.room ? " · " + esc(nxt.room) : ""}</span>` : `<span>${l ? esc(c.nextDayLabel || "") : ""}</span>`}</div></div>`;
}
async function openStandby() {
  let el = $("#standby");
  if (!el) { el = document.createElement("div"); el.id = "standby"; el.className = "standby"; document.body.append(el); }
  const draw = () => { el.innerHTML = `<div class="sb-in">${standbyHTML()}</div><small class="sb-hint">${t("Нажми, чтобы выйти")}</small>`; fitWidgets(el); };
  draw();
  el.hidden = false;
  el.onclick = closeStandby;
  clearInterval(sbTimer); sbTimer = setInterval(draw, 15000);
  if (window.AndroidBridge && window.AndroidBridge.standby) window.AndroidBridge.standby(true);
  else {
    try { await document.documentElement.requestFullscreen(); } catch {}
    try { await screen.orientation.lock("landscape"); } catch {}
  }
  try { sbLock = await navigator.wakeLock.request("screen"); } catch {}
}
function closeStandby() {
  const el = $("#standby");
  if (!el || el.hidden) return false;
  el.hidden = true; clearInterval(sbTimer);
  if (window.AndroidBridge && window.AndroidBridge.standby) window.AndroidBridge.standby(false);
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  try { sbLock && sbLock.release(); } catch {}
  sbLock = null;
  return true;
}

function fillClasses() {
  $("#classSel").innerHTML = `<option value="">— выбери класс —</option>` +
    (base ? base.classes : []).map((c) => `<option value="${esc(c.id)}" ${c.id === settings.classId ? "selected" : ""}>${esc(c.name)}${c.note ? " — " + esc(c.note) : ""}</option>`).join("");
}

// Мои группы: список предметов, у каждого — своя группа. Чего нет в списке — «Добавить предмет».
const SUBJ_FIRST = /ingl|english|англ|võõrkeel|voorkeel|eesti|эст|matem|матем|vene|русск/i;
function fillGroups() {
  const box = $("#groupFields");
  const cid = settings.classId;
  if (!base || !cid) { box.innerHTML = ""; return; }
  const items = (current && current.items) || [];
  const all = subjectChoices(base, cid, items);
  const allGroups = [...new Set(all.flatMap((x) => x.groups))];
  const pick = (settings.subjPick && settings.subjPick[cid]) || {};
  const extra = (settings.subjExtra && settings.subjExtra[cid]) || [];
  const oldSubj = (settings.subjGroups && settings.subjGroups[cid]) || {};
  const oldDiv = (settings.groups && settings.groups[cid]) || {};
  const divs = base.groups[cid] || {};
  const divOf = (g) => Object.keys(divs).find((d) => divs[d].names.includes(g));
  const nameOf = (x) => subjKey(dict.subjectName(x.raws[0], settings.lang)) || x.key;
  const rank = (x) => (SUBJ_FIRST.test(x.key + " " + nameOf(x)) ? 0 : 1);
  const shown = all.filter((x) => x.options.length || extra.includes(x.key))
    .sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
  // что выбрано сейчас, с учётом старых настроек
  const cur = (x) => {
    if (pick[x.key]) return pick[x.key] === "*" ? "" : pick[x.key];
    for (const r of x.raws) if (oldSubj[r]) return oldSubj[r];
    for (const g of x.groups) { const d = divOf(g); if (d && oldDiv[d]) return oldDiv[d]; }
    return "";
  };
  const optLabel = (x, o) => (o.raw ? (o.raw.slice(x.key.length).replace(/^[\s,.:-]+/, "") || o.raw) : dict.groupName(o.v, settings.lang));
  const row = (x) => {
    const opts = x.options.length ? x.options : allGroups.map((v) => ({ v }));
    const v = cur(x);
    return `<div class="sg-row"><span class="sg-ic">${ic(iconForSubj(x.raws[0]))}</span>
      <span class="sg-name">${esc(nameOf(x))}</span>
      <select data-key="${esc(x.key)}" aria-label="${esc(t("Группа"))} · ${esc(nameOf(x))}" class="${v ? "on" : ""}">
        <option value="">${t("Все группы")}</option>
        ${opts.map((o) => `<option value="${esc(o.v)}" ${v === o.v ? "selected" : ""}>${esc(optLabel(x, o))}</option>`).join("")}
      </select>
      ${extra.includes(x.key) && !x.options.length ? `<button class="sg-x" data-rm="${esc(x.key)}" aria-label="${esc(t("Убрать"))}">×</button>` : ""}</div>`;
  };
  const rest = all.filter((x) => !shown.includes(x)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  box.innerHTML = `<div class="sg-h">${t("Мои группы")}</div>
    ${shown.length ? `<div class="sg-list">${shown.map(row).join("")}</div>` : `<p class="note">${t("В этом классе нет деления на группы")}</p>`}
    ${rest.length && allGroups.length ? `<label class="field sg-add"><span>${t("Нет нужного предмета?")}</span><select id="sgAdd"><option value="">＋ ${t("Добавить предмет")}</option>
      ${rest.map((x) => `<option value="${esc(x.key)}">${esc(nameOf(x))}</option>`).join("")}</select></label>` : ""}`;
  const save = () => { schoolChanges = null; saveSettings(); };
  box.querySelectorAll("select[data-key]").forEach((s) => (s.onchange = () => {
    const x = all.find((y) => y.key === s.dataset.key); if (!x) return;
    settings.subjPick = settings.subjPick || {};
    const p = (settings.subjPick[cid] = settings.subjPick[cid] || {});
    p[x.key] = s.value || "*";
    // старые версии (iPhone, Scriptable) понимают только «предмет → группа»
    settings.subjGroups = settings.subjGroups || {};
    const g = (settings.subjGroups[cid] = settings.subjGroups[cid] || {});
    x.raws.forEach((r) => { if (s.value && !s.value.startsWith("raw:")) g[r] = s.value; else delete g[r]; });
    s.classList.toggle("on", !!s.value);
    save();
  }));
  box.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.rm;
    settings.subjExtra[cid] = extra.filter((e) => e !== k);
    if (settings.subjPick && settings.subjPick[cid]) delete settings.subjPick[cid][k];
    save(); fillGroups();
  }));
  const add = box.querySelector("#sgAdd");
  if (add) add.onchange = () => {
    if (!add.value) return;
    settings.subjExtra = settings.subjExtra || {};
    settings.subjExtra[cid] = [...extra, add.value];
    saveSettings(); fillGroups();
  };
}

function fillThemes() {
  $("#themeSwatches").innerHTML = [...PRESETS, { ...theme, id: "custom", name: "Свои" }].map((p) => `
    <button class="sw ${p.id === theme.id ? "on" : ""}" data-id="${p.id}" aria-label="Тема ${esc(p.name)}">
      <i style="background:${gradOf(p)}"></i>${esc(p.name)}</button>`).join("");
  const c = $("#customColors");
  c.hidden = theme.id !== "custom";
  c.querySelectorAll("input").forEach((i) => { i.value = theme[i.name]; });
}

function themeChanged() {
  applyTheme(theme);
  cardBgUrl = null;
  updateCardBg().then(render);
  saveSettings();
  pushWidgetBackground();
}

$("#themeSwatches").onclick = (e) => {
  const b = e.target.closest(".sw");
  if (!b) return;
  const t = b.dataset.id === "custom" ? { id: "custom", a: theme.a, b: theme.b } : { id: b.dataset.id };
  settings.theme = t;
  theme = resolveTheme(t);
  fillThemes();
  themeChanged();
};
$("#customColors").oninput = (e) => {
  const i = e.target;
  if (!i.name) return;
  const t = { id: "custom", a: theme.a, b: theme.b, [i.name]: i.value };
  settings.theme = t;
  theme = resolveTheme(t);
  applyTheme(theme);
  clearTimeout(themeChanged.t);
  themeChanged.t = setTimeout(themeChanged, 350);
};

async function fillSchool() {
  $("#schoolLink").value = "";
  $("#schoolNow").textContent = `Сейчас: ${settings.school}. Подойдёт любая ссылка на расписание EduPage.`;
  if (!native && !webSchools) {
    try { webSchools = await getJSON("data/schools.json"); } catch { webSchools = []; }
  }
  const list = native ? (store.get("recentSchools", [settings.school])) : (webSchools || []).map((s) => s.host);
  $("#schoolList").innerHTML = list.map((h) => `<button class="chip ${h === settings.school ? "sel" : ""}" data-host="${esc(h)}">${esc(h.replace(".edupage.org", ""))}</button>`).join("");
}

$("#schoolList").onclick = (e) => {
  const b = e.target.closest("[data-host]");
  if (b) switchSchool(b.dataset.host, null);
};
$("#schoolGo").onclick = () => {
  const p = parseEduLink($("#schoolLink").value);
  if (!p) { toast("Это не ссылка на EduPage.\nПример: https://mustamae-techno.edupage.org/timetable/"); return; }
  if (!native && webSchools && !webSchools.some((s) => s.host === p.host)) {
    toast(`Сайт пока не скачивает ${p.host}.\nДобавь ссылку в файл schools.txt в репозитории (появится через 30 мин) или открой её в приложении.`, 9000);
    return;
  }
  switchSchool(p.host, p.classId);
};

async function switchSchool(host, classId) {
  if (host === settings.school && !classId) return;
  const prev = { school: settings.school, classId: settings.classId, base };
  settings.school = host;
  settings.classId = classId || null;
  base = store.get("base." + host, null);
  current = null; schoolChanges = null; selectedDate = null; regularDow = null;
  try {
    await loadBase(!base);
  } catch {
    toast("Не удалось открыть расписание этой школы");
    Object.assign(settings, { school: prev.school, classId: prev.classId });
    base = prev.base;
    return;
  }
  if (settings.classId && !base.classes.some((c) => c.id === settings.classId)) settings.classId = null;
  if (native) store.set("recentSchools", [...new Set([host, ...store.get("recentSchools", [DEFAULT_SCHOOL])])].slice(0, 6));
  saveSettings();
  openSettings();
  await refresh(true);
  toast(`Школа: ${host}`);
}

function fillProfile() {
  const c = cls();
  const name = (settings.profile && settings.profile.name) || "";
  $("#profName").value = name;
  $("#profAvatar").innerHTML = avatarHtml(c);
  $("#rowAvatar").innerHTML = avatarHtml(c);
  $("#rowName").textContent = name || "Профиль";
  $("#rowSub").textContent = [c && c.name, settings.school.replace(".edupage.org", "")].filter(Boolean).join(" · ");
  fillTeachers();
}

// Кто что ведёт: по обычному расписанию класса с учётом выбранных групп
function fillTeachers() {
  const box = $("#teachersBlock");
  if (!base || !settings.classId || !base.teachers) { box.hidden = true; return; }
  const ls = buildLessons(base, settings.classId, settings, regularItems(base, settings.classId, mondayOf(new Date())), dict);
  const map = new Map();
  for (const l of ls) {
    if (l.isBreak || !l.teacher) continue;
    const k = l.subject;
    if (!map.has(k)) map.set(k, { icon: l.icon, t: new Set() });
    l.teachers.forEach((x) => map.get(k).t.add(x));
  }
  box.hidden = !map.size;
  $("#teachersList").innerHTML = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([subj, v]) => `<li><span class="t36">${ic(v.icon)}</span><b>${esc(subj)}</b><span>${esc([...v.t].join(", "))}</span></li>`).join("");
}

function openSettings() {
  fillProfile();
  fillClasses();
  fillGroups();
  fillThemes();
  fillSchool();
  $("#langSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === settings.lang));
  $("#optBreaks").checked = settings.showBreaks !== false;
  $("#optTeachers").checked = settings.showTeachers !== false;
  $("#optRemind").value = String(settings.remind ?? 5);
  $("#optDiary").value = settings.diary || "auto";
  $("#optGlow").value = settings.glow || "hover";
  const nh = ((settings.hidden || {})[settings.classId] || []).length;
  $("#unhideBtn").hidden = !nh;
  $("#unhideBtn").textContent = `${t("Вернуть скрытые уроки")} (${nh})`;
  $("#optHideNew").checked = (settings.hide || []).length > 0;
  $("#bgNote").textContent = store.get("bg", null) ? "Сейчас стоит твоё фото." : "Сейчас карточка в цветах темы.";
  $("#installNote").hidden = !!native;
  fillWidget();
  $("#footLink").textContent = settings.school;
  $("#footLink").href = `https://${settings.school}/timetable/`;
  translateDom(document.body);
}

$("#classSel").onchange = async (e) => {
  settings.classId = e.target.value || null;
  selectedDate = null; regularDow = null; schoolChanges = null;
  saveSettings();
  fillGroups();
  await refresh(true);
  if (settings.classId) toast("Класс сохранён");
};
$("#langSeg").onclick = (e) => {
  const v = e.target.dataset && e.target.dataset.v;
  if (!v) return;
  settings.lang = v; saveSettings(); setLang(v);
  schoolChanges = null;
  openSettings();
  render();
  $("#langSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  schoolChanges = null;
  fillGroups();
};
$("#optGlow").onchange = (e) => { settings.glow = e.target.value; document.documentElement.dataset.glow = settings.glow; saveSettings(); };
$("#optBreaks").onchange = (e) => { settings.showBreaks = e.target.checked; saveSettings(); };
$("#optTeachers").onchange = (e) => { settings.showTeachers = e.target.checked; saveSettings(); };
$("#optRemind").onchange = (e) => { settings.remind = Number(e.target.value); saveSettings(); };
$("#unhideBtn").onclick = () => { if (settings.hidden) delete settings.hidden[settings.classId]; saveSettings(); openSettings(); render(); };
$("#optDiary").onchange = (e) => { settings.diary = e.target.value; saveSettings(); };
$("#optHideNew").onchange = (e) => { settings.hide = e.target.checked ? ["uussisserändaja"] : []; saveSettings(); };

$("#profName").oninput = (e) => {
  settings.profile = { ...(settings.profile || {}), name: e.target.value.slice(0, 30) };
  saveSettings();
  $("#profAvatar").innerHTML = avatarHtml(cls());
};
$("#avatarInput").onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const url = URL.createObjectURL(f);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    const s = Math.min(img.width, img.height);
    const px = Math.min(512, s);
    const c = document.createElement("canvas"); c.width = c.height = px;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, px, px);
    store.set("avatar", c.toDataURL("image/jpeg", 0.9));
    fillProfile();
    toast("Фото профиля сохранено");
  } catch { toast("Не получилось открыть картинку"); }
  e.target.value = "";
};
$("#avatarRemove").onclick = () => { store.del("avatar"); fillProfile(); };

// ---------- фото / карточка / виджет ----------
function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function resizeTo(img, max) {
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function updateCardBg() {
  cardBgUrl = store.get("bg", null);
}

// Картинки фона для виджетов на телефоне (фото, затемнённое под текст, или цвет карточки темы)
const WIDGET_SIZES = { small: [170, 170], medium: [364, 170], large: [364, 382], wide: [364, 120], tall: [170, 382] };
function composeWidget(img, wPt, hPt, t) {
  const s = 3, W = wPt * s, H = hPt * s;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = t.card; x.fillRect(0, 0, W, H);
  if (img) {
    const k = Math.max(W / img.width, H / img.height);
    x.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0.25)"); g.addColorStop(1, "rgba(0,0,0,0.55)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  return c.toDataURL("image/jpeg", 0.92).split(",")[1];
}
async function pushWidgetBackground() {
  if (!native) return;
  try {
    const bg = store.get("bg", null);
    const src = bg ? resizeTo(await loadImage(bg), 2400) : null;
    const out = {};
    for (const [k, [w, h]] of Object.entries(WIDGET_SIZES)) out[k] = composeWidget(src, w, h, theme);
    native.setBackground(out);
  } catch {
    toast("Не получилось обновить фон виджета");
  }
}

$("#bgInput").onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const url = URL.createObjectURL(f);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    // чётче на хороших экранах: до 2400 px; если не влезает в память браузера — меньше
    if (!store.set("bg", resizeTo(img, 2400).toDataURL("image/jpeg", 0.9)) && !store.set("bg", resizeTo(img, 1600).toDataURL("image/jpeg", 0.85))) store.set("bg", resizeTo(img, 1000).toDataURL("image/jpeg", 0.8));
    $("#bgNote").textContent = "Сейчас стоит твоё фото.";
    await updateCardBg();
    await pushWidgetBackground();
    saveSettings(); fillWidget();
    toast(native ? "Фото поставлено на карточку и виджет" : "Фото поставлено на карточку");
  } catch {
    toast("Не получилось открыть картинку");
  }
  e.target.value = "";
};
$("#bgRemove").onclick = async () => {
  store.del("bg");
  $("#bgNote").textContent = "Сейчас карточка в цветах темы.";
  await updateCardBg();
  await pushWidgetBackground();
  saveSettings(); fillWidget();
};

// ---------- потянуть вниз на главной — обновить ----------
(() => {
  let y0 = null, ind = null;
  document.addEventListener("touchstart", (e) => {
    y0 = view === "home" && window.scrollY <= 0 && !document.querySelector(".sheet-wrap,.note-dlg") ? e.touches[0].clientY : null;
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    const d = e.touches[0].clientY - y0;
    if (d <= 0) return;
    if (!ind) { ind = document.createElement("div"); ind.className = "ptr"; ind.innerHTML = ic("ui_refresh"); document.body.appendChild(ind); }
    const k = Math.min(1, d / 90);
    ind.style.opacity = k; ind.style.transform = `translate(-50%, ${Math.min(d, 110) * 0.6}px) rotate(${k * 270}deg)`;
    ind.classList.toggle("ready", k >= 1);
  }, { passive: true });
  document.addEventListener("touchend", () => {
    if (!ind) { y0 = null; return; }
    const ready = ind.classList.contains("ready");
    const el = ind; ind = null; y0 = null;
    if (!ready) { el.remove(); return; }
    el.classList.add("spin");
    refresh(true).finally(() => { el.remove(); toast(t("Расписание обновлено"), 1600, "ok"); });
  });
})();

// ---------- обновление ----------
let busy = false;
async function refresh(force) {
  if (busy) return;
  busy = true;
  const rb = $("#refreshBtn");
  if (rb) rb.classList.add("spin");
  try {
    await loadBase(false);
    if (settings.classId) await loadCurrent(force);
    if (force && view === "changes" && changesScope === "school") { schoolChanges = null; loadSchoolChanges(true); }
  } catch {
    toast(native ? "Не удалось связаться с EduPage" : "Не удалось загрузить расписание");
  } finally {
    busy = false;
    if (view !== "settings" && view !== "profile") render();
    else { fillClasses(); fillGroups(); fillProfile(); }
  }
}

async function start() {
  const [d, ic2] = await Promise.all([fetch("dict.json").then((r) => r.json()), fetch("icons.json").then((r) => r.json())]);
  icons = ic2;
  dict = makeDict(d, ic2);
  setLang(settings.lang);
  applyTheme(theme);
  document.documentElement.dataset.glow = settings.glow || "hover";
  await updateCardBg();
  hydrate();
  // ?school=<ссылка>&class=<id> — открыть сразу нужную школу
  const q = new URLSearchParams(location.search);
  if (q.get("school")) {
    const p = parseEduLink(q.get("school"));
    if (p && p.host !== settings.school) {
      settings.school = p.host; settings.classId = q.get("class") || p.classId || null;
      base = store.get("base." + p.host, null); store.set("settings", settings);
    }
  }
  await loadTahvel();
  render();
  await refresh(false);
  if (location.hash.startsWith("#f=") && settings.classId) {
    const h = location.hash; history.replaceState(null, "", location.pathname + location.search);
    applyFriendLink(h);
  }
  if (!settings.classId) go("profile");
  else if (native) { saveSettings(); if (!store.get("widgetBgPushed2", false)) { await pushWidgetBackground(); store.set("widgetBgPushed2", true); } }
  // открыли из «Настроить виджет» на экране телефона
  if (window.AndroidBridge && window.AndroidBridge.takeEditWidget) { const id = window.AndroidBridge.takeEditWidget(); if (id >= 0) window.__editWidget(id); }
  const busyView = () => view === "settings" || view === "profile";
  setInterval(() => { if (!busyView()) refresh(false); }, 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !busyView()) refresh(false); });
  if ("serviceWorker" in navigator && !native && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
