// Переводы интерфейса: ru / et / en. Язык берётся из настроек (тот же, что для названий предметов).
const STR = {
  ru: { min: "мин", bellsDone: "Уроки на сегодня закончились", toFirst: "До первого урока", toLesson: "Перемена · до урока", toBell: "До звонка" },
  et: { min: "min", bellsDone: "Tänased tunnid on läbi", toFirst: "Esimese tunnini", toLesson: "Vahetund · tunnini", toBell: "Kellani" },
  en: { min: "min", bellsDone: "No more lessons today", toFirst: "Until first lesson", toLesson: "Break · until lesson", toBell: "Until the bell" },
};
let lang = "ru";
export const setLang = (l) => { lang = STR[l] ? l : "ru"; document.documentElement.lang = lang; };
export const getLang = () => lang;
export function t(key, ...args) {
  let v = (STR[lang] && STR[lang][key]) ?? STR.ru[key] ?? key;
  if (typeof v === "function") v = v(...args);
  return v;
}
export function addStrings(table) {
  for (const l of Object.keys(table)) STR[l] = Object.assign(STR[l] || {}, table[l]);
}
