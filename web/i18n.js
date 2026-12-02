// Переводы интерфейса: ru / et / en. Язык берётся из настроек (тот же, что для названий предметов).
const STR = {
  ru: { min: "мин", bellsDone: "Уроки на сегодня закончились", toFirst: "До первого урока", toLesson: "Перемена · до урока", toBell: "До звонка", withFriend: "С другом", pickFriend: "Выбери класс друга — покажу общие окна и уроки вместе.", friendClass: "Класс друга", bothFree: "оба свободны", together: "вместе", free: "окно", commonFree: "общих окон", togetherCnt: "уроков вместе", endTimes: "конец: ты / друг", me: "Я", noLessons: "В этот день уроков нет", loading: "Загружаю…", noNet: "Нет связи" },
  et: { min: "min", bellsDone: "Tänased tunnid on läbi", toFirst: "Esimese tunnini", toLesson: "Vahetund · tunnini", toBell: "Kellani", withFriend: "Sõbraga", pickFriend: "Vali sõbra klass — näitan ühiseid aknaid ja ühiseid tunde.", friendClass: "Sõbra klass", bothFree: "mõlemad vabad", together: "koos", free: "aken", commonFree: "ühist akent", togetherCnt: "tundi koos", endTimes: "lõpp: sina / sõber", me: "Mina", noLessons: "Sel päeval tunde pole", loading: "Laadin…", noNet: "Ühendus puudub" },
  en: { min: "min", bellsDone: "No more lessons today", toFirst: "Until first lesson", toLesson: "Break · until lesson", toBell: "Until the bell", withFriend: "With a friend", pickFriend: "Pick your friend's class — I'll show shared free periods and lessons together.", friendClass: "Friend's class", bothFree: "both free", together: "together", free: "free", commonFree: "shared free", togetherCnt: "lessons together", endTimes: "end: you / friend", me: "Me", noLessons: "No lessons this day", loading: "Loading…", noNet: "No connection" },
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
