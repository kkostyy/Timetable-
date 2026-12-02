// Виджет «Уроки» для Scriptable (iPhone). Расписание EduPage с заменами.
// Размеры: маленький, средний, большой.  Сайт: https://kkostyy.github.io/Timetable-/
//
// КАК ПОЛЬЗОВАТЬСЯ
// 1. Скопируй весь этот текст в новый скрипт Scriptable и нажми ▶.
// 2. «Школа» — вставь любую ссылку на расписание EduPage (по умолчанию mreal).
// 3. «Класс и группы», «Тема», «Фото фона» — по желанию.
// 4. Экран Домой → зажать → «+» → Scriptable → выбрать этот скрипт.
//    В поле «Parameter» можно написать класс (например 7a) — тогда этот виджет всегда его.
//
// Этот файл собирается из scriptable/Uroki.template.js (иконки и словарь — из web/).

const CHECK_EVERY_MIN = 30;
const NOTIFY_CHANGES = true;

// ================= ИКОНКИ И СЛОВАРЬ (подставляются при сборке) =================
const ICONS = {"icons":{"book":"M7 3 L17 3 C18.1 3 19 3.9 19 5 L19 19 C19 20.1 18.1 21 17 21 L7 21 C5.9 21 5 20.1 5 19 L5 5 C5 3.9 5.9 3 7 3 Z M8.5 3 L8.5 21 M11.5 8 L16 8 M11.5 11 L15 11","literature":"M12 6 C9 4.5 6 4.5 3 5.5 L3 19 C6 18 9 18 12 19.5 C15 18 18 18 21 19 L21 5.5 C18 4.5 15 4.5 12 6 Z M12 6 L12 19.5","russian":"M4 20 L5 15.5 L15.5 5 C16.3 4.2 17.7 4.2 18.5 5 L19 5.5 C19.8 6.3 19.8 7.7 19 8.5 L8.5 19 Z M13.5 7 L17 10.5 M12 20 L20 20","estonian":"M6 4 L18 4 C19.1 4 20 4.9 20 6 L20 14 C20 15.1 19.1 16 18 16 L11 16 L7 19.5 L7 16 L6 16 C4.9 16 4 15.1 4 14 L4 6 C4 4.9 4.9 4 6 4 Z M7.5 7.5 L16.5 7.5 M7.5 10 L16.5 10 M7.5 12.5 L13 12.5","english":"M6 4 L18 4 C19.1 4 20 4.9 20 6 L20 14 C20 15.1 19.1 16 18 16 L11 16 L7 19.5 L7 16 L6 16 C4.9 16 4 15.1 4 14 L4 6 C4 4.9 4.9 4 6 4 Z M9 13 L12 7 L15 13 M10.2 11 L13.8 11","german":"M6 4 L18 4 C19.1 4 20 4.9 20 6 L20 14 C20 15.1 19.1 16 18 16 L11 16 L7 19.5 L7 16 L6 16 C4.9 16 4 15.1 4 14 L4 6 C4 4.9 4.9 4 6 4 Z M10 7 L10 13 L11.5 13 C13.5 13 14.5 11.8 14.5 10 C14.5 8.2 13.5 7 11.5 7 Z","math":"M8 5.5 L8 10.5 M5.5 8 L10.5 8 M13.5 8 L18.5 8 M6 14 L10 18 M10 14 L6 18 M13.5 14.8 L18.5 14.8 M13.5 17.2 L18.5 17.2","geometry":"M4 20 L4 5 L19 20 Z M7 17 L7 12 L12 17 Z M4 9 L6 9 M4 13 L5.5 13","chart":"M4 20 L20 20 M7 17 L7 12 M12 17 L12 8 M17 17 L17 5","history":"M4 9 L12 4 L20 9 Z M5 20 L19 20 M4 22 L20 22 M7 11.5 L7 18 M12 11.5 L12 18 M17 11.5 L17 18","society":"M12 4 L12 20 M8 20 L16 20 M5 7 L19 7 M3 13 L5 7 L7 13 M3 13 C3.5 15 6.5 15 7 13 M17 13 L19 7 L21 13 M17 13 C17.5 15 20.5 15 21 13","human":"M15.5 7.5 C15.5 9.43 13.93 11 12 11 C10.07 11 8.5 9.43 8.5 7.5 C8.5 5.57 10.07 4 12 4 C13.93 4 15.5 5.57 15.5 7.5 Z M5.5 20.5 C5.5 15.8 8.4 13.5 12 13.5 C15.6 13.5 18.5 15.8 18.5 20.5","family":"M4 11 L12 4 L20 11 M6 9.5 L6 20 L18 20 L18 9.5 M10 20 L10 15 L14 15 L14 20","pe":"M20.5 12 C20.5 16.69 16.69 20.5 12 20.5 C7.31 20.5 3.5 16.69 3.5 12 C3.5 7.31 7.31 3.5 12 3.5 C16.69 3.5 20.5 7.31 20.5 12 Z M3.5 12 L20.5 12 M12 3.5 L12 20.5 M6 6 C8.8 8.8 8.8 15.2 6 18 M18 6 C15.2 8.8 15.2 15.2 18 18","swim":"M3 16 C5 14.5 7 14.5 9 16 C11 17.5 13 17.5 15 16 C17 14.5 19 14.5 21 16 M3 20 C5 18.5 7 18.5 9 20 C11 21.5 13 21.5 15 20 C17 18.5 19 18.5 21 20 M6 12 L10 8.5 L13.5 11.5 M18.5 7.5 C18.5 8.6 17.6 9.5 16.5 9.5 C15.4 9.5 14.5 8.6 14.5 7.5 C14.5 6.4 15.4 5.5 16.5 5.5 C17.6 5.5 18.5 6.4 18.5 7.5 Z","stopwatch":"M19 13.5 C19 17.37 15.87 20.5 12 20.5 C8.13 20.5 5 17.37 5 13.5 C5 9.63 8.13 6.5 12 6.5 C15.87 6.5 19 9.63 19 13.5 Z M12 13.5 L12 10 M10 3 L14 3 M12 3 L12 6.5 M18 7.5 L19.5 6","physics":"M21 12 C21 13.99 16.97 15.6 12 15.6 C7.03 15.6 3 13.99 3 12 C3 10.01 7.03 8.4 12 8.4 C16.97 8.4 21 10.01 21 12 Z M16.5 19.79 C14.78 20.79 11.37 18.1 8.88 13.8 C6.4 9.5 5.78 5.2 7.5 4.21 C9.22 3.21 12.63 5.9 15.12 10.2 C17.6 14.5 18.22 18.8 16.5 19.79 Z M7.5 19.79 C5.78 18.8 6.4 14.5 8.88 10.2 C11.37 5.9 14.78 3.21 16.5 4.21 C18.22 5.2 17.6 9.5 15.12 13.8 C12.63 18.1 9.22 20.79 7.5 19.79 Z M13.2 12 C13.2 12.66 12.66 13.2 12 13.2 C11.34 13.2 10.8 12.66 10.8 12 C10.8 11.34 11.34 10.8 12 10.8 C12.66 10.8 13.2 11.34 13.2 12 Z","chemistry":"M9.5 3 L14.5 3 M10.5 3 L10.5 9 L5 18.5 C4.3 19.7 5.2 21 6.5 21 L17.5 21 C18.8 21 19.7 19.7 19 18.5 L13.5 9 L13.5 3 M7.4 15 L16.6 15","biology":"M5 19 C5 10 10 5 19 5 C19 14 14 19 5 19 Z M5 19 L14 10 M10 14 L13 14 M12 12 L12 9","geography":"M20.5 12 C20.5 16.69 16.69 20.5 12 20.5 C7.31 20.5 3.5 16.69 3.5 12 C3.5 7.31 7.31 3.5 12 3.5 C16.69 3.5 20.5 7.31 20.5 12 Z M15.8 12 C15.8 16.69 14.1 20.5 12 20.5 C9.9 20.5 8.2 16.69 8.2 12 C8.2 7.31 9.9 3.5 12 3.5 C14.1 3.5 15.8 7.31 15.8 12 Z M3.5 12 L20.5 12 M4.8 8 L19.2 8 M4.8 16 L19.2 16","nature":"M12 20 L12 11 M12 13 C12 9.5 9.5 7 6 7 C6 10.5 8.5 13 12 13 M12 11 C12 7 14.5 4.5 18.5 4.5 C18.5 8.5 16 11 12 11 M7 20 L17 20","science":"M17 10.5 C17 14.09 14.09 17 10.5 17 C6.91 17 4 14.09 4 10.5 C4 6.91 6.91 4 10.5 4 C14.09 4 17 6.91 17 10.5 Z M15.3 15.3 L20.5 20.5 M8 12.5 C8.8 10 10 8.8 12.5 8","music":"M9 18 L9 6 L19 4 L19 16 M9 9.5 L19 7.5 M9 18 C9 19.38 7.88 20.5 6.5 20.5 C5.12 20.5 4 19.38 4 18 C4 16.62 5.12 15.5 6.5 15.5 C7.88 15.5 9 16.62 9 18 Z M19 16 C19 17.38 17.88 18.5 16.5 18.5 C15.12 18.5 14 17.38 14 16 C14 14.62 15.12 13.5 16.5 13.5 C17.88 13.5 19 14.62 19 16 Z","computer":"M6.5 5 L17.5 5 C18.33 5 19 5.67 19 6.5 L19 13.5 C19 14.33 18.33 15 17.5 15 L6.5 15 C5.67 15 5 14.33 5 13.5 L5 6.5 C5 5.67 5.67 5 6.5 5 Z M3 19 L5 15.5 L19 15.5 L21 19 Z","code":"M8 8 L4 12 L8 16 M16 8 L20 12 L16 16 M13.5 6 L10.5 18","tech":"M8 4 L17 4 C18.1 4 19 4.9 19 6 L19 7 C19 8.1 18.1 9 17 9 L8 9 C6.6 9 5 7.9 5 6.5 C5 5.1 6.6 4 8 4 Z M11.5 9 L11.5 20 C11.5 20.6 11.9 21 12.5 21 C13.1 21 13.5 20.6 13.5 20 L13.5 9","art":"M12 3 C7 3 3 6.8 3 11.5 C3 16.2 7 20 11.5 20 C13 20 13.5 19 13 17.8 C12.4 16.4 13.3 15 14.8 15 L17 15 C19.2 15 21 13.2 21 11 C21 6.6 17 3 12 3 Z M8.7 11 C8.7 11.66 8.16 12.2 7.5 12.2 C6.84 12.2 6.3 11.66 6.3 11 C6.3 10.34 6.84 9.8 7.5 9.8 C8.16 9.8 8.7 10.34 8.7 11 Z M10.7 7 C10.7 7.66 10.16 8.2 9.5 8.2 C8.84 8.2 8.3 7.66 8.3 7 C8.3 6.34 8.84 5.8 9.5 5.8 C10.16 5.8 10.7 6.34 10.7 7 Z M15.2 6.5 C15.2 7.16 14.66 7.7 14 7.7 C13.34 7.7 12.8 7.16 12.8 6.5 C12.8 5.84 13.34 5.3 14 5.3 C14.66 5.3 15.2 5.84 15.2 6.5 Z M18.7 10 C18.7 10.66 18.16 11.2 17.5 11.2 C16.84 11.2 16.3 10.66 16.3 10 C16.3 9.34 16.84 8.8 17.5 8.8 C18.16 8.8 18.7 9.34 18.7 10 Z","bell":"M6 17 L6 11 C6 7.7 8.7 5 12 5 C15.3 5 18 7.7 18 11 L18 17 M4 17 L20 17 M10 20 C10.5 21.2 13.5 21.2 14 20 M12 3 L12 5","speech":"M6 4 L18 4 C19.1 4 20 4.9 20 6 L20 14 C20 15.1 19.1 16 18 16 L11 16 L7 19.5 L7 16 L6 16 C4.9 16 4 15.1 4 14 L4 6 C4 4.9 4.9 4 6 4 Z M9.4 10 C9.4 10.5 9 10.9 8.5 10.9 C8 10.9 7.6 10.5 7.6 10 C7.6 9.5 8 9.1 8.5 9.1 C9 9.1 9.4 9.5 9.4 10 Z M12.9 10 C12.9 10.5 12.5 10.9 12 10.9 C11.5 10.9 11.1 10.5 11.1 10 C11.1 9.5 11.5 9.1 12 9.1 C12.5 9.1 12.9 9.5 12.9 10 Z M16.4 10 C16.4 10.5 16 10.9 15.5 10.9 C15 10.9 14.6 10.5 14.6 10 C14.6 9.5 15 9.1 15.5 9.1 C16 9.1 16.4 9.5 16.4 10 Z","library":"M4.8 4 L7.2 4 C7.64 4 8 4.36 8 4.8 L8 19.2 C8 19.64 7.64 20 7.2 20 L4.8 20 C4.36 20 4 19.64 4 19.2 L4 4.8 C4 4.36 4.36 4 4.8 4 Z M10.3 6 L12.7 6 C13.14 6 13.5 6.36 13.5 6.8 L13.5 19.2 C13.5 19.64 13.14 20 12.7 20 L10.3 20 C9.86 20 9.5 19.64 9.5 19.2 L9.5 6.8 C9.5 6.36 9.86 6 10.3 6 Z M15 7.2 L18.6 6.4 L21.2 19 L17.6 19.8 Z M4 8 L8 8 M9.5 10 L13.5 10","finance":"M20.5 12 C20.5 16.69 16.69 20.5 12 20.5 C7.31 20.5 3.5 16.69 3.5 12 C3.5 7.31 7.31 3.5 12 3.5 C16.69 3.5 20.5 7.31 20.5 12 Z M15 8.6 C14.2 7.6 13.1 7 12 7 C9.8 7 8 9.2 8 12 C8 14.8 9.8 17 12 17 C13.1 17 14.2 16.4 15 15.4 M6.5 10.8 L12 10.8 M6.5 13.2 L12 13.2","defense":"M12 3 L19.5 6 L19.5 11.5 C19.5 16 16.3 19.6 12 21 C7.7 19.6 4.5 16 4.5 11.5 L4.5 6 Z M9 12 L11.2 14.2 L15.3 10","career":"M5.5 7.5 L18.5 7.5 C19.6 7.5 20.5 8.4 20.5 9.5 L20.5 17.5 C20.5 18.6 19.6 19.5 18.5 19.5 L5.5 19.5 C4.4 19.5 3.5 18.6 3.5 17.5 L3.5 9.5 C3.5 8.4 4.4 7.5 5.5 7.5 Z M9 7.5 L9 5.5 C9 4.7 9.7 4 10.5 4 L13.5 4 C14.3 4 15 4.7 15 5.5 L15 7.5 M3.5 12.5 L20.5 12.5 M11 12.5 L11 14.5 L13 14.5 L13 12.5","lunch":"M18 12 C18 15.04 15.54 17.5 12.5 17.5 C9.46 17.5 7 15.04 7 12 C7 8.96 9.46 6.5 12.5 6.5 C15.54 6.5 18 8.96 18 12 Z M15.3 12 C15.3 13.55 14.05 14.8 12.5 14.8 C10.95 14.8 9.7 13.55 9.7 12 C9.7 10.45 10.95 9.2 12.5 9.2 C14.05 9.2 15.3 10.45 15.3 12 Z M4 4 L4 10 M2.8 4 L2.8 8.3 C2.8 9.3 3.3 10 4 10 C4.7 10 5.2 9.3 5.2 8.3 L5.2 4 M4 10 L4 20 M21 20 L21 4 C19.6 5.4 19.2 9 19.6 12 L21 12","break":"M5 9 L16 9 L16 15 C16 17.8 13.8 20 11 20 L10 20 C7.2 20 5 17.8 5 15 Z M16 11 L17.5 11 C18.9 11 20 12.1 20 13.5 C20 14.9 18.9 16 17.5 16 L16 16 M8.5 3.5 C9.5 4.5 7.5 5.5 8.5 6.5 M12.5 3.5 C13.5 4.5 11.5 5.5 12.5 6.5","choir":"M12 3 L12 3 C13.66 3 15 4.34 15 6 L15 10 C15 11.66 13.66 13 12 13 L12 13 C10.34 13 9 11.66 9 10 L9 6 C9 4.34 10.34 3 12 3 Z M6 11 C6 14.3 8.7 17 12 17 C15.3 17 18 14.3 18 11 M12 17 L12 21 M9 21 L15 21","club":"M12 3.5 L14.35 9.26 L20.56 9.72 L15.8 13.74 L17.29 19.78 L12 16.5 L6.71 19.78 L8.2 13.74 L3.44 9.72 L9.65 9.26 Z","help":"M9 17 C9 15 8 14 7.3 13 C6.5 11.9 6 10.6 6 9.2 C6 5.8 8.7 3 12 3 C15.3 3 18 5.8 18 9.2 C18 10.6 17.5 11.9 16.7 13 C16 14 15 15 15 17 Z M9.5 20 L14.5 20 M10.5 22 L13.5 22","traffic":"M11 2.5 L13 2.5 C14.66 2.5 16 3.84 16 5.5 L16 18.5 C16 20.16 14.66 21.5 13 21.5 L11 21.5 C9.34 21.5 8 20.16 8 18.5 L8 5.5 C8 3.84 9.34 2.5 11 2.5 Z M13.6 7 C13.6 7.88 12.88 8.6 12 8.6 C11.12 8.6 10.4 7.88 10.4 7 C10.4 6.12 11.12 5.4 12 5.4 C12.88 5.4 13.6 6.12 13.6 7 Z M13.6 12 C13.6 12.88 12.88 13.6 12 13.6 C11.12 13.6 10.4 12.88 10.4 12 C10.4 11.12 11.12 10.4 12 10.4 C12.88 10.4 13.6 11.12 13.6 12 Z M13.6 17 C13.6 17.88 12.88 18.6 12 18.6 C11.12 18.6 10.4 17.88 10.4 17 C10.4 16.12 11.12 15.4 12 15.4 C12.88 15.4 13.6 16.12 13.6 17 Z","city":"M3 21 L21 21 M5 21 L5 9 L11 9 L11 21 M11 21 L11 4 L19 4 L19 21 M14 8 L16 8 M14 12 L16 12 M14 16 L16 16 M7.5 13 L8.5 13 M7.5 17 L8.5 17","group":"M12 8 C12 9.66 10.66 11 9 11 C7.34 11 6 9.66 6 8 C6 6.34 7.34 5 9 5 C10.66 5 12 6.34 12 8 Z M3.5 19 C3.5 15.4 6 13.5 9 13.5 C12 13.5 14.5 15.4 14.5 19 M16 5.5 C17.7 5.5 19 6.8 19 8.5 C19 10.2 17.7 11.5 16 11.5 M17 13.8 C19.2 14.3 20.5 16.2 20.5 19","ui_home":"M4 10.5 L12 4 L20 10.5 L20 18.5 C20 19.6 19.1 20.5 18 20.5 L6 20.5 C4.9 20.5 4 19.6 4 18.5 Z M9.5 20.5 L9.5 15 L14.5 15 L14.5 20.5","ui_calendar":"M6.5 5 L17.5 5 C19.16 5 20.5 6.34 20.5 8 L20.5 17.5 C20.5 19.16 19.16 20.5 17.5 20.5 L6.5 20.5 C4.84 20.5 3.5 19.16 3.5 17.5 L3.5 8 C3.5 6.34 4.84 5 6.5 5 Z M3.5 10 L20.5 10 M8 3 L8 7 M16 3 L16 7 M7.5 14 L9 14 M11.25 14 L12.75 14 M15 14 L16.5 14 M7.5 17 L9 17 M11.25 17 L12.75 17","ui_swap":"M4 8 L18 8 M14.5 4.5 L18 8 L14.5 11.5 M20 16 L6 16 M9.5 12.5 L6 16 L9.5 19.5","ui_list":"M5.5 3.5 L8.5 3.5 C9.6 3.5 10.5 4.4 10.5 5.5 L10.5 8.5 C10.5 9.6 9.6 10.5 8.5 10.5 L5.5 10.5 C4.4 10.5 3.5 9.6 3.5 8.5 L3.5 5.5 C3.5 4.4 4.4 3.5 5.5 3.5 Z M15.5 3.5 L18.5 3.5 C19.6 3.5 20.5 4.4 20.5 5.5 L20.5 8.5 C20.5 9.6 19.6 10.5 18.5 10.5 L15.5 10.5 C14.4 10.5 13.5 9.6 13.5 8.5 L13.5 5.5 C13.5 4.4 14.4 3.5 15.5 3.5 Z M5.5 13.5 L8.5 13.5 C9.6 13.5 10.5 14.4 10.5 15.5 L10.5 18.5 C10.5 19.6 9.6 20.5 8.5 20.5 L5.5 20.5 C4.4 20.5 3.5 19.6 3.5 18.5 L3.5 15.5 C3.5 14.4 4.4 13.5 5.5 13.5 Z M15.5 13.5 L18.5 13.5 C19.6 13.5 20.5 14.4 20.5 15.5 L20.5 18.5 C20.5 19.6 19.6 20.5 18.5 20.5 L15.5 20.5 C14.4 20.5 13.5 19.6 13.5 18.5 L13.5 15.5 C13.5 14.4 14.4 13.5 15.5 13.5 Z","ui_gear":"M15 12 C15 13.66 13.66 15 12 15 C10.34 15 9 13.66 9 12 C9 10.34 10.34 9 12 9 C13.66 9 15 10.34 15 12 Z M12 2.8 L12 5.2 M12 18.8 L12 21.2 M2.8 12 L5.2 12 M18.8 12 L21.2 12 M5.5 5.5 L7.2 7.2 M16.8 16.8 L18.5 18.5 M5.5 18.5 L7.2 16.8 M16.8 7.2 L18.5 5.5 M18.8 12 C18.8 15.76 15.76 18.8 12 18.8 C8.24 18.8 5.2 15.76 5.2 12 C5.2 8.24 8.24 5.2 12 5.2 C15.76 5.2 18.8 8.24 18.8 12 Z","ui_dots":"M8 4 L16 4 C18.21 4 20 5.79 20 8 L20 16 C20 18.21 18.21 20 16 20 L8 20 C5.79 20 4 18.21 4 16 L4 8 C4 5.79 5.79 4 8 4 Z M8.5 12 L8.6 12 M12 12 L12.1 12 M15.4 12 L15.5 12","ui_back":"M19 12 L5 12 M11 6 L5 12 L11 18","ui_arrow":"M5 12 L19 12 M13 6 L19 12 L13 18","ui_refresh":"M20 11 C19.5 7 16.1 4 12 4 C7.6 4 4 7.6 4 12 C4 16.4 7.6 20 12 20 C15 20 17.6 18.4 19 16 M20 4 L20 11 L13 11","ui_filter":"M4 7 L14 7 M18 7 L20 7 M4 17 L6 17 M10 17 L20 17 M18 7 C18 8.1 17.1 9 16 9 C14.9 9 14 8.1 14 7 C14 5.9 14.9 5 16 5 C17.1 5 18 5.9 18 7 Z M10 17 C10 18.1 9.1 19 8 19 C6.9 19 6 18.1 6 17 C6 15.9 6.9 15 8 15 C9.1 15 10 15.9 10 17 Z","ui_image":"M6.5 4.5 L17.5 4.5 C19.16 4.5 20.5 5.84 20.5 7.5 L20.5 16.5 C20.5 18.16 19.16 19.5 17.5 19.5 L6.5 19.5 C4.84 19.5 3.5 18.16 3.5 16.5 L3.5 7.5 C3.5 5.84 4.84 4.5 6.5 4.5 Z M3.5 16 L8.5 11 L13 15.5 L15.5 13 L20.5 18 M17.1 9 C17.1 9.88 16.38 10.6 15.5 10.6 C14.62 10.6 13.9 9.88 13.9 9 C13.9 8.12 14.62 7.4 15.5 7.4 C16.38 7.4 17.1 8.12 17.1 9 Z","ui_plus":"M12 5 L12 19 M5 12 L19 12","ui_share":"M12 3.5 L12 14 M7.5 8 L12 3.5 L16.5 8 M8 11 L6.5 11 C5.4 11 4.5 11.9 4.5 13 L4.5 18.5 C4.5 19.6 5.4 20.5 6.5 20.5 L17.5 20.5 C18.6 20.5 19.5 19.6 19.5 18.5 L19.5 13 C19.5 11.9 18.6 11 17.5 11 L16 11","ui_star":"M12 3.5 L14.6 8.8 L20.4 9.6 L16.2 13.7 L17.2 19.5 L12 16.8 L6.8 19.5 L7.8 13.7 L3.6 9.6 L9.4 8.8 Z","ui_clock":"M20.5 12 C20.5 16.69 16.69 20.5 12 20.5 C7.31 20.5 3.5 16.69 3.5 12 C3.5 7.31 7.31 3.5 12 3.5 C16.69 3.5 20.5 7.31 20.5 12 Z M12 7.5 L12 12 L15 14","ui_link":"M10 14 L14 10 M8.5 11.5 L6.5 13.5 C5 15 5 17.5 6.5 19 C8 20.5 10.5 20.5 12 19 L14 17 M15.5 12.5 L17.5 10.5 C19 9 19 6.5 17.5 5 C16 3.5 13.5 3.5 12 5 L10 7","ui_palette":"M12 3 C7 3 3 6.8 3 11.5 C3 16.2 7 20 11.5 20 C13 20 13.5 19 13 17.8 C12.4 16.4 13.3 15 14.8 15 L17 15 C19.2 15 21 13.2 21 11 C21 6.6 17 3 12 3 Z M9.2 10 C9.2 10.66 8.66 11.2 8 11.2 C7.34 11.2 6.8 10.66 6.8 10 C6.8 9.34 7.34 8.8 8 8.8 C8.66 8.8 9.2 9.34 9.2 10 Z M13.2 7 C13.2 7.66 12.66 8.2 12 8.2 C11.34 8.2 10.8 7.66 10.8 7 C10.8 6.34 11.34 5.8 12 5.8 C12.66 5.8 13.2 6.34 13.2 7 Z M17.2 9.5 C17.2 10.16 16.66 10.7 16 10.7 C15.34 10.7 14.8 10.16 14.8 9.5 C14.8 8.84 15.34 8.3 16 8.3 C16.66 8.3 17.2 8.84 17.2 9.5 Z","ui_school":"M2.5 9 L12 4.5 L21.5 9 L12 13.5 Z M6.5 11 L6.5 16 C6.5 17.5 9 19 12 19 C15 19 17.5 17.5 17.5 16 L17.5 11 M21.5 9 L21.5 14"},"map":[["обед","lunch"],["soogi","lunch"],["перемена","break"],["vahetund","break"],["хор","choir"],["koor","choir"],["кружок","club"],["ringitund","club"],["эстонск","estonian"],["eesti","estonian"],["русск","russian"],["vene","russian"],["англ","english"],["inglise","english"],["немец","german"],["saksa","german"],["литератур","literature"],["kirjandus","literature"],["эконом","chart"],["majandus","chart"],["планиметр","geometry"],["planimeetria","geometry"],["математ","math"],["matem","math"],["mat-ka","math"],["истори","history"],["ajalugu","history"],["обществ","society"],["uhiskond","society"],["семье","family"],["perekonna","family"],["человек","human"],["inimese","human"],["бассейн","swim"],["bassein","swim"],["физкульт","pe"],["физра","pe"],["kehali","pe"],["liikumis","pe"],["трениров","stopwatch"],["treening","stopwatch"],["спорт","stopwatch"],["sport","stopwatch"],["физик","physics"],["fuusika","physics"],["хими","chemistry"],["keemi","chemistry"],["биолог","biology"],["bioloogia","biology"],["географ","geography"],["geograafia","geography"],["природ","nature"],["loodusope","nature"],["естеств","science"],["loodusteadus","science"],["музык","music"],["muusika","music"],["программ","code"],["programmeerim","code"],["информат","computer"],["arvuti","computer"],["технолог","tech"],["трудов","tech"],["kasitoo","tech"],["tehnoloogia","tech"],["tooopetus","tech"],["изо","art"],["kunst","art"],["классный","bell"],["klassijuhat","bell"],["логопед","speech"],["logopeed","speech"],["библиот","library"],["raamatukogu","library"],["финанс","finance"],["rahatarkus","finance"],["оборона","defense"],["riigikaitse","defense"],["профориент","career"],["karjaari","career"],["исследоват","science"],["uurimistoo","science"],["дорожн","traffic"],["liiklus","traffic"],["таллинн","city"],["kodulinn","city"],["помощь","help"],["opiabi","help"],["цифров","computer"],["digioskus","computer"],["it ","computer"],["самостоят","book"],["практик","tech"],["lunch","lunch"],["break","break"],["choir","choir"],["club","club"],["estonian","estonian"],["russian","russian"],["english","english"],["german","german"],["literature","literature"],["business maths","chart"],["plane geometry","geometry"],["maths","math"],["history","history"],["social","society"],["family","family"],["human","human"],["swimming","swim"],["pe","pe"],["training","stopwatch"],["sport","stopwatch"],["physics","physics"],["chemistry","chemistry"],["biology","biology"],["geography","geography"],["nature","nature"],["science","science"],["music","music"],["programming","code"],["computer","computer"],["digital","computer"],["technology","tech"],["crafts","tech"],["art","art"],["class hour","bell"],["speech","speech"],["library","library"],["financial","finance"],["defence","defense"],["career","career"],["research","science"],["traffic","traffic"],["hometown","city"],["support","help"],["специалист","group"],["tugispetsialist","group"],["продлён","group"],["pikapaeva","group"]]};
const DICT = {"ru":[["uussisserandaja","Эстонский (доп.)"],["soogi","Обед"],["ouevahetund","Перемена"],["vahetund","Перемена"],["koor","Хор"],["ringitund","Кружок"],["inimeseopetus+keh","Человековедение + физра"],["eesti kirjandus","Эстонская литература"],["vene keel ja kultuur","Русский язык и культура"],["vene keel","Русский язык"],["arialane inglise","Деловой английский"],["inglise","Английский"],["saksa","Немецкий"],["eesti keel","Эстонский язык"],["suuline eesti","Эстонский язык"],["praktilise eesti","Эстонский язык"],["kirjandus","Литература"],["majandusmatemaatika","Эконом. математика"],["matemaatika","Математика"],["mat-ka","Математика"],["planimeetria","Планиметрия"],["ajalugu","История"],["uhiskonnaopetus","Обществоведение"],["inimeseopetus","Человековедение"],["perekonnaopetus","Семьеведение"],["fuusika","Физика"],["keemi","Химия"],["elukeemia","Химия"],["bioloogia","Биология"],["geograafia","География"],["loodusopetus","Природоведение"],["loodusteadused","Естествознание"],["bassein","Бассейн"],["kehali","Физкультура"],["liikumisopetus","Физкультура"],["loovliikumine","Физкультура"],["treening","Тренировка"],["sport","Спорт"],["muusika","Музыка"],["arvuti","Информатика"],["programmeerim","Программирование"],["kasitoo","Технология"],["tehnoloogia","Технология"],["tooopetus","Трудовое обучение"],["toiduainete","Технология"],["kunst","ИЗО"],["klassijuhat","Классный час"],["logopeed","Логопед"],["opiabi","Учебная помощь"],["tugispetsialist","Специалисты поддержки"],["pikapaeva","Продлёнка"],["raamatukogu","Библиотека"],["rahatarkus","Финансовая грамотность"],["riigikaitse","Гос. оборона"],["karjaari","Профориентация"],["uurimistoo","Исследовательская работа"],["kodulinn","Родной город Таллинн"],["liiklus","Правила дорожного движения"],["ruhmajuhendaja","Классный час"],["digioskus","Цифровые навыки"],["iseseisev","Самостоятельная работа"],["praktika","Практика"]],"en":[["uussisserandaja","Estonian (extra)"],["soogi","Lunch"],["ouevahetund","Break"],["vahetund","Break"],["koor","Choir"],["ringitund","Club"],["inimeseopetus+keh","Human studies + PE"],["eesti kirjandus","Estonian literature"],["vene keel ja kultuur","Russian language & culture"],["vene keel","Russian"],["arialane inglise","Business English"],["inglise","English"],["saksa","German"],["eesti keel","Estonian"],["suuline eesti","Estonian"],["praktilise eesti","Estonian"],["kirjandus","Literature"],["majandusmatemaatika","Business maths"],["matemaatika","Maths"],["mat-ka","Maths"],["planimeetria","Plane geometry"],["ajalugu","History"],["uhiskonnaopetus","Social studies"],["inimeseopetus","Human studies"],["perekonnaopetus","Family studies"],["fuusika","Physics"],["keemi","Chemistry"],["elukeemia","Chemistry"],["bioloogia","Biology"],["geograafia","Geography"],["loodusopetus","Nature studies"],["loodusteadused","Science"],["bassein","Swimming"],["kehali","PE"],["liikumisopetus","PE"],["loovliikumine","PE"],["treening","Training"],["sport","Sport"],["muusika","Music"],["arvuti","Computer science"],["programmeerim","Programming"],["kasitoo","Technology"],["tehnoloogia","Technology"],["tooopetus","Crafts"],["toiduainete","Technology"],["kunst","Art"],["klassijuhat","Class hour"],["logopeed","Speech therapy"],["opiabi","Learning support"],["tugispetsialist","Support specialists"],["pikapaeva","After-school group"],["raamatukogu","Library"],["rahatarkus","Financial literacy"],["riigikaitse","National defence"],["karjaari","Career guidance"],["uurimistoo","Research work"],["kodulinn","Hometown Tallinn"],["liiklus","Traffic rules"],["ruhmajuhendaja","Class hour"],["digioskus","Digital skills"],["iseseisev","Independent study"],["praktika","Practice"]]};

// ================= ЯЗЫКИ: ru / et / en =================
const L = {
  ru: { perSubj: "Для каких-то предметов другая группа?", yes: "Да, выбрать по предметам", no: "Нет", sameAbove: "Как у деления", bell: "звонок через", brk: "перемена", remindIn: "Через", minShort: "мин", remindOff: "выкл", remindTitle: "Напоминание перед уроком", now: "СЕЙЧАС · ДО", next: "СЛЕДУЮЩИЙ УРОК", later: "ДАЛЬШЕ", room: "каб.", changed: "замена", removed: "отменён", lesson: "-й урок", until: "до",
    last: "Это последний урок", today: "Сегодня", tomorrow: "Завтра", days: ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"],
    noNet: "Нет связи с EduPage", noNetSub: "Проверь интернет. Виджет попробует снова.", notLoaded: "Расписание ещё не загружалось.",
    pickClass: "Выбери класс", pickClassSub: "Открой скрипт в Scriptable → «Класс и группы»", empty: "Уроков пока нет", emptySub: "на ближайшие две недели пусто",
    notif: "Замены в расписании", school: "Школа", cls: "Класс",
    menu: ["Класс и группы", "Школа (ссылка EduPage)", "Тема", "Фото фона", "Убрать фото", "Стиль: прозрачный экран Домой", "Стиль: обычный (цвета и фото)",
      "Предпросмотр: средний", "Предпросмотр: маленький", "Предпросмотр: большой", "Обновить сейчас", "Язык / Keel / Language", "Напоминание перед уроком"],
    group: "Твоя группа", allGroups: "Все группы", link: "Ссылка на расписание", linkMsg: "Любая ссылка EduPage, например https://mustamae-techno.edupage.org/timetable/",
    open: "Открыть", cancel: "Отмена", notLink: "Это не ссылка на EduPage", theme: "Тема", error: "Ошибка" },
  et: { perSubj: "Kas mõnes aines on teine rühm?", yes: "Jah, vali ainete kaupa", no: "Ei", sameAbove: "Nagu jaotusel", bell: "kell", brk: "vahetund", remindIn: "Tunnini", minShort: "min", remindOff: "väljas", remindTitle: "Meeldetuletus enne tundi", now: "PRAEGU · KUNI", next: "JÄRGMINE TUND", later: "EDASI", room: "ruum", changed: "asendus", removed: "jääb ära", lesson: ". tund", until: "kuni",
    last: "See on viimane tund", today: "Täna", tomorrow: "Homme", days: ["Pühapäev", "Esmaspäev", "Teisipäev", "Kolmapäev", "Neljapäev", "Reede", "Laupäev"],
    noNet: "EduPage ei vasta", noNetSub: "Kontrolli internetti. Vidin proovib uuesti.", notLoaded: "Tunniplaani pole veel laaditud.",
    pickClass: "Vali klass", pickClassSub: "Ava skript Scriptable'is → «Klass ja rühmad»", empty: "Tunde pole", emptySub: "järgmisel kahel nädalal tunde pole",
    notif: "Asendused tunniplaanis", school: "Kool", cls: "Klass",
    menu: ["Klass ja rühmad", "Kool (EduPage'i link)", "Teema", "Taustapilt", "Eemalda pilt", "Stiil: läbipaistev avaekraan", "Stiil: tavaline (värvid ja pilt)",
      "Eelvaade: keskmine", "Eelvaade: väike", "Eelvaade: suur", "Uuenda kohe", "Язык / Keel / Language", "Meeldetuletus enne tundi"],
    group: "Sinu rühm", allGroups: "Kõik rühmad", link: "Tunniplaani link", linkMsg: "Iga EduPage'i link, nt https://mustamae-techno.edupage.org/timetable/",
    open: "Ava", cancel: "Loobu", notLink: "See ei ole EduPage'i link", theme: "Teema", error: "Viga" },
  en: { perSubj: "Different group for some subjects?", yes: "Yes, pick per subject", no: "No", sameAbove: "Same as division", bell: "bell in", brk: "break", remindIn: "In", minShort: "min", remindOff: "off", remindTitle: "Reminder before lesson", now: "NOW · UNTIL", next: "NEXT LESSON", later: "NEXT UP", room: "room", changed: "changed", removed: "cancelled", lesson: " lesson", until: "until",
    last: "This is the last lesson", today: "Today", tomorrow: "Tomorrow", days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    noNet: "Can't reach EduPage", noNetSub: "Check the internet. The widget will retry.", notLoaded: "Timetable not loaded yet.",
    pickClass: "Pick your class", pickClassSub: "Open the script in Scriptable → “Class & groups”", empty: "No lessons", emptySub: "nothing in the next two weeks",
    notif: "Timetable changes", school: "School", cls: "Class",
    menu: ["Class & groups", "School (EduPage link)", "Theme", "Background photo", "Remove photo", "Style: clear Home Screen", "Style: normal (colours & photo)",
      "Preview: medium", "Preview: small", "Preview: large", "Refresh now", "Язык / Keel / Language", "Reminder before lesson"],
    group: "Your group", allGroups: "All groups", link: "Timetable link", linkMsg: "Any EduPage link, e.g. https://mustamae-techno.edupage.org/timetable/",
    open: "Open", cancel: "Cancel", notLink: "That's not an EduPage link", theme: "Theme", error: "Error" },
};
const S = () => L[settings.lang] || L.ru;
const lessonNo = (p) => (settings.lang === "en" ? ordinal(p) + " lesson" : p + S().lesson);
function ordinal(n) { const k = Number(n); if (!isFinite(k)) return n; const s = ["th", "st", "nd", "rd"], v = k % 100; return k + (s[(v - 20) % 10] || s[v] || s[0]); }

// ================= ТЕМЫ (как в приложении) =================
const PRESETS = [
  { id: "coffee", name: "Кофе", bg: "#14100C", card: "#221B15", brown: "#8A6A48", accent: "#FDE58A", text: "#FFFFFF" },
  { id: "night", name: "Ночь", bg: "#0B0B10", card: "#17171F", brown: "#4B4A7A", accent: "#B4A8FF", text: "#FFFFFF" },
  { id: "ocean", name: "Океан", bg: "#07131F", card: "#0F2233", brown: "#2F6A8F", accent: "#7FE0FF", text: "#FFFFFF" },
  { id: "mint", name: "Мята", bg: "#09140F", card: "#13241E", brown: "#2E7A68", accent: "#B8F5A0", text: "#FFFFFF" },
  { id: "sunset", name: "Закат", bg: "#170C12", card: "#26141F", brown: "#8E3F5C", accent: "#FFC27A", text: "#FFFFFF" },
  { id: "sakura", name: "Сакура", bg: "#1A0F14", card: "#2A1820", brown: "#A0577A", accent: "#FFC8DA", text: "#FFFFFF" },
  { id: "lavender", name: "Лаванда", bg: "#110F1B", card: "#1E1930", brown: "#6B5AB8", accent: "#FFE680", text: "#FFFFFF" },
  { id: "forest", name: "Лес", bg: "#0C110B", card: "#182016", brown: "#5A7347", accent: "#DDF59A", text: "#FFFFFF" },
  { id: "paper", name: "Бумага", bg: "#EFE7DA", card: "#FFFFFF", brown: "#B08A5E", accent: "#2B2118", text: "#1F1710" },
  { id: "mono", name: "Графит", bg: "#0D0D0E", card: "#1C1C1E", brown: "#4A4A50", accent: "#FFFFFF", text: "#FFFFFF" },
];

// ================= ФАЙЛЫ =================
const fm = FileManager.local();
const DIR = fm.joinPath(fm.documentsDirectory(), "uroki");
if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
const P = (n) => fm.joinPath(DIR, n);
const readJSON = (n, fb) => { try { if (fm.fileExists(P(n))) return JSON.parse(fm.readString(P(n))); } catch (e) {} return fb; };
const writeJSON = (n, o) => fm.writeString(P(n), JSON.stringify(o));

const settings = Object.assign({ school: "mreal.edupage.org", lang: "ru", showBreaks: true, hide: ["uussisserändaja"], theme: "coffee", groups: {}, remind: 5 }, readJSON("settings.json", {}));
const saveSettings = () => writeJSON("settings.json", settings);
// Прозрачный/тонированный экран Домой: iOS убирает фон и заливки, поэтому рисуем только линии и текст
const PARAM = String(args.widgetParameter || "");
const CLEAR = !!settings.clear || /clear|прозр/i.test(PARAM);
// параметр «week» / «неделя» — виджет на всю неделю (лучше большой размер)
const WEEK = /week|недел|nädal/i.test(PARAM);
const KEY = () => settings.school.replace(".edupage.org", "").replace(/\W/g, "_");

// ================= ЦВЕТА =================
function hexToRgb(h) { const n = parseInt(String(h).replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { const x = hexToRgb(a), y = hexToRgb(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); }
function lum(h) { const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function theme() {
  const t = Object.assign({}, PRESETS.find((p) => p.id === settings.theme) || PRESETS[0], settings.customTheme || {});
  const light = lum(t.bg) > 0.4;
  return {
    bg: new Color(t.bg), card: new Color(t.card), card2: new Color(mix(t.card, t.text, light ? 0.05 : 0.07)),
    brown: new Color(t.brown), accent: new Color(t.accent), text: new Color(t.text),
    muted: new Color(mix(t.text, t.card, 0.42)),
    onAccent: new Color(lum(t.accent) > 0.42 ? "#1A140E" : "#FFFFFF"),
    onBrown: new Color(lum(t.brown) > 0.42 ? "#1A140E" : "#FFFFFF"),
  };
}

// ================= ДАТЫ =================
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const atTime = (ds, hm) => { const [y, mo, da] = ds.split("-").map(Number); const [h, mi] = hm.split(":").map(Number); return new Date(y, mo - 1, da, h, mi); };
const hmText = (hm) => hm.replace(/^0(\d)/, "$1");
const schoolYear = (d) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);

function dayLabel(ds, now) {
  const a = new Date(now); a.setHours(0, 0, 0, 0);
  const diff = Math.round((atTime(ds, "00:00") - a) / 86400e3);
  return diff === 0 ? S().today : diff === 1 ? S().tomorrow : S().days[atTime(ds, "00:00").getDay()];
}

// ================= EDUPAGE =================
function parseEduLink(input) {
  let s = String(input || "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  const m = s.match(/^https?:\/\/([a-z0-9-]+\.edupage\.org)(\/[^#]*)?/i);
  if (!m) return null;
  const cls = (s.match(/[?&#]class=([^&#]+)/) || [])[1] || null;
  return { host: m[1].toLowerCase(), classId: cls ? decodeURIComponent(cls) : null };
}

async function post(path, args) {
  const r = new Request(`https://${settings.school}${path}`);
  r.method = "POST";
  r.timeoutInterval = 20;
  r.headers = { "Content-Type": "application/json; charset=utf-8" };
  r.body = JSON.stringify({ __args: args, __gsh: "00000000" });
  const j = await r.loadJSON();
  if (!j || !j.r) throw new Error("EduPage: пустой ответ");
  return j.r;
}

async function loadBase(force) {
  const name = `base_${KEY()}.json`;
  const cached = readJSON(name, null);
  if (cached && !force && Date.now() - cached.fetched < 24 * 3600e3) return cached;
  try {
    const now = new Date();
    const viewer = await post("/timetable/server/ttviewer.js?__func=getTTViewerData", [null, schoolYear(now)]);
    const list = (viewer.regular && viewer.regular.timetables) || [];
    const usable = list.filter((t) => t.datefrom <= ymd(now)).sort((a, b) => (a.datefrom < b.datefrom ? 1 : -1));
    const ttNum = (usable[0] && usable[0].tt_num) || viewer.regular.default_num;
    const reg = await post("/timetable/server/regulartt.js?__func=regularttGetData", [null, String(ttNum)]);
    const T = {};
    for (const t of reg.dbiAccessorRes.tables) T[t.id] = t.data_rows || [];
    const base = { fetched: Date.now(), subjects: {}, rooms: {}, classes: [], periods: {}, groups: {} };
    T.subjects.forEach((s) => (base.subjects[s.id] = s.name));
    T.classrooms.forEach((r) => (base.rooms[r.id] = r.short || r.name));
    T.periods.forEach((p) => (base.periods[p.period] = p.name || p.period));
    base.classes = T.classes.map((c) => ({ id: c.id, name: c.name.split(/,\s+/)[0].trim() }));
    const gById = {};
    T.groups.forEach((g) => (gById[g.id] = g));
    const used = {};
    T.lessons.forEach((l) => (l.groupids || []).forEach((gid) => {
      const g = gById[gid];
      if (!g || g.entireclass) return;
      const k = g.classid + ":" + g.ascttdivision;
      (used[k] = used[k] || new Set()).add(base.subjects[l.subjectid] || "");
    }));
    T.groups.forEach((g) => {
      if (g.entireclass || !used[g.classid + ":" + g.ascttdivision]) return;
      const c = (base.groups[g.classid] = base.groups[g.classid] || {});
      const d = (c[g.ascttdivision] = c[g.ascttdivision] || { names: [], subjects: [...used[g.classid + ":" + g.ascttdivision]] });
      d.names.push(g.name.trim());
    });
    writeJSON(name, base);
    return base;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

async function loadCurrent(cls, force) {
  const name = `cur_${KEY()}_${cls.id.replace(/\W/g, "_")}.json`;
  const cached = readJSON(name, null);
  if (cached && !force && Date.now() - cached.fetched < (CHECK_EVERY_MIN - 2) * 60e3) return cached;
  try {
    const now = new Date();
    const monday = addDays(now, -((now.getDay() + 6) % 7));
    const r = await post("/timetable/server/currenttt.js?__func=curentttGetData", [null, {
      year: schoolYear(now), datefrom: ymd(monday), dateto: ymd(addDays(monday, 13)), table: "classes", id: cls.id,
      showColors: true, showIgroupsInClasses: false, showOrig: true, log_module: "CurrentTTView",
    }]);
    const data = { fetched: Date.now(), items: r.ttitems || [] };
    writeJSON(name, data);
    return data;
  } catch (e) {
    if (cached) return Object.assign({ offline: true }, cached);
    throw e;
  }
}

// ================= ПЕРЕВОД, ИКОНКИ, УРОКИ =================
const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const subjectName = (raw) => {
  const table = DICT[settings.lang];
  if (!table) return raw;
  const p = plain(raw);
  for (const [k, v] of table) if (p.includes(k)) return v;
  return raw;
};
const iconFor = (name) => { const p = plain(name); for (const [k, i] of ICONS.map) if (p.includes(plain(k))) return i; return "book"; };

function buildLessons(base, cls, items) {
  const mine = (settings.groups && settings.groups[cls.id]) || {};
  const subjMine = (settings.subjGroups && settings.subjGroups[cls.id]) || {};
  const divs = base.groups[cls.id] || {};
  const divOf = (g) => Object.keys(divs).find((d) => divs[d].names.includes(g)) || null;
  const hide = (settings.hide || []).map(plain);
  const hiddenSlots = new Set((settings.hidden && settings.hidden[cls.id]) || []);
  const slots = {};
  for (const it of items) {
    if (it.classids && !it.classids.includes(cls.id)) continue;
    const raw = it.name || base.subjects[it.subjectid] || "Урок";
    if (hide.some((h) => h && plain(raw).includes(h))) continue;
    const gAll = (it.groupnames || []).filter((g) => (g || "").trim());
    if (hide.length && /^eesti k/.test(plain(raw)) && !gAll.length && (it.classids || []).length >= 3) continue;
    if (hiddenSlots.has(`${new Date(it.date + "T12:00:00").getDay()}|${it.uniperiod}|${raw}`)) continue;
    const isBreak = /vahetund|soogi/.test(plain(raw));
    if (isBreak && !settings.showBreaks) continue;
    const gn = (it.groupnames || []).map((g) => (g || "").trim()).filter(Boolean);
    if (gn.length && !gn.some((g) => { const d = divOf(g); const my = subjMine[raw] || mine[d]; return d === null || !my || my === g; })) continue;
    if (!it.starttime || !it.endtime || !it.date) continue;
    const key = it.date + " " + it.starttime + (it.removed ? " x" : "");
    const s = (slots[key] = slots[key] || {
      date: it.date, startText: hmText(it.starttime), endText: hmText(it.endtime),
      start: atTime(it.date, it.starttime), end: atTime(it.date, it.endtime),
      period: base.periods[it.uniperiod] != null ? base.periods[it.uniperiod] : it.uniperiod,
      subjects: [], rooms: [], changed: false, removed: !!it.removed, isBreak,
    });
    const n = subjectName(raw);
    if (!s.subjects.includes(n)) s.subjects.push(n);
    (it.classroomids || []).map((r) => base.rooms[r]).filter(Boolean).forEach((r) => !s.rooms.includes(r) && s.rooms.push(r));
    if (it.changed) s.changed = true;
  }
  return Object.values(slots).filter((s) => !s.removed)
    .map((s) => Object.assign(s, { subject: s.subjects.join(" / "), room: s.rooms.join(", "), icon: iconFor(s.subjects[0]) }))
    .sort((a, b) => a.start - b.start);
}

function computeState(lessons, now) {
  for (const l of lessons) {
    if (l.end <= now) continue;
    const day = lessons.filter((x) => x.date === l.date);
    const idx = day.indexOf(l);
    return { now: l.start <= now, lesson: l, index: idx, day, rest: day.slice(idx + 1) };
  }
  return null;
}

// Рисованная иконка (пути только M/L/C/Z, как в приложении)
function iconImage(id, color, px) {
  const d = ICONS.icons[id] || ICONS.icons.book;
  const ctx = new DrawContext();
  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const k = px / 24;
  const path = new Path();
  const t = d.replace(/([MLCZ])/g, " $1 ").trim().split(/\s+/);
  let i = 0, cmd = "";
  const num = () => Number(t[i++]) * k;
  while (i < t.length) {
    if ("MLCZ".includes(t[i])) { cmd = t[i++]; if (cmd === "Z") path.closeSubpath(); continue; }
    if (cmd === "M") { path.move(new Point(num(), num())); cmd = "L"; }
    else if (cmd === "L") path.addLine(new Point(num(), num()));
    else if (cmd === "C") { const c1 = new Point(num(), num()), c2 = new Point(num(), num()), p = new Point(num(), num()); path.addCurve(p, c1, c2); }
    else i++;
  }
  ctx.addPath(path);
  ctx.setStrokeColor(color);
  ctx.setLineWidth(1.9 * k);
  ctx.strokePath();
  return ctx.getImage();
}

// ================= ФОН =================
function widgetSize(family) {
  const h = Device.screenSize().height;
  const big = h >= 896;
  if (family === "small") return big ? [170, 170] : [158, 158];
  if (family === "large") return big ? [364, 382] : [338, 354];
  return big ? [364, 170] : [338, 158];
}
function backgroundImage(family) {
  if (CLEAR) return null;
  const photo = fm.fileExists(P("photo.jpg")) ? fm.readImage(P("photo.jpg")) : null;
  if (!photo) return null;
  const [w, h] = widgetSize(family);
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.respectScreenScale = true;
  const k = Math.max(w / photo.size.width, h / photo.size.height);
  const dw = photo.size.width * k, dh = photo.size.height * k;
  ctx.drawImageInRect(photo, new Rect((w - dw) / 2, (h - dh) / 2, dw, dh));
  ctx.setFillColor(new Color("#000000", 0.45));
  ctx.fillRect(new Rect(0, 0, w, h));
  return ctx.getImage();
}

// ================= ВИДЖЕТ =================
function txt(stack, s, size, color, weight = "bold", lines = 1) {
  const t = stack.addText(String(s));
  t.font = weight === "heavy" ? Font.heavyRoundedSystemFont(size) : weight === "semibold" ? Font.semiboldRoundedSystemFont(size) : weight === "medium" ? Font.mediumRoundedSystemFont(size) : Font.boldRoundedSystemFont(size);
  t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.55;
  return t;
}
function chip(stack, s, bg, fg) {
  if (CLEAR) { txt(stack, s, 10, fg === bg ? fg : theme().text, "semibold"); return; }
  const c = stack.addStack();
  c.backgroundColor = bg; c.cornerRadius = 7; c.setPadding(2, 7, 2, 7);
  txt(c, s, 9, fg, "bold");
}
function tile(stack, st, T, size) {
  if (CLEAR) {
    const im = stack.addImage(iconImage(st.lesson.icon, T.text, Math.round(size * 0.7)));
    im.imageSize = new Size(size * 0.7, size * 0.7);
    return;
  }
  const t = stack.addStack();
  t.size = new Size(size, size);
  t.cornerRadius = size * 0.32;
  t.backgroundColor = st.now ? T.accent : T.brown;
  t.centerAlignContent();
  const img = t.addImage(iconImage(st.lesson.icon, st.now ? T.onAccent : T.onBrown, Math.round(size * 0.56)));
  img.imageSize = new Size(size * 0.56, size * 0.56);
}

function mainBlock(w, st, T, big, now) {
  const l = st.lesson;
  txt(w, st.now ? `${S().now} ${l.endText}` : l.isBreak ? S().later : S().next, 9, T.muted, "heavy");
  w.addSpacer(6);
  const row = w.addStack();
  row.centerAlignContent();
  tile(row, st, T, big ? 44 : 38);
  row.addSpacer(8);
  const col = row.addStack();
  col.layoutVertically();
  txt(col, l.subject, big ? 16 : 14, T.text, "heavy", 2);
  col.addSpacer(3);
  const chips = col.addStack();
  if (CLEAR) txt(chips, [l.room && `${S().room} ${l.room}`, l.changed && S().changed].filter(Boolean).join(" · "), 10, T.muted, "semibold");
  else {
    if (l.room) { chip(chips, `${S().room} ${l.room}`, T.card2, T.text); chips.addSpacer(4); }
    if (l.changed) chip(chips, S().changed, T.accent, T.onAccent);
  }
  w.addSpacer();
  txt(w, `${l.startText} – ${l.endText}`, big ? 30 : 24, T.text, "heavy");
  const per = l.isBreak ? "" : ` · ${lessonNo(l.period)}`;
  if (st.now) {
    // живой отсчёт до звонка (iOS обновляет каждую секунду сам)
    const r = w.addStack(); r.centerAlignContent();
    txt(r, `${S().bell} `, 10, T.muted, "semibold");
    const d = r.addDate(l.end); d.applyTimerStyle(); d.font = Font.semiboldRoundedSystemFont(10); d.textColor = T.accent;
    txt(r, per, 10, T.muted, "semibold");
  } else txt(w, `${dayLabel(l.date, now)}${per}`, 10, T.muted, "semibold");
}

function nextPanel(stack, st, T, count) {
  const p = stack.addStack();
  p.layoutVertically();
  if (!CLEAR) { p.backgroundColor = T.card2; p.cornerRadius = 16; p.setPadding(10, 10, 10, 10); }
  else p.setPadding(2, 6, 2, 0);
  txt(p, S().later, 9, T.muted, "heavy");
  p.addSpacer(6);
  if (!st.rest.length) txt(p, S().last, 11, T.text, "bold", 2);
  st.rest.slice(0, count).forEach((n, i) => {
    const r = p.addStack();
    r.topAlignContent();
    const im = r.addImage(iconImage(n.icon, CLEAR ? T.text : T.accent, 14));
    im.imageSize = new Size(14, 14);
    r.addSpacer(6);
    const c = r.addStack();
    c.layoutVertically();
    txt(c, n.subject + (n.changed ? ` · ${S().changed}` : ""), 11, T.text, "heavy");
    txt(c, n.startText + (n.room ? ` · ${n.room}` : ""), 9, T.muted, "semibold");
    if (i < count - 1) p.addSpacer(6);
  });
  p.addSpacer();
  return p;
}

function messageWidget(T, family, title, sub) {
  const w = new ListWidget();
  w.backgroundColor = T.card;
  if (CLEAR) w.backgroundColor = new Color("#000000", 0);
  const bg = backgroundImage(family); if (bg) w.backgroundImage = bg;
  w.setPadding(16, 16, 16, 16);
  txt(w, title, 15, T.text, "heavy", 3);
  if (sub) { w.addSpacer(4); txt(w, sub, 11, T.muted, "medium", 4); }
  w.addSpacer();
  return w;
}

function buildWidget(st, T, family, now) {
  const w = new ListWidget();
  w.backgroundColor = CLEAR ? new Color("#000000", 0) : T.card;
  const bg = backgroundImage(family); if (bg) w.backgroundImage = bg;
  w.url = `https://${settings.school}/timetable/`;
  if (family === "small") {
    w.setPadding(14, 14, 14, 14);
    mainBlock(w, st, T, false, now);
  } else if (family === "large") {
    w.setPadding(16, 16, 16, 16);
    const top = w.addStack(); top.layoutVertically(); top.size = new Size(0, 150);
    mainBlock(top, st, T, true, now);
    w.addSpacer(12);
    nextPanel(w, st, T, 6);
  } else {
    w.setPadding(16, 16, 16, 16);
    const row = w.addStack();
    const left = row.addStack(); left.layoutVertically();
    mainBlock(left, st, T, false, now);
    row.addSpacer(12);
    const right = nextPanel(row, st, T, 3);
    right.size = new Size(128, 0);
  }
  const change = st.now ? st.lesson.end : st.lesson.start;
  const max = new Date(now.getTime() + CHECK_EVERY_MIN * 60e3);
  w.refreshAfterDate = change < max ? change : max;
  return w;
}

// ================= НЕДЕЛЯ =================
function weekWidget(lessons, T, cls, family, now) {
  const w = new ListWidget();
  w.backgroundColor = CLEAR ? new Color("#000000", 0) : T.card;
  const bg = backgroundImage(family); if (bg) w.backgroundImage = bg;
  w.url = `https://${settings.school}/timetable/`;
  w.setPadding(14, 12, 14, 12);
  const wd = (now.getDay() + 6) % 7;
  const monday = addDays(now, wd >= 5 ? 7 - wd : -wd); // в выходные — следующая неделя
  const DN = { ru: ["ПН", "ВТ", "СР", "ЧТ", "ПТ"], et: ["E", "T", "K", "N", "R"], en: ["MON", "TUE", "WED", "THU", "FRI"] }[settings.lang] || ["ПН", "ВТ", "СР", "ЧТ", "ПТ"];
  txt(w, `${{ ru: "Неделя", et: "Nädal", en: "Week" }[settings.lang] || "Неделя"} · ${cls.name}`, 13, T.text, "heavy");
  w.addSpacer(8);
  const row = w.addStack();
  row.spacing = 4;
  const maxRows = family === "large" ? 10 : 5;
  for (let i = 0; i < 5; i++) {
    const date = ymd(addDays(monday, i));
    const isToday = date === ymd(now);
    const col = row.addStack();
    col.layoutVertically();
    col.setPadding(6, 5, 6, 4);
    col.cornerRadius = 10;
    col.size = new Size(0, 0);
    if (CLEAR) { if (isToday) { col.borderWidth = 1.5; col.borderColor = T.text; } }
    else col.backgroundColor = isToday ? T.accent : T.card2;
    const ink = isToday && !CLEAR ? T.onAccent : T.text;
    const dim = isToday && !CLEAR ? T.onAccent : T.muted;
    txt(col, `${DN[i]} ${addDays(monday, i).getDate()}`, 10, dim, "heavy");
    col.addSpacer(4);
    const day = lessons.filter((l) => l.date === date && !l.isBreak);
    if (!day.length) txt(col, "—", 10, dim, "medium");
    day.slice(0, maxRows).forEach((l) => {
      const t = col.addText(`${l.startText} ${l.subject.slice(0, 12)}`);
      t.font = l.changed ? Font.boldRoundedSystemFont(9.5) : Font.mediumRoundedSystemFont(9.5);
      t.textColor = l.changed && !isToday ? T.accent : ink;
      t.lineLimit = 1;
      t.minimumScaleFactor = 0.7;
    });
    if (day.length > maxRows) txt(col, `+${day.length - maxRows}`, 9, dim, "medium");
    col.addSpacer();
  }
  w.refreshAfterDate = new Date(now.getTime() + CHECK_EVERY_MIN * 60e3);
  return w;
}

// ================= УВЕДОМЛЕНИЯ О ЗАМЕНАХ =================
async function notifyChanges(base, cls, items) {
  if (!NOTIFY_CHANGES) return;
  const name = `seen_${KEY()}_${cls.id.replace(/\W/g, "_")}.json`;
  const seen = readJSON(name, null);
  const now = new Date();
  const horizon = [ymd(now), ymd(addDays(now, 1)), ymd(addDays(now, 2))];
  const ch = items.filter((it) => (it.changed || it.removed) && it.date >= ymd(now));
  const key = (it) => [it.date, it.uniperiod, it.subjectid, (it.groupnames || []).join("+"), it.removed ? "x" : "c", (it.classroomids || []).join("+")].join("|");
  writeJSON(name, ch.map(key));
  if (!seen) return;
  const fresh = ch.filter((it) => !seen.includes(key(it)) && horizon.includes(it.date));
  if (!fresh.length) return;
  const n = new Notification();
  n.title = `${S().notif} · ${cls.name}`;
  n.body = fresh.slice(0, 6).map((it) => `${dayLabel(it.date, now)}, ${hmText(it.starttime)}: ${subjectName(base.subjects[it.subjectid] || it.name || "Урок")}${it.removed ? " — " + S().removed : " — " + S().changed}`).join("\n");
  n.threadIdentifier = "uroki-changes";
  await n.schedule();
}

// ================= ЭКРАН БЛОКИРОВКИ =================
function lockWidget(st, family, now) {
  const w = new ListWidget();
  const l = st && st.lesson;
  if (family === "accessoryInline") {
    txt(w, l ? `${l.room ? l.room + " · " : ""}${l.subject} · ${st.now ? S().until + " " + l.endText : l.startText}` : S().empty, 12, Color.white(), "semibold");
  } else if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const c = w.addStack(); c.layoutVertically(); c.centerAlignContent();
    if (!l) txt(c, "—", 16, Color.white(), "heavy");
    else {
      txt(c, l.room || l.startText, 11, Color.white(), "heavy");
      const d = c.addDate(st.now ? l.end : l.start); d.applyTimerStyle();
      d.font = Font.semiboldRoundedSystemFont(10); d.textColor = Color.white(); d.centerAlignText();
    }
  } else {
    if (!l) { txt(w, S().empty, 13, Color.white(), "heavy"); return w; }
    txt(w, st.now ? `${S().now} ${l.endText}` : S().next, 10, Color.white(), "heavy");
    const r = w.addStack(); r.centerAlignContent();
    const im = r.addImage(iconImage(l.icon, Color.white(), 16)); im.imageSize = new Size(14, 14);
    r.addSpacer(4);
    txt(r, l.subject, 14, Color.white(), "heavy");
    const r2 = w.addStack(); r2.centerAlignContent();
    txt(r2, `${l.room ? S().room + " " + l.room + " · " : ""}${l.startText}–${l.endText}`, 11, Color.white(), "semibold");
    if (st.now) { r2.addSpacer(4); const d = r2.addDate(l.end); d.applyTimerStyle(); d.font = Font.semiboldRoundedSystemFont(11); d.textColor = Color.white(); }
  }
  if (l) w.refreshAfterDate = st.now ? l.end : l.start;
  return w;
}

// ================= НАПОМИНАНИЯ ПЕРЕД УРОКОМ =================
async function scheduleReminders(lessons, now) {
  const mins = Number(settings.remind || 0);
  let pending = [];
  try { pending = (await Notification.allPending()).filter((n) => n.threadIdentifier === "uroki-remind").map((n) => n.identifier); } catch (e) {}
  const want = [];
  if (mins > 0) {
    const horizon = new Date(now.getTime() + 36 * 3600e3);
    for (const l of lessons) {
      if (l.isBreak) continue;
      const at = new Date(l.start.getTime() - mins * 60e3);
      if (at <= now || l.start > horizon) continue;
      const id = `uroki-${l.date}-${l.startText}-${mins}`;
      want.push(id);
      if (pending.includes(id)) continue;
      const n = new Notification();
      n.identifier = id;
      n.threadIdentifier = "uroki-remind";
      n.title = `${S().remindIn} ${mins} ${S().minShort}: ${l.subject}`;
      n.body = [l.room && `${S().room} ${l.room}`, `${l.startText}–${l.endText}`, l.changed && S().changed].filter(Boolean).join(" · ");
      n.setTriggerDate(at);
      await n.schedule();
    }
  }
  const stale = pending.filter((id) => !want.includes(id));
  if (stale.length) { try { await Notification.removePending(stale); } catch (e) {} }
}

// ================= ЗАПУСК =================
async function render(family, force) {
  const T = theme();
  let base;
  try { base = await loadBase(false); } catch (e) { return messageWidget(T, family, S().noNet, S().noNetSub); }
  const want = PARAM.replace(/clear|прозрачн\S*|week|недел\S*|nädal\S*/gi, "").trim().toLowerCase().replace(/\s+/g, "");
  const cls = (want && base.classes.find((c) => c.name.toLowerCase().replace(/\s+/g, "") === want)) || base.classes.find((c) => c.id === settings.classId);
  if (!cls) return messageWidget(T, family, S().pickClass, S().pickClassSub);
  let cur;
  try { cur = await loadCurrent(cls, force); } catch (e) { return messageWidget(T, family, S().noNet, S().notLoaded); }
  if (!cur.offline) { try { await notifyChanges(base, cls, cur.items); } catch (e) {} }
  const now = new Date();
  const lessons = buildLessons(base, cls, cur.items);
  try { await scheduleReminders(lessons, now); } catch (e) {}
  const st = computeState(lessons, now);
  if (String(family).startsWith("accessory")) return lockWidget(st, family, now);
  if (WEEK && family !== "small") return weekWidget(lessons, T, cls, family, now);
  if (!st) return messageWidget(T, family, S().empty, `${cls.name} · ${S().emptySub}`);
  return buildWidget(st, T, family, now);
}

async function pick(title, message, options) {
  const a = new Alert();
  a.title = title;
  if (message) a.message = message;
  options.forEach((o) => a.addAction(o));
  a.addCancelAction(S().cancel);
  return a.presentSheet();
}

async function menu() {
  while (true) {
    const M = S().menu;
    const i = await pick("Уроki".replace("ki", "ки"), `${S().school}: ${settings.school}${settings.className ? "\n" + S().cls + ": " + settings.className : ""}`, [
      M[0], M[1], M[2], M[3], M[4], settings.clear ? M[6] : M[5], M[7], M[8], M[9], M[10], M[11],
      `${M[12]}: ${settings.remind ? settings.remind + " " + S().minShort : S().remindOff}`,
    ]);
    if (i < 0) return;
    try {
      if (i === 0) {
        const base = await loadBase(false);
        const j = await pick(S().cls, "", base.classes.map((c) => (c.id === settings.classId ? "✓ " : "") + c.name));
        if (j < 0) continue;
        settings.classId = base.classes[j].id;
        settings.className = base.classes[j].name;
        const divs = base.groups[settings.classId] || {};
        settings.groups[settings.classId] = settings.groups[settings.classId] || {};
        for (const d of Object.keys(divs)) {
          if (divs[d].names.length < 2) continue;
          const subj = [...new Set(divs[d].subjects.map(subjectName))].slice(0, 3).join(", ");
          const g = await pick(S().group, subj, [...divs[d].names, S().allGroups]);
          if (g >= 0 && g < divs[d].names.length) settings.groups[settings.classId][d] = divs[d].names[g];
          else if (g >= 0) delete settings.groups[settings.classId][d];
          if (divs[d].subjects.length > 1) {
            const sep = await pick(S().perSubj, subj, [S().no, S().yes]);
            settings.subjGroups = settings.subjGroups || {};
            const sg = (settings.subjGroups[settings.classId] = {});
            if (sep === 1) {
              for (const raw of divs[d].subjects) {
                const k = await pick(subjectName(raw), S().group, [...divs[d].names, S().sameAbove]);
                if (k >= 0 && k < divs[d].names.length) sg[raw] = divs[d].names[k];
              }
            }
          }
        }
        saveSettings();
      } else if (i === 1) {
        const a = new Alert();
        a.title = S().link;
        a.message = S().linkMsg;
        a.addTextField("https://…edupage.org/timetable/", "");
        a.addAction(S().open);
        a.addCancelAction(S().cancel);
        if ((await a.presentAlert()) < 0) continue;
        const p = parseEduLink(a.textFieldValue(0));
        if (!p) { const e = new Alert(); e.title = S().notLink; e.addAction("OK"); await e.present(); continue; }
        settings.school = p.host;
        settings.classId = p.classId || null;
        settings.className = "";
        saveSettings();
        await loadBase(true);
      } else if (i === 2) {
        const j = await pick(S().theme, "", PRESETS.map((p) => (p.id === settings.theme ? "✓ " : "") + p.name));
        if (j >= 0) { settings.theme = PRESETS[j].id; delete settings.customTheme; saveSettings(); }
      } else if (i === 3) {
        const img = await Photos.fromLibrary();
        fm.writeImage(P("photo.jpg"), img);
      } else if (i === 4) {
        if (fm.fileExists(P("photo.jpg"))) fm.remove(P("photo.jpg"));
      } else if (i === 5) {
        settings.clear = !settings.clear;
        saveSettings();
        const a = new Alert();
        a.title = settings.clear ? "Прозрачный стиль включён" : "Обычный стиль включён";
        a.message = settings.clear ? "Без заливок и фото — для прозрачного/тонированного экрана Домой. Перезапусти скрипт, чтобы предпросмотр был в новом стиле." : "Цвета темы и фото снова показываются.";
        a.addAction("OK"); await a.present();
      } else if (i >= 6 && i <= 8) {
        const fam = ["medium", "small", "large"][i - 6];
        const w = await render(fam, false);
        if (fam === "small") await w.presentSmall(); else if (fam === "large") await w.presentLarge(); else await w.presentMedium();
        return;
      } else if (i === 11) {
        const opts = [0, 3, 5, 10];
        const j = await pick(S().remindTitle, "", opts.map((m) => (m ? `${m} ${S().minShort}` : S().remindOff)));
        if (j >= 0) { settings.remind = opts[j]; saveSettings(); }
      } else if (i === 10) {
        const j = await pick("Язык / Keel / Language", "", ["Русский", "Eesti", "English"]);
        if (j >= 0) { settings.lang = ["ru", "et", "en"][j]; saveSettings(); }
      } else if (i === 9) {
        await loadBase(true);
        const base = await loadBase(false);
        const cls = base.classes.find((c) => c.id === settings.classId);
        if (cls) await loadCurrent(cls, true);
      }
    } catch (e) {
      const a = new Alert(); a.title = S().error; a.message = String(e); a.addAction("OK"); await a.present();
    }
  }
}

if (config.runsInApp) {
  await menu();
} else {
  Script.setWidget(await render(config.widgetFamily || "medium", false));
}
Script.complete();
