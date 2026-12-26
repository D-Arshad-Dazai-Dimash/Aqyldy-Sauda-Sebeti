-- V20: Link every catalog product to its subcategory and top-level category.
--
-- V17 compared substr(barcode, 8, 4) with four-digit codes such as '0101',
-- but its barcodes store the category as ONE digit (4870017 1 01 01 03), so
-- nothing matched and every subcategory screen in the app was empty.

-- 1. V17 catalog: digit 8 is the category, digits 9-10 the subcategory.
UPDATE products p
SET subcategory_id = s.id
FROM (VALUES
    ('101', 'vegetables-fruits'), ('102', 'meat-sausages'), ('103', 'fish'),
    ('104', 'eggs'), ('105', 'oils'),
    ('201', 'milk-cream'), ('202', 'cheese'), ('203', 'cottage'),
    ('204', 'yogurts'), ('205', 'butter'),
    ('301', 'sodas'), ('302', 'juices'), ('303', 'drinking-water'), ('304', 'tea-coffee'),
    ('401', 'chocolates'), ('402', 'cookies'), ('403', 'candies'), ('404', 'ice-cream'),
    ('501', 'white-bread'), ('502', 'rolls'), ('503', 'lavash'), ('504', 'croutons'),
    ('601', 'laundry'), ('602', 'dishwash'), ('603', 'cleaners'),
    ('701', 'shampoo-soap'), ('702', 'toothpaste'), ('703', 'paper'), ('704', 'body-care'),
    ('801', 'dog-food'), ('802', 'cat-food'), ('803', 'pet-care')
) AS m(code, slug)
JOIN subcategories s ON s.slug = m.slug
WHERE p.barcode LIKE '4870017%'
  AND length(p.barcode) = 14
  AND substr(p.barcode, 8, 3) = m.code
  AND p.subcategory_id IS NULL;

-- 2. Older seed products (V1-V13) never had a subcategory.
UPDATE products p
SET subcategory_id = s.id
FROM (VALUES
    ('333333', 'vegetables-fruits'), ('4870000300011', 'vegetables-fruits'),
    ('4870000300022', 'vegetables-fruits'), ('4870000300033', 'vegetables-fruits'),
    ('4870000300044', 'vegetables-fruits'), ('4870000400011', 'vegetables-fruits'),
    ('4870000400022', 'vegetables-fruits'), ('4870000400033', 'vegetables-fruits'),
    ('4870000400044', 'vegetables-fruits'), ('4870000400055', 'vegetables-fruits'),
    ('4870013300011', 'vegetables-fruits'), ('4870013300022', 'vegetables-fruits'),
    ('444444', 'meat-sausages'), ('4870000200011', 'meat-sausages'),
    ('4870000200022', 'meat-sausages'), ('4870000200033', 'meat-sausages'),
    ('4870000800011', 'meat-sausages'), ('4870013200011', 'meat-sausages'),
    ('4870013200022', 'meat-sausages'),
    ('111111', 'milk-cream'), ('4870000100011', 'milk-cream'), ('4870000100022', 'milk-cream'),
    ('4870000100033', 'milk-cream'), ('4870013100011', 'milk-cream'), ('4870013100022', 'milk-cream'),
    ('4870000100044', 'cheese'), ('4870013100033', 'cheese'), ('4870000100055', 'yogurts'),
    ('555555', 'sodas'), ('4870000500011', 'sodas'),
    ('4870000500022', 'drinking-water'), ('4870013400011', 'drinking-water'),
    ('4870000500033', 'juices'), ('4870013400022', 'juices'),
    ('4870000500044', 'tea-coffee'), ('4870000500055', 'tea-coffee'),
    ('4870000700011', 'cookies'), ('4870000700022', 'chocolates'), ('4870013600011', 'chocolates'),
    ('4870000800022', 'ice-cream'),
    ('222222', 'white-bread'), ('4870000600011', 'white-bread'), ('4870000600022', 'white-bread'),
    ('4870013500011', 'white-bread'), ('4870000600033', 'lavash'),
    ('4870000900022', 'laundry'), ('4870000900011', 'dishwash'), ('4870013700011', 'dishwash'),
    ('4870001000011', 'shampoo-soap'), ('4870001000022', 'toothpaste')
) AS m(barcode, slug)
JOIN subcategories s ON s.slug = m.slug
WHERE p.barcode = m.barcode
  AND p.subcategory_id IS NULL;

-- 3. Ice cream was filed under groceries; it belongs to sweets.
DELETE FROM product_categories pc
USING products p, categories c
WHERE pc.product_id = p.id AND pc.category_id = c.id
  AND p.barcode = '4870000800022' AND c.slug = 'azyk-tulik';

-- 4. The app filters by category AND subcategory, so both links must exist.
INSERT INTO product_categories (product_id, category_id)
SELECT p.id, s.category_id
FROM products p
JOIN subcategories s ON s.id = p.subcategory_id
ON CONFLICT DO NOTHING;
