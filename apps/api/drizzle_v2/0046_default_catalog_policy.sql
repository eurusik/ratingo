INSERT INTO "catalog_policies" ("version", "is_active", "policy", "activated_at")
SELECT 1, true, '{
  "allowedCountries": ["US", "UA", "GB", "CA", "AU", "DE", "FR", "ES", "IT", "NL", "SE", "PL"],
  "blockedCountries": ["RU", "BY", "JP", "KR", "CN", "TW", "HK", "IN", "TR", "ID"],
  "blockedCountryMode": "ANY",
  "allowedLanguages": ["en", "uk", "de", "fr", "es", "it", "pl"],
  "blockedLanguages": ["ja", "ko", "zh", "hi", "tr", "id", "ar"],
  "globalProviders": ["netflix", "prime_video", "disney_plus", "apple_tv_plus", "max", "paramount_plus", "hulu", "peacock"],
  "breakoutRules": [
    {"id": "global-phenomenon", "name": "Global Phenomenon", "priority": 0, "requirements": {"minImdbVotes": 500000, "minQualityScoreNormalized": 0.7}},
    {"id": "early-viral", "name": "Early Viral", "priority": 1, "requirements": {"minImdbVotes": 8000, "excludeOriginCountries": ["JP", "KR", "CN", "TW", "HK", "IN", "TR", "ID"], "minQualityScoreNormalized": 0.62}},
    {"id": "viral-hit", "name": "Viral Hit", "priority": 2, "requirements": {"minImdbVotes": 100000, "excludeOriginCountries": ["JP", "KR", "CN", "TW", "HK", "IN", "TR", "ID"], "minQualityScoreNormalized": 0.55}},
    {"id": "streaming-original", "name": "Streaming Original", "priority": 3, "requirements": {"minImdbVotes": 3000, "requireAnyOfProviders": ["netflix", "prime_video", "disney_plus", "apple_tv_plus", "max"], "excludeOriginCountries": ["JP", "KR", "CN", "TW", "HK", "IN", "TR", "ID"]}},
    {"id": "critically-acclaimed", "name": "Critically Acclaimed", "priority": 4, "requirements": {"excludeOriginCountries": ["JP", "KR", "CN", "TW", "HK", "IN", "TR", "ID"], "minQualityScoreNormalized": 0.74, "requireAnyOfRatingsPresent": ["imdb", "metacritic", "rt"]}},
    {"id": "top-foreign", "name": "Top Foreign", "priority": 5, "requirements": {"minImdbVotes": 10000, "minTraktVotes": 10000, "excludeOriginCountries": ["JP", "KR", "CN", "TW", "HK", "IN", "TR", "ID"], "minQualityScoreNormalized": 0.65, "requireAnyOfRatingsPresent": ["imdb", "trakt"]}}
  ],
  "eligibilityMode": "STRICT",
  "excludedContentClasses": [],
  "homepage": {"minRelevanceScore": 35}
}'::jsonb, now()
WHERE NOT EXISTS (SELECT 1 FROM "catalog_policies");
