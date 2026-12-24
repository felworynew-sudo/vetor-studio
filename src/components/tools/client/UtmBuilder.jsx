import { useState,useMemo } from 'react';
import qrCode from 'qrcode-generator';
import slugify from './lib/slugify';
import { Panel,Field,Choice,Action,TextActions,Canvas,canvasOf,savePNG,phrase } from './StudioKit';
import { utmLink } from './logic';

function makeQr(text){
  if(!text||text.length>2200)return null;
  try {
    const qr=qrCode(0,'M');
    qr.addData(text,'Byte');qr.make();
    const n=qr.getModuleCount(),unit=Math.max(5,Math.ceil(640/(n+8))),size=(n+8)*unit;
    const c=canvasOf(size,size),ctx=c.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,size,size);ctx.fillStyle='black';
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*unit,(i+4)*unit,unit,unit);
    return c;
  }catch{return null}
}
export default function UtmBuilder({language}){
  const t=phrase(language);
  const [base,setBase]=useState(''),[tags,setTags]=useState({source:'youtube',medium:'video',campaign:'',content:'',term:''});
  const [latin,setLatin]=useState(true);
  const update=(k,v)=>setTags(prev=>({...prev,[k]:v}));
  const params=Object.fromEntries(Object.entries(tags).map(([k,v])=>[k,latin?slugify(v.trim(),{lower:true,strict:true}):v.trim()]));
  const valid=['source','medium','campaign'].every(k=>params[k]);
  const url=utmLink(base,params),link=valid?url:'';
  const qr=useMemo(()=>makeQr(link),[link]);
  const presets={youtube:'video',telegram:'social',vk:'social',email:'email'};
  return <Panel>
    <Field type="url" value={base} onChange={setBase} maxLength={8192} label={t('Куда ведёт ссылка','Destination URL')} placeholder="https://example.com/product?id=4" hint={t('Заменим пять основных UTM-меток. Остальные параметры и якорь сохранятся.','Replaces the five standard UTM tags. Other parameters and the fragment stay intact.')}/>
    <Choice label={t('Источник','Source')} value={presets[tags.source]===tags.medium?tags.source:''} onChange={k=>setTags({...tags,source:k,medium:presets[k]})} options={[['youtube','YouTube'],['telegram','Telegram'],['vk','VK'],['email','Email']]}/>
    <div className="ct-cols">{[
      ['source',t('Источник','Source'),'youtube'],['medium',t('Канал','Medium'),'video'],['campaign',t('Кампания','Campaign'),'summer-sale'],
      ['content',t('Вариант','Content'),'cover-b'],['term',t('Ключевое слово','Term'),'design']
    ].map(([k,label,example],i)=><Field key={k} label={label+(i<3?' *':'')} value={tags[k]} onChange={v=>update(k,v)} maxLength={300} placeholder={example} hint={'utm_'+k}/>)}</div>
    <label className="ct-check"><input type="checkbox" checked={latin} onChange={e=>setLatin(e.target.checked)}/>{t('Преобразовать метки в латиницу и нижний регистр','Convert tags to lowercase Latin slugs')}</label>
    {link?<div className="ct-pair ct-card"><div className="ct-stack">
      <strong className="ct-swatch">{t('Готовая ссылка','Tagged URL')}</strong><p className="ct-code">{link}</p>
      <TextActions t={t} text={link} name="campaign"/>
    </div>{qr?<div className="ct-stack" style={{justifyItems:'center'}}>
      <Canvas w={qr.width} h={qr.height} draw={ctx=>ctx.drawImage(qr,0,0)} label="QR" style={{width:240}}/>
      <Action t={t} name="png" run={()=>savePNG(qr,'campaign-qr')}>↓ QR · PNG</Action>
    </div>:<p className="ct-warning">{t('Ссылка слишком длинная для QR. Сократите параметры.','Too long for a QR code. Shorten the parameters.')}</p>}</div>
    :<p className={base&&!url?'ct-warning':'ct-note'}>{base&&!url?t('Нужен адрес с https:// или http:// без логина и пароля.','Enter an https:// or http:// URL without credentials.'):t('Введите адрес и заполните три обязательные метки со звёздочкой.','Enter a URL and fill in the three starred tags.')}</p>}
  </Panel>;
}
