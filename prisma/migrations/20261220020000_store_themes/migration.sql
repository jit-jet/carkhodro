CREATE TABLE "store_themes" (
  "store_id" INTEGER PRIMARY KEY,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "state" JSONB NOT NULL
);
