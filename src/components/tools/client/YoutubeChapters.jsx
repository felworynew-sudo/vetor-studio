import { useState } from 'react';
import { Field, Panel, phrase, TextActions } from './StudioKit';
import { chapterPlan, hhmmss } from './logic';

export default function YoutubeChapters({language}){
  const t=phrase(language);
  const [raw,setRaw]=useState(''),[length,setLength]=useState('');
  const sample=t('00:00 Начало\n00:35 Идея\n02:10 Результат','00:00 Intro\n00:35 Idea\n02:10 Result');
  const {entries,issues,text}=chapterPlan(raw,length,t);
  const valid=!!raw.trim()&&!issues.length;
  return <Panel>
    <div className="ct-row"><small>{t('Одна глава на строку. Время в ММ:СС или ЧЧ:ММ:СС.','One chapter per line. Use MM:SS or HH:MM:SS.')}</small>
      <button className="tool-btn small" type="button" disabled={!!raw} onClick={()=>{setRaw(sample);setLength('03:20')}}>{t('Загрузить пример','Try an example')}</button>
    </div>
    <Field label={t('Таймкоды и названия','Timestamps and titles')} multi rows={7} maxLength={20000} value={raw} onChange={setRaw} placeholder={sample}/>
    <Field label={t('Длительность видео','Video duration')} maxLength={12} value={length} onChange={setLength} placeholder="03:20"/>
    {raw.trim()&&<div className="ct-stack" aria-live="polite">
      {issues.length>0?<div className="ct-warning" role="alert">{issues.slice(0,6).map((s,i)=><p key={i}>{s}</p>)}</div>:
        <p className="ct-ok">{t('Главы готовы','Chapters ready')} · {entries.length}</p>}
      {!length&&<p className="ct-note">{t('Укажите длительность для проверки последней главы.','Enter the duration to check the last chapter.')}</p>}
      <ol className="ct-list ct-card">{entries.slice(0,80).map(e=><li key={e.line} className="ct-row"><span>{hhmmss(e.start)} · {e.title}</span><small>{e.length>0?hhmmss(e.length):'—'}</small></li>)}</ol>
    </div>}
    <div className="ct-actions"><button type="button" className="tool-btn" disabled={!entries.length||entries.length!==raw.split(/\r?\n/).filter(s=>s.trim()).length}
      onClick={()=>setRaw([...entries].sort((a,b)=>a.start-b.start).map(e=>hhmmss(e.start)+' '+e.title).join('\n'))}>{t('По порядку времени','Sort by time')}</button>
      <button type="button" className="tool-btn ghost" onClick={()=>{setRaw('');setLength('')}}>{t('Очистить','Clear')}</button>
    </div>
    <TextActions t={t} text={text} name="youtube-chapters" disabled={!valid}/>
    <small><a target="_blank" rel="noreferrer" href={'https://support.google.com/youtube/answer/9884579?hl='+language}>{t('Правила YouTube для глав','YouTube chapter guidelines')} ↗</a></small>
  </Panel>
}
