// STEAM fields and news categories. A news comes with the names and colours of its
// categories (from sadrzaj/kategorije.json, see withCategories in lib/news-file.js).

import { t } from './i18n.js';
import { categoryId, categoryKey } from './news-file.js';
import { STEAM } from './journal.js';

export const FIELDS = STEAM.map((id) => ({ id }));

export const fieldLabel = (id) => t(`field.${id}`, id);

export const isIn = (item, id) => item.categories.some((category) => category.id === id);

/** Categories used by the given news, the most used first: [{ id, hr, en, color }] */
export function usedCategories(news) {
  const used = new Map();
  for (const category of news.flatMap((item) => item.categories)) used.set(category.id, { category, count: (used.get(category.id)?.count ?? 0) + 1 });
  return [...used.values()].sort((a, b) => b.count - a.count).map(({ category }) => category);
}

/** In the editor also those that no news has yet, so they can be changed and removed. `known`: sadrzaj/kategorije.json */
export function allCategories(news, known) {
  const used = usedCategories(news);
  const others = known.map((category, index) => ({ ...category.name, ...category, id: categoryId(categoryKey(category)), index }));
  return [...used, ...others.filter(({ id }) => id && !used.some((category) => category.id === id))];
}
