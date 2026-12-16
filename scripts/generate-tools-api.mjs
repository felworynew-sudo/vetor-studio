import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolHowto, toolFaqs } from '../src/utils/toolSeo.js';

// Генерирует публичный каталог инструментов /tools/api.json из toolsData.json.
// Запускается перед сборкой и dev-сервером, чтобы список всегда был актуальным.
const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataPath = path.join(projectRoot, 'src', 'data', 'toolsData.json');
const catalogPath = path.join(projectRoot, 'src', 'data', 'toolsCatalog.js');
const outputDir = path.join(projectRoot, 'public', 'tools');
const outputPath = path.join(outputDir, 'api.json');

const SITE = 'https://vetor-studio.ru';

const data = JSON.parse(await readFile(dataPath, 'utf8'));
const catalogSource = await readFile(catalogPath, 'utf8');

// Повторяем правило toolsCatalog.js: инструмент реально готов, только если
// для его slug есть React-компонент в READY_COMPONENTS.
const readySlugs = new Set(
  Array.from(catalogSource.matchAll(/(?:^|\n)\s*['"]?([a-z0-9-]+)['"]?\s*:\s*lazy\(/g), (match) => match[1]),
);

const categoryById = new Map((data.categories || []).map((category) => [category.id, category]));

const tools = (data.tools || []).map((tool) => {
  const ru = tool.ru || {};
  const en = tool.en || {};
  const category = categoryById.get(tool.categoryId);
  const status = tool.status === 'ready' && readySlugs.has(tool.slug) ? 'ready' : 'soon';
  const slug = encodeURIComponent(tool.slug);
  let howtoRu = [];
  let howtoEn = [];
  let faqsRu = [];
  let faqsEn = [];
  try { howtoRu = toolHowto(tool, 'ru'); } catch { /* keep empty */ }
  try { howtoEn = toolHowto(tool, 'en'); } catch { /* keep empty */ }
  try { faqsRu = toolFaqs(tool, 'ru'); } catch { /* keep empty */ }
  try { faqsEn = toolFaqs(tool, 'en'); } catch { /* keep empty */ }
  return {
    slug: tool.slug,
    title: ru.title || en.title || tool.slug,
    titleEn: en.title || ru.title || tool.slug,
    description: ru.desc || en.desc || '',
    descriptionEn: en.desc || ru.desc || '',
    category: tool.categoryId || '',
    categoryTitle: category?.ru || tool.categoryId || '',
    categoryTitleEn: category?.en || tool.categoryId || '',
    status,
    url: `${SITE}/tools/${slug}`,
    urlEn: `${SITE}/en/tools/${slug}`,
    iconUrl: tool.img ? `${SITE}/tools/icons/${encodeURIComponent(tool.img)}` : '',
    howto: { ru: howtoRu, en: howtoEn },
    faqs: { ru: faqsRu, en: faqsEn },
  };
});

const categories = (data.categories || []).map((category) => ({
  id: category.id,
  title: category.ru || category.id,
  titleEn: category.en || category.id,
  count: tools.filter((tool) => tool.category === category.id).length,
}));

const payload = {
  version: 1,
  name: 'Vetor Studio tools',
  site: SITE,
  page: `${SITE}/tools`,
  language: 'ru',
  generatedAt: new Date().toISOString(),
  total: tools.length,
  ready: tools.filter((tool) => tool.status === 'ready').length,
  soon: tools.filter((tool) => tool.status !== 'ready').length,
  categories,
  tools,
};

await mkdir(outputDir, { recursive: true });
await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`built ${path.relative(projectRoot, outputPath)}: ${payload.total} tools (${payload.ready} ready, ${payload.soon} soon)`);
