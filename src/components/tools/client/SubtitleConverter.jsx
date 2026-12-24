import {useState,useRef,useMemo} from 'react';
import {Panel,Field,NumberField,Choice,Action,Copy,saveText,phrase} from './StudioKit';
import { captions } from './captions';
export default function SubtitleConverter({language}){
  const t=phrase(language),file=useRef(null),version=useRef(0);
  const [source,setSource]=useState(''),[err,setErr]=useState(false),[format,setFormat]=useState('vtt'),[shift,setShift]=useState(0);
  const result=useMemo(()=>captions(source,shift,format,phrase(language)),[source,shift,format,language]);
  const update=v=>{version.current++;setSource(v);setErr(false)};
  async function load(f){
    if(!f)return;
    const id=++version.current;
    try{
      if(f.size>2*1024*1024||!f.size)throw Error();
      const value=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
      if(id===version.current)update(value);
    }catch{if(id===version.current){setSource('');setErr(true)}}
  }
  return <Panel>
    <div className="ct-actions">
      <input hidden type="file" ref={file} accept=".vtt,.srt,.sbv,.txt" onChange={e=>{load(e.target.files[0]);e.target.value=''}}/>
      <button className="tool-btn primary" onClick={()=>file.current.click()}>{t('Выбрать файл','Choose file')}</button>
      <button className="tool-btn" disabled={!!source} onClick={()=>update('1\n00:00:01,000 --> 00:00:03,000\n'+t('Открываем макет','Open the design')+'\n\n2\n00:00:04,250 --> 00:00:06,900\n'+t('Выбираем цвет','Choose a colour'))}>{t('Пример','Example')}</button>
      <small>SRT · VTT · SBV · UTF-8 · {t('до 2 МБ','up to 2 MB')}</small>
    </div>
    {err&&<p className="ct-warning" role="alert">{t('Проверьте кодировку UTF-8 и размер файла.','Check UTF-8 encoding and file size.')}</p>}
    <Field label={t('Или вставьте субтитры с таймкодами','Or paste timed captions')} value={source} onChange={update} multi rows={6} spellCheck={false} placeholder={'00:00:02.000 --> 00:00:05.000\n'+t('Текст реплики','Caption text')}/>
    <div className="ct-cols">
      <NumberField label={t('Сдвиг в мс · минус сдвигает раньше','Offset in ms · negative shifts earlier')} value={shift} min={-3600000} max={3600000} onChange={setShift}/>
      <div className="ct-stack"><small>{t('Формат выгрузки','Output format')}</small>
        <Choice label={t('Формат','Format')} options={['srt','vtt','sbv','txt'].map(f=>[f,f.toUpperCase()])} value={format} onChange={setFormat}/></div>
    </div>
    <p className="ct-note">{t('В файл попадут текст и время. Оформление и служебные блоки не переносятся. В TXT останется только текст.','Exports cue text and timing without styling or metadata. TXT keeps only the text.')}</p>
    {result.error&&<p role="alert" className="ct-warning">{result.error}</p>}
    {result.text&&<>
      <label className="ct-stack"><strong className="ct-ok">{t('Реплик','Cues')+' · '+result.count}</strong>
        <textarea readOnly rows={7} className="ct-result" value={result.text.slice(0,4200)}/>{result.text.length>4200&&<small>{t('Показано начало. В файле будут все реплики.','Preview truncated. File contains all cues.')}</small>}</label>
      <div className="ct-actions">
        <Action t={t} name={format} run={()=>saveText(result.text,'captions.'+format)}>↓ {format.toUpperCase()}</Action>
        <Copy text={result.text} t={t}/>
      </div>
    </>}
  </Panel>;
}
