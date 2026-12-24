import FontProof from './FontProof';
import ImageWithFallback from './ImageWithFallback';
import DevEditButton from './DevEditButton';
import { useState } from 'react';
import FontCheckout, { useCatalog, returnedOrder, forgetOrder } from './FontCheckout';
import { withBase } from '../utils/format';

const PLACEHOLDER = '/gallery/gallery-placeholder.svg';

const fontsText = {
  ru: {
    eyebrow: 'Шрифты',
    title: 'Авторские шрифты Vetor',
    lead: 'Vetor Knight, Vetor Variable, LifeCopy и WME для заголовков, обложек и фирменного стиля. Весь набор с персональной PDF-лицензией можно купить через ЮKassa.',
    buy: 'Купить архив',
    createItem: 'Добавить шрифт',
    empty: 'Шрифты пока не добавлены',
    note: 'В архиве есть инструкция по установке и персональная лицензия в форматах PDF, HTML и TXT.',
  },
  en: {
    eyebrow: 'Fonts',
    title: 'Vetor custom fonts',
    lead: 'Vetor Knight, Vetor Variable, LifeCopy and WME for headlines, covers and branding. Buy the complete bundle with a personalized PDF license via YooKassa.',
    buy: 'Buy archive',
    createItem: 'Add font',
    empty: 'No fonts yet',
    note: 'The archive includes installation instructions and a personalized license in PDF, HTML and TXT formats.',
  },
};

function FontsPage({
  language,
  copy,
  fonts = [],
  studioEnabled = false,
  onEditHeading,
  onCreateItem,
  onEditItem,
  onDeleteItem,
}) {
  const [product, reload] = useCatalog();
  const [orderId, setOrderId] = useState(returnedOrder);
  const closeOrder = () => {
    forgetOrder();
    setOrderId('');
  };
  if (orderId) {
    return <section className="section-page fonts-page">
      <FontCheckout language={language} orderId={orderId} onClose={closeOrder} />
    </section>;
  }
  const base = fontsText[language] ?? fontsText.ru;
  const ui = {
    ...base,
    eyebrow: copy?.eyebrow || base.eyebrow,
    title: copy?.title || base.title,
    lead: copy?.lead || base.lead,
  };
  const styleKey = language === 'ru' ? 'ruStyle' : 'enStyle';
  const descriptionKey = language === 'ru' ? 'ruDescription' : 'enDescription';

  const scrollToBuy = (event) => {
    event.preventDefault();
    document.getElementById('font-buy')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section className="section-page fonts-page">
      <div className="section-page-head surface-panel">
        {studioEnabled && onEditHeading ? <DevEditButton label="Edit heading" onClick={onEditHeading} className="section-edit-button" /> : null}
        <p className="eyebrow">{ui.eyebrow}</p>
        <h1>{ui.title}</h1>
        <p>{ui.lead}{product ? ' · ' + Number(product.price).toLocaleString('ru-RU') + ' ₽' : ''}</p>
        {studioEnabled && onCreateItem ? (
          <div className="design-actions-row">
            <button type="button" className="cta-button secondary" onClick={onCreateItem}>
              {ui.createItem}
            </button>
          </div>
        ) : null}
      </div>

      <FontProof language={language} onBuy={scrollToBuy} />

      {fonts.length > 0 ? (
        <div className="fonts-grid">
          {fonts.map((font) => {
            const style = font.accentColor ? { '--font-accent': font.accentColor } : undefined;

            return (
              <article key={font.id || font.name} className="font-card surface-panel" style={style}>
                {studioEnabled ? (
                  <div className="gallery-tile-actions">
                    <button type="button" className="gallery-tile-action" onClick={() => onEditItem?.(font)} aria-label="Edit font" title="Edit font">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M16.73 3.69a2.25 2.25 0 0 1 3.18 3.18l-9.84 9.84-4.2.86.86-4.2 9.84-9.84Zm-8.69 10.6-.38 1.83 1.83-.38 8.82-8.82a.75.75 0 0 0-1.06-1.06l-8.82 8.82Z" fill="currentColor" />
                      </svg>
                    </button>
                    <button type="button" className="gallery-tile-action danger" onClick={() => onDeleteItem?.(font)} aria-label="Delete font" title="Delete font">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-2 6h10l-.7 11H7.7L7 9Zm3 2 .2 7h1.6l-.2-7H10Zm4 0-.2 7h1.6l.2-7H14Z" fill="currentColor" />
                      </svg>
                    </button>
                  </div>
                ) : null}

                <div className="font-card-specimen">
                  <ImageWithFallback
                    src={withBase(font.specimen || PLACEHOLDER)}
                    fallback={withBase(PLACEHOLDER)}
                    alt={font.name}
                  />
                </div>
                <div className="font-card-body">
                  <div className="font-card-heading">
                    <h2>{font.name}</h2>
                    {font[styleKey] ? <span className="font-card-style">{font[styleKey]}</span> : null}
                  </div>
                  <p>{font[descriptionKey] || font.ruDescription}</p>
                  {product?.fonts?.some(item => item.id === font.id) ? (
                  <a className="cta-button primary font-card-download" href="#font-buy" onClick={scrollToBuy}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                      <path d="M3 6h18" />
                      <path d="M16 10a4 4 0 0 1-8 0" />
                    </svg>
                    {ui.buy}
                  </a>
                  ) : product ? (
                    <p>{language === 'ru' ? 'Образец из портфолио. В архив не входит.' : 'Portfolio sample. Not included in the archive.'}</p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state surface-panel">
          <h2>{ui.empty}</h2>
        </div>
      )}

      <FontCheckout language={language} product={product} reload={reload} />

      <p className="fonts-shop-note">{ui.note}</p>
    </section>
  );
}

export default FontsPage;
