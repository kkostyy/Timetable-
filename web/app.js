import {
  makePost, fetchBase, fetchCurrent, makeDict, buildLessons, computeState, dayLabel,
  changeKey, ymd, addDays, mondayOf, atTime, DAY_SHORT, DAY_FULL, pad, DEFAULT_OPTIONS,
} from "./core.js";

const CHECK_MIN = 30;
const $ = (s) => document.querySelector(s);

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

// ---------- данные ----------
let dict;
let base = store.get("base", null);
let settings = { ...DEFAULT_OPTIONS, ...store.get("settings", {}) };
let current = null;       // { fetched, items }
let selectedDate = null;

async function getJSON(url) {
  const r = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

async function loadBase(force) {
  const fresh = base && Date.now() - base.fetched < 24 * 3600e3;
  if (fresh && !force) return base;
  try {
    base = native ? await fetchBase(makePost(native.post)) : await getJSON("data/base.json");
    store.set("base", base);
  } catch (e) {
    if (!base) throw e;
  }
  return base;
}

async function loadCurrent(force) {
  const id = settings.classId;
  if (!id) return null;
  const key = "cur." + id;
  const cached = store.get(key, null);
  if (cached && !force && Date.now() - cached.fetched < (CHECK_MIN - 2) * 60e3) return (current = cached);
  try {
    current = native ? await fetchCurrent(makePost(native.post), id) : await getJSON(`data/cur/${encodeURIComponent(id)}.json`);
    store.set(key, current);
    detectNewChanges(id, current.items);
  } catch (e) {
    current = cached;
    if (!current) throw e;
    toast("Нет связи. Показано сохранённое расписание.");
  }
  return current;
}

function detectNewChanges(id, items) {
  const key = "seen." + id;
  const seen = store.get(key, null);
  const today = ymd(new Date());
  const ch = items.filter((it) => (it.ch || it.rm) && it.date >= today);
  store.set(key, ch.map(changeKey));
  if (!seen) return;
  const fresh = ch.filter((it) => !seen.includes(changeKey(it)) && it.date <= ymd(addDays(new Date(), 2)));
  if (!fresh.length) return;
  const lines = fresh.slice(0, 4).map((it) => {
    const n = dict.subjectName(base.subjects[it.subj] || it.name || "Урок", settings.lang);
    return `${it.rm ? "❌" : "🔄"} ${dayLabel(it.date, new Date())}, ${it.s.replace(/^0/, "")}: ${n}${it.rm ? " отменён" : ""}`;
  });
  toast("Новые замены\n" + lines.join("\n"), 8000);
}

// ---------- отрисовка ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function renderHero(lessons, now) {
  const el = $("#hero");
  if (!settings.classId) {
    el.innerHTML = `<div class="main"><div class="label">Добро пожаловать</div><div class="subj">Выбери свой класс</div><button class="btn" id="pickFirst">Выбрать класс</button></div>`;
    $("#pickFirst").onclick = openSheet;
    return;
  }
  const st = computeState(lessons, now);
  if (!st) {
    el.innerHTML = `<div class="main"><div class="label">Расписание</div><div class="subj">Уроков пока нет 🎉</div><div class="sub">На ближайшие две недели в расписании пусто</div></div>`;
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
    <div class="next-item">${n.icon} <b>${esc(n.subject)}</b>${n.changed ? " 🔄" : ""}
      <small>${n.startText}${n.room ? " · каб. " + esc(n.room) : ""}</small></div>`).join("");
  el.innerHTML = `
    <div class="main">
      <div class="label">${label}</div>
      <div class="subj-row"><div class="ic">${l.icon}</div><div><div class="subj">${esc(l.subject)}</div><div class="chips">${chips}</div></div></div>
      <div class="time">${l.startText} – ${l.endText}</div>
      <div class="sub">${sub}</div>
      ${st.mode === "now" ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ""}
      <div class="dots">${dots}</div>
    </div>
    <div class="next"><div class="label">Дальше</div>${next || `<div class="empty">Это последний урок 🎉</div>`}</div>`;
}

function renderDays(lessons, now) {
  const mon = mondayOf(now);
  const dates = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(mon, i);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    dates.push(ymd(d));
  }
  const today = ymd(now);
  if (!selectedDate || !dates.includes(selectedDate)) {
    const st = computeState(lessons, now);
    selectedDate = st ? st.lesson.date : dates.find((d) => d >= today) || dates[0];
  }
  $("#days").innerHTML = dates.map((ds) => {
    const d = atTime(ds, "00:00");
    const has = lessons.some((l) => l.date === ds && (l.changed || l.removed));
    const lbl = ds === today ? "Сегодня" : `${d.getDate()}.${pad(d.getMonth() + 1)}`;
    return `<button class="day ${ds === selectedDate ? "sel" : ""}" role="tab" aria-selected="${ds === selectedDate}" data-d="${ds}">
      <b>${DAY_SHORT[d.getDay()]}${has ? '<i class="mark" title="Есть замены"></i>' : ""}</b><small>${lbl}</small></button>`;
  }).join("");
  $("#days").querySelectorAll(".day").forEach((b) => (b.onclick = () => { selectedDate = b.dataset.d; render(); }));
  const sel = $("#days .sel");
  if (sel) sel.scrollIntoView({ block: "nearest", inline: "center" });
}

function renderList(lessons, now) {
  const day = lessons.filter((l) => l.date === selectedDate);
  if (!settings.classId) { $("#list").innerHTML = ""; return; }
  if (!day.length) {
    const d = atTime(selectedDate, "00:00");
    $("#list").innerHTML = `<li class="empty">${DAY_FULL[d.getDay()]}: уроков нет</li>`;
    return;
  }
  $("#list").innerHTML = day.map((l) => {
    const cls = [l.end <= now ? "past" : "", l.start <= now && now < l.end && !l.removed ? "now" : "", l.removed ? "removed" : ""].join(" ");
    const badge = l.removed ? `<span class="badge removed">отменён</span>` : l.changed ? `<span class="badge changed">замена</span>` : "";
    const meta = [l.isBreak ? "" : `${l.period} урок`, l.room && `каб. ${esc(l.room)}`, l.groups.length && esc(l.groups.join(", "))].filter(Boolean).join(" · ");
    return `<li class="li ${cls}"><div class="t">${l.startText}<small>${l.endText}</small></div><div class="e">${l.icon}</div>
      <div class="n"><span>${esc(l.subject)}</span>${badge}<small>${meta}</small></div></li>`;
  }).join("");
}

function render() {
  const now = new Date();
  const cls = base && base.classes.find((c) => c.id === settings.classId);
  $("#className").textContent = cls ? cls.name : "Класс";
  const lessons = base && current && settings.classId ? buildLessons(base, settings.classId, settings, current.items, dict) : [];
  renderHero(lessons, now);
  renderDays(lessons, now);
  renderList(lessons, now);
  if (current) {
    const u = new Date(current.fetched);
    $("#updated").textContent = `обновлено ${u.getHours()}:${pad(u.getMinutes())}`;
  }
}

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
  if (native) native.saveSettings({ ...settings, className: (base.classes.find((c) => c.id === settings.classId) || {}).name || "" });
}

function fillGroups() {
  const box = $("#groupFields");
  const divs = (base && base.groups[settings.classId]) || {};
  const mine = (settings.groups && settings.groups[settings.classId]) || {};
  box.innerHTML = Object.keys(divs).filter((d) => divs[d].names.length > 1).map((d) => {
    const div = divs[d];
    const subj = [...new Set(div.subjects.map((s) => dict.subjectName(s, settings.lang)))].slice(0, 4).join(", ");
    return `<label class="field"><span>Группа · ${esc(subj)}</span><select data-div="${esc(d)}">
      <option value="">Все группы</option>
      ${div.names.map((n) => `<option value="${esc(n)}" ${mine[d] === n ? "selected" : ""}>${esc(dict.groupName(n, settings.lang))}</option>`).join("")}
    </select></label>`;
  }).join("");
  box.querySelectorAll("select").forEach((s) => (s.onchange = () => {
    settings.groups = settings.groups || {};
    const g = (settings.groups[settings.classId] = settings.groups[settings.classId] || {});
    if (s.value) g[s.dataset.div] = s.value; else delete g[s.dataset.div];
    saveSettings(); render();
  }));
}

function openSheet() {
  if (!base) { toast("Расписание ещё не загрузилось"); return; }
  $("#classSel").innerHTML = `<option value="">— выбери класс —</option>` +
    base.classes.map((c) => `<option value="${esc(c.id)}" ${c.id === settings.classId ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  fillGroups();
  $("#langSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === settings.lang));
  $("#optBreaks").checked = settings.showBreaks !== false;
  $("#optHideNew").checked = (settings.hide || []).length > 0;
  $("#bgNote").textContent = store.get("bg", null) ? "Сейчас стоит твоё фото." : "Сейчас обычный фон.";
  $("#installNote").innerHTML = native ? "" :
    `<span>Как приложение</span><small class="note">iPhone: Safari → «Поделиться» → «На экран Домой». Android: Chrome → ⋮ → «Добавить на гл. экран».</small>`;
  $("#sheet").hidden = false;
}
function closeSheet() { $("#sheet").hidden = true; }

$("#classSel").onchange = async (e) => {
  settings.classId = e.target.value || null;
  selectedDate = null;
  saveSettings();
  fillGroups();
  await refresh(true);
};
$("#langSeg").onclick = (e) => {
  const v = e.target.dataset && e.target.dataset.v;
  if (!v) return;
  settings.lang = v; saveSettings();
  $("#langSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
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

// Картинки «фото + стекло» для виджета на телефоне (как в Scriptable)
const GLASS = { inset: 8, radius: 18, blur: 16, tint: "rgba(20,20,25,0.28)", sheen: "rgba(255,255,255,0.10)", border: "rgba(255,255,255,0.35)", dim: 0.08 };
const WIDGET_SIZES = { small: [170, 170], medium: [364, 170], large: [364, 382] };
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
function composeWidget(img, wPt, hPt) {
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
  x.fillStyle = GLASS.tint; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, GLASS.sheen); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.restore();
  rr(x, i + s / 2, i + s / 2, W - 2 * i - s, H - 2 * i - s, r); x.lineWidth = s; x.strokeStyle = GLASS.border; x.stroke();
  return c.toDataURL("image/jpeg", 0.88).split(",")[1];
}

$("#bgInput").onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const url = URL.createObjectURL(f);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    const small = resizeTo(img, 1600).toDataURL("image/jpeg", 0.85);
    if (!store.set("bg", small)) store.set("bg", resizeTo(img, 1000).toDataURL("image/jpeg", 0.8));
    applyBg();
    $("#bgNote").textContent = "Сейчас стоит твоё фото.";
    if (native) {
      const big = resizeTo(img, 2000);
      const out = {};
      for (const [k, [w, h]] of Object.entries(WIDGET_SIZES)) out[k] = composeWidget(big, w, h);
      native.setBackground(out);
      toast("Фон поставлен и на виджет");
    }
  } catch (err) {
    toast("Не получилось открыть картинку");
  }
  e.target.value = "";
};
$("#bgRemove").onclick = () => {
  store.del("bg"); applyBg();
  $("#bgNote").textContent = "Сейчас обычный фон.";
  if (native) native.setBackground(null);
};

// ---------- обновление ----------
let busy = false;
async function refresh(force) {
  if (busy) return;
  busy = true;
  $("#refreshBtn").classList.add("spin");
  try {
    await loadBase(force && !settings.classId);
    if (settings.classId) await loadCurrent(force);
  } catch (e) {
    toast(native ? "Не удалось связаться с EduPage" : "Не удалось загрузить расписание");
  } finally {
    busy = false;
    $("#refreshBtn").classList.remove("spin");
    render();
  }
}

async function start() {
  dict = makeDict(await (await fetch("dict.json")).json());
  applyBg();
  render();
  await refresh(false);
  if (!settings.classId) openSheet();
  else if (native) saveSettings();
  setInterval(() => refresh(false), 60e3);          // перерисовка каждую минуту, сеть раз в 30 мин
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(false); });
  if ("serviceWorker" in navigator && !native && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
