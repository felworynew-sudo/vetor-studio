import { useEffect, useRef, useState } from 'react';

// «Оставить чаевые»: сайт присылает сумму на наш сервер (api.vetor-studio.ru/tips),
// сервер создаёт платёж в ЮKassa и возвращает ссылку — оплата происходит на стороне
// ЮKassa, ключи и данные карты до сайта не доходят.

const ENDPOINT = 'https://api.vetor-studio.ru/tips/create';
const AMOUNTS = [100, 300, 500];
const MIN = 50;
const MAX = 50000;

const TEXT = {
  ru: {
    title: 'Оставить чаевые',
    text: 'Верстак бесплатный и работает у вас в браузере, файлы никуда не уходят. Если инструмент выручил, можно поддержать проект: от нас новые инструменты и улучшения.',
    custom: 'Своя сумма, ₽',
    email: 'Email для чека',
    emailHint: 'ЮKassa просит email, чтобы прислать чек',
    pay: (v) => `Поддержать на ${v} ₽`,
    paying: 'Открываю оплату…',
    secure: 'Оплата на стороне ЮKassa: мы не видим данные вашей карты.',
    thanks: 'Спасибо! Ваша поддержка получена, это очень помогает делать инструменты лучше.',
    errRange: `Сумма от ${MIN} до ${MAX} ₽`,
    errEmail: 'Проверьте email',
    errMany: 'Слишком часто. Попробуйте через минуту.',
    errNet: 'Не удалось связаться с сервером оплаты. Попробуйте ещё раз чуть позже.',
  },
  en: {
    title: 'Leave a tip',
    text: 'Verstak is free and runs in your browser, your files never leave your device. If a tool saved you time, you can support the project: it funds new tools and improvements.',
    custom: 'Custom amount, ₽',
    email: 'Email for the receipt',
    emailHint: 'The payment provider asks for an email to send the receipt',
    pay: (v) => `Tip ${v} ₽`,
    paying: 'Opening the payment…',
    secure: 'Payment is handled by YooKassa: we never see your card details.',
    thanks: 'Thank you! Your support has arrived, it really helps us build better tools.',
    errRange: `Amount from ${MIN} to ${MAX} ₽`,
    errEmail: 'Check the email address',
    errMany: 'Too many attempts. Try again in a minute.',
    errNet: 'Could not reach the payment server. Please try again a little later.',
  },
};

function TipJar({ lang = 'ru' }) {
  const t = TEXT[lang] || TEXT.ru;
  const [amount, setAmount] = useState(300);
  const [custom, setCustom] = useState('');
  const [email, setEmail] = useState('');
  const [needEmail, setNeedEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState(false);

  const attempt = useRef('');
  const [checking, setChecking] = useState(false);
  const [tipId] = useState(() => new URLSearchParams(location.search).get('tip'));

  useEffect(() => {
    if (!tipId) return undefined;
    let active = true;
    let timer;
    let payment;
    try { payment = sessionStorage.getItem('vetor-tip-' + tipId); } catch { /* storage disabled */ }
    const clean = new URL(location.href);
    clean.searchParams.delete('tip');
    window.history.replaceState(window.history.state, '', clean.pathname + clean.search + clean.hash);
    const unknown = lang === 'ru' ? 'Статус чаевых пока не подтверждён. Если деньги списались, не платите повторно.' : 'Tip status unknown. If you were charged, do not pay again.';
    if (!payment || !/^[0-9a-f-]{36}$/i.test(tipId)) {
      setError(unknown);
      return undefined;
    }
    const controller = new AbortController();
    let tries = 0;
    async function check() {
      try {
        const res = await fetch('https://api.vetor-studio.ru/tips/status/' + encodeURIComponent(payment) + '/' + tipId,
          { cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!active) return;
        if (data.status === 'pending' && ++tries < 5) {
          timer = setTimeout(check, 3500);
          return;
        }
        setChecking(false);
        if (data.status === 'succeeded') {
          setThanks(true);
          setError('');
        } else if (data.status === 'canceled') {
          setError(lang === 'ru' ? 'Платёж отменён.' : 'Payment canceled.');
        } else setError(unknown);
      } catch {
        if (active) { setChecking(false); setError(unknown); }
      }
    }
    setChecking(true);
    const timeout = setTimeout(() => controller.abort(), 45000);
    void check();
    return () => { active = false; controller.abort(); clearTimeout(timer); clearTimeout(timeout); };
  }, [tipId, lang]);

  const value = custom.trim() ? Number(custom.replace(',', '.')) : amount;

  async function pay() {
    setError('');
    if (!Number.isFinite(value) || value < MIN || value > MAX) { setError(t.errRange); return; }
    if (needEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t.errEmail); return; }
    setBusy(true);
    setThanks(false);
    setChecking(false);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    try {
      if (!attempt.current) attempt.current = crypto.randomUUID();
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attempt: attempt.current, amount: Math.round(value * 100) / 100, ...(email.trim() ? { email: email.trim() } : {}) }),
        signal: ctl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.confirmation_url) {
        try { sessionStorage.setItem('vetor-tip-' + data.attempt, data.payment_id); } catch { /* fall back to neutral text */ }
        window.location.assign(data.confirmation_url);
        return;
      }
      if (res.status === 400 || res.status === 422) attempt.current = '';
      if (res.status === 422 && data.error === 'receipt_required') { setNeedEmail(true); setError(t.emailHint); }
      else if (data.error === 'bad_email') setError(t.errEmail);
      else if (data.error === 'amount_out_of_range') setError(t.errRange);
      else if (res.status === 429) setError(t.errMany);
      else setError(t.errNet);
    } catch {
      setError(t.errNet);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <section className="tip-jar" aria-labelledby="tip-jar-title">
      <h2 id="tip-jar-title">☕ {t.title}</h2>
      {thanks && <p className="tip-jar-thanks" role="status">{t.thanks}</p>}
      <p>{t.text}</p>
      <div className="tip-jar-row">
        <div className="segmented" role="group" aria-label={t.title}>
          {AMOUNTS.map((v) => (
            <button
              key={v}
              type="button"
              className={!custom.trim() && amount === v ? 'segmented-btn is-active' : 'segmented-btn'}
              onClick={() => { setAmount(v); setCustom(''); setError(''); }}
            >
              {v} ₽
            </button>
          ))}
        </div>
        <label className="tip-jar-field">
          <span>{t.custom}</span>
          <input type="text" inputMode="decimal" value={custom} placeholder="250" onChange={(e) => setCustom(e.target.value.replace(/[^\d.,]/g, ''))} />
        </label>
        {needEmail && (
          <label className="tip-jar-field">
            <span>{t.email}</span>
            <input className="ym-disable-keys" type="email" value={email} placeholder="name@example.com" onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
      </div>
      <div className="tip-jar-row">
        <button type="button" className="tools-btn primary" onClick={pay} disabled={busy || checking}>
          {checking ? (lang === 'ru' ? 'Проверяем оплату…' : 'Checking…') : busy ? t.paying : t.pay(Number.isFinite(value) ? value : '')}
        </button>
        <span className="tip-jar-note">{t.secure}</span>
      </div>
      {error && <p className="tip-jar-error" role="alert">{error}</p>}
    </section>
  );
}

export default TipJar;
