# Hello, Kind World!

Интерактивный новогодний мультфильм на TypeScript, Phaser и Vite. В проекте 15 персональных историй с локальной ссылкой и отдельный демонстрационный фильм. У персональных историй общий финал со снимком 15 персонажей и открыткой, которую можно сохранить в PNG. Итоги проверки и порядок выпуска собраны в [отчёте](reports/FINAL-INTEGRATION.md).

## Персональные ссылки

Для локального просмотра запустите `npm run dev`. Все истории также доступны через [панель автора](http://localhost:5173/?dev=1).

Реплики и страницы поздравлений ждут нажатия «Продолжить». На компьютере текст также можно листать клавишей Enter или пробелом.

Ссылки для рассылки рассчитаны на стандартный адрес GitHub Pages репозитория `Nikitos-Naston/happy_new_year`. Все 14 историй имеют статус `ready` в [реестре](stories/registry.json) и входят в production-сборку. После публикации проверьте каждую ссылку перед отправкой. [Порядок выпуска](reports/FINAL-INTEGRATION.md#перед-публикацией)

| Кому | Локальный просмотр | Ссылка для рассылки после публикации |
|---|---|---|
| Саша Хвостов | [Открыть](http://localhost:5173/?story=amber-post) | [amber-post](https://nikitos-naston.github.io/happy_new_year/?story=amber-post) |
| Витя Снуриницын | [Открыть](http://localhost:5173/?story=silver-moon) | [silver-moon](https://nikitos-naston.github.io/happy_new_year/?story=silver-moon) |
| Костя Верещагин | [Открыть](http://localhost:5173/?story=cocoa-night) | [cocoa-night](https://nikitos-naston.github.io/happy_new_year/?story=cocoa-night) |
| Саша Дьякова | [Открыть](http://localhost:5173/?story=winter-lace) | [winter-lace](https://nikitos-naston.github.io/happy_new_year/?story=winter-lace) |
| Алексей Цыбульников | [Открыть](http://localhost:5173/?story=snow-trail) | [snow-trail](https://nikitos-naston.github.io/happy_new_year/?story=snow-trail) |
| Степан Легачев | [Открыть](http://localhost:5173/?story=small-comet) | [small-comet](https://nikitos-naston.github.io/happy_new_year/?story=small-comet) |
| Сергей Хисамов | [Открыть](http://localhost:5173/?story=misty-pine) | [misty-pine](https://nikitos-naston.github.io/happy_new_year/?story=misty-pine) |
| Евгений Григорьев | [Открыть](http://localhost:5173/?story=warm-lantern) | [warm-lantern](https://nikitos-naston.github.io/happy_new_year/?story=warm-lantern) |
| Вадим Журмилов | [Открыть](http://localhost:5173/?story=blue-scarf) | [blue-scarf](https://nikitos-naston.github.io/happy_new_year/?story=blue-scarf) |
| Владислав Верминский | [Открыть](http://localhost:5173/?story=star-bridge) | [star-bridge](https://nikitos-naston.github.io/happy_new_year/?story=star-bridge) |
| Данил Шакиров | [Открыть](http://localhost:5173/?story=snowy-path) | [snowy-path](https://nikitos-naston.github.io/happy_new_year/?story=snowy-path) |
| Алексей Пустовит | [Открыть](http://localhost:5173/?story=frost-bell) | [frost-bell](https://nikitos-naston.github.io/happy_new_year/?story=frost-bell) |
| Рита Петрова | [Открыть](http://localhost:5173/?story=pine-glow) | [pine-glow](https://nikitos-naston.github.io/happy_new_year/?story=pine-glow) |
| Егор Морозов | [Открыть](http://localhost:5173/?story=northern-sky) | [northern-sky](https://nikitos-naston.github.io/happy_new_year/?story=northern-sky) |
| Никита Стась | [Открыть](http://localhost:5173/?story=first-spark) | [northern-sky](https://nikitos-naston.github.io/happy_new_year/?story=first-spark) |


## Эпизод 01 · Дорога к звёздам

Локальная копия для автора — **Hello-Kind-World-amber-post.html** в корне проекта. Её можно открыть двойным щелчком. Для пересборки выполните `npm run episode`. При запущенном `npm run dev` работает [персональная ссылка Саши](http://localhost:5173/?story=amber-post).

Идите вверх по тропе стрелками, WASD или экранными кнопками. Подойдите к трём доскам в любом порядке или коснитесь каждой, затем нажмите «Восстановить мост». «Пропустить» завершает текущий интерактив автоматически. [Сценарий](stories/story-01.json) · [Ресурсы и запись реплик](stories/episode-01.md)

## Эпизод 02 · Последний электробус

Откройте **Hello-Kind-World-silver-moon.html** двойным щелчком либо запустите `npm run dev` и перейдите по [локальной ссылке Вити](http://localhost:5173/?story=silver-moon). В панели диагностики последовательно нажимайте подсвеченные модули. Для автоматического прохождения нажмите «Пропустить». После добавления записей пересоберите автономный файл командой `npm run episode:02`.

[Сценарий](stories/story-02.json) · [Робот, графика и тексты для записи](stories/episode-02.md)

## Эпизод 03 · Алоха, прод!

Откройте **Hello-Kind-World-cocoa-night.html** или запустите `npm run dev` и перейдите по [локальной ссылке Кости](http://localhost:5173/?story=cocoa-night). Чтобы обновить автономную копию после записи озвучки, выполните `npm run episode:03`.

[Сценарий](stories/story-03.json) · [Ресурсы и запись реплик](stories/episode-03.md)

## Посмотреть демо

Дважды щёлкните по **Hello-Kind-World-Demo.html** в корне проекта. Автономный файл содержит только демонстрацию и её ресурсы. Кнопка «Начать» открывает фильм и разрешает звук. Сейчас демо идёт с субтитрами. В сцене с книгой подойдите к скамейке стрелками, WASD или экранными кнопками, нажмите на книгу или пропустите действие.

## Режим автора

Для работы из исходников нужны Node.js 24 и npm. В корне проекта выполните

```sh
npm ci
npm run dev
```

По умолчанию Vite открывает порт 5173. Если он занят, используйте адрес из терминала с теми же путями.

После первой подготовки графики можно запускать панель напрямую командой `npm run studio`. Она использует последний отчёт и позволяет посмотреть ошибки даже при неполном наборе файлов. После изменения PNG повторите `npm run assets`.

| Путь | Что открывается |
|---|---|
| [/?dev=1](http://localhost:5173/?dev=1) | Панель автора, только в разработке |
| [/?story=demo](http://localhost:5173/?story=demo) | Демо без панели |
| [/lab.html](http://localhost:5173/lab.html) | Лаборатория первого этапа |
| [Корень](http://localhost:5173/) | Нейтральный экран для посетителя без ссылки |

В панели выберите строку и начальную сцену. «Смотреть» продолжает показ до конца. «Макет» использует демонстрационный сценарий с выбранным спрайтом, пока персональный JSON отсутствует. «Только сцена» останавливает показ на выбранном плане. Во время показа можно перейти к следующему событию, изменить скорость, перезапустить фильм или вернуться к каталогу. «Обновить» перечитывает сценарии. Кнопка «Ссылка» копирует адрес с текущим доменом и путём. Для отправки после согласованной публикации замените локальную часть на адрес сайта с каталогом репозитория.

В [общем вступлении](stories/common.json) камера показывает город, офис, улицу и ёлку. После семи реплик появляется заголовок и автоматически начинается персональная история. В текущей версии работает текстовый режим. Возможность будущей озвучки сохраняется в [настройках воспроизведения](stories/playback.json). После личного поздравления панель автора позволяет отдельно открыть построение команды, снимок, общее послание и открытку.

Для проверки с телефона в доверенной сети запустите `npm run dev -- --host 0.0.0.0` и откройте адрес Network с нужным параметром. Не открывайте сервер разработки в интернете. Для проверки одного только публичного набора используйте `npm run build` и `npm run preview -- --host 0.0.0.0`.

## Подготовка и проверка

[Как добавить фильм, локацию, изображение и озвучку](stories/README.md) · [Пример JSON](stories/demo.json) · [JSON Schema](stories/story.schema.json)

| Команда | Результат |
|---|---|
| `npm run assets` | Проверка оригинальных PNG и обновление public/generated |
| `npm run validate` | Проверка реестра, структуры, переходов и ресурсов по подготовленным данным |
| `npm test` | Подготовка ресурсов, валидация, модульные тесты |
| `npm run build` | Подготовка, валидация, TypeScript и публичный dist |
| `npm run preview` | Локальный просмотр dist, добавьте `?story=demo` |
| `npm run demo` | Сборка dist и автономного Hello-Kind-World-Demo.html |
| `npm run portable` | Пересборка автономной лаборатории Hello-Kind-World.html |

Установите Chromium командой `npx playwright install chromium`, затем запустите `npm run test:browser`. Playwright отдаёт файлы dist под виртуальным путём репозитория без внешнего сайта. Тест проходит маршрут, действия, искру и повтор на компьютере и в эмуляции телефона. Отдельная проверка лаборатории запускается через `node tools/lab-browser.mjs` после подготовки ресурсов и требует свободного порта 4173.

## Публикация

Ни одна из локальных команд не публикует проект. Выпускать только dist и только после отдельного решения автора. Настроенный процесс GitHub Pages запускается вручную через GitHub Actions, проверяет сборку и отправляет dist. Не делайте исходный репозиторий открытым без проверки вложенных данных. Публичная ссылка не защищает содержимое фильма от чтения и пересылки.

## Материалы

[Подготовка локаций общего вступления](location-spec.md) — размеры и слои офиса, города и площади, точки огоньков, коллизии, кадрирование и примеры JSON.

[Концепция](vision.md) · [Техническая спецификация](technical-spec.md) · [Художественное направление](art-direction.md) · [Графические материалы](asset-audit.md) · [AGENTS.md](AGENTS.md)

В лаборатории WASD и стрелки двигают персонажа. Q и E или стрелки карточки переключают героя. «Спрайты» открывает инспектор с выбором направления, скорости, кадра и детализации. Для просмотра предметов выберите последний пункт списка.
