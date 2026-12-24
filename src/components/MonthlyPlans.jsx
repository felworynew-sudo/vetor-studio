import pricing from '../data/pricing.json';
import site from '../data/siteConfig.json';
import { track } from '../utils/track';
import '../styles/offers.css';

export default function MonthlyPlans({ language, source, compact }) {
  const en = language === 'en';
  const heading = en ? 'Monthly thumbnail plans' : 'Превью на месяц';
  const plans = <div className="vt-pack-grid">
    {pricing.monthly.map(plan => {
      const name = en ? plan.enName : plan.ruName;
      const scope = en ? plan.enDescription : plan.ruDescription;
      const price = en ? plan.price.replace('от ', 'from ') : plan.price;
      const brief = en
        ? `Hello! I'd like the ${name} plan. ${scope}, ${price} per month. Channel link … First release …`
        : `Здравствуйте! Нужен тариф «${name}». ${scope}, ${price} в месяц. Ссылка на канал … Первый выпуск …`;
      return <a key={plan.id} className="vt-pack" href={site.contacts.telegramUrl + '?text=' + encodeURIComponent(brief)}
        target="_blank" rel="noreferrer" onClick={() => track('monthly_contact', { plan: plan.id, source })}>
        <strong>{name}</strong><span>{scope}</span>
        <b>{price} <small>{en ? '/ mo' : '/ мес.'}</small></b>
        <span className="vt-link">{en ? 'Discuss on Telegram' : 'Обсудить в Telegram'} ↗</span>
      </a>;
    })}
  </div>;
  if (compact) return <details className="vt-plans surface-panel"><summary>{heading} · {en ? 'from' : 'от'} 7 600 ₽</summary>{plans}</details>;
  return <section className="vt-plans surface-panel" id={source === 'price' ? 'monthly' : undefined}>
    <h3>{heading}</h3>{plans}
  </section>;
}
