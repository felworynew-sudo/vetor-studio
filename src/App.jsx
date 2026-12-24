import MonthlyPlans from './components/MonthlyPlans';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/HeaderShell';
import SearchBar from './components/SearchBar';
import TagFilter from './components/TagFilter';
import CardGrid from './components/CardGrid';
import DetailModal from './components/DetailModal';
import EmptyState from './components/EmptyState';
import SkeletonGrid from './components/SkeletonGrid';
import PromoBanner from './components/PromoBanner';
import PriceModal from './components/PriceModal';
import BlogPage from './components/BlogPage';
import BlogModal from './components/BlogModal';
import CaseModal from './components/CaseModal';
import GalleryPage from './components/GalleryPage';
import GalleryModal from './components/GalleryModal';
import PluginsPage from './components/PluginsPage';
import PluginsCatalogPage from './components/PluginsCatalogPage';
import HomeLauncher from './components/HomeLauncher';
import FontsPage from './components/FontsPage';
import AboutPage from './components/AboutPage';
import PrivacyPage from './components/PrivacyPage';
import PriceCategoriesPage from './components/PriceCategoriesPage';
import PriceCategoryModal from './components/PriceCategoryModal';
import NotFoundPage from './components/NotFoundPage';
import Footer from './components/Footer';
import initialVideos from './data/videos.json';
import initialMusic from './data/music.json';
import initialGalleryItems from './data/gallery.json';
import initialPricing from './data/pricing.json';
import initialHomeCards from './data/homeCards.json';
import initialFonts from './data/fonts.json';
import initialPriceCategories from './data/priceCategories.json';
import initialPageCopy from './data/pageCopy';
import initialTags from './data/tags.json';
import initialSectionCopy from './data/sectionCopy';
import { activePalette, defaultPalette, paletteStorageKey } from './data/palette';
import initialSiteConfig from './data/siteConfig';
import { designCategoryList, normalizeDesignCategory } from './data/designCategories';
import { useLanguage } from './hooks/useLanguage';
import { filterWorks, sortWorks } from './utils/filter';
import { getLocalizedText } from './utils/i18n';
import { applyPalette, normalizePalette } from './utils/palette';
import { withBase } from './utils/format';
import { buildUrl, parseRoute } from './utils/routing';
import {
  resolvePublishTarget,
  setStudioPublishToken,
  isLocalStudioHost,
  promptStudioPublishToken,
  verifyStudioKey,
} from './utils/remotePublish';
import { extractAssets } from './utils/media';

const LOADING_DELAY = 280;
const DEFAULT_SECTIONS_VISIBILITY = {
  home: true,
  previews: true,
  covers: true,
  blog: true,
  gallery: true,
  fonts: true,
  price: true,
  plugins: true,
  about: true,
  privacy: true,
};

const KNOWN_SECTIONS = ['home', 'previews', 'covers', 'blog', 'gallery', 'fonts', 'price', 'plugins', 'about', 'privacy', 'tools'];

const FONTS_PROMO_COPY = {
  ru: {
    eyebrow: 'Цены',
    title: 'Нужен свой шрифт?',
    text: 'Разработаем авторский или фирменный шрифт под твой бренд — от акцидентного начертания до полного набора с кириллицей.',
    button: 'Смотреть прайс',
  },
  en: {
    eyebrow: 'Pricing',
    title: 'Need your own typeface?',
    text: 'We craft custom and brand fonts — from a display face to a full character set with Cyrillic.',
    button: 'See pricing',
  },
};
const ContentStudio = lazy(() => import('./components/ContentStudio'));
const FormEditorModal = lazy(() => import('./components/FormEditorModal'));
const PricingEditorModal = lazy(() => import('./components/PricingEditorModal'));
const BlogComposerModal = lazy(() => import('./components/BlogComposerModal'));
const GalleryItemEditorModal = lazy(() => import('./components/GalleryItemEditorModal'));
const JsonEditModal = lazy(() => import('./components/JsonEditModal'));
const TextEditModal = lazy(() => import('./components/TextEditModal'));
const PaletteModal = lazy(() => import('./components/PaletteModal'));
const ToolsStudio = lazy(() => import('./components/tools/ToolsStudio'));

function isStudioModeEnabled() {
  if (typeof window === 'undefined') {
    return false;
  }

  const params = new URLSearchParams(window.location.search);
  return window.location.hostname === 'localhost' || params.get('studio') === '1';
}

function isLocalPublishAvailable() {
  if (typeof window === 'undefined') {
    return false;
  }

  return ['localhost', '127.0.0.1'].includes(window.location.hostname);
}

// On the live site the studio UI stays hidden until the owner enters a valid
// key (verified against the backend, then flagged for the session). Localhost
// is trusted and needs no key.
function isStudioKeyVerified() {
  try {
    return sessionStorage.getItem('studio-verified') === '1';
  } catch {
    return false;
  }
}

function studioInitiallyEnabled() {
  return isLocalPublishAvailable() || (isStudioModeEnabled() && isStudioKeyVerified());
}

function decorateItems(items, collection) {
  return items.map((item, index) => ({
    ...item,
    _collection: collection,
    _sourceIndex: index,
    _studioKey: `${collection}-${index}`,
  }));
}

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

function filterEditorialItems(items, query) {
  const normalizedQuery = normalize(query);

  if (!normalizedQuery) {
    return items;
  }

  return items.filter((item) => {
    const images = item.images || [];
    const haystack = [
      item.ruTitle,
      item.enTitle,
      item.ruDescription,
      item.enDescription,
      ...(item.tags || []),
      ...images.flatMap((image) => [image.ruAlt, image.enAlt, image.src]),
    ]
      .filter(Boolean)
      .map(normalize)
      .join(' ');

    return haystack.includes(normalizedQuery);
  });
}

function normalizeSectionsConfig(value) {
  const source = value && typeof value === 'object' ? value : {};
  const normalized = {
    ...DEFAULT_SECTIONS_VISIBILITY,
    ...source,
  };
  const hasVisibleSection = Object.values(normalized).some(Boolean);
  return hasVisibleSection ? normalized : DEFAULT_SECTIONS_VISIBILITY;
}

function isSectionKnown(section) {
  return KNOWN_SECTIONS.includes(section);
}

function loadEditableData(storageKey, fallback) {
  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const saved = window.localStorage.getItem(storageKey);
    if (!saved) {
      return fallback;
    }

    const parsed = JSON.parse(saved);

    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) ? parsed : fallback;
    }

    if (fallback && typeof fallback === 'object') {
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
    }

    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

// Upgrade an existing local editor draft without replacing custom artwork or extra cards.
function loadHomeCards() {
  const saved = loadEditableData('portfolio-home-cards', initialHomeCards);
  if (saved === initialHomeCards) return saved;
  const cards = saved.map(card => {
    const defaults = initialHomeCards.find(item => item.key === card.key);
    if (!defaults) return card;
    const merged = { ...defaults, ...card };
    if (card.key === 'previews' && card.ruSubtitle === 'Превью для YouTube и обложки') merged.ruSubtitle = defaults.ruSubtitle;
    if (card.image === '/home/card-' + card.key + '.jpg') merged.image = defaults.image;
    return merged;
  });
  const previewIndex = cards.findIndex(card => card.section === 'previews');
  const cover = initialHomeCards.find(card => card.key === 'covers');
  if (previewIndex >= 0 && cover && !cards.some(card => card.key === 'covers' || card.section === 'covers')) {
    cards.splice(previewIndex + 1, 0, cover);
  }
  return cards;
}

// Upgrade older drafts once, preserving custom cards, images and links.
const softwareDraftKey = 'portfolio-software-cards-v3';
function loadSoftwareCards() {
  const saved = loadEditableData(softwareDraftKey, null);
  if (Array.isArray(saved)) return saved;
  const defaults = initialSiteConfig.softwareCards;
  const v2 = loadEditableData('portfolio-software-cards-v2', null);
  const legacy = Array.isArray(v2) ? v2 : loadEditableData('portfolio-software-cards', defaults);
  if (legacy === defaults) return defaults;
  const result = legacy.map(card => {
    const current = defaults.find(row => row.slug === card.slug);
    if (!current) return card;
    const merged = { ...current, ...card };
    if (card.image === '/plugins/krypto.webp' || card.image === '/plugins/org-finder.webp') {
      merged.image = current.image;
    }
    if (card.slug === 'screen-translator' && !card.externalUrl?.trim()) {
      merged.externalUrl = current.externalUrl;
      const previous = {
        ruTitle: 'Экранный переводчик', enTitle: 'Screen Translator',
        ruBadge: 'Нативное приложение', enBadge: 'Native app',
      };
      for (const [field, value] of Object.entries(previous)) {
        if (card[field] === value) merged[field] = current[field];
      }
    } else if (card.externalUrl !== current.externalUrl) {
      merged.isDownload = card.isDownload;
      merged.ruLinkLabel = card.ruLinkLabel;
      merged.enLinkLabel = card.enLinkLabel;
    }
    return merged;
  });
  const translator = defaults.find(card => card.slug === 'screen-translator');
  if (!Array.isArray(v2) && translator && !result.some(card => card.slug === translator.slug)) result.push(translator);
  return result.sort((a, b) => Number(a.slug === 'resto') - Number(b.slug === 'resto'));
}

function saveEditableData(storageKey, value) {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(value));
    } catch (error) {
      // Keep app working when localStorage quota is exceeded (large blog media blocks).
      console.warn(`[storage] Failed to save ${storageKey}`, error);
    }
  }
}

function stripStudioFields(items) {
  return items.map(({ _collection, _sourceIndex, _studioKey, ...item }) => item);
}

function cleanLegacyBlogSamples(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => ({
      ...item,
      id: item.id || `blog-${index + 1}`,
      tags: Array.isArray(item.tags) ? item.tags : [],
      blocks: Array.isArray(item.blocks) ? item.blocks.filter(Boolean) : [],
    }));
}

function mergeBlogPostsWithSource(sourceItems, savedItems) {
  const sourcePosts = cleanLegacyBlogSamples(sourceItems);
  const savedPosts = cleanLegacyBlogSamples(savedItems);
  const savedById = new Map(savedPosts.map((post) => [post.id, post]));
  const sourceIds = new Set(sourcePosts.map((post) => post.id));
  const mergedPosts = sourcePosts.map((sourcePost) => {
    const savedPost = savedById.get(sourcePost.id);

    if (!savedPost) {
      return sourcePost;
    }

    return {
      ...sourcePost,
      ...savedPost,
      cover: sourcePost.cover || savedPost.cover,
    };
  });

  return [
    ...mergedPosts,
    ...savedPosts.filter((post) => !sourceIds.has(post.id)),
  ];
}

function normalizeGalleryItem(item, index) {
  const normalizedCategory = normalizeDesignCategory(item?.designCategory || 'all');
  const youtubeChannel = item?.youtubeChannel && typeof item.youtubeChannel === 'object'
    ? item.youtubeChannel
    : {};
  const stickers = item?.stickers && typeof item.stickers === 'object'
    ? item.stickers
    : {};
  const slider = item?.slider && typeof item.slider === 'object'
    ? item.slider
    : {};
  const card = item?.card && typeof item.card === 'object'
    ? item.card
    : {};
  const site = item?.site && typeof item.site === 'object'
    ? item.site
    : {};
  const logoSvg = item?.logoSvg && typeof item.logoSvg === 'object'
    ? item.logoSvg
    : {};

  return {
    ...item,
    id: item?.id || `gallery-${String(index + 1).padStart(3, '0')}`,
    designCategory: normalizedCategory,
    featured: Boolean(item?.featured),
    slider: {
      before: slider.before || '',
      afterColor: slider.afterColor || '',
      afterBw: slider.afterBw || '',
    },
    card: {
      front: card.front || '',
      back: card.back || '',
    },
    site: {
      src: site.src || '',
      ruNote: site.ruNote || '',
      enNote: site.enNote || '',
    },
    logoSvg: {
      color: logoSvg.color || '',
      bw: logoSvg.bw || '',
      colorBg: logoSvg.colorBg || '',
    },
    youtubeChannel: {
      name: youtubeChannel.name || '',
      handle: youtubeChannel.handle || '',
      metaRu: youtubeChannel.metaRu || '',
      metaEn: youtubeChannel.metaEn || '',
      ctaUrl: youtubeChannel.ctaUrl || '',
      ctaRu: youtubeChannel.ctaRu || '',
      ctaEn: youtubeChannel.ctaEn || '',
      cover: youtubeChannel.cover || '',
      avatar: youtubeChannel.avatar || '',
    },
    stickers: {
      primaryRu: stickers.primaryRu || '',
      primaryEn: stickers.primaryEn || '',
      primaryUrl: stickers.primaryUrl || '',
      secondaryRu: stickers.secondaryRu || '',
      secondaryEn: stickers.secondaryEn || '',
      secondaryUrl: stickers.secondaryUrl || '',
    },
  };
}

function normalizeGalleryCollection(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => normalizeGalleryItem(item, index));
}

function createNextGalleryId(items) {
  const max = items.reduce((highest, item) => {
    const match = String(item.id || '').match(/^gallery-(\d+)$/i);
    if (!match) {
      return highest;
    }
    return Math.max(highest, Number(match[1]));
  }, 0);

  return `gallery-${String(max + 1).padStart(3, '0')}`;
}

function upsertMetaByName(name, content) {
  let meta = document.querySelector(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', name);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

function upsertMetaByProperty(property, content) {
  let meta = document.querySelector(`meta[property="${property}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('property', property);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

function upsertJsonLd(id, payload) {
  let script = document.querySelector(`script[type="application/ld+json"][data-seo-id="${id}"]`);
  if (!script) {
    script = document.createElement('script');
    script.setAttribute('type', 'application/ld+json');
    script.setAttribute('data-seo-id', id);
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

function App() {
  const initialRouteRef = useRef(
    typeof window === 'undefined' ? parseRoute({ pathname: '/', search: '' }) : parseRoute(window.location),
  );
  const { language, setLanguage } = useLanguage(initialRouteRef.current.language);
  const [routeState, setRouteState] = useState(initialRouteRef.current);
  const routeSyncRef = useRef(false);
  const [query, setQuery] = useState(routeState.query || '');
  const [selectedTags, setSelectedTags] = useState(routeState.tags || []);
  const [activeItem, setActiveItem] = useState(null);
  const [activeSection, setActiveSection] = useState(routeState.section || 'home');
  const [activeDesignCategory, setActiveDesignCategory] = useState(normalizeDesignCategory(routeState.designCategory || 'all'));
  const [activeBlogPost, setActiveBlogPost] = useState(null);
  const [editingBlogPost, setEditingBlogPost] = useState(null);
  const [isBlogComposerOpen, setIsBlogComposerOpen] = useState(false);
  const [activeGalleryItem, setActiveGalleryItem] = useState(null);
  const [editingGalleryItem, setEditingGalleryItem] = useState(null);
  const [activeCaseItem, setActiveCaseItem] = useState(null);
  const [editingCaseItem, setEditingCaseItem] = useState(null);
  const [isCaseComposerOpen, setIsCaseComposerOpen] = useState(false);
  const [isPriceOpen, setIsPriceOpen] = useState(Boolean(routeState.isPriceOpen));
  const [isPricingEditorOpen, setIsPricingEditorOpen] = useState(false);
  const [editorTarget, setEditorTarget] = useState(null);
  const [textEditorTarget, setTextEditorTarget] = useState(null);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [publishStatus, setPublishStatus] = useState('idle');
  const [saveLocalStatus, setSaveLocalStatus] = useState('idle');
  const [isLoading, setIsLoading] = useState(true);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [studioSelectionKey, setStudioSelectionKey] = useState(null);
  const [projectHandle, setProjectHandle] = useState(null);
  const [siteConfig, setSiteConfig] = useState(initialSiteConfig);
  const [tagsConfig, setTagsConfig] = useState(() => loadEditableData('portfolio-tags-json', initialTags));
  const [videoItems, setVideoItems] = useState(() => decorateItems(initialVideos, 'video'));
  const [musicItems, setMusicItems] = useState(() => decorateItems(initialMusic, 'music'));
  const [pricing, setPricing] = useState(() => loadEditableData('portfolio-pricing-json', initialPricing));
  const [sectionCopy, setSectionCopy] = useState(() => loadEditableData('portfolio-section-copy', initialSectionCopy));
  const [palette, setPalette] = useState(() => normalizePalette(loadEditableData(paletteStorageKey, activePalette)));
  const [blogPosts, setBlogPosts] = useState(() => cleanLegacyBlogSamples(loadEditableData('portfolio-blog-json', [])));
  const [blogLoaded, setBlogLoaded] = useState(false);
  const blogFetchStartedRef = useRef(false);
  const [galleryItems, setGalleryItems] = useState(() =>
    normalizeGalleryCollection(loadEditableData('portfolio-gallery-json', initialGalleryItems)),
  );
  const [homeCards, setHomeCards] = useState(loadHomeCards);
  const [softwareCards, setSoftwareCards] = useState(loadSoftwareCards);
  const [fonts, setFonts] = useState(() => loadEditableData('portfolio-fonts-json', initialFonts));
  const [priceCategories, setPriceCategories] = useState(() => {
    const current = loadEditableData('portfolio-price-categories-v2', null);
    if (Array.isArray(current)) return current;
    const saved = loadEditableData('portfolio-price-categories', initialPriceCategories);
    const training = initialPriceCategories.find(row => row.id === 'training');
    if (!training || saved.some(row => row.id === training.id)) return saved;
    const next = [...saved];
    const contact = next.findIndex(row => row.kind === 'contact');
    next.splice(contact < 0 ? next.length : contact, 0, training);
    return next;
  });
  const [activePriceCategory, setActivePriceCategory] = useState(() => {
    if (typeof window === 'undefined' || routeState.section !== 'price' || window.location.hash !== '#training') return null;
    return priceCategories.find(row => row.id === 'training') || null;
  });
  const [activePlugin, setActivePlugin] = useState(routeState.pluginId || '');
  const [formEditorTarget, setFormEditorTarget] = useState(null);
  const [pageCopy, setPageCopy] = useState(() => loadEditableData('portfolio-page-copy', initialPageCopy));
  const [isRouteNotFound, setIsRouteNotFound] = useState(Boolean(routeState.isNotFound));

  const [studioEnabled, setStudioEnabled] = useState(() => studioInitiallyEnabled());
  // Publish (deploy) works everywhere the studio is on: locally via the Vite
  // endpoints, on the live site via the VPS publish service. "Save local"
  // (write source files without deploying) only makes sense on the dev server.
  const canPublish = studioEnabled;
  const canSaveLocal = useMemo(() => isLocalPublishAvailable(), []);

  // Unlock the studio on the live site: ?studio=1 prompts for the key, which is
  // verified against the backend before the editing UI appears. A random
  // visitor who appends ?studio=1 without the key just sees the normal site.
  useEffect(() => {
    if (isLocalPublishAvailable() || !isStudioModeEnabled() || isStudioKeyVerified()) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const token = promptStudioPublishToken();
      if (!token || cancelled) return;
      const ok = await verifyStudioKey(token);
      if (cancelled) return;
      if (ok) {
        try { sessionStorage.setItem('studio-verified', '1'); } catch { /* ignore */ }
        setStudioEnabled(true);
      } else {
        setStudioPublishToken('');
        window.alert('Неверный ключ — студия не открыта.');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setIsLoading(false), LOADING_DELAY);
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    applyPalette(palette);
  }, [palette]);

  useEffect(() => {
    saveEditableData('portfolio-tags-json', tagsConfig);
  }, [tagsConfig]);

  // blog.json is large (~1.6 MB), so it is fetched lazily \u2014 only when the blog
  // is actually needed (section opened, a /blog/:id deep link, or an open post).
  // This keeps it off the critical path for every other page.
  const needBlog = activeSection === 'blog' || Boolean(routeState.blogId) || Boolean(activeBlogPost);
  useEffect(() => {
    if (!needBlog || blogFetchStartedRef.current) {
      return undefined;
    }
    blogFetchStartedRef.current = true;
    let cancelled = false;

    fetch(withBase('/data/blog.json'))
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((text) => {
        if (cancelled) {
          return;
        }

        const parsed = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
        const initialBlogPosts = Array.isArray(parsed) ? parsed : [];
        const savedPosts = loadEditableData('portfolio-blog-json', initialBlogPosts);
        const posts = mergeBlogPostsWithSource(initialBlogPosts, savedPosts);
        // Only owners (studio mode) persist edits; visitors shouldn't cache the
        // whole blog into localStorage (risks the storage quota).
        if (studioEnabled) {
          saveEditableData('portfolio-blog-json', posts);
        }
        setBlogPosts(posts);
        setBlogLoaded(true);
      })
      .catch(() => {
        // keep empty list when json is unavailable
        if (!cancelled) {
          setBlogLoaded(true);
        }
      });

    return () => {
      cancelled = true;
      blogFetchStartedRef.current = false;
    };
  }, [needBlog, studioEnabled]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    function handlePopState() {
      setRouteState(parseRoute(window.location));
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // URL — источник истины для языка: /en/* → en, всё остальное → ru. Держим
  // состояние языка в синхроне с адресом (back/forward, прямой заход, смена).
  useEffect(() => {
    if (routeState.language && routeState.language !== language) {
      setLanguage(routeState.language);
    }
  }, [routeState.language, language, setLanguage]);

  const sectionVisibility = useMemo(
    () => normalizeSectionsConfig(siteConfig.sections),
    [siteConfig.sections],
  );
  const allWorks = useMemo(() => sortWorks([...videoItems, ...musicItems]), [videoItems, musicItems]);
  const tagsMap = useMemo(() => new Map(tagsConfig.map((tag) => [tag.slug, tag])), [tagsConfig]);
  const visibleSections = useMemo(() => sectionVisibility, [sectionVisibility]);
  const studioSelectedItem = useMemo(
    () => allWorks.find((item) => item._studioKey === studioSelectionKey) ?? null,
    [allWorks, studioSelectionKey],
  );

  const isCovers = activeSection === 'covers';
  const portfolioWorks = useMemo(() => allWorks.filter(item =>
    item.type === (isCovers ? 'music' : 'video')
  ), [allWorks, isCovers]);
  const portfolioTags = useMemo(() => {
    const tags = isCovers ? [
      { slug: 'featured', ru: 'Избранное', en: 'Featured' },
      { slug: 'light-accent', ru: 'Световые акценты', en: 'Light accents' },
      { slug: 'cinematic', ru: 'Кинематографичные', en: 'Cinematic' },
      { slug: 'clean', ru: 'Минимализм', en: 'Minimal' },
    ] : tagsConfig;
    return tags.filter(tag => filterWorks(portfolioWorks, '', [tag.slug], tagsMap).length > 0);
  }, [portfolioWorks, tagsConfig, tagsMap, isCovers]);
  const filteredWorks = useMemo(
    () => filterWorks(portfolioWorks, query, selectedTags, tagsMap),
    [portfolioWorks, query, selectedTags, tagsMap],
  );
  const coverService = pricing.services?.find(item => item.enName === 'Music cover' || item.ruName === 'Музыкальная обложка');
  const featuredFilteredWorks = useMemo(() => filteredWorks.filter((item) => item.featured), [filteredWorks]);
  const regularFilteredWorks = useMemo(() => filteredWorks.filter((item) => !item.featured), [filteredWorks]);
  const filteredBlogPosts = useMemo(() => filterEditorialItems(blogPosts, query), [blogPosts, query]);
  const filteredGalleryItems = useMemo(() => filterEditorialItems(galleryItems, query), [galleryItems, query]);
  const filteredDesignItems = useMemo(() => {
    // «Все» показывает всё, КРОМЕ реставрации — она появляется только когда её
    // явно выбрали в фильтре (реставрация — сервисная категория, не портфолио).
    const base = activeDesignCategory === 'all'
      ? filteredGalleryItems.filter((item) => normalizeDesignCategory(item.designCategory) !== 'restoration')
      : filteredGalleryItems.filter((item) => normalizeDesignCategory(item.designCategory) === activeDesignCategory);
    // Featured items always float to the top, preserving order otherwise (stable sort).
    return base
      .map((item, index) => ({ item, index }))
      .sort((a, b) => (Number(Boolean(b.item.featured)) - Number(Boolean(a.item.featured))) || (a.index - b.index))
      .map((entry) => entry.item);
  }, [activeDesignCategory, filteredGalleryItems]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    routeSyncRef.current = true;

    const nextQuery = routeState.query || '';
    const nextTags = Array.isArray(routeState.tags) ? routeState.tags : [];
    const nextDesignCategory = normalizeDesignCategory(routeState.designCategory || 'all');
    const nextWork = routeState.workId ? allWorks.find((item) => item.id === routeState.workId) ?? null : null;
    const targetSection = routeState.workId
      ? (nextWork?.type === 'music' ? 'covers' : 'previews')
      : routeState.blogId
        ? 'blog'
        : routeState.galleryId
          ? 'gallery'
          : routeState.section;
    const normalizedSection = isSectionKnown(targetSection) ? targetSection : 'home';
    // Студия инструментов (/tools) не управляется конфигом видимости секций —
    // это отдельный саб-бренд, всегда доступный.
    const sectionAllowed = normalizedSection === 'tools' ? true : Boolean(visibleSections[normalizedSection]);

    const nextBlog = routeState.blogId ? blogPosts.find((post) => post.id === routeState.blogId) ?? null : null;
    const nextGallery = routeState.galleryId
      ? galleryItems.find((item) => item.id === routeState.galleryId) ?? null
      : null;
    // Кейсы (large-projects) открываются как кейс (BlogModal), обычные элементы — как модалка галереи.
    const nextIsCase = nextGallery
      ? normalizeDesignCategory(nextGallery.designCategory) === 'large-projects'
      : false;

    const hasMissingLinkedEntity = Boolean(
      (routeState.workId && !nextWork)
      // A blog deep-link isn't "missing" until blog.json has actually loaded —
      // otherwise lazy loading would 404 the post before it arrives.
      || (routeState.blogId && !nextBlog && blogLoaded)
      || (routeState.galleryId && !nextGallery),
    );

    setQuery(nextQuery);
    setSelectedTags(nextTags);
    setActiveDesignCategory(nextDesignCategory);

    if (sectionAllowed && !routeState.isNotFound && !hasMissingLinkedEntity) {
      setActiveSection(normalizedSection);
      setActiveItem(nextWork);
      setActiveBlogPost(nextBlog);
      setActiveGalleryItem(nextIsCase ? null : nextGallery);
      setActiveCaseItem(nextIsCase ? nextGallery : null);
      setActivePlugin(normalizedSection === 'plugins' ? (routeState.pluginId || '') : '');
      setIsPriceOpen(Boolean(routeState.isPriceOpen));
      setIsRouteNotFound(false);
    } else {
      setActiveSection('home');
      setActiveItem(null);
      setActiveBlogPost(null);
      setActiveGalleryItem(null);
      setActiveCaseItem(null);
      setActivePlugin('');
      setIsPriceOpen(false);
      setIsRouteNotFound(true);
    }

    const timerId = window.setTimeout(() => {
      routeSyncRef.current = false;
    }, 0);

    return () => window.clearTimeout(timerId);
  }, [allWorks, blogPosts, blogLoaded, galleryItems, routeState, visibleSections]);

  useEffect(() => {
    if (typeof window === 'undefined' || routeSyncRef.current || isRouteNotFound) {
      return;
    }

    // Студия инструментов сама управляет своим URL (/tools, /tools/:slug) —
    // не даём общему синхронизатору перетереть путь на голый /tools.
    if (activeSection === 'tools' || (activeSection === 'fonts' &&
        /[?&](order|paid)=/.test(window.location.search))) {
      return;
    }

    const url = buildUrl({
      section: activeSection,
      query,
      tags: selectedTags,
      workId: activeItem?.id || '',
      blogId: activeBlogPost?.id || '',
      galleryId: activeGalleryItem?.id || activeCaseItem?.id || '',
      pluginId: activeSection === 'plugins' ? activePlugin : '',
      designCategory: activeDesignCategory,
      isPriceOpen,
      language,
    });
    const currentUrl = `${window.location.pathname}${window.location.search}`;

    if (url !== currentUrl) {
      window.history.replaceState({}, '', url);
      setRouteState(parseRoute(window.location));
    }
  }, [
    activeBlogPost?.id,
    activeGalleryItem?.id,
    activeCaseItem?.id,
    activeItem?.id,
    activePlugin,
    activeSection,
    isPriceOpen,
    isRouteNotFound,
    query,
    selectedTags,
    activeDesignCategory,
    language,
  ]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }

    const shouldNoIndex = studioEnabled || isRouteNotFound || (activeSection !== 'tools' && !visibleSections[activeSection]);
    robotsMeta.setAttribute('content', shouldNoIndex ? 'noindex, nofollow' : 'index, follow');
  }, [activeSection, isRouteNotFound, studioEnabled, visibleSections]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    // Студия инструментов сама управляет <title> и мета — не перетираем.
    if (activeSection === 'tools') {
      document.documentElement.lang = language;
      return;
    }

    document.documentElement.lang = language;

    const localizedSiteName = siteConfig.siteName?.[language] || siteConfig.siteName?.ru || 'Vetor Studio';
    const localizedTagline = siteConfig.siteTagline?.[language] || siteConfig.siteTagline?.ru || '';
    const remoteNote = language === 'ru'
      ? 'Работаем удаленно по России и за ее пределами.'
      : 'Working remotely across Russia and worldwide.';
    const suffix = ` | ${localizedSiteName}`;
    const normalizedQuery = query.trim();
    const localizedTagLabels = selectedTags
      .map((slug) => {
        const tag = tagsMap.get(slug);
        return tag?.[language] || tag?.ru || tag?.en || slug;
      })
      .filter(Boolean);
    const tagsHuman = localizedTagLabels.join(', ');
    const hasTagFilter = localizedTagLabels.length > 0;
    const hasSearchQuery = Boolean(normalizedQuery);
    const brandBoost = language === 'ru' ? 'Vetor Studio (Ветор)' : 'Vetor Studio';

    let title = localizedSiteName;
    let description = [localizedTagline, remoteNote].filter(Boolean).join(' ');

    if (isRouteNotFound) {
      title = language === 'ru' ? `Страница не найдена${suffix}` : `Page not found${suffix}`;
      description = language === 'ru'
        ? 'Запрошенная страница недоступна, скрыта или была перемещена.'
        : 'The requested page is unavailable, hidden, or moved.';
    } else if (activeItem) {
      const itemTitle = activeItem[language === 'ru' ? 'ruTitle' : 'enTitle'] || localizedSiteName;
      const itemAuthor = activeItem.type === 'video' ? activeItem.channelName : activeItem.artistName;
      title = `${itemTitle}${suffix}`;
      description = [itemAuthor, localizedTagline].filter(Boolean).join('. ');
    } else if (activeBlogPost) {
      const postTitle = activeBlogPost[language === 'ru' ? 'ruTitle' : 'enTitle'] || localizedSiteName;
      const postDescription = activeBlogPost[language === 'ru' ? 'ruDescription' : 'enDescription'];
      title = `${postTitle}${suffix}`;
      description = postDescription || localizedTagline;
    } else if (activeGalleryItem) {
      const galleryTitle = activeGalleryItem[language === 'ru' ? 'ruTitle' : 'enTitle'] || localizedSiteName;
      const galleryDescription = activeGalleryItem[language === 'ru' ? 'ruDescription' : 'enDescription'];
      title = `${galleryTitle}${suffix}`;
      description = galleryDescription || localizedTagline;
    } else if (activeCaseItem) {
      const caseTitle = activeCaseItem[language === 'ru' ? 'ruTitle' : 'enTitle'] || localizedSiteName;
      const caseDescription = activeCaseItem[language === 'ru' ? 'ruDescription' : 'enDescription'];
      title = `${caseTitle}${suffix}`;
      description = caseDescription || localizedTagline;
    } else if (activeSection === 'blog') {
      title = language === 'ru' ? `Блог о дизайне, превью и брендинге${suffix}` : `Design, thumbnails & branding blog${suffix}`;
      description = language === 'ru'
        ? 'Публикации, процессы и разборы по превью, дизайну и упаковке медиа-проектов.'
        : 'Posts, process notes, and breakdowns on thumbnails, design, and media packaging.';
    } else if (activeSection === 'gallery') {
      const categorySeo = language === 'ru' ? {
        restoration: {
          title: `Реставрация старых фото на заказ${suffix}`,
          description: 'Реставрация старых и повреждённых фотографий: восстановление, ЧБ и колоризация. Закажите реставрацию фото в студии Vetor.',
        },
        'large-projects': {
          title: `Крупные проекты и брендинг под ключ${suffix}`,
          description: 'Крупные проекты студии Vetor: фирменный стиль, брендинг и комплексное оформление под ключ.',
        },
      } : {};
      const catSeo = categorySeo[activeDesignCategory];
      if (catSeo) {
        title = catSeo.title;
        description = catSeo.description;
      } else {
        title = language === 'ru' ? `Дизайн на заказ — логотипы, фирменный стиль, оформление${suffix}` : `Design${suffix}`;
        description = language === 'ru'
          ? 'Дизайн на заказ: логотипы, визитки, фирменный стиль, оформление YouTube-каналов и стикеры. Студия дизайна Vetor.'
          : 'Vetor design portfolio: logos, business cards, brand identity, YouTube packaging, and stickers.';
      }
    } else if (activeSection === 'previews') {
      title = (language === 'ru' ? 'Заказать превью для YouTube' : 'Custom YouTube thumbnails') + suffix;
      description = language === 'ru'
        ? 'Примеры превью для роликов на YouTube. Посмотрите работы Vetor, выберите разовое оформление или пакет на месяц.'
        : 'Explore YouTube thumbnails by Vetor Studio and choose an individual design or a monthly plan.';
    } else if (activeSection === 'covers') {
      title = (language === 'ru' ? 'Музыкальные обложки для синглов и альбомов' : 'Music covers for singles and albums') + suffix;
      description = language === 'ru'
        ? 'Посмотрите обложки треков, синглов, EP и альбомов из портфолио Vetor Studio. Найдите работу по артисту и обсудите оформление своего релиза.'
        : 'Explore cover art for singles, EPs and albums by Vetor Studio. Search by artist and discuss the artwork for your release.';
    } else if (activeSection === 'fonts') {
      title = language === 'ru'
        ? `Авторские шрифты Vetor — купить кириллические шрифты${suffix}`
        : `Vetor typefaces — buy Cyrillic fonts${suffix}`;
      description = language === 'ru'
        ? 'Vetor Knight, Vetor Variable, LifeCopy и WME с кириллицей. Шрифты в TTF и WOFF2 для личных и коммерческих проектов с персональной лицензией в PDF.'
        : 'Vetor Knight, Vetor Variable, LifeCopy and WME with Cyrillic support. TTF and WOFF2 fonts with a personalized PDF license for personal and commercial projects.';
    } else if (activeSection === 'about') {
      title = language === 'ru'
        ? `О студии — дизайнер Кирилл Шелудько, Краснодар${suffix}`
        : `About — designer Kirill Sheludko${suffix}`;
      description = language === 'ru'
        ? 'Кирилл Шелудько — основатель студии Vetor и универсальный дизайнер из Краснодара: превью, логотипы, фирменный стиль, сайты, а также плагины, CRM и автоматизация для бизнеса.'
        : 'Kirill Sheludko — founder of Vetor and a versatile designer from Krasnodar: thumbnails, logos, brand identity, websites, plus plugins, CRM and automation for business.';
    } else if (activeSection === 'privacy') {
      title = language === 'ru' ? `Политика конфиденциальности${suffix}` : `Privacy Policy${suffix}`;
      description = language === 'ru'
        ? 'Как студия Vetor обрабатывает персональные данные по ФЗ-152: какие данные, зачем, хранение и ваши права.'
        : 'How Vetor Studio processes personal data: what is collected, why, storage, and your rights.';
    } else if (activeSection === 'plugins' && activePlugin === 'resto') {
      title = language === 'ru'
        ? `Resto — реставрация старых фото и макеты для памятников${suffix}`
        : `Resto — restore old photos & build monument layouts${suffix}`;
      description = language === 'ru'
        ? 'Resto — плагин для быстрой реставрации старых фотографий и сборки макетов портретов на памятники. Доступ по подписке через Telegram-бот @VetorPluginBOT.'
        : 'Resto — a plugin for fast restoration of old photos and building portrait layouts for monuments. Subscription access via the Telegram bot @VetorPluginBOT.';
    } else if (activeSection === 'plugins') {
      title = language === 'ru' ? `Софт Vetor${suffix}` : `Vetor software${suffix}`;
      description = language === 'ru'
        ? 'Программы и плагины Vetor для реставрации фото, шифрования, поиска организаций и перевода текста с экрана.'
        : 'Vetor apps and plugins for photo restoration, encryption, business search and on-screen translation.';
    } else if (activeSection === 'price' || isPriceOpen) {
      title = language === 'ru' ? `Цены на превью, логотипы, обложки и оформление${suffix}` : `Pricing: thumbnails, logos, covers & branding${suffix}`;
      description = language === 'ru'
        ? 'Прайс без созвонов: прозрачные цены на превью, обложки, баннеры и оформление канала.'
        : 'Pricing without calls: transparent rates for thumbnails, covers, banners, and channel design.';
    } else if (activeSection === 'home' && hasSearchQuery) {
      title = language === 'ru'
        ? `${normalizedQuery} — поиск работ | ${brandBoost}`
        : `${normalizedQuery} — work search | ${brandBoost}`;
      description = language === 'ru'
        ? `Результаты по запросу «${normalizedQuery}»: превью YouTube, обложки треков и дизайн-кейсы. ${brandBoost}.`
        : `Results for "${normalizedQuery}": YouTube thumbnails, music covers, and design cases by ${brandBoost}.`;
    } else if (activeSection === 'home' && hasTagFilter) {
      title = language === 'ru'
        ? `${tagsHuman} — работы и превью | ${brandBoost}`
        : `${tagsHuman} — works and thumbnails | ${brandBoost}`;
      description = language === 'ru'
        ? `Подборка работ по тегам: ${tagsHuman}. Превью, обложки и визуальный дизайн для медиа-проектов от ${brandBoost}.`
        : `Portfolio filtered by tags: ${tagsHuman}. Thumbnails, covers, and visual design by ${brandBoost}.`;
    } else {
      title = language === 'ru'
        ? 'Студия дизайна Vetor — превью YouTube, обложки, логотипы и фирменный стиль'
        : 'Vetor Design Studio — YouTube thumbnails, covers, logos & brand identity';
      description = language === 'ru'
        ? `Студия дизайна Vetor: превью YouTube, обложки треков, логотипы, фирменный стиль, стикеры и оформление каналов. ${remoteNote}`
        : `Vetor design studio: YouTube thumbnails, music covers, logos, brand identity, stickers, and channel packaging. ${remoteNote}`;
    }

    document.title = title;
    upsertMetaByName('description', description);
    upsertMetaByName(
      'keywords',
      language === 'ru'
        ? 'vetor studio, ветор, студия дизайна, превью youtube, обложка трека, логотип, фирменный стиль, оформление канала, стикеры'
        : 'vetor design studio, youtube thumbnail design, music cover design, logo design, brand identity, channel branding, stickers',
    );

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }

    let canonicalDomain = (siteConfig.domain || window.location.origin).replace(/\/+$/, '');
    try {
      const normalizedDomain = new URL(canonicalDomain);
      canonicalDomain = `${normalizedDomain.protocol}//${normalizedDomain.host}`.replace(/\/+$/, '');
    } catch {
      // Keep editable value as fallback in studio mode.
    }

    // Канонический URL — только чистый путь без query: поиск (?q=), фильтры по
    // тегам (?tags=) и модалка прайса (?price=1) не должны плодить дубли в индексе.
    const canonicalUrl = `${canonicalDomain}${window.location.pathname}`;
    canonicalLink.setAttribute('href', canonicalUrl);

    // hreflang: русская версия на корне, английская под /en/, x-default → RU.
    // Держим один и тот же логический путь без языкового префикса.
    const logicalPath = window.location.pathname.replace(/^\/en(?=\/|$)/i, '') || '/';
    const ruAlternate = `${canonicalDomain}${logicalPath}`;
    const enAlternate = `${canonicalDomain}${logicalPath === '/' ? '/en' : `/en${logicalPath}`}`;
    const alternates = [
      { hreflang: 'ru', href: ruAlternate },
      { hreflang: 'en', href: enAlternate },
      { hreflang: 'x-default', href: ruAlternate },
    ];
    document.querySelectorAll('link[rel="alternate"][data-seo-hreflang]').forEach((node) => node.remove());
    for (const alternate of alternates) {
      const link = document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', alternate.hreflang);
      link.setAttribute('href', alternate.href);
      link.setAttribute('data-seo-hreflang', '1');
      document.head.appendChild(link);
    }

    upsertMetaByProperty('og:title', title);
    upsertMetaByProperty('og:description', description);
    upsertMetaByProperty('og:type', activeItem || activeBlogPost || activeGalleryItem || activeCaseItem ? 'article' : 'website');
    upsertMetaByProperty('og:url', canonicalUrl);

    upsertJsonLd('website', {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: localizedSiteName,
      alternateName: ['Vetor Studio', 'Ветор', 'Vetor'],
      url: canonicalDomain,
      inLanguage: language === 'ru' ? 'ru-RU' : 'en-US',
      publisher: {
        '@type': 'Organization',
        name: 'Vetor Studio',
        url: canonicalDomain,
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${canonicalDomain}${language === 'en' ? '/en' : ''}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    });

    upsertJsonLd('service', {
      '@context': 'https://schema.org',
      '@type': 'ProfessionalService',
      name: 'Vetor Studio',
      alternateName: 'Студия дизайна Vetor',
      url: canonicalDomain,
      image: `${canonicalDomain}/og/default.png`,
      areaServed: ['RU', 'Worldwide'],
      address: {
        '@type': 'PostalAddress',
        addressLocality: language === 'ru' ? 'Краснодар' : 'Krasnodar',
        addressCountry: 'RU',
      },
      serviceType: language === 'ru'
        ? ['Дизайн превью для YouTube', 'Обложки треков', 'Логотипы и фирменный стиль', 'Разработка шрифта', 'Реставрация фото']
        : ['YouTube thumbnail design', 'Music cover design', 'Logo & brand identity', 'Custom fonts', 'Photo restoration'],
      sameAs: [
        'https://profi.ru/profile/SheludkoKN/',
        siteConfig.contacts?.telegramUrl,
        'https://ru.pinterest.com/VetorDesignStudio/',
      ].filter(Boolean),
      email: siteConfig.contacts?.email || undefined,
      telephone: siteConfig.contacts?.phoneRaw || siteConfig.contacts?.phone || undefined,
      taxID: '233505486022',
    });

    // Breadcrumbs for the current section / open item.
    const sectionCrumb = {
      previews: [language === 'ru' ? 'Превью' : 'Thumbnails', '/previews'],
      covers: [language === 'ru' ? 'Музыкальные обложки' : 'Music covers', '/music-covers'],
      gallery: [language === 'ru' ? 'Дизайн' : 'Design', '/design'],
      blog: [language === 'ru' ? 'Блог' : 'Blog', '/blog'],
      price: [language === 'ru' ? 'Цены' : 'Pricing', '/price'],
      fonts: [language === 'ru' ? 'Шрифты' : 'Fonts', '/fonts'],
      plugins: [language === 'ru' ? 'Софт' : 'Software', '/plugins'],
    }[activeSection];
    const crumbList = [{ '@type': 'ListItem', position: 1, name: language === 'ru' ? 'Главная' : 'Home', item: canonicalDomain }];
    if (sectionCrumb) {
      crumbList.push({ '@type': 'ListItem', position: 2, name: sectionCrumb[0], item: canonicalDomain + (language === 'en' ? '/en' : '') + sectionCrumb[1] });
    }
    const openEntity = activeCaseItem || activeGalleryItem || activeBlogPost || activeItem;
    if (sectionCrumb && openEntity) {
      crumbList.push({ '@type': 'ListItem', position: 3, name: title.replace(suffix, '').trim(), item: canonicalUrl });
    }
    if (crumbList.length > 1) {
      upsertJsonLd('breadcrumb', { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbList });
    } else {
      const el = document.querySelector('script[type="application/ld+json"][data-seo-id="breadcrumb"]');
      if (el) el.remove();
    }

    // Article schema (author + dates) for open blog posts and cases — E-E-A-T + freshness.
    const article = activeBlogPost || activeCaseItem;
    if (article) {
      const cover = article.cover || article.images?.[0]?.src;
      upsertJsonLd('article', {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: title.replace(suffix, '').trim(),
        description: (article[language === 'ru' ? 'ruDescription' : 'enDescription'] || localizedTagline),
        image: cover ? `${canonicalDomain}${cover.startsWith('/') ? '' : '/'}${cover}` : undefined,
        datePublished: article.createdAt || undefined,
        dateModified: article.updatedAt || article.createdAt || undefined,
        author: { '@type': 'Person', name: 'Кирилл Шелудько', url: 'https://profi.ru/profile/SheludkoKN/' },
        publisher: { '@type': 'Organization', name: 'Vetor Studio', url: canonicalDomain },
        mainEntityOfPage: canonicalUrl,
        inLanguage: language === 'ru' ? 'ru-RU' : 'en-US',
      });
    } else {
      const el = document.querySelector('script[type="application/ld+json"][data-seo-id="article"]');
      if (el) el.remove();
    }

    if (activeSection === 'about') {
      upsertJsonLd('person', {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Кирилл Шелудько',
        jobTitle: language === 'ru' ? 'Дизайнер, основатель студии Vetor' : 'Designer, founder of Vetor studio',
        url: `${canonicalDomain}/about`,
        image: `${canonicalDomain}/owner/kirill-sheludko.png`,
        worksFor: { '@type': 'Organization', name: 'Vetor Studio', url: canonicalDomain },
        address: { '@type': 'PostalAddress', addressLocality: language === 'ru' ? 'Краснодар' : 'Krasnodar', addressCountry: 'RU' },
        knowsAbout: language === 'ru'
          ? ['Дизайн превью для YouTube', 'Логотипы и фирменный стиль', 'Разработка сайтов', 'Плагины и CRM', 'Автоматизация']
          : ['YouTube thumbnail design', 'Logos and brand identity', 'Web development', 'Plugins and CRM', 'Automation'],
        sameAs: ['https://profi.ru/profile/SheludkoKN/', siteConfig.contacts?.telegramUrl].filter(Boolean),
      });
    } else {
      const el = document.querySelector('script[type="application/ld+json"][data-seo-id="person"]');
      if (el) el.remove();
    }

    if (activeSection === 'plugins' && activePlugin === 'resto') {
      const restoBot = 'https://t.me/VetorPluginBOT';
      upsertJsonLd('resto-plugin', {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Resto',
        applicationCategory: 'MultimediaApplication',
        applicationSubCategory: language === 'ru'
          ? 'Реставрация фото и макеты памятников'
          : 'Photo restoration and monument layouts',
        operatingSystem: 'Windows, macOS',
        url: `${canonicalDomain}/plugins/resto`,
        description: language === 'ru'
          ? 'Плагин Resto для быстрой реставрации старых фотографий и сборки макетов портретов на памятники. Доступ по подписке.'
          : 'Resto plugin for fast restoration of old photos and building portrait layouts for monuments. Subscription access.',
        publisher: { '@type': 'Organization', name: 'Vetor Studio', url: canonicalDomain },
        offers: {
          '@type': 'Offer',
          category: 'subscription',
          availability: 'https://schema.org/InStock',
          url: restoBot,
        },
        sameAs: [restoBot],
      });
      upsertJsonLd('resto-faq', {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: (language === 'ru'
          ? [
              ['Что такое Resto?', 'Плагин для быстрой реставрации старых фотографий и сборки макетов портретов на памятники. Он берёт на себя рутину, которую обычно делают вручную.'],
              ['Как купить и активировать Resto?', 'Оформление подписки, оплата и активация проходят в Telegram-боте @VetorPluginBOT. Отдельная лицензия на конкретный компьютер не нужна.'],
              ['Подходит ли Resto для мастерских памятников?', 'Да. Resto реставрирует портреты и собирает макеты под гравировку по готовым шаблонам — для граверов и ритуальных мастерских.'],
              ['Нужен ли мощный компьютер?', 'Нет, особых требований к железу нет. Resto работает быстро на обычных рабочих машинах.'],
            ]
          : [
              ['What is Resto?', 'A plugin for fast restoration of old photos and building portrait layouts for monuments. It takes over the routine you would otherwise do by hand.'],
              ['How do I buy and activate Resto?', 'Subscription, payment, and activation all happen in the Telegram bot @VetorPluginBOT. No per-machine license needed.'],
              ['Is Resto suitable for monument workshops?', 'Yes. Resto restores portraits and assembles engraving-ready layouts from templates, built for engravers and memorial workshops.'],
              ['Do I need a powerful computer?', 'No special hardware requirements. Resto runs fast on ordinary work machines.'],
            ]
        ).map(([q, a]) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      });
    } else {
      for (const id of ['resto-plugin', 'resto-faq']) {
        const el = document.querySelector(`script[type="application/ld+json"][data-seo-id="${id}"]`);
        if (el) el.remove();
      }
    }

    if (activeSection === 'price' || isPriceOpen) {
      upsertJsonLd('price-faq', {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: (language === 'ru'
          ? [
              ['Какие сроки на работу?', 'Одиночное превью — обычно 1–2 дня. Логотип, фирменный стиль или сайт — от нескольких дней до пары недель. Точный срок называем после короткого брифа.'],
              ['Сколько правок входит в стоимость?', 'В базовые форматы входят 1–2 раунда правок, в крупные проекты — больше. Всё фиксируем на старте, чтобы не было сюрпризов.'],
              ['В каком виде передаёте файлы?', 'Готовые макеты отдаём в нужных форматах: PNG/JPG, PDF, при необходимости — исходники. Передаём через облако или Telegram.'],
              ['Как начать работу?', 'Напишите в Telegram или WhatsApp и опишите задачу. Согласуем формат, сроки и стоимость — и стартуем, без обязательных созвонов.'],
            ]
          : [
              ['What are the timelines?', 'A single thumbnail usually takes 1–2 days; a logo, brand identity, or website — from a few days to a couple of weeks. We confirm exact timing after a short brief.'],
              ['How many revisions are included?', 'Basic formats include 1–2 revision rounds; larger projects include more. We fix this upfront.'],
              ['How do you deliver the files?', 'Final artwork is delivered in the needed formats: PNG/JPG, PDF, and source files on request — via cloud or Telegram.'],
              ['How do we start?', 'Message us on Telegram or WhatsApp and describe the task. We agree on scope, timing, and price — and start, with no mandatory calls.'],
            ]
        ).map(([q, a]) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      });
    } else {
      const el = document.querySelector('script[type="application/ld+json"][data-seo-id="price-faq"]');
      if (el) el.remove();
    }
  }, [
    activeBlogPost,
    activeGalleryItem,
    activeCaseItem,
    activeItem,
    activePlugin,
    activeSection,
    activeDesignCategory,
    isPriceOpen,
    isRouteNotFound,
    language,
    query,
    selectedTags,
    tagsMap,
    siteConfig.contacts,
    siteConfig.domain,
    siteConfig.siteName,
    siteConfig.siteTagline,
  ]);

  function handleQueryChange(nextQuery) {
    setIsRouteNotFound(false);
    setQuery(nextQuery);
  }

  function handleToggleTag(tagSlug) {
    setIsRouteNotFound(false);
    setSelectedTags((current) =>
      current.includes(tagSlug)
        ? current.filter((slug) => slug !== tagSlug)
        : [...current, tagSlug],
    );
  }

  function handleResetFilters() {
    setIsRouteNotFound(false);
    setQuery('');
    setSelectedTags([]);
  }

  function handleSectionChange(nextSection) {
    if (!visibleSections[nextSection]) {
      setIsRouteNotFound(true);
      return;
    }

    if (nextSection === 'home' || isCovers || activeSection === 'previews') {
      setQuery('');
      setSelectedTags([]);
    }
    setIsRouteNotFound(false);
    setActiveItem(null);
    setActiveBlogPost(null);
    setActiveGalleryItem(null);
    setActiveCaseItem(null);
    setActivePlugin('');

    setActivePriceCategory(null);

    if (nextSection === 'price') {
      setActiveSection('price');
      setIsPriceOpen(false);
      return;
    }

    setActiveSection(nextSection);
    setIsPriceOpen(false);
  }

  function handleOpenPriceCategory(category) {
    if (!category) {
      return;
    }
    if (category.kind === 'thumbnails') {
      setIsPriceOpen(true);
      return;
    }
    if (category.kind === 'contact') {
      return;
    }
    setActivePriceCategory(category);
  }

  function handleOpenFontPrice() {
    const category = priceCategories.find((item) => item.id === 'font');
    if (category) {
      setActivePriceCategory(category);
    } else {
      handleSectionChange('price');
    }
  }

  function handleOpenPlugin(slug) {
    setIsRouteNotFound(false);
    setActiveItem(null);
    setActiveBlogPost(null);
    setActiveGalleryItem(null);
    setActiveCaseItem(null);
    setActivePriceCategory(null);
    setIsPriceOpen(false);
    setActiveSection('plugins');
    setActivePlugin(slug);
  }

  function buildPluginHref(slug) {
    return buildUrl({ section: 'plugins', pluginId: slug, language });
  }

  function handleSavePriceCategories(nextCategories) {
    saveEditableData('portfolio-price-categories-v2', nextCategories);
    setPriceCategories(nextCategories);
  }

  const homeSectionOptions = [
    { value: 'previews', label: 'Превью' },
    { value: 'covers', label: 'Музыкальные обложки' },
    { value: 'gallery', label: 'Дизайн' },
    { value: 'fonts', label: 'Шрифты' },
    { value: 'plugins', label: 'Софт' },
    { value: 'blog', label: 'Блог' },
    { value: 'price', label: 'Цены' },
  ];

  function upsertById(list, item, idKey) {
    const exists = list.some((entry) => entry[idKey] === item[idKey]);
    return exists ? list.map((entry) => (entry[idKey] === item[idKey] ? item : entry)) : [...list, item];
  }

  // --- Home cards ---
  function openHomeCardEditor(card) {
    const isNew = !card;
    const value = card || { key: `card-${Date.now()}`, section: 'previews', ruTitle: '', ruSubtitle: '', image: '', accentColor: '#ff8a3d' };
    setFormEditorTarget({
      title: isNew ? 'Новая карточка главной' : `Карточка: ${value.ruTitle || value.key}`,
      value,
      fields: [
        { key: 'ruTitle', label: 'Заголовок', type: 'text' },
        { key: 'ruSubtitle', label: 'Подзаголовок', type: 'text' },
        { key: 'section', label: 'Куда ведёт', type: 'select', options: homeSectionOptions },
        { key: 'image', label: 'Картинка', type: 'image', hint: 'загрузи файл или укажи путь в /public' },
        { key: 'accentColor', label: 'Акцент', type: 'color' },
      ],
      onSave: (next) => {
        setHomeCards((current) => {
          const updated = upsertById(current, next, 'key');
          saveEditableData('portfolio-home-cards', updated);
          return updated;
        });
      },
    });
  }

  function deleteHomeCard(card) {
    if (!window.confirm(`Удалить карточку "${card.ruTitle || card.key}"?`)) return;
    setHomeCards((current) => {
      const updated = current.filter((c) => c.key !== card.key);
      saveEditableData('portfolio-home-cards', updated);
      return updated;
    });
  }

  // --- Software cards (софт) ---
  // Stored inside siteConfig at publish time (see buildStudioPayload) so they
  // ride through the already-supported siteConfig key — no new backend mapping.
  function openSoftwareCardEditor(card) {
    const isNew = !card;
    const value = card || {
      slug: `soft-${Date.now()}`, ruTitle: '', enTitle: '', ruSubtitle: '', enSubtitle: '',
      ruBadge: '', enBadge: '', image: '', accentColor: '#9ae923', externalUrl: '',
    };
    setFormEditorTarget({
      title: isNew ? 'Новая карточка софта' : `Софт: ${value.ruTitle || value.slug}`,
      value,
      fields: [
        { key: 'image', label: 'Картинка', type: 'image', hint: 'загрузи файл или укажи путь в /public' },
        { key: 'ruTitle', label: 'Название (RU)', type: 'text' },
        { key: 'enTitle', label: 'Название (EN)', type: 'text' },
        { key: 'ruSubtitle', label: 'Описание (RU)', type: 'textarea' },
        { key: 'enSubtitle', label: 'Описание (EN)', type: 'textarea' },
        { key: 'ruBadge', label: 'Плашка (RU)', type: 'text', hint: 'напр. «Плагин для Photoshop»' },
        { key: 'enBadge', label: 'Плашка (EN)', type: 'text' },
        { key: 'externalUrl', label: 'Ссылка (GitHub / скачать)', type: 'text', hint: value.linkType === 'github' ? 'Пока ссылка пуста, карточка показывается как анонс. Вставьте адрес репозитория GitHub, чтобы открыть переход.' : 'пусто → внутренняя страница /plugins/<slug>' },
        { key: 'isDownload', label: 'Кнопка «Скачать» (прямая загрузка, иконка загрузки вместо GitHub)', type: 'boolean' },
        { key: 'ruLinkLabel', label: 'Подпись кнопки (RU)', type: 'text', hint: 'пусто → «Скачать» или «GitHub» автоматически' },
        { key: 'enLinkLabel', label: 'Подпись кнопки (EN)', type: 'text', hint: 'пусто → «Download» / «GitHub»' },
        { key: 'accentColor', label: 'Акцент', type: 'color' },
      ],
      onSave: (next) => {
        setSoftwareCards((current) => {
          const updated = upsertById(current, next, 'slug');
          saveEditableData(softwareDraftKey, updated);
          return updated;
        });
      },
    });
  }

  function deleteSoftwareCard(card) {
    if (!window.confirm(`Удалить карточку "${card.ruTitle || card.slug}"?`)) return;
    setSoftwareCards((current) => {
      const updated = current.filter((c) => c.slug !== card.slug);
      saveEditableData(softwareDraftKey, updated);
      return updated;
    });
  }

  // --- Price categories ---
  function openPriceCategoryEditor(category) {
    const isNew = !category;
    const value = category || {
      id: `cat-${Date.now()}`, kind: 'generic', ruTitle: '', ruSubtitle: '', image: '', accentColor: '#ff8a3d',
      detail: { ruDescription: '', rows: [], ruNote: '' },
    };
    setFormEditorTarget({
      title: isNew ? 'Новая категория цен' : `Категория: ${value.ruTitle || value.id}`,
      value,
      fields: [
        { key: 'ruTitle', label: 'Заголовок', type: 'text' },
        { key: 'ruSubtitle', label: 'Подзаголовок', type: 'text' },
        { key: 'kind', label: 'Тип', type: 'select', options: [
          { value: 'generic', label: 'Обычная (таблица цен)' },
          { value: 'restoration', label: 'Реставрация (со слайдером)' },
          { value: 'thumbnails', label: 'Превью (готовый прайс)' },
          { value: 'contact', label: 'Плашка «Напишите нам»' },
        ] },
        { key: 'image', label: 'Картинка', type: 'text', hint: 'путь в /public' },
        { key: 'accentColor', label: 'Акцент', type: 'color' },
        { key: 'detail.ruDescription', label: 'Описание', type: 'textarea' },
        { key: 'detail.ruNote', label: 'Примечание внизу', type: 'textarea' },
      ],
      rowsConfig: {
        path: 'detail.rows',
        label: 'Строки прайса',
        addLabel: 'Добавить строку',
        itemFields: [
          { key: 'ruName', label: 'Название', type: 'text' },
          { key: 'ruDescription', label: 'Описание', type: 'text' },
          { key: 'price', label: 'Цена', type: 'text' },
        ],
      },
      onSave: (next) => {
        setPriceCategories((current) => {
          const updated = upsertById(current, next, 'id');
          saveEditableData('portfolio-price-categories-v2', updated);
          return updated;
        });
      },
    });
  }

  function deletePriceCategory(category) {
    if (!window.confirm(`Удалить категорию "${category.ruTitle || category.id}"?`)) return;
    setPriceCategories((current) => {
      const updated = current.filter((c) => c.id !== category.id);
      saveEditableData('portfolio-price-categories-v2', updated);
      return updated;
    });
  }

  // --- Fonts ---
  function openFontEditor(font) {
    const isNew = !font;
    const value = font || { id: `font-${Date.now()}`, name: '', ruStyle: '', ruDescription: '', specimen: '', accentColor: '#f5c84c' };
    setFormEditorTarget({
      title: isNew ? 'Новый шрифт' : `Шрифт: ${value.name || value.id}`,
      value,
      fields: [
        { key: 'name', label: 'Название', type: 'text' },
        { key: 'ruStyle', label: 'Стиль (тег)', type: 'text' },
        { key: 'ruDescription', label: 'Описание', type: 'textarea' },
        { key: 'specimen', label: 'Образец (картинка)', type: 'text', hint: 'путь в /public, напр. /fonts/lifecopy.png' },
        { key: 'accentColor', label: 'Акцент', type: 'color' },
      ],
      onSave: (next) => {
        setFonts((current) => {
          const updated = upsertById(current, next, 'id');
          saveEditableData('portfolio-fonts-json', updated);
          return updated;
        });
      },
    });
  }

  function deleteFont(font) {
    if (!window.confirm(`Удалить шрифт "${font.name || font.id}"?`)) return;
    setFonts((current) => {
      const updated = current.filter((f) => f.id !== font.id);
      saveEditableData('portfolio-fonts-json', updated);
      return updated;
    });
  }

  // --- Page headings ---
  function openPageCopyEditor(pageKey, pageLabel) {
    setFormEditorTarget({
      title: `Заголовок: ${pageLabel}`,
      value: pageCopy[pageKey] || { eyebrow: '', title: '', lead: '' },
      fields: [
        { key: 'eyebrow', label: 'Надзаголовок (маленький)', type: 'text' },
        { key: 'title', label: 'Заголовок (H1)', type: 'text' },
        { key: 'lead', label: 'Подводка', type: 'textarea' },
      ],
      onSave: (next) => {
        setPageCopy((current) => {
          const updated = { ...current, [pageKey]: next };
          saveEditableData('portfolio-page-copy', updated);
          return updated;
        });
      },
    });
  }

  function handleOpenWork(item) {
    setIsRouteNotFound(false);
    setActiveSection(item.type === 'music' ? 'covers' : 'previews');
    setActiveBlogPost(null);
    setActiveGalleryItem(null);
    setIsPriceOpen(false);
    setActiveItem(item);
  }

  function handleOpenBlogPost(post) {
    setIsRouteNotFound(false);
    setActiveSection('blog');
    setActiveItem(null);
    setActiveGalleryItem(null);
    setIsPriceOpen(false);
    setActiveBlogPost(post);
  }

  function handleOpenGalleryItem(item) {
    setIsRouteNotFound(false);
    setActiveSection('gallery');
    setActiveItem(null);
    setActiveBlogPost(null);
    setIsPriceOpen(false);
    setActiveDesignCategory(normalizeDesignCategory(item?.designCategory || 'all'));
    setActiveGalleryItem(item);
  }

  function handleCloseWork() {
    setActiveItem(null);
  }

  function handleCloseBlogPost() {
    setActiveBlogPost(null);
  }

  function handleCloseGalleryItem() {
    setActiveGalleryItem(null);
  }

  function handleOpenPrice() {
    // Прайс превью — это модалка (PriceModal). Секцию НЕ меняем, чтобы URL был
    // текущий путь + ?price=1 и корректно восстанавливался (иначе редирект на /price).
    setIsRouteNotFound(false);
    setActiveItem(null);
    setActiveBlogPost(null);
    setActiveGalleryItem(null);
    setActiveCaseItem(null);
    setActivePriceCategory(null);
    setIsPriceOpen(true);
  }

  function handleClosePrice() {
    setIsPriceOpen(false);
  }

  function handleOpenStudioForNew() {
    setStudioSelectionKey(null);
    setIsStudioOpen(true);
  }

  function handleOpenStudioForItem(item) {
    setActiveItem(null);
    setStudioSelectionKey(item._studioKey);
    setIsStudioOpen(true);
  }

  function openBlogComposer(post = null) {
    setEditingBlogPost(post);
    setIsBlogComposerOpen(true);
  }

  function handleSaveBlogPost(nextPost) {
    setBlogPosts((current) => {
      const exists = current.some((post) => post.id === nextPost.id);
      const nextPosts = exists
        ? current.map((post) => (post.id === nextPost.id ? nextPost : post))
        : [nextPost, ...current];

      saveEditableData('portfolio-blog-json', nextPosts);
      return nextPosts;
    });

    setActiveBlogPost((current) => (current?.id === nextPost.id ? nextPost : current));
  }

  function openJsonEditor(title, value, storageKey, onSave) {
    setEditorTarget({
      title,
      value,
      onSave: (nextValue) => {
        saveEditableData(storageKey, nextValue);
        onSave(nextValue);
      },
    });
  }

  function openSectionTextEditor(sectionKey) {
    const sectionNames = {
      ru: {
        promo: 'Прайс-плашка',
        gallery: 'Дизайн',
        blog: 'Блог',
      },
      en: {
        promo: 'Pricing banner',
        gallery: 'Design',
        blog: 'Blog',
      },
    };
    const title = language === 'ru'
      ? `Текст плашки: ${sectionNames.ru[sectionKey] || sectionKey}`
      : `Banner copy: ${sectionNames.en[sectionKey] || sectionKey}`;

    setTextEditorTarget({
      title,
      value: sectionCopy[sectionKey],
      fields: sectionKey === 'promo' ? ['eyebrow', 'title', 'text', 'button'] : ['eyebrow', 'title', 'text'],
      onSave: (nextValue) => {
        setSectionCopy((current) => {
          const nextCopy = {
            ...current,
            [sectionKey]: {
              ...(current[sectionKey] || {}),
              ...nextValue,
            },
          };
          saveEditableData('portfolio-section-copy', nextCopy);
          return nextCopy;
        });
      },
    });
  }

  function handleSavePalette(nextPalette) {
    const normalized = normalizePalette(nextPalette);
    saveEditableData(paletteStorageKey, normalized);
    setPalette(normalized);
  }

  function handleResetPalette() {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(paletteStorageKey);
    }

    setPalette(defaultPalette);
  }

  function handleSavePricing(nextPricing) {
    saveEditableData('portfolio-pricing-json', nextPricing);
    setPricing(nextPricing);
  }

  function handleSaveGalleryItem(nextItem) {
    const normalizedItem = normalizeGalleryItem(nextItem, galleryItems.length);

    setGalleryItems((current) => {
      const hasExisting = Boolean(normalizedItem.id) && current.some((item) => item.id === normalizedItem.id);
      const itemForSave = hasExisting
        ? normalizedItem
        : {
            ...normalizedItem,
            id: normalizedItem.id || createNextGalleryId(current),
            createdAt: normalizedItem.createdAt || new Date().toISOString().slice(0, 10),
          };
      const nextItems = hasExisting
        ? current.map((item) => (item.id === itemForSave.id ? itemForSave : item))
        : [itemForSave, ...current];
      saveEditableData('portfolio-gallery-json', nextItems);
      return nextItems;
    });

    setActiveGalleryItem((current) => {
      if (!current) {
        return current;
      }
      const nextId = normalizedItem.id || current.id;
      return current.id === nextId ? { ...current, ...normalizedItem } : current;
    });
  }

  function handleDeleteGalleryItem(itemToDelete) {
    const title = itemToDelete[language === 'ru' ? 'ruTitle' : 'enTitle'] || itemToDelete.id;
    const confirmed = window.confirm(language === 'ru' ? `Удалить публикацию "${title}"?` : `Delete "${title}"?`);

    if (!confirmed) {
      return;
    }

    setGalleryItems((current) => {
      const nextItems = current.filter((item) => item.id !== itemToDelete.id);
      saveEditableData('portfolio-gallery-json', nextItems);
      return nextItems;
    });

    setActiveGalleryItem((current) => (current?.id === itemToDelete.id ? null : current));
  }

  function handleCreateGalleryItem() {
    if (activeDesignCategory === 'large-projects') {
      handleCreateCase();
      return;
    }
    setEditingGalleryItem({
      id: '',
      ruTitle: '',
      enTitle: '',
      ruDescription: '',
      enDescription: '',
      ratio: 'square',
      images: [],
      createdAt: new Date().toISOString().slice(0, 10),
      designCategory: activeDesignCategory === 'all' ? 'logos' : activeDesignCategory,
      youtubeChannel: {},
      stickers: {},
    });
  }

  function handleEditDesignItem(item) {
    if (normalizeDesignCategory(item?.designCategory) === 'large-projects') {
      setEditingCaseItem(item);
      setIsCaseComposerOpen(true);
    } else {
      setEditingGalleryItem(item);
    }
  }

  function handleOpenCase(item) {
    setIsRouteNotFound(false);
    setActiveSection('gallery');
    setActiveItem(null);
    setActiveBlogPost(null);
    setActiveGalleryItem(null);
    setIsPriceOpen(false);
    setActiveDesignCategory(normalizeDesignCategory(item?.designCategory || 'all'));
    setActiveCaseItem(item);
  }

  function handleSaveCase(nextPost) {
    handleSaveGalleryItem({ ...nextPost, designCategory: 'large-projects' });
    setActiveCaseItem((current) => (current && current.id === nextPost.id ? { ...current, ...nextPost, designCategory: 'large-projects' } : current));
  }

  function handleCreateCase() {
    setEditingCaseItem(null);
    setIsCaseComposerOpen(true);
  }

  function handleCloseCaseComposer() {
    setIsCaseComposerOpen(false);
    setEditingCaseItem(null);
  }

  // Full editable dataset sent to the save/publish endpoint. The receiver
  // (Vite plugin locally, VPS backend on the live site) writes each key to its
  // data file. Keep this in sync with persistEditableData in vite.config.js.
  // Uploaded gallery images ride in as data: URLs; extract them into real files
  // (`assets`) so gallery.json keeps lightweight paths.
  async function buildStudioPayload() {
    const raw = {
      siteConfig: { ...siteConfig, softwareCards },
      tagsConfig,
      videoItems: stripStudioFields(videoItems),
      musicItems: stripStudioFields(musicItems),
      blogPosts,
      galleryItems,
      pricing,
      sectionCopy,
      palette,
      homeCards,
      fonts,
      priceCategories,
      pageCopy,
    };
    // Pull every uploaded data: URL (anywhere in the payload) out into real
    // files so the committed JSON keeps lightweight paths.
    const { value, assets } = await extractAssets(raw);
    return { ...value, assets };
  }

  async function handleSaveLocal() {
    if (saveLocalStatus === 'saving') {
      return;
    }

    // "Save local" writes source files without deploying — only meaningful on
    // the dev server. On the live site there is no local disk; use Publish.
    if (!isLocalStudioHost()) {
      window.alert('«Сохранить локально» доступно только в дев-режиме. На живом сайте используй «Опубликовать».');
      return;
    }

    setSaveLocalStatus('saving');

    try {
      const response = await fetch('/__save-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(await buildStudioPayload()),
      });
      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.message || 'Save failed');
      }

      setSaveLocalStatus('success');
      window.setTimeout(() => setSaveLocalStatus('idle'), 3000);
    } catch (error) {
      setSaveLocalStatus('error');
      window.alert(`Не удалось сохранить локально.\n\n${error.message}`);
      window.setTimeout(() => setSaveLocalStatus('idle'), 4000);
    }
  }

  async function handlePublishCloudflare() {
    if (publishStatus === 'publishing') {
      return;
    }

    const target = resolvePublishTarget('publish');
    if (target.missingToken) {
      // User dismissed the password prompt — nothing to do.
      return;
    }

    setPublishStatus('publishing');

    try {
      const response = await fetch(target.url, {
        method: 'POST',
        headers: target.headers,
        body: JSON.stringify(await buildStudioPayload()),
      });

      if (response.status === 401 || response.status === 403) {
        // Wrong publish key — forget it so the next attempt re-prompts.
        setStudioPublishToken('');
        throw new Error('Неверный ключ публикации. Попробуй ещё раз.');
      }

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.message || 'Publish failed');
      }

      setPublishStatus('success');
      window.alert(`Опубликовано: ${result.url || 'https://vetor-studio.ru/'}\n\nСайт обновится через ~2 минуты.`);
      window.setTimeout(() => setPublishStatus('idle'), 5000);
    } catch (error) {
      setPublishStatus('error');
      window.alert(`Не удалось опубликовать сайт.\n\n${error.message}`);
      window.setTimeout(() => setPublishStatus('idle'), 5000);
    }
  }

  // Смена языка = переход на зеркальный URL (/en/… ↔ /…). Язык дальше
  // подтянется из адреса эффектом синхронизации, канонические ссылки и
  // hreflang остаются корректными.
  function handleLanguageChange(next) {
    if (next !== 'ru' && next !== 'en') {
      return;
    }
    if (next === language) {
      return;
    }
    if (typeof window === 'undefined') {
      setLanguage(next);
      return;
    }
    const { pathname, search, hash } = window.location;
    const stripped = pathname.replace(/^\/en(?=\/|$)/i, '') || '/';
    const target = next === 'en' ? (stripped === '/' ? '/en' : `/en${stripped}`) : stripped;
    window.history.pushState({}, '', `${target}${search}${hash}`);
    setLanguage(next);
    setRouteState(parseRoute(window.location));
  }

  // SPA-переход по абсолютному пути (для студии инструментов и т.п.).
  function navigateTo(path) {
    if (typeof window === 'undefined') {
      return;
    }
    if (`${window.location.pathname}${window.location.search}` === path) {
      return;
    }
    window.history.pushState({}, '', path);
    setRouteState(parseRoute(window.location));
    window.scrollTo(0, 0);
  }

  function buildSectionHref(section) {
    if (section === 'price' || section === 'home' || activeSection === 'home' || isCovers || activeSection === 'previews') {
      return buildUrl({ section, language });
    }

    return buildUrl({
      section,
      query,
      tags: selectedTags,
      designCategory: section === 'gallery' ? activeDesignCategory : 'all',
      language,
    });
  }

  function buildDesignCategoryHref(categorySlug) {
    return buildUrl({
      section: 'gallery',
      query,
      designCategory: categorySlug,
      language,
    });
  }

  function buildTagHref(tagSlug) {
    const nextTags = selectedTags.includes(tagSlug)
      ? selectedTags.filter((slug) => slug !== tagSlug)
      : [...selectedTags, tagSlug];

    return buildUrl({
      section: isCovers ? 'covers' : 'previews',
      query,
      tags: nextTags,
      language,
    });
  }

  function buildResetFiltersHref() {
    return buildUrl({
      section: isCovers ? 'covers' : 'previews',
      query: '',
      tags: [],
      language,
    });
  }

  function handleGoHomeFromNotFound() {
    const fallbackSection = ['home', 'blog', 'gallery', 'price', 'plugins']
      .find((section) => visibleSections[section]) || 'home';
    setIsRouteNotFound(false);
    setQuery('');
    setSelectedTags([]);
    handleSectionChange(fallbackSection);
  }

  function handleDesignCategoryChange(categorySlug) {
    const normalized = normalizeDesignCategory(categorySlug);
    setIsRouteNotFound(false);
    if (activeSection !== 'gallery') {
      setActiveSection('gallery');
    }
    setActiveGalleryItem(null);
    setActiveDesignCategory(normalized);
  }

  const copy = {
    eyebrow: siteConfig.heroEyebrow?.[language] ?? getLocalizedText(language, 'latestLabel'),
    title: isCovers ? (language === 'ru' ? 'Музыкальные обложки' : 'Music covers')
      : (siteConfig.heroTitle?.[language] ?? siteConfig.siteName[language]),
    tagline: isCovers
      ? (language === 'ru' ? 'Обложки для синглов, EP и альбомов. Ищи по артисту или названию релиза.' : 'Cover art for singles, EPs and albums. Search by artist or release title.')
      : (language === 'ru' ? 'Ищи работы по названию видео, каналу или теме.' : 'Search by video title, channel or topic.'),
    selectedTags: getLocalizedText(language, 'selectedTags'),
    worksCount: getLocalizedText(language, 'worksCount'),
    resultsCount: getLocalizedText(language, 'resultsCount'),
    latestLabel: getLocalizedText(language, 'latestLabel'),
    loading: getLocalizedText(language, 'loading'),
    remoteWork: language === 'ru'
      ? 'Работаем удаленно по России и за ее пределами.'
      : 'Working remotely across Russia and worldwide.',
  };

  // Студия инструментов — отдельный саб-бренд со своим layout (сайдбар + свой
  // хедер), поэтому рендерим её вместо основного каркаса сайта.
  if (activeSection === 'tools') {
    return (
      <Suspense fallback={<div className="tools-boot">Загрузка…</div>}>
        <ToolsStudio
          language={language}
          onLanguageChange={handleLanguageChange}
          toolSlug={routeState.toolSlug || ''}
          onNavigate={navigateTo}
          telegramUrl={siteConfig.contacts?.telegramUrl}
          contactEmail={siteConfig.contacts?.email}
        />
      </Suspense>
    );
  }

  return (
    <div className="app-shell">
      <div className="background-orb background-orb-left" />
      <div className="background-orb background-orb-right" />

      <Header
        language={language}
        onLanguageChange={handleLanguageChange}
        query={query}
        onQueryChange={handleQueryChange}
        siteConfig={siteConfig}
        studioEnabled={studioEnabled}
        canPublish={canPublish}
        publishStatus={publishStatus}
        onPublish={handlePublishCloudflare}
        onOpenStudio={handleOpenStudioForNew}
        onOpenPalette={() => setIsPaletteOpen(true)}
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
        visibleSections={visibleSections}
        getSectionHref={buildSectionHref}
      />

      <main className="page-content">
        {isRouteNotFound && (
          <NotFoundPage language={language} onGoHome={handleGoHomeFromNotFound} />
        )}

        {!isRouteNotFound && activeSection === 'home' && (
          <HomeLauncher
            language={language}
            copy={language === 'ru' ? pageCopy.home : undefined}
            cards={homeCards}
            onSelect={section => navigateTo(buildSectionHref(section))}
            getSectionHref={buildSectionHref}
            contactUrl={siteConfig.contacts?.telegramUrl}
            studioEnabled={studioEnabled}
            onEditHeading={() => openPageCopyEditor('home', 'Главная')}
            onCreateCard={() => openHomeCardEditor(null)}
            onEditCard={openHomeCardEditor}
            onDeleteCard={deleteHomeCard}
          />
        )}

        {!isRouteNotFound && activeSection === 'price' && (
          <PriceCategoriesPage
            language={language}
            copy={pageCopy.price}
            categories={priceCategories}
            pricing={pricing}
            contactUrl={pricing.contact?.url || siteConfig.contacts?.telegramUrl}
            studioEnabled={studioEnabled}
            onEditHeading={() => openPageCopyEditor('price', 'Цены')}
            onOpenCategory={handleOpenPriceCategory}
            onCreateItem={() => openPriceCategoryEditor(null)}
            onEditItem={openPriceCategoryEditor}
            onDeleteItem={deletePriceCategory}
          />
        )}

        {!isRouteNotFound && activeSection === 'fonts' && (
          <>
            <FontsPage
              language={language}
              copy={language === 'ru' ? pageCopy.fonts : undefined}
              fonts={fonts}
              studioEnabled={studioEnabled}
              onEditHeading={() => openPageCopyEditor('fonts', 'Шрифты')}
              onCreateItem={() => openFontEditor(null)}
              onEditItem={openFontEditor}
              onDeleteItem={deleteFont}
            />
            <PromoBanner
              language={language}
              sectionCopy={FONTS_PROMO_COPY}
              onOpen={handleOpenFontPrice}
              href={buildUrl({ section: 'price', language })}
            />
          </>
        )}

        {!isRouteNotFound && activeSection === 'about' && (
          <AboutPage language={language} siteConfig={siteConfig} contactUrl={siteConfig.contacts?.telegramUrl} />
        )}

        {!isRouteNotFound && activeSection === 'privacy' && (
          <PrivacyPage language={language} />
        )}

        {!isRouteNotFound && (activeSection === 'previews' || isCovers) && (
          <>
            <div className="page-top-stack">
              <section className="hero-block surface-panel portfolio-hero">
                <div className="hero-main">
                  <div className="hero-search">
                    <SearchBar language={language} value={query} onChange={handleQueryChange} placeholderKey="mobileSearchPlaceholder" />
                  </div>
                  <div className="hero-mobile-tags">
                    <TagFilter
                      language={language}
                      tags={portfolioTags}
                      selectedTags={selectedTags}
                      onToggleTag={handleToggleTag}
                      onReset={handleResetFilters}
                      getTagHref={buildTagHref}
                      getResetHref={buildResetFiltersHref}
                    />
                  </div>
                  <p className="eyebrow">{copy.eyebrow}</p>
                  <h1>{copy.title}</h1>
                  <p className="hero-copy">{copy.tagline}</p>
                  <p className="seo-presence-note">{copy.remoteWork}</p>
                </div>
                <div className="hero-stats">
                  <div className="hero-stat-card">
                    <span>{copy.worksCount}</span>
                    <strong>{portfolioWorks.length}</strong>
                  </div>
                  <div className="hero-stat-card">
                    <span>{copy.resultsCount}</span>
                    <strong>{filteredWorks.length}</strong>
                  </div>
                  <div className="hero-stat-card">
                    <span>{copy.selectedTags}</span>
                    <strong>{selectedTags.length}</strong>
                  </div>
                </div>
              </section>

              {isCovers ? (
                <section className="surface-panel portfolio-cover-order">
                  <div>
                    <strong>{language === 'ru' ? 'Обложка для релиза' : 'Release artwork'}
                      {coverService?.price && ' · ' + (language === 'ru' ? coverService.price : coverService.price.replace('от ', 'from '))}
                    </strong>
                    <p>{language === 'ru' ? 'Пришли имя артиста, название релиза, дату выхода и примеры работ.' : 'Share your artist name, release title, deadline and references.'}</p>
                  </div>
                  <a className="cta-button primary" href={siteConfig.contacts.telegramUrl + '?text=' + encodeURIComponent(language === 'ru'
                    ? 'Здравствуйте! Хочу заказать музыкальную обложку. Артист … Релиз … Дата выхода …'
                    : 'Hello! I need cover art. Artist … Release … Release date …')} target="_blank" rel="noreferrer">
                    {language === 'ru' ? 'Заказать обложку' : 'Order cover art'}
                  </a>
                </section>
              ) : <MonthlyPlans language={language} source="previews" compact />}
              <div className="desktop-tags">
                <TagFilter
                  language={language}
                  tags={portfolioTags}
                  selectedTags={selectedTags}
                  onToggleTag={handleToggleTag}
                  onReset={handleResetFilters}
                  getTagHref={buildTagHref}
                  getResetHref={buildResetFiltersHref}
                />
              </div>
            </div>

            {isLoading ? (
              <SkeletonGrid label={copy.loading} />
            ) : filteredWorks.length > 0 ? (
              <div className="home-feed">
                {!isCovers && featuredFilteredWorks.length > 0 && (
                  <CardGrid
                    className="featured-work-grid"
                    items={featuredFilteredWorks}
                    language={language}
                    tagsMap={tagsMap}
                    onOpenItem={handleOpenWork}
                  />
                )}
                {!isCovers && <PromoBanner
                  language={language}
                  sectionCopy={sectionCopy.promo}
                  studioEnabled={studioEnabled}
                  onEdit={() => openSectionTextEditor('promo')}
                  onOpen={handleOpenPrice}
                  href={buildUrl({ section: 'previews', isPriceOpen: true, language })}
                />}
                <CardGrid
                  className={isCovers ? 'cover-art-grid' : ''}
                  items={!isCovers && featuredFilteredWorks.length > 0 ? regularFilteredWorks : filteredWorks}
                  language={language}
                  tagsMap={tagsMap}
                  onOpenItem={handleOpenWork}
                />
              </div>
            ) : (
              <EmptyState language={language} onReset={handleResetFilters} />
            )}
          </>
        )}

        {!isRouteNotFound && activeSection === 'blog' && (
          <BlogPage
            language={language}
            posts={filteredBlogPosts}
            tagsMap={tagsMap}
            sectionCopy={sectionCopy.blog}
            loading={!blogLoaded}
            studioEnabled={studioEnabled}
            onEdit={() => openSectionTextEditor('blog')}
            onCreatePost={() => openBlogComposer(null)}
            onEditPost={openBlogComposer}
            onOpenPost={handleOpenBlogPost}
          />
        )}

        {!isRouteNotFound && activeSection === 'gallery' && (
          <GalleryPage
            language={language}
            items={filteredDesignItems}
            allItems={filteredGalleryItems}
            sectionCopy={sectionCopy.gallery}
            activeCategory={activeDesignCategory}
            categories={designCategoryList}
            studioEnabled={studioEnabled}
            onEdit={() => openSectionTextEditor('gallery')}
            onCreateItem={handleCreateGalleryItem}
            onEditItem={handleEditDesignItem}
            onDeleteItem={handleDeleteGalleryItem}
            onCategoryChange={handleDesignCategoryChange}
            getCategoryHref={buildDesignCategoryHref}
            onOpenItem={handleOpenGalleryItem}
            onOpenCase={handleOpenCase}
          />
        )}

        {!isRouteNotFound && activeSection === 'plugins' && (
          activePlugin === 'resto'
            ? <PluginsPage language={language} />
            : <PluginsCatalogPage
                language={language}
                onOpenPlugin={handleOpenPlugin}
                getPluginHref={buildPluginHref}
                cards={softwareCards}
                studioEnabled={studioEnabled}
                onCreateCard={() => openSoftwareCardEditor(null)}
                onEditCard={openSoftwareCardEditor}
                onDeleteCard={deleteSoftwareCard}
              />
        )}
      </main>

      <Footer language={language} />

      {studioEnabled && canSaveLocal && (
        <button
          type="button"
          className={`save-local-fab ${saveLocalStatus}`}
          onClick={handleSaveLocal}
          disabled={saveLocalStatus === 'saving'}
          title="Сохранить правки в исходники (без деплоя)"
        >
          {saveLocalStatus === 'saving'
            ? 'Сохраняю…'
            : saveLocalStatus === 'success'
              ? '✓ Сохранено'
              : saveLocalStatus === 'error'
                ? 'Ошибка'
                : '💾 Сохранить локально'}
        </button>
      )}

      <DetailModal
        item={activeItem}
        language={language}
        tagsMap={tagsMap}
        onClose={handleCloseWork}
        studioEnabled={studioEnabled}
        onEdit={activeItem ? () => handleOpenStudioForItem(activeItem) : undefined}
      />

      <PriceModal
        telegram={siteConfig.contacts?.telegramUrl}
        categories={priceCategories}
        isOpen={isPriceOpen}
        language={language}
        pricing={pricing}
        studioEnabled={studioEnabled}
        onEditPricing={() => setIsPricingEditorOpen(true)}
        onClose={handleClosePrice}
      />

      {activePriceCategory && (
        <PriceCategoryModal
          telegram={siteConfig.contacts?.telegramUrl}
          category={activePriceCategory}
          language={language}
          contactUrl={pricing.contact?.url || siteConfig.contacts?.telegramUrl}
          studioEnabled={studioEnabled}
          onEdit={() => openPriceCategoryEditor(activePriceCategory)}
          onClose={() => {
            if (activePriceCategory.id === 'training' && window.location.hash === '#training') {
              window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
            }
            setActivePriceCategory(null);
          }}
        />
      )}

      {formEditorTarget && (
        <Suspense fallback={null}>
          <FormEditorModal
            target={formEditorTarget}
            language={language}
            onClose={() => setFormEditorTarget(null)}
          />
        </Suspense>
      )}

      {isPricingEditorOpen && (
        <Suspense fallback={null}>
          <PricingEditorModal
            isOpen={isPricingEditorOpen}
            language={language}
            pricing={pricing}
            onSave={handleSavePricing}
            onClose={() => setIsPricingEditorOpen(false)}
          />
        </Suspense>
      )}

      <BlogModal
        post={activeBlogPost}
        language={language}
        studioEnabled={studioEnabled}
        onEdit={activeBlogPost ? () => openBlogComposer(activeBlogPost) : undefined}
        onClose={handleCloseBlogPost}
      />
      {isBlogComposerOpen && (
        <Suspense fallback={null}>
          <BlogComposerModal
            isOpen={isBlogComposerOpen}
            language={language}
            post={editingBlogPost}
            tags={tagsConfig}
            onSave={handleSaveBlogPost}
            onClose={() => {
              setIsBlogComposerOpen(false);
              setEditingBlogPost(null);
            }}
          />
        </Suspense>
      )}
      {editingGalleryItem && (
        <Suspense fallback={null}>
          <GalleryItemEditorModal
            item={editingGalleryItem}
            language={language}
            onSave={handleSaveGalleryItem}
            onClose={() => setEditingGalleryItem(null)}
          />
        </Suspense>
      )}
      <GalleryModal item={activeGalleryItem} language={language} onClose={handleCloseGalleryItem} />

      <CaseModal
        item={activeCaseItem}
        language={language}
        studioEnabled={studioEnabled}
        onEdit={activeCaseItem ? () => handleEditDesignItem(activeCaseItem) : undefined}
        onClose={() => setActiveCaseItem(null)}
      />
      {isCaseComposerOpen && (
        <Suspense fallback={null}>
          <BlogComposerModal
            isOpen={isCaseComposerOpen}
            language={language}
            post={editingCaseItem}
            tags={tagsConfig}
            onSave={handleSaveCase}
            onClose={handleCloseCaseComposer}
          />
        </Suspense>
      )}
      {editorTarget && (
        <Suspense fallback={null}>
          <JsonEditModal target={editorTarget} language={language} onClose={() => setEditorTarget(null)} />
        </Suspense>
      )}
      {textEditorTarget && (
        <Suspense fallback={null}>
          <TextEditModal target={textEditorTarget} language={language} onClose={() => setTextEditorTarget(null)} />
        </Suspense>
      )}
      {isPaletteOpen && (
        <Suspense fallback={null}>
          <PaletteModal
            isOpen={isPaletteOpen}
            language={language}
            palette={palette}
            onSave={handleSavePalette}
            onReset={handleResetPalette}
            onClose={() => setIsPaletteOpen(false)}
          />
        </Suspense>
      )}

      {studioEnabled && (
        <Suspense fallback={null}>
          <ContentStudio
            isOpen={isStudioOpen}
            language={language}
            tags={tagsConfig}
            onClose={() => setIsStudioOpen(false)}
            projectHandle={projectHandle}
            onProjectHandleChange={setProjectHandle}
            siteConfig={siteConfig}
            onSiteConfigChange={setSiteConfig}
            tagsConfig={tagsConfig}
            onTagsConfigChange={setTagsConfig}
            videoItems={videoItems}
            musicItems={musicItems}
            blogItems={blogPosts}
            galleryItems={galleryItems}
            onVideoItemsChange={(items) => setVideoItems(decorateItems(items, 'video'))}
            onMusicItemsChange={(items) => setMusicItems(decorateItems(items, 'music'))}
            onBlogItemsChange={(items) => {
              saveEditableData('portfolio-blog-json', items);
              setBlogPosts(items);
            }}
            onGalleryItemsChange={(items) => {
              const normalizedItems = normalizeGalleryCollection(items);
              saveEditableData('portfolio-gallery-json', normalizedItems);
              setGalleryItems(normalizedItems);
            }}
            selectedItem={studioSelectedItem}
            onSelectItem={setStudioSelectionKey}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
