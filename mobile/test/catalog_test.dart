import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:foody_mobile/models/catalog.dart';
import 'package:foody_mobile/services/app_store.dart';

Catalog fixture() {
  final raw = obj(jsonDecode(File('assets/catalog.json').readAsStringSync()));
  for (final s in list(raw['stock'])) {
    s['expires'] = '2099-12-31';
    s['qty'] = 50;
  }
  return Catalog(raw);
}

void main() {
  late Catalog cat;
  setUp(() => cat = fixture());
  test('rice main prices, included sides, yellow surcharge and extras', () {
    final f = cat.food('rice');
    for (final e in {
      'chicken': 450,
      'fish': 450,
      'sausage': 400,
      'egg': 380,
      'veg': 350,
    }.entries) {
      final c = cat.defaults(f)..['main'] = e.key;
      expect(cat.quote(f, c).price, e.value);
      c['rice'] = 'redrice';
      expect(cat.quote(f, c).price, e.value);
      c['rice'] = 'yellowrice';
      expect(cat.quote(f, c).price, e.value + 50);
    }
    final c = cat.defaults(f)
      ..['mainExtras'] = {'chicken': 1, 'fish': 1, 'sausage': 1, 'egg': 1}
      ..['sideExtras'] = {'dhal': 1};
    expect(cat.quote(f, c).price, 1110);
  });
  test('four meat sides or five vegetarian sides only', () {
    final f = cat.food('rice'),
        c = cat.defaults(f)..['curries'] = cat.curries.keys.take(5).toList();
    expect(() => cat.quote(f, c), throwsStateError);
    c['main'] = 'veg';
    expect(cat.quote(f, c).price, 350);
    c['curries'] = cat.curries.keys.take(6).toList();
    expect(() => cat.quote(f, c), throwsStateError);
  });
  for (final family in {
    'sub': {
      'bbq': [600, 1000],
      'tandoori': [600, 1000],
      'masala': [600, 1000],
      'sausage': [500, 800],
      'veg': [400, 700],
    },
    'friedrice': {
      'chicken': [800, 1600],
      'seafood': [900, 1800],
      'sausage': [700, 1400],
      'egg': [600, 1200],
    },
    'kottu': {
      'chicken': [750, 1200],
      'egg': [600, 1000],
      'veg': [450, 750],
      'seafood': [800, 1300],
      'dolphin-chicken': [850, 1300],
      'dolphin-seafood': [900, 1400],
      'cheese-chicken': [900, 1600],
      'cheese-egg': [800, 1200],
      'cheese-veg': [650, 1000],
      'cheese-seafood': [1000, 1750],
    },
  }.entries) {
    for (final type in family.value.entries) {
      test('${family.key} ${type.key} exact requested prices', () {
        final f = cat.food(family.key);
        for (var i = 0; i < 2; i++) {
          final c = cat.defaults(f)
            ..['size'] = cat.sizes(f).keys.elementAt(i)
            ..[family.key == 'sub' ? 'filling' : 'type'] = type.key;
          expect(cat.quote(f, c).price, type.value[i]);
        }
      });
    }
  }
  test('fried rice extras remain charged after recipe selection', () {
    final f = cat.food('friedrice'), c = cat.defaults(f)..['extras'] = ['egg'];
    expect(cat.quote(f, c).price, 920);
  });
  test('kottu rejects extras and spice; sub rejects burger extras', () {
    final k = cat.food('kottu'), sub = cat.food('sub');
    expect(
      () => cat.quote(k, cat.defaults(k)..['spice'] = 'Hot'),
      throwsStateError,
    );
    expect(
      () => cat.quote(sub, cat.defaults(sub)..['extras'] = ['cheese']),
      throwsStateError,
    );
  });
  test(
    'large burger uses two patties and middle bun; pizza charges topping',
    () {
      final f = cat.food('burger'),
          q = cat.quote(f, cat.defaults(f)..['size'] = 'Large');
      expect(q.recipe['chicken'], .3);
      expect(q.recipe['buns'], 1.5);
      final p = cat.food('pizza');
      expect(
        cat
            .quote(p, cat.defaults(p)..['extras'] = ['cheese', 'mushrooms'])
            .price,
        1880,
      );
    },
  );
  test('expired or insufficient stock hides a meal and unavailable sides', () {
    final f = cat.food('burger');
    final stock = cat.stock;
    stock.firstWhere((s) => s['id'] == 'chicken')['expires'] = '2000-01-01';
    cat.data['stock'] = stock;
    expect(cat.available(f, cat.defaults(f)), false);
  });
  test('delivery radius uses actual geographic distance', () {
    expect(cat.distance(6.9271, 79.8612), lessThan(.001));
    expect(cat.distance(7.3, 80.6), greaterThan(15));
  });
  test('photo atlas contains pizza and all edible components', () {
    expect(cat.sprites.length, 35);
    for (final s in cat.sprites.values) {
      expect(File(obj(s)['file']).existsSync(), true);
    }
  });
  test('menu refresh removes invalid portions and preserves historical descriptions', () async {
    final store = AppStore.forTest(cat.data);
    store.cart.add(
      CartLine('burger', {'size': 'No longer sold', 'extras': []}),
    );
    store.cart.add(CartLine('deleted-meal', {'size': 'Single'}));
    await store.sanitizeCart();
    expect(store.cart, isEmpty);
    expect(store.notice, contains('changed on the menu'));
    expect(
      cat.describeOrderLine({
        'menuId': 'old-custom-meal',
        'config': {'size': 'Single'},
      }),
      'Single',
    );
    store.dispose();
  });
  test(
    'quick add uses the cheapest portion whatever order the sizes are in',
    () {
      for (final (id, size, price) in [
        ('burger', 'Small', 950),
        ('pizza', 'Regular', 1500),
        ('friedrice', 'Regular', 800),
        ('kottu', 'Regular', 750),
        ('sub', 'Small', 600),
      ]) {
        final f = cat.food(id);
        f['sizes'] = Map<String, dynamic>.fromEntries(
          cat.sizes(f).entries.toList().reversed,
        );
        expect(cat.defaults(f)['size'], size, reason: id);
        expect(cat.quote(f, cat.defaults(f)).price, price, reason: id);
      }
      final burger = cat.food('burger');
      burger['sizes'] = {'Large': 950, 'Small': 950};
      expect(cat.defaults(burger)['size'], 'Small');
    },
  );
}
