-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "person_work_events_unclaimed_idx" ON "person_work_events" USING btree ("occurred_at") WHERE "person_work_events"."kind" = 'announced' and "person_work_events"."notified_at" is null;
