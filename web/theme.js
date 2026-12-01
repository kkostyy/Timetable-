// Темы (палитры) и свои цвета. Одна и та же тема красит сайт и виджеты.

export const PRESETS = [
  { id: "gold",     name: "Золото",   bgA: "#B8862E", bgB: "#6E4716", glass: "#1C1814", glassAlpha: 0.30, accent: "#FFB340", text: "#FFFFFF" },
  { id: "night",    name: "Ночь",     bgA: "#1E1B3A", bgB: "#07070C", glass: "#FFFFFF", glassAlpha: 0.07, accent: "#8B7CFF", text: "#FFFFFF" },
  { id: "ocean",    name: "Океан",    bgA: "#2E86DE", bgB: "#0B2E59", glass: "#04182F", glassAlpha: 0.25, accent: "#4DD4FF", text: "#FFFFFF" },
  { id: "mint",     name: "Мята",     bgA: "#2BB39A", bgB: "#0E5E62", glass: "#06302F", glassAlpha: 0.25, accent: "#B6FF7A", text: "#FFFFFF" },
  { id: "sunset",   name: "Закат",    bgA: "#FF7E5F", bgB: "#6A3093", glass: "#2A0E2E", glassAlpha: 0.22, accent: "#FFD166", text: "#FFFFFF" },
  { id: "sakura",   name: "Сакура",   bgA: "#F4A6BD", bgB: "#9B5A8F", glass: "#3A1430", glassAlpha: 0.20, accent: "#FFE3EC", text: "#FFFFFF" },
  { id: "lavender", name: "Лаванда",  bgA: "#B9A7F5", bgB: "#5B4BB4", glass: "#1E1650", glassAlpha: 0.22, accent: "#FFE066", text: "#FFFFFF" },
  { id: "forest",   name: "Лес",      bgA: "#4E6E45", bgB: "#16231A", glass: "#0B140D", glassAlpha: 0.28, accent: "#C7E37B", text: "#FFFFFF" },
  { id: "paper",    name: "Бумага",   bgA: "#F4ECDD", bgB: "#D8C6A5", glass: "#FFFFFF", glassAlpha: 0.55, accent: "#C2410C", text: "#2A1D0C" },
  { id: "mono",     name: "Графит",   bgA: "#3A3A3C", bgB: "#0E0E10", glass: "#FFFFFF", glassAlpha: 0.08, accent: "#FFFFFF", text: "#FFFFFF" },
];

export const DEFAULT_THEME = PRESETS[0];

export function resolveTheme(t) {
  if (!t) return { ...DEFAULT_THEME };
  if (t.id && t.id !== "custom") return { ...(PRESETS.find((p) => p.id === t.id) || DEFAULT_THEME) };
  return { ...DEFAULT_THEME, ...t, id: "custom", name: "Свои цвета" };
}

export const hexToRgb = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || "");
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgba = (h, a) => `rgba(${hexToRgb(h).join(",")},${a})`;
const lum = (h) => {
  const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const isDarkText = (t) => lum(t.text) < 0.4;
// Цвет текста на акценте (чёрный или белый — что контрастнее)
export const onAccent = (t) => (lum(t.accent) > 0.45 ? "#1A1208" : "#FFFFFF");

export function applyTheme(t) {
  const r = document.documentElement.style;
  const ink = hexToRgb(t.text).join(",");
  r.setProperty("--bg-a", t.bgA);
  r.setProperty("--bg-b", t.bgB);
  r.setProperty("--text", t.text);
  r.setProperty("--ink", ink);
  r.setProperty("--glass", rgba(t.glass, t.glassAlpha));
  r.setProperty("--accent", t.accent);
  r.setProperty("--on-accent", onAccent(t));
  r.setProperty("--shade", isDarkText(t) ? "none" : "0 1px 2px rgba(0,0,0,.3)");
  r.setProperty("--sheet", rgba(t.bgB, 0.84));
  document.documentElement.dataset.ink = isDarkText(t) ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t.bgB;
}

// Фон для виджета без фото: градиент темы (холст)
export function gradientCanvas(t, w = 1200, h = 1200) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, t.bgA); g.addColorStop(1, t.bgB);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  return c;
}
