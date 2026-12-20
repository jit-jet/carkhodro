CREATE TABLE "retail_pricing" (
  "id" INTEGER PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
  "default_markup" DECIMAL(5,2) NOT NULL DEFAULT 25 CHECK ("default_markup" BETWEEN 0 AND 100)
);
INSERT INTO "retail_pricing" DEFAULT VALUES;
