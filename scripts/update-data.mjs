// Скачивает справочник и текущее расписание (с заменами) всех классов всех школ из schools.txt
// в папку <сайт>/data/<школа>/. Запуск: node scripts/update-data.mjs <папка-сайта>
import fs from "node:fs";
import path from "node:path";
import { makePost, fetchBase, fetchCurrent, parseEduLink } from "../web/core.js";

const out = process.argv[2] || "web";
const hosts = [...new Set(
  fs.readFileSync(new URL("../schools.txt", import.meta.url), "utf8")
    .split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
    .map((l) => parseEduLink(l)).filter(Boolean).map((x) => x.host),
)];

const transport = async (url, body) => {
  const waits = [5000, 15000, 30000];
  for (let i = 0; i <= waits.length; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body });
      const text = await r.text();
      if (r.ok && text.startsWith("{")) return text;
      console.error(`  ${r.status} ${url.split("?")[1]} → ${text.slice(0, 160).replace(/\s+/g, " ")}`);
    } catch (e) {
      console.error("  сеть:", e.message, e.cause ? `(${e.cause.code || ""} ${e.cause.message || e.cause})` : "");
    }
    if (i < waits.length) await new Promise((res) => setTimeout(res, waits[i]));
  }
  throw new Error("EduPage не отвечает: " + url);
};

// Если EduPage временно не отвечает — берём прошлые данные с уже опубликованного сайта
const PREVIOUS = process.env.PREVIOUS_SITE || "";
async function restorePrevious(host) {
  if (!PREVIOUS) return 0;
  try {
    const get = async (p) => { const r = await fetch(`${PREVIOUS}/data/${host}/${p}`); if (!r.ok) throw new Error(r.status); return r.text(); };
    const dir = path.join(out, "data", host);
    fs.mkdirSync(path.join(dir, "cur"), { recursive: true });
    const baseText = await get("base.json");
    fs.writeFileSync(path.join(dir, "base.json"), baseText);
    let n = 0;
    for (const c of JSON.parse(baseText).classes) {
      try { fs.writeFileSync(path.join(dir, "cur", c.id + ".json"), await get(`cur/${encodeURIComponent(c.id)}.json`)); n++; } catch {}
    }
    console.log(`${host}: EduPage недоступен, взяты прошлые данные (${n} классов)`);
    return n;
  } catch (e) {
    console.error(host, "прошлых данных нет:", e.message);
    return 0;
  }
}

let total = 0;
const index = [];
for (const host of hosts) {
  try {
    const post = makePost(transport, host);
    // Справочник (тяжёлый запрос) — не чаще раза в сутки: берём с опубликованного сайта, если свежий
    let base = null;
    if (PREVIOUS) {
      try {
        const r = await fetch(`${PREVIOUS}/data/${host}/base.json`);
        if (r.ok) {
          const b = await r.json();
          if (Date.now() - b.fetched < 24 * 3600e3) { base = b; console.log(`${host}: справочник с сайта (свежий)`); }
        }
      } catch {}
    }
    if (!base) base = await fetchBase(post);
    const dir = path.join(out, "data", host);
    fs.mkdirSync(path.join(dir, "cur"), { recursive: true });
    fs.writeFileSync(path.join(dir, "base.json"), JSON.stringify(base));
    let ok = 0;
    for (const c of base.classes) {
      try {
        fs.writeFileSync(path.join(dir, "cur", c.id + ".json"), JSON.stringify(await fetchCurrent(post, c.id)));
        ok++;
      } catch (e) {
        console.error(host, "класс", c.name, e.message);
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    total += ok;
    index.push({ host, classes: base.classes.length, updated: Date.now() });
    console.log(`${host}: ${ok}/${base.classes.length} классов, расписание «${base.ttName}»`);
  } catch (e) {
    console.error(host, "ошибка:", e.message);
    const n = await restorePrevious(host);
    if (n) { total += n; index.push({ host, classes: n, updated: null }); }
  }
}
fs.mkdirSync(path.join(out, "data"), { recursive: true });
fs.writeFileSync(path.join(out, "data", "schools.json"), JSON.stringify(index));
if (!total) console.error("::warning::EduPage сейчас не отвечает — сайт опубликован без новых данных, попробуем в следующий раз");
