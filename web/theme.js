// Тема = градиент a → (mid) → b, однотонный solid и цвет текста поверх градиента ink.
// Для виджетов и картинок resolveTheme отдаёт готовые HEX-цвета (bg, card, brown, accent, text…).

export const PRESETS = [
  { id: "lamp",     name: "Лампа",     a: "#FFD08A", b: "#E08A2E", solid: "#E9A23B", ink: "#1A1206" },
  { id: "graphite", name: "Графит",    a: "#F4F4F6", b: "#A9A9B2", solid: "#D6D6DC", ink: "#111113" },
  { id: "ash",      name: "Пепел",     a: "#EFE9E1", b: "#8C847B", solid: "#C9C0B5", ink: "#171412" },
  { id: "ice",      name: "Лёд",       a: "#E3F6FF", b: "#8FB4FF", solid: "#A9C8FF", ink: "#0B1324" },
  { id: "ocean",    name: "Океан",     a: "#3EE6E0", b: "#3B7BF6", solid: "#3FA9F5", ink: "#FFFFFF" },
  { id: "mint",     name: "Мята",      a: "#B8F5D6", b: "#14B884", solid: "#3FD29C", ink: "#04281B" },
  { id: "sunset",   name: "Закат",     a: "#FFC15E", b: "#FF5F6D", solid: "#FF8A5F", ink: "#FFFFFF" },
  { id: "lava",     name: "Лава",      a: "#FF9A3D", b: "#FF2E3B", solid: "#FF4F3B", ink: "#FFFFFF" },
  { id: "sakura",   name: "Сакура",    a: "#FFD1E4", b: "#FF6FA8", solid: "#FF8FBE", ink: "#2A0B19" },
  { id: "aurora",   name: "Аврора",    a: "#FF7AD9", mid: "#B678FF", b: "#7A8CFF", solid: "#B678FF", ink: "#FFFFFF" },
  { id: "bloom",    name: "Цветение",  a: "#D3DEE4", b: "#70C6E2", solid: "#9FD2E6", ink: "#19252E" },
  { id: "lichen",   name: "Лишайник",  a: "#EBECEE", b: "#C4E326", solid: "#C4E326", ink: "#1D2108" },
  { id: "shore",    name: "Берег",     a: "#FBB45E", b: "#C99379", solid: "#FBB45E", ink: "#251211" },
  { id: "bordeaux", name: "Бордо",     a: "#B69D9F", mid: "#8A5257", b: "#5C2529", solid: "#A0767A", ink: "#FFFFFF" },
  { id: "velvet",   name: "Бархат",    a: "#E8DFD0", mid: "#A86A80", b: "#6E1E3B", solid: "#B06F87", ink: "#FFFFFF" },
];

// старые темы (до Purr) → ближайшие новые
const LEGACY = { coffee: "lamp", night: "aurora", lavender: "aurora", forest: "lichen", paper: "graphite", mono: "graphite" };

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

export const gradOf = (t) => `linear-gradient(100deg, ${t.a} 0%, ${t.mid ? t.mid + " 50%, " : ""}${t.b} 100%)`;

export function resolveTheme(t) {
  let base;
  const id = t && (LEGACY[t.id] || t.id);
  if (!t) base = { ...DEFAULT_THEME };
  else if (id && id !== "custom") base = { ...(PRESETS.find((p) => p.id === id) || DEFAULT_THEME) };
  else {
    // своя тема из двух цветов; старая «своя» тема берёт свой акцент
    const a = /^#[0-9a-f]{6}$/i.test(t.a || "") ? t.a : (t.accent || DEFAULT_THEME.a);
    const b = /^#[0-9a-f]{6}$/i.test(t.b || "") ? t.b : mix(a, "#000000", 0.35);
    base = { id: "custom", name: "Свои", a, b, solid: mix(a, b, 0.5), ink: lum(a) > 0.42 ? "#111113" : "#FFFFFF" };
  }
  base.tint = mix(base.a, "#FFFFFF", 0.3);
  base.grad = gradOf(base);
  // HEX-цвета для виджетов, картинки «поделиться» и нативных частей
  base.bg = "#0B0B0C";
  base.card = "#18181B";
  base.card2 = "#222226";
  base.brown = "#2A2A2F";
  base.text = "#EDEDED";
  base.muted = "#A1A1A6";
  base.accent = base.solid;
  base.onAccent = base.ink;
  base.onBrown = "#EDEDED";
  base.danger = "#FF8B85";
  base.light = false;
  return base;
}

// Цвет карточки и цвет мелких подписей имеют разный фон. Палитры
// виджетов и экспорта от переключения темы приложения не зависят.
export function applyTheme(t, mode = "auto") {
  const systemLight = window.AndroidBridge?.isLightMode?.() ?? matchMedia("(prefers-color-scheme: light)").matches;
  const light = mode === "light" || (mode === "auto" && systemLight);
  window.AndroidBridge?.setLightBars?.(light);
  const root = document.documentElement;
  const set = (k, v) => root.style.setProperty(k, v);
  const solid = t.solid;
  const ink = lum(solid) > 0.179 ? "#000000" : "#ffffff";
  let accent = solid;
  // Контраст 4.5:1 с самой тёмной светлой или самой светлой тёмной поверхностью.
  while (light ? lum(accent) > 0.132 : lum(accent) < 0.36) {
    accent = mix(accent, light ? "#000000" : "#ffffff", 0.1);
  }
  set("--accent", accent);
  set("--accent-rgb", hexToRgb(accent).join(","));
  set("--grad", solid);
  set("--tint", accent);
  set("--on-accent", ink);
  set("--glow", rgba(solid, 0.4));
  set("--glow-soft", rgba(accent, 0.12));
  root.dataset.light = light ? "1" : "0";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = light ? "#f3f4f6" : "#101114";
}
