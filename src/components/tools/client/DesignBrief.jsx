import { useState } from 'react';
import { Panel, Field, Choice, phrase, TextActions } from './StudioKit';
import site from '../../../data/siteConfig.json';
import { track } from '../../../utils/track';

export default function DesignBrief({language}){
  const t=phrase(language);
  const kinds=[
    [t('Превью','Thumbnail'),t('Тема выпуска и текст на картинке','Topic and thumbnail caption'),t('Ссылка на канал, исходники и фото','Channel link, photos and artwork')],
    [t('Логотип','Logo'),t('Название и характер бренда','Brand name and personality'),t('Где будет использоваться логотип','Where will the logo appear?')],
    [t('Обложка','Cover'),t('Название и ключевой образ','Title and key visual'),t('Площадка и ссылки на исходники','Platform and artwork links')],
    [t('Ретушь','Retouching'),t('Что исправить и что сохранить','What to change and what to preserve'),t('Количество фото и способ печати','Photo count and print method')],
    [t('Другая задача','Other'),t('Что нужно сделать','Deliverable'),t('Исходные материалы','Source materials')],
  ];
  const [kind,pick]=useState(0),[fields,store]=useState({});
  const labels=[
    ['name',t('Проект','Project'),false],['due',t('Срок сдачи','Delivery date'),false],
    ['task'+kind,kinds[kind][1],true],['goal',t('Для кого и с какой целью','Audience and goal'),true],
    ['format',t('Размеры и форматы файлов','Dimensions and formats'),false],['budget',t('Бюджет','Budget'),false],
    ['materials'+kind,kinds[kind][2],true],['refs',t('Примеры и пожелания','References and preferences'),true],
    ['avoid',t('Чего избегать','What to avoid'),true],
  ];
  const filled=labels.filter(([k])=>fields[k]?.trim());
  const title=t('Бриф','Brief')+' · '+kinds[kind][0];
  const text=[title,...filled.map(([key,label])=>label+'\n'+fields[key].trim())].join('\n\n');
  const ready=!!fields['task'+kind]?.trim();
  return <Panel>
    <Choice label={t('Тип проекта','Project type')} value={kind} onChange={pick} options={kinds.map((k,i)=>[i,k[0]])}/>
    <div className="ct-row"><span>{t('Заполнено полей','Fields filled')} · {filled.length} / {labels.length}</span><small>{t('Достаточно описать задачу','Only the task is required')}</small></div>
    <progress className="ct-progress" value={filled.length} max={labels.length}/>
    <div className="ct-cols" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(290px,100%),1fr))'}}>
      {labels.map(([key,label,multi])=><Field key={key} label={label+(key==='task'+kind?' *':'')} value={fields[key]||''} onChange={v=>store(prev=>({...prev,[key]:v}))}
        multi={multi} maxLength={multi?750:140} required={key==='task'+kind} rows={multi?3:undefined} type={key==='due'?'date':undefined}/>)}
    </div>
    <p className="ct-note">{t('Приватные ссылки попадут в документ. Сохраните бриф до закрытия страницы.','Links are included in the document. Save the brief before closing this page.')}</p>
    <details><summary>{t('Предпросмотр документа','Document preview')}</summary><div className="ct-card ct-code">{text}</div></details>
    <TextActions t={t} name="vetor-brief" text={text} pdfTitle={title} disabled={!ready}/>
    <a target="_blank" rel="noreferrer" href={site.contacts.telegramUrl} onClick={()=>track('brief_contact')}>{t('Открыть чат студии и приложить бриф','Open the studio chat and attach your brief')} ↗</a>
  </Panel>
}
