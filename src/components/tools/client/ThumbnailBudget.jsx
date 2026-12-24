import { useState } from 'react';
import { Panel, Choice, NumberField, TextActions, phrase } from './StudioKit';
import pricing from '../../../data/pricing.json';
import site from '../../../data/siteConfig.json';
import { track } from '../../../utils/track';
import { budget } from './logic';

export default function ThumbnailBudget({language}) {
  const t=phrase(language),[count,setCount]=useState(4),[versions,setVersions]=useState(1);
  const [style,setStyle]=useState(1),[limit,setLimit]=useState(0);
  const {rate,volume,total,difference,plan,packageSize}=budget(pricing,count,versions,style,limit);
  const money=n=>new Intl.NumberFormat(language==='ru'?'ru-RU':'en-US').format(n)+' ₽';
  const label=style===0?t('Стандартное','Standard'):'CTR';
  const planLabel=plan[language+'Name'];
  const planPrice=plan.price.replace('от ',t('от ','from '));
  const order=[t('Здравствуйте! Хочу обсудить заказ превью.','Hello! I would like to discuss thumbnails.'),
    count+' '+t('выпусков в месяц','releases per month')+' × '+versions+' '+t('вариантов','versions'),
    label+' · '+volume+' × '+money(rate)+' = '+money(total),
    ...(volume===packageSize?[t('Интересует тариф ','Interested in the plan ')+planLabel+' · '+planPrice]:[])].join('\n');
  return <Panel>
    <Choice label={t('Тип превью','Style')} value={style} onChange={setStyle} options={[[0,t('Стандартное','Standard')],[1,'CTR']]}/>
    <div className="ct-cols">
      <NumberField label={t('Выпусков за месяц','Monthly releases')} value={count} max={100} onChange={setCount}/>
      <NumberField label={t('Отдельных обложек на выпуск','Covers per release')} value={versions} max={10} onChange={setVersions}/>
      <NumberField label={t('Бюджет, ₽ · 0 без лимита','Budget in RUB · 0 unlimited')} value={limit} min={0} max={10000000} onChange={setLimit}/>
    </div>
    <div className="ct-cols" aria-live="polite">
      <div className="ct-card ct-stack">
        <small>{t('По цене отдельных работ','Individual rates')}</small>
        <strong className="ct-big">{money(total)}</strong><p>{volume} × {money(rate)}</p>
        {difference!==null && <p className={difference<0?'ct-warning':'ct-ok'}>{difference<0?t('Сверх бюджета','Over budget'):t('Остаток бюджета','Budget left')} · {money(Math.abs(difference))}</p>}
      </div>
      <div className="ct-card ct-stack">
        <small>{volume===packageSize?t('Пакет на этот объём','Matching plan'):t('Для сравнения','For comparison')}</small>
        <h3>{planLabel} · {planPrice}</h3>
        <p>{plan[language+'Description']}</p>
        {volume!==packageSize&&<p className="ct-note">{t('Для вашего объёма запросите условия отдельно.','Request a custom quote for your volume.')}</p>}
      </div>
    </div>
    <p className="ct-note">{t('Каждый вариант считается отдельной работой. Итог согласуем после просмотра задачи.','Each design is priced separately. Final pricing depends on the brief.')}</p>
    <details><summary>{t('Посмотреть текст заявки','Review inquiry')}</summary><p className="ct-code">{order}</p></details>
    <div className="ct-actions">
      <a className="ct-link" href={site.contacts.telegramUrl+'?text='+encodeURIComponent(order)} rel="noreferrer" target="_blank"
        onClick={()=>track('monthly_contact',{source:'thumbnail-budget',plan:volume===packageSize?plan.id:'custom'})}>{t('Обсудить в Telegram','Discuss on Telegram')} ↗</a>
      <a href={t('/price#monthly','/en/price#monthly')} target="_blank" rel="noreferrer">{t('Все тарифы','All plans')}</a>
    </div>
    <TextActions t={t} name="vetor-estimate" text={order}/>
  </Panel>;
}
