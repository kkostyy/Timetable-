// Собирает scriptable/Uroki.js из шаблона: подставляет иконки и словарь из web/.
import fs from "node:fs";
const root = new URL("..", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const icons = JSON.parse(read("web/icons.json"));
const dict = JSON.parse(read("web/dict.json"));
const out = read("scriptable/Uroki.template.js")
  .replace("/*ICONS*/null", JSON.stringify({ icons: icons.icons, map: icons.map }))
  .replace("/*DICT*/null", JSON.stringify({ ru: dict.ru, en: dict.en }));
fs.writeFileSync(new URL("scriptable/Uroki.js", root), out);
console.log("scriptable/Uroki.js:", Math.round(out.length / 1024), "КБ");
