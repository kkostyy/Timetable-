// Конструктор виджета: превью в настройках. Повторяет android WidgetArt.kt и iOS UrokiWidget.swift.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const WIDGET_DEFAULT = { style: "clean", tl: "lesson", tr: "ring", table: "next" };
export const W_STYLES = [["clean", "Чистый"], ["glass", "Стекло"], ["gradient", "Градиент"], ["board", "Табло"], ["light", "Светлый"], ["ocean", "Океан"], ["mint", "Мята"], ["neon", "Неон"], ["sunset", "Закат"], ["paper", "Бумага"], ["purr", "Purr"]];
export const W_TOPS = [["lesson", "Текущий урок"], ["ring", "Кольцо «осталось»"], ["countdown", "До звонка"], ["none", "Пусто"]];
export const W_TABLES = [["next", "Следующие уроки"], ["days", "Сегодня | Завтра"], ["stats", "Показатели"], ["bells", "Звонки"], ["none", "Без таблицы"]];

export function widgetCfg(settings) {
  const w = settings.widget || {};
  const pick = (k, list) => (list.some(([v]) => v === w[k]) ? w[k] : WIDGET_DEFAULT[k]);
  return { style: pick("style", W_STYLES), tl: pick("tl", W_TOPS), tr: pick("tr", W_TOPS), table: pick("table", W_TABLES) };
}

// Пример, когда расписания ещё нет (и для картинок вариантов)
export function sampleCtx(now = new Date()) {
  const d = new Date(now); d.setSeconds(0, 0);
  const at = (h, m, dd = 0) => { const x = new Date(d); x.setDate(x.getDate() + dd); x.setHours(h, m, 0, 0); return x; };
  const L = (p, s, e, subject, room, extra = {}, dd = 0) => ({
    period: String(p), start: at(...s, dd), end: at(...e, dd), startText: `${s[0]}:${String(s[1]).padStart(2, "0")}`,
    endText: `${e[0]}:${String(e[1]).padStart(2, "0")}`, subject, room, changed: false, isBreak: false, ...extra,
  });
  const nowL = L(2, [d.getHours(), 0], [d.getHours() + 1, 30], "Andmebaasisüsteemid", "B-105");
  nowL.start = new Date(+d - 62 * 60e3); nowL.end = new Date(+d + 28 * 60e3);
  const hm = (x) => `${x.getHours()}:${String(x.getMinutes()).padStart(2, "0")}`;
  nowL.startText = hm(nowL.start); nowL.endText = hm(nowL.end);
  const after = (min, dur) => { const s = new Date(+nowL.end + min * 60e3); return [s, new Date(+s + dur * 60e3)]; };
  const mk = (p, [s, e], subject, room, extra) => ({ period: String(p), start: s, end: e, startText: hm(s), endText: hm(e), subject, room, changed: false, isBreak: false, ...extra });
  const prev = mk(1, [new Date(+nowL.start - 100 * 60e3), new Date(+nowL.start - 10 * 60e3)], "Programmeerimine II", "A-214");
  const n3 = mk(3, after(30, 90), "Geograafia", "C-302", { changed: true });
  const n4 = mk(4, after(130, 90), "Kehakultuur", "Спортзал");
  const day = [prev, nowL, n3, n4];
  const tom = [L(1, [8, 30], [10, 0], "Programmeerimine II", "A-214", {}, 1), L(2, [10, 10], [11, 40], "Andmebaasisüsteemid", "B-105", {}, 1), L(3, [12, 10], [13, 40], "Geograafia", "C-302", {}, 1)];
  return { dayLabel: () => "Сегодня", st: { mode: "now", lesson: nowL, index: 1, lessons: day, rest: [n3, n4] }, nextDay: tom, nextDayLabel: "Завтра", now: d, stats: { avg: "3,76", miss: "2,4 %", missSub: "10 из 412" },
    bells: [["8:30", "9:15"], ["9:15", "10:00"], ["10:15", "11:00"], ["11:00", "11:45"], ["12:00", "12:45"], ["12:45", "13:30"], ["13:45", "14:30"], ["14:30", "15:15"], ["15:30", "16:15"], ["16:15", "17:00"]].map(([a, b], i) => ({ name: String(i + 1), s: a, e: b })) };
}

const minsTo = (t, now) => Math.max(0, Math.ceil((t - now) / 60e3));
const subj = (l) => esc(l.subject || "Урок");
const timeRoom = (l) => `${l.startText}–${l.endText}${l.room ? " · " + esc(l.room) : ""}`;

function ring(c, size) {
  const { st, now } = c; const l = st.lesson;
  const sw = size * 0.09, r = size / 2 - sw / 2 - 1, circ = 2 * Math.PI * r, h = size / 2;
  const frac = st.mode === "now" ? Math.min(1, Math.max(0, (now - l.start) / Math.max(1, l.end - l.start))) : 0;
  const m = minsTo(st.mode === "now" ? l.end : l.start, now);
  const [num, cap] = st.mode === "now" ? [m, "мин"] : m < 100 ? [m, "до урока"] : [l.startText, "начало"];
  let marks;
  if (c.style === "board") {
    marks = Array.from({ length: 30 }, (_, i) => {
      const a = (i / 30) * 2 * Math.PI - Math.PI / 2, r1 = r - sw / 2, r2 = r + sw / 2;
      return `<line x1="${(h + r1 * Math.cos(a)).toFixed(1)}" y1="${(h + r1 * Math.sin(a)).toFixed(1)}" x2="${(h + r2 * Math.cos(a)).toFixed(1)}" y2="${(h + r2 * Math.sin(a)).toFixed(1)}" stroke="${i < 30 * frac ? "var(--wacc)" : "var(--wtrack)"}" stroke-width="${Math.max(2, size * 0.025)}" stroke-linecap="round"/>`;
    }).join("");
  } else {
    marks = `<circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="var(--wtrack)" stroke-width="${sw}"/>` +
      (frac > 0.005 ? `<circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="var(--wacc)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - frac)).toFixed(1)}" transform="rotate(-90 ${h} ${h})"/>` : "");
  }
  return `<div class="wg-ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${marks}</svg>
    <div><b style="font-size:${size * (String(num).length > 3 ? 0.2 : 0.27)}px">${num}</b><small style="font-size:${Math.max(9, size * 0.09)}px">${cap}</small></div></div>`;
}

const BELL = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/><path d="M12 3v2"/></svg>`;

function countdown(c, h, w = 0) {
  const { st, now } = c; const l = st.lesson;
  const sec = Math.max(0, Math.round(((st.mode === "now" ? l.end : l.start) - now) / 1000));
  const p2 = (n) => String(n).padStart(2, "0");
  const txt = sec >= 3600 ? `${Math.floor(sec / 3600)}:${p2(Math.floor(sec / 60) % 60)}:${p2(sec % 60)}` : `${Math.floor(sec / 60)}:${p2(sec % 60)}`;
  const bell = w > 200 ? Math.min(h * 0.62, 58) : 0;
  const size = Math.max(18, Math.min(h * 0.5, (w - (bell ? bell + 12 : 0)) * 0.3 || h * 0.42));
  return `<div class="wg-cd"><div><small style="font-size:${Math.min(15, Math.max(12, h * 0.11))}px">${st.mode === "now" ? "До звонка" : "До урока"}</small><b style="font-size:${size}px">${txt}</b></div>${bell ? `<span class="wg-bellbtn" style="width:${bell}px;height:${bell}px;border-radius:${bell * 0.3}px">${BELL}</span>` : ""}</div>`;
}

function lesson(c, h) {
  const { st } = c; const l = st.lesson;
  const label = st.mode === "now" ? "СЕЙЧАС" : `${c.dayLabel(l).toUpperCase()} · ${l.startText}`;
  // текст растёт вместе с местом, чтобы слева не оставалось пусто
  const k = Math.min(1.35, Math.max(1, h / 110));
  const lines = h > 90 ? 2 : 1;
  const rest = 11 * k * 1.3 + 12 + 12 * k * 1.3 + (l.changed ? 12 * k * 1.3 : 0);
  const big = Math.min(34, Math.max(14, ((h - rest) / lines) * 0.82));
  return `<div class="wg-les"><small class="acc" style="font-size:${11 * k}px">${label}</small><b class="fit" data-max="${big}" style="font-size:${big}px;-webkit-line-clamp:${lines}">${subj(l)}</b>
    <span class="mono" style="font-size:${12 * k}px">${timeRoom(l)}</span>${l.changed ? `<span class="red" style="font-size:${12 * k}px">замена</span>` : ""}</div>`;
}

const block = (c, b, h, side, w) => (b === "ring" ? ring(c, side) : b === "countdown" ? countdown(c, h, w) : lesson(c, h));

export function topHTML(c, cfg, w, h, edit = false) {
  const compact = (b) => b === "ring" || b === "countdown";
  // в конструкторе показываем оба слота, пустой — пунктиром с «+»
  const slots = edit ? [["tl", cfg.tl], ["tr", cfg.tr]] : [["tl", cfg.tl], ["tr", cfg.tr]].filter(([, b]) => b !== "none");
  if (!slots.length) slots.push(["tl", "lesson"]);
  const isCmp = ([k, b]) => (b === "none" ? k === "tr" : compact(b));
  const bs = slots.map(isCmp);
  const all = bs.every(Boolean), mixed = slots.length > 1 && !all && bs.some(Boolean);
  const side = Math.min(h, w * 0.38);
  const bw = (cmp) => (slots.length > 1 ? (cmp && mixed ? side : all ? (w - 14) / 2 : w - side - 14) : w);
  return `<div class="wg-top" style="height:${h}px">${slots.map((sl, i) => {
    const [k, b] = sl; const cmp = bs[i];
    const inner = b === "none" ? `<div class="wg-empty">+</div>` : block(c, b, h, Math.min(side, all && slots.length > 1 ? (w - 14) / 2 : side), bw(cmp));
    return `<div class="${cmp && mixed ? "cmp" : "grow"}${edit ? " wg-slot" : ""}"${edit ? ` data-slot="${k}" data-lab="слот ${i + 1}"` : ""} style="${cmp && mixed ? `width:${side}px` : ""}">${inner}</div>`;
  }).join("")}</div>`;
}

const cell = (title, sub, o = {}) => `<div class="wg-cell${o.dim ? " dim" : ""}">${o.label ? `<small class="lab">${o.label}</small>` : ""}<b class="${o.mono ? "mono" : ""}">${title}</b>${sub ? `<span class="mono${o.red ? " red" : ""}">${sub}</span>` : ""}</div>`;

function upcoming(c) {
  return [...c.st.rest.filter((x) => !x.isBreak).map((x) => [x, x.changed ? "замена" : ""]), ...c.nextDay.map((x) => [x, c.nextDayLabel.toLowerCase()])];
}

export function tableHTML(c, cfg, w, h, cols = 2) {
  const rowsFor = (hh, min = 36) => Math.max(1, Math.min(3, Math.floor(hh / min)));
  const grid = (inner, cols2, rows, tpl) => `<div class="wg-grid" style="grid-template-columns:${tpl || `repeat(${cols2},1fr)`};grid-template-rows:repeat(${rows},1fr);height:100%">${inner}</div>`;
  const { st } = c;
  if (cfg.table === "none") return "";
  if (cfg.table === "bells") {
    // расписание звонков школы, первые 10 уроков (2 колонки × 5 рядов)
    const mins = (t) => { const [a, b] = String(t).split(":").map(Number); return (a || 0) * 60 + (b || 0); };
    const tx = (t) => String(t).replace(/^0(\d)/, "$1");
    const list = (c.bells && c.bells.length ? c.bells : st.lessons.filter((x) => !x.isBreak).map((x) => ({ name: x.period, s: x.startText, e: x.endText }))).slice(0, 10);
    const nowMin = c.now.getHours() * 60 + c.now.getMinutes();
    const today = st.lessons.some((x) => !x.isBreak && x.start && x.start.toDateString() === c.now.toDateString());
    const cur = !today ? -1 : (() => { const i = list.findIndex((x) => mins(x.e) > nowMin); return i < 0 ? list.length : i; })();
    const rows = Math.ceil(list.length / cols);
    const fs = Math.min(14, ((h - 4 * (rows - 1)) / rows) * 0.42);
    return `<div class="wg-tab" style="height:${h}px"><div class="wg-grid bells" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr);height:100%;gap:${rows > 5 ? 4 : 6}px;font-size:${fs}px">${list.map((x, i) => {
      const nx = list[i + 1]; const gap = nx ? mins(nx.s) - mins(x.e) : 0;
      return `<div class="wg-bell${i === cur ? " hi" : cur >= 0 && i < cur ? " past" : ""}"><i>${esc(x.name || i + 1)}</i><span class="mono">${tx(x.s)}–${tx(x.e)}</span>${gap > 0 && w / cols > (c.style === "board" ? 175 : 165) ? `<em>${gap} мин</em>` : ""}</div>`;
    }).join("")}</div></div>`;
  }
  if (cfg.table === "stats") {
    const rest = st.rest.filter((x) => !x.isBreak);
    const left = rest.length + (st.mode === "now" ? 0 : 1);
    const pl = (n) => (n % 10 === 1 && n % 100 !== 11 ? "урок" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "урока" : "уроков");
    const last = st.lessons[st.lessons.length - 1];
    const items = [
      ["ДАЛЬШЕ", rest[0] ? subj(rest[0]) : "—", rest[0] ? rest[0].startText + (rest[0].changed ? " · замена" : "") : "последний"],
      ["ПОТОМ", rest[1] ? subj(rest[1]) : "—", rest[1] ? rest[1].startText : ""],
      ["СРЕДНИЙ БАЛЛ", c.stats.avg || "—", ""],
      ["ПРОПУСКИ", c.stats.miss || "—", c.stats.missSub || ""],
      ["ДО КОНЦА ДНЯ", `${left} ${pl(left)}`, last ? `до ${last.endText}` : ""],
      [(c.nextDayLabel || "Дальше").toUpperCase(), c.nextDay[0] ? c.nextDay[0].startText : "—", c.nextDay[0] ? subj(c.nextDay[0]) : ""],
    ];
    const rows = cols === 1 ? Math.min(rowsFor(h, 40), 3) : 3;
    return `<div class="wg-tab" style="height:${h}px">${grid(items.slice(0, rows * cols).map(([a, b, s]) => cell(b, s, { label: a })).join(""), cols, rows)}</div>`;
  }
  if (cfg.table === "days") {
    const today = st.rest.filter((x) => !x.isBreak).map((x) => [subj(x), x.startText + (x.changed ? " · замена" : "")]);
    const last = st.lessons[st.lessons.length - 1]; if (last) today.push(["Конец дня", last.endText, true]);
    const tom = c.nextDay.map((x) => [subj(x), x.startText + (x.room ? " · " + esc(x.room) : "")]);
    const rows = rowsFor(h - 20);
    const col = (src) => Array.from({ length: rows }, (_, i) => (src[i] ? cell(src[i][0], src[i][1], { dim: src[i][2] }) : "<div></div>"));
    if (cols === 1) return `<div class="wg-tab days" style="height:${h}px"><small class="lab">Сегодня</small>${grid(col(today).join(""), 1, rows)}</div>`;
    const a = col(today), b = col(tom);
    return `<div class="wg-tab days" style="height:${h}px"><div class="wg-dh"><small class="lab">Сегодня</small><small class="lab">${esc(c.nextDayLabel || "Дальше")}</small></div>${grid(a.map((x, i) => x + b[i]).join(""), 2, rows)}</div>`;
  }
  const items = upcoming(c);
  if (!items.length) return `<div class="wg-tab" style="height:${h}px">${cell("Сегодня больше уроков нет", c.nextDay[0] ? `${c.nextDayLabel}: ${c.nextDay[0].startText}` : "")}</div>`;
  const rows = Math.min(rowsFor(h), items.length);
  const inner = items.slice(0, rows).map(([x, note]) => cols === 1
    ? cell(subj(x), timeRoom(x) + (note ? " · " + note : ""), { red: x.changed })
    : cell(subj(x), note, { red: x.changed }) + cell(x.startText, esc(x.room || ""), { mono: true, red: x.changed })).join("");
  return `<div class="wg-tab" style="height:${h}px">${grid(inner, cols, rows, cols === 2 ? "1.3fr 1fr" : "1fr")}</div>`;
}

/** Весь виджет. kind: large | medium | small. */
export function widgetHTML(cfg, c, kind = "large", photo = null, edit = false) {
  const [W, H] = { large: [340, 360], medium: [340, 160], small: [160, 160] }[kind];
  const pad = 16, iw = W - pad * 2, ih = H - pad * 2;
  c = { ...c, style: cfg.style };
  let inner;
  const tableSlot = (hh) => `<div class="wg-slot" data-slot="table" data-lab="таблица" style="height:${hh}px">${cfg.table === "none" ? `<div class="wg-empty">+</div>` : tableHTML(c, cfg, iw, hh)}</div>`;
  if (kind === "small") {
    const b = [cfg.tr, cfg.tl].find((x) => x === "ring" || x === "countdown");
    const l = c.st.lesson;
    inner = b ? `<div class="wg-small wg-s-${b}">${b === "ring" ? ring(c, ih - 40) : countdown(c, ih - 40, iw)}<b>${subj(l)}</b><span class="mono">${esc(l.room || l.startText)}</span></div>` : lesson(c, ih);
  } else if (edit && kind === "large") {
    const th = Math.min(ih * 0.36, 130);
    inner = topHTML(c, cfg, iw, th, true) + `<div style="height:14px"></div>` + tableSlot(ih - th - 14);
  } else if (edit) {
    inner = topHTML(c, cfg, iw, ih, true);
  } else if (kind === "medium") {
    inner = cfg.tl === "none" && cfg.tr === "none" && cfg.table !== "none" ? tableHTML(c, cfg, iw, ih) : topHTML(c, cfg, iw, ih);
  } else if (cfg.tl === "none" && cfg.tr === "none") {
    inner = cfg.table === "none" ? topHTML(c, cfg, iw, ih) : tableHTML(c, cfg, iw, ih);
  } else if (cfg.table === "none") {
    inner = topHTML(c, cfg, iw, ih);
  } else {
    const th = Math.min(ih * 0.36, 130);
    inner = topHTML(c, cfg, iw, th) + `<div style="height:14px"></div>` + tableHTML(c, cfg, iw, ih - th - 14);
  }
  const bg = photo ? ` style="background-image:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.55)),url(${photo})"` : "";
  return `<div class="wg wg-${cfg.style}${photo ? " wg-photo" : ""}${edit ? " wg-edit" : ""}" style="width:${W}px;height:${H}px"${bg}><div class="wg-in">${inner}</div></div>`;
}

/** Уменьшает крупное название урока, если оно не влезает в две строки. */
export function fitWidgets(root) {
  root.querySelectorAll(".wg-les b.fit").forEach((b) => {
    let s = parseFloat(b.dataset.max);
    while (s > 14 && (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1)) { s -= 1; b.style.fontSize = s + "px"; }
  });
}
