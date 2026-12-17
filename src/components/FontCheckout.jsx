import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const API_BASE = 'https://api.vetor-studio.ru/fonts';
const FALLBACK_PRICE = '850.00';

const TEXT = {
  ru: {
    buyEyebrow: 'Покупка на сайте',
    buyTitle: 'Купить архив шрифтов',
    buyLead: (price) => `Все шрифты коллекции в одном архиве: TTF и WOFF2, персональная лицензия с номером. Стоимость — ${price} ₽, оплата через ЮKassa.`,
    included: 'В архиве',
    emailLabel: 'Email для чека и лицензии',
    emailPlaceholder: 'you@example.com',
    pay: (price) => `Оплатить ${price} ₽`,
    paying: 'Создаём платёж…',
    secure: 'Оплата проходит на стороне ЮKassa. Данные карты на сайт не попадают.',
    licenseNote: 'После оплаты архив скачается сразу на этой странице. Ссылка на скачивание остаётся рабочей при повторном открытии страницы.',
    errEmail: 'Укажите корректный email',
    errMany: 'Слишком много попыток. Попробуйте через минуту.',
    errNet: 'Не удалось создать платёж. Попробуйте ещё раз чуть позже.',
    errPay: 'Платёж не создан',
    orderChecking: 'Проверяем оплату…',
    orderCheckingNote: 'Это занимает несколько секунд. Не закрывайте страницу.',
    orderPaidTitle: 'Оплата получена — спасибо!',
    orderPaidNote: (num) => `Лицензия №${num} уже внутри архива вместе со шрифтами.`,
    download: 'Скачать архив с лицензией',
    orderCanceledTitle: 'Оплата не завершена',
    orderCanceledNote: 'Платёж отменён или не прошёл. Можно попробовать ещё раз.',
    orderErrorTitle: 'Не удалось проверить оплату',
    orderErrorNote: 'Если деньги списались — напишите нам, поможем.',
    retry: 'Попробовать снова',
    orderNotFound: 'Заказ не найден. Проверьте ссылку из письма или создайте новый заказ.',
    support: 'Поддержка',
  },
  en: {
    buyEyebrow: 'Buy online',
    buyTitle: 'Buy the font archive',
    buyLead: (price) => `Every font in the collection in one archive: TTF and WOFF2 plus a personal numbered license. Price — ${price} ₽, payment via YooKassa.`,
    included: 'Included',
    emailLabel: 'Email for receipt and license',
    emailPlaceholder: 'you@example.com',
    pay: (price) => `Pay ${price} ₽`,
    paying: 'Creating payment…',
    secure: 'Payment is handled by YooKassa. Card details never touch this site.',
    licenseNote: 'After payment the archive downloads right on this page. The download link keeps working if you reopen the page.',
    errEmail: 'Enter a valid email',
    errMany: 'Too many attempts. Try again in a minute.',
    errNet: 'Could not create the payment. Please try again a little later.',
    errPay: 'Payment was not created',
    orderChecking: 'Checking payment…',
    orderCheckingNote: 'This takes a few seconds. Please keep this page open.',
    orderPaidTitle: 'Payment received — thank you!',
    orderPaidNote: (num) => `License #${num} is inside the archive together with the fonts.`,
    download: 'Download archive with license',
    orderCanceledTitle: 'Payment not completed',
    orderCanceledNote: 'The payment was cancelled or failed. You can try again.',
    orderErrorTitle: 'Could not verify payment',
    orderErrorNote: 'If you were charged, contact us and we will help.',
    retry: 'Try again',
    orderNotFound: 'Order not found. Check the link or create a new order.',
    support: 'Support',
  },
};

function normalizeEmail(value) {
  return String(value || '').trim();
}

function isValidEmail(value) {
  return /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/.test(value);
}

export function FontCheckout({ language = 'ru' }) {
  const t = TEXT[language === 'en' ? 'en' : 'ru'];
  const [product, setProduct] = useState(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [orderId] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('order') || params.get('paid') || '';
    } catch {
      return '';
    }
  });
  const [order, setOrder] = useState(null);
  const [orderError, setOrderError] = useState('');
  const pollTimer = useRef(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    fetch(`${API_BASE}/product`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.ok) throw new Error(data?.error || `HTTP ${response.status}`);
        if (alive.current) setProduct(data);
      })
      .catch(() => {
        /* каталог не загрузился — форма всё равно работает с ценой по умолчанию */
      });
    return () => { alive.current = false; };
  }, []);

  const refreshOrder = useCallback(async (id) => {
    if (!id) return null;
    try {
      const response = await fetch(`${API_BASE}/order/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        const message = response.status === 404 ? t.orderNotFound : t.orderErrorNote;
        if (alive.current) {
          setOrderError(message);
          setOrder({ status: response.status === 404 ? 'not_found' : 'error' });
        }
        return null;
      }
      if (alive.current) {
        setOrder(data);
        setOrderError('');
      }
      return data;
    } catch {
      if (alive.current) {
        setOrderError(t.orderErrorNote);
        setOrder((current) => current || { status: 'error' });
      }
      return null;
    }
  }, [t]);

  useEffect(() => {
    if (!orderId) return undefined;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      const data = await refreshOrder(orderId);
      if (stopped) return;
      if (!data || data.status === 'pending') {
        pollTimer.current = window.setTimeout(tick, 2500);
      }
    };
    void tick();
    return () => {
      stopped = true;
      if (pollTimer.current) window.clearTimeout(pollTimer.current);
    };
  }, [orderId, refreshOrder]);

  const price = useMemo(() => {
    const raw = product?.price || FALLBACK_PRICE;
    const number = Number(raw);
    return Number.isFinite(number) ? String(number).replace(/\.00$/, '') : raw;
  }, [product]);

  const pay = async (event) => {
    event.preventDefault();
    setError('');
    const cleaned = normalizeEmail(email);
    if (!isValidEmail(cleaned)) {
      setError(t.errEmail);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.confirmation_url) {
        window.location.assign(data.confirmation_url);
        return;
      }
      if (response.status === 422 && data.error === 'receipt_required') setError(t.errEmail);
      else if (data.error === 'bad_email') setError(t.errEmail);
      else if (response.status === 429) setError(t.errMany);
      else if (response.status === 400) setError(t.errPay);
      else setError(t.errNet);
    } catch {
      setError(t.errNet);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const status = order?.status || '';
  const paid = Boolean(order?.paid && order?.download_url);
  const orderActive = Boolean(orderId && !paid && status !== 'canceled' && status !== 'not_found' && status !== 'error');

  return (
    <div className="font-shop">
      {orderId && (
        <section className="font-order surface-panel" aria-live="polite">
          {paid ? (
            <>
              <span className="font-order-badge is-paid">✓</span>
              <h2>{t.orderPaidTitle}</h2>
              <p>{t.orderPaidNote(order.license_number || '—')}</p>
              <div className="font-order-actions">
                <a className="cta-button primary font-order-download" href={order.download_url}>
                  {t.download}
                </a>
                <span className="font-order-meta">
                  {price} {order.currency === 'RUB' || !order.currency ? '₽' : order.currency}
                </span>
              </div>
            </>
          ) : orderActive || !order ? (
            <>
              <span className="font-order-spinner" aria-hidden="true" />
              <h2>{t.orderChecking}</h2>
              <p>{t.orderCheckingNote}</p>
            </>
          ) : (
            <>
              <span className="font-order-badge is-failed">!</span>
              <h2>{status === 'canceled' ? t.orderCanceledTitle : t.orderErrorTitle}</h2>
              <p>{orderError || (status === 'canceled' ? t.orderCanceledNote : t.orderErrorNote)}</p>
              <div className="font-order-actions">
                <a className="cta-button secondary" href="/fonts#font-buy">{t.retry}</a>
              </div>
            </>
          )}
        </section>
      )}

      {!paid && (
        <section className="font-buy surface-panel" id="font-buy">
          <div className="font-buy-head">
            <div>
              <p className="eyebrow">{t.buyEyebrow}</p>
              <h2>{t.buyTitle}</h2>
              <p>{t.buyLead(price)}</p>
            </div>
            <div className="font-buy-price" aria-label={`${price} ₽`}>
              {price} <span>₽</span>
            </div>
          </div>

          {product?.fonts?.length ? (
            <ul className="font-buy-list">
              {product.fonts.map((item) => (
                <li key={item.family}>
                  <strong>{item.family}</strong>
                  {item.note ? <span> — {item.note}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}

          <form className="font-buy-form" onSubmit={(event) => void pay(event)}>
            <label className="font-buy-field">
              <span>{t.emailLabel}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t.emailPlaceholder}
                autoComplete="email"
                disabled={busy}
              />
            </label>
            <button className="cta-button primary font-buy-submit" type="submit" disabled={busy}>
              {busy ? t.paying : t.pay(price)}
            </button>
          </form>
          {error && <p className="font-buy-error" role="alert">{error}</p>}
          <div className="font-buy-notes">
            <p>{t.licenseNote}</p>
            <p>{t.secure}</p>
            {product?.support?.email ? (
              <p>
                {t.support}: <a href={`mailto:${product.support.email}`}>{product.support.email}</a>
                {product.support.telegram ? (
                  <> · <a href={product.support.telegram} target="_blank" rel="noopener noreferrer">Telegram</a></>
                ) : null}
              </p>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}

export default FontCheckout;
