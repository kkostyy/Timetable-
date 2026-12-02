// Виджет «Уроки» для Scriptable (iPhone). Расписание EduPage с заменами.
// Размеры: маленький, средний, большой.  Сайт: https://kkostyy.github.io/Timetable-/
//
// КАК ПОЛЬЗОВАТЬСЯ
// 1. Скопируй весь этот текст в новый скрипт Scriptable и нажми ▶.
// 2. «Школа» — вставь любую ссылку на расписание EduPage (по умолчанию mreal).
// 3. «Класс и группы», «Тема», «Фото фона» — по желанию.
// 4. Экран Домой → зажать → «+» → Scriptable → выбрать этот скрипт.
//    В поле «Parameter» можно написать класс (например 7a) — тогда этот виджет всегда его.
//
// Этот файл собирается из scriptable/Uroki.template.js (иконки и словарь — из web/).

const CHECK_EVERY_MIN = 30;
const NOTIFY_CHANGES = true;

// ================= ИКОНКИ И СЛОВАРЬ (подставляются при сборке) =================
const ICONS = /*ICONS*/null;
const DICT = /*DICT*/null;

// ================= ЯЗЫКИ: ru / et / en =================
const L = {
  ru: { perSubj: "Для каких-то предметов другая группа?", yes: "Да, выбрать по предметам", no: "Нет", sameAbove: "Как у деления", bell: "звонок через", brk: "перемена", remindIn: "Через", minShort: "мин", remindOff: "выкл", remindTitle: "Напоминание перед уроком", now: "СЕЙЧАС · ДО", next: "СЛЕДУЮЩИЙ УРОК", later: "ДАЛЬШЕ", room: "каб.", changed: "замена", removed: "отменён", lesson: "-й урок", until: "до",
    last: "Это последний урок", today: "Сегодня", tomorrow: "Завтра", days: ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"],
    noNet: "Нет связи с EduPage", noNetSub: "Проверь интернет. Виджет попробует снова.", notLoaded: "Расписание ещё не загружалось.",
    pickClass: "Выбери класс", pickClassSub: "Открой скрипт в Scriptable → «Класс и группы»", empty: "Уроков пока нет", emptySub: "на ближайшие две недели пусто",
    notif: "Замены в расписании", school: "Школа", cls: "Класс",
    menu: ["Класс и группы", "Школа (ссылка EduPage)", "Тема", "Фото фона", "Убрать фото", "Стиль: прозрачный экран Домой", "Стиль: обычный (цвета и фото)",
      "Предпросмотр: средний", "Предпросмотр: маленький", "Предпросмотр: большой", "Обновить сейчас", "Язык / Keel / Language", "Напоминание перед уроком"],
    group: "Твоя группа", allGroups: "Все группы", link: "Ссылка на расписание", linkMsg: "Любая ссылка EduPage, например https://mustamae-techno.edupage.org/timetable/",
    open: "Открыть", cancel: "Отмена", notLink: "Это не ссылка на EduPage", theme: "Тема", error: "Ошибка" },
  et: { perSubj: "Kas mõnes aines on teine rühm?", yes: "Jah, vali ainete kaupa", no: "Ei", sameAbove: "Nagu jaotusel", bell: "kell", brk: "vahetund", remindIn: "Tunnini", minShort: "min", remindOff: "väljas", remindTitle: "Meeldetuletus enne tundi", now: "PRAEGU · KUNI", next: "JÄRGMINE TUND", later: "EDASI", room: "ruum", changed: "asendus", removed: "jääb ära", lesson: ". tund", until: "kuni",
    last: "See on viimane tund", today: "Täna", tomorrow: "Homme", days: ["Pühapäev", "Esmaspäev", "Teisipäev", "Kolmapäev", "Neljapäev", "Reede", "Laupäev"],
    noNet: "EduPage ei vasta", noNetSub: "Kontrolli internetti. Vidin proovib uuesti.", notLoaded: "Tunniplaani pole veel laaditud.",
    pickClass: "Vali klass", pickClassSub: "Ava skript Scriptable'is → «Klass ja rühmad»", empty: "Tunde pole", emptySub: "järgmisel kahel nädalal tunde pole",
    notif: "Asendused tunniplaanis", school: "Kool", cls: "Klass",
    menu: ["Klass ja rühmad", "Kool (EduPage'i link)", "Teema", "Taustapilt", "Eemalda pilt", "Stiil: läbipaistev avaekraan", "Stiil: tavaline (värvid ja pilt)",
      "Eelvaade: keskmine", "Eelvaade: väike", "Eelvaade: suur", "Uuenda kohe", "Язык / Keel / Language", "Meeldetuletus enne tundi"],
    group: "Sinu rühm", allGroups: "Kõik rühmad", link: "Tunniplaani link", linkMsg: "Iga EduPage'i link, nt https://mustamae-techno.edupage.org/timetable/",
    open: "Ava", cancel: "Loobu", notLink: "See ei ole EduPage'i link", theme: "Teema", error: "Viga" },
  en: { perSubj: "Different group for some subjects?", yes: "Yes, pick per subject", no: "No", sameAbove: "Same as division", bell: "bell in", brk: "break", remindIn: "In", minShort: "min", remindOff: "off", remindTitle: "Reminder before lesson", now: "NOW · UNTIL", next: "NEXT LESSON", later: "NEXT UP", room: "room", changed: "changed", removed: "cancelled", lesson: " lesson", until: "until",
    last: "This is the last lesson", today: "Today", tomorrow: "Tomorrow", days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    noNet: "Can't reach EduPage", noNetSub: "Check the internet. The widget will retry.", notLoaded: "Timetable not loaded yet.",
    pickClass: "Pick your class", pickClassSub: "Open the script in Scriptable → “Class & groups”", empty: "No lessons", emptySub: "nothing in the next two weeks",
    notif: "Timetable changes", school: "School", cls: "Class",
    menu: ["Class & groups", "School (EduPage link)", "Theme", "Background photo", "Remove photo", "Style: clear Home Screen", "Style: normal (colours & photo)",
      "Preview: medium", "Preview: small", "Preview: large", "Refresh now", "Язык / Keel / Language", "Reminder before lesson"],
    group: "Your group", allGroups: "All groups", link: "Timetable link", linkMsg: "Any EduPage link, e.g. https://mustamae-techno.edupage.org/timetable/",
    open: "Open", cancel: "Cancel", notLink: "That's not an EduPage link", theme: "Theme", error: "Error" },
};
const S = () => L[settings.lang] || L.ru;
const lessonNo = (p) => (settings.lang === "en" ? ordinal(p) + " lesson" : p + S().lesson);
function ordinal(n) { const k = Number(n); if (!isFinite(k)) return n; const s = ["th", "st", "nd", "rd"], v = k % 100; return k + (s[(v - 20) % 10] || s[v] || s[0]); }

// ================= ТЕМЫ (как в приложении) =================
const PRESETS = [
  { id: "coffee", name: "Кофе", bg: "#14100C", card: "#221B15", brown: "#8A6A48", accent: "#FDE58A", text: "#FFFFFF" },
  { id: "night", name: "Ночь", bg: "#0B0B10", card: "#17171F", brown: "#4B4A7A", accent: "#B4A8FF", text: "#FFFFFF" },
  { id: "ocean", name: "Океан", bg: "#07131F", card: "#0F2233", brown: "#2F6A8F", accent: "#7FE0FF", text: "#FFFFFF" },
  { id: "mint", name: "Мята", bg: "#09140F", card: "#13241E", brown: "#2E7A68", accent: "#B8F5A0", text: "#FFFFFF" },
  { id: "sunset", name: "Закат", bg: "#170C12", card: "#26141F", brown: "#8E3F5C", accent: "#FFC27A", text: "#FFFFFF" },
  { id: "sakura", name: "Сакура", bg: "#1A0F14", card: "#2A1820", brown: "#A0577A", accent: "#FFC8DA", text: "#FFFFFF" },
  { id: "lavender", name: "Лаванда", bg: "#110F1B", card: "#1E1930", brown: "#6B5AB8", accent: "#FFE680", text: "#FFFFFF" },
  { id: "forest", name: "Лес", bg: "#0C110B", card: "#182016", brown: "#5A7347", accent: "#DDF59A", text: "#FFFFFF" },
  { id: "paper", name: "Бумага", bg: "#EFE7DA", card: "#FFFFFF", brown: "#B08A5E", accent: "#2B2118", text: "#1F1710" },
  { id: "mono", name: "Графит", bg: "#0D0D0E", card: "#1C1C1E", brown: "#4A4A50", accent: "#FFFFFF", text: "#FFFFFF" },
];

// ================= ФАЙЛЫ =================
const fm = FileManager.local();
const DIR = fm.joinPath(fm.documentsDirectory(), "uroki");
if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
const P = (n) => fm.joinPath(DIR, n);
const readJSON = (n, fb) => { try { if (fm.fileExists(P(n))) return JSON.parse(fm.readString(P(n))); } catch (e) {} return fb; };
const writeJSON = (n, o) => fm.writeString(P(n), JSON.stringify(o));

const settings = Object.assign({ school: "mreal.edupage.org", lang: "ru", showBreaks: true, hide: ["uussisserändaja"], theme: "coffee", groups: {}, remind: 5 }, readJSON("settings.json", {}));
const saveSettings = () => writeJSON("settings.json", settings);
// Прозрачный/тонированный экран Домой: iOS убирает фон и заливки, поэтому рисуем только линии и текст
const PARAM = String(args.widgetParameter || "");
const CLEAR = !!settings.clear || /clear|прозр/i.test(PARAM);
// параметр «week» / «неделя» — виджет на всю неделю (лучше большой размер)
const WEEK = /week|недел|nädal/i.test(PARAM);
const KEY = () => settings.school.replace(".edupage.org", "").replace(/\W/g, "_");

// ================= ЦВЕТА =================
function hexToRgb(h) { const n = parseInt(String(h).replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { const x = hexToRgb(a), y = hexToRgb(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); }
function lum(h) { const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function theme() {
  const t = Object.assign({}, PRESETS.find((p) => p.id === settings.theme) || PRESETS[0], settings.customTheme || {});
  const light = lum(t.bg) > 0.4;
  return {
    bg: new Color(t.bg), card: new Color(t.card), card2: new Color(mix(t.card, t.text, light ? 0.05 : 0.07)),
    brown: new Color(t.brown), accent: new Color(t.accent), text: new Color(t.text),
    muted: new Color(mix(t.text, t.card, 0.42)),
    onAccent: new Color(lum(t.accent) > 0.42 ? "#1A140E" : "#FFFFFF"),
    onBrown: new Color(lum(t.brown) > 0.42 ? "#1A140E" : "#FFFFFF"),
  };
}

// ================= ДАТЫ =================
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const atTime = (ds, hm) => { const [y, mo, da] = ds.split("-").map(Number); const [h, mi] = hm.split(":").map(Number); return new Date(y, mo - 1, da, h, mi); };
const hmText = (hm) => hm.replace(/^0(\d)/, "$1");
const schoolYear = (d) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);

function dayLabel(ds, now) {
  const a = new Date(now); a.setHours(0, 0, 0, 0);
  const diff = Math.round((atTime(ds, "00:00") - a) / 86400e3);
  return diff === 0 ? S().today : diff === 1 ? S().tomorrow : S().days[atTime(ds, "00:00").getDay()];
}

// ================= EDUPAGE =================
function parseEduLink(input) {
  let s = String(input || "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  const m = s.match(/^https?:\/\/([a-z0-9-]+\.edupage\.org)(\/[^#]*)?/i);
  if (!m) return null;
  const cls = (s.match(/[?&#]class=([^&#]+)/) || [])[1] || null;
  return { host: m[1].toLowerCase(), classId: cls ? decodeURIComponent(cls) : null };
}

async function post(path, args) {
  const r = new Request(`https://${settings.school}${path}`);
  r.method = "POST";
  r.timeoutInterval = 20;
  r.headers = { "Content-Type": "application/json; charset=utf-8" };
  r.body = JSON.stringify({ __args: args, __gsh: "00000000" });
  const j = await r.loadJSON();
  if (!j || !j.r) throw new Error("EduPage: пустой ответ");
  return j.r;
}

async function loadBase(force) {
  const name = `base_${KEY()}.json`;
  const cached = readJSON(name, null);
  if (cached && !force && Date.now() - cached.fetched < 24 * 3600e3) return cached;
  try {
    const now = new Date();
    const viewer = await post("/timetable/server/ttviewer.js?__func=getTTViewerData", [null, schoolYear(now)]);
    const list = (viewer.regular && viewer.regular.timetables) || [];
    const usable = list.filter((t) => t.datefrom <= ymd(now)).sort((a, b) => (a.datefrom < b.datefrom ? 1 : -1));
    const ttNum = (usable[0] && usable[0].tt_num) || viewer.regular.default_num;
    const reg = await post("/timetable/server/regulartt.js?__func=regularttGetData", [null, String(ttNum)]);
    const T = {};
    for (const t of reg.dbiAccessorRes.tables) T[t.id] = t.data_rows || [];
    const base = { fetched: Date.now(), subjects: {}, rooms: {}, classes: [], periods: {}, groups: {} };
    T.subjects.forEach((s) => (base.subjects[s.id] = s.name));
    T.classrooms.forEach((r) => (base.rooms[r.id] = r.short || r.name));
    T.periods.forEach((p) => (base.periods[p.period] = p.name || p.period));
    base.classes = T.classes.map((c) => ({ id: c.id, name: c.name.split(/,\s+/)[0].trim() }));
    const gById = {};
    T.groups.forEach((g) => (gById[g.id] = g));
    const used = {};
    T.lessons.forEach((l) => (l.groupids || []).forEach((gid) => {
      const g = gById[gid];
      if (!g || g.entireclass) return;
      const k = g.classid + ":" + g.ascttdivision;
      (used[k] = used[k] || new Set()).add(base.subjects[l.subjectid] || "");
    }));
    T.groups.forEach((g) => {
      if (g.entireclass || !used[g.classid + ":" + g.ascttdivision]) return;
      const c = (base.groups[g.classid] = base.groups[g.classid] || {});
      const d = (c[g.ascttdivision] = c[g.ascttdivision] || { names: [], subjects: [...used[g.classid + ":" + g.ascttdivision]] });
      d.names.push(g.name.trim());
    });
    writeJSON(name, base);
    return base;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

async function loadCurrent(cls, force) {
  const name = `cur_${KEY()}_${cls.id.replace(/\W/g, "_")}.json`;
  const cached = readJSON(name, null);
  if (cached && !force && Date.now() - cached.fetched < (CHECK_EVERY_MIN - 2) * 60e3) return cached;
  try {
    const now = new Date();
    const monday = addDays(now, -((now.getDay() + 6) % 7));
    const r = await post("/timetable/server/currenttt.js?__func=curentttGetData", [null, {
      year: schoolYear(now), datefrom: ymd(monday), dateto: ymd(addDays(monday, 13)), table: "classes", id: cls.id,
      showColors: true, showIgroupsInClasses: false, showOrig: true, log_module: "CurrentTTView",
    }]);
    const data = { fetched: Date.now(), items: r.ttitems || [] };
    writeJSON(name, data);
    return data;
  } catch (e) {
    if (cached) return Object.assign({ offline: true }, cached);
    throw e;
  }
}

// ================= ПЕРЕВОД, ИКОНКИ, УРОКИ =================
const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const subjectName = (raw) => {
  const table = DICT[settings.lang];
  if (!table) return raw;
  const p = plain(raw);
  for (const [k, v] of table) if (p.includes(k)) return v;
  return raw;
};
const iconFor = (name) => { const p = plain(name); for (const [k, i] of ICONS.map) if (p.includes(plain(k))) return i; return "book"; };

function buildLessons(base, cls, items) {
  const mine = (settings.groups && settings.groups[cls.id]) || {};
  const subjMine = (settings.subjGroups && settings.subjGroups[cls.id]) || {};
  const divs = base.groups[cls.id] || {};
  const divOf = (g) => Object.keys(divs).find((d) => divs[d].names.includes(g)) || null;
  const hide = (settings.hide || []).map(plain);
  const hiddenSlots = new Set((settings.hidden && settings.hidden[cls.id]) || []);
  const slots = {};
  for (const it of items) {
    if (it.classids && !it.classids.includes(cls.id)) continue;
    const raw = it.name || base.subjects[it.subjectid] || "Урок";
    if (hide.some((h) => h && plain(raw).includes(h))) continue;
    const gAll = (it.groupnames || []).filter((g) => (g || "").trim());
    if (hide.length && /^eesti k/.test(plain(raw)) && !gAll.length && (it.classids || []).length >= 3) continue;
    if (hiddenSlots.has(`${new Date(it.date + "T12:00:00").getDay()}|${it.uniperiod}|${raw}`)) continue;
    const isBreak = /vahetund|soogi/.test(plain(raw));
    if (isBreak && !settings.showBreaks) continue;
    const gn = (it.groupnames || []).map((g) => (g || "").trim()).filter(Boolean);
    if (gn.length && !gn.some((g) => { const d = divOf(g); const my = subjMine[raw] || mine[d]; return d === null || !my || my === g; })) continue;
    if (!it.starttime || !it.endtime || !it.date) continue;
    const key = it.date + " " + it.starttime + (it.removed ? " x" : "");
    const s = (slots[key] = slots[key] || {
      date: it.date, startText: hmText(it.starttime), endText: hmText(it.endtime),
      start: atTime(it.date, it.starttime), end: atTime(it.date, it.endtime),
      period: base.periods[it.uniperiod] != null ? base.periods[it.uniperiod] : it.uniperiod,
      subjects: [], rooms: [], changed: false, removed: !!it.removed, isBreak,
    });
    const n = subjectName(raw);
    if (!s.subjects.includes(n)) s.subjects.push(n);
    (it.classroomids || []).map((r) => base.rooms[r]).filter(Boolean).forEach((r) => !s.rooms.includes(r) && s.rooms.push(r));
    if (it.changed) s.changed = true;
  }
  return Object.values(slots).filter((s) => !s.removed)
    .map((s) => Object.assign(s, { subject: s.subjects.join(" / "), room: s.rooms.join(", "), icon: iconFor(s.subjects[0]) }))
    .sort((a, b) => a.start - b.start);
}

function computeState(lessons, now) {
  for (const l of lessons) {
    if (l.end <= now) continue;
    const day = lessons.filter((x) => x.date === l.date);
    const idx = day.indexOf(l);
    return { now: l.start <= now, lesson: l, index: idx, day, rest: day.slice(idx + 1) };
  }
  return null;
}

// Рисованная иконка (пути только M/L/C/Z, как в приложении)
function iconImage(id, color, px) {
  const d = ICONS.icons[id] || ICONS.icons.book;
  const ctx = new DrawContext();
  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const k = px / 24;
  const path = new Path();
  const t = d.replace(/([MLCZ])/g, " $1 ").trim().split(/\s+/);
  let i = 0, cmd = "";
  const num = () => Number(t[i++]) * k;
  while (i < t.length) {
    if ("MLCZ".includes(t[i])) { cmd = t[i++]; if (cmd === "Z") path.closeSubpath(); continue; }
    if (cmd === "M") { path.move(new Point(num(), num())); cmd = "L"; }
    else if (cmd === "L") path.addLine(new Point(num(), num()));
    else if (cmd === "C") { const c1 = new Point(num(), num()), c2 = new Point(num(), num()), p = new Point(num(), num()); path.addCurve(p, c1, c2); }
    else i++;
  }
  ctx.addPath(path);
  ctx.setStrokeColor(color);
  ctx.setLineWidth(1.9 * k);
  ctx.strokePath();
  return ctx.getImage();
}

// ================= ФОН =================
function widgetSize(family) {
  const h = Device.screenSize().height;
  const big = h >= 896;
  if (family === "small") return big ? [170, 170] : [158, 158];
  if (family === "large") return big ? [364, 382] : [338, 354];
  return big ? [364, 170] : [338, 158];
}
function backgroundImage(family) {
  if (CLEAR) return null;
  const photo = fm.fileExists(P("photo.jpg")) ? fm.readImage(P("photo.jpg")) : null;
  if (!photo) return null;
  const [w, h] = widgetSize(family);
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.respectScreenScale = true;
  const k = Math.max(w / photo.size.width, h / photo.size.height);
  const dw = photo.size.width * k, dh = photo.size.height * k;
  ctx.drawImageInRect(photo, new Rect((w - dw) / 2, (h - dh) / 2, dw, dh));
  ctx.setFillColor(new Color("#000000", 0.45));
  ctx.fillRect(new Rect(0, 0, w, h));
  return ctx.getImage();
}

// ================= ВИДЖЕТ =================
function txt(stack, s, size, color, weight = "bold", lines = 1) {
  const t = stack.addText(String(s));
  t.font = weight === "heavy" ? Font.heavyRoundedSystemFont(size) : weight === "semibold" ? Font.semiboldRoundedSystemFont(size) : weight === "medium" ? Font.mediumRoundedSystemFont(size) : Font.boldRoundedSystemFont(size);
  t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.55;
  return t;
}
function chip(stack, s, bg, fg) {
  if (CLEAR) { txt(stack, s, 10, fg === bg ? fg : theme().text, "semibold"); return; }
  const c = stack.addStack();
  c.backgroundColor = bg; c.cornerRadius = 7; c.setPadding(2, 7, 2, 7);
  txt(c, s, 9, fg, "bold");
}
function tile(stack, st, T, size) {
  if (CLEAR) {
    const im = stack.addImage(iconImage(st.lesson.icon, T.text, Math.round(size * 0.7)));
    im.imageSize = new Size(size * 0.7, size * 0.7);
    return;
  }
  const t = stack.addStack();
  t.size = new Size(size, size);
  t.cornerRadius = size * 0.32;
  t.backgroundColor = st.now ? T.accent : T.brown;
  t.centerAlignContent();
  const img = t.addImage(iconImage(st.lesson.icon, st.now ? T.onAccent : T.onBrown, Math.round(size * 0.56)));
  img.imageSize = new Size(size * 0.56, size * 0.56);
}

function mainBlock(w, st, T, big, now) {
  const l = st.lesson;
  txt(w, st.now ? `${S().now} ${l.endText}` : l.isBreak ? S().later : S().next, 9, T.muted, "heavy");
  w.addSpacer(6);
  const row = w.addStack();
  row.centerAlignContent();
  tile(row, st, T, big ? 44 : 38);
  row.addSpacer(8);
  const col = row.addStack();
  col.layoutVertically();
  txt(col, l.subject, big ? 16 : 14, T.text, "heavy", 2);
  col.addSpacer(3);
  const chips = col.addStack();
  if (CLEAR) txt(chips, [l.room && `${S().room} ${l.room}`, l.changed && S().changed].filter(Boolean).join(" · "), 10, T.muted, "semibold");
  else {
    if (l.room) { chip(chips, `${S().room} ${l.room}`, T.card2, T.text); chips.addSpacer(4); }
    if (l.changed) chip(chips, S().changed, T.accent, T.onAccent);
  }
  w.addSpacer();
  txt(w, `${l.startText} – ${l.endText}`, big ? 30 : 24, T.text, "heavy");
  const per = l.isBreak ? "" : ` · ${lessonNo(l.period)}`;
  if (st.now) {
    // живой отсчёт до звонка (iOS обновляет каждую секунду сам)
    const r = w.addStack(); r.centerAlignContent();
    txt(r, `${S().bell} `, 10, T.muted, "semibold");
    const d = r.addDate(l.end); d.applyTimerStyle(); d.font = Font.semiboldRoundedSystemFont(10); d.textColor = T.accent;
    txt(r, per, 10, T.muted, "semibold");
  } else txt(w, `${dayLabel(l.date, now)}${per}`, 10, T.muted, "semibold");
}

function nextPanel(stack, st, T, count) {
  const p = stack.addStack();
  p.layoutVertically();
  if (!CLEAR) { p.backgroundColor = T.card2; p.cornerRadius = 16; p.setPadding(10, 10, 10, 10); }
  else p.setPadding(2, 6, 2, 0);
  txt(p, S().later, 9, T.muted, "heavy");
  p.addSpacer(6);
  if (!st.rest.length) txt(p, S().last, 11, T.text, "bold", 2);
  st.rest.slice(0, count).forEach((n, i) => {
    const r = p.addStack();
    r.topAlignContent();
    const im = r.addImage(iconImage(n.icon, CLEAR ? T.text : T.accent, 14));
    im.imageSize = new Size(14, 14);
    r.addSpacer(6);
    const c = r.addStack();
    c.layoutVertically();
    txt(c, n.subject + (n.changed ? ` · ${S().changed}` : ""), 11, T.text, "heavy");
    txt(c, n.startText + (n.room ? ` · ${n.room}` : ""), 9, T.muted, "semibold");
    if (i < count - 1) p.addSpacer(6);
  });
  p.addSpacer();
  return p;
}

function messageWidget(T, family, title, sub) {
  const w = new ListWidget();
  w.backgroundColor = T.card;
  if (CLEAR) w.backgroundColor = new Color("#000000", 0);
  const bg = backgroundImage(family); if (bg) w.backgroundImage = bg;
  w.setPadding(16, 16, 16, 16);
  txt(w, title, 15, T.text, "heavy", 3);
  if (sub) { w.addSpacer(4); txt(w, sub, 11, T.muted, "medium", 4); }
  w.addSpacer();
  return w;
}

function buildWidget(st, T, family, now) {
  const w = new ListWidget();
  w.backgroundColor = CLEAR ? new Color("#000000", 0) : T.card;
  const bg = backgroundImage(family); if (bg) w.backgroundImage = bg;
  w.url = `https://${settings.school}/timetable/`;
  if (family === "small") {
    w.setPadding(14, 14, 14, 14);
    mainBlock(w, st, T, false, now);
  } else if (family === "large") {
    w.setPadding(16, 16, 16, 16);
    const top = w.addStack(); top.layoutVertically(); top.size = new Size(0, 150);
    mainBlock(top, st, T, true, now);
    w.addSpacer(12);
    nextPanel(w, st, T, 6);
  } else {
    w.setPadding(16, 16, 16, 16);
    const row = w.addStack();
    const left = row.addStack(); left.layoutVertically();
    mainBlock(left, st, T, false, now);
    row.addSpacer(12);
    const right = nextPanel(row, st, T, 3);
    right.size = new Size(128, 0);
  }
  const change = st.now ? st.lesson.end : st.lesson.start;
  const max = new Date(now.getTime() + CHECK_EVERY_MIN * 60e3);
  w.refreshAfterDate = change < max ? change : max;
  return w;
}

// ================= НЕДЕЛЯ =================
function weekWidget(lessons, T, cls, family, now) {
  const w = new ListWidget();
  w.backgroundColor = CLEAR ? new Color("#000000", 0) : T.card;
  const bg = backgroundImage(family); if (bg) w.backgroundImage = bg;
  w.url = `https://${settings.school}/timetable/`;
  w.setPadding(14, 12, 14, 12);
  const wd = (now.getDay() + 6) % 7;
  const monday = addDays(now, wd >= 5 ? 7 - wd : -wd); // в выходные — следующая неделя
  const DN = { ru: ["ПН", "ВТ", "СР", "ЧТ", "ПТ"], et: ["E", "T", "K", "N", "R"], en: ["MON", "TUE", "WED", "THU", "FRI"] }[settings.lang] || ["ПН", "ВТ", "СР", "ЧТ", "ПТ"];
  txt(w, `${{ ru: "Неделя", et: "Nädal", en: "Week" }[settings.lang] || "Неделя"} · ${cls.name}`, 13, T.text, "heavy");
  w.addSpacer(8);
  const row = w.addStack();
  row.spacing = 4;
  const maxRows = family === "large" ? 10 : 5;
  for (let i = 0; i < 5; i++) {
    const date = ymd(addDays(monday, i));
    const isToday = date === ymd(now);
    const col = row.addStack();
    col.layoutVertically();
    col.setPadding(6, 5, 6, 4);
    col.cornerRadius = 10;
    col.size = new Size(0, 0);
    if (CLEAR) { if (isToday) { col.borderWidth = 1.5; col.borderColor = T.text; } }
    else col.backgroundColor = isToday ? T.accent : T.card2;
    const ink = isToday && !CLEAR ? T.onAccent : T.text;
    const dim = isToday && !CLEAR ? T.onAccent : T.muted;
    txt(col, `${DN[i]} ${addDays(monday, i).getDate()}`, 10, dim, "heavy");
    col.addSpacer(4);
    const day = lessons.filter((l) => l.date === date && !l.isBreak);
    if (!day.length) txt(col, "—", 10, dim, "medium");
    day.slice(0, maxRows).forEach((l) => {
      const t = col.addText(`${l.startText} ${l.subject.slice(0, 12)}`);
      t.font = l.changed ? Font.boldRoundedSystemFont(9.5) : Font.mediumRoundedSystemFont(9.5);
      t.textColor = l.changed && !isToday ? T.accent : ink;
      t.lineLimit = 1;
      t.minimumScaleFactor = 0.7;
    });
    if (day.length > maxRows) txt(col, `+${day.length - maxRows}`, 9, dim, "medium");
    col.addSpacer();
  }
  w.refreshAfterDate = new Date(now.getTime() + CHECK_EVERY_MIN * 60e3);
  return w;
}

// ================= УВЕДОМЛЕНИЯ О ЗАМЕНАХ =================
async function notifyChanges(base, cls, items) {
  if (!NOTIFY_CHANGES) return;
  const name = `seen_${KEY()}_${cls.id.replace(/\W/g, "_")}.json`;
  const seen = readJSON(name, null);
  const now = new Date();
  const horizon = [ymd(now), ymd(addDays(now, 1)), ymd(addDays(now, 2))];
  const ch = items.filter((it) => (it.changed || it.removed) && it.date >= ymd(now));
  const key = (it) => [it.date, it.uniperiod, it.subjectid, (it.groupnames || []).join("+"), it.removed ? "x" : "c", (it.classroomids || []).join("+")].join("|");
  writeJSON(name, ch.map(key));
  if (!seen) return;
  const fresh = ch.filter((it) => !seen.includes(key(it)) && horizon.includes(it.date));
  if (!fresh.length) return;
  const n = new Notification();
  n.title = `${S().notif} · ${cls.name}`;
  n.body = fresh.slice(0, 6).map((it) => `${dayLabel(it.date, now)}, ${hmText(it.starttime)}: ${subjectName(base.subjects[it.subjectid] || it.name || "Урок")}${it.removed ? " — " + S().removed : " — " + S().changed}`).join("\n");
  n.threadIdentifier = "uroki-changes";
  await n.schedule();
}

// ================= ЭКРАН БЛОКИРОВКИ =================
function lockWidget(st, family, now) {
  const w = new ListWidget();
  const l = st && st.lesson;
  if (family === "accessoryInline") {
    txt(w, l ? `${l.room ? l.room + " · " : ""}${l.subject} · ${st.now ? S().until + " " + l.endText : l.startText}` : S().empty, 12, Color.white(), "semibold");
  } else if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const c = w.addStack(); c.layoutVertically(); c.centerAlignContent();
    if (!l) txt(c, "—", 16, Color.white(), "heavy");
    else {
      txt(c, l.room || l.startText, 11, Color.white(), "heavy");
      const d = c.addDate(st.now ? l.end : l.start); d.applyTimerStyle();
      d.font = Font.semiboldRoundedSystemFont(10); d.textColor = Color.white(); d.centerAlignText();
    }
  } else {
    if (!l) { txt(w, S().empty, 13, Color.white(), "heavy"); return w; }
    txt(w, st.now ? `${S().now} ${l.endText}` : S().next, 10, Color.white(), "heavy");
    const r = w.addStack(); r.centerAlignContent();
    const im = r.addImage(iconImage(l.icon, Color.white(), 16)); im.imageSize = new Size(14, 14);
    r.addSpacer(4);
    txt(r, l.subject, 14, Color.white(), "heavy");
    const r2 = w.addStack(); r2.centerAlignContent();
    txt(r2, `${l.room ? S().room + " " + l.room + " · " : ""}${l.startText}–${l.endText}`, 11, Color.white(), "semibold");
    if (st.now) { r2.addSpacer(4); const d = r2.addDate(l.end); d.applyTimerStyle(); d.font = Font.semiboldRoundedSystemFont(11); d.textColor = Color.white(); }
  }
  if (l) w.refreshAfterDate = st.now ? l.end : l.start;
  return w;
}

// ================= НАПОМИНАНИЯ ПЕРЕД УРОКОМ =================
async function scheduleReminders(lessons, now) {
  const mins = Number(settings.remind || 0);
  let pending = [];
  try { pending = (await Notification.allPending()).filter((n) => n.threadIdentifier === "uroki-remind").map((n) => n.identifier); } catch (e) {}
  const want = [];
  if (mins > 0) {
    const horizon = new Date(now.getTime() + 36 * 3600e3);
    for (const l of lessons) {
      if (l.isBreak) continue;
      const at = new Date(l.start.getTime() - mins * 60e3);
      if (at <= now || l.start > horizon) continue;
      const id = `uroki-${l.date}-${l.startText}-${mins}`;
      want.push(id);
      if (pending.includes(id)) continue;
      const n = new Notification();
      n.identifier = id;
      n.threadIdentifier = "uroki-remind";
      n.title = `${S().remindIn} ${mins} ${S().minShort}: ${l.subject}`;
      n.body = [l.room && `${S().room} ${l.room}`, `${l.startText}–${l.endText}`, l.changed && S().changed].filter(Boolean).join(" · ");
      n.setTriggerDate(at);
      await n.schedule();
    }
  }
  const stale = pending.filter((id) => !want.includes(id));
  if (stale.length) { try { await Notification.removePending(stale); } catch (e) {} }
}

// ================= ЗАПУСК =================
async function render(family, force) {
  const T = theme();
  let base;
  try { base = await loadBase(false); } catch (e) { return messageWidget(T, family, S().noNet, S().noNetSub); }
  const want = PARAM.replace(/clear|прозрачн\S*|week|недел\S*|nädal\S*/gi, "").trim().toLowerCase().replace(/\s+/g, "");
  const cls = (want && base.classes.find((c) => c.name.toLowerCase().replace(/\s+/g, "") === want)) || base.classes.find((c) => c.id === settings.classId);
  if (!cls) return messageWidget(T, family, S().pickClass, S().pickClassSub);
  let cur;
  try { cur = await loadCurrent(cls, force); } catch (e) { return messageWidget(T, family, S().noNet, S().notLoaded); }
  if (!cur.offline) { try { await notifyChanges(base, cls, cur.items); } catch (e) {} }
  const now = new Date();
  const lessons = buildLessons(base, cls, cur.items);
  try { await scheduleReminders(lessons, now); } catch (e) {}
  const st = computeState(lessons, now);
  if (String(family).startsWith("accessory")) return lockWidget(st, family, now);
  if (WEEK && family !== "small") return weekWidget(lessons, T, cls, family, now);
  if (!st) return messageWidget(T, family, S().empty, `${cls.name} · ${S().emptySub}`);
  return buildWidget(st, T, family, now);
}

async function pick(title, message, options) {
  const a = new Alert();
  a.title = title;
  if (message) a.message = message;
  options.forEach((o) => a.addAction(o));
  a.addCancelAction(S().cancel);
  return a.presentSheet();
}

async function menu() {
  while (true) {
    const M = S().menu;
    const i = await pick("Уроki".replace("ki", "ки"), `${S().school}: ${settings.school}${settings.className ? "\n" + S().cls + ": " + settings.className : ""}`, [
      M[0], M[1], M[2], M[3], M[4], settings.clear ? M[6] : M[5], M[7], M[8], M[9], M[10], M[11],
      `${M[12]}: ${settings.remind ? settings.remind + " " + S().minShort : S().remindOff}`,
    ]);
    if (i < 0) return;
    try {
      if (i === 0) {
        const base = await loadBase(false);
        const j = await pick(S().cls, "", base.classes.map((c) => (c.id === settings.classId ? "✓ " : "") + c.name));
        if (j < 0) continue;
        settings.classId = base.classes[j].id;
        settings.className = base.classes[j].name;
        const divs = base.groups[settings.classId] || {};
        settings.groups[settings.classId] = settings.groups[settings.classId] || {};
        for (const d of Object.keys(divs)) {
          if (divs[d].names.length < 2) continue;
          const subj = [...new Set(divs[d].subjects.map(subjectName))].slice(0, 3).join(", ");
          const g = await pick(S().group, subj, [...divs[d].names, S().allGroups]);
          if (g >= 0 && g < divs[d].names.length) settings.groups[settings.classId][d] = divs[d].names[g];
          else if (g >= 0) delete settings.groups[settings.classId][d];
          if (divs[d].subjects.length > 1) {
            const sep = await pick(S().perSubj, subj, [S().no, S().yes]);
            settings.subjGroups = settings.subjGroups || {};
            const sg = (settings.subjGroups[settings.classId] = {});
            if (sep === 1) {
              for (const raw of divs[d].subjects) {
                const k = await pick(subjectName(raw), S().group, [...divs[d].names, S().sameAbove]);
                if (k >= 0 && k < divs[d].names.length) sg[raw] = divs[d].names[k];
              }
            }
          }
        }
        saveSettings();
      } else if (i === 1) {
        const a = new Alert();
        a.title = S().link;
        a.message = S().linkMsg;
        a.addTextField("https://…edupage.org/timetable/", "");
        a.addAction(S().open);
        a.addCancelAction(S().cancel);
        if ((await a.presentAlert()) < 0) continue;
        const p = parseEduLink(a.textFieldValue(0));
        if (!p) { const e = new Alert(); e.title = S().notLink; e.addAction("OK"); await e.present(); continue; }
        settings.school = p.host;
        settings.classId = p.classId || null;
        settings.className = "";
        saveSettings();
        await loadBase(true);
      } else if (i === 2) {
        const j = await pick(S().theme, "", PRESETS.map((p) => (p.id === settings.theme ? "✓ " : "") + p.name));
        if (j >= 0) { settings.theme = PRESETS[j].id; delete settings.customTheme; saveSettings(); }
      } else if (i === 3) {
        const img = await Photos.fromLibrary();
        fm.writeImage(P("photo.jpg"), img);
      } else if (i === 4) {
        if (fm.fileExists(P("photo.jpg"))) fm.remove(P("photo.jpg"));
      } else if (i === 5) {
        settings.clear = !settings.clear;
        saveSettings();
        const a = new Alert();
        a.title = settings.clear ? "Прозрачный стиль включён" : "Обычный стиль включён";
        a.message = settings.clear ? "Без заливок и фото — для прозрачного/тонированного экрана Домой. Перезапусти скрипт, чтобы предпросмотр был в новом стиле." : "Цвета темы и фото снова показываются.";
        a.addAction("OK"); await a.present();
      } else if (i >= 6 && i <= 8) {
        const fam = ["medium", "small", "large"][i - 6];
        const w = await render(fam, false);
        if (fam === "small") await w.presentSmall(); else if (fam === "large") await w.presentLarge(); else await w.presentMedium();
        return;
      } else if (i === 11) {
        const opts = [0, 3, 5, 10];
        const j = await pick(S().remindTitle, "", opts.map((m) => (m ? `${m} ${S().minShort}` : S().remindOff)));
        if (j >= 0) { settings.remind = opts[j]; saveSettings(); }
      } else if (i === 10) {
        const j = await pick("Язык / Keel / Language", "", ["Русский", "Eesti", "English"]);
        if (j >= 0) { settings.lang = ["ru", "et", "en"][j]; saveSettings(); }
      } else if (i === 9) {
        await loadBase(true);
        const base = await loadBase(false);
        const cls = base.classes.find((c) => c.id === settings.classId);
        if (cls) await loadCurrent(cls, true);
      }
    } catch (e) {
      const a = new Alert(); a.title = S().error; a.message = String(e); a.addAction("OK"); await a.present();
    }
  }
}

if (config.runsInApp) {
  await menu();
} else {
  Script.setWidget(await render(config.widgetFamily || "medium", false));
}
Script.complete();
