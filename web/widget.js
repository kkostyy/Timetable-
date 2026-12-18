import { getLang } from "./i18n.js";
import { faceHTML } from "./faces.js";
// Превью в конструкторе повторяет Android WidgetArt.kt.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const WIDGET_DEFAULT = { design: "blocks", style: "clean", tl: "lesson", tr: "ring", table: "next", t2: "none", t3: "none", count: "bell", progress: "auto", cards: "fill", accent: "", font: "auto", radius: 26, background: "auto" };
export const W_STYLES = [["graphite", "Графит"], ["clean", "Чистый"], ["glass", "Стекло"], ["gradient", "Градиент"], ["board", "Табло"], ["light", "Светлый"], ["ocean", "Океан"], ["mint", "Мята"], ["neon", "Неон"], ["sunset", "Закат"], ["paper", "Бумага"], ["purr", "Purr"], ["pribor", "Приборы"], ["forest", "Лес"]];
export const W_TOPS = [["lesson", "Текущий урок"], ["ring", "Кольцо «осталось»"], ["countdown", "До звонка"], ["day", "Линия дня"], ["route", "Маршрут"], ["none", "Пусто"]];
export const W_TABLES = [["next", "Следующие уроки"], ["days", "Сегодня | Завтра"], ["stats", "Показатели"], ["bells", "Звонки"], ["avg", "График среднего"], ["week", "Неделя"], ["agenda", "Повестка"], ["none", "Без таблицы"]];
export const W_COUNTS = [["bell", "До звонка"], ["day", "До конца дня"]];
/** Раскладки: сколько блоков сверху и есть ли низ. */
export const W_LAYOUTS = [["1", "1"], ["2", "1+1"], ["0+1", "Только низ"], ["1+1", "1 + низ"], ["2+1", "2 + низ"], ["2+2", "2 + 2"], ["1+3", "1 + 3"]];
/** Нижние блоки по порядку (у раскладок 2+2 и 1+3 их несколько). */
export const bottomsOf = (cfg) => (cfg.table === "none" ? [] : [cfg.table, cfg.t2, cfg.t3].filter((b) => b && b !== "none"));
export const layoutOf = (cfg) => {
  const t = [cfg.tl, cfg.tr].filter((b) => b !== "none").length, n = bottomsOf(cfg).length;
  return n ? `${t}+${n}` : `${t || 1}`;
};

/** Настройки виджета. У каждого размера свои (widget.per[kind]), иначе — общие. */
/** Порядок: общие → свои у размера (per[kind]) → свои у конкретного виджета на экране (inst[id]). */
export function widgetCfg(settings, kind, inst) {
  const w0 = settings.widget || {};
  const fallback = { tall: "large", wide: "medium", portrait: "large" }[kind];
  const w = { ...w0, ...(w0.per?.[fallback] || {}), ...((kind && w0.per && w0.per[kind]) || {}), ...((inst != null && w0.inst && w0.inst[inst]) || {}) };
  const pick = (k, list) => (list.some(([v]) => v === w[k]) ? w[k] : WIDGET_DEFAULT[k]);
  return { design: ["tiles", "calendar", "dots"].includes(w.design) ? w.design : "blocks", style: pick("style", W_STYLES), tl: pick("tl", W_TOPS), tr: pick("tr", W_TOPS), table: pick("table", W_TABLES),
    t2: pick("t2", W_TABLES), t3: pick("t3", W_TABLES), count: pick("count", W_COUNTS),
    progress: ["auto", "solid", "thin", "ticks", "bar"].includes(w.progress) ? w.progress : "auto",
    cards: ["fill", "outline", "plain"].includes(w.cards) ? w.cards : "fill",
    font: ["auto", "sans", "serif", "mono", "condensed"].includes(w.font) ? w.font : "auto",
    radius: Number.isInteger(w.radius) && w.radius >= 0 && w.radius <= 40 ? w.radius : 26,
    background: ["auto", "style", "halo", "rings"].includes(w.background) ? w.background : "auto",
    accent: typeof w.accent === "string" && /^#[0-9a-f]{6}$/i.test(w.accent) ? w.accent : "" };
}

// Пример, когда расписания ещё нет (и для картинок вариантов)
export function sampleCtx(now = new Date()) {
  const d = new Date(now); d.setHours(11, 12, 0, 0);
  const at = (h, m, dd = 0) => { const x = new Date(d); x.setDate(x.getDate() + dd); x.setHours(h, m, 0, 0); return x; };
  const L = (p, s, e, subject, room, extra = {}, dd = 0) => ({
    period: String(p), start: at(...s, dd), end: at(...e, dd), startText: `${s[0]}:${String(s[1]).padStart(2, "0")}`,
    endText: `${e[0]}:${String(e[1]).padStart(2, "0")}`, subject, room, changed: false, isBreak: false, ...extra,
  });
  const [coding, database, geo, sports] = {
    ru: ["Программирование II", "Базы данных", "География", "Физкультура"],
    et: ["Programmeerimine II", "Andmebaasisüsteemid", "Geograafia", "Kehaline kasvatus"],
    en: ["Programming II", "Databases", "Geography", "Physical education"],
  }[getLang()];
  const nowL = L(2, [d.getHours(), 0], [d.getHours() + 1, 30], database, "B-105");
  nowL.start = new Date(+d - 62 * 60e3); nowL.end = new Date(+d + 28 * 60e3);
  const hm = (x) => `${x.getHours()}:${String(x.getMinutes()).padStart(2, "0")}`;
  nowL.startText = hm(nowL.start); nowL.endText = hm(nowL.end);
  const after = (min, dur) => { const s = new Date(+nowL.end + min * 60e3); return [s, new Date(+s + dur * 60e3)]; };
  const mk = (p, [s, e], subject, room, extra) => ({ period: String(p), start: s, end: e, startText: hm(s), endText: hm(e), subject, room, changed: false, isBreak: false, ...extra });
  const prev = mk(1, [new Date(+nowL.start - 100 * 60e3), new Date(+nowL.start - 10 * 60e3)], coding, "A-214");
  const n3 = mk(3, after(30, 90), geo, "C-302", { changed: true });
  const n4 = mk(4, after(130, 90), sports, "Спортзал");
  const day = [prev, nowL, n3, n4];
  const tom = [L(1, [8, 30], [10, 0], coding, "A-214", {}, 1), L(2, [10, 10], [11, 40], database, "B-105", {}, 1), L(3, [12, 10], [13, 40], geo, "C-302", {}, 1)];
  return { dayLabel: () => "Сегодня", st: { mode: "now", lesson: nowL, index: 1, lessons: day, rest: [n3, n4] }, nextDay: tom, nextDayLabel: "Завтра", now: d, stats: { avg: "3,76", miss: "2,4 %", missSub: "10 из 412" },
    avgSeries: [3.4, 3.5, 3.45, 3.6, 3.55, 3.62, 3.7, 3.68, 3.74, 3.76],
    week: sampleWeek(d),
    bells: [["8:30", "9:15"], ["9:15", "10:00"], ["10:15", "11:00"], ["11:00", "11:45"], ["12:00", "12:45"], ["12:45", "13:30"], ["13:45", "14:30"], ["14:30", "15:15"], ["15:30", "16:15"], ["16:15", "17:00"]].map(([a, b], i) => ({ name: String(i + 1), s: a, e: b })) };
}

function sampleWeek(d) {
  const wd = (d.getDay() + 6) % 7; const nowP = 2;
  const plan = [[1, 1, 1, 1, 0, 0], [1, 1, 1, 1, 1, 1], [1, 1, "c", 1, 0, 0], [1, 1, 1, 1, 1, 0], [1, "r", 1, 1, 0, 0]];
  return ["ПН", "ВТ", "СР", "ЧТ", "ПТ"].map((lab, i) => ({ lab, today: i === Math.min(wd, 4), cells: plan[i].map((x, p) =>
    !x ? "" : x === "r" ? "r" : i < Math.min(wd, 4) || (i === Math.min(wd, 4) && p < nowP - 1) ? "x" : i === Math.min(wd, 4) && p === nowP - 1 ? "now" : x === "c" ? "c" : "n") }));
}

/** Куда считать кольцо и таймер: до звонка или до конца учебного дня. */
function target(c) {
  const { st, now } = c; const l = st.lesson;
  if (c.count === "day" && st.lessons && st.lessons.length) {
    const today = st.lessons.filter((x) => !x.isBreak && !x.removed && x.start && x.start.toDateString() === l.start.toDateString());
    if (today.length) {
      const s = today[0].start, e = today[today.length - 1].end;
      return { t: now < s ? s : e, frac: now < s ? 0 : Math.min(1, Math.max(0, (now - s) / Math.max(1, e - s))), day: now >= s, cap: now < s ? "до уроков" : "до конца дня" };
    }
  }
  return { t: st.mode === "now" ? l.end : l.start, frac: st.mode === "now" ? Math.min(1, Math.max(0, (now - l.start) / Math.max(1, l.end - l.start))) : 0, day: false, cap: st.mode === "now" ? "мин" : "до урока" };
}

const minsTo = (t, now) => Math.max(0, Math.ceil((t - now) / 60e3));
const subj = (l) => esc(l.subject || "Урок");
const timeRoom = (l) => `${l.startText}–${l.endText}${l.room ? " · " + esc(l.room) : ""}`;

function ring(c, size) {
  const { st, now } = c; const l = st.lesson;
  const sw = size * (c.progress === "thin" ? 0.032 : 0.065), r = size / 2 - sw / 2 - 1, circ = 2 * Math.PI * r, h = size / 2;
  const tg = target(c); const frac = tg.frac;
  const m = minsTo(tg.t, now);
  const hm = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`;
  const [num, cap] = tg.day ? [m >= 60 ? hm(m) : m, m >= 60 ? "ч до конца" : "мин до конца"] : st.mode === "now" ? (m >= 60 ? [hm(m), "ч"] : [m, "мин"]) : m < 100 ? [m, "до урока"] : [l.startText, "начало"];
  let marks;
  if (c.progress === "bar") {
    return `<div class="wg-meter" style="width:${size}px"><b style="font-size:${size * .26}px">${num}</b><small>${cap}</small><progress max="1" value="${frac}"></progress></div>`;
  }
  if (c.progress === "ticks" || (c.progress === "auto" && ["board", "pribor"].includes(c.style))) {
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
  const tg = target(c);
  const sec = Math.max(0, Math.round((tg.t - now) / 1000));
  const p2 = (n) => String(n).padStart(2, "0");
  const txt = sec >= 3600 ? `${Math.floor(sec / 3600)}:${p2(Math.floor(sec / 60) % 60)}:${p2(sec % 60)}` : `${Math.floor(sec / 60)}:${p2(sec % 60)}`;
  const bell = w > 200 ? Math.min(h * 0.62, 58) : 0;
  // ширина цифр ~0.6 em: «10:04:44» должно влезть целиком
  const tw = w - (bell ? bell + 12 : 0);
  const size = Math.max(14, Math.min(h * 0.5, tw ? tw / (txt.length * 0.62) : h * 0.42));
  return `<div class="wg-cd"><div><small style="font-size:${Math.min(15, Math.max(12, h * 0.11))}px">${tg.day ? "До конца дня" : st.mode === "now" ? "До звонка" : "До урока"}</small><b style="font-size:${size}px">${txt}</b></div>${bell ? `<span class="wg-bellbtn" style="width:${bell}px;height:${bell}px;border-radius:${bell * 0.3}px">${BELL}</span>` : ""}</div>`;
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

/** Линия дня: уроки сегодня отрезками, закрашено прошедшее. */
function dayLine(c, h, w = 300) {
  const { st, now } = c; const l = st.lesson;
  const day = (st.lessons || []).filter((x) => !x.isBreak && !x.removed && x.start && x.start.toDateString() === l.start.toDateString());
  if (!day.length) return lesson(c, h);
  const i = Math.max(0, day.indexOf(l));
  const end = day[day.length - 1].end;
  const left = minsTo(end, now);
  const k = Math.min(1.3, Math.max(1, h / 110));
  const segs = day.map((x) => {
    const f = now >= x.end ? 1 : now <= x.start ? 0 : (now - x.start) / Math.max(1, x.end - x.start);
    return `<i style="flex:${Math.max(1, (x.end - x.start) / 60e3)}"><i style="width:${(f * 100).toFixed(1)}%"></i></i>`;
  }).join("");
  const num = st.mode === "now" ? `урок ${i + 1} из ${day.length}` : now < day[0].start ? `${day.length} ${pl(day.length)} сегодня` : `дальше ${i + 1} из ${day.length}`;
  return `<div class="wg-day"><small class="acc" style="font-size:${11 * k}px">ДЕНЬ</small><b style="font-size:${Math.min(26, 18 * k, w / 7.5)}px">${num}</b>
    <div class="wg-segs" style="height:${Math.max(8, h * 0.09)}px">${segs}</div>
    <span class="mono" style="font-size:${Math.min(12 * k, w / 16)}px">${now < day[0].start ? `${day[0].startText}–${day[day.length - 1].endText}` : `до ${day[day.length - 1].endText} · ${left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} ч` : `${left} мин`}`}</span></div>`;
}

/** Маршрут: из какого кабинета в какой идти. */
function route(c, h, w = 300) {
  const { st, now } = c; const l = st.lesson;
  const ls = (st.lessons || []).filter((x) => !x.isBreak && !x.removed);
  const i = ls.indexOf(l);
  const from = st.mode === "now" ? l : ls[i - 1] && ls[i - 1].start.toDateString() === l.start.toDateString() ? ls[i - 1] : null;
  const to = st.mode === "now" ? (st.rest || []).find((x) => !x.isBreak && !x.removed) : l;
  const k = Math.min(1.3, Math.max(1, h / 110));
  if (!to) return lesson(c, h);
  const gap = from ? minsTo(to.start, from.end) : 0;
  const big = Math.min(30, 20 * k, w / (((from && from.room) || "—").length + (to.room || "—").length + 3) / 0.62);
  return `<div class="wg-route"><small class="acc" style="font-size:${11 * k}px">${st.mode === "now" ? "ПОТОМ ИДТИ" : from ? "ИДТИ" : "ПЕРВЫЙ УРОК · ИДТИ"}</small>
    <div class="wg-rt" style="font-size:${big}px">${from ? `<b class="mono">${esc(from.room || "—")}</b><i>→</i>` : ""}<b class="mono">${esc(to.room || "—")}</b></div>
    <span style="font-size:${12 * k}px">${subj(to)}</span><span class="mono" style="font-size:${Math.min(12 * k, w / 15)}px">${to.startText}${gap > 0 && from ? ` · перемена ${gap} мин` : ""}</span></div>`;
}
/** Повестка: слева день, отсчёт и кольцо, справа карточки уроков по порядку. */
function agenda(c, w, h) {
  const { st, now } = c; const l = st.lesson;
  const d = l.start;
  const wd = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][d.getDay()];
  const tg = target(c); const m = minsTo(tg.t, now);
  const when = m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} ч` : `${m} мин`;
  const avg = c.stats && c.stats.avg && c.stats.avg !== "—" ? c.stats.avg : null;
  const av = avg ? Number(String(avg).replace(",", ".")) : null;
  const frac = av ? Math.max(0, Math.min(1, (av - 1) / 4)) : tg.frac;
  const narrow = w < 240;
  const k = Math.max(0.75, Math.min(1, h / 150));
  const lw = narrow ? w : Math.min(96, w * 0.3);
  const textH = 17 * k * 1.25 + 36 * k * 1.05 + 12 * 1.3 + 12;
  const rs = narrow ? 34 : Math.max(0, Math.min(54, lw, h - textH)), sw = rs * 0.13, r = rs / 2 - sw / 2, circ = 2 * Math.PI * r;
  const items = [...(st.mode === "now" ? [l] : []), ...(st.rest || []).filter((x) => !x.isBreak && !x.removed), ...(st.mode === "now" ? [] : [l])]
    .sort((a, b) => a.start - b.start);
  const all = [...items, ...c.nextDay.map((x) => ({ ...x, tom: true }))];
  const lh = narrow ? h - 44 : h;
  const ch = Math.max(40, Math.min(58, lh / 2.6));
  const rows = Math.max(1, Math.ceil((lh + 6) / (ch + 6)));
  const cw = narrow ? w : w - lw - 12;
  const card = (x) => `<div class="ag-c${x === l && st.mode === "now" ? " on" : ""}" style="height:${ch}px"><b>${subj(x)}</b><span class="mono">${x.tom ? esc(c.nextDayLabel || "") + " · " : ""}${x.startText}–${x.endText}${x.room && cw >= 170 ? " · " + esc(x.room) : ""}</span></div>`;
  const ringH = `<div class="ag-r" style="width:${rs}px;height:${rs}px">`;
  return `<div class="wg-ag${narrow ? " narrow" : ""}" style="height:${h}px"><div class="ag-l" style="width:${lw}px">
      ${narrow ? `<b>${d.getDate()}</b><div class="ag-n"><small>${t2day(wd, c)}</small><em class="mono">${st.mode === "now" && !tg.day ? "↘" : "↗"} ${when}</em></div>` :
      `<small style="font-size:${17 * k}px">${t2day(wd, c)}</small><b style="font-size:${36 * k}px">${d.getDate()}</b>
      <em class="mono">${st.mode === "now" && !tg.day ? "↘" : "↗"} ${when}</em>`}
      ${rs >= 28 ? ringH : `<div hidden>`}<svg width="${rs}" height="${rs}"><circle cx="${rs / 2}" cy="${rs / 2}" r="${r}" fill="none" stroke="var(--wtrack)" stroke-width="${sw}"/>
        <circle cx="${rs / 2}" cy="${rs / 2}" r="${r}" fill="none" stroke="var(--wacc)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - frac)).toFixed(1)}" transform="rotate(-90 ${rs / 2} ${rs / 2})"/></svg>
        <span class="mono" style="font-size:${rs * 0.3}px">${av ? av.toFixed(1).replace(".", ",") : Math.round(frac * 100)}</span></div></div>
    <div class="ag-list${Math.min(all.length, rows) * (ch + 6) - 6 > lh + 1 ? " more" : ""}">${all.slice(0, rows).map(card).join("") || `<div class="ag-c"><b>Уроков больше нет</b></div>`}</div></div>`;
}
const t2day = (wd, c) => (c.dayLabel && c.st.lesson && c.dayLabel(c.st.lesson) !== "Сегодня" ? esc(c.dayLabel(c.st.lesson)) : wd);

const pl = (n) => (n % 10 === 1 && n % 100 !== 11 ? "урок" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "урока" : "уроков");

const block = (c, b, h, side, w) => (b === "ring" ? ring(c, side) : b === "countdown" ? countdown(c, h, w) : b === "day" ? dayLine(c, h, w) : b === "route" ? route(c, h, w) : lesson(c, h));

export function topHTML(c, cfg, w, h, edit = false) {
  const compact = (b) => b === "ring" || b === "countdown";
  const slots = [["tl", cfg.tl], ["tr", cfg.tr]].filter(([, b]) => b !== "none");
  if (!slots.length) slots.push(["tl", "lesson"]);
  const isCmp = ([k, b]) => (b === "none" ? k === "tr" : compact(b));
  const bs = slots.map(isCmp);
  const all = bs.every(Boolean), mixed = slots.length > 1 && !all && bs.some(Boolean);
  const side = Math.min(h, w * 0.38);
  const bw = (cmp) => (slots.length > 1 ? (cmp && mixed ? side : mixed ? w - side - 14 : (w - 14) / 2) : w);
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
  if (cfg.table === "agenda") return agenda(c, w, h);
  if (cfg.table === "avg") {
    const s = (c.avgSeries || []).filter((x) => typeof x === "number");
    if (s.length < 2) return `<div class="wg-tab" style="height:${h}px">${cell("Оценок пока мало", "график появится позже")}</div>`;
    const goal = 3.7, lo = Math.min(goal, ...s) - 0.1, hi = Math.max(goal, ...s) + 0.1;
    const gw = w, gh = Math.max(20, h - 34);
    const X = (i) => (i / (s.length - 1)) * (gw - 6) + 3, Y = (v) => gh - 3 - ((v - lo) / (hi - lo)) * (gh - 6);
    const pts = s.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
    const last = s[s.length - 1], d = last - s[0];
    const f = (x) => x.toFixed(2).replace(/0$/, "").replace(".", ",");
    return `<div class="wg-tab wg-avg" style="height:${h}px"><div class="wg-avgh">${w >= 230 ? `<small class="lab">СРЕДНИЙ БАЛЛ</small>` : ""}<b class="mono">${f(last)}</b><span class="mono ${d >= 0 ? "up" : "red"}">${d >= 0 ? "▲" : "▼"} ${f(Math.abs(d))}</span>${w >= 230 ? `<small class="lab" style="margin-left:auto">цель 3,7</small>` : ""}</div>
      <svg width="${gw}" height="${gh}" viewBox="0 0 ${gw} ${gh}"><line x1="0" x2="${gw}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}" stroke="var(--wmuted)" stroke-dasharray="3 4" stroke-width="1" opacity=".6"/>
      <polyline points="${pts}" fill="none" stroke="var(--wacc)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(s.length - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="4" fill="var(--wacc)"/></svg></div>`;
  }
  if (cfg.table === "week") {
    const wk = c.week || [];
    if (!wk.length) return `<div class="wg-tab" style="height:${h}px">${cell("Неделя ещё не загружена", "")}</div>`;
    const n = Math.max(1, ...wk.map((d) => d.cells.length));
    const rh = (h - 4 * (wk.length - 1)) / wk.length;
    return `<div class="wg-tab wg-week" style="height:${h}px;gap:4px">${wk.map((d) => `<div class="wg-wr${d.today ? " today" : ""}" style="height:${rh}px"><small class="lab">${esc(d.lab)}</small>${Array.from({ length: n }, (_, i) => `<i class="m-${d.cells[i] || "e"}"></i>`).join("")}</div>`).join("")}</div>`;
  }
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
    const last = st.lessons[st.lessons.length - 1];
    const items = [
      ["ДАЛЬШЕ", rest[0] ? subj(rest[0]) : "—", rest[0] ? rest[0].startText + (rest[0].changed ? " · замена" : "") : "последний"],
      ((x) => ["ПОТОМ", x ? subj(x) : "—", x ? (rest[1] ? "" : (c.nextDayLabel || "").toLowerCase() + " ") + x.startText : ""])(rest[1] || c.nextDay[0]),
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
  const inner = items.slice(0, rows).map(([x, note]) => {
    if (cols === 1) return cell(subj(x), [x.startText, esc(x.room || "")].filter(Boolean).join(" · "), { red: x.changed });
    return `<div class="wg-cell wg-upcoming"><strong class="mono${x.changed ? " red" : ""}">${x.startText}</strong>
      <div><b>${subj(x)}</b>${note ? `<small class="${x.changed ? "red" : ""}">${esc(note)}</small>` : ""}</div>
      <span class="mono">${esc(x.room || "")}</span></div>`;
  }).join("");
  return `<div class="wg-tab" style="height:${h}px">${grid(inner, 1, rows)}</div>`;
}

/** Весь виджет. kind: large | medium | small. */
export function widgetHTML(cfg, c, kind = "large", photo = null, edit = false) {
  const [W, H] = { large: [340, 360], tall: [160, 360], wide: [340, 80], portrait: [340, 270], medium: [340, 160], small: [160, 160] }[kind];
  if (cfg.design && cfg.design !== "blocks") return faceHTML(cfg, c, W, H);
  const pad = W < 200 || H < 100 ? 13 : 16, iw = W - pad * 2, ih = H - pad * 2;
  c = { ...c, style: cfg.style, count: cfg.count, progress: cfg.progress || "auto" };
  let inner;
  // Те же минимумы колонок и строк, что в WidgetArt.Draw.bottom.
  const bottom = (hh) => {
    const keys = ["table", "t2", "t3"].filter(k => cfg[k] && cfg[k] !== "none");
    if (!keys.length) return "";
    const cols = Math.min(keys.length, Math.max(1, Math.floor((iw + 10) / 130)));
    const shown = keys.slice(0, cols * Math.max(1, Math.floor((hh + 10) / 110)));
    const rows = Math.ceil(shown.length / cols), rh = (hh - 10 * (rows - 1)) / rows;
    const bands = Array.from({ length: rows }, (_, r) => {
      const row = shown.slice(r * cols, (r + 1) * cols);
      const width = (iw - 10 * (row.length - 1)) / row.length;
      const cells = row.map(k => {
        const body = tableHTML(c, { ...cfg, table: cfg[k] }, width, rh, width > 220 ? 2 : 1);
        const attrs = edit ? `class="wg-slot" data-slot="${k}"` : "";
        return `<div ${attrs} style="height:${rh}px;width:${width}px">${body}</div>`;
      }).join("");
      return `<div class="wg-bot" style="height:${rh}px">${cells}</div>`;
    });
    return `<div class="wg-botg" style="height:${hh}px">${bands.join("")}</div>`;
  };
  const hasTop = cfg.tl !== "none" || cfg.tr !== "none";
  if (kind === "wide") {
    const l = c.st.lesson;
    const m = minsTo(c.st.mode === "now" ? l.end : l.start, c.now);
    const right = m < 60 ? `${m} мин` : c.st.mode === "now" || m < 180 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} ч` : l.startText;
    inner = `<div class="wg-strip"><div><b>${subj(l)}</b><span>${timeRoom(l)}</span></div><strong>${right}</strong></div>`;
  } else if (kind === "tall") {
    const th = Math.min(ih * .42, 150);
    const top = block(c, cfg.tl, th, Math.min(iw, th), iw);
    const lower = tableHTML(c, cfg.table === "none" ? { ...cfg, table: "next" } : cfg, iw, ih - th - 12, 1);
    const slot = (k, body) => edit ? `<div class="wg-slot" data-slot="${k}">${body}</div>` : body;
    inner = `<div class="wg-tall" style="height:${th}px">${slot("tl", top)}</div>${slot("table", lower)}`;
  } else if (kind === "small") {
    const timer = [cfg.tr, cfg.tl].find(x => x === "ring" || x === "countdown");
    const l = c.st.lesson;
    const main = [cfg.tl, cfg.tr].find(x => x !== "none") || "lesson";
    inner = !hasTop && cfg.table === "agenda" ? agenda(c, iw, ih) : timer ? `<div class="wg-small wg-s-${timer}">${block(c, timer, ih - 40, ih - 40, iw)}<b>${subj(l)}</b><span class="mono">${esc(l.room || l.startText)}</span></div>` : block(c, main, ih, iw, iw);
  } else if (!hasTop && cfg.table !== "none") {
    inner = bottom(ih);
  } else if (kind === "medium" || cfg.table === "none") {
    inner = topHTML(c, cfg, iw, ih, edit);
  } else {
    const th = Math.max(100, Math.min(ih * 0.36, 130));
    inner = topHTML(c, cfg, iw, th, edit) + '<div style="height:14px"></div>' + bottom(ih - th - 14);
  }
  // одно style-атрибутом: второй браузер молча выкидывает, и фото не видно
  if (cfg.background && cfg.background !== "auto") photo = null;
  const bg = photo ? `;background-image:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.55)),url(${photo})` : "";
  return `<div class="wg wg-${cfg.style} face-${cfg.font || "auto"} surface-${cfg.background || "auto"} cards-${cfg.cards || "fill"}${photo ? " wg-photo" : ""}${edit ? " wg-edit" : ""}" style="width:${W}px;height:${H}px;border-radius:${cfg.radius ?? 26}px${cfg.accent ? ";--wacc:" + cfg.accent : ""}${bg}"><div class="wg-in">${inner}</div></div>`;
}

/** Уменьшает крупное название урока, если оно не влезает в две строки. */
export function fitWidgets(root) {
  root.querySelectorAll(".wg-les b.fit").forEach((b) => {
    let s = parseFloat(b.dataset.max);
    while (s > 11 && (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1)) { s -= 1; b.style.fontSize = s + "px"; }
  });
}
