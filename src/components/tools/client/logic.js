export const pad = n => String(n).padStart(2,'0');
export function seconds(value){
  const v=String(value).trim();
  if(!/^(?:\d{1,4}:)?\d{1,4}:[0-5]\d$/.test(v))return null;
  const parts=v.split(':').map(Number);
  if(parts.length===3&&parts[1]>59)return null;
  return parts.reduce((s,n)=>60*s+n,0);
}
export function hhmmss(n){
  return (n>=3600?pad(Math.floor(n/3600))+':':'')+pad(Math.floor(n/60)%60)+':'+pad(n%60);
}
export function chapterPlan(input,total,t){
  const entries=[],issues=[];
  const duration=seconds(total);
  const rows=input.split(/\r?\n/);
  if(total.trim()&&(!duration||duration<=0))issues.push(t('Уточните длительность ролика.','Check the video duration.'));
  rows.forEach((s,i)=>{
    const line=s.trim();if(!line)return;
    const match=/^\[?([\d:]+)\]?\s*(?:[-–—•|]\s*|\s+)(.+)$/.exec(line);
    const start=seconds(match?.[1]);
    if(start===null||!match?.[2].trim())issues.push(t('Ошибка в строке ','Check line ')+(i+1));
    else entries.push({start,title:match[2].trim(),line:i+1});
  });
  if(entries.length<3)issues.push(t('Нужно хотя бы три главы.','Use at least three chapters.'));
  if(entries[0]?.start!==0&&entries.length)issues.push(t('Начните с 00:00.','Start at 00:00.'));
  entries.forEach((a,i)=>{
    const next=entries[i+1]?.start??duration;
    if(next===null)return;
    a.length=next-a.start;
    const label=t('Строка ','Line ')+a.line+' · ';
    if(a.length<=0)issues.push(label+t('проверьте порядок и повторы отметок или длительность видео','check order, duplicates or video duration'));
    else if(a.length<10)issues.push(label+t('глава короче 10 секунд','chapter under 10 seconds'));
  });
  return {entries,issues,text:entries.map(e=>hhmmss(e.start)+' '+e.title).join('\n')};
}

export function printInfo(px,py,width,height,bleed,target){
  const w=width*10+2*bleed,h=height*10+2*bleed;
  const ppi=Math.min(px*25.4/w,py*25.4/h);
  const useW=w*ppi/25.4, useH=h*ppi/25.4;
  return {w,h,ppi,loss:Math.max(0,100-100*(useW/px)*(useH/py)),useW,useH,
    needW:Math.ceil(w*target/25.4-1e-8),needH:Math.ceil(h*target/25.4-1e-8)};
}
export function budget(pricing,count,versions,style,limit){
  const rate=Number(pricing.thumbnailSegments[style].price.replace(/\D/g,''));
  const volume=count*versions,total=volume*rate;
  const idx=style===0?0:volume<=4?1:volume<=8?2:3;
  const plan=pricing.monthly[idx];
  const packageSize=Number(plan.ruDescription.split(' ')[0]);
  return {rate,total,volume,plan,packageSize,difference:limit>0?limit-total:null};
}

export function utmLink(base,tags){
  let url;
  try {url=new URL(base.trim());}catch{return ''}
  if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password)return '';
  for(const key of ['source','medium','campaign','content','term']){
    const value=tags[key]?.trim();
    if(value)url.searchParams.set('utm_'+key,value);
    else url.searchParams.delete('utm_'+key);
  }
  return url.href;
}
