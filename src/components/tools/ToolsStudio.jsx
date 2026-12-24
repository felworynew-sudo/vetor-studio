import { Component, Suspense, useEffect, useMemo, useState } from 'react';
import {
  TOOL_CATEGORIES,
  TOOLS,
  getToolBySlug,
  getToolsByCategory,
} from '../../data/toolsCatalog';
import { buildToolPath } from '../../utils/routing';
import { useToolHead } from '../../utils/useToolHead';
import ToolOffer from './ToolOffer';
import { toolHowto, toolFaqs, relatedTools } from '../../utils/toolSeo';
import TipJar from './TipJar';
import { ToolsApiDocs } from './ToolsApiDocs';
import '../../styles/tools.css';
import '../../styles/toolUsability.css';

// РАБОЧЕЕ НАЗВАНИЕ саб-бренда студии инструментов. Меняется в одном месте.
const STUDIO_NAME = { ru: 'Верстак', en: 'Verstak' };
const STUDIO_TAGLINE = { ru: 'инструменты от Vetor', en: 'tools by Vetor' };

const UI = {
  ru: {
    heroTitle: 'Инструменты для дизайнеров',
    heroSubtitle: 'Обработка фото и звука, конвертация документов, шрифты, цвет и 3D. Работайте в браузере без регистрации.',
    search: 'Поиск инструментов…',
    all: 'Все инструменты',
    soon: 'Скоро',
    ready: 'Готово',
    hidePanel: 'Скрыть панель',
    showPanel: 'Показать панель',
    pasteHint: 'Можно вставить картинку из буфера — Ctrl+V',
    toMainSite: 'На основной сайт Vetor',
    forDesigners: 'для дизайнеров',
    back: 'Все инструменты',
    open: 'Открыть',
    nothing: 'Ничего не нашлось',
    ideasTitle: 'Есть идея инструмента?',
    ideasText: 'Напишите — соберём то, чего не хватает.',
    count: (n) => `${n} инструментов`,
    vravioEyebrow: 'Отдельный проект',
    vravioTitle: 'VRAVIO — полноценный редактор',
    vravioText: 'Растр, вектор, аудио и видео в одной программе. Выберите среду при создании документа и переключайтесь между ними во вкладках.',
    vravioBtn: 'Открыть редактор',
    offlineTitle: 'Подключение к сети',
    offlineText: 'Файлы обрабатываются на устройстве. Для загрузки моделей, кодеков и внешних материалов нужен интернет. Браузер может очистить кеш.',
    apiJump: 'Для разработчиков · API для агентов ↓',
    apiAside: 'API для агентов',
  },
  en: {
    heroTitle: 'Tools for designers',
    heroSubtitle: 'Edit photos and audio, convert documents and work with fonts, colors and 3D in your browser. No sign-up needed.',
    search: 'Search tools…',
    all: 'All tools',
    soon: 'Soon',
    ready: 'Ready',
    hidePanel: 'Hide panel',
    showPanel: 'Show panel',
    pasteHint: 'You can paste an image from the clipboard — Ctrl+V',
    toMainSite: 'Back to the main Vetor site',
    forDesigners: 'for designers',
    back: 'All tools',
    open: 'Open',
    nothing: 'Nothing found',
    ideasTitle: 'Got a tool idea?',
    ideasText: 'Drop us a line — we’ll build what’s missing.',
    count: (n) => `${n} tools`,
    vravioEyebrow: 'Separate project',
    vravioTitle: 'VRAVIO — a full editor',
    vravioText: 'Raster, vector, audio and video in one app. Choose an environment for each document and switch between them in tabs.',
    vravioBtn: 'Open the editor',
    offlineTitle: 'Network access',
    offlineText: 'Files are processed locally. Models, codecs and remote content require a connection. Your browser may clear cached data.',
    apiJump: 'For developers · Agent API ↓',
    apiAside: 'Agent API',
  },
};

const ICON_BASE = '/tools/icons/';
// Пиксель-иконка (PNG, image-rendering: pixelated) с фолбэком на эмодзи,
// пока для инструмента не назначена своя иконка.
function PxIcon({ src, emoji, className = '' }) {
  if (src) {
    const block = className === 'tool-card-icon' || className === 'tool-view-icon';
    return <img src={(block ? '/tools/blocks/' : ICON_BASE) + src} onError={block ? e => { if (e.currentTarget.src.includes('/blocks/')) e.currentTarget.src = ICON_BASE + src; } : undefined} alt="" className={`px-icon ${className}`} loading="lazy" draggable="false" />;
  }
  return <span className={className} aria-hidden="true">{emoji}</span>;
}

function ToolsStudio({
  language = 'ru',
  onLanguageChange,
  toolSlug = '',
  onNavigate,
  telegramUrl,
  contactEmail,
}) {
  const lang = language === 'en' ? 'en' : 'ru';
  const ui = UI[lang];
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [dragging, setDragging] = useState(false);
  // Сайдбар инструментов: сворачивается и тянется за край; ширина/состояние запоминаются.
  const [sidebarOpen, setSidebarOpen] = useState(() => { try { return localStorage.getItem('verstak-sb-open') !== '0'; } catch { return true; } });
  const [sidebarW, setSidebarW] = useState(() => { try { const v = Number(localStorage.getItem('verstak-sb-w')); return v >= 200 && v <= 480 ? v : 288; } catch { return 288; } });
  useEffect(() => { try { localStorage.setItem('verstak-sb-open', sidebarOpen ? '1' : '0'); localStorage.setItem('verstak-sb-w', String(sidebarW)); } catch { /* */ } }, [sidebarOpen, sidebarW]);
  function startSidebarResize(e) {
    e.preventDefault();
    const startX = e.clientX; const startW = sidebarW;
    const move = (ev) => setSidebarW(Math.max(200, Math.min(480, startW + (ev.clientX - startX))));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('is-col-resizing'); };
    document.body.classList.add('is-col-resizing');
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }

  const activeTool = toolSlug ? getToolBySlug(toolSlug) : null;

  // Пока пользователь тащит файл над окном — подсвечиваем зоны загрузки во всех
  // инструментах (раньше визуального отклика на drag не было вовсе).
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let depth = 0;
    const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const onEnter = (e) => { if (hasFiles(e)) { depth += 1; setDragging(true); } };
    const onLeave = () => { depth = Math.max(0, depth - 1); if (depth === 0) setDragging(false); };
    const onDrop = () => { depth = 0; setDragging(false); };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  // Вставка картинки из буфера (Ctrl+V) в активный инструмент — скопировал скрин и
  // сразу вставил, без «сохранить → загрузить». Работает для любого тула, который
  // принимает изображения (ищем его file-input и скармливаем вставленный файл).
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPaste = (e) => {
      const items = e.clipboardData && e.clipboardData.items; if (!items) return;
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' && el.type === 'text' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return; // не мешаем вводу текста
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const file = it.getAsFile(); if (!file) continue; // eslint-disable-line no-continue
          const input = document.querySelector('.tools-main input[type="file"]');
          if (!input) return;
          const accept = (input.getAttribute('accept') || '').toLowerCase();
          if (accept && !accept.includes('image') && accept !== '*') return; // тул не для картинок
          try { const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); } catch { /* */ }
          e.preventDefault();
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeTool]);

  const toggleCat = (id) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Категория открытого инструмента всегда раскрыта.
  useEffect(() => {
    if (!activeTool) return;
    setCollapsed((prev) => {
      if (!prev.has(activeTool.categoryId)) return prev;
      const next = new Set(prev);
      next.delete(activeTool.categoryId);
      return next;
    });
  }, [activeTool]);
  const readyCount = useMemo(() => TOOLS.filter((tItem) => tItem.status === 'ready').length, []);

  // SPA-переход по внутренним ссылкам (href остаётся для SEO/новой вкладки).
  const go = (path) => (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button === 1) {
      return;
    }
    event.preventDefault();
    if (path === '/tools') {
      setClientsOnly(false);
      setSearch('');
      if (!activeTool && clientsOnly) {
        const url = new URL(location.href);
        url.searchParams.delete('group');
        window.history.replaceState(window.history.state,'',url);
      }
    }
    onNavigate?.(lang === 'en' && path.startsWith('/') && !path.startsWith('/en/') ? (path === '/' ? '/en' : '/en' + path) : path);
  };

  useToolHead(activeTool, lang, ui);
  const [recents, setRecents] = useState(() => {
    try {
      const ids = JSON.parse(localStorage.getItem('vt-recent-tools') || '[]');
      return Array.isArray(ids) ? ids.filter(slug => TOOLS.some(tool => tool.slug === slug)).slice(0,5) : [];
    } catch { return []; }
  });
  useEffect(() => {
    if (activeTool && activeTool.listed !== false) setRecents(prev => [activeTool.slug, ...prev.filter(s => s !== activeTool.slug)].slice(0,5));
  }, [activeTool]);
  useEffect(() => { try { localStorage.setItem('vt-recent-tools',JSON.stringify(recents)); } catch { /* optional */ } }, [recents]);

  const [clientsOnly, setClientsOnly] = useState(() => new URLSearchParams(location.search).get('group') === 'clients');
  useEffect(() => {
    const syncCollection = () => setClientsOnly(new URLSearchParams(location.search).get('group') === 'clients');
    window.addEventListener('popstate', syncCollection);
    return () => window.removeEventListener('popstate', syncCollection);
  }, []);
  const filteredTools = useMemo(() => {
    const normalize = s => s.toLowerCase().replaceAll('ё','е').replace(/[-/]/g,' ');
    const words = normalize(search.trim()).split(/\s+/);
    const aliases = {
      'audio-converter':'конвертер аудио звук из видео wma ogg aac alac tta webm wavpack',
      'light-studio':'свет glow radiant wmy wme свечение неон', 'cdr-converter':'корел корелдрав corel draw crd pdf',
      'stem-splitter':'стемы минусовка разделение вокала vocals instrumental karaoke', 'yt-thumbnail':'ютуб превью обложка youtube thumbnail',
      'audio-enhancer':'улучшить звук шумоподавление denoise', 'font-pairs':'подобрать шрифты',
    };
    return TOOLS.filter(tool => {
      if (clientsOnly && tool.categoryId !== 'clients') return false;
      const haystack = normalize([tool.slug, tool.categoryId === 'clients' ? 'для клиентов for clients' : '',tool.ru.title,tool.en.title,tool.ru.desc,tool.en.desc,aliases[tool.slug]].join(' '));
      return words.every(w => haystack.includes(w));
    });
  }, [search, clientsOnly]);

  return (
    <div className={dragging ? 'tools-studio is-dragging' : 'tools-studio'} data-lang={lang}>
      {/* Хедер студии */}
      <header className="tools-header">
        <div className="tools-header-left">
          <button
            type="button"
            className="tools-sb-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? ui.hidePanel : ui.showPanel}
            title={sidebarOpen ? ui.hidePanel : ui.showPanel}
          >
            {sidebarOpen ? '⟨' : '☰'}
          </button>
          <a href={lang === 'en' ? '/en/tools' : '/tools'} className="tools-brand" onClick={go('/tools')} aria-label={STUDIO_NAME[lang]}>
            <svg className="tools-brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
              <path d="M2 30.976744V15.023256A14 14 0 0 1 30 15.023256V30.976744L23.162791 26.418605L16 30.976744L8.837209 26.418605Z" />
              <path className="tools-brand-eyes" d="M7.534884 13.72093H13.069767V19.255814H7.534884Z M18.930233 13.72093H24.465116V19.255814H18.930233Z" />
            </svg>
            <span className="tools-brand-word">верстак</span>
          </a>
        </div>

        <div className="tools-header-right">
          <div className="tools-lang" role="group" aria-label="Language">
            <button
              type="button"
              className={lang === 'ru' ? 'is-active' : ''}
              onClick={() => onLanguageChange?.('ru')}
            >
              RU
            </button>
            <button
              type="button"
              className={lang === 'en' ? 'is-active' : ''}
              onClick={() => onLanguageChange?.('en')}
            >
              EN
            </button>
          </div>
          <a href="/" className="tools-exit" onClick={go('/')}>
            ← {ui.toMainSite}
          </a>
        </div>
      </header>

      <div className="tools-body" style={{ '--t-sidebar': sidebarOpen ? `${sidebarW}px` : '0px' }}>
        {sidebarOpen && <span className="tools-sb-resize" style={{ left: sidebarW }} onPointerDown={startSidebarResize} title="↔" aria-hidden="true" />}
        {/* Сайдбар с рубриками */}
        <aside className={sidebarOpen ? 'tools-sidebar' : 'tools-sidebar is-hidden'}>
          <a
            href={lang === 'en' ? '/en/tools' : '/tools'}
            className={!activeTool && !clientsOnly ? 'tools-side-all is-active' : 'tools-side-all'}
            onClick={go('/tools')}
          >
            <PxIcon src="papka-zheltaya.png" emoji="📂" className="tools-side-icon" /> {ui.all} <span className="tools-side-count">{TOOLS.length}</span>
          </a>
          {TOOL_CATEGORIES.map((cat) => {
            const catTools = getToolsByCategory(cat.id);
            if (catTools.length === 0) return null;
            const isOpen = !collapsed.has(cat.id);
            return (
              <div key={cat.id} className={isOpen ? 'tools-side-group is-open' : 'tools-side-group is-collapsed'}>
                <button
                  type="button"
                  className="tools-side-cat"
                  onClick={() => toggleCat(cat.id)}
                  aria-expanded={isOpen}
                >
                  <span className="tools-side-cat-label"><PxIcon src={cat.img} emoji={cat.icon} className="tools-side-icon" /> {cat[lang]}</span>
                  <span className="tools-side-cat-right">
                    <span className="tools-side-count">{catTools.length}</span>
                    <span className="tools-side-chevron" aria-hidden="true">▾</span>
                  </span>
                </button>
                {isOpen && (
                <ul>
                  {catTools.map((tItem) => {
                    const isActive = activeTool?.slug === tItem.slug;
                    const isReady = tItem.status === 'ready';
                    const cls = [
                      'tools-side-item',
                      isActive ? 'is-active' : '',
                      isReady ? '' : 'is-soon',
                    ].filter(Boolean).join(' ');
                    if (!isReady) {
                      return (
                        <li key={tItem.slug}>
                          <span className={cls} title={ui.soon}>
                            <PxIcon src={tItem.img} emoji={tItem.icon} className="tools-side-icon" /> {tItem[lang].title}
                            <span className="tools-soon-dot">{ui.soon}</span>
                          </span>
                        </li>
                      );
                    }
                    return (
                      <li key={tItem.slug}>
                        <a
                          href={(lang === 'en' ? '/en' : '') + buildToolPath(tItem.slug)}
                          className={cls}
                          onClick={go(buildToolPath(tItem.slug))}
                        >
                          <PxIcon src={tItem.img} emoji={tItem.icon} className="tools-side-icon" /> {tItem[lang].title}
                        </a>
                      </li>
                    );
                  })}
                </ul>
                )}
              </div>
            );
          })}
          <a
            className="tools-side-api"
            href="/tools/api.json"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="tools-side-api-mark" aria-hidden="true">{'{ }'}</span> {ui.apiAside} ↗
          </a>
        </aside>

        {/* Основная область */}
        <main className="tools-main">
          {activeTool ? (
            <ToolView key={activeTool.slug} tool={activeTool} lang={lang} ui={ui} onBack={go('/tools')} go={go} />
          ) : (
            <>
              <section className="tools-hero">
                <div className="tools-hero-inner">
                  <span className="tools-hero-eyebrow">{STUDIO_NAME[lang]} · {ui.count(clientsOnly ? getToolsByCategory('clients').length : readyCount)}</span>
                  <h1>{clientsOnly ? (lang === 'ru' ? 'Инструменты для клиентов' : 'Tools for clients') : ui.heroTitle}</h1>
                  <p>{clientsOnly ? (lang === 'ru'
                    ? 'Сравните обложки, рассчитайте бюджет, составьте бриф и отметьте правки на макете. Файлы обрабатываются в браузере.'
                    : 'Compare thumbnails, estimate costs, prepare a brief and mark changes on a design. Files stay in your browser.') : ui.heroSubtitle}</p>
                  <input
                    type="search"
                    className="tools-search"
                    aria-label={ui.search} placeholder={ui.search}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <a
                    className="tools-api-jump"
                    href="#api"
                    onClick={(event) => {
                      event.preventDefault();
                      document.getElementById('api')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    {ui.apiJump}
                  </a>
                </div>
              </section>

              <nav className="vt-targets" aria-label={lang === 'ru' ? 'Выбор инструментов' : 'Tool collection'}>
                {[false,true].map(value => <button key={String(value)} type="button" className={'tool-btn' + (clientsOnly === value ? ' primary' : '')}
                  aria-pressed={clientsOnly === value} onClick={() => {
                    setSearch(''); setClientsOnly(value);
                    const url = new URL(location.href);
                    if (value) url.searchParams.set('group', 'clients'); else url.searchParams.delete('group');
                    window.history.replaceState(window.history.state,'',url);
                  }}>{value ? (lang === 'ru' ? 'Для клиентов' : 'For clients') : ui.all} · {value ? getToolsByCategory('clients').length : TOOLS.length}</button>)}
              </nav>
              {!clientsOnly && !search && <section className="tools-vravio">
                <div className="tools-vravio-text">
                  <span className="tools-vravio-eyebrow">{ui.vravioEyebrow}</span>
                  <h2>{ui.vravioTitle}</h2>
                  <p>{ui.vravioText}</p>
                </div>
                <a className="tools-btn primary tools-vravio-btn" href="https://felworynew-sudo.github.io/VRAVIO-unified/" target="_blank" rel="noopener noreferrer">
                  {ui.vravioBtn} ↗
                </a>
              </section>}

              {!clientsOnly && !search && recents.length > 0 && <nav className="vt-recent" aria-label={lang === 'ru' ? 'Недавние' : 'Recent'}>
                <strong>{lang === 'ru' ? 'Недавние' : 'Recent'}</strong>
                {recents.map(slug => <a key={slug} href={(lang === 'en' ? '/en' : '') + buildToolPath(slug)} onClick={go(buildToolPath(slug))}>{getToolBySlug(slug)[lang].title}</a>)}
                <button type="button" className="tool-btn small ghost" onClick={() => setRecents([])}>{lang === 'ru' ? 'Очистить' : 'Clear'}</button>
              </nav>}
              {search && <p role="status">{lang === 'ru' ? 'Найдено' : 'Results'} · {filteredTools.length} <button type="button" className="tool-btn small ghost" onClick={() => setSearch('')}>{lang === 'ru' ? 'Сбросить поиск' : 'Clear search'}</button></p>}
              {filteredTools.length === 0 ? (
                <p className="tools-empty">{ui.nothing}</p>
              ) : (
                <div className="tools-grid">
                  {filteredTools.map((tItem) => (
                    <ToolCard
                      key={tItem.slug}
                      tool={tItem}
                      lang={lang}
                      ui={ui}
                      onOpen={go(buildToolPath(tItem.slug))}
                    />
                  ))}
                </div>
              )}

              <section className="tools-ideas">
                <div>
                  <h2>{ui.ideasTitle}</h2>
                  <p>{ui.ideasText}</p>
                </div>
                {contactEmail && (
                  <a className="tools-btn primary" href={`mailto:${contactEmail}?subject=Идея инструмента`}>
                    {contactEmail}
                  </a>
                )}
              </section>

              <TipJar lang={lang} />

              <section className="tools-offline">
                <strong>🔌 {ui.offlineTitle}.</strong> {ui.offlineText}
              </section>

              <ToolsApiDocs lang={lang} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function ToolCard({ tool, lang, ui, onOpen }) {
  const isReady = tool.status === 'ready';
  const cat = TOOL_CATEGORIES.find((c) => c.id === tool.categoryId);
  if (!isReady) {
    return (
      <div className="tool-card is-soon" aria-disabled="true">
        <PxIcon src={tool.img} emoji={tool.icon} className="tool-card-icon" />
        <span className="tool-card-badge soon">{ui.soon}</span>
        <h3>{tool[lang].title}</h3>
        <p>{tool[lang].desc}</p>
        {cat && <span className="tool-card-cat"><PxIcon src={cat.img} emoji={cat.icon} className="tools-side-icon" /> {cat[lang]}</span>}
      </div>
    );
  }
  return (
    <a href={(lang === 'en' ? '/en' : '') + buildToolPath(tool.slug)} className="tool-card" onClick={onOpen}>
      <PxIcon src={tool.img} emoji={tool.icon} className="tool-card-icon" />
      <h3>{tool[lang].title}</h3>
      <p>{tool[lang].desc}</p>
      {cat && <span className="tool-card-cat"><PxIcon src={cat.img} emoji={cat.icon} className="tools-side-icon" /> {cat[lang]}</span>}
    </a>
  );
}

class ToolBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <p role="alert">{this.props.lang === 'en' ? 'The tool could not start.' : 'Инструмент не запустился.'} <button type="button" className="tool-btn" onClick={() => window.location.reload()}>{this.props.lang === 'en' ? 'Reload' : 'Обновить страницу'}</button></p>;
  }
}

function ToolView({ tool, lang, ui, onBack, go }) {
  const ToolComponent = tool.component;
  const howto = toolHowto(tool, lang);
  const faqs = toolFaqs(tool, lang);
  const related = relatedTools(tool, TOOLS);
  return (
    <div className="tool-view" data-tool={tool.slug}>
      <a href={lang === 'en' ? '/en/tools' : '/tools'} className="tool-back" onClick={onBack}>
        <img src="/tools/icons/strelka-vlevo.png" alt="" className="px-icon tb-arrow" /> {ui.back}
      </a>
      <header className="tool-view-head">
        <PxIcon src={tool.img} emoji={tool.icon} className="tool-view-icon" />
        <div>
          <h1>{tool[lang].title}</h1>
          <p>{tool[lang].desc}</p>
          {(tool.categoryId === 'image' || tool.categoryId === 'ai') && (
            <p className="tool-paste-hint">💡 {ui.pasteHint}</p>
          )}
        </div>
      </header>
      <div className="vt-first-step"><span>{howto[0]}</span><a href="#tool-guide" onClick={e => { e.preventDefault(); document.getElementById('tool-guide')?.focus(); }}>{lang === 'ru' ? 'Как пользоваться' : 'How to use'} ↓</a></div>
      <ToolBoundary lang={lang}>
        <Suspense fallback={<div className="tool-loading" role="status">{lang === 'ru' ? 'Загрузка…' : 'Loading…'}</div>}>
          {ToolComponent ? <ToolComponent language={lang} go={go} /> : null}
        </Suspense>
      </ToolBoundary>
      {tool.categoryId === 'clients' && <p className="ct-privacy">{lang === 'ru' ? 'Обработка в браузере. Введённые данные не отправляются студии автоматически.' : 'Processed locally. Your input is not automatically sent to the studio.'} <a href="/tools/client-licenses.txt" target="_blank" rel="noreferrer">{lang === 'ru' ? 'Открытый код и лицензии' : 'Open source credits'}</a></p>}
      <ToolOffer tool={tool} lang={lang} />

      {/* SEO/UX-контент: как пользоваться, FAQ, смежные инструменты. */}
      <section id="tool-guide" tabIndex={-1} className="tool-article">
        <h2>{lang === 'en' ? 'How to use' : 'Как пользоваться'}</h2>
        <ol className="tool-howto">{howto.map((step, i) => <li key={i}>{step}</li>)}</ol>

        <h2>{lang === 'en' ? 'FAQ' : 'Вопросы и ответы'}</h2>
        <div className="tool-faq">
          {faqs.map((f) => (
            <details key={f.q} className="tool-faq-item">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>

        {related.length > 0 && (
          <>
            <h2>{lang === 'en' ? 'Related tools' : 'Похожие инструменты'}</h2>
            <ul className="tool-related">
              {related.map((r) => (
                <li key={r.slug}>
                  <a href={(lang === 'en' ? '/en' : '') + buildToolPath(r.slug)} onClick={go(buildToolPath(r.slug))}>
                    <PxIcon src={r.img} emoji={r.icon} className="tools-side-icon" /> {r[lang].title}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <TipJar lang={lang} />
    </div>
  );
}

export default ToolsStudio;
