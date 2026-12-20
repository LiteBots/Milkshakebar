'use strict';
// Wycena koszyka bez bazy danych: zestawy, dodatki, opakowania, dostawa, grosze.
const test = require('node:test');
const assert = require('node:assert/strict');
const { priceCart } = require('../lib/pricing');
const { toGr, fromGr, round2 } = require('../lib/money');

const setConfig = {
  categories: ['burgery', 'kanapki', 'sniadania_kanapki'],
  sides: [{ name: 'Frytki', extra: 0 }, { name: 'Krążki cebulowe', extra: 4 }],
  drinks: [{ name: 'Lemoniada cytrusowa', price: 10 }]
};
const burger = {
  _id: 'b1', name: 'Prostak', categoryId: 'burgery', isAvailable: true,
  variants: [{ name: 'Mały 85 g', price: 33 }, { name: 'Duży 160 g', price: 39 }],
  addons: [{ id: 'bacon', name: '2 sztuki bekonu', price: 5 }, { id: 'egg', name: 'Jajko sadzone', price: 2 }]
};
const shake = { _id: 's1', name: 'Shake waniliowy', categoryId: 'shakes_klasyczne', price: 21.9, pickupOnly: true, isAvailable: true };
const toast = { _id: 't1', name: 'Tost francuski', categoryId: 'sniadania', price: 41, isAvailable: true };
const products = new Map([burger, shake, toast].map((p) => [p._id, p]));
const settings = { mealSetPrice: 12, packagingFee: 0, deliveryFee: 8, freeDeliveryThreshold: 80, minOrderDelivery: 0 };

test('kwoty w groszach nie gubią groszy', () => {
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(toGr(21.9) * 3, 6570);
  assert.equal(fromGr(6570), 65.7);
});

test('burger w zestawie z napojem i dodatkami: każda dopłata osobno', () => {
  const r = priceCart({
    rawItems: [{ productId: 'b1', quantity: 2, variant: 'Duży 160 g', set: { side: 'Krążki cebulowe', drink: 'Lemoniada cytrusowa' }, addonIds: ['bacon'] }],
    deliveryMethod: 'pickup', products, settings, setConfig
  });
  const [item] = r.items;
  assert.equal(item.basePrice, 39);
  assert.deepEqual(item.set, { side: 'Krążki cebulowe', drink: 'Lemoniada cytrusowa', setPrice: 12, sideExtra: 4, drinkPrice: 10, price: 26 });
  assert.deepEqual(item.addons, [{ id: 'bacon', name: '2 sztuki bekonu', price: 5 }]);
  assert.equal(item.price, 70); // 39 + 12 + 4 + 10 + 5
  assert.equal(item.lineTotal, 140);
  assert.equal(item.packaging, 2);
  assert.equal(r.subtotal, 140);
  assert.equal(r.packagingFee, 4); // 2 burgery × 2 zł
  assert.deepEqual(r.breakdown, { products: 78, sets: 52, addons: 10 });
  assert.equal(r.deliveryFee, 0);
  assert.equal(r.totalAmount, 144);
  assert.match(item.desc, /Zestaw: krążki cebulowe, lemoniada cytrusowa/);
});

test('dostawa: opłata poniżej progu, gratis od progu, opakowania zawsze widoczne', () => {
  const small = priceCart({ rawItems: [{ productId: 'b1', quantity: 1, variant: 'Mały 85 g' }], deliveryMethod: 'delivery', products, settings: { ...settings, packagingFee: 2 }, setConfig });
  assert.equal(small.subtotal, 33);
  assert.equal(small.packagingFee, 4); // 2 zł za burgera + 2 zł stałej opłaty z panelu
  assert.equal(small.deliveryFee, 8);
  assert.equal(small.totalAmount, 45);
  const big = priceCart({ rawItems: [{ productId: 'b1', quantity: 3, variant: 'Duży 160 g' }], deliveryMethod: 'delivery', products, settings, setConfig });
  assert.equal(big.subtotal, 117);
  assert.equal(big.deliveryFee, 0);
});

test('shake tylko z odbiorem nie przejdzie w dostawie', () => {
  assert.throws(
    () => priceCart({ rawItems: [{ productId: 's1', quantity: 1 }], deliveryMethod: 'delivery', products, settings, setConfig }),
    (e) => e.code === 'pickup_only' && e.status === 409
  );
});

test('minimum na dostawę', () => {
  assert.throws(
    () => priceCart({ rawItems: [{ productId: 'b1', quantity: 1 }], deliveryMethod: 'delivery', products, settings: { ...settings, minOrderDelivery: 50 }, setConfig }),
    (e) => e.code === 'min_order'
  );
});

test('zestaw do produktu, który go nie ma, i nieznany dodatek są odrzucane', () => {
  assert.throws(() => priceCart({ rawItems: [{ productId: 't1', quantity: 1, set: { side: 'Frytki' } }], deliveryMethod: 'pickup', products, settings, setConfig }), /nie można dobrać zestawu/);
  assert.throws(() => priceCart({ rawItems: [{ productId: 'b1', quantity: 1, addonIds: ['xxx'] }], deliveryMethod: 'pickup', products, settings, setConfig }), /niedostępny/);
});

test('śniadania są oznaczone w koszyku', () => {
  const r = priceCart({ rawItems: [{ productId: 't1', quantity: 1 }, { productId: 'b1', quantity: 1 }], deliveryMethod: 'pickup', products, settings, setConfig });
  assert.equal(r.hasBreakfast, true);
  assert.deepEqual(r.items.map((i) => i.breakfast), [true, false]);
  assert.equal(r.items[0].category, 'sniadania');
});

test('pusty koszyk i zła ilość', () => {
  assert.throws(() => priceCart({ rawItems: [], products, settings, setConfig }), /pusty/);
  assert.throws(() => priceCart({ rawItems: [{ productId: 'b1', quantity: 0 }], products, settings, setConfig }), /ilość/);
});

test('grupa dodatków to wybór jednej opcji, a grupa obowiązkowa wymaga wyboru', () => {
  const kids = {
    _id: 'k1', name: 'Mini zestaw 1', categoryId: 'dzieci', price: 45, isAvailable: true,
    addons: [
      { id: 'n1', name: 'Sok jabłkowy', price: 0, group: 'Mini napój lub mini shake', required: true },
      { id: 'n2', name: 'Mini shake waniliowy', price: 0, group: 'Mini napój lub mini shake', required: true }
    ]
  };
  const latte = {
    _id: 'l1', name: 'Latte', categoryId: 'kawa', isAvailable: true, variants: [{ name: '300ml', price: 18 }],
    addons: [
      { id: 'm1', name: 'Mleko owsiane', price: 3, group: 'Zmiana mleka' },
      { id: 'm2', name: 'Mleko sojowe', price: 3, group: 'Zmiana mleka' },
      { id: 'e1', name: 'Dodatkowe espresso', price: 5 }
    ]
  };
  const p = new Map([kids, latte].map((x) => [x._id, x]));
  const price = (items) => priceCart({ rawItems: items, deliveryMethod: 'pickup', products: p, settings, setConfig });
  assert.throws(() => price([{ productId: 'k1', quantity: 1 }]), /wybierz mini napój/);
  assert.throws(() => price([{ productId: 'k1', quantity: 1, addonIds: ['n1', 'n2'] }]), /jedną opcję/);
  assert.equal(price([{ productId: 'k1', quantity: 1, addonIds: ['n2'] }]).items[0].desc, '+ Mini shake waniliowy');
  assert.equal(price([{ productId: 'l1', quantity: 1, addonIds: ['m1', 'e1'] }]).items[0].price, 26);
  assert.equal(price([{ productId: 'l1', quantity: 1 }]).items[0].price, 18);
  assert.throws(() => price([{ productId: 'l1', quantity: 1, addonIds: ['m1', 'm2'] }]), /jedną opcję/);
});

test('opakowania: kuchnia 2 zł, bar 1 zł, za każdą sztukę', () => {
  const r = priceCart({
    rawItems: [{ productId: 'b1', quantity: 2, variant: 'Mały 85 g' }, { productId: 's1', quantity: 3 }, { productId: 't1', quantity: 1 }],
    deliveryMethod: 'pickup', products, settings, setConfig
  });
  assert.deepEqual(r.items.map((i) => [i.packagingKind, i.packaging]), [['kitchen', 2], ['bar', 1], ['kitchen', 2]]);
  assert.equal(r.packagingFee, 9); // 2×2 + 3×1 + 1×2
  assert.equal(r.totalAmount, round2(r.subtotal + 9));
  // Kwoty z panelu
  const custom = priceCart({ rawItems: [{ productId: 's1', quantity: 2 }], deliveryMethod: 'pickup', products, settings: { ...settings, packagingBarFee: 1.5, packagingKitchenFee: 3 }, setConfig });
  assert.equal(custom.packagingFee, 3);
});

test('rodzaj opakowania: napoje i słodkie z baru, dania z kuchni, w menu dla dzieci po nazwie', () => {
  const { packagingKind } = require('../lib/packaging');
  for (const c of ['shakes_vip', 'kawa', 'herbata', 'lemoniady', 'soki', 'smoothie', 'proteiny', 'desery_gofry', 'desery_pancakes', 'desery_wloskie', 'desery_churros']) assert.equal(packagingKind(c, 'x'), 'bar', c);
  for (const c of ['burgery', 'startery', 'pasta', 'mexico_tapas', 'sniadania', 'dania_glowne', 'salaty', 'nowa_kategoria']) assert.equal(packagingKind(c, 'x'), 'kitchen', c);
  assert.equal(packagingKind('dzieci', 'Mini shake'), 'bar');
  assert.equal(packagingKind('dzieci', 'Sok owocowy'), 'bar');
  assert.equal(packagingKind('dzieci', 'Mini burger'), 'kitchen');
});
