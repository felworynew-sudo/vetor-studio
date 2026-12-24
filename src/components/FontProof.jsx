import { useState, useEffect, useRef } from 'react';
import { withBase } from '../utils/format';
import { track } from '../utils/track';

const base = withBase('/font-proof/');
export default function FontProof({ language, onBuy }) {
  const en = language === 'en';
  const [data, setData] = useState(null);
  const [text, setText] = useState(en ? 'Studio 24' : 'Студия 24');
  const [index, setIndex] = useState(1);
  const [error, setError] = useState(false);
  const canvas = useRef(null);
  const font = data?.fonts[index];
  useEffect(() => {
    const controller = new AbortController();
    fetch(base + 'samples.json', { signal: controller.signal }).then(r => r.json()).then(setData)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    if (location.hash === '#font-try') document.getElementById('font-try')?.scrollIntoView();
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!font) return undefined;
    const c = canvas.current;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    const img = new Image();
    img.onload = () => {
      const indices = Array.from(text.trim() || font.label, ch => Math.max(0, data.chars.indexOf(ch)));
      const width = indices.reduce((sum, i) => sum + font.advances[i], 0);
      const scale = Math.min(2, (c.width - 55) / Math.max(1, width));
      ctx.save();
      ctx.translate((c.width - width * scale) / 2, c.height / 2);
      ctx.scale(scale, scale);
      for (const i of indices) {
        const w = font.advances[i];
        ctx.drawImage(img, (i % 16) * 80, Math.floor(i / 16) * 80, 80, 80, w / 2 - 40, -40, 80, 80);
        ctx.translate(w, 0);
      }
      ctx.restore();
    };
    img.onerror = () => setError(true);
    img.src = base + font.id + '.png';
    return () => { img.onload = null; img.onerror = null; };
  }, [text, data, font]);
  const unsupported = data && [...new Set([...text].filter(ch => !data.chars.includes(ch)))].join(' ');
  return <section className="vt-proof surface-panel" id="font-try">
    <h2>{en ? 'Try your own text' : 'Примерь шрифт на своём тексте'}</h2>
    <div className="vt-proof-controls">
      <input aria-label={en ? 'Sample text' : 'Текст для примерки'} value={text} maxLength={40} onChange={e => setText(e.target.value)}
        placeholder={en ? 'Your title' : 'Твой заголовок'} onFocus={() => track('font_try')} />
      <select aria-label={en ? 'Typeface' : 'Шрифт'} value={index} onChange={e => setIndex(Number(e.target.value))}>
        {data?.fonts.map((f, i) => <option key={f.id} value={i}>{f.label}</option>)}
      </select>
    </div>
    {error ? <p role="status">{en ? 'Preview unavailable. See the samples below.' : 'Примерка недоступна. Ниже есть образцы.'}</p>
      : <canvas ref={canvas} width="980" height="164" aria-label={(font?.label || '') + ' ' + text} />}
    {unsupported && <p role="status">{en ? 'Unavailable in preview' : 'В примерке пропущены'} · {unsupported}</p>}
    <div className="vt-proof-controls">
      <small>{en ? 'Raster preview. Spacing may differ in the font files.' : 'Растровая примерка. Интервалы в готовом шрифте могут отличаться.'}</small>
      <a className="cta-button" href="#font-buy" onClick={e => { track('font_try_buy', { font: font?.id }); onBuy(e); }}>
        {en ? 'Buy font pack' : 'Купить набор шрифтов'} ↓</a>
    </div>
  </section>;
}
