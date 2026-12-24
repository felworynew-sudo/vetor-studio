import { useEffect, useRef, useState } from 'react';

import { track } from '../utils/track';

const API = 'https://api.vetor-studio.ru/fonts';
const RECENT = 'vetor-shop-recent-v1';
const ATTEMPT = 'vetor-shop-attempt-v1';

function remember(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify({ value, at: Date.now() }));
    else localStorage.removeItem(key);
  } catch { /* Private browsing may disable storage. */ }
}

function recent(key, hours) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && Date.now() - saved.at < hours * 3600000) return saved.value;
  } catch { /* Use the return link. */ }
  return '';
}

export function returnedOrder() {
  const params = new URLSearchParams(window.location.search);
  return params.get('order') || params.get('paid') || recent(RECENT, 24 * 7);
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(API + path, { ...options, cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal });
    const data = await response.json();
    if (!response.ok || !data.ok) throw Object.assign(new Error(data.error), { status: response.status });
    return data;
  } finally { clearTimeout(timeout); }
}

export function useCatalog() {
  const [product, setProduct] = useState(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setProduct(null);
    request('/product').then(data => {
      if (!data.version || !data.fonts?.length || data.currency !== 'RUB' || !(Number(data.price) > 0)) throw new Error();
      if (active) setProduct(data);
    }).catch(() => { if (active) setProduct(false); });
    return () => { active = false; };
  }, [refresh]);
  return [product, () => setRefresh(n => n + 1)];
}

function Price({ value }) {
  return <>{Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} <span>₽</span></>;
}

function Support({ en }) {
  return <p>{en ? 'Support' : 'Поддержка'} · <a href="mailto:Vetor-studio@yandex.com">Vetor-studio@yandex.com</a> · <a href="https://t.me/felwory" target="_blank" rel="noreferrer">Telegram</a></p>;
}

function Order({ en, id, close }) {
  const [order, setOrder] = useState(null);
  const [round, setRound] = useState(0);
  const [stopped, setStopped] = useState(false);
  const panel = useRef(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);
  useEffect(() => {
    let active = true;
    let timer;
    let attempts = 0;
    setStopped(false);
    setOrder(null);
    const check = async () => {
      attempts += 1;
      try {
        const result = await request('/order/' + encodeURIComponent(id));
        if (!active) return;
        setOrder(result);
        if (result.status !== 'pending') return;
      } catch (error) {
        if (!active) return;
        if (error.status === 404) {
          setOrder({ status: 'not_found' });
          return;
        }
        if (attempts >= 3 || (error.status && error.status < 500)) {
          setOrder({ status: 'error' });
          return;
        }
      }
      if (attempts >= 12) setStopped(true);
      else timer = window.setTimeout(check, Math.min(8000, attempts * 2500));
    };
    void check();
    return () => { active = false; clearTimeout(timer); };
  }, [id, round]);

  const paid = order?.paid && order.status === 'succeeded' && order.download_url;
  const canceled = order?.status === 'canceled';
  const missing = order?.status === 'not_found';
  const waiting = !stopped && (!order || order.status === 'pending');
  const retry = !paid && !waiting && !canceled && !missing;
  return (
    <div className="font-shop">
      <section className="font-order surface-panel ym-hide-content" ref={panel} tabIndex={-1} aria-live="polite">
        {paid ? <>
          <span className="font-order-badge is-paid">✓</span>
          <h2>{en ? 'Payment received. Thank you!' : 'Оплата получена — спасибо!'}</h2>
          <p>{en ? 'Your archive includes PDF license ' : 'В архиве ваша PDF-лицензия №'}{order.license_number}.</p>
          <div className="font-order-actions">
            <a className="cta-button primary font-order-download" rel="noreferrer" href={order.download_url}>{en ? 'Download licensed archive' : 'Скачать архив с лицензией'}</a>
            <span className="font-order-meta"><Price value={order.amount} /></span>
          </div>
          <p>{en ? 'Bookmark this private link to download again.' : 'Сохраните эту личную ссылку для повторного скачивания.'} <a href={window.location.pathname + '?order=' + encodeURIComponent(id)}>{en ? 'Order page' : 'Страница заказа'}</a></p>
        </> : waiting ? <>
          <span className="font-order-spinner" aria-hidden="true" />
          <h2>{en ? 'Checking payment…' : 'Проверяем оплату…'}</h2>
          <p>{en ? 'Please do not pay twice.' : 'Дождитесь подтверждения. Не оплачивайте повторно.'}</p>
        </> : <>
          <span className="font-order-badge is-failed">!</span>
          <h2>{canceled ? (en ? 'Payment canceled' : 'Платёж отменён') : missing ? (en ? 'Order not found' : 'Заказ не найден') : (en ? 'Payment not confirmed yet' : 'Пока нет подтверждения оплаты')}</h2>
          {!canceled && <p>{en ? 'If you were charged, contact support before trying again.' : 'Если деньги списались, обратитесь в поддержку. Повторно платить не нужно.'}</p>}
        </>}
        <div className="font-order-actions">
          {retry && <button className="cta-button secondary" type="button" onClick={() => setRound(r => r + 1)}>{en ? 'Check status' : 'Проверить статус'}</button>}
          {stopped && order?.confirmation_url && <a className="cta-button secondary" rel="noreferrer" href={order.confirmation_url}>{en ? 'Resume payment' : 'Вернуться к этому платежу'}</a>}
          {(paid || missing || canceled || retry) && <button type="button" className="cta-button secondary" onClick={close}>{retry ? (en ? 'Leave order' : 'Закрыть заказ') : (en ? 'Back to fonts' : 'Вернуться к шрифтам')}</button>}
        </div>
        <Support en={en} />
      </section>
    </div>
  );
}

export default function FontCheckout({ language, product, reload, orderId, onClose }) {
  const en = language === 'en';
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const attempt = useRef('');
  if (orderId) return <Order key={orderId} en={en} id={orderId} close={onClose} />;
  if (!product) return <div className="font-shop"><section className="font-buy surface-panel" id="font-buy" aria-live="polite">
    {product === null ? (en ? 'Loading the price…' : 'Загружаем цену…') : <>
      <p>{en ? 'Could not load the catalog.' : 'Не удалось загрузить состав и цену архива.'}</p>
      <button className="cta-button secondary" type="button" onClick={reload}>{en ? 'Retry' : 'Попробовать снова'}</button>
      <Support en={en} />
    </>}
  </section></div>;

  const pay = async event => {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    track('font_checkout');
    setError('');
    setBusy(true);
    try {
      const current = recent(RECENT, 24 * 7);
      if (current) { window.location.assign('?order=' + encodeURIComponent(current)); return; }
      attempt.current = attempt.current || recent(ATTEMPT, 22) || crypto.randomUUID();
      remember(ATTEMPT, attempt.current);
      const data = await request('/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), attempt: attempt.current, version: product.version }),
      });
      if (!data.order_id) throw new Error();
      remember(RECENT, data.order_id);
      track('font_payment_created');
      remember(ATTEMPT, '');
      window.location.assign(data.confirmation_url || '?order=' + encodeURIComponent(data.order_id));
    } catch (err) {
      if (err.status === 409 || err.status === 400) {
        attempt.current = '';
        remember(ATTEMPT, '');
      }
      if (err.message === 'catalog_changed') {
        setError(en ? 'The catalog changed. Review the price and try again.' : 'Состав или цена изменились. Проверьте обновлённый набор перед оплатой.');
        reload();
      } else if (err.message === 'bad_email') setError(en ? 'Check your email' : 'Проверьте адрес почты.');
      else if (err.status === 429) setError(en ? 'Try again in a minute.' : 'Попробуйте через минуту.');
      else setError(en ? 'Payment could not be opened. Check your email address and try again.' : 'Не удалось открыть оплату. Проверьте адрес почты и повторите попытку.');
      lock.current = false;
      setBusy(false);
    }
  };

  return <div className="font-shop">
    <section className="font-buy surface-panel" id="font-buy">
      <div className="font-buy-head">
        <div>
          <p className="eyebrow">{en ? 'Buy online' : 'Покупка на сайте'}</p>
          <h2>{en ? 'Buy the font archive' : 'Купить архив шрифтов'}</h2>
          <p>{en ? 'TTF and WOFF2 files with a numbered PDF license for personal and commercial projects on up to 5 devices.' : 'Шрифты в TTF и WOFF2 с персональной PDF-лицензией для личных и коммерческих проектов. До 5 устройств на одного человека или компанию.'}</p>
        </div>
        <div className="font-buy-price"><Price value={product.price} /></div>
      </div>
      <ul className="font-buy-list">
        {product.fonts.map(item => <li key={item.family}><strong>{item.family}</strong>{item.note && <span> — {item.note}</span>}</li>)}
      </ul>
      <form className="font-buy-form ym-hide-content" onSubmit={pay}>
        <label className="font-buy-field">
          <span>{en ? 'Email for receipt and license' : 'Email для чека и лицензии'}</span>
          <input type="email" required maxLength={254} className="ym-disable-keys" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" disabled={busy} />
        </label>
        <button className="cta-button primary font-buy-submit" type="submit" disabled={busy}>
          {busy ? (en ? 'Opening payment…' : 'Открываем оплату…') : <>{en ? 'Pay ' : 'Оплатить '}<Price value={product.price} /></>}
        </button>
      </form>
      {error && <p className="font-buy-error" role="alert">{error}</p>}
      <div className="font-buy-notes">
        <p>{en ? 'After checkout, return here and click Download. Do not share the archive or resell the fonts.' : 'После оплаты вернитесь на сайт и нажмите «Скачать архив». Передача файлов шрифтов другим лицам и перепродажа запрещены.'}</p>
        {product.mail && <p>{en ? 'We will also email your link.' : 'Ссылку также отправим на почту.'}</p>}
        <p>{en ? 'Payment via YooKassa. Card details stay with the payment provider.' : 'Оплата через ЮKassa. Данные карты на сайт не попадают.'}</p>
        <Support en={en} />
      </div>
    </section>
  </div>;
}

export function forgetOrder() {
  remember(RECENT, '');
  const url = new URL(window.location.href);
  url.searchParams.delete('order');
  url.searchParams.delete('paid');
  window.history.replaceState({}, '', url.pathname + url.search);
}
