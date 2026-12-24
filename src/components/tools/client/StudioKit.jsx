import { useState, useRef, useEffect } from 'react';
import { downloadBlob } from '../../../utils/wav';
import { track } from '../../../utils/track';
import './client.css';

export const phrase = lang => (ru,en) => lang === 'en' ? en : ru;
export function Panel({children}) {
  return <section className="tool-panel ct-panel ym-hide-content">{children}</section>;
}
export function Field({label,value,onChange,multi=false,options,hint,...props}) {
  const common={...props,value,onChange:e=>onChange(e.target.value)};
  return <label className="ct-field"><span>{label}</span>
    {options ? <select {...common}>{options.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select>
      : multi ? <textarea {...common}/> : <input {...common}/>}
    {hint && <small>{hint}</small>}</label>;
}
export function NumberField({value,onChange,min=1,max=100,step=1,...props}) {
  const [typing,setTyping] = useState(null);
  return <Field {...props} type="number" min={min} max={max} step={step} value={typing ?? value}
    onChange={s=>{setTyping(s); if(s!=='' && Number.isFinite(+s)) onChange(Math.max(min, Math.min(max,step===1 ? Math.round(+s) : +s)));}}
    onBlur={()=>setTyping(null)} />;
}
export function Choice({label,options,value,onChange}) {
  return <div className="ct-choice" role="group" aria-label={label}>{options.map(([k,v])=><button type="button" key={k}
    aria-pressed={k===value} onClick={()=>onChange(k)}>{v}</button>)}</div>;
}
export function Action({children,run,t,disabled,secondary=false,name='download'}) {
  const [state,setState]=useState('');
  async function activate(){
    if(state==='busy')return;
    setState('busy');
    try {
      await run();
      track('tool_export',{tool:location.pathname.split('/').filter(Boolean).at(-1),format:name});
      setState(name==='copy'? 'copied':'');
    }catch{ setState('error'); }
  }
  useEffect(()=>{
    if(!['error','copied'].includes(state))return undefined;
    const id=setTimeout(()=>setState(''),4200);
    return ()=>clearTimeout(id);
  },[state]);
  return <><button type="button" data-action={name} className={'tool-btn'+(secondary?'':' primary')} onClick={activate}
    aria-busy={state==='busy'} disabled={disabled || state==='busy'}>
    {state==='busy'? t('Подготовка…','Preparing…'):state==='copied'?t('Скопировано','Copied'):children}</button>
    {state==='error' && <span className="ct-warning" role="alert">{name==='copy'? t('Буфер обмена недоступен. Выделите текст вручную.','Clipboard unavailable. Select the text manually.'):t('Не удалось сохранить. Попробуйте меньший файл или другой браузер.','Could not save. Try a smaller file or another browser.')}</span>}</>;
}
export function Copy({text,t,disabled}) {
  return <Action name="copy" disabled={disabled||!text} t={t} run={()=>navigator.clipboard.writeText(text)} secondary>{t('Скопировать','Copy')}</Action>;
}
export function saveText(text,name) {
  downloadBlob(new Blob([text],{type:name.endsWith('.vtt')?'text/vtt;charset=utf-8':'text/plain;charset=utf-8'}),name);
}
export function TextActions({text,t,name,disabled,pdfTitle,illustration}) {
  return <div className="ct-actions">
    {pdfTitle && <Action name="pdf" t={t} disabled={disabled||!text} run={async()=>downloadBlob(await notePdf(pdfTitle,text,illustration?.()),name+'.pdf')}>↓ PDF</Action>}
    <Action name="txt" secondary={!!pdfTitle} t={t} disabled={disabled||!text} run={()=>saveText(text,name+'.txt')}>↓ TXT</Action>
    <Copy text={text} t={t} disabled={disabled}/>
  </div>;
}

export function canvasOf(w,h) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}
export function canvasBlob(canvas,type='image/png',quality=.96) {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error()),type,quality));
}
export async function savePNG(canvas,name) {
  downloadBlob(await canvasBlob(canvas),name+'.png');
}
export function Canvas({w,h,draw,label,...props}) {
  const ref=useRef(null);
  useEffect(()=>{
    const canvas=ref.current, ctx=canvas.getContext('2d');
    ctx.save();ctx.clearRect(0,0,w,h);
    try { draw(ctx); } finally { ctx.restore(); }
  },[draw,w,h]);
  return <canvas {...props} width={w} height={h} ref={ref} aria-label={label} />;
}

async function decode(file) {
  if(file.size>36*1024*1024||!file.size||!/^(image\/(jpeg|png|webp|avif|bmp|gif))$/.test(file.type)) throw Error('image');
  const url=URL.createObjectURL(file);
  const image=new Image();
  try{
    image.src=url;
    await image.decode();
    if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>50000000)throw Error('image');
    return image;
  }finally{URL.revokeObjectURL(url)}
}
export function Images({t,onRead,multiple=false,limit=1,label,compact=false}) {
  const input=useRef(null),ver=useRef(0);
  const [state,setState]=useState('');
  useEffect(()=>()=>{ver.current++},[]);
  const receive=async files=>{
    if(!files?.length)return;
    const id=++ver.current;
    if(files.length>limit){setState('count');return}
    setState('busy');
    try{
      const values=[];
      for(const file of files)values.push(await decode(file));
      if(id===ver.current){onRead(multiple?values:values[0]);setState('')}
    }catch{if(id===ver.current)setState('invalid')}
  };
  return <div className="ct-files">
    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,image/gif" hidden ref={input} multiple={multiple} onChange={e=>{receive([...e.target.files]);e.target.value=''}}/>
    <button type="button" className={'tool-dropzone ct-upload'+(compact?' compact':'')} onClick={()=>input.current.click()}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();receive([...e.dataTransfer.files])}}>
      <strong>{state==='busy'?t('Читаю…','Reading…'):label||t('Выберите или перетащите изображение','Choose or drop an image')}</strong>
      {!compact&&<small>JPG · PNG · WebP · AVIF · {t('до 36 МБ и 50 Мп','up to 36 MB and 50 MP')}</small>}
    </button>
    {['count','invalid'].includes(state)&&<p role="alert" className="ct-warning">{state==='count'?t('Допустимо файлов','File limit')+' · '+limit:t('Проверьте размер и формат изображения.','Check image size and format.')}</p>}
  </div>;
}
export function drawCover(ctx,image,x,y,w,h,panX=50,panY=50) {
  const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
  const scale=Math.min(iw/w,ih/h);
  const sw=scale*w,sh=scale*h;
  ctx.drawImage(image,(iw-sw)*panX/100,(ih-sh)*panY/100,sw,sh,x,y,w,h);
}
export function Alignment({t,x,y,setX,setY}) {
  return <div className="ct-cols">{[[x,setX,t('Положение по горизонтали','Horizontal focus')],[y,setY,t('По вертикали','Vertical focus')]].map(([v,set,label])=>
    <Field key={label} type="range" min="0" max="100" step="1" value={v} label={label+' · '+v+'%'} onChange={n=>set(+n)}/>)}</div>;
}

export async function notePdf(title,text,illustration) {
  const {PDFDocument}=await import('pdf-lib');
  const pdf=await PDFDocument.create();
  const c=canvasOf(1240,1754),ctx=c.getContext('2d');
  let y=0,number=0;
  function reset(){
    number++;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#162126';ctx.fillRect(0,0,c.width,166);ctx.fillStyle='#d5e59a';ctx.font='bold 23px Arial';
    ctx.fillText('VETOR   /   STUDIO',70,55);ctx.fillStyle='#fff';ctx.font='bold 46px Arial';
    ctx.fillText(title,70,126,1090);ctx.fillStyle='#657171';ctx.font='20px Arial';ctx.fillText('vetor-studio.ru',70,1701);
    ctx.fillText(String(number),1128,1701);ctx.fillStyle='#17222a';ctx.font='28px Arial';y=235;
  }
  async function flush(){
    const page=pdf.addPage([595.28,841.89]);
    const img=await pdf.embedPng(await (await canvasBlob(c)).arrayBuffer());
    page.drawImage(img,{x:0,y:0,width:page.getWidth(),height:page.getHeight()});
  }
  reset();
  if(illustration){
    const scale=Math.min(1100/illustration.width,980/illustration.height);
    ctx.drawImage(illustration,70,205,illustration.width*scale,illustration.height*scale);
    y=205+illustration.height*scale+61;
  }
  const lines=[];
  const body=text.startsWith(title+'\n\n')?text.slice(title.length+2):text;
  for(const block of body.split(/\r?\n/)){
    let current='';
    for(const word of block.split(/(\s+)/)){
      if(current && ctx.measureText(current+word).width>1096){lines.push(current);current=''}
      if(ctx.measureText(word).width>1096){
        for(const letter of word){if(ctx.measureText(current+letter).width>1096){lines.push(current);current=''}current+=letter}
      } else current+=word;
    }
    lines.push(current);
  }
  for(const line of lines){
    if(y>1620){await flush();reset()}
    ctx.fillText(line,70,y);y+=line?41:22;
  }
  await flush();
  return new Blob([await pdf.save()],{type:'application/pdf'});
}
