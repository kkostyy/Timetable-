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

// ---------- Перевод готовой страницы: русские фразы интерфейса → et / en ----------
// [ru, et, en]. Названия предметов сюда не входят (у них свой словарь).
const PHRASES = [
  ["Нет связи. Показано сохранённое расписание", "Ühendus puudub. Näitan salvestatud tunniplaani", "No connection. Showing saved timetable"],
  ["На ближайшие две недели в расписании пусто", "Järgmisel kahel nädalal tunde pole", "Nothing in the next two weeks"],
  ["Скрывать доп. эстонский для новоприбывших", "Peida uussisserändajate lisa-eesti keel", "Hide extra Estonian for newcomers"],
  ["Подойдёт любая ссылка на расписание EduPage", "Sobib iga EduPage'i tunniplaani link", "Any EduPage timetable link works"],
  ["Не удалось открыть расписание этой школы", "Selle kooli tunniplaani ei õnnestunud avada", "Couldn't open this school's timetable"],
  ["Фото поставлено на карточку и виджет", "Pilt pandi kaardile ja vidinale", "Photo set on card and widget"],
  ["Не получилось обновить фон виджета", "Vidina tausta ei õnnestunud uuendada", "Couldn't update widget background"],
  ["Загружаю замены всех классов", "Laadin kõigi klasside asendusi", "Loading changes for all classes"],
  ["Сейчас карточка в цветах темы", "Kaart on praegu teema värvides", "Card uses theme colours now"],
  ["Не получилось открыть картинку", "Pilti ei õnnestunud avada", "Couldn't open the image"],
  ["Не удалось загрузить расписание", "Tunniplaani ei õnnestunud laadida", "Couldn't load the timetable"],
  ["Показывать обед и перемены", "Näita lõunat ja vahetunde", "Show lunch and breaks"],
  ["Фото поставлено на карточку", "Pilt pandi kaardile", "Photo set on card"],
  ["Фото на карточке и виджете", "Pilt kaardil ja vidinal", "Photo on card and widget"],
  ["Обновляются автоматически", "Uuenevad automaatselt", "Updated automatically"],
  ["Не удалось связаться с", "Ühendus puudub:", "Can't reach"],
  ["Сейчас стоит твоё фото", "Praegu on sinu pilt", "Your photo is set"],
  ["Фото профиля сохранено", "Profiilipilt salvestatud", "Profile photo saved"],
  ["Выбрать фото профиля", "Vali profiilipilt", "Choose profile photo"],
  ["Ссылка на расписание", "Tunniplaani link", "Timetable link"],
  ["Обычное расписание", "Tavaline tunniplaan", "Regular timetable"],
  ["Уроков в этот день", "Tunde sel päeval", "Lessons this day"],
  ["Сегодня уроков нет", "Täna tunde pole", "No lessons today"],
  ["Это последний урок", "See on viimane tund", "This is the last lesson"],
  ["Названия предметов", "Ainete nimed", "Subject names"],
  ["Сайт пока не скачивает", "Sait ei laadi veel", "The site doesn't fetch yet"],
  ["Выбери свой класс", "Vali oma klass", "Pick your class"],
  ["Это не ссылка на", "See ei ole link:", "That's not a link to"],
  ["Вставь ссылку EduPage", "Kleebi EduPage'i link", "Paste an EduPage link"],
  ["Уроков пока нет", "Tunde veel pole", "No lessons yet"],
  ["Следующий урок", "Järgmine tund", "Next lesson"],
  ["Открыть профиль", "Ava profiil", "Open profile"],
  ["Открыть неделю", "Ava nädal", "Open week"],
  ["Как тебя зовут", "Mis su nimi on", "What's your name"],
  ["Класс и группы", "Klass ja rühmad", "Class & groups"],
  ["Класс / группа", "Klass / rühm", "Class / group"],
  ["Как приложение", "Rakendusena", "As an app"],
  ["Класс сохранён", "Klass salvestatud", "Class saved"],
  ["Выбрать класс", "Vali klass", "Pick class"],
  ["Другая школа", "Teine kool", "Another school"],
  ["Новые замены", "Uued asendused", "New changes"],
  ["Сейчас идёт", "Praegu käib", "Now on"],
  ["Выбрать фото", "Vali pilt", "Choose photo"],
  ["Убрать фото", "Eemalda pilt", "Remove photo"],
  ["Ошибка сети", "Võrguviga", "Network error"],
  ["Мои группы", "Minu rühmad", "My groups"],
  ["Моя группа", "Minu rühm", "My group"],
  ["Все группы", "Kõik rühmad", "All groups"],
  ["Эта неделя", "See nädal", "This week"],
  ["Вся школа", "Kogu kool", "Whole school"],
  ["Мой класс", "Minu klass", "My class"],
  ["Замен нет", "Asendusi pole", "No changes"],
  ["у твоего класса", "sinu klassil", "for your class"],
  ["Уроков нет", "Tunde pole", "No lessons"],
  ["без замен", "ilma asendusteta", "without changes"],
  ["Следующая", "Järgmine", "Next"],
  ["Следующий", "Järgmine", "Next"],
  ["Расписание", "Tunniplaan", "Timetable"],
  ["Размер на экране меняешь, растягивая виджет. Фото на фон — блок выше.", "Suurust muudad vidinat ekraanil venitades. Taustafoto — ülemises plokis.", "Resize the widget on your home screen to change its size. Background photo — in the block above."],
  ["Кольцо «осталось»", "Ring «jäänud»", "Time-left ring"],
  ["Следующие уроки", "Järgmised tunnid", "Next lessons"],
  ["Таблица снизу", "Tabel all", "Bottom table"],
  ["Тапни слот на превью, потом блок ниже — он встанет туда. Размер на экране меняешь, растягивая виджет.", "Puuduta eelvaates kohta, siis plokki allpool — see läheb sinna. Suurust muudad vidinat ekraanil venitades.", "Tap a slot in the preview, then a block below — it goes there. Resize the widget on your home screen."],
  ["Блоки", "Plokid", "Blocks"],
  ["⇄ Поменять верх местами", "⇄ Vaheta ülemised", "⇄ Swap top blocks"],
  ["Без таблицы", "Tabelita", "No table"],
  ["Верх слева", "Üleval vasakul", "Top left"],
  ["Верх справа", "Üleval paremal", "Top right"],
  ["Текущий урок", "Praegune tund", "Current lesson"],
  ["Виджет обновлён", "Vidin uuendatud", "Widget updated"],
  ["До звонка", "Kellani", "Until the bell"],
  ["Показатели", "Näitajad", "Stats"],
  ["Звонки", "Kellad", "Bells"],
  ["Виджет", "Vidin", "Widget"],
  ["Стиль", "Stiil", "Style"],
  ["Пусто", "Tühi", "Empty"],
  ["Чистый", "Puhas", "Clean"],
  ["Стекло", "Klaas", "Glass"],
  ["Градиент", "Gradient", "Gradient"],
  ["Табло", "Tabloo", "Board"],
  ["Светлый", "Hele", "Light"],
  ["Океан", "Ookean", "Ocean"],
  ["Мята", "Münt", "Mint"],
  ["Неон", "Neoon", "Neon"],
  ["Закат", "Loojang", "Sunset"],
  ["Бумага", "Paber", "Paper"],
  ["Настройки", "Seaded", "Settings"],
  ["Свободно", "Vaba", "Free"],
  ["Профиль", "Profiil", "Profile"],
  ["Главная", "Avaleht", "Home"],
  ["Неделя", "Nädal", "Week"],
  ["Замены", "Asendused", "Changes"],
  ["Обычное", "Tavaline", "Regular"],
  ["расписание", "tunniplaan", "timetable"],
  ["недели", "nädala", "of the week"],
  ["Кабинет", "Ruum", "Room"],
  ["кабинет", "ruum", "room"],
  ["Открыть", "Ava", "Open"],
  ["Обновить", "Uuenda", "Refresh"],
  ["Привет", "Tere", "Hi"],
  ["Начнём", "Alustame", "Let's start"],
  ["Сейчас", "Praegu", "Now"],
  ["Сегодня", "Täna", "Today"],
  ["сегодня", "täna", "today"],
  ["Завтра", "Homme", "Tomorrow"],
  ["Дальше", "Edasi", "Next up"],
  ["Прошло", "Möödas", "Done"],
  ["впереди", "ees", "ahead"],
  ["изменений", "muudatust", "changes"],
  ["изменения", "muudatust", "changes"],
  ["изменение", "muudatus", "change"],
  ["отменён", "jääb ära", "cancelled"],
  ["замена", "asendus", "changed"],
  ["Убрать", "Eemalda", "Remove"],
  ["Школа", "Kool", "School"],
  ["Тема", "Teema", "Theme"],
  ["Фон", "Taust", "Background"],
  ["Карточки", "Kaardid", "Cards"],
  ["Плитки", "Plaadid", "Tiles"],
  ["Акцент", "Aktsent", "Accent"],
  ["Текст", "Tekst", "Text"],
  ["Показ", "Kuvamine", "Display"],
  ["Свои", "Oma", "Custom"],
  ["Назад", "Tagasi", "Back"],
  ["Данные", "Andmed", "Data"],
  ["начало", "algus", "start"],
  ["конец", "lõpp", "end"],
  ["группа", "rühm", "group"],
  ["день", "päev", "day"],
  ["уроков", "tundi", "lessons"],
  ["урока", "tundi", "lessons"],
  ["урок", "tund", "lesson"],
  ["Урок", "Tund", "Lesson"],
  ["мин до", "min tunnini", "min to start"],
  ["ч до", "h tunnini", "h to start"],
  ["ещё", "veel", "left"],
  ["мин", "min", "min"],
  ["каб.", "ruum", "room"],
  ["каб", "ruum", "room"],
  ["гр.", "rühm", "gr."],
  ["Имя", "Nimi", "Name"],
  ["Понедельник", "Esmaspäev", "Monday"], ["Вторник", "Teisipäev", "Tuesday"], ["Среда", "Kolmapäev", "Wednesday"],
  ["Четверг", "Neljapäev", "Thursday"], ["Пятница", "Reede", "Friday"], ["Суббота", "Laupäev", "Saturday"], ["Воскресенье", "Pühapäev", "Sunday"],
  ["Пн", "E", "Mon"], ["Вт", "T", "Tue"], ["Ср", "K", "Wed"], ["Чт", "N", "Thu"], ["Пт", "R", "Fri"], ["Сб", "L", "Sat"], ["Вс", "P", "Sun"],
  ["января", "jaanuar", "January"], ["февраля", "veebruar", "February"], ["марта", "märts", "March"], ["апреля", "aprill", "April"],
  ["мая", "mai", "May"], ["июня", "juuni", "June"], ["июля", "juuli", "July"], ["августа", "august", "August"],
  ["сентября", "september", "September"], ["октября", "oktoober", "October"], ["ноября", "november", "November"], ["декабря", "detsember", "December"],
  ["класс", "klass", "class"], ["время", "aeg", "time"],
  ["Напоминание перед уроком (приложение)", "Meeldetuletus enne tundi (rakendus)", "Reminder before lesson (app)"],
  ["За 3 мин", "3 min enne", "3 min before"], ["За 5 мин", "5 min enne", "5 min before"], ["За 10 мин", "10 min enne", "10 min before"], ["Выкл", "Väljas", "Off"],
  ["Отдельно по предметам", "Ainete kaupa eraldi", "Separately per subject"], ["Как выше", "Nagu üleval", "Same as above"],
  ["Нажми на урок в «Неделе», чтобы записать ДЗ или заметку.", "Puuduta tundi «Nädalas», et kirjutada kodutöö või märkus.", "Tap a lesson in “Week” to add homework or a note."],
  ["Что задано: упр. 5 стр. 40, контрольная, взять линейку…", "Kodutöö: hrj 5 lk 40, kontrolltöö, võta joonlaud…", "Homework: ex. 5 p. 40, test, bring a ruler…"],
  ["ДЗ и оценки в", "Kodutööd ja hinded:", "Homework & grades in"], ["Электронный дневник", "E-päevik", "E-diary"],
  ["Авто (по школе)", "Automaatne (kooli järgi)", "Auto (by school)"], ["Не показывать", "Ära näita", "Don't show"],
  ["Заметка сохранена", "Märkus salvestatud", "Note saved"], ["Заметка к уроку", "Märkus tunni kohta", "Lesson note"],
  ["Что задано", "Kodutööd", "Homework"], ["Сохранить", "Salvesta", "Save"], ["Удалить", "Kustuta", "Delete"], ["Отмена", "Loobu", "Cancel"],
  ["Скрыть этот урок (каждую неделю)", "Peida see tund (iga nädal)", "Hide this lesson (every week)"],
  ["Урок скрыт. Вернуть: Настройки → Показ", "Tund peidetud. Taasta: Seaded → Kuva", "Lesson hidden. Restore: Settings → Display"],
  ["Вернуть скрытые уроки", "Taasta peidetud tunnid", "Restore hidden lessons"],
  ["Показывать перемены и обед", "Näita vahetunde ja lõunat", "Show breaks and lunch"],
  ["Перемена", "Vahetund", "Break"], ["Окно", "Aken", "Free period"],
  ["Показывать учителей", "Näita õpetajaid", "Show teachers"], ["Учителя", "Õpetajad", "Teachers"],
  ["Поделиться днём", "Jaga päeva", "Share day"],
  ["Оценки и пропуски · Tahvel", "Hinded ja puudumised · Tahvel", "Grades & absences · Tahvel"],
  ["Ещё не загружено. Нажми «Обновить» и войди в Tahvel (Smart-ID, ID-карта или HarID).", "Pole veel laaditud. Vajuta «Uuenda» ja logi Tahvlisse sisse (Smart-ID, ID-kaart või HarID).", "Not loaded yet. Tap “Refresh” and sign in to Tahvel (Smart-ID, ID card or HarID)."],
  ["Только в приложении", "Ainult rakenduses", "App only"],
  ["Средний балл", "Keskmine hinne", "Average grade"], ["Пропуски", "Puudumised", "Absences"], ["Опоздания", "Hilinemised", "Late"],
  ["Задания", "Ülesanded", "Assignments"], ["Оценки", "Hinded", "Grades"], ["Пропуски и опоздания", "Puudumised ja hilinemised", "Absences and lateness"],
  ["Заданий нет.", "Ülesandeid pole.", "No assignments."], ["Оценок нет.", "Hindeid pole.", "No grades."], ["Пропусков нет.", "Puudumisi pole.", "No absences."],
  ["Опоздание", "Hilinemine", "Late"], ["Без причины", "Põhjuseta", "Unexcused"], ["По уважительной", "Põhjusega", "Excused"],
  ["Диагностика скопирована", "Diagnostika kopeeritud", "Diagnostics copied"], ["Диагностика", "Diagnostika", "Diagnostics"],
  ["Обновлено", "Uuendatud", "Updated"], ["Обновить", "Uuenda", "Refresh"], ["Открыть Tahvel", "Ava Tahvel", "Open Tahvel"], ["Дневник", "Päevik", "Diary"],
  ["Скоро", "Peagi", "Upcoming"], ["Раньше", "Varem", "Earlier"], ["Больше всего", "Kõige rohkem", "Most"],
  ["Сначала обнови дневник.", "Uuenda kõigepealt päevikut.", "Refresh the diary first."], ["Открыть", "Ava", "Open"], ["Все", "Kõik", "All"],
  ["Уроки", "Tunnid", "Lessons"], ["Поделиться", "Jaga", "Share"], ["На экран Домой", "Lisa avaekraanile", "Add to Home Screen"],
  ["Добавить на главный экран", "Lisa avaekraanile", "Add to Home screen"],
  ["Кофе", "Kohv", "Coffee"], ["Ночь", "Öö", "Night"], ["Океан", "Ookean", "Ocean"], ["Мята", "Münt", "Mint"],
  ["Закат", "Loojang", "Sunset"], ["Сакура", "Sakura", "Sakura"], ["Лаванда", "Lavendel", "Lavender"], ["Лес", "Mets", "Forest"],
  ["Бумага", "Paber", "Paper"], ["Графит", "Grafiit", "Graphite"],
  ["Лампа", "Lamp", "Lamp"], ["Пепел", "Tuhk", "Ash"], ["Лёд", "Jää", "Ice"], ["Лава", "Laava", "Lava"],
  ["Аврора", "Virmalised", "Aurora"], ["Цветение", "Õitseng", "Bloom"], ["Лишайник", "Samblik", "Lichen"],
  ["Берег", "Rand", "Shore"], ["Бордо", "Bordoo", "Bordeaux"], ["Бархат", "Samet", "Velvet"],
  ["Контрольные", "Kontrolltööd", "Tests"], ["Контрольная", "Kontrolltöö", "Test"], ["Контрольная или тест", "Kontrolltöö või test", "Test or quiz"],
  ["Контрольная отмечена, отсчёт на главной", "Kontrolltöö märgitud, loendur avalehel", "Test marked, countdown on the home screen"],
  ["завтра", "homme", "tomorrow"],
  ["Простое среднее по оценкам из Tahvel, не официальная итоговая оценка", "Lihtne keskmine Tahveli hinnetest, mitte ametlik kokkuvõttev hinne", "Plain average of Tahvel grades, not an official final grade"],
  ["В календарь телефона", "Telefoni kalendrisse", "To phone calendar"],
  ["Нет будущих уроков для календаря", "Kalendrisse pole tulevasi tunde", "No upcoming lessons for the calendar"],
  ["в календарь. После замен выгрузи ещё раз", "kalendrisse. Pärast asendusi ekspordi uuesti", "to the calendar. Export again after changes"],
  ["Мой QR-код", "Minu QR-kood", "My QR code"], ["Ссылка друга", "Sõbra link", "Friend's link"], ["Копировать", "Kopeeri", "Copy"],
  ["Готово", "Valmis", "Done"], ["Ссылка скопирована", "Link kopeeritud", "Link copied"], ["Ссылка не читается", "Linki ei saa lugeda", "Can't read this link"],
  ["Расписание друга добавлено", "Sõbra tunniplaan lisatud", "Friend's timetable added"], ["Вставь ссылку вида …#f=…", "Kleebi link kujul …#f=…", "Paste a link like …#f=…"],
  ["Друг наводит камеру, открывается сайт и сравнение с тобой. В ссылке только школа, класс", "Sõber suunab kaamera, avaneb sait ja võrdlus sinuga. Lingis on ainult kool, klass", "Your friend points the camera, the site opens and compares with you. The link holds only school, class"],
  [" и группы", " ja rühmad", " and groups"],
  ["Свечение акцента", "Aktsendi kuma", "Accent glow"], ["Выключено", "Väljas", "Off"], ["При наведении", "Hõljutamisel", "On hover"], ["Всегда", "Alati", "Always"],
  ["дня", "päeva", "days"], ["дней", "päeva", "days"],
  ["Цвет 1", "Värv 1", "Colour 1"], ["Расписание обновлено", "Tunniplaan uuendatud", "Timetable updated"], ["Выходной", "Vaba päev", "Day off"], ["Сегодня звонков нет", "Täna kellasid pole", "No bells today"], ["Цвет 2", "Värv 2", "Colour 2"],
  ["Стипендия", "Stipendium", "Scholarship"], ["Пока не проходишь", "Praegu ei kvalifitseeru", "Not eligible yet"], ["Проходишь", "Kvalifitseerud", "Eligible"],
  ["Пока не посчитать", "Veel ei saa arvutada", "Can't calculate yet"], ["Прогулы по предметам", "Põhjuseta puudumised ainete kaupa", "Unexcused absences by subject"],
  ["Средний по предметам", "Keskmine ainete kaupa", "Average by subject"], ["Оценок за год", "Hindeid aastas", "Grades this year"], ["Прогулов за год", "Põhjuseta puudumisi aastas", "Unexcused this year"],
  ["Прогулы", "Põhjuseta puudumised", "Unexcused absences"], ["нужно", "vaja", "need"], ["До 3,7 не хватает", "3,7-ni puudu", "Short of 3.7 by"],
  ["без уважительной причины", "põhjuseta", "unexcused"], ["можно ещё", "veel lubatud", "still allowed"], ["уроков", "tundi", "lessons"],
  ["Считается за учебный год", "Arvestatakse õppeaasta kohta", "Counted for the school year"], ["Считается за", "Arvestatakse", "Counted for"], ["оценки и пропуски из Tahvel.", "hinded ja puudumised Tahvelist.", "grades and absences from Tahvel."],
  ["Средний — простое среднее всех оценок, прогулы — пропуски без уважительной причины, опоздания не считаются.", "Keskmine on kõigi hinnete lihtne keskmine, arvesse lähevad põhjuseta puudumised, hilinemised mitte.", "Average is the plain mean of all grades; only unexcused absences count, lateness doesn't."],
  ["Число уроков взято из журналов Tahvel.", "Tundide arv on võetud Tahveli päevikutest.", "Lesson count comes from Tahvel journals."],
  ["Число уроков посчитано примерно по обычному расписанию, каникулы не вычтены, поэтому настоящий процент может быть выше.", "Tundide arv on hinnanguline tavalise tunniplaani järgi, vaheaegu pole maha arvatud, seega tegelik protsent võib olla suurem.", "Lesson count is estimated from the regular timetable without holidays, so the real percentage may be higher."],
  ["Точные правила — у школы.", "Täpsed reeglid on koolil.", "Your school has the exact rules."],
  ["Средний · нужно ≥ 3,7", "Keskmine · vaja ≥ 3,7", "Average · need ≥ 3.7"], ["По порядку", "Järjekorras", "In order"], ["Все оценки", "Kõik hinded", "All grades"],
  ["Предметы", "Ained", "Subjects"], ["Предмет", "Aine", "Subject"], ["без причины", "põhjuseta", "unexcused"], ["опозд.", "hilin.", "late"],
  ["оценок", "hinnet", "grades"], ["оценки", "hinnet", "grades"], ["оценка", "hinne", "grade"], ["Оценка", "Hinne", "Grade"], ["Без предмета", "Aineta", "No subject"],
  ["Оценок за период", "Hindeid perioodis", "Grades this period"], ["Прогулов за период", "Põhjuseta puudumisi perioodis", "Unexcused this period"],
  ["По периодам", "Perioodide kaupa", "By period"], ["Средний за год · нужно ≥ 3,7", "Aasta keskmine · vaja ≥ 3,7", "Year average · need ≥ 3.7"],
  ["Средний", "Keskmine", "Average"], ["период", "periood", "period"], ["Учебный год", "Õppeaasta", "School year"], ["Год", "Aasta", "Year"], ["ещё не начался", "pole veel alanud", "not started yet"],
  ["Число уроков посчитано примерно по обычному расписанию без каникул; отменённые уроки и e-õppe päev не учтены.", "Tundide arv on hinnanguline tavalise tunniplaani järgi ilma vaheaegadeta; ärajäänud tunde ja e-õppe päevi pole arvestatud.", "Lesson count is estimated from the regular timetable without holidays; cancelled lessons and e-learning days aren't counted."],
];
const ESC = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RULES = { et: [], en: [] };
for (const l of ["et", "en"]) {
  const i = l === "et" ? 1 : 2;
  RULES[l] = [...PHRASES].sort((a, b) => b[0].length - a[0].length)
    .map((p) => [new RegExp(`(?<![А-Яа-яЁё])${ESC(p[0])}(?![А-Яа-яЁё])`, "g"), p[i]]);
}
export function translateText(s) {
  if (lang === "ru" || !s || !/[А-Яа-яЁё]/.test(s)) return s;
  for (const [re, to] of RULES[lang]) s = s.replace(re, to);
  return s;
}
export function translateDom(root) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && n.parentElement.closest("#langSeg, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  // исходный русский текст запоминается, поэтому язык можно менять туда-обратно без перезагрузки
  for (const n of nodes) {
    if (n.__ru === undefined || (n.nodeValue !== n.__tr)) n.__ru = n.nodeValue;
    const v = translateText(n.__ru);
    n.__tr = v;
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  root.querySelectorAll("[aria-label],[placeholder]").forEach((e) => {
    for (const a of ["aria-label", "placeholder"]) {
      if (!e.hasAttribute(a)) continue;
      const key = "ru" + a.replace(/-/g, "");
      if (!e.dataset[key] || e.getAttribute(a) !== e.dataset[key + "tr"]) e.dataset[key] = e.getAttribute(a);
      const v = translateText(e.dataset[key]);
      e.dataset[key + "tr"] = v;
      e.setAttribute(a, v);
    }
  });
}
