'use strict';
// Opakowanie do każdej sztuki: pozycje z kuchni (dania) i z baru (napoje, shake'i, słodkie).
// Kwoty ustawia panel (packagingKitchenFee, packagingBarFee); domyślnie kuchnia 2 zł, bar 1 zł.

// Kategorie robione na barze. Wszystko inne (śniadania, burgery, startery, kanapki, tex-mex, pasta...) to kuchnia.
const BAR_CATEGORIES = new Set([
  'shakes', 'shakes_klasyczne', 'shakes_best', 'shakes_owocowe', 'shakes_vip', 'proteiny', 'smoothie',
  'kawa', 'kawa_mrozona', 'matcha', 'herbata', 'lemoniady', 'napoje', 'soki',
  'desery', 'desery_gofry', 'desery_pancakes', 'desery_wloskie', 'desery_lodowe', 'desery_churros', 'mexico_churros'
]);
// Mini menu dla dzieci ma i dania, i napoje: napoje i słodkie pozycje idą z baru
const KIDS_BAR_NAME = /shake|sok|pancake|lod|gofr|napój|napoj|lemoniad|churros/i;

const DEFAULT_PACKAGING = { kitchen: 2, bar: 1 };

function packagingKind(categoryId, name) {
  if (BAR_CATEGORIES.has(categoryId)) return 'bar';
  if (categoryId === 'dzieci' && KIDS_BAR_NAME.test(String(name || ''))) return 'bar';
  return 'kitchen';
}

// Kwota za opakowanie jednej sztuki (zł) według ustawień lokalu
function packagingFor(categoryId, name, settings = {}) {
  const kind = packagingKind(categoryId, name);
  const key = kind === 'bar' ? 'packagingBarFee' : 'packagingKitchenFee';
  const v = settings[key];
  return v === undefined || v === null || v === '' ? DEFAULT_PACKAGING[kind] : Number(v) || 0;
}

module.exports = { BAR_CATEGORIES, DEFAULT_PACKAGING, packagingKind, packagingFor };
