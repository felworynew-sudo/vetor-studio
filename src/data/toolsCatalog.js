import { createElement, lazy } from 'react';
import toolsData from './toolsData.json';

// Единый источник данных студии инструментов — toolsData.json (его же читают
// сборочные скрипты для sitemap/шеллов). Здесь к готовым тулам подключаются
// ленивые компоненты. Всё считается в браузере пользователя (client-side).

// Прежние отдельные CSS-генераторы теперь вкладки CSS-студии: их адреса остаются
// рабочими и открывают студию сразу на нужной вкладке.
const studioTab = (tab) => lazy(() => import('../components/tools/CssStudio').then((m) => ({
  default: (props) => createElement(m.default, { ...props, initialTab: tab }),
})));

const READY_COMPONENTS = {
  'thumbnail-test': lazy(() => import('../components/tools/client/ThumbnailTest')),
  'shorts-safe-zones': lazy(() => import('../components/tools/client/ShortsZones')),
  'print-check': lazy(() => import('../components/tools/client/PrintCheck')),
  'thumbnail-budget': lazy(() => import('../components/tools/client/ThumbnailBudget')),
  'design-brief': lazy(() => import('../components/tools/client/DesignBrief')),
  'youtube-chapters': lazy(() => import('../components/tools/client/YoutubeChapters')),
  'subtitle-converter': lazy(() => import('../components/tools/client/SubtitleConverter')),
  'utm-builder': lazy(() => import('../components/tools/client/UtmBuilder')),
  'carousel-splitter': lazy(() => import('../components/tools/client/CarouselSplitter')),
  'design-feedback': lazy(() => import('../components/tools/client/DesignFeedback')),
  'light-studio': lazy(() => import('../components/tools/LightStudio')),
  'cdr-converter': lazy(() => import('../components/tools/CdrConverter')),
  'image-converter': lazy(() => import('../components/tools/ImageConverter')),
  'color-converter': lazy(() => import('../components/tools/ColorConverter')),
  'contrast-checker': lazy(() => import('../components/tools/ContrastChecker')),
  'palette-extractor': lazy(() => import('../components/tools/PaletteExtractor')),
  'colorblind-simulator': lazy(() => import('../components/tools/ColorblindSimulator')),
  'noise-generator': lazy(() => import('../components/tools/NoiseGenerator')),
  'break-timer': lazy(() => import('../components/tools/BreakTimer')),
  watermark: lazy(() => import('../components/tools/Watermark')),
  'svg-cleaner': lazy(() => import('../components/tools/SvgCleaner')),
  'design-challenge': lazy(() => import('../components/tools/DesignChallenge')),
  'color-harmony': lazy(() => import('../components/tools/ColorHarmony')),
  'gradient-generator': lazy(() => import('../components/tools/GradientGenerator')),
  'favicon-generator': lazy(() => import('../components/tools/FaviconGenerator')),
  'qr-generator': lazy(() => import('../components/tools/QrTool')),
  'barcode-generator': lazy(() => import('../components/tools/Barcode')),
  'voronoi-generator': lazy(() => import('../components/tools/VoronoiBackground')),
  'color-weight': lazy(() => import('../components/tools/ColorWeight')),
  'rule-of-thirds': lazy(() => import('../components/tools/RuleOfThirds')),
  'icon-scaler': lazy(() => import('../components/tools/IconScaler')),
  'eink-simulator': lazy(() => import('../components/tools/EinkSimulator')),
  'pastel-pairs': lazy(() => import('../components/tools/PastelPairs')),
  'karma-counter': lazy(() => import('../components/tools/KarmaCounter')),
  'background-remover': lazy(() => import('../components/tools/BackgroundRemover')),
  upscaler: lazy(() => import('../components/tools/Upscaler')),
  'photo-restore': lazy(() => import('../components/tools/PhotoRestore')),
  'smart-crop': lazy(() => import('../components/tools/SmartCrop')),
  'pixel-generator': lazy(() => import('../components/tools/PixelGenerator')),
  'lofi-radio': lazy(() => import('../components/tools/LofiRadio')),
  'audio-enhancer': lazy(() => import('../components/tools/AudioEnhancer')),
  'blur-analyzer': lazy(() => import('../components/tools/BlurAnalyzer')),
  'audio-trimmer': lazy(() => import('../components/tools/AudioTrimmer')),
  'audio-slicer': lazy(() => import('../components/tools/AudioSlicer')),
  'audio-equalizer': lazy(() => import('../components/tools/AudioEqualizer')),
  multitrack: lazy(() => import('../components/tools/MultitrackEditor')),
  'audio-converter': lazy(() => import('../components/tools/AudioConverter')),
  'image-metadata': lazy(() => import('../components/tools/ImageMetadata')),
  'audio-metadata': lazy(() => import('../components/tools/AudioMetadata')),
  'ai-detector': lazy(() => import('../components/tools/AiDetector')),
  'mood-palettes': lazy(() => import('../components/tools/MoodPalettes')),
  'ascii-art': lazy(() => import('../components/tools/AsciiArt')),
  'css-from-svg': lazy(() => import('../components/tools/CssFromSvg')),
  isometry: lazy(() => import('../components/tools/Isometry')),
  'glyph-map': lazy(() => import('../components/tools/GlyphMap')),
  'yt-thumbnail': lazy(() => import('../components/tools/YtThumbnail')),
  crop: lazy(() => import('../components/tools/CropTool')),
  'color-grade': lazy(() => import('../components/tools/ColorGrade')),
  'voice-recorder': lazy(() => import('../components/tools/VoiceRecorder')),
  pixelizer: lazy(() => import('../components/tools/Pixelizer')),
  'text-3d': lazy(() => import('../components/tools/Text3D')),
  'fire-smoke': lazy(() => import('../components/tools/FireSmoke')),
  'blob-lab': lazy(() => import('../components/tools/BlobLab')),
  'css-studio': lazy(() => import('../components/tools/CssStudio')),
  'box-shadow': studioTab('shadow'),
  glassmorphism: studioTab('card'),
  blob: studioTab('blob'),
  compressor: lazy(() => import('../components/tools/ImageCompressor')),
  duotone: lazy(() => import('../components/tools/Duotone')),
  'pattern-gen': studioTab('bg'),
  'mesh-gradient': lazy(() => import('../components/tools/MeshGradient')),
  'cubic-bezier': lazy(() => import('../components/tools/CubicBezier')),
  'crt-glitch': lazy(() => import('../components/tools/CrtGlitch')),
  base64: lazy(() => import('../components/tools/Base64Tool')),
  halftone: lazy(() => import('../components/tools/Halftone')),
  vectorizer: lazy(() => import('../components/tools/Vectorizer')),
  quantizer: lazy(() => import('../components/tools/Quantizer')),
  'dithering-lab': lazy(() => import('../components/tools/DitheringLab')),
  'palette-fixer': lazy(() => import('../components/tools/PaletteFixer')),
  'gradient-map': lazy(() => import('../components/tools/GradientMap')),
  'palette-transfer': lazy(() => import('../components/tools/PaletteTransfer')),
  'lut-studio': lazy(() => import('../components/tools/LutStudio')),
  'image-diff': lazy(() => import('../components/tools/ImageDiff')),
  'social-crop-pack': lazy(() => import('../components/tools/SocialCropPack')),
  'mockup-perspective': lazy(() => import('../components/tools/MockupWarp')),
  'device-mockup': lazy(() => import('../components/tools/DeviceMockup')),
  'seamless-texture': lazy(() => import('../components/tools/SeamlessTexture')),
  'pbr-maps': lazy(() => import('../components/tools/PbrMaps')),
  'terrain-generator': lazy(() => import('../components/tools/TerrainGenerator')),
  'sprite-sheet': lazy(() => import('../components/tools/SpriteSheet')),
  'contact-sheet': lazy(() => import('../components/tools/ContactSheet')),
  'pdf-studio': lazy(() => import('../components/tools/PdfStudio')),
  ocr: lazy(() => import('../components/tools/OcrTool')),
  'face-anonymizer': lazy(() => import('../components/tools/FaceAnonymizer')),
  'object-remover': lazy(() => import('../components/tools/ObjectRemover')),
  'cover-art-extractor': lazy(() => import('../components/tools/CoverExtractor')),
  'silence-remover': lazy(() => import('../components/tools/SilenceRemover')),
  'stem-splitter': lazy(() => import('../components/tools/StemSplitter')),
  'waveform-image': lazy(() => import('../components/tools/WaveformImage')),
  'svg-to-jsx': lazy(() => import('../components/tools/SvgToJsx')),
  'svg-path-simplifier': lazy(() => import('../components/tools/PathSimplifier')),
  'svg-path-editor': lazy(() => import('../components/tools/PathEditor')),
  'font-subsetter': lazy(() => import('../components/tools/FontSubsetter')),
  'font-lab': lazy(() => import('../components/tools/FontLab')),
  'variable-fonts': lazy(() => import('../components/tools/VariableFonts')),
  'font-pairs': lazy(() => import('../components/tools/FontPairs')),
  'retro-lab': lazy(() => import('../components/tools/RetroLab')),
};

export const TOOL_CATEGORIES = toolsData.categories;

const ALL_TOOLS = toolsData.tools.map((tool) => ({
  ...tool,
  // Тул считается готовым только если для него реально есть компонент.
  status: tool.status === 'ready' && READY_COMPONENTS[tool.slug] ? 'ready' : (tool.status === 'ready' ? 'soon' : tool.status),
  component: READY_COMPONENTS[tool.slug] || null,
}));

// В каталоге и поиске — только видимые; по адресу открывается любой (listed: false — старые адреса).
export const TOOLS = ALL_TOOLS.filter((tool) => tool.listed !== false);

export function getToolBySlug(slug) {
  return ALL_TOOLS.find((tool) => tool.slug === slug) || null;
}

export function getToolsByCategory(categoryId) {
  return TOOLS.filter((tool) => tool.categoryId === categoryId);
}
