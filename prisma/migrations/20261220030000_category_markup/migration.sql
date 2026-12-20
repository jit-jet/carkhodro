BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TYPE "MarkupSource" AS ENUM ('LEGACY','GENERAL','CATEGORY','MANUAL','BULK');
ALTER TABLE categories ADD COLUMN default_markup DECIMAL(5,2)
  CHECK (default_markup BETWEEN 0 AND 100);
ALTER TABLE products ADD COLUMN markup_source "MarkupSource" NOT NULL DEFAULT 'LEGACY';

-- Covers bulk moves and Hesabfa sync without a stale read of the previous source.
CREATE FUNCTION apply_category_markup_on_move() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  pct DECIMAL(5,2);
BEGIN
  SELECT default_markup INTO pct FROM categories WHERE id = NEW.category_id;
  IF pct IS NULL THEN
    NEW.markup_source := 'GENERAL';
    NEW.retail_price_diff_pct := COALESCE((SELECT default_markup FROM retail_pricing WHERE id = 1),25);
  ELSE
    NEW.markup_source := 'CATEGORY';
    NEW.retail_price_diff_pct := pct;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER product_category_markup BEFORE UPDATE OF category_id ON products
FOR EACH ROW WHEN (OLD.category_id IS DISTINCT FROM NEW.category_id
  AND OLD.markup_source IN ('GENERAL','CATEGORY')
  AND NEW.markup_source IN ('GENERAL','CATEGORY'))
EXECUTE FUNCTION apply_category_markup_on_move();
COMMIT;
