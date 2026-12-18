// Общее ядро расписания: EduPage → уроки с заменами.
// Работает в браузере, в приложениях (Android / iOS WebView) и в Node (скрипт обновления данных).

export const DEFAULT_SCHOOL = "mreal.edupage.org";

// Любая ссылка на EduPage → { host, classId? }. Например:
// https://tech.edupage.org/timetable/  ·  https://mreal.edupage.org/timetable/view.php?class=-192
export function parseEduLink(input) {
  let s = String(input || "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (!/^[a-z0-9-]+\.edupage\.org$/.test(host)) return null;
  const q = u.searchParams;
  const hash = new URLSearchParams(u.hash.replace(/^#/, "").replace(/^[^?]*\?/, ""));
  const classId = q.get("class") || hash.get("class") || null;
  return { host, classId };
}
export const schoolUrl = (host) => "https://" + (host || DEFAULT_SCHOOL);

// ---------- даты ----------
export const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const atTime = (dateStr, hm) => {
  const [y, mo, da] = dateStr.split("-").map(Number);
  const [h, mi] = hm.split(":").map(Number);
  return new Date(y, mo - 1, da, h, mi, 0, 0);
};
export const hmText = (hm) => hm.replace(/^0(\d)/, "$1");
export const schoolYear = (d) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);
export const mondayOf = (d) => { const m = addDays(d, -((d.getDay() + 6) % 7)); m.setHours(0, 0, 0, 0); return m; };
export const DAY_FULL = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
export const DAY_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

// ---------- EduPage ----------
// post(path, args) должен вернуть поле r ответа EduPage.
export function makePost(transport, host = DEFAULT_SCHOOL) {
  return async (path, args) => {
    const text = await transport(schoolUrl(host) + path, JSON.stringify({ __args: args, __gsh: "00000000" }));
    const j = typeof text === "string" ? JSON.parse(text) : text;
    if (!j || !j.r) throw new Error("EduPage: пустой ответ");
    return j.r;
  };
}

export async function fetchBase(post, now = new Date()) {
  const viewer = await post("/timetable/server/ttviewer.js?__func=getTTViewerData", [null, schoolYear(now)]);
  const list = (viewer.regular && viewer.regular.timetables) || [];
  const today = ymd(now);
  const usable = list.filter((t) => t.datefrom <= today).sort((a, b) => (a.datefrom < b.datefrom ? 1 : -1));
  const ttNum = (usable[0] && usable[0].tt_num) || viewer.regular.default_num;
  const reg = await post("/timetable/server/regulartt.js?__func=regularttGetData", [null, String(ttNum)]);
  return compactBase(reg, ttNum, (usable[0] && usable[0].text) || "");
}

export function compactBase(reg, ttNum, ttName = "") {
  const T = {};
  for (const t of reg.dbiAccessorRes.tables) T[t.id] = t.data_rows || [];
  const base = { fetched: Date.now(), ttNum: String(ttNum), ttName, subjects: {}, rooms: {}, teachers: {}, classes: [], periods: {}, groups: {}, regular: {} };
  T.subjects.forEach((s) => (base.subjects[s.id] = s.name));
  T.classrooms.forEach((r) => (base.rooms[r.id] = r.short || r.name));
  (T.teachers || []).forEach((t) => {
    const full = [t.firstname, t.lastname].filter(Boolean).join(" ").trim();
    const n = full || t.short || t.name || "";
    if (n) base.teachers[t.id] = n;
  });
  T.periods.forEach((p) => (base.periods[p.period] = { name: p.name || p.period, start: p.starttime, end: p.endtime }));
  base.classes = T.classes.map((c) => {
    // у некоторых школ к названию дописана заметка: «M-IKT-26-1, 4.12 tunnid vastavalt tunniplaanile»
    const [name, ...note] = c.name.split(/,\s+/);
    const o = { id: c.id, name: name.trim() };
    if (note.length) o.note = note.join(", ").trim();
    return o;
  });

  const groupById = {};
  T.groups.forEach((g) => (groupById[g.id] = g));
  const used = {};
  T.lessons.forEach((l) => {
    (l.groupids || []).forEach((gid) => {
      const g = groupById[gid];
      if (!g || g.entireclass) return;
      const key = g.classid + ":" + g.ascttdivision;
      (used[key] = used[key] || new Set()).add(base.subjects[l.subjectid] || "");
    });
  });
  T.groups.forEach((g) => {
    if (g.entireclass) return;
    const key = g.classid + ":" + g.ascttdivision;
    if (!used[key]) return;
    const cls = (base.groups[g.classid] = base.groups[g.classid] || {});
    const div = (cls[g.ascttdivision] = cls[g.ascttdivision] || { names: [], subjects: [...used[key]] });
    div.names.push(g.name.trim());
  });

  // Обычное (постоянное) расписание: по классам, без замен
  const lessonById = {};
  T.lessons.forEach((l) => (lessonById[l.id] = l));
  const dayIndex = (days) => (days || "").indexOf("1");
  for (const card of T.cards) {
    const l = lessonById[card.lessonid];
    const d = dayIndex(card.days);
    if (!l || d < 0 || card.period === "" || card.period == null) continue;
    const gnames = (l.groupids || []).map((g) => groupById[g]).filter((g) => g && !g.entireclass).map((g) => g.name.trim());
    for (const cid of l.classids || []) {
      const myG = gnames.filter((n) => (l.groupids || []).some((gid) => groupById[gid] && groupById[gid].classid === cid && groupById[gid].name.trim() === n));
      (base.regular[cid] = base.regular[cid] || []).push({
        d, p: String(card.period), n: Number(l.durationperiods || 1), subj: l.subjectid, g: myG, rooms: card.classroomids || [],
        ...(l.teacherids && l.teacherids.length ? { t: l.teacherids } : {}),
      });
    }
  }
  return base;
}

// Обычное расписание класса в том же виде, что и текущее (на конкретную неделю), чтобы использовать buildLessons
export function regularItems(base, classId, monday) {
  const periodIds = Object.keys(base.periods);
  return (base.regular[classId] || []).map((r) => {
    const per = base.periods[r.p];
    if (!per || !per.start) return null;
    const lastIdx = periodIds.indexOf(r.p) + Math.max(1, r.n) - 1;
    const last = base.periods[periodIds[lastIdx]] || per;
    return { date: ymd(addDays(monday, r.d)), p: r.p, s: per.start, e: last.end, subj: r.subj, cls: [classId], g: r.g, rooms: r.rooms, t: r.t };
  }).filter(Boolean);
}

export async function fetchCurrent(post, classId, now = new Date()) {
  const monday = mondayOf(now);
  const r = await post("/timetable/server/currenttt.js?__func=curentttGetData", [null, {
    year: schoolYear(now),
    datefrom: ymd(monday),
    dateto: ymd(addDays(monday, 13)),
    table: "classes",
    id: classId,
    showColors: true,
    showIgroupsInClasses: false,
    showOrig: true,
    log_module: "CurrentTTView",
  }]);
  // оставляем только нужные поля, чтобы файлы были маленькими
  const items = (r.ttitems || []).map((it) => {
    const o = {
      date: it.date, p: it.uniperiod, s: it.starttime, e: it.endtime,
      subj: it.subjectid, cls: it.classids, g: it.groupnames, rooms: it.classroomids,
    };
    if (it.name) o.name = it.name;
    if (it.teacherids && it.teacherids.length) o.t = it.teacherids;
    if (it.changed) o.ch = 1;
    if (it.removed) o.rm = 1;
    return o;
  });
  return { fetched: Date.now(), items };
}

// ---------- перевод и иконки ----------
export const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function makeDict(dict, icons) {
  const subjectName = (raw, lang) => {
    const table = lang === "ru" ? dict.ru : lang === "en" ? dict.en : null;
    if (!table) return raw;
    const p = plain(raw);
    for (const [k, v] of table) if (p.includes(k)) return v;
    return raw;
  };
  const iconFor = (name) => {
    const s = plain(name);
    for (const [k, i] of icons.map) if (s.includes(plain(k))) return i;
    return "book";
  };
  const iconPath = (id) => icons.icons[id] || icons.icons.book;
  const groupName = (raw, lang) => {
    if (lang !== "ru") return raw;
    return raw
      .replace(/t[üu]drukud/i, "девочки")
      .replace(/poisid/i, "мальчики")
      .replace(/r[üu]hm/i, "группа")
      .replace(/\bgr\b\.?/i, "гр.");
  };
  return { subjectName, iconFor, iconPath, groupName };
}

// ---------- уроки ----------
export const DEFAULT_OPTIONS = { lang: "ru", showBreaks: true, hide: ["uussisserändaja"] };

function divisionOf(base, classId, gname) {
  const divs = (base.groups && base.groups[classId]) || {};
  for (const d of Object.keys(divs)) if (divs[d].names.includes(gname)) return d;
  return null;
}

// Доп. эстонский для новоприбывших часто называется просто «Eesti keel», но стоит сразу у многих классов и без групп
export function isNewcomerEstonian(raw, groups, classes) {
  const p = plain(raw);
  if (p.includes("uussisserandaja")) return true;
  const g = (groups || []).filter((x) => (x || "").trim());
  return /^eesti k/.test(p) && !g.length && (classes || []).length >= 3;
}
// Предмет без номера группы в названии: «Võõrkeel tasemel B2 grupp 2» → «Võõrkeel tasemel B2»
export const subjKey = (raw) => String(raw || "").replace(/(^|[\s,.:-]+)(grupp|rühm|ruhm|group|gr\.?|гр\.?|группа)\s*\d+\s*$/i, "").replace(/\s+\d+\s*$/, "").trim() || String(raw || "");

/**
 * Предметы класса, где есть что выбрать: группы (Grupp 1, Grupp 2…) или варианты названия (… grupp 1, … grupp 2).
 * [{ key, raws, options: [{ v, raw? }] }]
 */
export function subjectChoices(base, classId, items) {
  const by = {};
  for (const it of items || []) {
    if (it.cls && !it.cls.includes(classId)) continue;
    const raw = it.name || base.subjects[it.subj] || "";
    if (!raw || /vahetund|soogi/.test(plain(raw))) continue;
    const k = subjKey(raw);
    const x = (by[k] = by[k] || { key: k, raws: new Set(), groups: new Set() });
    x.raws.add(raw);
    (it.g || []).map((g) => (g || "").trim()).filter(Boolean).forEach((g) => x.groups.add(g));
  }
  const coll = new Intl.Collator("et", { numeric: true });
  return Object.values(by).map((x) => {
    const raws = [...x.raws].sort(coll.compare), groups = [...x.groups].sort(coll.compare);
    const options = groups.length > 1 ? groups.map((v) => ({ v })) : raws.length > 1 ? raws.map((r) => ({ v: "raw:" + r, raw: r })) : [];
    return { key: x.key, raws, groups, options };
  }).sort((a, b) => coll.compare(a.key, b.key));
}

// Урок, скрытый вручную: день недели + номер урока + предмет (каждую неделю)
export const slotKey = (date, p, raw) => `${new Date(date + "T12:00:00").getDay()}|${p}|${raw}`;

// settings: { classId, groups: { [classId]: { [division]: groupName } }, lang, showBreaks, hide }
// Возвращает слоты (уроки), объединённые по времени. Отменённые возвращаются с removed: true.
export function buildLessons(base, classId, settings, items, dictFns) {
  const opt = { ...DEFAULT_OPTIONS, ...settings };
  const myGroups = (settings.groups && settings.groups[classId]) || {};
  const subjGroups = (settings.subjGroups && settings.subjGroups[classId]) || {};
  // выбор «предмет → группа» из списка «Мои группы»: важнее старых настроек
  const pick = (settings.subjPick && settings.subjPick[classId]) || {};
  const hasPick = Object.keys(pick).length > 0;
  const hide = (opt.hide || []).map(plain);
  const hiddenSlots = new Set((settings.hidden && settings.hidden[classId]) || []);
  const slots = {};
  for (const it of items) {
    if (it.cls && !it.cls.includes(classId)) continue;
    const raw = it.name || base.subjects[it.subj] || "Урок";
    if (hide.some((h) => h && plain(raw).includes(h))) continue;
    if (hide.length && isNewcomerEstonian(raw, it.g, it.cls)) continue;
    if (hiddenSlots.size && hiddenSlots.has(slotKey(it.date, it.p, raw))) continue;
    const name = dictFns.subjectName(raw, opt.lang);
    const isBreak = /vahetund|soogi/.test(plain(raw));
    if (isBreak && !opt.showBreaks) continue;

    const gnames = (it.g || []).map((g) => (g || "").trim()).filter(Boolean);
    const pk = hasPick ? pick[subjKey(raw)] : null;
    if (pk) {
      if (pk === "*") { /* все группы */ }
      else if (pk.startsWith("raw:")) { if (raw !== pk.slice(4)) continue; }
      else if (gnames.length && !gnames.includes(pk)) continue;
    } else if (gnames.length) {
      const ok = gnames.some((g) => {
        const d = divisionOf(base, classId, g);
        if (d === null) return true;
        const mine = subjGroups[raw] || myGroups[d];
        return !mine || mine === g;
      });
      if (!ok) continue;
    }
    if (!it.s || !it.e || !it.date) continue;

    const key = it.date + " " + it.s + (it.rm ? " x" : "");
    const rooms = (it.rooms || []).map((r) => base.rooms[r]).filter(Boolean);
    const per = base.periods[it.p];
    const s = (slots[key] = slots[key] || {
      date: it.date, startText: hmText(it.s), endText: hmText(it.e),
      start: atTime(it.date, it.s), end: atTime(it.date, it.e),
      period: per ? per.name : it.p,
      subjects: [], rooms: [], groups: [], teachers: [], changed: false, removed: !!it.rm, isBreak, hideKey: slotKey(it.date, it.p, raw),
    });
    if (atTime(it.date, it.e) > s.end) { s.end = atTime(it.date, it.e); s.endText = hmText(it.e); }
    if (!s.subjects.includes(name)) s.subjects.push(name);
    rooms.forEach((r) => !s.rooms.includes(r) && s.rooms.push(r));
    (it.t || []).map((t) => (base.teachers || {})[t]).filter(Boolean).forEach((t) => !s.teachers.includes(t) && s.teachers.push(t));
    gnames.map((g) => dictFns.groupName(g, opt.lang)).forEach((g) => !s.groups.includes(g) && s.groups.push(g));
    if (it.ch) s.changed = true;
    s.isBreak = s.isBreak && isBreak;
  }
  // отменённый урок, на месте которого стоит замена, не показываем отдельно
  const active = Object.values(slots).filter((s) => !s.removed);
  const out = Object.values(slots).filter((s) => !s.removed || !active.some((a) => a.date === s.date && a.start < s.end && a.end > s.start));
  return out
    .map((s) => ({ ...s, subject: s.subjects.join(" / "), room: s.rooms.join(", "), teacher: s.teachers.join(", "), icon: dictFns.iconFor(s.subjects[0]) }))
    .sort((a, b) => a.start - b.start || a.removed - b.removed);
}

export function computeState(lessons, now) {
  const act = lessons.filter((l) => !l.removed);
  for (const l of act) {
    if (l.end <= now) continue;
    const day = act.filter((x) => x.date === l.date);
    const idx = day.indexOf(l);
    return { mode: l.start <= now ? "now" : "next", lesson: l, index: idx, lessons: day, rest: day.slice(idx + 1) };
  }
  return null;
}

export function dayLabel(dateStr, now) {
  const a = new Date(now); a.setHours(0, 0, 0, 0);
  const b = atTime(dateStr, "00:00");
  const diff = Math.round((b - a) / 86400e3);
  if (diff === 0) return "Сегодня";
  if (diff === 1) return "Завтра";
  return DAY_FULL[b.getDay()];
}

// Ключи замен, чтобы находить новые
export const changeKey = (it) => [it.date, it.p, it.subj, (it.g || []).join("+"), it.rm ? "x" : "c", (it.rooms || []).join("+")].join("|");
