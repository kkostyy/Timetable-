// Темы. Модель цветов как в макете: фон страницы, карточка, коричневая «плитка», акцент, текст.
// Остальные оттенки (приподнятая карточка, приглушённый текст, линии) вычисляются.

export const PRESETS = [
  { id: "coffee",   name: "Кофе",     bg: "#14100C", card: "#221B15", brown: "#8A6A48", accent: "#FDE58A", text: "#FFFFFF" },
  { id: "night",    name: "Ночь",     bg: "#0B0B10", card: "#17171F", brown: "#4B4A7A", accent: "#B4A8FF", text: "#FFFFFF" },
  { id: "ocean",    name: "Океан",    bg: "#07131F", card: "#0F2233", brown: "#2F6A8F", accent: "#7FE0FF", text: "#FFFFFF" },
  { id: "mint",     name: "Мята",     bg: "#09140F", card: "#13241E", brown: "#2E7A68", accent: "#B8F5A0", text: "#FFFFFF" },
  { id: "sunset",   name: "Закат",    bg: "#170C12", card: "#26141F", brown: "#8E3F5C", accent: "#FFC27A", text: "#FFFFFF" },
  { id: "sakura",   name: "Сакура",   bg: "#1A0F14", card: "#2A1820", brown: "#A0577A", accent: "#FFC8DA", text: "#FFFFFF" },
  { id: "lavender", name: "Лаванда",  bg: "#110F1B", card: "#1E1930", brown: "#6B5AB8", accent: "#FFE680", text: "#FFFFFF" },
  { id: "forest",   name: "Лес",      bg: "#0C110B", card: "#182016", brown: "#5A7347", accent: "#DDF59A", text: "#FFFFFF" },
  { id: "paper",    name: "Бумага",   bg: "#EFE7DA", card: "#FFFFFF", brown: "#B08A5E", accent: "#2B2118", text: "#1F1710" },
  { id: "mono",     name: "Графит",   bg: "#0D0D0E", card: "#1C1C1E", brown: "#4A4A50", accent: "#FFFFFF", text: "#FFFFFF" },
];

export const DEFAULT_THEME = PRESETS[0];

export const hexToRgb = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || "");
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mix = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const rgba = (h, a) => `rgba(${hexToRgb(h).join(",")},${a})`;
const lum = (h) => {
  const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOn = (bg) => (lum(bg) > 0.42 ? "#1A140E" : "#FFFFFF");

export function resolveTheme(t) {
  let base;
  if (!t) base = { ...DEFAULT_THEME };
  else if (t.id && t.id !== "custom") base = { ...(PRESETS.find((p) => p.id === t.id) || DEFAULT_THEME) };
  else base = { ...DEFAULT_THEME, ...t, id: "custom", name: "Свои цвета" };
  // производные цвета
  const light = lum(base.bg) > 0.4;
  base.card2 = mix(base.card, base.text, light ? 0.05 : 0.07);
  base.muted = mix(base.text, base.card, 0.42);
  base.onAccent = contrastOn(base.accent);
  base.onBrown = contrastOn(base.brown);
  base.danger = light ? "#C0392B" : "#F28B82";
  base.light = light;
  return base;
}

export function applyTheme(t) {
  const r = document.documentElement.style;
  for (const k of ["bg", "card", "card2", "brown", "accent", "text", "muted", "onAccent", "onBrown", "danger"]) {
    r.setProperty("--" + k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()), t[k]);
  }
  r.setProperty("--ink", hexToRgb(t.text).join(","));
  r.setProperty("--accent-rgb", hexToRgb(t.accent).join(","));
  document.documentElement.dataset.light = t.light ? "1" : "0";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t.bg;
}

// «Металлическая» карточка без фото: переливы из цветов темы
export function cardCanvas(t, w = 1200, h = 760) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, mix(t.brown, "#FFFFFF", 0.35));
  g.addColorStop(0.35, t.brown);
  g.addColorStop(0.6, mix(t.accent, t.brown, 0.4));
  g.addColorStop(1, mix(t.brown, t.card, 0.5));
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // мягкие волны-блики
  x.globalCompositeOperation = "soft-light";
  for (let i = 0; i < 6; i++) {
    const y0 = (h / 6) * i;
    const gr = x.createLinearGradient(0, y0, w, y0 + h / 3);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr;
    x.beginPath();
    x.moveTo(0, y0);
    x.bezierCurveTo(w * 0.3, y0 - h * 0.25, w * 0.6, y0 + h * 0.35, w, y0 - h * 0.05);
    x.lineTo(w, y0 + h * 0.12);
    x.bezierCurveTo(w * 0.6, y0 + h * 0.5, w * 0.3, y0 - h * 0.1, 0, y0 + h * 0.16);
    x.closePath(); x.fill();
  }
  x.globalCompositeOperation = "source-over";
  return c;
}
