import ImageWithFallback from './ImageWithFallback';
import { withBase } from '../utils/format';
import siteConfig from '../data/siteConfig.json';
import '../styles/software.css';

const PLACEHOLDER = '/plugins/placeholder.svg';

const catalogText = {
  ru: {
    eyebrow: 'Софт',
    title: 'Софт Vetor',
    lead: 'Программы и плагины для реставрации фото, шифрования, поиска организаций и перевода текста с экрана.',
    more: 'Подробнее',
    pending: 'Ссылка на GitHub появится позже',
    github: 'GitHub',
  },
  en: {
    eyebrow: 'Software',
    title: 'Vetor software',
    lead: 'Apps and plugins for photos, files, notes, business search and on-screen translation.',
    more: 'Learn more',
    pending: 'GitHub link coming soon',
    github: 'GitHub',
  },
};

function PluginsCatalogPage({
  language,
  onOpenPlugin,
  getPluginHref,
  cards,
  studioEnabled = false,
  onCreateCard,
  onEditCard,
  onDeleteCard,
}) {
  const t = catalogText[language] ?? catalogText.ru;
  const titleKey = language === 'ru' ? 'ruTitle' : 'enTitle';
  const subtitleKey = language === 'ru' ? 'ruSubtitle' : 'enSubtitle';
  const badgeKey = language === 'ru' ? 'ruBadge' : 'enBadge';
  const list = Array.isArray(cards) ? cards : siteConfig.softwareCards;

  return (
    <section className="section-page price-cats-page plugins-catalog-page">
      <div className="section-page-head surface-panel">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p>{t.lead}</p>
        {studioEnabled && onCreateCard ? (
          <div className="design-actions-row">
            <button type="button" className="cta-button secondary" onClick={onCreateCard}>
              {language === 'ru' ? 'Добавить карточку' : 'Add card'}
            </button>
          </div>
        ) : null}
      </div>

      <div className="software-grid">
        {list.map((plugin) => {
          const style = plugin.accentColor ? { '--software-accent': plugin.accentColor } : undefined;
          const title = plugin[titleKey] || plugin.ruTitle;
          const subtitle = plugin[subtitleKey] || plugin.ruSubtitle || '';
          const badge = plugin[badgeKey] || plugin.ruBadge || '';
          const url = plugin.externalUrl?.trim();
          const pending = plugin.linkType === 'github' && !url;
          const Card = pending ? 'article' : 'a';
          const defaultLinkLabel = plugin.isDownload
            ? (language === 'ru' ? 'Скачать' : 'Download')
            : t.github;
          const linkLabel = plugin[language === 'ru' ? 'ruLinkLabel' : 'enLinkLabel'] || defaultLinkLabel;

          const linkProps = pending ? {} : url
            ? { href: url, target: '_blank', rel: 'noopener noreferrer' }
            : {
                href: getPluginHref ? getPluginHref(plugin.slug) : `/plugins/${plugin.slug}`,
                onClick: (event) => {
                  if (!onOpenPlugin || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button === 1) {
                    return;
                  }
                  event.preventDefault();
                  onOpenPlugin?.(plugin.slug);
                },
              };

          return (
            <div key={plugin.slug} className="software-item" data-software={plugin.slug} style={style}>
              {studioEnabled ? (
                <div className="gallery-tile-actions" style={{ position: 'absolute', top: 8, right: 8, zIndex: 3 }}>
                  <button type="button" className="gallery-tile-action" onClick={() => onEditCard?.(plugin)} aria-label="Edit" title="Edit">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.73 3.69a2.25 2.25 0 0 1 3.18 3.18l-9.84 9.84-4.2.86.86-4.2 9.84-9.84Z" fill="currentColor" /></svg>
                  </button>
                  <button type="button" className="gallery-tile-action danger" onClick={() => onDeleteCard?.(plugin)} aria-label="Delete" title="Delete">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-2 6h10l-.7 11H7.7L7 9Z" fill="currentColor" /></svg>
                  </button>
                </div>
              ) : null}
              <Card className="software-card" {...linkProps}>
                <div className="software-media">
                  <ImageWithFallback src={withBase(plugin.image || PLACEHOLDER)} fallback={withBase(PLACEHOLDER)} alt="" loading="eager" />
                </div>
                <div className="software-copy">
                  {badge && <span className="software-badge">{badge}</span>}
                  <h2>{title}</h2>
                  {subtitle && <p>{subtitle}</p>}
                  {pending ? (
                    <span className="software-status">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                      {t.pending}
                    </span>
                  ) : (
                    <span className="software-action">
                      {url ? linkLabel : t.more}
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d={!url ? 'M4 12h16m-7-7 7 7-7 7' : plugin.isDownload
                          ? 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4' : 'M5 19 19 5M6 5h13v13'} />
                      </svg>
                    </span>
                  )}
                </div>
              </Card>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default PluginsCatalogPage;
