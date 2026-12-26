import { buildSitemapIndexXml, buildSitemapXml } from './sitemap-xml';

function parse(xml: string): Document {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

function locationsIn(document: Document): (string | null)[] {
  return [...document.querySelectorAll('loc')].map((location) => location.textContent);
}

describe('buildSitemapXml', () => {
  it('lists each address and nothing else about it', () => {
    const document = parse(
      buildSitemapXml(['https://ratingo.top', 'https://ratingo.top/calendar']),
    );

    expect(document.documentElement.tagName).toBe('urlset');
    expect(locationsIn(document)).toEqual(['https://ratingo.top', 'https://ratingo.top/calendar']);
    expect(document.querySelector('lastmod, changefreq, priority')).toBeNull();
  });

  it('escapes characters that have a meaning in XML', () => {
    const url = `https://ratingo.top/movies/a&b<c>"d'e`;
    const xml = buildSitemapXml([url]);

    expect(xml).toContain('a&amp;b&lt;c&gt;&quot;d&apos;e');
    expect(locationsIn(parse(xml))).toEqual([url]);
  });
});

describe('buildSitemapIndexXml', () => {
  it('points at the sitemap files', () => {
    const document = parse(buildSitemapIndexXml(['https://ratingo.top/sitemaps/movies.xml']));

    expect(document.documentElement.tagName).toBe('sitemapindex');
    expect(document.querySelectorAll('sitemap')).toHaveLength(1);
    expect(locationsIn(document)).toEqual(['https://ratingo.top/sitemaps/movies.xml']);
  });
});
