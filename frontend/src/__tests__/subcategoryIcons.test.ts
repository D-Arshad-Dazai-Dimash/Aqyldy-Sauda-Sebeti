import { PRODUCT_CATEGORIES } from '../constants/categories';
import { SUBCATEGORY_ICONS } from '../constants/subcategoryIcons';

it('every subcategory has its own icon', () => {
  const names = PRODUCT_CATEGORIES.flatMap((c) => c.subcategories);
  expect(names.filter((n) => !SUBCATEGORY_ICONS[n])).toEqual([]);
  expect(new Set(names.map((n) => SUBCATEGORY_ICONS[n])).size).toBe(names.length);
});
