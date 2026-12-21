-- squawk-ignore changing-column-type, prefer-text-field, prefer-robust-stmts
ALTER TABLE "reviews" ALTER COLUMN "content" SET DATA TYPE varchar(1000);
