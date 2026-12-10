export interface WikidataSitelink {
  site?: string;
  title?: string;
  url?: string;
}

export interface WikidataEntity {
  id?: string;
  missing?: string;
  sitelinks?: Record<string, WikidataSitelink | undefined>;
}

export interface WikidataEntitiesResponse {
  entities?: Record<string, WikidataEntity | undefined>;
  error?: { code?: string; info?: string };
}

export interface WikipediaSummaryResponse {
  type?: string;
  title?: string;
  lang?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}
