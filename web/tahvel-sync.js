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
    if (/_V$|VABAND|PÕHJUSEGA/.test(s)) return "excused";
    if (/_P$|PÕHJUSETA/.test(s)) return "unexcused";
    return /PUUD/.test(s) ? "absent" : "";
  };
  const out = { grades: [], absences: [], tasks: [] };
  const seen = new Set();
  const add = (list, rec) => {
    const k = list + JSON.stringify(rec);
    if (seen.has(k)) return;
    seen.add(k);
    out[list].push(rec);
  };
  const walk = (o, ctx, depth) => {
    if (!o || typeof o !== "object" || depth > 7) return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, ctx, depth + 1)); return; }
    const subj = subjOf(o, ctx);
    const g = o.grade || o.gradeCode || o.outcomeGrade;
    if (g && gradeOf(g)) {
      add("grades", { date: dateOf(o), subject: subj, grade: gradeOf(g), type: L(o.entryType) || o.entryTypeName || "", text: (o.nameEt || o.content || o.addInfo || "").slice(0, 160) });
    }
    const a = o.absence || o.absenceCode || (typeof o.code === "string" && /PUUDUMINE/.test(o.code) ? o.code : null);
    const k = absKind(a && (a.code || a));
    if (k) add("absences", { date: dateOf(o), subject: subj, kind: k, lessons: o.lessons || o.lessonNr || null });
    const task = o.taskContent || o.homework || o.homeworkContent || (o.entryType && /TOOLIIK_K|ylesan/i.test(JSON.stringify(o.entryType)) ? o.content : null);
    if (task && typeof task === "string") add("tasks", { date: String(o.homeworkDuedate || o.dueDate || o.deadline || o.taskDate || dateOf(o)).slice(0, 10), subject: subj, text: task.slice(0, 600) });
    for (const key of Object.keys(o)) {
      const v = o[key];
      if (v && typeof v === "object") walk(v, subj || ctx, depth + 1);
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

  async function run() {
    if (!student) {
      const u = await get("user");
      if (!u || !u.student) {
        send({ status: u && u.roleCode ? "not-student" : "login", fetched: Date.now() });
        return;
      }
      student = u.student;
    }
    const sid = encodeURIComponent(student);
    const tries = {
      lastResults: "journals/studentJournalLastResults?studentId=" + sid,
      absences: "journals/studentJournalAbsences?studentId=" + sid,
      tasks: "journals/studentJournalTasks?studentId=" + sid,
      studyResults: "journals/studentJournals?studentId=" + sid,
      vocationalResults: "students/" + sid + "/vocationalResults",
    };
    const got = {};
    await Promise.all(Object.entries(tries).map(async ([k, p]) => { got[k] = await get(p); }));
    out.grades = []; out.absences = []; out.tasks = []; seen.clear();
    const schema = {};
    for (const [k, v] of Object.entries(got)) {
      schema[tries[k].replace(/\d{3,}/g, "{id}")] = v && (v.__status || v.__error) ? v.__status || "error" : shape(v, 0);
      if (v && !v.__status && !v.__error) walk(v, "", 0);
    }
    for (const [u, v] of Object.entries(captured)) {
      schema["seen " + u.replace(/\d{3,}/g, "{id}").replace(/=[^&]*/g, "=")] = shape(v, 0);
      walk(v, "", 0);
    }
    const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    send({
      status: "ok", fetched: Date.now(),
      grades: out.grades.sort(byDate).slice(0, 300),
      absences: out.absences.sort(byDate).slice(0, 300),
      tasks: out.tasks.sort(byDate).slice(0, 200),
      schema,
    });
  }

  run();
  // после входа через HarID / Smart-ID сайт перезагружается — а если нет, проверяем ещё раз
  let n = 0;
  const iv = setInterval(() => { if (student || ++n > 40) clearInterval(iv); else run(); }, 4000);
})();
