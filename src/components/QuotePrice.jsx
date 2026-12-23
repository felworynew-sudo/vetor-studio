import { track } from '../utils/track';

export default function QuotePrice({ telegram, language, name, price }) {
  if (!telegram || !price) return <strong>{price}</strong>;
  const en = language === 'en';
  const text = en ? `Hello! I am interested in ${name} (${price}). Project link: … Deadline: …`
    : `Здравствуйте! Хочу заказать «${name}» (${price}). Ссылка на проект — … Срок — …`;
  const href = telegram + (telegram.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(text);
  return <strong><a href={href} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'inherit' }}
    onClick={() => track('price_contact')} title={en ? 'Discuss on Telegram' : 'Обсудить в Telegram'}
    aria-label={(en ? 'Order ' : 'Заказать ') + name + ' · ' + price}>{price}</a></strong>;
}
