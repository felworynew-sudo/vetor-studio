import { useState } from 'react';
import { Panel,NumberField,Alignment,Choice,Action,Canvas,Images,drawCover,canvasOf,canvasBlob,phrase } from './StudioKit';
import { printInfo } from './logic';
import { downloadBlob } from '../../../utils/wav';
const formats={'10 × 15':[10,15],'15 × 10':[15,10],'A5':[14.8,21],'A4':[21,29.7],'A3':[29.7,42]};
const pt=72/25.4;

export default function PrintCheck({language}){
  const t=phrase(language),[img,setImg]=useState(null);
  const [width,setWidth]=useState(10),[height,setHeight]=useState(15),[bleed,setBleed]=useState(0),[target,setTarget]=useState(300);
  const [x,setX]=useState(50),[y,setY]=useState(50);
  const info=printInfo(img?.naturalWidth||0,img?.naturalHeight||0,width,height,bleed,target);
  const {w,h,needW,needH,ppi,useW,useH,loss}=info;
  const scale=Math.min(1180/w,1080/h),cw=Math.round(w*scale),ch=Math.round(h*scale);
  const reduction=img?Math.min(1,Math.sqrt(15000000/(useW*useH)),8192/Math.max(useW,useH)):1;
  function paint(ctx){
    ctx.fillStyle='white';ctx.fillRect(0,0,cw,ch);drawCover(ctx,img,0,0,cw,ch,x,y);
    if(bleed){
      const offset=bleed*scale;
      ctx.strokeStyle='#13131e';ctx.lineWidth=4;ctx.strokeRect(offset,offset,cw-2*offset,ch-2*offset);
      ctx.strokeStyle='#d5fe84';ctx.lineWidth=2;ctx.setLineDash([12,10]);ctx.strokeRect(offset,offset,cw-2*offset,ch-2*offset);
    }
  }
  async function save(){
    const { PDFDocument }=await import('pdf-lib');
    const pdf=await PDFDocument.create();
    const c=canvasOf(Math.max(1,Math.round(useW*reduction)),Math.max(1,Math.round(useH*reduction))),ctx=c.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,(img.naturalWidth-useW)*x/100,(img.naturalHeight-useH)*y/100,useW,useH,0,0,c.width,c.height);
    const jpg=await pdf.embedJpg(await (await canvasBlob(c,'image/jpeg',.98)).arrayBuffer());
    const page=pdf.addPage([w*pt,h*pt]);
    page.drawImage(jpg,{x:0,y:0,width:w*pt,height:h*pt});
    if(bleed)page.setTrimBox(bleed*pt,bleed*pt,width*10*pt,height*10*pt);
    downloadBlob(new Blob([await pdf.save()],{type:'application/pdf'}),'print-'+width+'x'+height+'.pdf');
  }
  return <Panel>
    <Images t={t} onRead={v=>{setImg(v);setX(50);setY(50)}}/>
    <div className="ct-row">
      <Choice label={t('Размер, см','Size, cm')} options={Object.keys(formats).map(k=>[k,k])}
       value={Object.keys(formats).find(k=>formats[k][0]===width&&formats[k][1]===height)}
       onChange={k=>{setWidth(formats[k][0]);setHeight(formats[k][1])}}/>
      <button className="tool-btn" onClick={()=>{setWidth(height);setHeight(width)}}>⇄ {t('Повернуть лист','Rotate page')}</button>
    </div>
    <div className="ct-cols">
      <NumberField label={t('Ширина, см','Width, cm')} value={width} max={250} step={0.1} onChange={setWidth}/>
      <NumberField label={t('Высота, см','Height, cm')} value={height} max={250} step={0.1} onChange={setHeight}/>
      <NumberField label={t('Вылет с каждой стороны, мм','Bleed per side, mm')} value={bleed} min={0} max={20} step={0.5} onChange={setBleed}/>
      <NumberField label={t('Цель, ppi','Target ppi')} value={target} min={30} max={1200} onChange={setTarget}/>
    </div>
    <div className="ct-focus">{t('Для выбранной печати нужно','Required for this print')} <strong>{needW} × {needH} px</strong> · {t('лист PDF','PDF page')} {+w.toFixed(2)} × {+h.toFixed(2)} {t('мм','mm')}</div>
    {img&&<><div className="ct-pair">
      <Canvas className="ct-preview" w={cw} h={ch} draw={paint} label={t('Кадр для печати','Print crop')}/>
      <div className="ct-stack ct-card">
        <small>{t('Исходник','Source')} · {img.naturalWidth} × {img.naturalHeight} px</small>
        <strong className="ct-big">{Math.floor(ppi+1e-8)} ppi</strong>
        <p className={ppi+1e-8>=target?'ct-ok':'ct-warning'}>{ppi+1e-8>=target?t('Разрешения хватает.','Enough resolution.'):t('Мало пикселей. Уменьшите размер печати или выберите оригинал крупнее.','Low resolution. Reduce print size or use a larger source.')}</p>
        <p>{t('Обрезка по площади','Area cropped')} · {loss.toFixed(1)}%</p>
        {bleed>0&&<small>{t('Пунктир обозначает линию реза. В PDF он не попадёт.','The dashed trim line is hidden in the PDF.')}</small>}
        {reduction<1&&<p className="ct-warning">{t('В PDF уменьшим до','PDF will be scaled to')} ≈ {Math.floor(ppi*reduction)} ppi · {t('до 15 Мп и 8192 px по стороне','up to 15 MP and 8192 px per side')}</p>}
        <Action name="pdf" run={save} t={t}>{t('Скачать для печати','Download for print')} · PDF</Action>
        <small>{t('RGB, JPEG на белом фоне. Печатайте в масштабе 100%. Уточните требования типографии.','RGB, JPEG on white. Print at 100% scale. Check your printer’s requirements.')}</small>
      </div>
    </div><Alignment t={t} x={x} y={y} setX={setX} setY={setY}/></>}
  </Panel>;
}
