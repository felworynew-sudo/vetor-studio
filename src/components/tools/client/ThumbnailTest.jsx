import { useState } from 'react';
import { Panel,Field,Choice,Action,Canvas,Images,drawCover,canvasOf,savePNG,phrase } from './StudioKit';

function mock(ctx,index,text) {
  const bg=ctx.createLinearGradient(0,0,320,180);
  bg.addColorStop(0,index?'#422f79':'#d7e78f');bg.addColorStop(1,index?'#825be6':'#6dcfb5');
  ctx.fillStyle=bg;ctx.fillRect(0,0,320,180);
  ctx.fillStyle=index?'#d3ee6f':'#161e2e';
  ctx.beginPath();ctx.arc(index?36:266,60,54,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=index?'#35245c':'#d7e78f';
  ctx.beginPath();const x=index?36:266;
  ctx.moveTo(x-12,42);ctx.lineTo(x+20,60);ctx.lineTo(x-12,78);ctx.fill();
  ctx.fillStyle=index?'white':'#162434';ctx.font='900 43px Arial';
  ctx.fillText(text,index?77:14,133,index?223:260);
}

function card(ctx,img,index,title,channel,duration,light,t) {
  ctx.save();
  ctx.fillStyle=light?'#fff':'#0f0f0f';ctx.fillRect(0,0,320,260);
  ctx.save();
  ctx.beginPath();ctx.roundRect(0,0,320,180,10);ctx.clip();
  if(img)drawCover(ctx,img,0,0,320,180);
  else mock(ctx,index,t('ПРЕВЬЮ','COVER'));
  if(duration.trim()){
    ctx.font='bold 12px Arial';
    const width=Math.min(108,ctx.measureText(duration).width+10);
    ctx.fillStyle='#000d';ctx.beginPath();ctx.roundRect(314-width,155,width,20,4);ctx.fill();
    ctx.fillStyle='white';ctx.fillText(duration,319-width,169,width-10);
  }
  ctx.restore();
  ctx.fillStyle=['#a2e8ce','#b2a1ff','#ffbe79','#88cdfd'][index];
  ctx.beginPath();ctx.arc(18,209,16,0,Math.PI*2);ctx.fill();ctx.fillStyle='#161625';
  ctx.font='bold 16px Arial';ctx.fillText('ABCD'[index],12,215);
  ctx.fillStyle=light?'#151515':'#fff';ctx.font='bold 15px Arial';
  let first='',rest=title.trim();
  while(rest&&ctx.measureText(first+rest[0]).width<=257){first+=rest[0];rest=rest.slice(1)}
  if(rest&&first.lastIndexOf(' ')>14){rest=first.slice(first.lastIndexOf(' ')+1)+rest;first=first.slice(0,first.lastIndexOf(' '))}
  ctx.fillText(first,45,204);
  const clip=ctx.measureText(rest).width>257;
  if(clip)while(ctx.measureText(rest+'…').width>257)rest=rest.slice(0,-1);
  ctx.fillText(rest+(clip?'…':''),45,223);
  ctx.font='13px Arial';ctx.fillStyle=light?'#606060':'#aaa';ctx.fillText(channel,45,rest?245:226,252);
  ctx.restore();
}

export default function ThumbnailTest({language}){
  const t=phrase(language);
  const [images,setImages]=useState([]),[title,setTitle]=useState(t('Как сделать обложку для канала','How to design your channel cover'));
  const [duration,setDuration]=useState('12:45'),[channel,setChannel]=useState('Vetor Studio');
  const [cols,setCols]=useState(()=>window.matchMedia('(max-width: 640px)').matches?1:2),[light,setLight]=useState(false);
  const list=images.length?images:[null,null],bg=light?'white':'#0f0f0f';
  const draw=(ctx,img,i)=>card(ctx,img,i,title,channel,duration,light,t);
  const exportSheet=()=>{
    const c=canvasOf((336*Math.min(list.length,cols)+16)*3,(274*Math.ceil(list.length/cols)+16)*3),ctx=c.getContext('2d');
    ctx.scale(3,3);ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);
    list.forEach((img,i)=>{ctx.save();ctx.translate(16+i%cols*336,16+Math.floor(i/cols)*274);draw(ctx,img,i);ctx.restore()});
    return savePNG(c,'thumbnail-variants');
  };
  return <Panel>
    <Images t={t} multiple limit={4} label={t('Выберите до четырёх обложек вместе','Select up to four covers together')} onRead={setImages}/>
    <div className="ct-row">
      <Choice label={t('Лента','Feed')} options={[[2,t('Компьютер','Desktop')],[1,t('Телефон','Mobile')]]} value={cols} onChange={setCols}/>
      <Choice label={t('Тема','Theme')} options={[[false,t('Тёмная','Dark')],[true,t('Светлая','Light')]]} value={light} onChange={setLight}/>
    </div>
    <Field label={t('Название видео','Video title')} value={title} onChange={setTitle} maxLength={100}/>
    <div className="ct-cols"><Field label={t('Название канала','Channel name')} value={channel} onChange={setChannel} maxLength={70}/>
      <Field label={t('Время на плашке','Duration badge')} value={duration} onChange={setDuration} maxLength={10}/></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat('+Math.min(cols,list.length)+', minmax(0, 1fr))',gap:12,background:bg,padding:12,width:'100%',maxWidth:cols===1?374:760,justifySelf:'center',boxSizing:'border-box',borderRadius:7}}>
      {list.map((img,i)=><Canvas key={i} w={640} h={520} label={t('Обложка ','Cover ')+'ABCD'[i]} style={{width:'100%'}} draw={ctx=>{ctx.scale(2,2);draw(ctx,img,i)}}/>)}
    </div>
    <p className="ct-note">{!images.length&&t('Пока показаны примеры. ','Showing examples. ')}{t('Кадр обрезается по центру до 16∶9. Сравните читаемость и положение таймера. Макет не измеряет CTR.','Centre crop to 16∶9. Compare readability and timer placement. This mockup cannot measure CTR.')}</p>
    <div className="ct-actions"><Action name="png" t={t} run={exportSheet} disabled={!images.length}>{t('Скачать сравнение','Download comparison')} · PNG</Action></div>
  </Panel>;
}
