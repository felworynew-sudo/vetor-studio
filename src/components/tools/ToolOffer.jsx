import { track } from '../../utils/track';
import site from '../../data/siteConfig.json';

const offers = {
  previews: {
    ru: ['Нужно превью для своего видео?', 'Пришлите тему и ссылку на канал. Можно заказать одно превью или серию на месяц.', 'Заказать превью', 'Здравствуйте! Хочу заказать профессиональное превью. Канал … Тема видео … Дата выпуска …'],
    en: ['Need a thumbnail for your own video?', 'Send a topic and channel link for a single thumbnail or a monthly series.', 'Order a thumbnail', 'Hello! I need a professional thumbnail. Channel … Topic … Release date …'],
  },
  fonts: {
    path:'/fonts#font-try',
    ru: ['Как будет выглядеть ваш заголовок?', 'Введите свой текст и сравните пять начертаний из коллекции Vetor.', 'Примерить и купить шрифты'],
    en: ['How will your title look?', 'Try your own text in five styles from the Vetor collection.', 'Try and buy fonts'],
  },
  restore: {
    ru: ['На снимке остались повреждения?', 'Обсудите с дизайнером восстановление деталей и ручную ретушь.', 'Заказать ручную реставрацию', 'Здравствуйте! Нужна ручная реставрация фото. Что нужно восстановить … Планирую печатать в размере …'],
    en: ['Still seeing damage?', 'Ask a designer about repairing details and retouching your photo.', 'Order manual restoration', 'Hello! I need manual photo restoration. Details … Print size …'],
  },
  resto: {
    path:'/plugins/resto',
    ru: ['Обрабатываете фотографии регулярно?', 'Посмотрите, какие этапы подготовки и ретуши можно ускорить в Resto.', 'Возможности Resto'],
    en: ['Working with photos regularly?', 'See how Resto helps with photo preparation and retouching.', 'Explore Resto'],
  },
  identity: {
    ru: ['Палитра уже есть. А фирменный стиль?', 'Обсудите логотип, шрифты и применение цветов в оформлении проекта.', 'Заказать фирменный стиль', 'Здравствуйте! Нужна разработка фирменного стиля. Проект … Какие материалы нужны …'],
    en: ['Turn a palette into a brand identity', 'Discuss your logo, type and how the colors work together.', 'Order brand design', 'Hello! I need a brand identity. Project … Deliverables …'],
  },
};

export function offerKey(tool) {
  const {slug,categoryId} = tool;
  if (['thumbnail-test','shorts-safe-zones','youtube-chapters','yt-thumbnail','social-crop-pack','smart-crop','text-3d','rule-of-thirds','cover-art-extractor'].includes(slug)) return 'previews';
  if (slug.startsWith('font-') || ['glyph-map','variable-fonts'].includes(slug)) return 'fonts';
  if (['print-check','photo-restore','object-remover','blur-analyzer'].includes(slug)) return 'restore';
  if (categoryId === 'color' || ['carousel-splitter','light-studio','mesh-gradient','gradient-generator','favicon-generator','cdr-converter'].includes(slug)) return 'identity';
  if (categoryId === 'image' || ['upscaler','background-remover'].includes(slug)) return 'resto';
  return null;
}
export default function ToolOffer({ tool, lang }) {
  const key = offerKey(tool);
  if (!key) return null;
  const offer = offers[key];
  const [title, body, label, brief] = offer[lang];
  const href = offer.path ? (lang === 'en' ? '/en' : '') + offer.path
    : site.contacts.telegramUrl + '?text=' + encodeURIComponent(brief);
  return <aside className="vt-offer">
    <div><h2>{title}</h2><p>{body}</p></div>
    <a href={href} target="_blank" rel="noreferrer" onClick={() => track('tool_offer_click', { tool:tool.slug, offer:key })}>{label} ↗</a>
  </aside>;
}
