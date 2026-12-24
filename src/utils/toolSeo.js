import { guides } from '../data/toolGuides.js';
const SEO_TOOLS = {
  ru: {
    'audio-converter': { title: 'Аудиоконвертер онлайн — MP3, WAV, FLAC, M4A и WMA' },
    'audio-enhancer': { title: 'Улучшить звук онлайн — убрать шум и эхо из записи' },
    'light-studio': { title: 'Генератор свечения онлайн — Студия света 2D и 3D' },
    'cdr-converter': { title: 'CDR в PDF онлайн — CorelDRAW в SVG, PNG и JPG' },
    'yt-thumbnail': { title: 'Скачать превью видео YouTube по ссылке' },
    'font-pairs': { title: 'Подбор шрифтовых пар для заголовков и текста' },
    'image-converter': { title: 'Конвертер изображений онлайн — PNG, JPG, WebP, HEIC, TIFF, PSD и др.', keywords: 'конвертер изображений, конвертировать webp в png, jpg в png, heic в jpg, конвертер картинок онлайн, изменить формат изображения' },
    'stem-splitter': { title: 'Разделить песню на вокал и минус онлайн — стемы нейросетью бесплатно', keywords: 'разделить песню на дорожки, отделить вокал от музыки, сделать минус онлайн, разделение на стемы, demucs онлайн, убрать голос из песни' },
    compressor: { title: 'Сжать изображение до нужного размера онлайн — бесплатно', keywords: 'сжать изображение, сжать фото онлайн, уменьшить размер картинки, сжать jpg, сжать png, компрессор изображений до кб' },
    'background-remover': { title: 'Удалить фон с фото онлайн — бесплатно, без регистрации', keywords: 'удалить фон, убрать фон с фото, удалить фон онлайн, вырезать фон, фон прозрачный онлайн бесплатно' },
    upscaler: { title: 'Увеличить фото онлайн в 2 или 4 раза с ИИ', keywords: 'увеличить изображение, апскейл фото, улучшить качество фото, увеличить картинку без потери качества, ai upscale' },
    'photo-restore': { title: 'Реставрация старых фото онлайн (AI) — восстановить лица и улучшить качество', keywords: 'реставрация старых фото, восстановить старое фото, улучшить качество старого фото, восстановление лиц онлайн, restoreformer, real-esrgan онлайн, оживить старое фото' },
    'color-converter': { title: 'Конвертер цветов онлайн — HEX, RGB, HSL, CMYK', keywords: 'конвертер цветов, hex в rgb, rgb в hex, перевести цвет в hex, hsl, cmyk онлайн' },
    'contrast-checker': { title: 'Проверка контраста цветов онлайн (WCAG) — бесплатно', keywords: 'проверка контраста, контраст текста и фона, wcag контраст, контрастность цветов онлайн, доступность цвета' },
    'palette-extractor': { title: 'Извлечь палитру цветов из изображения онлайн', keywords: 'палитра из фото, извлечь цвета из картинки, определить цвета изображения, подбор палитры онлайн' },
    'favicon-generator': { title: 'Генератор favicon онлайн — иконки сайта из картинки бесплатно', keywords: 'генератор favicon, сделать favicon, иконка сайта, favicon из png, favicon ico онлайн' },
    'qr-generator': { title: 'Генератор QR-кода онлайн — создать QR бесплатно, с цветом', keywords: 'генератор qr кода, создать qr код, qr код онлайн, сделать qr, qr код с цветом бесплатно' },
    crop: { title: 'Обрезать фото онлайн — кадрирование с пропорциями бесплатно', keywords: 'обрезать фото, кадрировать изображение, обрезка фото онлайн, обрезать картинку 1:1 16:9, кроп онлайн' },
    watermark: { title: 'Водяной знак на фото онлайн — наложить логотип пакетно', keywords: 'водяной знак, наложить водяной знак, watermark онлайн, вотермарк на фото, защитить фото логотипом' },
    'color-grade': { title: 'Цветокоррекция фото онлайн — экспозиция, контраст, резкость', keywords: 'цветокоррекция онлайн, обработать фото, коррекция цвета, экспозиция контраст резкость, редактор фото онлайн' },
    'box-shadow': { title: 'Генератор CSS box-shadow онлайн — тени с кодом', keywords: 'генератор теней css, box-shadow generator, css тень, сгенерировать тень css онлайн' },
    'gradient-generator': { title: 'Генератор CSS-градиентов онлайн — код градиента в клик', keywords: 'генератор градиентов css, css gradient, сделать градиент онлайн, линейный радиальный градиент код' },
    glassmorphism: { title: 'Генератор glassmorphism (матовое стекло) CSS онлайн', keywords: 'glassmorphism generator, матовое стекло css, эффект стекла, frosted glass css онлайн' },
    'image-metadata': { title: 'Удалить метаданные (EXIF) из фото онлайн — очистка C2PA/AI-меток', keywords: 'удалить метаданные, очистить exif, удалить exif из фото, убрать geo из фото, удалить c2pa ai метки' },
    'pixel-generator': { title: 'Генератор пиксель-арт спрайтов онлайн (бета) — иконки и спрайты по тексту', keywords: 'генератор пиксель арт, нейросеть пиксель арт, генератор спрайтов, pixel art generator, пиксельные иконки для игр, спрайты для игры онлайн' },
    pixelizer: { title: 'Пикселизатор онлайн — сделать пиксель-арт из фото + вектор', keywords: 'пикселизатор, сделать пиксель арт, pixel art из фото, пикселизация изображения онлайн, пиксель в вектор' },
    duotone: { title: 'Дуотон онлайн — перекрасить фото в два цвета бесплатно', keywords: 'дуотон, duotone онлайн, фото в два цвета, эффект duotone, двухцветное фото' },
    'mesh-gradient': { title: 'Генератор mesh-градиента онлайн — CSS и PNG', keywords: 'mesh gradient generator, меш градиент, многоцветный градиент css, сетчатый градиент онлайн' },
  },
  en: {
    'audio-converter': { title: 'Audio converter online — MP3, WAV, FLAC, M4A and WMA' },
    'light-studio': { title: 'Glow effect generator online — 2D and 3D Light Studio' },
    'cdr-converter': { title: 'CDR to PDF online — CorelDRAW to SVG, PNG or JPG' },
    'stem-splitter': { title: 'Stem splitter online — separate vocals, drums and bass with AI, free', keywords: 'stem splitter, vocal remover, separate vocals from music, make instrumental, demucs online, split song into stems' },
    'image-converter': { title: 'Image converter online — PNG, JPG, WebP, HEIC, TIFF, PSD and more', keywords: 'image converter, convert webp to png, heic to jpg, change image format online, free image converter' },
    'background-remover': { title: 'Remove background from image online — free, no sign-up', keywords: 'remove background, background remover, remove bg online, transparent background, cut out background free' },
    compressor: { title: 'Compress image to target size online — free', keywords: 'compress image, reduce image size, compress jpg png, image compressor to kb online' },
  },
};

export function autoKeywords(title, lang) {
  const base = String(title).toLowerCase().replace(/[()]/g, '');
  return lang === 'ru'
    ? `${base}, онлайн, бесплатно, в браузере, без регистрации, инструмент для дизайнера`
    : `${base}, online, free, in browser, no sign-up, designer tool`;
}


const SPECIFIC_FAQS = {
  'thumbnail-test': {"ru":[{"q":"Можно ли предсказать CTR?","a":"Страница показывает размер текста и перекрытие таймером. Для измерения кликабельности нужны реальные показы и клики."}],"en":[{"q":"Can this predict CTR?","a":"Use the mockup to inspect legibility and timer placement. Measuring CTR requires real impressions and clicks."}]},
  'shorts-safe-zones': {"ru":[{"q":"У всех зрителей одинаковые отступы?","a":"Это ориентиры. Раскладка зависит от устройства, длины описания и версии приложения. Поля можно изменить."}],"en":[{"q":"Are margins the same on every device?","a":"The guides are estimates. Layouts vary by device, app version and caption length. Adjust the margins as needed."}]},
  'print-check': {"ru":[{"q":"Повысит ли экспорт PDF детализацию?","a":"Исходные пиксели ограничивают детализацию. При нехватке разрешения уменьшите размер отпечатка или возьмите более крупный оригинал."}],"en":[{"q":"Will PDF export increase detail?","a":"Detail is limited by the source pixels. Try a smaller print or a larger original if resolution is low."}]},
  'thumbnail-budget': {"ru":[{"q":"Если объём не совпадает с пакетом?","a":"Расчёт использует открытые цены за штуку. Условия дополнительных работ согласуются со студией. Автосписаний нет."}],"en":[{"q":"What if my volume differs from a plan?","a":"Estimates use published individual rates. Confirm extra work with the studio. There are no automatic charges."}]},
  'design-brief': {"ru":[{"q":"Бриф отправляется автоматически?","a":"Нет. Скачайте документ или скопируйте текст и передайте его выбранному исполнителю самостоятельно."}],"en":[{"q":"Is the brief submitted automatically?","a":"No. Download the document or copy the text and share it with your chosen designer."}]},
  'youtube-chapters': {"ru":[{"q":"Почему последняя глава требует длительность ролика?","a":"Конец последней главы совпадает с концом ролика. Без общей длительности её длину вычислить нельзя."}],"en":[{"q":"Why does the last chapter need a video duration?","a":"It ends with the video. Its length is unknown without the total duration."}]},
  'subtitle-converter': {"ru":[{"q":"Как исправить отставание субтитров на полсекунды?","a":"Укажите −500 мс. Если реплика уйдёт за начало ролика, редактор попросит уменьшить сдвиг."}],"en":[{"q":"How can I fix subtitles that appear half a second late?","a":"Enter −500 ms. Reduce the shift if a cue would start before the video."}]},
  'utm-builder': {"ru":[{"q":"Что будет с метками в исходной ссылке?","a":"Пять стандартных UTM-полей заменяются значениями формы. Другие параметры и фрагмент после решётки сохраняются."}],"en":[{"q":"What happens to tags in the source URL?","a":"The five standard campaign fields are replaced by the form. Other parameters and the page fragment are retained."}]},
  'carousel-splitter': {"ru":[{"q":"Как избежать зазоров между слайдами?","a":"Не оставляйте поля между фрагментами исходника. Слайды вырезаются последовательно из единой композиции."}],"en":[{"q":"How do I avoid gaps between slides?","a":"Keep the original design continuous. Slides are cut in order from a single composition."}]},
  'design-feedback': {"ru":[{"q":"Как связаны метки и комментарии?","a":"Номера на макете соответствуют списку в PDF. После удаления метки номера пересчитываются."}],"en":[{"q":"How are notes linked to the design?","a":"Pin numbers match the list in the PDF. Deleting a pin renumbers the remaining notes."}]},
  'cdr-converter': {
    ru: [{q:'Что сохраняется в PDF?',a:'В PDF попадает растровая копия первой страницы CDR. Для дальнейшей работы с контурами выберите SVG. Сложные эффекты и шрифты могут отличаться.'},
      {q:'Чем отличается CRD от CDR?',a:'CDR — рисунок CorelDRAW. CRD может быть картотекой Windows. Из неё читаются текстовые записи MGC и RRG без вложенных объектов.'}],
    en: [{q:'Is this a vector PDF?',a:'PDF exports a raster copy of the first page. Choose SVG for paths. Fonts and effects may differ.'}],
  },
  'light-studio': {
    ru:[{q:'Как сохранить световой фон?',a:'Выберите палитру и положение камеры. Остановите движение на нужном кадре и нажмите PNG.'}],
    en:[{q:'How do I save a background?',a:'Choose a palette and camera position. Pause on a frame and select PNG.'}],
  },
  'audio-converter': {
    ru:[{q:'Как извлечь звук из видео?',a:'Добавьте видео и выберите аудиоформат. Будет преобразована первая звуковая дорожка.'},
      {q:'Можно ли вернуть качество MP3, сохранив во FLAC?',a:'Нет. FLAC сохранит декодированный звук без новых потерь, но уже утраченные детали не вернутся.'}],
    en:[{q:'How do I extract audio from video?',a:'Choose a video and output format. The first audio stream is converted.'}],
  },
  'audio-enhancer': {
    ru:[{q:'С чего начать обработку подкаста?',a:'Попробуйте бережную обработку речи с целью −16 LUFS. Сравните тихие слова и паузы на одинаковой громкости.'}],
    en:[{q:'Where do I start with a podcast?',a:'Try the gentle speech preset at −16 LUFS. Compare quiet phrases and pauses at a matched volume.'}],
  },
  'image-converter': {
    ru: [
      { q: 'Какие форматы поддерживает конвертер?', a: 'PNG, JPG, WebP, AVIF, TIFF, GIF, BMP, ICO, PSD, HEIC, TGA и десятки других — конвертация в любую сторону, в том числе пакетно.' },
      { q: 'Можно ли конвертировать HEIC в JPG?', a: 'Да. Загрузите файлы .heic с iPhone — конвертер декодирует их прямо в браузере и сохранит в JPG, PNG или WebP, ничего не отправляя на сервер.' },
      { q: 'Меняется ли качество при конвертации?', a: 'Для PNG, WebP и TIFF конвертация без потерь. Для JPG можно задать качество вручную.' },
    ],
    en: [
      { q: 'Which formats does the converter support?', a: 'PNG, JPG, WebP, AVIF, TIFF, GIF, BMP, ICO, PSD, HEIC, TGA and dozens more — convert in any direction, in batch too.' },
      { q: 'Can I convert HEIC to JPG?', a: 'Yes. Drop .heic files from your iPhone — the converter decodes them right in the browser and saves to JPG, PNG or WebP without uploading anything.' },
      { q: 'Does converting change the quality?', a: 'For PNG, WebP and TIFF the conversion is lossless. For JPG you can set the quality manually.' },
    ],
  },
  compressor: {
    ru: [
      { q: 'Как сжать фото до определённого размера в КБ?', a: 'Укажите целевой вес, например 200 КБ — инструмент подбирает качество бинарным поиском и при необходимости уменьшает разрешение, чтобы попасть в лимит.' },
      { q: 'В каком формате сохраняется сжатое фото?', a: 'AVIF, WebP, MozJPEG или PNG (OxiPNG, без потерь) — это кодеки Squoosh. Режим «Авто» пробует форматы и выбирает лучший по объективной метрике PSNR.' },
    ],
    en: [
      { q: 'How do I compress a photo to a specific KB size?', a: 'Set a target size, e.g. 200 KB — the tool tunes quality with a binary search and downscales if needed to hit the limit.' },
      { q: 'What format is the compressed photo saved in?', a: 'AVIF, WebP, MozJPEG or PNG (lossless OxiPNG) — the Squoosh codecs. “Auto” tries the formats and picks the best one by the objective PSNR metric.' },
    ],
  },
  'background-remover': {
    ru: [
      { q: 'Как удалить фон с фото бесплатно?', a: 'Загрузите снимок — ИИ-модель отделит объект от фона прямо в браузере. Результат скачивается в PNG с прозрачностью.' },
      { q: 'Нужен ли интернет после загрузки?', a: 'Для загрузки модели нужен интернет. Браузер может сохранить её в кеше. Обработка фото происходит локально.' },
    ],
    en: [
      { q: 'How do I remove a background from a photo for free?', a: 'Upload a photo — the AI model separates the subject from the background right in the browser. You get a transparent PNG.' },
      { q: 'Do I need internet after loading?', a: 'The model requires an initial download and may be cached. Photos are processed locally.' },
    ],
  },
  crop: {
    ru: [
      { q: 'Какие пропорции обрезки доступны?', a: 'Пресеты 1:1, 4:3, 3:2, 16:9, 9:16 и свободная рамка, а также точный размер в пикселях. Результат сохраняется в исходном качестве.' },
      { q: 'Можно ли повернуть фото и выровнять горизонт?', a: 'Да: поворот на 90°, отражение, наклон на любой угол и выравнивание по линии — проведите её вдоль горизонта. Пустые углы срезаются автоматически.' },
    ],
    en: [
      { q: 'Which crop ratios are available?', a: 'Presets 1:1, 4:3, 3:2, 16:9, 9:16 and a free frame, plus an exact size in pixels. The result is saved at full quality.' },
      { q: 'Can I rotate a photo and straighten the horizon?', a: 'Yes: 90° rotation, flip, tilt by any angle and straightening by a line — draw it along the horizon. Empty corners are trimmed automatically.' },
    ],
  },
  'qr-generator': {
    ru: [
      { q: 'В каком формате скачивается QR-код?', a: 'SVG (векторный, для печати любого размера) или PNG. Цвет и фон настраиваются.' },
      { q: 'Можно ли отсканировать QR-код?', a: 'Да, встроен сканер: загрузите картинку или скриншот с кодом.' },
      { q: 'Как сделать QR-код для Wi-Fi или визитки с логотипом?', a: 'Выберите шаблон Wi-Fi или «Контакт», заполните поля и добавьте логотип. Коррекция ошибок поднимется до H, а инструмент сам проверит, что код читается.' },
    ],
    en: [
      { q: 'What format is the QR code downloaded in?', a: 'SVG (vector, prints at any size) or PNG. Color and background are adjustable.' },
      { q: 'Can I scan a QR code too?', a: 'Yes, a scanner is built in: upload an image or a screenshot with a code.' },
      { q: 'How do I make a Wi-Fi or contact QR code with a logo?', a: 'Pick the Wi-Fi or Contact template, fill in the fields and add a logo. Error correction is raised to H, and the tool checks that the code still scans.' },
    ],
  },
  'favicon-generator': {
    ru: [
      { q: 'Какие размеры фавиконок создаёт генератор?', a: 'Полный набор (16–512px, apple-touch, Android) плюс manifest.json — всё одним ZIP из одной картинки.' },
    ],
    en: [
      { q: 'Which favicon sizes does it create?', a: 'A full set (16–512px, apple-touch, Android) plus manifest.json — all in one ZIP from a single image.' },
    ],
  },
  'color-converter': {
    ru: [
      { q: 'Как перевести HEX в RGB?', a: 'Вставьте HEX-код — инструмент сразу покажет RGB, HSL и приблизительный CMYK, значения копируются в клик.' },
    ],
    en: [
      { q: 'How do I convert HEX to RGB?', a: 'Paste a HEX code — the tool instantly shows RGB, HSL and approximate CMYK, and values copy in one click.' },
    ],
  },
  'contrast-checker': {
    ru: [
      { q: 'Что означают уровни AA и AAA?', a: 'AA — минимум по WCAG (4.5:1 для обычного текста), AAA — усиленный (7:1). Инструмент показывает, проходит ли пара цветов оба уровня.' },
    ],
    en: [
      { q: 'What do the AA and AAA levels mean?', a: 'AA is the WCAG minimum (4.5:1 for normal text), AAA is enhanced (7:1). The tool shows whether your color pair passes each.' },
    ],
  },
  'image-metadata': {
    ru: [
      { q: 'Как удалить EXIF и геолокацию из фото?', a: 'Загрузите JPEG или PNG — инструмент покажет найденные EXIF, GPS, XMP и IPTC и удалит их без потери качества.' },
      { q: 'Удаляются ли ИИ-метки C2PA?', a: 'Да, C2PA/ИИ-метки о происхождении изображения тоже вырезаются.' },
    ],
    en: [
      { q: 'How do I remove EXIF and GPS location from a photo?', a: 'Upload a JPEG or PNG — the tool shows the EXIF, GPS, XMP and IPTC it found and strips them losslessly.' },
      { q: 'Are C2PA/AI markers removed too?', a: 'Yes, C2PA/AI provenance markers are stripped as well.' },
    ],
  },
  upscaler: {
    ru: [
      { q: 'Насколько увеличивает апскейлер?', a: 'В 2 раза по каждой стороне нейросетью Swin2SR, сохраняя детали и без артефактов обычного растяжения.' },
    ],
    en: [
      { q: 'How much does the upscaler enlarge?', a: '2× on each side with the Swin2SR neural network, keeping details and avoiding plain-stretch artifacts.' },
    ],
  },
  'photo-restore': {
    ru: [
      { q: 'Как работает реставрация старых фото?', a: 'Нейросеть находит лица, выравнивает и восстанавливает каждое, затем мягко вклеивает обратно; весь кадр можно увеличить в 4 раза. Всё считается в вашем браузере, снимок никуда не отправляется.' },
      { q: 'Чем отличаются два режима?', a: '«Классический» использует открытые модели RestoreFormer++ и Real-ESRGAN и работает уже сейчас. Vetor Restore — наша собственная нейросеть для царапин, заломов, выцветания и раскраски; она обучается, и режим включится, когда веса будут готовы.' },
      { q: 'Нужна ли видеокарта?', a: 'Нет, но с WebGPU (Chrome, Edge) обработка заметно быстрее. Без неё всё считается на процессоре и занимает больше времени.' },
    ],
    en: [
      { q: 'How does old photo restoration work?', a: 'The network finds faces, aligns and restores each one, then softly blends it back; the whole frame can be upscaled 4×. Everything runs in your browser and the photo is never uploaded.' },
      { q: 'What is the difference between the two modes?', a: '“Classic” uses the open RestoreFormer++ and Real-ESRGAN models and works today. Vetor Restore is our own network for scratches, creases, fading and colorization; it is in training and the mode switches on once the weights are ready.' },
      { q: 'Do I need a graphics card?', a: 'No, but with WebGPU (Chrome, Edge) processing is much faster. Without it everything runs on the CPU and takes longer.' },
    ],
  },
  watermark: {
    ru: [
      { q: 'Можно ли наложить водяной знак сразу на много фото?', a: 'Да, пакетно: логотип или текст добавляется на все загруженные изображения с настройкой позиции и прозрачности.' },
    ],
    en: [
      { q: 'Can I watermark many photos at once?', a: 'Yes, in batch: a logo or text is applied to every uploaded image with adjustable position and opacity.' },
    ],
  },
  'ascii-art': {
    ru: [
      { q: 'Как сделать ASCII-арт из картинки?', a: 'Загрузите изображение, задайте ширину и набор символов — инструмент построит текстовый арт. Его можно скопировать или скачать как HTML, PNG и SVG, в том числе цветным.' },
    ],
    en: [
      { q: 'How do I make ASCII art from an image?', a: 'Upload an image, set the width and charset — the tool builds text art. Copy it or download it as HTML, PNG or SVG, in color too.' },
    ],
  },
  'gradient-generator': {
    ru: [
      { q: 'Как получить CSS-код градиента?', a: 'Настройте цвета, угол и тип (линейный, радиальный или конический) — готовый background копируется одной кнопкой, есть вариант для Tailwind.' },
      { q: 'Зачем смешивание в OKLCH?', a: 'В sRGB переход между яркими цветами проваливается в серую «грязь». OKLCH держит яркость и насыщенность ровными; для старых браузеров в код добавляется запасной вариант.' },
    ],
    en: [
      { q: 'How do I get the CSS for a gradient?', a: 'Set the colors, angle and type (linear, radial or conic) — the ready background copies with one button, Tailwind too.' },
      { q: 'Why blend in OKLCH?', a: 'In sRGB a transition between bright colors dips into a muddy gray. OKLCH keeps lightness and chroma even; the code also includes a fallback for older browsers.' },
    ],
  },
  'svg-cleaner': {
    ru: [
      { q: 'Что убирает очиститель SVG?', a: 'Метаданные редакторов, комментарии, пустые группы и лишние атрибуты из экспортов Figma и Illustrator — файл становится легче.' },
    ],
    en: [
      { q: 'What does the SVG cleaner remove?', a: 'Editor metadata, comments, empty groups and redundant attributes from Figma and Illustrator exports — the file gets lighter.' },
    ],
  },
  pixelizer: {
    ru: [
      { q: 'Можно ли получить пиксель-арт в векторе?', a: 'Да, кроме PNG инструмент экспортирует SVG, где каждый пиксель — отдельный квадрат, масштабируемый без потери резкости.' },
    ],
    en: [
      { q: 'Can I get pixel art as a vector?', a: 'Yes — besides PNG the tool exports SVG where each pixel is its own square, scalable without losing sharpness.' },
    ],
  },
  'pixel-generator': {
    ru: [
      { q: 'Куда отправляются мои запросы?', a: 'Никуда: нейросеть скачивается в браузер один раз (около 56 МБ) и работает на вашем устройстве.' },
      { q: 'Почему результат не всегда похож на запрос?', a: 'Это бета-версия: модель маленькая и обучена на ограниченном наборе. Лучше всего получаются зелья, оружие, сундуки, монстры и персонажи. Попробуйте английский запрос и несколько вариантов.' },
    ],
    en: [
      { q: 'Where do my prompts go?', a: 'Nowhere: the neural network downloads to your browser once (about 56 MB) and runs on your device.' },
      { q: 'Why does the result not always match the prompt?', a: 'This is a beta: the model is small and trained on a limited set. Potions, weapons, chests, monsters and characters work best. Try an English prompt and several variants.' },
    ],
  },
  'smart-crop': {
    ru: [
      { q: 'Как инструмент выбирает область кадрирования?', a: 'ИИ находит лицо или главный объект и центрирует кадр под нужный формат: квадрат, сторис, широкий или круглый аватар.' },
    ],
    en: [
      { q: 'How does the tool choose the crop area?', a: 'The AI finds the face or main subject and centers the frame for the format you pick: square, story, wide or a circular avatar.' },
    ],
  },
  'voice-recorder': {
    ru: [
      { q: 'В каком формате сохраняется запись?', a: 'WAV без потерь или MP3 на выбор, с паузой во время записи и индикатором уровня.' },
    ],
    en: [
      { q: 'What format is the recording saved in?', a: 'Lossless WAV or MP3, your choice, with pause during recording and a level meter.' },
    ],
  },
  'yt-thumbnail': {
    ru: [
      { q: 'Как скачать превью видео с YouTube?', a: 'Вставьте ссылку на видео — инструмент покажет миниатюру во всех доступных размерах. Изображения загружаются с YouTube.' },
    ],
    en: [
      { q: 'How do I download a YouTube thumbnail?', a: 'Paste a video link — the tool shows the thumbnail in every available size. Images load directly from YouTube.' },
    ],
  },
  'stem-splitter': {
    ru: [
      { q: 'Как отделить вокал от музыки?', a: 'Загрузите песню и нажмите «Разделить» — нейросеть Demucs v4 разложит её на вокал, барабаны, бас и остальное. Минус (без вокала) скачивается отдельной кнопкой.' },
      { q: 'Что делает дочистка стемов?', a: 'Убирает просачивание соседних инструментов и шорох в паузах. Всё убранное попадает в дорожку «Остаток» — его можно прослушать и убедиться, что ничего нужного не потерялось.' },
      { q: 'Загружается ли песня на сервер?', a: 'Нет. Нейросеть скачивается один раз и работает прямо в браузере — на видеокарте (WebGPU) или на процессоре.' },
    ],
    en: [
      { q: 'How do I separate vocals from music?', a: 'Upload a song and press Split — the Demucs v4 neural net splits it into vocals, drums, bass and other. The instrumental downloads with a separate button.' },
      { q: 'What does stem cleanup do?', a: 'It removes bleed from neighboring instruments and hiss in pauses. Everything removed goes into the Residual track so you can check nothing useful was lost.' },
      { q: 'Is the song uploaded to a server?', a: 'No. The neural net downloads once and runs right in your browser — on the GPU (WebGPU) or the CPU.' },
    ],
  },
  duotone: {
    ru: [
      { q: 'Как сделать дуотон-эффект из фото?', a: 'Загрузите снимок и выберите два цвета — светлый ляжет на светлые участки, тёмный на тёмные. Экспорт в PNG.' },
    ],
    en: [
      { q: 'How do I make a duotone effect from a photo?', a: 'Upload a photo and pick two colors — the light one maps to highlights, the dark one to shadows. Export to PNG.' },
    ],
  },
};


export function toolHowto(tool, lang) {
  return guides[tool.slug]?.[lang] || [tool[lang].desc];
}
export function relatedTools(tool, tools) {
  return (guides[tool.slug]?.related || []).map(slug => tools.find(it => it.slug === slug && it.status === 'ready' && it.listed !== false)).filter(Boolean);
}
export function toolFaqs(tool, lang) {
  const name = tool[lang].title;
  const specific = SPECIFIC_FAQS[tool.slug]?.[lang] || [];
  const en = lang === 'en';
  const fallback = {q: en ? 'What can I do with ' + name + '?' : 'Для чего нужен инструмент «' + name + '»?', a: tool[lang].desc};
  return [...(specific.length ? specific : [fallback]),
    en ? {q:'Do I need an account?',a:'No, this tool is free to use in the browser. Some features require downloading additional components.'}
      : {q:'Нужно ли регистрироваться?',a:'Нет. Инструмент бесплатный и работает в браузере. Для отдельных функций потребуется загрузить дополнительные компоненты.'}];
}
export function toolMeta(tool, lang, domain) {
  const en = lang === 'en';
  const {title, desc} = tool[lang];
  const override = SEO_TOOLS[lang]?.[tool.slug];
  const label = override?.title || (title + (en ? ' online' : ' онлайн'));
  const description = desc.length > 169 ? desc.slice(0,166).replace(/\s+\S*$/, '') + '…' : desc;
  const path = (en ? '/en' : '') + '/tools/' + tool.slug;
  return {
    title: label + ' | Vetor', heading:title, ogTitle:title, description,
    keywords: override?.keywords || autoKeywords(title,lang),
    image:'/og/tools/' + tool.slug + (en ? '-en' : '') + '.png',
    jsonld: [
      { '@context':'https://schema.org','@type':'WebApplication', name:title, description:desc,
        applicationCategory: ({audio:'MultimediaApplication',utility:'UtilitiesApplication',clients:'UtilitiesApplication',mood:'LifestyleApplication'})[tool.categoryId] || 'DesignApplication',
        operatingSystem:'Web browser', inLanguage:lang, url:domain + path, isAccessibleForFree:true,
        offers:{'@type':'Offer',price:'0',priceCurrency:'RUB'},provider:{'@type':'Organization',name:'Vetor Studio',url:domain} },
      { '@context':'https://schema.org','@type':'FAQPage',mainEntity:toolFaqs(tool,lang).map(f=>({
        '@type':'Question',name:f.q,acceptedAnswer:{'@type':'Answer',text:f.a},
      })) },
    ],
  };
}
