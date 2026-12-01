# Уроки — расписание EduPage с заменами

Следующий урок, кабинет, замены и неделя для любой школы на EduPage. Работает на сайте, на Android (приложение + виджет), на iPhone (приложение + виджет) и в Scriptable.

**Сайт:** https://kkostyy.github.io/Timetable-/
**Скачать:** [Releases](https://github.com/kkostyy/Timetable-/releases) — `Uroki.apk`, `Uroki.ipa`, `Uroki-Scriptable.js`

## Что умеет

- Главная: что идёт сейчас и что дальше, кабинет крупно, кольцо «сколько осталось», прогресс дня.
- Неделя с заменами (эта и следующая), отменённые уроки зачёркнуты.
- Замены: моего класса или всей школы.
- Обычное (постоянное) расписание по дням.
- Профиль: имя, фото, школа (любая ссылка EduPage), класс и группы (1/2 гр., мальчики/девочки…).
- Настройки: 10 палитр и свои цвета, фото на карточке и виджете, названия предметов по-русски или как в EduPage.
- Свои рисованные иконки предметов.
- Уведомления о новых заменах (Android, iPhone, Scriptable).

## Установка

**Android.** Скачай `Uroki.apk` из Releases, открой, разреши установку. Виджет: зажми рабочий стол → Виджеты → «Уроки». Растягивается в любую сторону — раскладка подстраивается под размер.

**iPhone (приложение).** `Uroki.ipa` ставится через [SideStore](https://sidestore.io) или [AltStore](https://altstore.io); бесплатная подпись живёт 7 дней, потом SideStore/AltStore продлевает её. Виджет: экран Домой → «+» → «Уроки».

**iPhone (Scriptable, без установки приложения).** Скопируй `Uroki-Scriptable.js` в новый скрипт [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), нажми ▶ и выбери класс. Затем добавь виджет Scriptable и выбери этот скрипт.

**Сайт как приложение.** Открой сайт → «Поделиться» → «На экран Домой» (iPhone) или ⋮ → «Добавить на главный экран» (Android).

## Как это устроено

```
web/            сайт и интерфейс приложений (один код): core.js — EduPage и логика уроков,
                app.js — интерфейс, theme.js — темы, icons.json — иконки, dict.json — переводы
android/        Kotlin: WebView с web/, виджет (5 раскладок), фоновая проверка замен
ios/            SwiftUI + WidgetKit (XcodeGen: ios/project.yml), WKWebView с web/
scriptable/     Uroki.template.js → Uroki.js (иконки и словарь подставляет scripts/build-scriptable.mjs)
scripts/        update-data.mjs — скачивает расписание для сайта; gen_icons.py — иконки
schools.txt     школы, которые скачивает сайт
```

Приложения и Scriptable берут расписание прямо с EduPage на телефоне. Сайту браузер этого не позволяет (EduPage не отдаёт CORS-заголовки), поэтому GitHub Actions раз в час в учебное время скачивает расписание всех классов из `schools.txt` и публикует его вместе с сайтом.

## Добавить школу на сайт

Допиши ссылку на её расписание EduPage в `schools.txt` (одна ссылка на строку). В приложениях любую ссылку можно вставить прямо в профиле.

## Сборка

- **Сайт и расписание** (`.github/workflows/site.yml`) — по расписанию и при изменениях в `web/`.
- **Приложения** (`.github/workflows/apps.yml`) — APK и `.ipa` при изменениях. Релиз: Actions → «Приложения» → Run workflow → версия, например `v1.0.1`.

Чтобы APK из Actions обновлялся поверх уже установленного, его нужно всегда подписывать одним ключом. Добавь в Settings → Secrets and variables → Actions:
`UROKI_KEYSTORE_B64` (файл ключа в base64), `UROKI_KEYSTORE_PASSWORD`, `UROKI_KEY_ALIAS`, `UROKI_KEY_PASSWORD`. Без них сборка подписывается временным ключом.

Локально: `cd android && ./gradlew assembleRelease` (нужен Android SDK); `cd ios && xcodegen && open Uroki.xcodeproj` (macOS).

Данные расписания принадлежат школам и EduPage (aSc Timetables); проект только показывает их удобнее.
