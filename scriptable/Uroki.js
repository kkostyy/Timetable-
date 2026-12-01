// Виджет «Следующий урок» · Tallinna Mustamäe Reaalgümnaasium (mreal.edupage.org)
// Scriptable (iPhone). Размеры: маленький, средний, большой.
//
// • Расписание берётся прямо с EduPage школы, вместе с ЗАМЕНАМИ.
// • Замены проверяются примерно раз в 30 минут. О новой замене приходит уведомление.
// • Класс и группа выбираются один раз и запоминаются.
// • Фон: любая картинка из Фото, а информация на полупрозрачном размытом стекле.
//
// КАК ПОЛЬЗОВАТЬСЯ
// 1. Открой скрипт в Scriptable, нажми ▶ → «Выбрать класс» (потом спросит группы).
// 2. По желанию: ▶ → «Выбрать картинку для фона».
// 3. Добавь виджет Scriptable на экран домой и выбери в нём этот скрипт.
//    В поле «Parameter» виджета можно написать класс (например 7a): этот виджет
//    будет показывать именно его, так можно поставить виджеты для разных классов.

// ================= НАСТРОЙКИ =================
const SCHOOL = "https://mreal.edupage.org";
const CHECK_EVERY_MIN = 30;        // как часто проверять замены
const NOTIFY_CHANGES = true;       // уведомлять о новых заменах (сегодня и завтра)
const LANG = "ru";                 // "ru" — названия предметов по-русски, "et" — как на EduPage
const SHOW_BREAKS = true;          // показывать обед/перемену из расписания
// Не показывать предметы, в названии которых есть эти слова (как на EduPage, без учёта регистра).
// По умолчанию скрыты доп. уроки эстонского для новоприбывших, они стоят сразу у многих классов.
const HIDE_SUBJECTS = ["uussisserändaja"];

// Стекло поверх картинки
const GLASS = {
  inset: 8,                         // отступ стекла от края виджета (pt)
  radius: 18,                       // скругление стекла
  blur: 16,                         // сила размытия
  tint: "rgba(20,20,25,0.28)",      // затемнение стекла (последнее число: 0 прозрачно, 1 непрозрачно)
  sheen: "rgba(255,255,255,0.10)",  // светлый «блик» стекла
  border: "rgba(255,255,255,0.35)", // тонкая рамка
  dimPhoto: 0.08,                   // лёгкое затемнение всей картинки
};
// Фон, если картинка не выбрана (как в видео)
const FALLBACK_BG = ["#B8862E", "#6E4716"];

// ================= ЦВЕТА =================
const C = {
  panel: new Color("#FFFFFF", 0.13),
  iconBg: new Color("#FFFFFF", 0.18),
  chip: new Color("#000000", 0.25),
  chipChanged: new Color("#FF9F0A", 0.9),
  text: new Color("#FFFFFF"),
  dim: new Color("#FFFFFF", 0.75),
  dotOff: new Color("#FFFFFF", 0.3),
  shadow: new Color("#000000", 0.35),
};

// ================= ФАЙЛЫ =================
const fm = FileManager.local();
const DIR = fm.joinPath(fm.documentsDirectory(), "uroki-mreal");
if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
const P = (n) => fm.joinPath(DIR, n);
const readJSON = (n, fb) => { try { if (fm.fileExists(P(n))) return JSON.parse(fm.readString(P(n))); } catch (e) {} return fb; };
const writeJSON = (n, o) => fm.writeString(P(n), JSON.stringify(o));

// ================= ДАТЫ =================
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function atTime(dateStr, hm) {
  const [y, mo, da] = dateStr.split("-").map(Number);
  const [h, mi] = hm.split(":").map(Number);
  return new Date(y, mo - 1, da, h, mi, 0, 0);
}
const hmText = (hm) => hm.replace(/^0(\d)/, "$1");
const schoolYear = (d) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);
const DAY_FULL = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const DAY_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

// ================= EDUPAGE =================
async function post(path, args) {
  const r = new Request(SCHOOL + path);
  r.method = "POST";
  r.timeoutInterval = 20;
  r.headers = { "Content-Type": "application/json; charset=utf-8" };
  r.body = JSON.stringify({ __args: args, __gsh: "00000000" });
  const j = await r.loadJSON();
  if (!j || !j.r) throw new Error("EduPage: пустой ответ");
  return j.r;
}

// Справочник: классы, предметы, кабинеты, группы, звонки. Обновляется раз в сутки.
async function loadBase(force) {
  const cached = readJSON("base.json", null);
  const fresh = cached && Date.now() - cached.fetched < 24 * 3600e3;
  if (cached && fresh && !force) return cached;
  try {
    const now = new Date();
    const viewer = await post("/timetable/server/ttviewer.js?__func=getTTViewerData", [null, schoolYear(now)]);
    const list = (viewer.regular && viewer.regular.timetables) || [];
    const today = ymd(now);
    const usable = list.filter((t) => t.datefrom <= today).sort((a, b) => (a.datefrom < b.datefrom ? 1 : -1));
    const ttNum = (usable[0] && usable[0].tt_num) || viewer.regular.default_num;
    const reg = await post("/timetable/server/regulartt.js?__func=regularttGetData", [null, String(ttNum)]);
    const T = {};
    for (const t of reg.dbiAccessorRes.tables) T[t.id] = t.data_rows || [];

    const base = { fetched: Date.now(), ttNum, subjects: {}, rooms: {}, classes: [], periods: {}, groups: {} };
    T.subjects.forEach((s) => (base.subjects[s.id] = s.name));
    T.classrooms.forEach((r) => (base.rooms[r.id] = r.short || r.name));
    T.periods.forEach((p) => (base.periods[p.period] = p.name || p.period));
    base.classes = T.classes.map((c) => ({ id: c.id, name: c.name.trim() }));

    // Какие деления на группы реально используются в уроках класса
    const groupById = {};
    T.groups.forEach((g) => (groupById[g.id] = g));
    const usedSubjects = {};
    T.lessons.forEach((l) => {
      (l.groupids || []).forEach((gid) => {
        const g = groupById[gid];
        if (!g || g.entireclass) return;
        const key = g.classid + ":" + g.ascttdivision;
        (usedSubjects[key] = usedSubjects[key] || new Set()).add(base.subjects[l.subjectid] || "");
      });
    });
    T.groups.forEach((g) => {
      if (g.entireclass) return;
      const key = g.classid + ":" + g.ascttdivision;
      if (!usedSubjects[key]) return;
      const cls = (base.groups[g.classid] = base.groups[g.classid] || {});
      const div = (cls[g.ascttdivision] = cls[g.ascttdivision] || { names: [], subjects: [...usedSubjects[key]] });
      div.names.push(g.name.trim());
    });
    writeJSON("base.json", base);
    return base;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

// Текущее расписание класса С ЗАМЕНАМИ на эту и следующую неделю.
async function loadCurrent(base, cls, force) {
  const name = "current-" + cls.id.replace(/\W/g, "_") + ".json";
  const cached = readJSON(name, null);
  const fresh = cached && Date.now() - cached.fetched < (CHECK_EVERY_MIN - 2) * 60e3;
  if (cached && fresh && !force) return { data: cached, offline: false };
  try {
    const now = new Date();
    const monday = addDays(now, -((now.getDay() + 6) % 7));
    const r = await post("/timetable/server/currenttt.js?__func=curentttGetData", [null, {
      year: schoolYear(now),
      datefrom: ymd(monday),
      dateto: ymd(addDays(monday, 13)),
      table: "classes",
      id: cls.id,
      showColors: true,
      showIgroupsInClasses: false,
      showOrig: true,
      log_module: "CurrentTTView",
    }]);
    const data = { fetched: Date.now(), items: r.ttitems || [] };
    writeJSON(name, data);
    return { data, offline: false };
  } catch (e) {
    if (cached) return { data: cached, offline: true };
    throw e;
  }
}

// ================= ПЕРЕВОД ПРЕДМЕТОВ =================
const RU = [
  ["uussisserandaja", "Эстонский (доп.)"],
  ["soogi", "Обед"], ["ouevahetund", "Перемена"], ["vahetund", "Перемена"],
  ["koor", "Хор"], ["ringitund", "Кружок"],
  ["inimeseopetus+keh", "Человековедение + физра"],
  ["eesti kirjandus", "Эстонская литература"],
  ["vene keel ja kultuur", "Русский язык и культура"], ["vene keel", "Русский язык"],
  ["ariaalane inglise", "Деловой английский"], ["inglise", "Английский"], ["saksa", "Немецкий"],
  ["eesti keel", "Эстонский язык"], ["suuline eesti", "Эстонский язык"], ["praktilise eesti", "Эстонский язык"],
  ["kirjandus", "Литература"],
  ["majandusmatemaatika", "Эконом. математика"], ["matemaatika", "Математика"], ["mat-ka", "Математика"],
  ["planimeetria", "Планиметрия"],
  ["ajalugu", "История"], ["uhiskonnaopetus", "Обществоведение"], ["inimeseopetus", "Человековедение"],
  ["perekonnaopetus", "Семьеведение"],
  ["fuusika", "Физика"], ["keemi", "Химия"], ["elukeemia", "Химия"], ["bioloogia", "Биология"],
  ["geograafia", "География"], ["loodusopetus", "Природоведение"], ["loodusteadused", "Естествознание"],
  ["bassein", "Бассейн"], ["kehali", "Физкультура"], ["liikumisopetus", "Физкультура"], ["loovliikumine", "Физкультура"],
  ["treening", "Тренировка"], ["sport", "Спорт"],
  ["muusika", "Музыка"],
  ["arvuti", "Информатика"], ["programmeerim", "Программирование"],
  ["kasitoo", "Технология"], ["tehnoloogia", "Технология"], ["tooopetus", "Трудовое обучение"], ["toiduainete", "Технология"],
  ["kunst", "ИЗО"],
  ["klassijuhat", "Классный час"], ["logopeed", "Логопед"], ["opiabi", "Учебная помощь"],
  ["tugispetsialist", "Специалисты поддержки"], ["pikapaeva", "Продлёнка"], ["raamatukogu", "Библиотека"],
  ["rahatarkus", "Финансовая грамотность"], ["riigikaitse", "Гос. оборона"], ["karjaari", "Профориентация"],
  ["uurimistoo", "Исследовательская работа"], ["kodulinn", "Родной город Таллинн"], ["liiklus", "Правила дорожного движения"],
];
const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function subjectName(raw) {
  if (LANG !== "ru") return raw;
  const p = plain(raw);
  for (const [k, ru] of RU) if (p.includes(k)) return ru;
  return raw;
}
const GROUP_RU = [["tudrukud", "девочки"], ["tydrukud", "девочки"], ["poisid", "мальчики"], ["ruhm", "группа"], ["grupp", "группа"], ["gr.", "гр."], ["gr", "гр."]];
function groupName(raw) {
  if (LANG !== "ru") return raw;
  let s = raw;
  const p = plain(raw);
  if (p.includes("tudrukud") || p.includes("tydrukud")) s = s.replace(/t[üu]drukud/i, "девочки");
  if (p.includes("poisid")) s = s.replace(/poisid/i, "мальчики");
  return s.replace(/r[üu]hm/i, "группа").replace(/\bgr\b\.?/i, "гр.");
}

const ICONS = [
  ["обед", "🍽️"], ["перемена", "☕️"], ["хор", "🎤"], ["кружок", "🧩"],
  ["эстонск", "🇪🇪"], ["русск", "📝"], ["англ", "🇬🇧"], ["немец", "🇩🇪"], ["литератур", "📖"],
  ["математ", "➗"], ["планиметр", "📐"], ["истори", "🏛️"], ["обществ", "⚖️"], ["человек", "🫶"],
  ["семье", "🏠"], ["физкульт", "⚽️"], ["физра", "⚽️"], ["бассейн", "🏊"], ["трениров", "🏃"], ["спорт", "🏃"],
  ["физик", "🧲"], ["хими", "🧪"], ["биолог", "🌿"], ["географ", "🌍"], ["природ", "🌱"], ["естеств", "🔬"],
  ["музык", "🎵"], ["информат", "💻"], ["программ", "💻"], ["технолог", "🛠️"], ["трудов", "🛠️"], ["изо", "🎨"],
  ["классный", "👩‍🏫"], ["логопед", "🗣️"], ["библиот", "📚"], ["финанс", "💶"], ["оборона", "🪖"],
  ["matem", "➗"], ["eesti", "🇪🇪"], ["inglise", "🇬🇧"], ["vene", "📝"], ["kunst", "🎨"], ["muusika", "🎵"],
];
function iconFor(name) {
  const s = plain(name);
  for (const [k, i] of ICONS) if (s.includes(plain(k))) return i;
  return "📚";
}

// ================= ВЫБОР УРОКОВ =================
function divisionOfGroup(base, classId, gname) {
  const divs = base.groups[classId] || {};
  for (const d of Object.keys(divs)) if (divs[d].names.includes(gname)) return d;
  return null;
}

function buildLessons(base, cls, settings, items) {
  const myGroups = (settings.groups && settings.groups[cls.id]) || {};
  const hide = HIDE_SUBJECTS.map(plain);
  const slots = {};
  for (const it of items) {
    if (it.removed) continue;
    if (it.classids && !it.classids.includes(cls.id)) continue;
    const raw = it.name || base.subjects[it.subjectid] || "Урок";
    if (hide.some((h) => plain(raw).includes(h))) continue;
    const ru = subjectName(raw);
    const isBreak = /обед|перемена|vahetund|soogi/i.test(plain(ru) + " " + plain(raw));
    if (isBreak && !SHOW_BREAKS) continue;

    // Фильтр по группам
    const gnames = (it.groupnames || []).map((g) => (g || "").trim()).filter(Boolean);
    if (gnames.length) {
      const ok = gnames.some((g) => {
        const d = divisionOfGroup(base, cls.id, g);
        if (d === null) return true;           // неизвестная группа: показываем
        const mine = myGroups[d];
        return !mine || mine === g;            // группа не выбрана: показываем все
      });
      if (!ok) continue;
    }
    if (!it.starttime || !it.endtime || !it.date) continue;

    const key = it.date + " " + it.starttime;
    const rooms = (it.classroomids || []).map((r) => base.rooms[r]).filter(Boolean);
    const s = (slots[key] = slots[key] || {
      date: it.date, startText: hmText(it.starttime), endText: hmText(it.endtime),
      start: atTime(it.date, it.starttime), end: atTime(it.date, it.endtime),
      period: base.periods[it.uniperiod] != null ? base.periods[it.uniperiod] : it.uniperiod,
      subjects: [], rooms: [], groups: [], changed: false, isBreak,
    });
    if (atTime(it.date, it.endtime) > s.end) { s.end = atTime(it.date, it.endtime); s.endText = hmText(it.endtime); }
    if (!s.subjects.includes(ru)) s.subjects.push(ru);
    rooms.forEach((r) => !s.rooms.includes(r) && s.rooms.push(r));
    gnames.map(groupName).forEach((g) => !s.groups.includes(g) && s.groups.push(g));
    if (it.changed) s.changed = true;
    s.isBreak = s.isBreak && isBreak;
  }
  return Object.values(slots)
    .map((s) => ({ ...s, subject: s.subjects.join(" / "), room: s.rooms.join(", "), icon: iconFor(s.subjects[0]) }))
    .sort((a, b) => a.start - b.start);
}

function computeState(lessons, now) {
  for (let i = 0; i < lessons.length; i++) {
    const l = lessons[i];
    if (l.end <= now) continue;
    const day = lessons.filter((x) => x.date === l.date);
    const idx = day.indexOf(l);
    return { mode: l.start <= now ? "now" : "next", lesson: l, index: idx, lessons: day, rest: day.slice(idx + 1) };
  }
  return null;
}

function dayLabel(dateStr, now) {
  const a = new Date(now); a.setHours(0, 0, 0, 0);
  const b = atTime(dateStr, "00:00");
  const diff = Math.round((b - a) / 86400e3);
  if (diff === 0) return "Сегодня";
  if (diff === 1) return "Завтра";
  return DAY_FULL[b.getDay()];
}

// ================= УВЕДОМЛЕНИЯ О ЗАМЕНАХ =================
async function notifyNewChanges(base, cls, items) {
  if (!NOTIFY_CHANGES) return;
  const name = "seen-" + cls.id.replace(/\W/g, "_") + ".json";
  const seen = readJSON(name, null);
  const now = new Date();
  const horizon = [ymd(now), ymd(addDays(now, 1)), ymd(addDays(now, 2))];
  const changes = items.filter((it) => (it.changed || it.removed) && it.date >= ymd(now));
  const keyOf = (it) => [it.date, it.uniperiod, it.subjectid, (it.groupnames || []).join("+"), it.removed ? "x" : "c", (it.classroomids || []).join("+")].join("|");
  const keys = changes.map(keyOf);
  writeJSON(name, keys);
  if (!seen) return; // первый запуск: просто запоминаем
  const fresh = changes.filter((it) => !seen.includes(keyOf(it)) && horizon.includes(it.date));
  if (!fresh.length) return;
  const lines = fresh.slice(0, 6).map((it) => {
    const subj = subjectName(base.subjects[it.subjectid] || it.name || "Урок");
    const d = dayLabel(it.date, now);
    const room = (it.classroomids || []).map((r) => base.rooms[r]).filter(Boolean).join(", ");
    return it.removed
      ? `❌ ${d}, ${hmText(it.starttime)}: ${subj} отменён`
      : `🔄 ${d}, ${hmText(it.starttime)}: ${subj}${room ? " · каб. " + room : ""}`;
  });
  const n = new Notification();
  n.title = `Замены в расписании · ${cls.name}`;
  n.body = lines.join("\n");
  n.threadIdentifier = "uroki-changes";
  await n.schedule();
}

// ================= ФОН И СТЕКЛО =================
function widgetSizes() {
  const h = Device.screenSize().height;
  const T = {
    956: [170, 364, 170, 364, 382], 932: [170, 364, 170, 364, 382], 926: [170, 364, 170, 364, 382],
    896: [169, 360, 169, 360, 379], 874: [162, 344, 162, 344, 359], 852: [158, 338, 158, 338, 354],
    844: [158, 338, 158, 338, 354], 812: [155, 329, 155, 329, 345], 736: [159, 348, 157, 348, 357],
    667: [148, 321, 148, 321, 324], 568: [141, 292, 141, 292, 311],
  };
  const s = T[h] || T[844];
  return { small: [s[0], s[0]], medium: [s[1], s[2]], large: [s[3], s[4]] };
}

// Фон без картинки: градиент + стекло (рисуется прямо в виджете, без WebView)
function fallbackBackground(family) {
  const [w, h] = widgetSizes()[family] || widgetSizes().medium;
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  const c1 = new Color(FALLBACK_BG[0]), c2 = new Color(FALLBACK_BG[1]);
  const steps = 60;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const mix = (a, b) => Math.round((a + (b - a) * t) * 255);
    const col = new Color("#" + [mix(c1.red, c2.red), mix(c1.green, c2.green), mix(c1.blue, c2.blue)].map((v) => v.toString(16).padStart(2, "0")).join(""));
    ctx.setFillColor(col);
    ctx.fillRect(new Rect(0, (h * i) / steps, w, h / steps + 1));
  }
  const r = new Rect(GLASS.inset, GLASS.inset, w - 2 * GLASS.inset, h - 2 * GLASS.inset);
  const path = new Path();
  path.addRoundedRect(r, GLASS.radius, GLASS.radius);
  ctx.addPath(path);
  ctx.setFillColor(new Color("#FFFFFF", 0.14));
  ctx.fillPath();
  ctx.addPath(path);
  ctx.setStrokeColor(new Color("#FFFFFF", 0.3));
  ctx.setLineWidth(1);
  ctx.strokePath();
  return ctx.getImage();
}

// Картинка из Фото → размытое стекло для каждого размера виджета (делается один раз, в приложении)
async function pickBackground() {
  const img = await Photos.fromLibrary();
  const b64 = Data.fromJPEG(img).toBase64String();
  const sizes = widgetSizes();
  const wv = new WebView();
  await wv.loadHTML("<html><body></body></html>");
  const js = `
  const SIZES = ${JSON.stringify(sizes)};
  const G = ${JSON.stringify(GLASS)};
  function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function blurred(src, rad) {
    const W = src.width, H = src.height;
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const o = out.getContext('2d');
    if ('filter' in o) {
      o.filter = 'blur(' + rad + 'px)';
      o.drawImage(src, -rad * 2, -rad * 2, W + rad * 4, H + rad * 4);
      o.filter = 'none';
      return out;
    }
    // запасной вариант для старых iOS: уменьшить и растянуть обратно
    let cur = src, w = W, h = H;
    const target = Math.max(8, Math.round(W / (rad * 0.9)));
    while (w / 2 > target) {
      const c = document.createElement('canvas'); w = Math.round(w / 2); h = Math.round(h / 2);
      c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(cur, 0, 0, w, h); cur = c;
    }
    o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
    o.drawImage(cur, 0, 0, W, H);
    return out;
  }
  function compose(img, wPt, hPt) {
    const s = 3, W = Math.round(wPt * s), H = Math.round(hPt * s);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const k = Math.max(W / img.width, H / img.height);
    const dw = img.width * k, dh = img.height * k;
    x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    x.fillStyle = 'rgba(0,0,0,' + G.dimPhoto + ')'; x.fillRect(0, 0, W, H);
    const b = blurred(c, G.blur * s);
    const i = G.inset * s, r = G.radius * s;
    x.save(); rr(x, i, i, W - 2 * i, H - 2 * i, r); x.clip();
    x.drawImage(b, 0, 0);
    x.fillStyle = G.tint; x.fillRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, G.sheen); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.restore();
    rr(x, i + s / 2, i + s / 2, W - 2 * i - s, H - 2 * i - s, r); x.lineWidth = s; x.strokeStyle = G.border; x.stroke();
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }
  const img = new Image();
  img.onload = () => {
    try {
      const out = {};
      for (const k of Object.keys(SIZES)) out[k] = compose(img, SIZES[k][0], SIZES[k][1]);
      completion(JSON.stringify(out));
    } catch (e) { completion('ERR:' + e); }
  };
  img.onerror = () => completion('ERR:load');
  img.src = 'data:image/jpeg;base64,${b64}';
  `;
  const res = await wv.evaluateJavaScript(js, true);
  if (typeof res !== "string" || res.startsWith("ERR")) throw new Error("Не получилось обработать картинку: " + res);
  const out = JSON.parse(res);
  for (const k of Object.keys(out)) fm.writeImage(P("bg-" + k + ".jpg"), Image.fromData(Data.fromBase64String(out[k])));
}

function removeBackground() {
  for (const k of ["small", "medium", "large"]) if (fm.fileExists(P("bg-" + k + ".jpg"))) fm.remove(P("bg-" + k + ".jpg"));
}

function backgroundFor(family) {
  const p = P("bg-" + family + ".jpg");
  if (fm.fileExists(p)) return fm.readImage(p);
  return fallbackBackground(family);
}

// ================= ОТРИСОВКА =================
function addText(stack, str, size, color, weight = "bold", lines = 1) {
  const t = stack.addText(str);
  t.font = weight === "heavy" ? Font.heavyRoundedSystemFont(size)
    : weight === "bold" ? Font.boldRoundedSystemFont(size)
    : weight === "semibold" ? Font.semiboldRoundedSystemFont(size)
    : Font.mediumRoundedSystemFont(size);
  t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.55;
  t.shadowColor = C.shadow;
  t.shadowRadius = 2;
  t.shadowOffset = new Point(0, 1);
  return t;
}

function header(stack, state, now) {
  const l = state.lesson;
  let label;
  if (state.mode === "now") label = `СЕЙЧАС · ЕЩЁ ${Math.max(0, Math.ceil((l.end - now) / 60e3))} МИН`;
  else label = l.isBreak ? "ДАЛЬШЕ ПО РАСПИСАНИЮ" : "СЛЕДУЮЩИЙ УРОК";
  addText(stack, label, 10, C.dim, "bold");
}

function chip(stack, text, color) {
  const c = stack.addStack();
  c.backgroundColor = color;
  c.cornerRadius = 7;
  c.setPadding(2, 7, 2, 7);
  addText(c, text, 9, C.text, "semibold");
  return c;
}

function mainLesson(stack, state, compact) {
  const l = state.lesson;
  const row = stack.addStack();
  row.centerAlignContent();
  const icon = row.addStack();
  const size = compact ? 38 : 46;
  icon.size = new Size(size, size);
  icon.cornerRadius = compact ? 10 : 12;
  icon.backgroundColor = C.iconBg;
  icon.centerAlignContent();
  icon.addSpacer();
  addText(icon, l.icon, compact ? 20 : 24, C.text);
  icon.addSpacer();

  row.addSpacer(10);
  const col = row.addStack();
  col.layoutVertically();
  addText(col, l.subject, compact ? 13 : 15, C.text, "bold", 2);
  col.addSpacer(3);
  const chips = col.addStack();
  if (l.room) { chip(chips, `каб. ${l.room}`, C.chip); chips.addSpacer(4); }
  if (l.changed) chip(chips, "замена", C.chipChanged);
}

function timeBlock(stack, state, now, compact) {
  const l = state.lesson;
  addText(stack, `${l.startText} – ${l.endText}`, compact ? 22 : (state.big ? 30 : 26), C.text, "heavy");
  const n = l.isBreak ? "" : ` · ${l.period}-й урок`;
  const sub = state.mode === "now" ? `до ${l.endText}${n}` : `${dayLabel(l.date, now)}${n}`;
  addText(stack, sub, 11, C.dim, "semibold");
}

function dots(stack, state) {
  const row = stack.addStack();
  row.centerAlignContent();
  state.lessons.forEach((_, i) => {
    const d = row.addStack();
    d.size = new Size(i === state.index ? 14 : 6, 6);
    d.cornerRadius = 3;
    d.backgroundColor = i <= state.index ? C.text : C.dotOff;
    row.addSpacer(4);
  });
}

function nextPanel(stack, state, maxItems) {
  const panel = stack.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.panel;
  panel.cornerRadius = 14;
  panel.setPadding(9, 10, 9, 10);
  addText(panel, "ДАЛЬШЕ", 10, C.dim, "bold");
  panel.addSpacer(5);
  const items = state.rest.slice(0, maxItems);
  if (!items.length) addText(panel, "Это последний урок 🎉", 11, C.text, "semibold", 2);
  items.forEach((l, i) => {
    const r = panel.addStack();
    r.centerAlignContent();
    addText(r, l.icon + " ", 12, C.text);
    addText(r, l.subject, 12, C.text, "bold");
    if (l.changed) addText(r, " 🔄", 10, C.text);
    addText(panel, l.room ? `${l.startText} · каб. ${l.room}` : l.startText, 10, C.dim, "semibold");
    if (i < items.length - 1) panel.addSpacer(5);
  });
  panel.addSpacer();
}

const INNER = GLASS.inset + 11;

function messageWidget(family, title, sub) {
  const w = new ListWidget();
  w.backgroundImage = backgroundFor(family);
  w.setPadding(INNER, INNER + 2, INNER, INNER + 2);
  addText(w, title, 15, C.text, "bold", 3);
  if (sub) { w.addSpacer(4); addText(w, sub, 11, C.dim, "medium", 4); }
  w.addSpacer();
  return w;
}

function buildWidget(state, cls, family, now, info) {
  const w = new ListWidget();
  w.backgroundImage = backgroundFor(family);
  w.setPadding(INNER, INNER + 2, INNER, INNER + 2);
  w.url = `${SCHOOL}/timetable/`;

  if (family === "small") {
    header(w, state, now);
    w.addSpacer(6);
    mainLesson(w, state, true);
    w.addSpacer();
    timeBlock(w, state, now, true);
    w.addSpacer(5);
    dots(w, state);
  } else if (family === "large") {
    state.big = true;
    const top = w.addStack();
    header(top, state, now);
    top.addSpacer();
    addText(top, cls.name, 10, C.dim, "bold");
    w.addSpacer(10);
    mainLesson(w, state, false);
    w.addSpacer(12);
    timeBlock(w, state, now, false);
    w.addSpacer(10);
    dots(w, state);
    w.addSpacer(12);
    nextPanel(w, state, 6);
    w.addSpacer(4);
    addText(w, info, 8, C.dim, "medium");
  } else {
    const row = w.addStack();
    const left = row.addStack();
    left.layoutVertically();
    header(left, state, now);
    left.addSpacer(6);
    mainLesson(left, state, false);
    left.addSpacer();
    timeBlock(left, state, now, false);
    left.addSpacer(5);
    dots(left, state);
    row.addSpacer(10);
    const right = row.addStack();
    right.size = new Size(128, 0);
    nextPanel(right, state, 3);
  }

  // Обновиться к смене урока, но не реже чем раз в CHECK_EVERY_MIN минут
  const change = state.mode === "now" ? state.lesson.end : state.lesson.start;
  const max = new Date(now.getTime() + CHECK_EVERY_MIN * 60e3);
  w.refreshAfterDate = change < max ? change : max;
  return w;
}

// ================= НАСТРОЙКА В ПРИЛОЖЕНИИ =================
async function pickClass(base, settings) {
  const names = base.classes.map((c) => c.name);
  const a = new Alert();
  a.title = "Выбери класс";
  a.message = settings.className ? `Сейчас: ${settings.className}` : "Выбор запомнится";
  names.forEach((n) => a.addAction(n === settings.className ? `✓ ${n}` : n));
  a.addCancelAction("Отмена");
  const i = await a.presentSheet();
  if (i < 0) return false;
  settings.classId = base.classes[i].id;
  settings.className = base.classes[i].name;
  writeJSON("settings.json", settings);
  return true;
}

async function pickGroups(base, settings, cls) {
  const divs = base.groups[cls.id] || {};
  settings.groups = settings.groups || {};
  const mine = (settings.groups[cls.id] = settings.groups[cls.id] || {});
  for (const d of Object.keys(divs)) {
    const div = divs[d];
    if (div.names.length < 2) continue;
    const a = new Alert();
    a.title = "Твоя группа";
    a.message = `Деление по группам на уроках: ${div.subjects.map(subjectName).filter((v, i, s) => s.indexOf(v) === i).join(", ")}`;
    div.names.forEach((n) => a.addAction((mine[d] === n ? "✓ " : "") + groupName(n)));
    a.addAction((mine[d] ? "" : "✓ ") + "Показывать все группы");
    a.addCancelAction("Пропустить");
    const i = await a.presentSheet();
    if (i < 0) continue;
    if (i < div.names.length) mine[d] = div.names[i];
    else delete mine[d];
  }
  writeJSON("settings.json", settings);
}

async function showWeek(lessons, cls) {
  const t = new UITable();
  t.showSeparators = true;
  let last = "";
  for (const l of lessons) {
    if (l.date !== last) {
      last = l.date;
      const h = new UITableRow();
      h.isHeader = true;
      const d = atTime(l.date, "00:00");
      h.addText(`${DAY_FULL[d.getDay()]}, ${d.getDate()}.${pad(d.getMonth() + 1)} · ${cls.name}`);
      t.addRow(h);
    }
    const r = new UITableRow();
    r.height = 54;
    r.addText(`${l.icon} ${l.subject}${l.changed ? "  🔄 замена" : ""}`, `${l.startText}–${l.endText}${l.room ? " · каб. " + l.room : ""}${l.groups.length ? " · " + l.groups.join(", ") : ""}`);
    t.addRow(r);
  }
  await t.present();
}

// ================= ЗАПУСК =================
const now = new Date();
const settings = readJSON("settings.json", {});
let base;
try {
  base = await loadBase(false);
} catch (e) {
  base = null;
}

function resolveClass() {
  if (!base) return null;
  const want = (args.widgetParameter || "").trim().toLowerCase().replace(/\s+/g, "");
  if (want) {
    const c = base.classes.find((x) => x.name.toLowerCase().replace(/\s+/g, "") === want);
    if (c) return c;
  }
  return base.classes.find((x) => x.id === settings.classId) || null;
}

async function render(family, force) {
  if (!base) return messageWidget(family, "Нет связи с EduPage", "Проверь интернет. Виджет попробует снова.");
  const cls = resolveClass();
  if (!cls) return messageWidget(family, "Выбери класс", "Открой скрипт в Scriptable и нажми «Выбрать класс»");
  let cur;
  try {
    cur = await loadCurrent(base, cls, force);
  } catch (e) {
    return messageWidget(family, "Нет связи с EduPage", "Расписание ещё не загружалось. Проверь интернет.");
  }
  try { await notifyNewChanges(base, cls, cur.data.items); } catch (e) {}
  const lessons = buildLessons(base, cls, settings, cur.data.items);
  const st = computeState(lessons, now);
  const upd = new Date(cur.data.fetched);
  const info = `${cls.name} · обновлено ${upd.getHours()}:${pad(upd.getMinutes())}${cur.offline ? " · нет сети" : ""}`;
  if (!st) {
    const w = messageWidget(family, "Уроков пока нет 🎉", `${cls.name} · на ближайшие две недели в расписании пусто`);
    w.refreshAfterDate = new Date(now.getTime() + CHECK_EVERY_MIN * 60e3);
    return w;
  }
  return buildWidget(st, cls, family, now, info);
}

if (config.runsInApp) {
  if (!base) {
    const a = new Alert();
    a.title = "Нет связи с EduPage";
    a.message = "Не получилось загрузить расписание. Проверь интернет и попробуй ещё раз.";
    a.addAction("OK");
    await a.present();
  } else {
    let loop = true;
    while (loop) {
      const cls = resolveClass();
      const menu = new Alert();
      menu.title = "Уроки · mreal";
      menu.message = cls ? `Класс: ${cls.name}` : "Класс ещё не выбран";
      const actions = [
        ["Выбрать класс", async () => { if (await pickClass(base, settings)) await pickGroups(base, settings, resolveClass()); }],
        ["Выбрать группы", async () => cls && pickGroups(base, settings, cls)],
        ["Выбрать картинку для фона", async () => { await pickBackground(); }],
        ["Убрать картинку (обычный фон)", async () => removeBackground()],
        ["Предпросмотр: средний", async () => (await render("medium", false)).presentMedium()],
        ["Предпросмотр: маленький", async () => (await render("small", false)).presentSmall()],
        ["Предпросмотр: большой", async () => (await render("large", false)).presentLarge()],
        ["Расписание на 2 недели (с заменами)", async () => {
          if (!cls) return;
          const cur = await loadCurrent(base, cls, false);
          await showWeek(buildLessons(base, cls, settings, cur.data.items).filter((l) => l.end > now), cls);
        }],
        ["Обновить сейчас", async () => { base = await loadBase(true); const c = resolveClass(); if (c) await loadCurrent(base, c, true); }],
      ];
      actions.forEach(([t]) => menu.addAction(t));
      menu.addCancelAction("Готово");
      const i = await menu.presentSheet();
      if (i < 0) { loop = false; break; }
      try {
        await actions[i][1]();
      } catch (e) {
        const a = new Alert();
        a.title = "Ошибка";
        a.message = String(e);
        a.addAction("OK");
        await a.present();
      }
      if (i >= 4 && i <= 6) loop = false;
    }
  }
  Script.complete();
} else {
  const w = await render(config.widgetFamily || "medium", false);
  Script.setWidget(w);
  Script.complete();
}
