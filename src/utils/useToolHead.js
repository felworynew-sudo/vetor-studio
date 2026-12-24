import { useEffect } from 'react';
import { toolMeta } from './toolSeo';
import { track } from './track';
import site from '../data/siteConfig.json';

function setMeta(attr, key, value) {
  let el = document.querySelector('meta[' + attr + '="' + key + '"]');
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr,key);
    document.head.append(el);
  }
  el.content = value;
}
function link(rel, url, lang) {
  const el = document.querySelector('link[rel="' + rel + '"]' + (lang ? '[hreflang="' + lang + '"]' : '')) || document.createElement('link');
  el.rel = rel;
  if (lang) { el.hreflang = lang; el.dataset.seoHreflang = '1'; }
  el.href = url;
  if (!el.isConnected) document.head.append(el);
}
export function useToolHead(tool, lang, ui) {
  useEffect(() => {
    const domain = new URL(site.domain).origin;
    const en = lang === 'en';
    const meta = tool ? toolMeta(tool,lang,domain) : {
      title: (en ? 'Free online tools for design, images and audio' : 'Бесплатные инструменты для дизайна, фото и звука') + ' | Vetor',
      description: ui.heroSubtitle, image:'/og/tools.png',
    };
    const path = '/tools' + (tool ? '/' + tool.slug : '');
    const canonical = domain + (en ? '/en' : '') + path;
    document.title = meta.title;
    setMeta('name','description',meta.description);
    setMeta('name','keywords',meta.keywords || '');
    for (const [k,v] of Object.entries({ title:meta.title, description:meta.description, image:domain+meta.image, url:canonical, type:'website', locale:en?'en_US':'ru_RU' })) {
      setMeta('property','og:' + k,v);
      if (['title','description','image'].includes(k)) setMeta('name','twitter:' + k,v);
    }
    link('canonical',canonical);
    for (const l of ['ru','en','x-default']) link('alternate',domain + (l === 'en' ? '/en' : '') + path,l);
    const remove = () => document.querySelectorAll('script[data-seo-id^="tool-"]').forEach(n => n.remove());
    remove();
    const crumbs = [{name:'Vetor Studio',item:domain + (en ? '/en' : '/')},{name:en?'Tools':'Инструменты',item:domain + (en ? '/en' : '') + '/tools'}];
    if (tool) crumbs.push({name:tool[lang].title,item:canonical});
    document.querySelectorAll('script[data-seo-id="breadcrumb"],script[data-seo-id="article"],script[data-seo-id="price-faq"],script[data-seo-id="resto-faq"],script[data-seo-id="resto-plugin"]').forEach(n => n.remove());
    for (const entry of [...(meta.jsonld || []),{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map((c,i)=>({'@type':'ListItem',position:i+1,...c}))}]) {
      const node = document.createElement('script');
      node.type = 'application/ld+json';
      node.dataset.seoId = 'tool-' + entry['@type'];
      node.textContent = JSON.stringify(entry);
      document.head.append(node);
    }
    if (tool) track('tool_open', { tool:tool.slug });
    return remove;
  }, [tool, lang, ui]);
}
