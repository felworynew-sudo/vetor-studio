// Run after npm run build with node scripts/test-client-pages.cjs [path-to-dist].
// Browser requests are served from disk. Set PLAYWRIGHT_EXECUTABLE for a custom Chromium binary.
const root=require('node:path').resolve(__dirname,'..')+'/';
const {chromium}=require(root+'node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'vetor-client-'));
console.log('Test files:',out);
const dist=path.resolve(process.argv[2]||path.join(root,'dist'));
assert(fs.existsSync(path.join(dist,'index.html')),'Build the site first.');
const site='https://vetor-studio.ru';

const data=require(root+'src/data/toolsData.json').tools;
const log=(...args)=>console.log(new Date().toISOString().slice(11,19),...args);
const errors=[];
const save=(name,text)=>fs.writeFileSync(path.join(out,name),text);
async function run(){
 const browser=await chromium.launch({executablePath:[process.env.PLAYWRIGHT_EXECUTABLE,chromium.executablePath(),'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(x=>x&&fs.existsSync(x)),headless:true,timeout:180000,args:['--disable-background-networking','--mute-audio','--no-default-browser-check','--disable-extensions','--renderer-process-limit=3','--disable-gpu']});
 try{
 const ctx=await browser.newContext({locale:'ru-RU',viewport:{width:1366,height:960},acceptDownloads:true});
 const allowedTypes={'.woff2':'font/woff2','.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html;charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml'};
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=decodeURIComponent(u.pathname);
  if(!['GET','HEAD'].includes(r.request().method()))return r.abort();
  if(u.origin!==site||/\/api\/|\.mp3$|\.ogg$|\.mp4$|\/music\/|\/radio\//.test(p))return r.abort();

  if(p.includes('..')||p.includes('\\'))return r.abort();
  let src=path.join(dist,p);
  if(!path.extname(p))src=path.join(dist,'index.html');
  if(!fs.existsSync(src))src=path.join(root,'public',p);
  if(!fs.existsSync(src)||!fs.statSync(src).isFile()){if(p.endsWith('.js')||p.endsWith('.css'))log('Missing',p);return r.fulfill({status:404,body:''})}
  return r.fulfill({path:src,contentType:allowedTypes[path.extname(src)]||'application/octet-stream'}).catch(()=>{});
 });
 let page=await ctx.newPage();page.setDefaultTimeout(23000);
 page.on('pageerror',err=>{errors.push(err.message.slice(0,200));log('JS',err.message.slice(0,130))});
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load|net::|CORS|devtools|favicon|resource|Third-party/.test(m.text()))log('CONSOLE',m.text().slice(0,176))});
 await page.addInitScript(()=>{HTMLMediaElement.prototype.play=async()=>{}; if(self===top)window.localStorage.setItem('verstak-sb-open','1')});
 const visit=async url=>{log('visit',url);await page.goto(site+url,{waitUntil:'domcontentloaded',timeout:150000});};
 const open=async slug=>{
   const node=page.locator('a.tools-side-item[href="/tools/'+slug+'"]').first();
   if(await node.count())await node.evaluate(n=>n.click());
   else await visit('/tools/'+slug);
   await page.waitForFunction(s=>{const el=document.querySelector('[data-tool="'+s+'"]'); return el&&!el.querySelector('.tool-loading')&&el.querySelector('#tool-guide')},slug,{timeout:85000});
 };
 const shot=async n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled',timeout:110000});
 const download=async(button,n)=>{const wait=page.waitForEvent('download',{timeout:45000});await button.click();let d=await wait;const file=path.join(out,n||d.suggestedFilename());await d.saveAs(file);log('download',d.suggestedFilename(),fs.statSync(file).size);return file};
 const size=async w=>page.setViewportSize({width:w,height:w===390?844:960});
 const snapshot=async()=>page.evaluate(()=>{
   let el=document.querySelector('[data-tool]'),name=el?.dataset.tool;
   const bad=[...el.querySelectorAll('*')].filter(n=>{let b=n.getBoundingClientRect();return b.width>0&&b.x>=0&&b.right>innerWidth+3&&getComputedStyle(n).visibility!=='hidden'&&n.tagName!=='OPTION'}).map(n=>n.tagName+'.'+n.className).slice(0,5);
   return {name,width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,bad,h1:document.querySelectorAll('h1').length,controls:el.querySelectorAll('button,input,textarea,select,iframe,canvas').length,offer:el.querySelector('.vt-offer a')?.getAttribute('href')?.split('?')[0],help:el.querySelectorAll('.tool-howto li').length,faq:el.querySelectorAll('.tool-faq details').length,related:el.querySelectorAll('.tool-related a').length,canonical:document.querySelector('[rel=canonical]')?.href,error:!!el.querySelector('[role=alert]')};
 });
 let tests=[],failed=0;
 const attempt=async(name,fn)=>{try{await fn();log('PASS',name);tests.push({name,pass:true})}catch(e){let error=e.message.slice(0,320);log('FAIL',name,error);tests.push({name,pass:false,error});failed++;await shot('issue-'+name).catch(()=>{})}save('checks.json',JSON.stringify(tests,null,1))};
 await visit('/tools?group=clients');
 await page.waitForSelector('.tool-card',{timeout:120000});

 const sharp=require(root+'node_modules/sharp');
 const {PDFDocument}=require(root+'node_modules/pdf-lib');
 const {unzipSync}=require(root+'node_modules/fflate');
 const fixture=path.join(out,'clients-sample.png');
 const pixelData=Buffer.alloc(3360*1500*3);
 for(let y=0;y<1500;y++)for(let x=0;x<3360;x++){
   const off=3*(3360*y+x);pixelData[off]=Math.floor(x/14);pixelData[off+1]=Math.floor(y/6);pixelData[off+2]=230;
 }
 await sharp(pixelData,{raw:{width:3360,height:1500,channels:3}}).png().toFile(fixture);
 const panel=page.locator('.ct-panel').first(),btn=name=>panel.locator('[data-action="'+name+'"]');
 const choose=text=>panel.getByRole('button',{name:text,exact:true}).click();
 const send=async (v=fixture)=>panel.locator('input[type=file]').setInputFiles(v);
 const number=(idx,v)=>panel.locator('input[type=number]').nth(idx).fill(String(v));
 const file=async(name,n)=>download(btn(name),n);
 const png=async f=>{const img=sharp(f);const {width,height}=await img.metadata();return [width,height]};
 const pdf=async f=>PDFDocument.load(fs.readFileSync(f));
 const textRead=f=>fs.readFileSync(f,'utf8');
 const has=async text=>{assert((await panel.textContent()).includes(text),text)};
 const waitFor=s=>panel.locator(s).first().waitFor({state:'visible'});
 const cards=page.locator('.tool-card');
 const itemList=data.filter(t=>t.categoryId==='clients'||t.category==='clients').map(t=>t.slug);
 const results=[];
 assert.equal(itemList.length,10);
 await attempt('catalog',async()=>{
   log('total cards',await cards.count());
   assert.equal(await cards.count(),10);
   assert.equal(await page.locator('.vt-targets [aria-pressed=true]').count(),1);
   await page.locator('.vt-targets button').first().click();assert((await cards.count())>90);
   await page.locator('.vt-targets button').last().click();assert.equal(await cards.count(),10);
   assert((await page.locator('h1').first().innerText()).includes('клиентов'));
   await page.locator('.tools-side-all').evaluate(el=>el.click());
   assert((await cards.count())>90);assert(!page.url().includes('group='));
   await page.locator('.vt-targets button').last().click();assert.equal(await cards.count(),10);
   await shot('catalog');
 });
 const checks={
 'thumbnail-test':async()=>{
   await panel.locator('.ct-upload').evaluate(async el=>{
     const cvs=document.createElement('canvas');cvs.width=640;cvs.height=360;
     const dt=new DataTransfer();
     dt.items.add(new File([await new Promise(r=>cvs.toBlob(r))],'dropped.png',{type:'image/png'}));
     for(const name of ['dragenter','dragover','drop'])el.dispatchEvent(new DragEvent(name,{bubbles:true,cancelable:true,dataTransfer:dt}));
   });
   await page.waitForFunction(()=>document.querySelector('[data-action=png]')?.disabled===false);
   assert.equal(await page.locator('.tools-studio.is-dragging').count(),0);
   await send([fixture,root+'public/tools/blocks/thumbnail-test.png']);
   await page.waitForFunction(()=>document.querySelectorAll('.ct-panel canvas').length===2);
   await page.waitForFunction(()=>document.querySelector('[data-action=png]')?.disabled===false);
   await choose('Светлая');await choose('Телефон');
   assert.deepEqual(await png(await file('png','variants.png')),[1056,1692]);
   await choose('Компьютер');assert.equal(await panel.locator('canvas').count(),2);
 },
 'shorts-safe-zones':async()=>{
   await choose('TikTok');await send();await waitFor('[data-action=review]');
   const guide=await file('png','guide.png');assert.deepEqual(await png(guide),[1080,1920]);
   const pixels=await sharp(guide).ensureAlpha().raw().toBuffer();
   assert.equal(pixels[(960*1080+540)*4+3],0);assert.ok(pixels[3]>0);
   const preview=await file('review','guided.png');assert.deepEqual(await png(preview),[1080,1920]);
   assert.equal((await sharp(preview).ensureAlpha().raw().toBuffer())[3],255);
 },
 'print-check':async()=>{
   await send();await choose('A4');await number(2,3);await waitFor('[data-action=pdf]');
   const doc=await pdf(await file('pdf','check-print.pdf'));
   const sheet=doc.getPage(0),toMm=pt=>Math.round(pt*25.4/72*10)/10;
   assert.deepEqual([toMm(sheet.getWidth()),toMm(sheet.getHeight())],[216,303]);
   const box=sheet.getTrimBox();
   assert.deepEqual([box.x,box.y,box.width,box.height].map(toMm),[3,3,210,297]);
 },
 'thumbnail-budget':async()=>{
   await choose('Стандартное');assert((await panel.textContent()).replace(/\s/g,'').includes('7600₽'));
   await choose('CTR');await number(0,8);await number(2,20000);
   await has('Сверх бюджета');
   const href=await panel.locator('a.ct-link').getAttribute('href');
   assert.equal(new URL(href).hostname,'t.me');
   const txt=textRead(await file('txt','estimate.txt'));
   assert(txt.replace(/\s/g,'').includes('25600₽'));assert.equal(txt,new URL(href).searchParams.get('text'));
 },
 'design-brief':async()=>{
   assert(await btn('pdf').isDisabled());await choose('Логотип');
   await panel.locator('input').first().fill('Демо');
   await panel.locator('textarea').first().fill('Студия нового дизайна');
   const txt=textRead(await file('txt','brief.txt'));
   assert(txt.includes('Логотип')&&txt.includes('Студия нового дизайна'));
   await panel.locator('textarea').last().fill(('Заметка о проекте\n').repeat(34));
   assert((await pdf(await file('pdf','check-brief.pdf'))).getPageCount()>=2);
 },
 'youtube-chapters':async()=>{
   await choose('Загрузить пример');assert(await btn('txt').isEnabled());
   await panel.locator('textarea').first().fill('0:40 Итог\n0:00 Начало\n00:20 Процесс');
   assert(await btn('txt').isDisabled());await choose('По порядку времени');
   assert.equal(textRead(await file('txt','chapters.txt')),'00:00 Начало\n00:20 Процесс\n00:40 Итог');
 },
 'subtitle-converter':async()=>{
   await send({name:'hello.srt',mimeType:'text/plain',buffer:Buffer.from('1\r\n00:00:01,100 --> 00:00:03,150\r\nПример\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nВторая')});
   await waitFor('[data-action=vtt]');await number(0,-1200);await waitFor('[role=alert]');
   await number(0,500);const vtt=textRead(await file('vtt','captions.vtt'));assert.ok(vtt.startsWith('WEBVTT')&&vtt.includes('00:00:01.600'));
   await choose('SBV');assert(textRead(await file('sbv','captions.sbv')).includes('Вторая'));
 },
 'utm-builder':async()=>{
   await panel.locator('input[type=url]').fill('https://example.com/a?lang=ru#top');
   await choose('Telegram');await panel.locator('input[placeholder=summer-sale]').fill('Скидка весна');
   const txt=textRead(await file('txt','campaign.txt'));
   assert.equal(txt,'https://example.com/a?lang=ru&utm_source=telegram&utm_medium=social&utm_campaign=skidka-vesna#top');
   const [w,h]=await png(await file('png','qr10.png'));assert(w>=640&&w===h);
   const bmp=await sharp(path.join(out,'qr10.png')).ensureAlpha().raw().toBuffer();
   assert.equal(require(root+'node_modules/jsqr')(new Uint8ClampedArray(bmp),w,h).data,txt);
 },
 'carousel-splitter':async()=>{
   await send();await waitFor('[data-action=zip]');
   const files=unzipSync(fs.readFileSync(await file('zip','check-carousel.zip')));
   assert.deepEqual(Object.keys(files),['slide-01.png','slide-02.png','slide-03.png']);
   let prev;
   for(const a of Object.values(files)){
     const buffer=Buffer.from(a);assert.deepEqual(await png(buffer),[1080,1350]);
     const pixels=await sharp(buffer).ensureAlpha().raw().toBuffer();
     if(prev!=null)assert(Math.abs(prev-pixels[0])<2);
     prev=pixels[(1080-1)*4];
   }
 },
 'design-feedback':async()=>{
   await send();await waitFor('canvas');
   await panel.locator('canvas').click({position:{x:110,y:58}});
   assert(await btn('pdf').isDisabled());await choose('Метка в центре');
   await panel.locator('textarea').nth(1).fill('Поменять цвет фона');
   const dismissed=new Promise(resolve=>page.once('dialog',async d=>{await d.dismiss();resolve(true)}));
   await send();assert(await Promise.race([dismissed,new Promise(r=>setTimeout(()=>r(false),8000))]));
   assert.equal(await panel.locator('.ct-dot').count(),2);
   await panel.locator('.ct-delete').first().click();
   assert.equal(await panel.locator('.ct-dot').innerText(),'1');
   assert.equal(textRead(await file('txt','feedback.txt')),'1. Поменять цвет фона');
   assert.equal((await pdf(await file('pdf','check-feedback.pdf'))).getPageCount(),1);
   assert.deepEqual(await png(await file('png','feedback.png')),[2400,1071]);
 }
 };

 for(const slug of itemList){

   await attempt(slug,async()=>{
     await size(1366);await open(slug);await panel.waitFor({state:'visible'});
     await checks[slug]();
     const screens=[];
     for(let w of [1366,390]){
      await size(w);await panel.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
      const info=await snapshot();screens.push(info);results.push(info);
      log('layout',info.name,w,info.h1,info.overflow,info.bad.join(','));
      await shot(slug+'-'+w);
     }
     save('layouts.json',JSON.stringify(results,null,1));
     for(const info of screens){
       assert.equal(info.name,slug);assert.equal(info.h1,1);assert.equal(info.overflow,0);
       assert.equal(info.canonical,site+'/tools/'+slug);
     }
   });
 }
 await attempt('english',async()=>{
   await size(1366);await visit('/en/tools?group=clients');await page.waitForSelector('.tool-card');assert.equal(await cards.count(),10);
   for(const slug of itemList){
     const n=page.locator('a.tools-side-item[href="/en/tools/'+slug+'"]').first();
     if(await n.count())await n.evaluate(n=>n.click());else await visit('/en/tools/'+slug);
     await page.locator('[data-tool="'+slug+'"] .ct-panel').waitFor();
     assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),site+'/en/tools/'+slug);
     const body=await panel.innerText();assert(!/[а-яё]{3}/i.test(body),body.slice(0,200));
   }
 });
 log('RESULT',tests.length,failed,'js-errors',errors.length);
 if(failed||errors.length)process.exitCode=1;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
