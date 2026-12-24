import {useState} from 'react';
import {Panel,Field,Choice,Action,Canvas,Images,drawCover,canvasOf,savePNG,phrase} from './StudioKit';

const zones={Shorts:[10,23,6,18],Reels:[14,21,6,16],TikTok:[10,24,6,20]};
const w=1080,h=1920;
export default function ShortsZones({language}){
  const t=phrase(language);
  const [image,setImage]=useState(null),[platform,setPlatform]=useState('Shorts');
  const [edges,setEdges]=useState(zones.Shorts);
  const [top,bottom,left,right]=edges.map((n,i)=>Math.round(n*(i<2?h:w)/100));
  const bw=w-left-right,bh=h-top-bottom;
  function paint(ctx,overlay=false){
    if(!overlay){
      ctx.fillStyle='#1b2233';ctx.fillRect(0,0,w,h);
      if(image)drawCover(ctx,image,0,0,w,h);
      else{
        ctx.fillStyle='#2e394d';
        for(let x=0;x<w;x+=60)for(let y=0;y<h;y+=60)ctx.fillRect(x,y,5,5);
        ctx.fillStyle='#edfad6';ctx.font='bold 66px Arial';ctx.textAlign='center';
        ctx.fillText(t('Важный текст','Keep text'),left+bw/2,top+bh/2-24,bw*.9);
        ctx.fillText(t('оставьте здесь','inside this area'),left+bw/2,top+bh/2+68,bw*.9);
      }
    }
    ctx.fillStyle='rgba(239,71,106,0.36)';ctx.beginPath();ctx.rect(0,0,w,h);ctx.rect(left,top,bw,bh);ctx.fill('evenodd');
    ctx.strokeStyle='#111a';ctx.lineWidth=10;ctx.strokeRect(left,top,bw,bh);
    ctx.strokeStyle='#d5fe84';ctx.lineWidth=6;ctx.strokeRect(left,top,bw,bh);
  }
  const save=overlay=>{const c=canvasOf(w,h);paint(c.getContext('2d'),overlay);return savePNG(c,platform+(overlay?'-guide':'-review'))};
  return <Panel>
    <Choice label={t('Площадка','Platform')} options={Object.keys(zones).map(k=>[k,k])} value={platform} onChange={v=>{setPlatform(v);setEdges(zones[v])}}/>
    <div className="ct-pair">
      <Canvas w={w} h={h} draw={ctx=>paint(ctx)} className="ct-preview" label={t('Зоны перекрытия','Overlay guide')}/>
      <div className="ct-stack">
        <Images t={t} onRead={setImage} label={t('Примерить свой кадр','Try your frame')} compact/>
        <div><small>{t('Свободная зона в кадре 1080 × 1920','Clear area on a 1080 × 1920 frame')}</small>
          <strong className="ct-big">{bw} × {bh} px</strong></div>
        {[t('Сверху','Top'),t('Снизу','Bottom'),t('Слева','Left'),t('Справа','Right')].map((s,i)=>
          <Field key={s} type="range" min="0" max="40" label={s+' · '+edges[i]+'%'} value={edges[i]} onChange={v=>setEdges(edges.map((n,j)=>j===i?+v:n))}/>)}
        <div className="ct-actions"><button className="tool-btn" onClick={()=>setEdges(zones[platform])}>{t('Сбросить поля','Reset margins')}</button>
          {image&&<button className="tool-btn" onClick={()=>setImage(null)}>{t('Убрать кадр','Remove frame')}</button>}</div>
      </div>
    </div>
    <p className="ct-note">{t('Красным отмечено возможное перекрытие. Поля примерные и зависят от устройства и описания видео. Кадр обрезается по центру до 9∶16.','Red marks possible overlap. Margins vary by device and caption length. The frame is centre-cropped to 9∶16.')}</p>
    <div className="ct-actions">
      <Action name="png" t={t} run={()=>save(true)}>{t('Прозрачная сетка','Transparent guide')} · PNG</Action>
      {image&&<Action name="review" t={t} secondary run={()=>save(false)}>{t('Кадр с сеткой','Frame with guide')} · PNG</Action>}
    </div>
  </Panel>;
}
