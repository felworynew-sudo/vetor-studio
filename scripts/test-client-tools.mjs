// Run from the repository root with node scripts/test-client-tools.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { budget,chapterPlan,seconds,hhmmss,printInfo,utmLink } from '../src/components/tools/client/logic.js';
import { captions } from '../src/components/tools/client/captions.js';
import slugify from '../src/components/tools/client/lib/slugify.js';
const t=(_,en)=>en;
const pricing=JSON.parse(fs.readFileSync(new URL('../src/data/pricing.json',import.meta.url)));
for(const [count,style,total] of [[4,0,7600],[4,1,12800],[8,1,25600],[12,1,38400]]){
  const quote=budget(pricing,count,1,style,total-200);
  assert.equal(quote.total,total);
  assert.equal(quote.packageSize,count);
  assert.equal(quote.difference,-200);
}
assert.equal(budget(pricing,4,2,1,0).total,25600);
const size=printInfo(2400,3000,20.32,25.4,0,300);
assert.equal(Math.round(size.ppi),300);
assert.equal(size.needW,2400);
assert.equal(size.needH,3000);
assert.ok(size.loss<1e-8);
const full=printInfo(2000,2000,10,15,3,300);
assert.equal(full.w,106);
assert.equal(full.h,156);
assert.equal(Math.round(full.loss),32);
assert.equal(seconds('1:02:03'),3723);
assert.equal(hhmmss(3723),'01:02:03');
assert.equal(seconds('0:60'),null);
assert.deepEqual(chapterPlan('[00:00] Start\n00:10 — Demo\n0:20 End','00:30',t).issues,[]);
for(const raw of ['00:00 A\n00:15 B','00:01 A\n00:14 B\n00:24 C','00:00 A\n00:20 B\n00:20 C','00:00 A\n00:11 B\n00:19 C','00:00 A\n00:14 B\n00:26 C']){
  assert.ok(chapterPlan(raw,'00:30',t).issues.length>0,raw);
}
const tags={campaign:slugify('Скидка весна',{strict:true,lower:true}),medium:'video',source:'youtube'};
assert.equal(utmLink('ftp://test.test',tags),'');
assert.equal(utmLink('https://user@example.com',tags),'');
const u=new URL(utmLink('https://example.com/a?lang=ru&utm_source=old&utm_content=1#title',tags));
assert.equal(u.hash,'#title');
assert.equal(u.searchParams.get('lang'),'ru');
assert.deepEqual(u.searchParams.getAll('utm_source'),['youtube']);
assert.equal(u.searchParams.get('utm_campaign'),'skidka-vesna');
assert.equal(u.searchParams.get('utm_content'),null);
const sample='\uFEFFWEBVTT\r\n\r\ncue 1\r\n00:01.5 --> 00:03.125 align:start\r\n<b>Привет</b>\r\nМир\r\n\r\n00:00:04.000 --> 00:00:10.000\r\nВторая';
for(const fmt of ['srt','vtt','sbv']){
  const out=captions(sample,500,fmt,t);
  assert.equal(out.count,2);
  assert.match(out.text,/00:00:02[.,]000/);
  const reverse=captions(out.text,-500,'srt',t);
  assert.equal(reverse.count,2);
  assert.match(reverse.text,/00:00:01,500 --> 00:00:03,125/);
  assert.equal(captions(reverse.text,0,'txt',t).text,'Привет\nМир\nВторая');
}
assert.ok(captions(sample,-1501,'sbv',t).error);
assert.ok(captions(sample+'\n\nbad block',0,'vtt',t).error);
assert.ok(captions('00:02.000 --> 00:01.500\ninvalid',0,'srt',t).error);
const items=JSON.parse(fs.readFileSync(new URL('../src/data/toolsData.json',import.meta.url))).tools;
assert.equal(new Set(items.map(item=>item.slug)).size,items.length);
console.log('PASS client tools calculations, chapters, UTM, caption round trips, unique routes');
