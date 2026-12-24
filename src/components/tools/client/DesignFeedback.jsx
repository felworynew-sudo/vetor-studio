import { useState,useRef } from 'react';
import { Panel,Field,Action,Canvas,Images,TextActions,canvasOf,savePNG,phrase } from './StudioKit';

export default function DesignFeedback({language}){
  const t=phrase(language),[img,setImg]=useState(null),[pins,setPins]=useState([]),[name,setName]=useState('');
  const key=useRef(0);
  const factor=img?Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight)):1;
  const w=Math.max(1,Math.round((img?.naturalWidth||1)*factor)),h=Math.max(1,Math.round((img?.naturalHeight||1)*factor));
  const add=(x,y)=>{if(pins.length<20)setPins([...pins,{id:++key.current,x,y,note:''}])};
  function mark(e){
    const box=e.currentTarget.getBoundingClientRect();
    add((e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height);
  }
  function draw(ctx){
    ctx.drawImage(img,0,0,w,h);
    const r=Math.min(w/7,h/7,Math.max(w,h)*.029);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+r+'px Arial';
    pins.forEach(({x,y},i)=>{
      const px=Math.max(r*1.15,Math.min(w-r*1.15,x*w)),py=Math.max(r*1.15,Math.min(h-r*1.15,y*h));
      ctx.beginPath();ctx.arc(px,py,r,0,2*Math.PI);
      ctx.fillStyle='#ddff81';ctx.fill();ctx.strokeStyle='#14191b';ctx.lineWidth=r*.14;ctx.stroke();
      ctx.fillStyle='#14191b';ctx.fillText(String(i+1),px,py+r*.075);
    });
  }
  const illustration=()=>{const c=canvasOf(w,h);draw(c.getContext('2d'));return c};
  const notes=[name.trim(),...pins.map(({note},i)=>(i+1)+'. '+note.trim())].filter(Boolean).join('\n\n');
  const ready=pins.length>0&&pins.every(p=>p.note.trim());
  return <Panel>
    <p>{t('Нажмите на место правки и напишите, что изменить. Метки и список получат одинаковые номера.','Tap the spot and describe the change. Pins and comments use matching numbers.')}</p>
    <Images t={t} onRead={v=>{
        if(pins.length&&!window.confirm(t('При замене макета метки и правки исчезнут. Заменить?','Replacing this design clears its pins and feedback. Replace it?')))return;
        setImg(v);setPins([]);
      }} compact={!!img} label={img?t('Заменить макет и очистить метки','Replace design and clear pins'):t('Выберите макет','Choose design')}/>
    {img&&<>
      <Field label={t('Проект и версия','Project and version')} placeholder={t('Обложка · версия 2','Cover · v2')} value={name} onChange={setName} maxLength={150}/>
      <Canvas w={w} h={h} draw={draw} onClick={mark} style={{width:'100%',cursor:'crosshair',background:'#222730'}} label={t('Макет с метками','Design with numbered pins')}/>
      <div className="ct-row">
        <small>{t('Замечания','Comments')} · {pins.length} / 20</small>
        <button className="tool-btn" disabled={pins.length>=20} onClick={()=>add(.5,.5)}>{t('Метка в центре','Pin at centre')}</button>
      </div>
      <ol className="ct-list">{pins.map((p,i)=><li className="ct-card ct-stack" key={p.id}>
        <div className="ct-note-row"><span className="ct-dot">{i+1}</span>
          <Field label={t('Что изменить','Requested change')+' · '+(i+1)} value={p.note} multi rows={2} maxLength={650}
            onChange={v=>setPins(pins.map(el=>el===p?{...p,note:v}:el))}/>
          <button type="button" className="ct-delete" aria-label={t('Удалить метку ','Remove pin ')+(i+1)} onClick={()=>setPins(pins.filter(el=>el!==p))}>×</button>
        </div>
        <details><summary>{t('Уточнить положение','Adjust position')}</summary>
          {['x','y'].map(axis=><Field type="range" key={axis} min="0" max="100" step="0.1" label={axis.toUpperCase()+' · '+Math.round(p[axis]*100)+'%'}
            onChange={v=>setPins(pins.map(el=>el===p?{...p,[axis]:+v/100}:el))} value={p[axis]*100}/>)}
        </details>
      </li>)}</ol>
      {pins.length>0&&<>
        {!ready&&<p className="ct-warning">{t('Добавьте комментарий к каждой метке для PDF и списка.','Write a comment for each pin to export the PDF or list.')}</p>}
        <TextActions t={t} name="feedback" text={notes} pdfTitle={t('Правки к макету','Design feedback')} illustration={illustration} disabled={!ready}/>
        <div className="ct-actions"><Action name="png" secondary t={t} run={()=>savePNG(illustration(),'feedback-pins')}>{t('Только метки','Pins only')} · PNG</Action>
        <small>{w} × {h} px</small></div>
      </>}
    </>}
  </Panel>;
}
