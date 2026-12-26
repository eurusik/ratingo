const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';
const SITEMAP_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const XML_SPECIAL_CHARACTER = /[&<>"']/g;
const XML_ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

function escapeXml(text: string): string {
  return text.replace(XML_SPECIAL_CHARACTER, (character) => XML_ENTITIES[character]);
}

function buildXml(root: string, entry: string, urls: readonly string[]): string {
  const entries = urls.map((url) => `<${entry}><loc>${escapeXml(url)}</loc></${entry}>`);
  return [
    XML_DECLARATION,
    `<${root} xmlns="${SITEMAP_NAMESPACE}">`,
    ...entries,
    `</${root}>`,
    '',
  ].join('\n');
}

export function buildSitemapXml(urls: readonly string[]): string {
  return buildXml('urlset', 'url', urls);
}

export function buildSitemapIndexXml(sitemapUrls: readonly string[]): string {
  return buildXml('sitemapindex', 'sitemap', sitemapUrls);
}
