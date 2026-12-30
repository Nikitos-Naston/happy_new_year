# Эпизод 03 · Алоха, прод!

[Сценарий](story-03.json) · [Локальная ссылка Кости](http://localhost:5173/?story=cocoa-night)

После `npm run dev` эпизод открывается по ключу `cocoa-night`. Команда `npm run episode:03` создаёт автономный файл `Hello-Kind-World-cocoa-night.html`. Включён локальный просмотр черновика.

## Графика

Ресурсы лежат в `public/media/`. Фестиваль 960×640, панорама 480×320 и [коктейль 72×80](../public/media/tropical_mocktail_v2.png) получены встроенным ImageGen. Высота стакана с украшениями в сцене составляет 16 логических пикселей. Пальмы, доски, гирлянды, павильоны и сцена входят в фон. `festival_lights.png`, `festival_stage_lights.png` и `festival_bunting.png` — прозрачные слои, которые управляются сценарием. Для трёх ролей взята ходьба готового путника с тремя палитрами одежды. Готовый спрайт Кости показан с высотой кадра 36 логических пикселей вместо стандартных 32.

## Записи

Ожидаемые файлы в `public/media/personal/03_vereshchagin/`. Весь текст реплик находится в сценарии.

```text
01_arrival.m4a
02_intro.m4a
03_incident.m4a
04_ai.m4a
05_restart.m4a
06_team.m4a
07_release.m4a
08_rest.m4a
09_greeting.m4a
```

Туда же можно положить `festival.m4a` с оригинальной инструментальной мелодией. Этот файл необязателен. Без записей показываются субтитры, а музыканту сопутствуют пиксельные ноты.

## Промпты встроенного ImageGen

### hawaiian_festival.png

One original game map for a cozy handcrafted 16-bit pixel RPG, New Year's Eve at a snowy small-town tropical-themed festival. 3:2 landscape, exact top-down three-quarter view on a rectangular map. Cool indigo winter light and saturated but unlit coral, teal, lime, and peach woodwork. Large discrete crisp pixels appropriate for a 960×640 world, small 24×32 sprites will be overlaid. Top quarter filled with snow-covered timber cottages and firs. At x ~52%, y ~42%, small wide empty music stage with dark turquoise backing, snow-edged wood deck and low front stairs. Bare neutral fixtures, no musicians. In the lower-left at x ~27%, y ~65%, an open rest nook with snow-tipped decorative palm, upright colorful surfboard, and a cozy bench with cushions. At upper-left of stage a timber stand with trays of tropical fruit drinks. To the right of stage at x ~77%, y ~43% a small open wooden festival pavilion, floral garlands and unlit multicolor lanterns, neatly wrapped gifts stacked by right edge. Decorative palm trees near edges have snow on their fronds. Flowers are decorations, no stereotyped cultural motifs. Lower third is a broad, mostly empty snowy plaza with small footpaths and subtle shadows, easy paths between central stage and seating. Strong visual focal point on center stage. Keep the center foreground clear and free of foreground objects. IMPORTANT do not draw any glowing stage lights or glowing festival string lights, those will be turned on in game. Only ambient soft blue twilight and faint window glow in far buildings. No interface, no lettering, no figures, no people, no horizon, no falling snow. Full-bleed finished background.

### hawaiian_beach.png

Original full-bleed landscape pixel art panorama for a cozy 16-bit RPG cutscene, exact 3:2 aspect ratio. A warm, serene imagined tropical ocean from a slightly elevated beach viewpoint. Layered blue-teal transparent ocean waves breaking with ivory pixel foam along butter-colored sand. Late warm peach and lilac sky, subtle island silhouettes, one dark framing palm at the right edge, and a simple surfboard leaning in the lower left. Keep the interesting wave crest in center, clear composition on portrait crop. Paint with deliberate crisp pixels and recognizable clusters, hand-crafted video game aesthetic, appealing vivid but cohesive colors. No characters, text, interface, logos or border.

### tropical_mocktail.png

One small isolated pixel game prop on a truly transparent background. A wide clear glass with a golden orange fruit mocktail, mint leaves, tiny coral paper umbrella, and an orange slice. 16-bit original cozy pixel RPG item seen from a top-down three-quarter view. Crisp large pixel clusters and dark outline, readable as a 24×30 pixel sprite. All glass and umbrella in frame. No shadow outside sprite, no surroundings, no text.

### tropical_mocktail_v2.png

Create one isolated game-ready sprite on perfectly transparent background, for an original cozy 16-bit pixel art game. Beautiful low wide transparent tumbler with a bright amber and coral non-alcoholic tropical drink. Three-quarter orthographic view from slightly above, visible oval rim, generous clear glass highlights, two chunky ice cubes, small lime wedge and one coral paper umbrella, angled subtly to the right. Have just a few larger carefully placed clusters of pixels per feature so the silhouette and drink details remain clear even when displayed at about twenty world pixels tall. Strong indigo pixel outline and clean dark contact edge, no blurry lighting or speckling. One sprite in the center, narrow empty margins, straighten the glass vertically. No additional objects, background, floating sparkles, lettering, or cast shadow.
