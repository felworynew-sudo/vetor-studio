import { useEffect, useRef, useState } from 'react';
import { withBase } from '../../utils/format';
import { downloadBlob } from '../../utils/wav';
import { readCards } from '../../utils/cardfile';
import { track } from '../../utils/track';

const base = withBase('/tools/cdr/');
const MAX = 32 * 1024 * 1024;
function openDrawing(bytes, workerRef) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(base + 'worker.js', { type: 'module' });
    function finish(error, xml) {
      clearTimeout(timer);
      worker.terminate();
      workerRef.current = null;
      if (error) reject(Error(error)); else resolve(xml);
    }
    const timer = setTimeout(() => finish('timeout'), 90000);
    workerRef.current = () => finish('cancel');
    worker.onerror = () => finish('unsupported');
    worker.onmessage = ({ data }) => finish(data.error, data.xml);
    worker.postMessage(bytes, [bytes]);
  });
}

function points(value) {
  const match = /^([\d.]+)\s*(mm|cm|in|pt|px)?$/i.exec(value?.trim() || '');
  if (!match) return 0;
  const scale = { mm: 72 / 25.4, cm: 72 / 2.54, pt: 1, px: 0.75, in: 72 };
  return Number(match[1]) * scale[match[2]?.toLowerCase() || 'px'];
}

async function cleanDrawing(xml) {
  const url = base + 'purify.js';
  const { default: purifier } = await import(/* @vite-ignore */ url);
  const clean = purifier.sanitize(xml.replace(/^<\?xml[^>]+>\s*/, ''), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['style','script','foreignObject','animate','animateMotion','animateTransform','set','a','use','feImage'],
    NAMESPACE: 'http://www.w3.org/2000/svg',
  });
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || !root.children.length) throw Error('unsupported');
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      const value = a.value.trim();
      if (a.localName === 'href' && !/^(?:#[\w.-]+|data:image\/(?:jpeg|png);base64,[a-z0-9+/=\s]+)$/i.test(value)) el.removeAttributeNode(a);
      else if (/^(on|src|base)/i.test(a.localName) || /[\\@]|\/\*|url\s*\(\s*(?!#[\w.-]+\))/i.test(value)) el.removeAttributeNode(a);
    }
  }
  const box = root.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const w = points(root.getAttribute('width')) || box?.[2] * 0.75;
  const h = points(root.getAttribute('height')) || box?.[3] * 0.75;
  if (!(w > 0 && h > 0 && w <= 14400 && h <= 14400)) throw Error('large');
  const svg = new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' });
  const src = URL.createObjectURL(svg);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(2, 4096 / Math.max(w, h), Math.sqrt(10000000 / (w * h)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, svg, w, h };
  } finally { URL.revokeObjectURL(src); }
}

function raster(canvas, jpeg = false) {
  const output = document.createElement('canvas');
  output.width = canvas.width;
  output.height = canvas.height;
  const ctx = output.getContext('2d');
  if (jpeg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, output.width, output.height); }
  ctx.drawImage(canvas, 0, 0);
  return new Promise((resolve,reject) => output.toBlob(b => b ? resolve(b) : reject(Error('export')), jpeg ? 'image/jpeg' : 'image/png', 0.95));
}

async function pdfFile(result) {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const addPage = async (canvas,w,h) => {
    const image = await pdf.embedPng(await (await raster(canvas)).arrayBuffer());
    pdf.addPage([w,h]).drawImage(image, { x: 0, y: 0, width:w, height:h });
  };
  if (result.cards) {
    if (result.cards.length > 100) throw Error('many');
    const page = document.createElement('canvas');
    page.width = 1190; page.height = 1684;
    const ctx = page.getContext('2d');
    for (const card of result.cards) {
      let y = 0;
      const start = () => {
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,page.width,page.height);
        ctx.fillStyle = '#171a2a'; ctx.font = 'bold 34px Arial';
        ctx.fillText(card.title, 64, 96, 1060); ctx.font = '26px Arial'; y = 164;
      };
      start();
      for (const line of card.text.split('\n')) {
        for (let i = 0; i < Math.max(1,line.length); i += 48) {
          if (y > 1610) { await addPage(page,595,842); start(); }
          ctx.fillText(line.slice(i,i+48), 64, y, 1060); y += 37;
        }
      }
      await addPage(page,595,842);
    }
  } else await addPage(result.canvas,result.w,result.h);
  return new Blob([await pdf.save()], { type:'application/pdf' });
}

export default function CdrConverter({ language }) {
  const t = (ru,en) => language === 'en' ? en : ru;
  const picker = useRef(null);
  const preview = useRef(null);
  const worker = useRef(null);
  const version = useRef(0);
  const [result,setResult] = useState(null);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [encoding,setEncoding] = useState('windows-1251');
  useEffect(() => () => { version.current++; worker.current?.(); }, []);
  useEffect(() => { if (result?.canvas) preview.current.replaceChildren(result.canvas); },[result]);
  const message = err => ({
    large: t('Документ слишком большой для браузера.','Document too large for this browser.'),
    object: t('CRD содержит рисунок или OLE-объект. Поддерживаются только текстовые карточки.','CRD contains a picture or OLE object. Only text cards are supported.'),
    many: t('До 100 карточек в PDF. Для больших картотек выберите TXT.','PDF supports up to 100 cards. Choose TXT for larger files.'),
    timeout: t('Обработка заняла больше 90 секунд.','Processing exceeded 90 seconds.'),
  }[err.message] || t('Не удалось прочитать файл. Проверьте формат или сохраните в более ранней версии CorelDRAW.','Could not read the file. Check the format or save an older CorelDRAW version.'));
  async function load(file, charset = encoding) {
    if (!file || busy) return;
    const token = ++version.current;
    setBusy(true); setResult(null); setStatus('');
    try {
      if (file.size > MAX) throw Error('large');
      const bytes = await file.arrayBuffer();
      if (token !== version.current) return;
      const sig = String.fromCharCode(...new Uint8Array(bytes, 0, 3));
      const data = ['MGC','RRG'].includes(sig)
        ? { cards: readCards(bytes,charset) }
        : await cleanDrawing(await openDrawing(bytes,worker));
      if (token === version.current) setResult({ ...data, file });
    } catch (e) { if (token === version.current) setStatus(message(e)); }
    finally { if (token === version.current) setBusy(false); }
  }
  async function save(format) {
    setBusy(true); setStatus('');
    try {
      const blob = format === 'pdf' ? await pdfFile(result) : format === 'svg' ? result.svg :
        format === 'txt' ? new Blob(['\uFEFF',result.cards.map(c => c.title + '\n' + c.text).join('\n\n')],{ type:'text/plain;charset=utf-8' }) :
          await raster(result.canvas,format === 'jpg');
      downloadBlob(blob, (result.file.name.replace(/\.[^.]+$/, '') || 'document') + '.' + format);
      track('tool_export', { tool: 'cdr-converter', format });
    } catch (err) { setStatus(err.message === 'many' ? message(err) : t('Ошибка экспорта. Проверьте свободную память.','Export failed. Check available memory.')); }
    finally { setBusy(false); }
  }
  return <div className="tool-panel">
    <p>{t('CDR · только первая страница. PDF растровый, до 144 dpi. Для печати сверьте шрифты, эффекты и цвета.','CDR · first page only. Raster PDF up to 144 dpi. Check fonts, effects and colors before printing.')}</p>
    <p>{t('CRD · текстовые картотеки Windows MGC и RRG, до 100 карточек в PDF или 1 000 в TXT.','CRD · Windows MGC and RRG text cards, up to 100 cards in PDF or 1,000 in TXT.')}</p>
    <button type="button" className="tool-dropzone" disabled={busy} onClick={() => picker.current.click()}
      onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); load(e.dataTransfer.files[0]); }}>
      <span className="tool-dropzone-title">{busy ? t('Обработка…','Processing…') : t('Выбрать или перетащить CDR / CRD','Select or drop CDR / CRD')}</span>
      <span className="tool-dropzone-hint">{t('До 32 МБ · обработка на устройстве','Up to 32 MB · processed locally')}</span>
    </button>
    <input type="file" ref={picker} accept=".cdr,.crd" hidden onChange={e => { load(e.target.files[0]); e.target.value = ''; }} />
    {status && <p role="alert">{status}</p>}
    {result && <>
      <strong style={{overflowWrap:'anywhere'}}>{result.file.name} · {result.cards ? result.cards.length : result.canvas.width + ' × ' + result.canvas.height + ' px'}</strong>
      {result.cards ? <>
        <label>{t('Кодировка','Encoding')} <select className="vt-select" disabled={busy} value={encoding} onChange={e => { setEncoding(e.target.value); load(result.file,e.target.value); }}>
          <option value="windows-1251">Windows-1251</option><option value="windows-1252">Windows-1252</option></select></label>
        <div style={{maxHeight:340,overflow:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{result.cards.map((c,i) => <p key={i}><b>{c.title}</b><br/>{c.text}</p>)}</div>
      </> : <div className="vt-drawing" ref={preview} />}
      <div className="tool-actions">{(result.cards ? ['pdf','txt'] : ['pdf','png','jpg','svg']).map(f =>
        <button type="button" key={f} disabled={busy} className={'tool-btn' + (f === 'pdf' ? ' primary' : '')} onClick={() => save(f)}>↓ {f.toUpperCase()}</button>)}</div>
    </>}
    <a className="tool-local-note" href={base + 'sources.txt'} target="_blank" rel="noreferrer">libcdr · WASI · DOMPurify · {t('Исходники и лицензии','Sources and licenses')}</a>
  </div>;
}
