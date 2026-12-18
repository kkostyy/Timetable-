import { getLang, translateText } from "./i18n.js";
// Координаты в логических пикселях. На Android те же пропорции использует ScheduleFace.
export const FACE_COLORS = ["#67bdff", "#ff9141", "#c5afff", "#9ae6bf", "#ffe34a", "#ffffff"];
export const FACE_DEFAULTS = { tiles: FACE_COLORS[0], calendar: FACE_COLORS[2], dots: "#ffffff" };

function dial(ctx, x, y, radius, now, accent) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#edf0fa";
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = i % 5 ? .32 : 1;
    ctx.lineWidth = i % 5 ? .65 : 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(0, -radius * (i % 5 ? .94 : .84));
    ctx.stroke();
    ctx.rotate(Math.PI / 30);
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  function hand(angle, length, color, weight) {
    ctx.strokeStyle = color;
    ctx.lineWidth = radius * weight;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(angle) * radius * length, -Math.cos(angle) * radius * length);
    ctx.stroke();
  }
  hand((now.getHours() + now.getMinutes() / 60) * Math.PI / 6, .48, accent, .15);
  hand(now.getMinutes() * Math.PI / 30, .74, "#ffffff", .1);
  ctx.restore();
}

function book(ctx, x, y, width, height, accent) {
  ctx.fillStyle = accent;
  const step = Math.max(2.4, width / 62);
  for (let i = 0; i < width; i += step) {
    const u = Math.abs(i / width * 2 - 1);
    const top = .23 * (1 - Math.sin(Math.PI * u * .8));
    for (let j = 0; j < height * .74; j += step) {
      const depth = j / height;
      const r = step * (.49 - depth * .38) * (.8 + .2 * Math.sin(u * 7));
      ctx.beginPath();
      ctx.arc(x + i, y + top * height + j, r, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

export function faceHTML(cfg, c, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const accent = cfg.accent || FACE_DEFAULTS[cfg.design];
  const white = "#fafafa", muted = "#afb3bc", black = "#070809";
  const rgb = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16));
  const [r, g, b] = rgb.map(v => v < 11 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  const ink = r * .2126 + g * .7152 + b * .0722 > .179 ? "#000" : "#fff";
  const l = c.st.lesson;
  const active = c.st.mode === "now";
  const minutes = Math.max(0, Math.ceil(((active ? l.end : l.start) - c.now) / 60000));
  const remaining = minutes < 100 ? String(minutes) : active ? l.endText : l.startText;
  const caption = minutes < 100 ? (active ? "мин до звонка" : "мин до урока") : (active ? "конец" : "начало");
  const upcoming = c.st.rest.filter(x => !x.isBreak && !x.removed);
  for (const item of c.nextDay || []) {
    if (!item.isBreak && !item.removed) upcoming.push({ ...item, subject: c.nextDayLabel + " · " + item.subject });
  }
  const pad = Math.min(10, width * .045, height * .055);
  const w = width - pad * 2, h = height - pad * 2;
  const wide = w >= 220;
  const short = h < 94;
  const band = Math.min(h, wide ? w * .46 : w * 1.05);
  const contentHeight = short ? h : band + Math.min(upcoming.length * 74, Math.floor((h - band)/42) * 74, h-band);
  const room = l.room || l.startText;
  const title = l.subject || "Урок";
  const time = l.startText + "–" + l.endText;
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, width, height);
  ctx.translate(pad, pad + (h-contentHeight)/2);
  function text(value, x, y, max, size, color = white, weight = 500, center = false) {
    if (max < 4) return;
    let str = translateText(String(value));
    ctx.fillStyle = color;
    ctx.textAlign = center ? "center" : "left";
    ctx.textBaseline = "middle";
    ctx.font = weight + " " + size + "px Inter, sans-serif";
    if (ctx.measureText(str).width > max) {
      const fit = Math.max(Math.min(10, size), size * (max - 1) / ctx.measureText(str).width);
      ctx.font = weight + " " + fit + "px Inter, sans-serif";
      if (ctx.measureText(str).width > max && !/^[0-9:–]+$/.test(str)) {
        while (str && ctx.measureText(str + "…").width > max) str = str.slice(0, -1);
        str += "…";
      }
    }
    ctx.fillText(str, x, y, max);
  }
  function tile(x, y, tw, th, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, tw, th, Math.min(cfg.radius * .72, th * .28, tw * .28));
    else ctx.rect(x, y, tw, th);
    ctx.fill();
  }
  if (short && w < 148) {
    text(room, w/2, h*.32, w-6, h*.46, accent, 600, true);
    text(time, w/2, h*.78, w-6, h*.27, white, 500, true);
  } else if (short) {
    const right = w * .37;
    tile(w - right, 0, right, h, accent);
    text(room, w - right / 2, h / 2, right - 8, h * .45, ink, 600, true);
    text(title, 6, h * .32, w - right - 12, h * .32, white, 600);
    text(time, 6, h * .72, w - right - 12, h * .22, muted);
  } else if (cfg.design === "tiles") {
    const main = wide ? w * .51 : w;
    const mh = wide ? band : band * .64;
    tile(0, 0, main, mh, accent);
    text(active ? "●  Сейчас" : "↗  Дальше", 11, mh * .17, main - 22, mh * .13, ink, 600);
    text(room, 10, mh * .52, main - 20, mh * .39, ink, 500);
    text(title, 11, mh * .84, main - 22, mh * .16, ink, 600);
    const x = wide ? main + 6 : 0, y = wide ? 0 : mh + 5;
    const side = wide ? band * .49 : band - y;
    const clock = Math.min(side, (w - x) * .46);
    dial(ctx, x + clock / 2, y + side / 2, clock * .45, c.now, accent);
    const left = x + clock + 4, tw = w - left;
    tile(left, y, tw, side, ink === black ? "#ff9742" : "#ffe15e");
    text(remaining, left + tw/2, y + side * .38, tw - 6, side * .5, black, 550, true);
    text(tw < 82 && minutes < 100 ? "мин" : caption, left + tw/2, y + side * .78, tw - 6, side * .15, black, 600, true);
    if (wide) {
      tile(x, side + 6, w - x, band - side - 6, "#202124");
      text(time, x + (w - x)/2, (band + side + 6)/2, w - x - 12, band * .19, white, 500, true);
    }
  } else if (cfg.design === "calendar") {
    const zone = band * .75;
    const date = c.now;
    const cw = w * .52;
    const month = date.toLocaleDateString(getLang(), { month: "long" });
    text(wide ? month + " / " + date.getFullYear() : month, cw/2, zone * .1, cw, zone * .13, accent, 600, true);
    if (wide) {
      const start = (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + 6) % 7;
      const total = new Date(date.getFullYear(), date.getMonth()+1, 0).getDate();
      const step = zone * .8 / (Math.ceil((start + total)/7) + 1);
      const row = zone * .2 + step/2;
      ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].forEach((v,i) => text(v, cw*(i+.5)/7, row, cw/7, step*.57, muted, 500, true));
      for (let d = 1; d <= total; d++) {
        const i = start + d - 1;
        const x = cw * (i%7+.5)/7, y = row + (1 + Math.floor(i/7))*step;
        const today = d === date.getDate();
        if (today) {
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(x, y, step*.52, 0, Math.PI*2);
          ctx.fill();
        }
        text(d, x, y, cw/7, step*.64, today ? ink : white, 600, true);
      }
    } else text(date.getDate(), cw/2, zone*.57, cw, zone*.54, white, 500, true);
    dial(ctx, (w+cw)/2, zone/2, Math.min(zone, w-cw)*.46, date, accent);
    if (wide) {
      text(title, 4, band*.89, w*.64, band*.12, white, 600);
      text(room, w*.83, band*.89, w*.32, band*.13, accent, 600, true);
    } else {
      text(title, w/2, band*.79, w-6, band*.09, white, 600, true);
      text(room, w/2, band*.94, w-6, band*.125, accent, 600, true);
    }
  } else {
    text(remaining, 4, band*.16, w*.35, band*.28, accent);
    text(caption, w*.39, band*.105, w*.6, band*.1, muted);
    text(title, w*.39, band*.235, w*.6, band*.12, white, 600);
    book(ctx, w*.105, band*.34, w*.79, band*.41, accent);
    text(time, 4, band*.88, w*.6, band*.12);
    text(room, w*.81, band*.88, w*.35, band*.12, accent, 600, true);
  }
  const rows = Math.min(upcoming.length, Math.floor((h - band)/42));
  for (let i = 0; i < rows; i++) {
    const item = upcoming[i], step = (contentHeight-band)/rows, y = band + i*step;
    ctx.fillStyle = "#323236";
    ctx.fillRect(5, y+5, w-10, 1);
    text(item.startText, 6, y+step*(wide ? .55 : .32), 48, 13, accent);
    text(item.subject, wide ? 62 : 6, y+step*(wide ? .55 : .75), wide ? w-148 : w-12, 14, white, 600);
    text(item.room || "", w-39, y+step*(wide ? .55 : .32), 70, 12, item.changed ? "#ff8877" : muted, 500, true);
  }
  return '<img class="wg wg-face" alt="Расписание" style="width:'+width+'px;height:'+height+'px;border-radius:'+cfg.radius+'px" src="'+canvas.toDataURL()+'">';
}
