import { useState } from 'react';

const API_URL = 'https://vetor-studio.ru/tools/api.json';
const LLMS_URL = '/llms.txt';

const COPY = {
  ru: {
    eyebrow: 'Для разработчиков и AI-агентов',
    title: 'Инструменты Vetor доступны программно',
    lead: 'Каталог инструментов открыт по обычному HTTPS: тот же список, что на этой странице, отдаётся в JSON для скриптов, ботов и агентов. Без ключей, регистрации и CORS-ограничений.',
    card1Title: 'Один GET-запрос',
    card1: 'Актуальный каталог: категории, статусы готовности, описания, ссылки и подсказки howto/FAQ. Файл генерируется при каждой сборке сайта из того же источника, что и эта страница.',
    fields: ['slug', 'title', 'description', 'category', 'status', 'url', 'howto', 'faqs'],
    card2Title: 'Пример для агента',
    card2: 'Найти инструмент по slug, получить описание и открыть его страницу в браузере или встроенном webview:',
    copy: 'Скопировать URL',
    copied: 'Скопировано',
    apiLink: 'api.json ↗',
    llmsLink: 'llms.txt для LLM ↗',
    note: 'Инструменты считаются прямо в браузере пользователя — файлы не загружаются на сервер. Агент открывает страницу инструмента и работает с ней как пользователь. Список обновляется при каждом деплое, ответ отдаётся с открытым CORS.',
  },
  en: {
    eyebrow: 'For developers & AI agents',
    title: 'Vetor tools are available programmatically',
    lead: 'The tool catalog is available over plain HTTPS: the same list as on this page is served as JSON for scripts, bots and agents. No keys, no sign-up, CORS open.',
    card1Title: 'One GET request',
    card1: 'The live catalog with categories, readiness, descriptions, links and howto/FAQ hints. Generated on every site build from the same source as this page.',
    fields: ['slug', 'title', 'description', 'category', 'status', 'url', 'howto', 'faqs'],
    card2Title: 'Agent example',
    card2: 'Find a tool by slug, read its description and open its page in a browser or embedded webview:',
    copy: 'Copy URL',
    copied: 'Copied',
    apiLink: 'api.json ↗',
    llmsLink: 'llms.txt for LLMs ↗',
    note: 'Tools run right in the user’s browser — files are never uploaded. An agent opens a tool page and interacts with it like a user. The catalog updates on every deploy and is served with open CORS.',
  },
};

const CODE_SNIPPET = `const res = await fetch("${API_URL}");
const { tools, categories } = await res.json();
const tool = tools.find((t) => t.slug === "background-remover");
// tool.title, tool.description, tool.status,
// tool.url, tool.howto, tool.faqs`;

export function ToolsApiDocs({ lang = 'ru' }) {
  const t = COPY[lang === 'en' ? 'en' : 'ru'];
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(API_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <section className="tools-api" id="api">
      <div className="tools-api-head">
        <span className="tools-api-eyebrow">{t.eyebrow}</span>
        <h2>{t.title}</h2>
        <p>{t.lead}</p>
      </div>
      <div className="tools-api-grid">
        <div className="tools-api-card">
          <div className="tools-api-endpoint">
            <span className="tools-api-method">GET</span>
            <code>{API_URL}</code>
            <button type="button" className="tools-api-copy" onClick={() => void copy()}>
              {copied ? t.copied : t.copy}
            </button>
          </div>
          <h3>{t.card1Title}</h3>
          <p>{t.card1}</p>
          <div className="tools-api-fields">
            {t.fields.map((field) => <code key={field}>{field}</code>)}
          </div>
          <div className="tools-api-links">
            <a href="/tools/api.json" target="_blank" rel="noopener noreferrer">{t.apiLink}</a>
            <a href={LLMS_URL} target="_blank" rel="noopener noreferrer">{t.llmsLink}</a>
          </div>
        </div>
        <div className="tools-api-card">
          <h3>{t.card2Title}</h3>
          <p>{t.card2}</p>
          <pre className="tools-api-code"><code>{CODE_SNIPPET}</code></pre>
        </div>
      </div>
      <p className="tools-api-note">{t.note}</p>
    </section>
  );
}
