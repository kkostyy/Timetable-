import {
  makePost, fetchBase, fetchCurrent, makeDict, buildLessons, computeState, dayLabel, regularItems,
  changeKey, ymd, addDays, mondayOf, atTime, DAY_SHORT, DAY_FULL, pad, DEFAULT_OPTIONS,
  DEFAULT_SCHOOL, parseEduLink,
} from "./core.js";
import { PRESETS, resolveTheme, applyTheme, gradientCanvas, rgba } from "./theme.js";

const CHECK_MIN = 30;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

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
    };
  }
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge;
  if (h) {
    return {
      kind: "ios",
      post: (url, body) => h.postMessage({ type: "post", url, body }),
      saveSettings: (s) => h.postMessage({ type: "settings", json: JSON.stringify(s) }),
      setBackground: (imgs) => h.postMessage({ type: "background", json: imgs ? JSON.stringify(imgs) : "" }),
    };
  }
  return null;
})();

// ---------- состояние ----------
let dict;
let settings = { ...DEFAULT_OPTIONS, school: DEFAULT_SCHOOL, ...store.get("settings", {}) };
let base = store.get("base." + settings.school, null);
let current = null;
let tab = store.get("tab", "week");          // week | changes | regular
let selectedDate = null;
let regularDay = null;
let changesScope = "mine";                    // mine | school
let schoolChanges = null;                     // { fetched, rows }
let theme = resolveTheme(settings.theme);
let webSchools = null;                        // школы, которые скачивает сайт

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
    return `${it.rm ? "✕" : "↻"} ${dayLabel(it.date, new Date())}, ${it.s.replace(/^0/, "")}: ${n}${it.rm ? " — отменён" : ""}`;
  });
  toast("Новые замены\n" + lines.join("\n"), 8000);
}

// ---------- иконки ----------
const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${dict.iconPath(id)}"/></svg>`;

// ---------- главный блок ----------
function renderHero(lessons, now) {
  const el = $("#hero");
  if (!settings.classId) {
    el.innerHTML = `<div class="main"><div class="label">${esc(base ? schoolTitle() : "Расписание")}</div><div class="subj">Выбери свой класс</div><button class="btn" id="pickFirst">Выбрать класс</button></div>`;
    $("#pickFirst").onclick = openSheet;
    return;
  }
  const st = computeState(lessons, now);
  if (!st) {
    el.innerHTML = `<div class="main"><div class="label">Расписание</div><div class="subj">Уроков пока нет</div><div class="sub">На ближайшие две недели в расписании пусто</div></div>`;
    return;
  }
  const l = st.lesson;
  const left = Math.max(0, Math.ceil((l.end - now) / 60e3));
  const label = st.mode === "now" ? `Сейчас · ещё ${left} мин` : l.isBreak ? "Дальше по расписанию" : "Следующий урок";
  const per = l.isBreak ? "" : ` · ${l.period}-й урок`;
  const sub = st.mode === "now" ? `до ${l.endText}${per}` : `${dayLabel(l.date, now)}${per}`;
  const pct = st.mode === "now" ? Math.min(100, Math.max(0, ((now - l.start) / (l.end - l.start)) * 100)) : 0;
  const chips = [
    l.room && `<span class="chip">каб. ${esc(l.room)}</span>`,
    l.groups.length && `<span class="chip">${esc(l.groups.join(", "))}</span>`,
    l.changed && `<span class="chip changed">замена</span>`,
  ].filter(Boolean).join("");
  const dots = st.lessons.map((_, i) => `<i class="dot ${i < st.index ? "on" : i === st.index ? "cur" : ""}"></i>`).join("");
  const next = st.rest.slice(0, 4).map((n) => `
    <div class="next-item">${icon(n.icon)}<div><b>${esc(n.subject)}</b>${n.changed ? ' <span class="mini changed">замена</span>' : ""}
      <small>${n.startText}${n.room ? " · каб. " + esc(n.room) : ""}</small></div></div>`).join("");
  el.innerHTML = `
    <div class="main">
      <div class="label">${label}</div>
      <div class="subj-row"><div class="ic">${icon(l.icon)}</div><div><div class="subj">${esc(l.subject)}</div><div class="chips">${chips}</div></div></div>
      <div class="time">${l.startText} – ${l.endText}</div>
      <div class="sub">${sub}</div>
      ${st.mode === "now" ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ""}
      <div class="dots">${dots}</div>
    </div>
    <div class="next"><div class="label">Дальше</div>${next || `<div class="empty">Это последний урок</div>`}</div>`;
}

// ---------- строки списка ----------
function row(l, now, extra = "") {
  const cls = [now && l.end <= now ? "past" : "", now && l.start <= now && now < l.end && !l.removed ? "now" : "", l.removed ? "removed" : ""].join(" ");
  const badge = l.removed ? `<span class="badge removed">отменён</span>` : l.changed ? `<span class="badge changed">замена</span>` : "";
  const meta = [extra, l.isBreak ? "" : `${l.period} урок`, l.room && `каб. ${esc(l.room)}`, l.groups.length && esc(l.groups.join(", "))].filter(Boolean).join(" · ");
  return `<li class="li ${cls}"><div class="t">${l.startText}<small>${l.endText}</small></div><div class="e">${icon(l.icon)}</div>
    <div class="n"><span>${esc(l.subject)}</span>${badge}<small>${meta}</small></div></li>`;
}

function dayTabs(dates, sel, marks, onPick, labeler) {
  $("#days").hidden = false;
  $("#days").innerHTML = dates.map((ds) => {
    const lbl = labeler(ds);
    return `<button class="day ${ds === sel ? "sel" : ""}" role="tab" aria-selected="${ds === sel}" data-d="${ds}">
      <b>${lbl[0]}${marks.has(ds) ? '<i class="mark" title="Есть замены"></i>' : ""}</b><small>${lbl[1]}</small></button>`;
  }).join("");
  $("#days").querySelectorAll(".day").forEach((b) => (b.onclick = () => onPick(b.dataset.d)));
  const s = $("#days .sel");
  if (s) s.scrollIntoView({ block: "nearest", inline: "center" });
}

// ---------- вкладка «Неделя» (с заменами) ----------
function renderWeek(lessons, now) {
  const mon = mondayOf(now);
  const today = ymd(now);
  const dates = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(mon, i);
    const has = lessons.some((l) => l.date === ymd(d));
    if ((d.getDay() === 0 || d.getDay() === 6) && !has) continue;
    dates.push(ymd(d));
  }
  if (!selectedDate || !dates.includes(selectedDate)) {
    const st = computeState(lessons, now);
    selectedDate = st ? st.lesson.date : dates.find((d) => d >= today) || dates[0];
  }
  const marks = new Set(lessons.filter((l) => l.changed || l.removed).map((l) => l.date));
  dayTabs(dates, selectedDate, marks, (d) => { selectedDate = d; render(); }, (ds) => {
    const d = atTime(ds, "00:00");
    return [DAY_SHORT[d.getDay()], ds === today ? "Сегодня" : `${d.getDate()}.${pad(d.getMonth() + 1)}`];
  });
  const day = lessons.filter((l) => l.date === selectedDate);
  const d = atTime(selectedDate, "00:00");
  $("#list").innerHTML = day.length ? day.map((l) => row(l, now)).join("") : `<li class="empty pad">${DAY_FULL[d.getDay()]}: уроков нет</li>`;
}

// ---------- вкладка «Замены» ----------
function changeRowsFor(items, classId, useMyGroups) {
  const s = useMyGroups ? settings : { ...settings, groups: {} };
  return buildLessons(base, classId, s, items, dict).filter((l) => l.changed || l.removed);
}

function renderChanges(lessons, now) {
  $("#days").hidden = true;
  const today = ymd(now);
  const seg = `<li class="seg-row"><div class="seg" id="scopeSeg">
      <button data-v="mine" class="${changesScope === "mine" ? "on" : ""}">Мой класс</button>
      <button data-v="school" class="${changesScope === "school" ? "on" : ""}">Вся школа</button></div></li>`;
  let rows = [];
  if (changesScope === "mine") {
    rows = lessons.filter((l) => (l.changed || l.removed) && l.date >= today).map((l) => ({ l, cls: "" }));
  } else if (schoolChanges) {
    rows = schoolChanges.rows.filter((r) => r.l.date >= today);
  }
  let html = seg;
  if (changesScope === "school" && !schoolChanges) {
    html += `<li class="empty pad" id="schoolLoading">Загружаю замены всех классов…</li>`;
  } else if (!rows.length) {
    html += `<li class="empty pad">Замен нет${changesScope === "mine" ? " у твоего класса" : ""} 🙂</li>`;
  } else {
    let last = "";
    rows.sort((a, b) => a.l.start - b.l.start || a.cls.localeCompare(b.cls, "ru", { numeric: true }));
    for (const { l, cls } of rows) {
      if (l.date !== last) {
        last = l.date;
        const d = atTime(l.date, "00:00");
        html += `<li class="sep">${dayLabel(l.date, now)} · ${d.getDate()}.${pad(d.getMonth() + 1)}</li>`;
      }
      html += row(l, null, cls ? `<b>${esc(cls)}</b>` : "");
    }
  }
  $("#list").innerHTML = html;
  $("#scopeSeg").onclick = (e) => {
    const v = e.target.dataset && e.target.dataset.v;
    if (!v || v === changesScope) return;
    changesScope = v;
    render();
    if (v === "school") loadSchoolChanges(false);
  };
}

async function loadSchoolChanges(force) {
  if (schoolChanges && !force && Date.now() - schoolChanges.fetched < (CHECK_MIN - 2) * 60e3) return render();
  const rows = [];
  const classes = base.classes;
  let done = 0;
  const work = classes.map((c) => async () => {
    try {
      const cur = c.id === settings.classId && current ? current : await loadCurrentFor(c.id, false, c.id !== settings.classId);
      changeRowsFor(cur.items, c.id, false).forEach((l) => rows.push({ l, cls: c.name }));
    } catch {}
    done++;
    const el = $("#schoolLoading");
    if (el) el.textContent = `Загружаю замены всех классов… ${done}/${classes.length}`;
  });
  // по 4 запроса одновременно
  const pool = Array.from({ length: native ? 4 : 8 }, async () => { while (work.length) await work.shift()(); });
  await Promise.all(pool);
  schoolChanges = { fetched: Date.now(), rows };
  if (tab === "changes") render();
}

// ---------- вкладка «Обычное» ----------
function renderRegular(now) {
  const mon = mondayOf(now);
  const items = regularItems(base, settings.classId, mon);
  const lessons = buildLessons(base, settings.classId, settings, items, dict);
  const dates = [...new Set(lessons.map((l) => l.date))].sort();
  for (let i = 0; i < 5; i++) if (!dates.includes(ymd(addDays(mon, i)))) dates.push(ymd(addDays(mon, i)));
  dates.sort();
  if (!regularDay || !dates.includes(regularDay)) {
    const wd = ymd(addDays(mon, Math.min(4, (now.getDay() + 6) % 7)));
    regularDay = dates.includes(wd) ? wd : dates[0];
  }
  dayTabs(dates, regularDay, new Set(), (d) => { regularDay = d; render(); }, (ds) => {
    const d = atTime(ds, "00:00");
    return [DAY_SHORT[d.getDay()], DAY_FULL[d.getDay()].toLowerCase()];
  });
  const day = lessons.filter((l) => l.date === regularDay);
  const note = `<li class="hint">Постоянное расписание без замен${base.ttName ? ` · ${esc(base.ttName)}` : ""}</li>`;
  $("#list").innerHTML = note + (day.length ? day.map((l) => row(l, null)).join("") : `<li class="empty pad">Уроков нет</li>`);
}

// ---------- общая отрисовка ----------
const schoolTitle = () => settings.school.replace(".edupage.org", "");

function render() {
  const now = new Date();
  const cls = base && base.classes.find((c) => c.id === settings.classId);
  $("#schoolName").textContent = schoolTitle();
  $("#footLink").textContent = settings.school;
  $("#footLink").href = `https://${settings.school}/timetable/`;
  $("#className").textContent = cls ? cls.name : "Класс";
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
  const lessons = base && current && settings.classId ? buildLessons(base, settings.classId, settings, current.items, dict) : [];
  renderHero(lessons, now);
  const changesCount = lessons.filter((l) => (l.changed || l.removed) && l.date >= ymd(now)).length;
  $("#changesCount").textContent = changesCount ? String(changesCount) : "";
  if (!base || !settings.classId) { $("#days").hidden = true; $("#list").innerHTML = ""; }
  else if (tab === "changes") renderChanges(lessons, now);
  else if (tab === "regular") renderRegular(now);
  else renderWeek(lessons, now);
  if (current) {
    const u = new Date(current.fetched);
    $("#updated").textContent = `обновлено ${u.getHours()}:${pad(u.getMinutes())}`;
  }
}

$("#tabs").onclick = (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  tab = t.dataset.t;
  store.set("tab", tab);
  render();
  if (tab === "changes" && changesScope === "school") loadSchoolChanges(false);
};

// ---------- тост ----------
let toastT;
function toast(text, ms = 3500) {
  const t = $("#toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), ms);
}

// ---------- настройки ----------
function saveSettings() {
  store.set("settings", settings);
  if (native && base) {
    native.saveSettings({
      ...settings,
      className: (base.classes.find((c) => c.id === settings.classId) || {}).name || "",
      resolvedTheme: theme,
    });
  }
}

function fillClasses() {
  $("#classSel").innerHTML = `<option value="">— выбери класс —</option>` +
    (base ? base.classes : []).map((c) => `<option value="${esc(c.id)}" ${c.id === settings.classId ? "selected" : ""}>${esc(c.name)}${c.note ? " — " + esc(c.note) : ""}</option>`).join("");
}

function fillGroups() {
  const box = $("#groupFields");
  const divs = (base && base.groups[settings.classId]) || {};
  const mine = (settings.groups && settings.groups[settings.classId]) || {};
  box.innerHTML = Object.keys(divs).filter((d) => divs[d].names.length > 1).map((d) => {
    const div = divs[d];
    const subj = [...new Set(div.subjects.map((s) => dict.subjectName(s, settings.lang)))].slice(0, 3).join(", ");
    return `<label class="field"><span>Моя группа · ${esc(subj)}</span><select data-div="${esc(d)}">
      <option value="">Все группы</option>
      ${div.names.map((n) => `<option value="${esc(n)}" ${mine[d] === n ? "selected" : ""}>${esc(dict.groupName(n, settings.lang))}</option>`).join("")}
    </select></label>`;
  }).join("");
  box.querySelectorAll("select").forEach((s) => (s.onchange = () => {
    settings.groups = settings.groups || {};
    const g = (settings.groups[settings.classId] = settings.groups[settings.classId] || {});
    if (s.value) g[s.dataset.div] = s.value; else delete g[s.dataset.div];
    schoolChanges = null;
    saveSettings(); render();
  }));
}

function fillThemes() {
  $("#themeSwatches").innerHTML = [...PRESETS, { ...theme, id: "custom", name: "Свои" }].map((p) => `
    <button class="sw ${p.id === theme.id ? "on" : ""}" data-id="${p.id}" aria-label="Тема ${esc(p.name)}">
      <i style="background:linear-gradient(135deg,${p.bgA},${p.bgB})"><b style="background:${rgba(p.glass, Math.max(p.glassAlpha, 0.2))};border-color:${p.accent}"></b></i>${esc(p.name)}</button>`).join("");
  const c = $("#customColors");
  c.hidden = theme.id !== "custom";
  c.querySelectorAll("input").forEach((i) => { i.value = i.type === "range" ? Math.round(theme[i.name] * 100) : theme[i.name]; });
}

function setTheme(t) {
  theme = resolveTheme(t);
  settings.theme = t;
  applyTheme(theme);
  saveSettings();
  fillThemes();
  pushWidgetBackground();
}

$("#themeSwatches").onclick = (e) => {
  const b = e.target.closest(".sw");
  if (!b) return;
  setTheme(b.dataset.id === "custom" ? { ...theme, id: "custom" } : { id: b.dataset.id });
};
$("#customColors").oninput = (e) => {
  const i = e.target;
  if (!i.name) return;
  const t = { ...theme, id: "custom" };
  t[i.name] = i.type === "range" ? Number(i.value) / 100 : i.value;
  theme = resolveTheme(t);
  settings.theme = t;
  applyTheme(theme);
  clearTimeout(setTheme.t);
  setTheme.t = setTimeout(() => { saveSettings(); fillThemes(); pushWidgetBackground(); }, 400);
};

async function fillSchool() {
  $("#schoolLink").value = "";
  $("#schoolNow").textContent = `Сейчас: ${settings.school}`;
  if (!native && !webSchools) {
    try { webSchools = await getJSON("data/schools.json"); } catch { webSchools = []; }
  }
  const list = native ? [] : webSchools || [];
  $("#schoolList").innerHTML = list.map((s) => `<button class="btn ghost small ${s.host === settings.school ? "on" : ""}" data-host="${esc(s.host)}">${esc(s.host.replace(".edupage.org", ""))}</button>`).join("");
}

$("#schoolList").onclick = (e) => {
  const b = e.target.closest("[data-host]");
  if (b) switchSchool(b.dataset.host, null);
};
$("#schoolGo").onclick = () => {
  const v = $("#schoolLink").value;
  const p = parseEduLink(v);
  if (!p) { toast("Это не ссылка на EduPage. Пример: https://mustamae-techno.edupage.org/timetable/"); return; }
  if (!native && webSchools && !webSchools.some((s) => s.host === p.host)) {
    toast(`Сайт пока не скачивает ${p.host}.\nДобавь эту ссылку в файл schools.txt в репозитории (обновится за 30 мин) или открой её в приложении.`, 9000);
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
  current = null; schoolChanges = null; selectedDate = null; regularDay = null;
  try {
    await loadBase(!base);
  } catch {
    toast("Не удалось открыть расписание этой школы");
    Object.assign(settings, { school: prev.school, classId: prev.classId });
    base = prev.base;
    return;
  }
  if (settings.classId && !base.classes.some((c) => c.id === settings.classId)) settings.classId = null;
  saveSettings();
  fillClasses(); fillGroups(); fillSchool();
  await refresh(true);
  toast(`Школа: ${host}`);
}

function openSheet() {
  fillClasses();
  fillGroups();
  fillThemes();
  fillSchool();
  $("#langSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === settings.lang));
  $("#optBreaks").checked = settings.showBreaks !== false;
  $("#optHideNew").checked = (settings.hide || []).length > 0;
  $("#bgNote").textContent = store.get("bg", null) ? "Сейчас стоит твоё фото." : "Сейчас фон из темы.";
  $("#installNote").innerHTML = native ? "" :
    `<span>Как приложение</span><small class="note">iPhone: Safari → «Поделиться» → «На экран Домой». Android: Chrome → ⋮ → «Добавить на гл. экран».</small>`;
  $("#sheet").hidden = false;
}
function closeSheet() { $("#sheet").hidden = true; }

$("#classSel").onchange = async (e) => {
  settings.classId = e.target.value || null;
  selectedDate = null; regularDay = null; schoolChanges = null;
  saveSettings();
  fillGroups();
  await refresh(true);
};
$("#langSeg").onclick = (e) => {
  const v = e.target.dataset && e.target.dataset.v;
  if (!v) return;
  settings.lang = v; saveSettings();
  $("#langSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  schoolChanges = null;
  fillGroups(); render();
};
$("#optBreaks").onchange = (e) => { settings.showBreaks = e.target.checked; saveSettings(); render(); };
$("#optHideNew").onchange = (e) => { settings.hide = e.target.checked ? ["uussisserändaja"] : []; saveSettings(); render(); };
$("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
$("#classBtn").onclick = openSheet;
$("#settingsBtn").onclick = openSheet;
$("#refreshBtn").onclick = () => refresh(true);

// ---------- фон ----------
function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function resizeTo(img, max) {
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function applyBg() {
  const bg = store.get("bg", null);
  const el = $("#bg");
  el.style.backgroundImage = bg ? `url(${bg})` : "";
  el.classList.toggle("photo", !!bg);
}

// Картинки «фон + стекло» для виджета на телефоне
const WIDGET_SIZES = { small: [170, 170], medium: [364, 170], large: [364, 382], wide: [364, 120], tall: [170, 382] };
const GLASS = { inset: 8, radius: 18, blur: 16, dim: 0.06 };
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function blurred(src, rad) {
  const W = src.width, H = src.height;
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const o = out.getContext("2d");
  if ("filter" in o) {
    o.filter = `blur(${rad}px)`;
    o.drawImage(src, -rad * 2, -rad * 2, W + rad * 4, H + rad * 4);
    o.filter = "none";
    return out;
  }
  let cur = src, w = W, h = H;
  const target = Math.max(8, Math.round(W / (rad * 0.9)));
  while (w / 2 > target) {
    const c = document.createElement("canvas"); w = Math.round(w / 2); h = Math.round(h / 2);
    c.width = w; c.height = h; c.getContext("2d").drawImage(cur, 0, 0, w, h); cur = c;
  }
  o.imageSmoothingQuality = "high"; o.drawImage(cur, 0, 0, W, H);
  return out;
}
function composeWidget(img, wPt, hPt, t) {
  const s = 3, W = wPt * s, H = hPt * s;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  const k = Math.max(W / img.width, H / img.height);
  x.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
  x.fillStyle = `rgba(0,0,0,${GLASS.dim})`; x.fillRect(0, 0, W, H);
  const b = blurred(c, GLASS.blur * s);
  const i = GLASS.inset * s, r = GLASS.radius * s;
  x.save(); rr(x, i, i, W - 2 * i, H - 2 * i, r); x.clip();
  x.drawImage(b, 0, 0);
  x.fillStyle = rgba(t.glass, t.glassAlpha); x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "rgba(255,255,255,0.10)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.restore();
  rr(x, i + s / 2, i + s / 2, W - 2 * i - s, H - 2 * i - s, r); x.lineWidth = s; x.strokeStyle = "rgba(255,255,255,0.35)"; x.stroke();
  return c.toDataURL("image/jpeg", 0.88).split(",")[1];
}

async function pushWidgetBackground() {
  if (!native) return;
  try {
    const bg = store.get("bg", null);
    const src = bg ? resizeTo(await loadImage(bg), 2000) : gradientCanvas(theme);
    const out = {};
    for (const [k, [w, h]] of Object.entries(WIDGET_SIZES)) out[k] = composeWidget(src, w, h, theme);
    native.setBackground(out);
  } catch (e) {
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
    if (!store.set("bg", resizeTo(img, 1600).toDataURL("image/jpeg", 0.85))) store.set("bg", resizeTo(img, 1000).toDataURL("image/jpeg", 0.8));
    applyBg();
    $("#bgNote").textContent = "Сейчас стоит твоё фото.";
    await pushWidgetBackground();
    if (native) toast("Фон поставлен и на виджет");
  } catch (err) {
    toast("Не получилось открыть картинку");
  }
  e.target.value = "";
};
$("#bgRemove").onclick = () => {
  store.del("bg"); applyBg();
  $("#bgNote").textContent = "Сейчас фон из темы.";
  pushWidgetBackground();
};

// ---------- обновление ----------
let busy = false;
async function refresh(force) {
  if (busy) return;
  busy = true;
  $("#refreshBtn").classList.add("spin");
  try {
    await loadBase(false);
    if (settings.classId) await loadCurrent(force);
    if (force && tab === "changes" && changesScope === "school") { schoolChanges = null; loadSchoolChanges(true); }
  } catch (e) {
    toast(native ? "Не удалось связаться с EduPage" : "Не удалось загрузить расписание");
  } finally {
    busy = false;
    $("#refreshBtn").classList.remove("spin");
    render();
  }
}

async function start() {
  const [d, ic] = await Promise.all([fetch("dict.json").then((r) => r.json()), fetch("icons.json").then((r) => r.json())]);
  dict = makeDict(d, ic);
  applyTheme(theme);
  applyBg();
  // ссылка на школу в адресе: ?school=mustamae-techno.edupage.org&class=-123
  const q = new URLSearchParams(location.search);
  if (q.get("school")) {
    const p = parseEduLink(q.get("school"));
    if (p && p.host !== settings.school) { settings.school = p.host; settings.classId = q.get("class") || p.classId || null; base = store.get("base." + p.host, null); store.set("settings", settings); }
  }
  render();
  await refresh(false);
  if (!settings.classId) openSheet();
  else if (native) { saveSettings(); if (!store.get("widgetBgPushed", false)) { await pushWidgetBackground(); store.set("widgetBgPushed", true); } }
  setInterval(() => refresh(false), 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(false); });
  if ("serviceWorker" in navigator && !native && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
