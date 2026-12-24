import { useState } from 'react';
import { Panel,NumberField,Alignment,Choice,Action,Canvas,Images,drawCover,canvasOf,canvasBlob,phrase } from './StudioKit';
import { downloadBlob } from '../../../utils/wav';

export default function CarouselSplitter({language}){
  const t=phrase(language);
  const [img,setImg]=useState(null),[count,setCount]=useState(3),[aspect,setAspect]=useState(1.25),[width,setWidth]=useState(1080);
  const [x,setX]=useState(50),[y,setY]=useState(50);
  const height=Math.round(width*aspect),full=count*width;
  const scale=img?Math.min(img.naturalWidth/full,img.naturalHeight/height):1;
  const render=(ctx,i)=>drawCover(ctx,img,-i*160,0,160*count,Math.round(160*aspect),x,y);
  async function save(){
    const {zipSync}=await import('fflate');
    const source=canvasOf(full,height);
    const ctx=source.getContext('2d');
    ctx.imageSmoothingQuality='high';
    if(scale>1.02){
      const {default:pica}=await import('./lib/pica');
      const factor=Math.min(scale,Math.sqrt(15800000/(full*height)),14000/full,8192/height);
      const crop=canvasOf(Math.round(full*factor),Math.round(height*factor));
      const g=crop.getContext('2d');g.imageSmoothingQuality='high';
      drawCover(g,img,0,0,crop.width,crop.height,x,y);
      try{await pica({features:['js']}).resize(crop,source,{filter:'lanczos3'})}
      catch{drawCover(ctx,img,0,0,full,height,x,y)}
      crop.width=1;
    }else drawCover(ctx,img,0,0,full,height,x,y);
    const files={},slide=canvasOf(width,height),out=slide.getContext('2d');
    for(let i=0;i<count;i++){
      out.clearRect(0,0,width,height);out.drawImage(source,i*width,0,width,height,0,0,width,height);
      files['slide-'+String(i+1).padStart(2,'0')+'.png']=new Uint8Array(await (await canvasBlob(slide)).arrayBuffer());
    }
    source.width=1;
    downloadBlob(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),'carousel-'+count+'.zip');
  }
  return <Panel>
    <Images t={t} onRead={v=>{setImg(v);setX(50);setY(50)}} label={t('Выберите панораму или общий макет','Choose a panorama or full layout')}/>
    <div className="ct-cols">
      <NumberField label={t('Количество слайдов · 2–10','Slides · 2–10')} min={2} max={10} value={count} onChange={setCount}/>
      <div className="ct-stack"><small>{t('Пропорции слайда','Slide ratio')}</small>
        <Choice label={t('Пропорции','Aspect ratio')} options={[[1,'1∶1'],[1.25,'4∶5'],[.75,'4∶3']]} value={aspect} onChange={setAspect}/></div>
      <div className="ct-stack"><small>{t('Ширина слайда','Slide width')}</small>
        <Choice label={t('Ширина','Width')} options={[[1080,'1080 px'],[720,'720 px']]} value={width} onChange={setWidth}/></div>
    </div>
    <div className="ct-focus">{t('Размер общего макета','Full layout')} · <strong>{full} × {height} px</strong> → {count} × ({width} × {height} px)</div>
    {img&&<>
      <div className="ct-carousel">{Array.from({length:count},(_,i)=><div key={i}>
        <Canvas w={160} h={Math.round(160*aspect)} label={'#'+(i+1)} draw={ctx=>render(ctx,i)}/><small>{i+1} / {count}</small>
      </div>)}</div>
      <p className={scale<1?'ct-warning':'ct-note'}>{img.naturalWidth} × {img.naturalHeight} px · {scale<1?t('Изображение будет увеличено. Деталей может не хватить.','The image will be enlarged. It may look soft.'):t('Разрешения хватает.','Enough resolution.')}</p>
      <Alignment t={t} x={x} y={y} setX={setX} setY={setY}/>
      <div className="ct-actions"><Action name="zip" t={t} run={save}>{t('Скачать слайды','Download slides')} · ZIP</Action>
      <small>{t('PNG пронумерованы слева направо.','PNGs are numbered from left to right.')}</small></div>
    </>}
  </Panel>;
}
