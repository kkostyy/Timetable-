// Выполняется ВНУТРИ окна tahvel.edu.ee (Android WebView / iPhone WKWebView) после входа ученика.
// Берёт оценки, пропуски/опоздания и задания тем же способом, что и сам сайт Tahvel,
// и передаёт их приложению на этом же телефоне. Пароль и вход приложению не видны, никуда не отправляются.
(function () {
  if (location.hostname !== "tahvel.edu.ee" || window.__urokiTahvel) return;
  window.__urokiTahvel = true;

  const send = (obj) => {
    const json = JSON.stringify(obj);
    try { if (window.UrokiTahvel) return window.UrokiTahvel.save(json); } catch (e) {}
    try { window.webkit.messageHandlers.tahvel.postMessage(json); } catch (e) {}
  };

  // Что загружает сам сайт (страницы «Päevik», «Õppetulemused» и т. п.) — тоже запоминаем
  const captured = {};
  const interesting = /hois_back\/.*(journal|absence|result|task|homework|grade|study)/i;
  const remember = (url, text) => {
    try {
      if (!interesting.test(url) || text.length > 3e6) return;
      captured[url.replace(/^https?:\/\/[^/]+/, "")] = JSON.parse(text);
      schedule();
    } catch (e) {}
  };
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", () => { try { if (this.status === 200 && typeof this.responseText === "string") remember(String(this.__u), this.responseText); } catch (e) {} });
    return XS.apply(this, arguments);
  };

  const headers = () => {
    const h = { Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" };
    const x = (document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/) || [])[1];
    if (x) h["X-XSRF-TOKEN"] = decodeURIComponent(x);
    return h;
  };
  const get = async (p) => {
    try {
      const r = await fetch("/hois_back/" + p, { credentials: "include", headers: headers() });
      if (!r.ok) return { __status: r.status };
      return await r.json();
    } catch (e) { return { __error: String(e) }; }
  };

  // ---------- разбор: ищем записи по смыслу полей, а не по точному адресу ----------
  const L = (v) => (v && typeof v === "object" ? v.nameEt || v.nameEn || v.nameRu || v.name || v.value || "" : v || "");
  const dateOf = (o) => String(o.entryDate || o.date || o.gradeInserted || o.lessonDate || o.inserted || o.changed || o.dueDate || o.deadline || "").slice(0, 10);
  const subjOf = (o, ctx) => L(o.journal) || o.journalName || L(o.subject) || o.subjectName || L(o.curriculumModule) || o.journalNameEt || ctx || "";
  const gradeOf = (g) => {
    const c = typeof g === "string" ? g : g && (g.code || g.value || g.nameEt);
    if (!c) return "";
    const s = String(c);
    return s.includes("_") ? s.split("_").pop() : s;
  };
  const absKind = (c) => {
    const s = String(c || "").toUpperCase();
    if (!s) return "";
    if (/_H$|HILINE/.test(s)) return "late";
    if (/_V$|_PR$|VABAND|PÕHJUSEGA/.test(s)) return "excused";
    if (/_P$|PÕHJUSETA/.test(s)) return "unexcused";
    return /PUUD/.test(s) ? "absent" : "";
  };
  const out = { grades: [], absences: [], tasks: [], lessons: [] };
  const seen = new Set();
  // Одна и та же запись приходит из нескольких адресов — сравниваем по сути, а не по всем полям
  const keyOf = {
    grades: (r) => (r.eid ? "e" + r.eid + "|" + r.grade + "|" + r.src : [r.date, r.subject, r.grade].join("|")),
    absences: (r) => [r.date, r.subject, r.kind, r.nr || ""].join("|"),
    lessons: (r) => [r.date, r.subject, r.nr || ""].join("|"),
    tasks: (r) => [r.date, r.subject, r.text].join("|"),
  };
  let kept = {};
  let inJournal = false;
  let forced = ""; // в журнале предмета все записи — этого предмета
  const add = (list, rec) => {
    let k = list + keyOf[list](rec);
    // пропуск: в одном ответе есть номер урока, в другом нет — это одна запись; разные номера — разные уроки
    if (list === "absences" || list === "lessons") {
      const base = list + [rec.date, rec.subject, rec.kind || ""].join("|");
      const prev = kept[base];
      if (!prev || !prev.nr || !rec.nr || prev.nr === rec.nr) k = base;
      else k = base + "#" + rec.nr;
    }
    if (seen.has(k)) {
      const old = kept[k];
      if (old && rec.text && (!old.text || rec.text.length > old.text.length)) old.text = rec.text;
      if (old && !old.type && rec.type) old.type = rec.type;
      if (old && rec.lessons > (old.lessons || 0)) old.lessons = rec.lessons;
      if (old && rec.n > (old.n || 0)) old.n = rec.n;
      return;
    }
    seen.add(k);
    kept[k] = rec;
    out[list].push(rec);
  };
  const LEAF = new Set(["grade", "gradeCode", "outcomeGrade", "absence", "absenceCode", "entryType", "journal", "subject", "curriculumModule"]);
  // тип записи журнала: код Tahvel → понятное название (неизвестные коды не показываем)
  const TYPES = { T: "Tund", H: "Hindamine", I: "Iseseisev töö", E: "Eksam", L: "Lõpptulemus", R: "Perioodi hinne", P: "Praktiline töö", K: "Kontrolltöö", O: "Õpiväljund" };
  const typeName = (o) => {
    const e = o.entryType;
    const code = typeof e === "string" ? e : e && e.code;
    const nm = (e && typeof e === "object" && (e.nameEt || e.name)) || o.entryTypeName || "";
    if (nm && !/^[A-Z_]+$/.test(nm)) return String(nm);
    const m = /_([A-Z]+)$/.exec(code || "");
    return m && TYPES[m[1]] ? TYPES[m[1]] : "";
  };
  // eid — номер записи журнала: у одной записи одна оценка (последняя, после исправления)
  const walk = (o, ctx, depth, eid) => {
    if (!o || typeof o !== "object" || depth > 7) return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, ctx, depth + 1, eid)); return; }
    eid = o.entryId || o.journalEntryId || (o.entryType && o.id) || eid || null;
    let subj = forced || subjOf(o, ctx);
    const g = o.grade || o.gradeCode || o.outcomeGrade;
    if (g && gradeOf(g)) {
      // в «последних результатах» название журнала (предмета) лежит прямо в nameEt
      const str = (x) => (typeof x === "string" ? x : "");
      let text = [str(o.entryNameEt), str(o.content) || str(o.addInfo)].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(" — ").slice(0, 200);
      if (!subj && o.nameEt) subj = o.nameEt; else if (o.nameEt && o.nameEt !== subj && !text) text = String(o.nameEt).slice(0, 160);
      add("grades", { date: dateOf(o), subject: subj, grade: gradeOf(g), type: typeName(o), text, eid: eid ? String(eid) : null, ins: String(o.gradeInserted || o.changed || o.inserted || ""), src: inJournal ? 1 : 0 });
    }
    const a = o.absence || o.absenceCode || (typeof o.code === "string" && /PUUDUMINE/.test(o.code) ? o.code : null);
    const k = absKind(a && (a.code || a));
    if (k) add("absences", { date: dateOf(o), subject: subj, kind: k, lessons: Number(o.lessons) || 1, nr: o.lessonNrStart || o.startLessonNr || o.lessonNr || null });
    // урок в журнале (запись типа «tund», SISSEKANNE_T) — для процента пропусков
    const et = o.entryType && (o.entryType.code || o.entryType);
    if (inJournal && typeof et === "string" && /_T$/.test(et) && dateOf(o)) add("lessons", { date: dateOf(o), subject: subj, n: Number(o.lessons) || 1, nr: o.startLessonNr || null });
    const task = o.taskContent || o.homework || o.homeworkContent || (o.entryType && /TOOLIIK_K|ylesan/i.test(JSON.stringify(o.entryType)) ? o.content : null);
    if (task && typeof task === "string") add("tasks", { date: String(o.homeworkDuedate || o.dueDate || o.deadline || o.taskDate || dateOf(o)).slice(0, 10), subject: subj, text: task.slice(0, 600) });
    for (const key of Object.keys(o)) {
      const v = o[key];
      // код оценки/пропуска уже учтён выше — не считать его ещё раз (но вложенные списки внутри смотрим)
      if (LEAF.has(key) && v && typeof v === "object" && !Object.values(v).some((x) => x && typeof x === "object")) continue;
      if (/^(old|previous)|histor|archiv/i.test(key)) continue; // старые (исправленные) оценки не нужны
      if (v && typeof v === "object") walk(v, subj || ctx, depth + 1, eid);
    }
  };
  // Только структура ответа (имена полей), без значений — для диагностики
  const shape = (o, d) => {
    if (Array.isArray(o)) return o.length ? [shape(o[0], d + 1)] : [];
    if (o && typeof o === "object") {
      if (d > 3) return "{…}";
      const r = {};
      for (const k of Object.keys(o).slice(0, 40)) r[k] = shape(o[k], d + 1);
      return r;
    }
    return typeof o;
  };

  let timer = 0;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(run, 1200); };
  let student = null;
  let busy = false;

  // Начало учебного года: 1 сентября (с августа считаем уже новый год)
  const now = new Date();
  const yStart = (now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1) + "-09-01";
  const today = now.toISOString().slice(0, 10);
  const range = "&from=" + yStart + "&thru=" + today;

  // Все страницы ответа: Tahvel отдаёт списки страницами (content / totalPages)
  async function getAll(p) {
    const sep = p.includes("?") ? "&" : "?";
    let first = await get(p + sep + "size=500&page=0" + range);
    let withRange = true;
    if (first && (first.__status || first.__error)) { first = await get(p + sep + "size=500&page=0"); withRange = false; }
    if (first && (first.__status || first.__error)) first = await get(p);
    const pages = [first];
    const total = first && !first.__status && Number(first.totalPages);
    for (let i = 1; total && i < Math.min(total, 40); i++) {
      const r = await get(p + sep + "size=500&page=" + i + (withRange ? range : ""));
      if (!r || r.__status || r.__error) break;
      pages.push(r);
    }
    return pages.length === 1 ? first : pages;
  }

  // id всех журналов (предметов) ученика — чтобы взять оценки за весь год, а не только последние
  // название журнала в элементе списка: первое непустое поле с «name» в имени (кроме кодов)
  const nameOf = (o) => {
    for (const k of ["nameEt", "journalName", "journalNameEt", "name", "subjectNameEt", "subjectName", "nameEn"]) { const v = L(o[k]); if (v && typeof v === "string") return v; }
    for (const [k, v] of Object.entries(o)) if (/name/i.test(k) && !/code|teacher|user|person/i.test(k)) { const t = L(v); if (t && typeof t === "string" && !/^[A-Z_]+$/.test(t)) return t; }
    return "";
  };
  // byName: в списке журналов (studentJournals) у журнала просто id + название; в остальных ответах верим только journalId / journal.id
  const journalIds = (o, acc, d, byName) => {
    if (!o || typeof o !== "object" || d > 5) return acc;
    if (Array.isArray(o)) { o.forEach((x) => journalIds(x, acc, d + 1, byName)); return acc; }
    // в списке журналов каждый элемент (верхнего уровня) — журнал, даже если поле названия называется иначе
    const id = o.journalId || (o.journal && typeof o.journal === "object" && o.journal.id) || (byName && o.id && (d <= 3 || nameOf(o)) ? o.id : null);
    if (id && /^\d+$/.test(String(id))) {
      acc.add(String(id));
      const nm = byName ? nameOf(o) : o.journalName || (o.journal && L(o.journal));
      if (nm && !jName[String(id)]) jName[String(id)] = String(nm);
    }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === "object" && k !== "journal") journalIds(v, acc, d + 1, byName);
    return acc;
  };
  const jName = {}; // id журнала → название предмета
  const jOf = {};   // ключ ответа → id журнала
  let journalPath = null; // номер адреса журнала, который ответил, — дальше берём только его
  const journalTries = (j, sid) => [
    "journals/studentJournal?studentId=" + sid + "&journalId=" + j,
    "journals/" + j + "/studentJournal?studentId=" + sid,
    "journals/" + j + "/journalStudent?studentId=" + sid,
    "journals/" + j + "/journalEntriesByStudent?studentId=" + sid,
    "journals/studentJournal/" + j + "?studentId=" + sid,
    "journals/" + j + "/student/" + sid,
    "journals/" + j + "/studentEntries?studentId=" + sid,
    "journals/" + j + "?studentId=" + sid,
  ];

  async function run() {
    if (busy) return schedule();
    busy = true;
    try { await runOnce(); } finally { busy = false; }
  }

  async function runOnce() {
    if (!student) {
      const u = await get("user");
      if (!u || !u.student) {
        send({ status: u && u.roleCode ? "not-student" : "login", fetched: Date.now() });
        return;
      }
      student = u.student;
    }
    const sid = encodeURIComponent(student);
    // номер текущего учебного года: без него список журналов отвечает 412
    let year = null;
    const sy = await get("school/studyYear/current-or-next-dto");
    if (sy && sy.id) year = sy.id;
    if (!year) { const tk = await get("journals/studentJournalTasks?studentId=" + sid); if (tk && tk.studyYearId) year = tk.studyYearId; }
    const yq = year ? "&studyYearId=" + encodeURIComponent(year) : "";
    const tries = {
      lastResults: "journals/studentJournalLastResults?studentId=" + sid,
      lastNegative: "journals/studentJournalLastNegativeResults?studentId=" + sid,
      absences: "journals/studentJournalAbsences?studentId=" + sid + yq,
      tasks: "journals/studentJournalTasks?studentId=" + sid,
      studyResults: "journals/studentJournals?studentId=" + sid + yq,
      vocationalResults: "students/" + sid + "/vocationalResults",
    };
    const got = {};
    await Promise.all(Object.entries(tries).map(async ([k, p]) => { got[k] = await getAll(p); }));
    if (yq && got.absences && got.absences.__status) got.absences = await getAll("journals/studentJournalAbsences?studentId=" + sid);
    // журналы по предметам: каждый целиком (все оценки, пропуски и уроки за год)
    const idSet = new Set();
    journalIds(got.studyResults, idSet, 0, true);
    for (const v of Object.values(got)) journalIds(v, idSet, 0, false);
    for (const v of Object.values(captured)) journalIds(v, idSet, 0, false);
    const ids = [...idSet].slice(0, 60);
    let ji = 0;
    const keep = (r, path, j) => { got["journal" + ++ji] = r; tries["journal" + ji] = path; jOf["journal" + ji] = j; };
    const ok = (r) => r && !r.__status && !r.__error;
    // какой адрес журнала отвечает — узнаём на первом предмете
    if (journalPath === null && ids.length) {
      // пробуем адреса на первых трёх журналах (вдруг первый id оказался не журналом)
      for (const j of ids.slice(0, 3)) {
        const all = journalTries(j, sid);
        for (let i = 0; i < all.length && journalPath === null; i++) {
          const r = await get(all[i]);
          if (ok(r) && JSON.stringify(r).length > 30) { journalPath = i; keep(r, all[i], j); }
        }
        if (journalPath !== null) { ids.splice(ids.indexOf(j), 1); ids.unshift(j); break; }
      }
    } else if (ids.length) {
      const p0 = journalTries(ids[0], sid)[journalPath], r = await get(p0);
      if (ok(r)) keep(r, p0, ids[0]);
    }
    // остальные — по 6 одновременно
    for (let i = 1; journalPath !== null && i < ids.length; i += 6) {
      await Promise.all(ids.slice(i, i + 6).map(async (j) => {
        const path = journalTries(j, sid)[journalPath], r = await get(path);
        if (ok(r)) keep(r, path, j);
      }));
    }
    out.grades = []; out.absences = []; out.tasks = []; out.lessons = []; seen.clear(); kept = {};
    const schema = {};
    // номер записи → предмет (из последних оценок, пропусков, заданий); по нему узнаём предмет журнала
    const entrySubj = {};
    const scanE = (o, d) => {
      if (!o || typeof o !== "object" || d > 6) return;
      if (Array.isArray(o)) return o.forEach((x) => scanE(x, d + 1));
      const sj = o.journalName || L(o.journal) || (o.entryId && o.nameEt && (o.grade || o.entryNameEt !== undefined) ? o.nameEt : "");
      if (o.entryId && sj) entrySubj[String(o.entryId)] = String(sj);
      for (const v of Object.values(o)) if (v && typeof v === "object") scanE(v, d + 1);
    };
    for (const [k, v] of Object.entries(got)) if (!/^journal\d/.test(k)) scanE(v, 0);
    for (const v of Object.values(captured)) scanE(v, 0);
    const findSubj = (o, d) => {
      if (!o || typeof o !== "object" || d > 7) return "";
      if (Array.isArray(o)) { for (const x of o) { const r = findSubj(x, d + 1); if (r) return r; } return ""; }
      for (const key of ["entryId", "journalEntryId", "id"]) if (o[key] && entrySubj[String(o[key])]) return entrySubj[String(o[key])];
      for (const v of Object.values(o)) if (v && typeof v === "object") { const r = findSubj(v, d + 1); if (r) return r; }
      return "";
    };
    for (const k of Object.keys(got)) if (/^journal\d/.test(k) && !jName[jOf[k]]) { const nm = findSubj(got[k], 0); if (nm) jName[jOf[k]] = nm; }
    for (const [k, v] of Object.entries(got)) {
      schema[(tries[k] || k).replace(/\d{3,}/g, "{id}")] = v && (v.__status || v.__error) ? v.__status || "error" : shape(v, 0);
      inJournal = /^journal\d/.test(k); // число уроков — только из журналов предметов
      forced = inJournal ? jName[jOf[k]] || "" : "";
      if (v && !v.__status && !v.__error) walk(v, forced, 0);
    }
    inJournal = false; forced = "";
    for (const [u, v] of Object.entries(captured)) {
      schema["seen " + u.replace(/\d{3,}/g, "{id}").replace(/=[^&]*/g, "=")] = shape(v, 0);
      walk(v, "", 0);
    }
    // исправленные оценки: у записи журнала оставляем только последнюю выставленную
    const byE = {};
    const rest = [];
    for (const g of out.grades) {
      if (!g.eid) { rest.push(g); continue; }
      const o = byE[g.eid];
      if (!o) { byE[g.eid] = g; continue; }
      const newer = g.ins && o.ins ? g.ins > o.ins : g.src > o.src; // по времени выставления, иначе — журнал предмета
      const win = newer ? g : o, lose = newer ? o : g;
      if (!win.subject) win.subject = lose.subject;
      if (!win.text || (lose.text && lose.text.length > win.text.length)) win.text = lose.text;
      if (!win.type) win.type = lose.type;
      byE[g.eid] = win;
    }
    out.grades = rest.concat(Object.values(byE)).map(({ src, ...g }) => g);
    const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    const thisYear = (x) => !x.date || x.date >= yStart; // весь текущий учебный год
    send({
      status: "ok", fetched: Date.now(), yearStart: yStart,
      grades: out.grades.filter(thisYear).sort(byDate).slice(0, 3000),
      absences: out.absences.filter(thisYear).sort(byDate).slice(0, 3000),
      tasks: out.tasks.sort(byDate).slice(0, 400),
      lessons: out.lessons.filter((x) => x.date >= yStart && x.date <= today).length
        ? out.lessons.filter((x) => x.date >= yStart && x.date <= today).reduce((a, x) => a + x.n, 0) : 0,
      lessonDays: out.lessons.filter((x) => x.date >= yStart && x.date <= today).reduce((m, x) => { m[x.date] = (m[x.date] || 0) + x.n; return m; }, {}),
      schema, journals: { year: !!year, ids: ids.length, path: journalPath, got: ji, named: Object.keys(jOf).filter((k) => jName[jOf[k]]).length },
    });
  }

  run();
  // после входа через HarID / Smart-ID сайт перезагружается — а если нет, проверяем ещё раз
  let n = 0;
  const iv = setInterval(() => { if (student || ++n > 40) clearInterval(iv); else run(); }, 4000);
})();
