import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { toolFaqs } from '../src/utils/toolSeo.js';

const projectRoot = process.cwd();
const distDir = path.join(projectRoot, 'dist');
const srcDataDir = path.join(projectRoot, 'src', 'data');
const sitemapPath = path.join(distDir, 'sitemap.xml');
const sourceHtmlPath = path.join(distDir, 'index.html');

function decodeXml(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");
}

function escAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function truncate(value, max = 200) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

async function readJson(fileName, fallback) {
  try {
    return JSON.parse(await readFile(path.join(srcDataDir, fileName), 'utf8'));
  } catch {
    return fallback;
  }
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value).find(Array.isArray) || [];
  return [];
}

// --- optimized image mapping ------------------------------------------------
// prune-dist-media удаляет исходники из /thumbs, /music, /gallery — в билде
// остаётся только WebP в /optimized. Поэтому og:image и thumbnailUrl должны
// указывать на реальный webp, а не на удалённый оригинал (иначе 404).
const optimizedPresets = { thumbs: 1280, music: 960, gallery: 1280 };

function sanitizeAssetName(value) {
  const replaced = Array.from(String(value || '')).map((character) => (
    /^[A-Za-z0-9_-]$/.test(character) ? character : `_u${character.codePointAt(0).toString(16)}_`
  )).join('');
  return replaced.replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'asset';
}

function toOptimizedPath(src) {
  const normalized = String(src || '').replace(/^\//, '');
  const parts = normalized.split('/');
  const folder = parts[0];
  const width = optimizedPresets[folder];
  const file = parts.slice(1).join('/');
  const dotIndex = file.lastIndexOf('.');
  if (!width || dotIndex === -1) return src;
  // Студийные загрузки (/gallery/uploads/...) оптимизатор не трогает, а prune их
  // не удаляет — оптимизированного webp нет, отдаём оригинал (иначе og:image 404).
  if (parts.length !== 2) return src;
  const name = sanitizeAssetName(file.slice(0, dotIndex));
  return `/optimized/${folder}/${name}-${width}.webp`;
}

// --- head rewriting helpers --------------------------------------------------

function setHtmlLang(html, lang) {
  return html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${escAttr(lang)}"`);
}

function setTitle(html, title) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escText(title)}</title>`);
}

function setCanonical(html, href) {
  return html.replace(
    /<link\s+rel="canonical"[\s\S]*?>/i,
    `<link rel="canonical" href="${escAttr(href)}" />`,
  );
}

function setMetaName(html, name, content) {
  const re = new RegExp(`<meta\\s+name="${name}"[\\s\\S]*?>`, 'i');
  const tag = `<meta name="${name}" content="${escAttr(content)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
}

function setMetaProp(html, property, content) {
  const re = new RegExp(`<meta\\s+property="${property}"[\\s\\S]*?>`, 'i');
  const tag = `<meta property="${property}" content="${escAttr(content)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
}

// Каждый элемент — либо схема-объект, либо { data, id } с data-seo-id. id нужен,
// чтобы клиентский upsertJsonLd (App.jsx) НАШЁЛ этот блок и ЗАМЕНИЛ его при
// загрузке JS, а не добавил второй такой же (иначе дубли Website/Service).
function injectJsonLd(html, items) {
  const scripts = items
    .filter(Boolean)
    .map((entry) => {
      const data = entry && entry.data ? entry.data : entry;
      const id = entry && entry.id ? entry.id : null;
      const attr = id ? ` data-seo-id="${escAttr(id)}"` : '';
      return `<script type="application/ld+json"${attr}>${JSON.stringify(data)}</script>`;
    })
    .join('\n    ');
  if (!scripts) return html;
  return html.includes('</head>')
    ? html.replace('</head>', `    ${scripts}\n  </head>`)
    : `${html}\n${scripts}`;
}

// Убираем ld+json из шаблона (там русский ProfessionalService) — структурные
// данные целиком собираем здесь, локализованно и с data-seo-id.
function stripTemplateJsonLd(html) {
  return html.replace(/\s*<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '');
}

function injectHreflang(html, ruUrl, enUrl) {
  const links = [
    `<link rel="alternate" hreflang="ru" href="${escAttr(ruUrl)}" />`,
    `<link rel="alternate" hreflang="en" href="${escAttr(enUrl)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escAttr(ruUrl)}" />`,
  ].join('\n    ');
  return html.replace('</head>', `    ${links}\n  </head>`);
}

// Заменяет заглушку #app-fallback осмысленным no-JS контентом: H1 + описание +
// навигация. Так у краулеров без JS (в т.ч. Яндекс) на странице есть реальный
// заголовок и текст, а не пустой #root. React при монтировании заменит блок.
function setFallbackBody(html, { heading, description, navLinks, homeHref, telegramUrl, lang, extraHtml = '' }) {
  const nav = navLinks
    .map(([label, href]) => `<a href="${escAttr(href)}" style="color:#b7a7ff;margin-right:16px;white-space:nowrap">${escText(label)}</a>`)
    .join('');
  const loading = lang === 'ru' ? 'Загружаем интерфейс…' : 'Loading the interface…';
  const refresh = lang === 'ru' ? 'Обновить страницу' : 'Reload the page';
  const block = `<div id="app-fallback" style="padding:24px;color:#e8e8f5;background:#0d0d11;font-family:Inter,Arial,sans-serif;line-height:1.5">
        <h1 style="margin:0 0 12px;font-size:24px;max-width:760px">${escText(heading)}</h1>
        <p style="margin:0 0 14px;max-width:760px;color:#c7cad6">${escText(description)}</p>
        <nav style="margin:0 0 14px;display:flex;flex-wrap:wrap;gap:8px 0" aria-label="${lang === 'ru' ? 'Разделы' : 'Sections'}">${nav}</nav>
        <p id="app-fallback-status" style="margin:0 0 8px;color:#a8afbc">${loading}</p>
        <p style="margin:0"><a href="${escAttr(homeHref)}" style="color:#b7a7ff">${refresh}</a> · <a href="${escAttr(telegramUrl)}" style="color:#b7a7ff" rel="nofollow">Telegram</a></p>
        ${extraHtml}
      </div>`;
  return html.replace(/<div id="app-fallback"[\s\S]*?<\/div>\s*<\/div>/i, `${block}\n    </div>`);
}

function getSafeRouteDirectory(pathname) {
  const segments = pathname.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment));
  if (segments.length === 0) return null;
  if (segments.some((s) => !s || s === '.' || s === '..' || s.includes('\\'))) {
    throw new Error(`Unsafe route in sitemap: ${pathname}`);
  }
  const target = path.resolve(distDir, ...segments);
  const relative = path.relative(distDir, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Route escapes dist directory: ${pathname}`);
  }
  return target;
}

// --- language-aware copy -----------------------------------------------------

const t = (lang, ru, en) => (lang === 'en' ? en : ru);

const NAV_LINKS = {
  ru: [['Превью', '/previews'], ['Дизайн', '/design'], ['Цены', '/price'], ['Блог', '/blog'], ['О студии', '/about']],
  en: [['Previews', '/previews'], ['Design', '/design'], ['Pricing', '/price'], ['Blog', '/blog'], ['About', '/about']],
};

const SECTION_CRUMB = {
  ru: { '/previews': 'Превью', '/design': 'Дизайн', '/blog': 'Блог', '/price': 'Цены', '/fonts': 'Шрифты', '/plugins': 'Софт', '/about': 'О студии', '/privacy': 'Конфиденциальность', '/tools': 'Верстак' },
  en: { '/previews': 'Previews', '/design': 'Design', '/blog': 'Blog', '/price': 'Pricing', '/fonts': 'Fonts', '/plugins': 'Software', '/about': 'About', '/privacy': 'Privacy', '/tools': 'Verstak' },
};

const DEFAULTS = {
  ru: {
    title: 'Студия дизайна Vetor — превью YouTube, обложки, логотипы и фирменный стиль',
    description: 'Студия дизайна Vetor: превью YouTube, обложки треков, логотипы, фирменный стиль, стикеры и оформление каналов. Работаем удалённо по России и за её пределами.',
    keywords: 'vetor studio, ветор, студия дизайна, превью youtube, обложка трека, логотип, фирменный стиль, оформление канала, стикеры',
    heading: 'Студия дизайна Vetor',
  },
  en: {
    title: 'Vetor Design Studio — YouTube thumbnails, covers, logos & brand identity',
    description: 'Vetor design studio: YouTube thumbnails, music covers, logos, brand identity, stickers, and channel packaging. We work remotely for clients in Russia and worldwide.',
    keywords: 'vetor design studio, youtube thumbnail design, music cover design, logo design, brand identity, channel branding, stickers',
    heading: 'Vetor Design Studio',
  },
};

// Коммерческие разделы: заголовки/описания несут запросы, под которые
// ранжируется каждая страница. RU и EN — оба вычитанные вручную.
const SECTION_META = {
  ru: {
    '/previews': {
      title: 'Заказать превью для YouTube и обложки — Vetor Studio',
      description: 'Сделаем превью для YouTube и обложки для музыкальных релизов: кликабельные превью и музыкальные обложки на заказ. Студия дизайна Vetor, работаем удалённо.',
      keywords: 'заказать превью, сделать превью, превью для youtube, дизайн превью, музыкальная обложка, обложка трека, обложка для сингла',
      image: '/og/previews.png',
      service: 'Дизайн превью для YouTube и музыкальных обложек',
      heading: 'Превью для YouTube и обложки на заказ',
    },
    '/fonts': {
      title: 'Авторские шрифты Vetor — купить кириллические шрифты | Vetor Studio',
      description: 'Авторские шрифты Vetor с поддержкой кириллицы: акцидентные и текстовые гарнитуры для заголовков, обложек и брендинга. Архив со шрифтами и персональной лицензией. Оплата через ЮKassa.',
      keywords: 'авторские шрифты, скачать шрифт, кириллический шрифт, шрифт с кириллицей, шрифт для заголовков, разработка шрифта на заказ',
      image: '/og/fonts.png',
      service: 'Авторские шрифты и разработка шрифта на заказ',
      heading: 'Авторские шрифты Vetor',
    },
    '/blog': {
      title: 'Блог о дизайне, превью и брендинге — Vetor Studio',
      description: 'Статьи студии дизайна Vetor о превью, кликабельности, обложках и брендинге.',
      image: '/og/blog.png',
      heading: 'Блог студии Vetor',
    },
    '/about': {
      title: 'О студии — дизайнер Кирилл Шелудько, Vetor (Краснодар)',
      description: 'Кирилл Шелудько — основатель студии Vetor и универсальный дизайнер из Краснодара: превью, логотипы, фирменный стиль, сайты, а также плагины, CRM и автоматизация для бизнеса.',
      heading: 'О студии Vetor',
    },
    '/privacy': {
      title: 'Политика конфиденциальности — Vetor Studio',
      description: 'Как студия Vetor обрабатывает персональные данные по ФЗ-152: какие данные, зачем, хранение и ваши права.',
      heading: 'Политика конфиденциальности',
    },
    '/design': {
      title: 'Дизайн на заказ — логотипы, фирменный стиль, оформление | Vetor Studio',
      description: 'Дизайн на заказ: логотипы, фирменный стиль, оформление YouTube-каналов и стикеры. Студия дизайна Vetor — заказать дизайн удалённо.',
      keywords: 'дизайн, дизайн на заказ, заказать дизайн, графический дизайн, логотип, фирменный стиль, оформление канала',
      image: '/og/design.png',
      service: 'Графический дизайн на заказ',
      heading: 'Дизайн на заказ',
    },
    '/price': {
      title: 'Цены на превью, логотипы, обложки и оформление — Vetor Studio',
      description: 'Цены на превью YouTube, логотипы, баннеры и оформление канала. Прайс без созвонов.',
      image: '/og/price.png',
      heading: 'Цены студии Vetor',
    },
    '/plugins': {
      title: 'Плагины Vetor — инструменты для графических редакторов',
      description: 'Плагины Vetor: инструменты, которые ускоряют рутину в графических редакторах. Сейчас доступен Resto — реставрация фото и макеты для памятников.',
      image: '/og/plugins.png',
      heading: 'Плагины Vetor',
    },
    '/plugins/resto': {
      title: 'Resto — реставрация старых фото и макеты для памятников — Vetor Studio',
      description: 'Resto — плагин для быстрой реставрации старых фотографий и сборки макетов портретов на памятники. Доступ по подписке через Telegram-бот @VetorPluginBOT.',
      image: '/og/plugins.png',
      heading: 'Resto — реставрация фото и макеты памятников',
    },
  },
  en: {
    '/previews': {
      title: 'Order YouTube thumbnails and music covers — Vetor Studio',
      description: 'Custom YouTube thumbnails and music cover design: click-worthy thumbnails and release covers made to order. Vetor design studio, working remotely worldwide.',
      keywords: 'order youtube thumbnail, custom thumbnail design, youtube thumbnail designer for hire, thumbnail design service, music cover design, album cover design',
      image: '/og/previews.png',
      service: 'YouTube thumbnail and music cover design',
      heading: 'Custom YouTube thumbnails and covers',
    },
    '/fonts': {
      title: 'Vetor original fonts — buy Cyrillic typefaces | Vetor Studio',
      description: 'Original Vetor typefaces with Cyrillic support: display and text fonts for headlines, covers, and branding. The archive with fonts and a personal license. Pay online via YooKassa.',
      keywords: 'original fonts, buy font, cyrillic font, display font, headline font, custom font design',
      image: '/og/fonts.png',
      service: 'Original fonts and custom typeface design',
      heading: 'Vetor original fonts',
    },
    '/blog': {
      title: 'Blog on design, thumbnails and branding — Vetor Studio',
      description: 'Articles from Vetor design studio on thumbnails, click-through rate, covers, and branding.',
      image: '/og/blog.png',
      heading: 'Vetor studio blog',
    },
    '/about': {
      title: 'About — designer Kirill Sheludko, Vetor (Krasnodar)',
      description: 'Kirill Sheludko — founder of Vetor studio and a versatile designer from Krasnodar: thumbnails, logos, brand identity, websites, plus plugins, CRM, and automation for business.',
      heading: 'About Vetor studio',
    },
    '/privacy': {
      title: 'Privacy policy — Vetor Studio',
      description: 'How Vetor studio processes personal data: what data, why, storage, and your rights.',
      heading: 'Privacy policy',
    },
    '/design': {
      title: 'Design services — logos, brand identity, channel art | Vetor Studio',
      description: 'Design to order: logos, brand identity, YouTube channel art, and stickers. Vetor design studio — order design remotely.',
      keywords: 'design services, order design, graphic design, logo design, brand identity, channel art',
      image: '/og/design.png',
      service: 'Graphic design services',
      heading: 'Design to order',
    },
    '/price': {
      title: 'Pricing for thumbnails, logos, covers and channel art — Vetor Studio',
      description: 'Pricing for YouTube thumbnails, logos, banners, and channel art. Clear price list, no mandatory calls.',
      image: '/og/price.png',
      heading: 'Vetor studio pricing',
    },
    '/plugins': {
      title: 'Vetor plugins — tools for graphics editors',
      description: 'Vetor plugins: tools that speed up routine work in graphics editors. Resto is available now — photo restoration and monument layouts.',
      image: '/og/plugins.png',
      heading: 'Vetor plugins',
    },
    '/plugins/resto': {
      title: 'Resto — old photo restoration and monument layouts — Vetor Studio',
      description: 'Resto — a plugin for fast restoration of old photos and building portrait layouts for monuments. Subscription access via Telegram bot @VetorPluginBOT.',
      image: '/og/plugins.png',
      heading: 'Resto — photo restoration and monument layouts',
    },
  },
};

const CATEGORY_META = {
  ru: {
    restoration: {
      title: 'Реставрация старых фото на заказ — восстановление фотографий | Vetor Studio',
      description: 'Реставрация старых и повреждённых фотографий на заказ: восстановление, удаление царапин, ЧБ и колоризация. Закажите реставрацию фото в студии Vetor.',
      keywords: 'реставрация фото, реставрация старых фотографий, восстановление фото, реставрация фотографий на заказ, колоризация фото',
      service: 'Реставрация старых фотографий',
      heading: 'Реставрация старых фото на заказ',
    },
    'large-projects': {
      title: 'Крупные проекты и брендинг под ключ — кейсы | Vetor Studio',
      description: 'Крупные проекты студии Vetor: фирменный стиль, брендинг и комплексное оформление под ключ. Разбор кейсов и полный цикл работы.',
      keywords: 'брендинг, фирменный стиль, комплексный дизайн, брендинг под ключ, дизайн-кейсы',
      service: 'Брендинг и комплексный дизайн под ключ',
      heading: 'Крупные проекты и брендинг под ключ',
    },
  },
  en: {
    restoration: {
      title: 'Old photo restoration service — restore photographs | Vetor Studio',
      description: 'Restoration of old and damaged photographs to order: repair, scratch removal, black-and-white and colorization. Order photo restoration at Vetor studio.',
      keywords: 'photo restoration, old photo restoration, restore photographs, photo restoration service, photo colorization',
      service: 'Old photograph restoration',
      heading: 'Old photo restoration service',
    },
    'large-projects': {
      title: 'Large projects and end-to-end branding — case studies | Vetor Studio',
      description: 'Large projects by Vetor studio: brand identity, branding, and end-to-end design. Case studies and full-cycle work.',
      keywords: 'branding, brand identity, full-service design, end-to-end branding, design case studies',
      service: 'Branding and end-to-end design',
      heading: 'Large projects and end-to-end branding',
    },
  },
};

// Ключевое преимущество студии перед облачными конвертерами: обработка идёт в
// браузере, файлы НЕ загружаются на сервер. Это и SEO-ключ, и УТП — выносим в
// title/description каждого инструмента.
const TOOL_USP = {
  ru: 'Работает прямо в браузере — бесплатно, без регистрации и загрузки файлов на сервер.',
  en: 'Runs right in your browser — free, no sign-up, nothing uploaded to a server.',
};

// Ручные SEO-заголовки/описания/ключи под реальные поисковые запросы для
// высокочастотных инструментов (RU-рынок первичен). Остальные — по шаблону.
const SEO_TOOLS = {
  ru: {
    'image-converter': { title: 'Конвертер изображений онлайн — PNG, JPG, WebP, HEIC, TIFF, PSD и др.', keywords: 'конвертер изображений, конвертировать webp в png, jpg в png, heic в jpg, конвертер картинок онлайн, изменить формат изображения' },
    'stem-splitter': { title: 'Разделить песню на вокал и минус онлайн — стемы нейросетью бесплатно', keywords: 'разделить песню на дорожки, отделить вокал от музыки, сделать минус онлайн, разделение на стемы, demucs онлайн, убрать голос из песни' },
    compressor: { title: 'Сжать изображение до нужного размера онлайн — бесплатно', keywords: 'сжать изображение, сжать фото онлайн, уменьшить размер картинки, сжать jpg, сжать png, компрессор изображений до кб' },
    'background-remover': { title: 'Удалить фон с фото онлайн — бесплатно, без регистрации', keywords: 'удалить фон, убрать фон с фото, удалить фон онлайн, вырезать фон, фон прозрачный онлайн бесплатно' },
    upscaler: { title: 'Увеличить изображение без потери качества онлайн (AI)', keywords: 'увеличить изображение, апскейл фото, улучшить качество фото, увеличить картинку без потери качества, ai upscale' },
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
    'stem-splitter': { title: 'Stem splitter online — separate vocals, drums and bass with AI, free', keywords: 'stem splitter, vocal remover, separate vocals from music, make instrumental, demucs online, split song into stems' },
    'image-converter': { title: 'Image converter online — PNG, JPG, WebP, HEIC, TIFF, PSD and more', keywords: 'image converter, convert webp to png, heic to jpg, change image format online, free image converter' },
    'background-remover': { title: 'Remove background from image online — free, no sign-up', keywords: 'remove background, background remover, remove bg online, transparent background, cut out background free' },
    compressor: { title: 'Compress image to target size online — free', keywords: 'compress image, reduce image size, compress jpg png, image compressor to kb online' },
  },
};

function autoKeywords(title, lang) {
  const base = String(title).toLowerCase().replace(/[()]/g, '');
  return lang === 'ru'
    ? `${base}, онлайн, бесплатно, в браузере, без регистрации, инструмент для дизайнера`
    : `${base}, online, free, in browser, no sign-up, designer tool`;
}

function collectMeta(lang, { videos, music, blog, gallery, tags, tools = [], absoluteImage, domain }) {
  const meta = new Map();

  for (const item of asArray(videos)) {
    if (!item?.id) continue;
    const name = item[t(lang, 'ruTitle', 'enTitle')] || item.ruTitle || item.enTitle || item.id;
    const description = truncate(
      item[t(lang, 'ruDescription', 'enDescription')]
        || t(
          lang,
          `Работа студии дизайна Vetor — превью YouTube «${name}»${item.channelName ? ` для канала ${item.channelName}` : ''}.`,
          `Vetor design studio work — YouTube thumbnail "${name}"${item.channelName ? ` for the channel ${item.channelName}` : ''}.`,
        ),
    );
    const thumb = absoluteImage(toOptimizedPath(item.thumbnail));
    const jsonld = [{
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name,
      description,
      thumbnailUrl: thumb ? [thumb] : undefined,
      uploadDate: item.createdAt || undefined,
      creator: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
    }];
    meta.set(`/work/${item.id}`, { title: `${name} — Vetor Studio`, ogTitle: name, heading: name, description, image: toOptimizedPath(item.thumbnail), jsonld });
  }

  for (const item of asArray(music)) {
    if (!item?.id) continue;
    const name = item[t(lang, 'ruTitle', 'enTitle')] || item.ruTitle || item.enTitle || item.id;
    const description = truncate(
      item.description
        || t(
          lang,
          `Обложка трека «${name}»${item.artistName ? ` — ${item.artistName}` : ''}. Студия дизайна Vetor.`,
          `Cover art for the track "${name}"${item.artistName ? ` — ${item.artistName}` : ''}. Vetor design studio.`,
        ),
    );
    const jsonld = [{
      '@context': 'https://schema.org',
      '@type': 'MusicRecording',
      name,
      image: absoluteImage(toOptimizedPath(item.cover)) || undefined,
      byArtist: item.artistName ? { '@type': 'MusicGroup', name: item.artistName } : undefined,
      creator: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
    }];
    meta.set(`/work/${item.id}`, { title: `${name} — Vetor Studio`, ogTitle: name, heading: name, description, image: toOptimizedPath(item.cover), jsonld });
  }

  for (const post of asArray(blog)) {
    if (!post?.id) continue;
    const name = post[t(lang, 'ruTitle', 'enTitle')] || post.ruTitle || post.enTitle || post.id;
    let desc = post[t(lang, 'ruDescription', 'enDescription')] || post.ruDescription || post.enDescription || '';
    if (!desc) {
      const textBlock = (post.blocks || []).find((b) => b?.type === 'text' && (b.ruText || b.enText));
      desc = textBlock?.[t(lang, 'ruText', 'enText')] || textBlock?.ruText || textBlock?.enText || '';
    }
    const description = truncate(desc || t(lang, `Статья студии дизайна Vetor: ${name}.`, `Vetor design studio article: ${name}.`));
    const cover = post.cover ? absoluteImage(post.cover) : undefined;
    const jsonld = [{
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: name,
      description,
      image: cover || undefined,
      datePublished: post.createdAt || undefined,
      dateModified: post.updatedAt || post.createdAt || undefined,
      author: { '@type': 'Person', name: 'Кирилл Шелудько', url: 'https://profi.ru/profile/SheludkoKN/' },
      publisher: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
      inLanguage: lang === 'ru' ? 'ru-RU' : 'en-US',
    }];
    meta.set(`/blog/${post.id}`, { title: `${name} — ${t(lang, 'Блог Vetor Studio', 'Vetor Studio Blog')}`, ogTitle: name, heading: name, description, image: post.cover, jsonld });
  }

  for (const item of asArray(gallery)) {
    if (!item?.id) continue;
    const name = item[t(lang, 'ruTitle', 'enTitle')] || item.ruTitle || item.enTitle || item.title || item.id;
    const description = truncate(
      item[t(lang, 'ruDescription', 'enDescription')] || item.ruDescription || item.description
        || t(lang, `Дизайн-работа студии Vetor: ${name}.`, `Design work by Vetor studio: ${name}.`),
    );
    const imgSrc = item.image || item.cover || item.images?.[0]?.src || item.thumbnail;
    const jsonld = [{
      '@context': 'https://schema.org',
      '@type': 'ImageObject',
      name,
      description,
      contentUrl: absoluteImage(toOptimizedPath(imgSrc)) || undefined,
      creator: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
    }];
    // keywords: ручные (в т.ч. транслитерации бренда — юзеры ищут «лайфкопи», а
    // не «LifeCopy») ИЛИ авто по названию. Помогает Яндексу по брендовым запросам.
    const galleryKw = item[t(lang, 'ruKeywords', 'enKeywords')] || item.keywords || autoKeywords(name, lang);
    meta.set(`/design/item/${item.id}`, { title: `${name} — ${t(lang, 'Дизайн Vetor Studio', 'Vetor Studio Design')}`, ogTitle: name, heading: name, description, keywords: galleryKw, image: toOptimizedPath(imgSrc), jsonld });
  }

  for (const tag of asArray(tags)) {
    if (!tag?.slug) continue;
    const label = tag[t(lang, 'ruLabel', 'enLabel')] || tag.ruLabel || tag.enLabel || tag.label || tag.slug;
    meta.set(`/tag/${tag.slug}`, {
      title: `${label} — ${t(lang, 'работы Vetor Studio', 'Vetor Studio work')}`,
      heading: label,
      description: truncate(t(
        lang,
        `Работы студии дизайна Vetor по теме «${label}»: превью YouTube, обложки и брендинг.`,
        `Vetor design studio work tagged "${label}": YouTube thumbnails, covers, and branding.`,
      )),
    });
  }

  for (const [slug, value] of Object.entries(CATEGORY_META[lang])) {
    const pathname = `/design/category/${slug}`;
    if (!meta.has(pathname)) meta.set(pathname, { image: '/og/design.png', ...value });
  }

  for (const [pathname, value] of Object.entries(SECTION_META[lang])) {
    if (!meta.has(pathname)) meta.set(pathname, value);
  }

  // Студия инструментов: хаб + страница каждого готового тула (client-side).
  const studioName = t(lang, 'Верстак', 'Verstak');
  if (!meta.has('/tools')) {
    meta.set('/tools', {
      title: t(lang, 'Бесплатные онлайн-инструменты для дизайнеров — конвертер, генераторы, редакторы | Vetor', 'Free online tools for designers — converters, generators, editors | Vetor'),
      heading: t(lang, 'Инструменты для дизайнеров', 'Tools for designers'),
      description: t(
        lang,
        `Более ${Math.floor(tools.filter((x) => x.status === 'ready' && x.listed !== false).length / 10) * 10} бесплатных онлайн-инструментов для дизайнеров: конвертер изображений, сжатие фото, удаление фона, работа с цветом, CSS-генераторы, пиксель-арт и 3D. Всё считается прямо в браузере — без регистрации и загрузки файлов на сервер.`,
        `Over ${Math.floor(tools.filter((x) => x.status === 'ready' && x.listed !== false).length / 10) * 10} free online tools for designers: image converter, photo compression, background removal, color tools, CSS generators, pixel art and 3D. Everything runs in your browser — no sign-up, nothing uploaded.`,
      ),
      keywords: t(lang, 'инструменты для дизайнера, онлайн инструменты, конвертер изображений, генератор css, удалить фон, сжать фото, работа с цветом, бесплатно в браузере', 'designer tools, online tools, image converter, css generator, remove background, compress image, color tools, free in browser'),
      image: '/og/tools.png',
    });
  }
  for (const tool of tools) {
    if (tool.status !== 'ready') continue;
    const pathname = `/tools/${tool.slug}`;
    if (meta.has(pathname)) continue;
    const title = tool[lang]?.title || tool.slug;
    const desc = tool[lang]?.desc || '';
    const usp = TOOL_USP[lang];
    const override = SEO_TOOLS[lang]?.[tool.slug];
    // SEO-title: ручной оверрайд ИЛИ шаблон с интент-ключами и понятным брендом.
    const seoTitle = override?.title
      ? `${override.title} — Vetor`
      : t(lang, `${title} онлайн — бесплатно, в браузере | Vetor`, `${title} online — free, in your browser | Vetor`);
    // description ≤ ~200 симв.: суть тула + УТП (приватность/бесплатно).
    const seoDesc = truncate(`${desc} ${usp}`, 200);
    const keywords = override?.keywords || autoKeywords(title, lang);
    meta.set(pathname, {
      title: seoTitle,
      ogTitle: title,
      heading: title,
      description: seoDesc,
      keywords,
      toolUsp: usp,
      // Уникальная OG-картинка на тул (генерит scripts/generate-tool-og.mjs).
      // Путь с подпапкой не матчится localizeOg — задаём локализацию явно здесь.
      image: lang === 'ru' ? `/og/tools/${tool.slug}.png` : `/og/tools/${tool.slug}-en.png`,
      jsonld: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: title,
          description: desc,
          applicationCategory: 'DesignApplication',
          operatingSystem: 'Web browser',
          url: `${domain}${lang === 'en' ? '/en' : ''}${pathname}`,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
          provider: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: toolFaqs(tool, lang).map((f) => ({
            '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    });
  }

  return meta;
}

function buildBreadcrumb(logicalPath, lang, langUrl, heading) {
  const list = [{ '@type': 'ListItem', position: 1, name: t(lang, 'Главная', 'Home'), item: langUrl('/') }];
  let sectionPath = null;
  if (logicalPath.startsWith('/work/') || logicalPath.startsWith('/tag/')) sectionPath = '/previews';
  else if (logicalPath.startsWith('/design')) sectionPath = '/design';
  else if (logicalPath.startsWith('/blog')) sectionPath = '/blog';
  else if (logicalPath.startsWith('/plugins')) sectionPath = '/plugins';
  else if (logicalPath.startsWith('/tools')) sectionPath = '/tools';
  else if (SECTION_CRUMB[lang][logicalPath]) sectionPath = logicalPath;

  const isSectionRoot = sectionPath === logicalPath;
  if (sectionPath && SECTION_CRUMB[lang][sectionPath]) {
    list.push({ '@type': 'ListItem', position: 2, name: SECTION_CRUMB[lang][sectionPath], item: langUrl(sectionPath) });
  }
  if (sectionPath && !isSectionRoot && heading) {
    list.push({ '@type': 'ListItem', position: list.length + 1, name: heading, item: langUrl(logicalPath) });
  }
  if (list.length < 2) return null;
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list };
}

async function main() {
  const prices = await readJson('pricing.json', { thumbnailSegments: [], services: [], channelPackages: [] });
  const [siteConfig, tags, videos, music, blog, gallery, toolsData] = await Promise.all([
    readJson('siteConfig.json', {}),
    readJson('tags.json', []),
    readJson('videos.json', []),
    readJson('music.json', []),
    readJson('blog.json', []),
    readJson('gallery.json', []),
    readJson('toolsData.json', { tools: [] }),
  ]);
  const tools = toolsData.tools || [];
  const toolCategories = toolsData.categories || [];

  let domain = (siteConfig.domain || 'https://vetor-studio.ru').replace(/\/+$/, '');
  try {
    const parsed = new URL(domain);
    domain = `${parsed.protocol}//${parsed.host}`;
  } catch { /* keep as-is */ }

  const telegramUrl = siteConfig.contacts?.telegramUrl || 'https://t.me/felwory';
  const contactEmail = siteConfig.contacts?.email || undefined;
  const contactPhone = siteConfig.contacts?.phoneRaw || siteConfig.contacts?.phone || undefined;
  const localizedSiteName = { ru: siteConfig.siteName?.ru || 'Студия дизайна Vetor', en: siteConfig.siteName?.en || 'Vetor Design Studio' };

  const absoluteImage = (src) => {
    if (!src) return null;
    if (/^https?:\/\//i.test(src)) return src;
    return `${domain}${src.startsWith('/') ? '' : '/'}${src}`;
  };

  const metaByLang = {
    ru: collectMeta('ru', { videos, music, blog, gallery, tags, tools, absoluteImage, domain }),
    en: collectMeta('en', { videos, music, blog, gallery, tags, tools, absoluteImage, domain }),
  };

  const sitemapXml = await readFile(sitemapPath, 'utf8');
  const sourceHtml = await readFile(sourceHtmlPath, 'utf8');
  const locations = Array.from(sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g), (m) => decodeXml(m[1]));

  let generated = 0;
  let enriched = 0;

  // Готовит финальный HTML для одной страницы (по логическому пути без префикса
  // языка). Пишем оба зеркала: RU (корень) и EN (/en/...).
  function renderShell(lang, logicalPath) {
    const langUrl = (p) => `${domain}${lang === 'en' ? '/en' : ''}${p === '/' ? '' : p}` || domain;
    const withLang = (p) => (lang === 'en' ? (p === '/' ? '/en' : `/en${p}`) : (p === '/' ? '/' : p));
    const selfUrl = langUrl(logicalPath);
    const ruUrl = `${domain}${logicalPath === '/' ? '/' : logicalPath}`;
    const enUrl = `${domain}/en${logicalPath === '/' ? '' : logicalPath}`;
    const defaults = DEFAULTS[lang];
    const m = metaByLang[lang].get(logicalPath);

    let html = stripTemplateJsonLd(sourceHtml);
    html = setHtmlLang(html, lang);
    html = setCanonical(html, selfUrl);
    html = setMetaProp(html, 'og:url', selfUrl);
    html = setMetaProp(html, 'og:locale', lang === 'ru' ? 'ru_RU' : 'en_US');
    html = injectHreflang(html, ruUrl, enUrl);

    const title = m?.title || defaults.title;
    const description = m?.description || defaults.description;
    const keywords = m?.keywords || defaults.keywords;
    const ogTitle = m?.ogTitle || title;
    const heading = m?.heading || defaults.heading;

    html = setTitle(html, title);
    html = setMetaName(html, 'description', description);
    html = setMetaName(html, 'keywords', keywords);
    html = setMetaProp(html, 'og:title', ogTitle);
    html = setMetaProp(html, 'og:description', description);
    html = setMetaName(html, 'twitter:title', ogTitle);
    html = setMetaName(html, 'twitter:description', description);

    // OG-картинка: для /en секционные баннеры /og/x.png → /og/x-en.png (item-webp
    // из /optimized не трогаем). Дефолт — /og/default(-en).png.
    const localizeOg = (src) => {
      if (lang === 'en' && /^\/og\/[a-z0-9-]+\.png$/i.test(src)) {
        return src.replace(/\.png$/i, '-en.png');
      }
      return src;
    };
    const ogImage = absoluteImage(localizeOg(m?.image || '/og/default.png'));
    if (ogImage) {
      html = setMetaProp(html, 'og:image', ogImage);
      html = setMetaName(html, 'twitter:image', ogImage);
      html = setMetaName(html, 'twitter:card', 'summary_large_image');
    }

    // Structured data, baked so no-JS crawlers (Yandex) see it too. data-seo-id
    // на website/service/breadcrumb/article совпадает с клиентским upsertJsonLd
    // (App.jsx) — при загрузке JS клиент заменяет эти блоки, а не дублирует.
    const ld = [];

    // Сайт целиком: WebSite + SearchAction (sitelinks searchbox).
    ld.push({
      id: 'website',
      data: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: localizedSiteName[lang],
        alternateName: ['Vetor Studio', 'Ветор', 'Vetor'],
        url: domain,
        inLanguage: lang === 'ru' ? 'ru-RU' : 'en-US',
        publisher: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${domain}${lang === 'en' ? '/en' : ''}/?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    });

    // Организация/студия: ProfessionalService (E-E-A-T: адрес, контакты, sameAs).
    ld.push({
      id: 'service',
      data: {
        '@context': 'https://schema.org',
        '@type': 'ProfessionalService',
        name: 'Vetor Studio',
        alternateName: t(lang, 'Студия дизайна Vetor', 'Vetor Design Studio'),
        url: domain,
        image: `${domain}/og/default.png`,
        areaServed: ['RU', 'Worldwide'],
        address: { '@type': 'PostalAddress', addressLocality: t(lang, 'Краснодар', 'Krasnodar'), addressCountry: 'RU' },
        serviceType: t(
          lang,
          ['Дизайн превью для YouTube', 'Обложки треков', 'Логотипы и фирменный стиль', 'Разработка шрифта', 'Реставрация фото'],
          ['YouTube thumbnail design', 'Music cover design', 'Logo & brand identity', 'Custom fonts', 'Photo restoration'],
        ),
        sameAs: ['https://profi.ru/profile/SheludkoKN/', telegramUrl, 'https://ru.pinterest.com/VetorDesignStudio/'].filter(Boolean),
        email: contactEmail,
        telephone: contactPhone,
        taxID: '233505486022',
      },
    });

    const breadcrumb = buildBreadcrumb(logicalPath, lang, langUrl, heading);
    if (breadcrumb) ld.push({ id: 'breadcrumb', data: breadcrumb });
    if (m?.service) {
      ld.push({
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: m.service,
        serviceType: m.service,
        description,
        url: selfUrl,
        areaServed: ['RU', 'Worldwide'],
        provider: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
      });
    }
    if (Array.isArray(m?.jsonld)) {
      // BlogPosting тегируем id="article" — клиент (App.jsx) заменит его при JS.
      for (const entry of m.jsonld) {
        ld.push(entry?.['@type'] === 'BlogPosting' ? { id: 'article', data: entry } : entry);
      }
    }
    if (logicalPath === '/about') {
      ld.push({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Кирилл Шелудько',
        jobTitle: t(lang, 'Дизайнер, основатель студии Vetor', 'Designer, founder of Vetor studio'),
        url: langUrl('/about'),
        image: `${domain}/owner/kirill-sheludko.png`,
        worksFor: { '@type': 'Organization', name: 'Vetor Studio', url: domain },
        address: { '@type': 'PostalAddress', addressLocality: t(lang, 'Краснодар', 'Krasnodar'), addressCountry: 'RU' },
        sameAs: ['https://profi.ru/profile/SheludkoKN/', telegramUrl],
      });
    }
    html = injectJsonLd(html, ld);

    const navLinks = NAV_LINKS[lang].map(([label, href]) => [label, withLang(href)]);

    // Хаб /tools: в no-JS fallback перечисляем ВСЕ инструменты со ссылками и
    // описаниями (по категориям) — краулеры без JS (Яндекс) получают пути обхода
    // ко всем страницам тулов и релевантный контент для ранжирования хаба.
    let extraHtml = '';
    if (logicalPath === '/price' || logicalPath === '/previews') {

      const rows = [...prices.thumbnailSegments, ...(logicalPath === '/price' ? [...prices.services, ...prices.channelPackages] : [])];
      extraHtml = '<ul>' + rows.map(row => '<li>' + escText(lang === 'ru' ? row.ruName : row.enName)
        + ' — ' + escText(row.price) + '</li>').join('') + '</ul>';
    }
    if (logicalPath === '/tools') {
      const ready = tools.filter((tool) => tool.status === 'ready' && tool.listed !== false);
      const groups = toolCategories.map((cat) => {
        const items = ready.filter((tool) => tool.categoryId === cat.id);
        if (!items.length) return '';
        const lis = items.map((tool) => {
          const href = withLang(`/tools/${tool.slug}`);
          const label = escText(tool[lang]?.title || tool.slug);
          const d = escText(truncate(tool[lang]?.desc || '', 120));
          return `<li style="margin:0 0 6px"><a href="${escAttr(href)}" style="color:#b7a7ff">${label}</a> — <span style="color:#a8afbc">${d}</span></li>`;
        }).join('');
        return `<h2 style="font-size:18px;margin:18px 0 8px;color:#e8e8f5">${escText(cat[lang] || cat.id)}</h2><ul style="margin:0;padding-left:18px;max-width:840px">${lis}</ul>`;
      }).join('');
      const intro = t(lang, 'Все инструменты студии — бесплатно, прямо в браузере, без загрузки файлов на сервер:', 'All studio tools — free, right in your browser, nothing uploaded to a server:');
      extraHtml = `<div style="margin-top:20px"><p style="margin:0 0 6px;color:#c7cad6">${intro}</p>${groups}</div>`;
    }

    html = setFallbackBody(html, {
      heading,
      description,
      navLinks,
      homeHref: withLang('/'),
      telegramUrl,
      lang,
      extraHtml,
    });

    if (m) enriched += 1;
    return html;
  }

  for (const location of locations) {
    const routeUrl = new URL(location);
    const rawPath = decodeURIComponent(routeUrl.pathname).replace(/\/+$/, '') || '/';
    const isEn = rawPath === '/en' || rawPath.startsWith('/en/');
    const lang = isEn ? 'en' : 'ru';
    const logicalPath = isEn ? (rawPath.slice(3) || '/') : rawPath;

    const targetDirectory = getSafeRouteDirectory(rawPath);
    if (!targetDirectory) continue; // RU home — handled after the loop from pristine source

    const html = renderShell(lang, logicalPath);
    await mkdir(targetDirectory, { recursive: true });
    await writeFile(path.join(targetDirectory, 'index.html'), html, 'utf8');
    generated += 1;
  }

  // RU home (dist/index.html) — enrich in place from the pristine source.
  const homeHtml = renderShell('ru', '/');
  await writeFile(sourceHtmlPath, homeHtml, 'utf8');
  generated += 1;

  console.log(`Generated ${generated} static route shells (${enriched} with per-page SEO meta).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
