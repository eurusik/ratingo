CREATE OR REPLACE FUNCTION title_norm(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN btrim(regexp_replace(regexp_replace(regexp_replace(
  replace(replace(replace(translate(
    normalize(regexp_replace(normalize(lower(value), NFKD), '[\u0300-\u036f]', '', 'g'), NFKC),
    'øłđıґ', 'oldiг'), 'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'),
  '(^|\s)[ld][''’ʼ`´‘]', '\1', 'g'),
  '[''’ʼ`´‘]', '', 'g'),
  '[][!"#$%&()*+,./:;<=>?@\\^_{|}~¡¿«»“”„‚‹›–—―‐‑‒−…·•、。・「」『』！？，．：；（）【】〈〉《》～\s-]+', ' ', 'g'));--> statement-breakpoint
CREATE OR REPLACE FUNCTION title_strip_article(normalized text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN regexp_replace(normalized, '^(the|an|a|der|die|das|le|la|les|el|los|las|il|lo|gli|o|os|as|het|een) ', '');--> statement-breakpoint
CREATE OR REPLACE FUNCTION title_bare(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN title_strip_article(title_norm(value));--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "media_title_norm_trgm_idx" ON "media_items" USING gin (title_norm("title") gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "media_original_title_norm_trgm_idx" ON "media_items" USING gin (title_norm("original_title") gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "media_alt_titles_norm_trgm_idx" ON "media_items" USING gin (title_norm(immutable_array_to_string("alternative_titles", ' ')) gin_trgm_ops);
