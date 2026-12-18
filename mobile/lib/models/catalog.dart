import 'dart:convert';
import 'dart:math' as math;

import 'package:intl/intl.dart';

typedef J = Map<String, dynamic>;
J obj(dynamic value) =>
    value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};
List<dynamic> list(dynamic value) => value is List ? value : <dynamic>[];
double number(dynamic value, [double fallback = 0]) =>
    value is num ? value.toDouble() : fallback;
J copy(J value) => obj(jsonDecode(jsonEncode(value)));
String money(num value) =>
    'Rs. ${NumberFormat('#,##0', 'en_LK').format(value)}';
String get today => DateTime.now()
    .toUtc()
    .add(const Duration(hours: 5, minutes: 30))
    .toIso8601String()
    .substring(0, 10);

class Quote {
  final int price;
  final Map<String, double> recipe;
  const Quote(this.price, this.recipe);
}

class Catalog {
  final J data;
  Catalog(this.data);
  List<J> get menu => list(data['menu']).map(obj).toList();
  List<J> get stock => list(data['stock']).map(obj).toList();
  J get settings => obj(data['settings']);
  J get mains => obj(data['mains']);
  J get curries => obj(data['curries']);
  J get extras => obj(data['extras']);
  J get sprites => obj(data['sprites']);
  J food(String id) => menu.firstWhere(
    (f) => f['id'] == id,
    orElse: () => throw StateError('This meal is no longer on the menu.'),
  );
  J variants(J food) => obj(obj(data['variants'])[food['id']]);
  J sizes(J food) => obj(food['sizes']);
  int variantPrice(J food, String type, String size) => number(
    obj(obj(food['variantPrices'])[type])[size],
    number(sizes(food)[size]),
  ).round();
  int minimum(J food) {
    if (food['id'] == 'rice') {
      return mains.keys.map((id) => mainPrice(food, id)).reduce(math.min);
    }
    if (variants(food).isNotEmpty) {
      return variants(food).keys
          .expand(
            (type) =>
                sizes(food).keys.map((size) => variantPrice(food, type, size)),
          )
          .reduce(math.min);
    }
    return sizes(food).values.map((v) => number(v).round()).reduce(math.min);
  }

  int mainPrice(J f, String id) => number(
    obj(obj(f['ricePricing'])['mains'])[id],
    number(obj(mains[id])['price']),
  ).round();
  int get sidePrice =>
      number(obj(food('rice')['ricePricing'])['sideExtra'], 80).round();
  int mainExtraPrice(String id) => number(
    obj(obj(food('rice')['ricePricing'])['mainExtras'])[id],
    number(obj(mains[id])['extra']),
  ).round();
  bool ingredientAvailable(String id, double quantity) {
    final matches = stock.where((s) => s['id'] == id);
    return matches.isNotEmpty &&
        number(matches.first['qty']) + 1e-8 >= quantity &&
        (matches.first['expires'] ?? '9999').toString().compareTo(today) >= 0;
  }

  bool sideAvailable(String id) {
    final d = obj(curries[id]);
    return d.isNotEmpty &&
        obj(data['curryAvailability'])[id] != false &&
        ingredientAvailable(d['ingredient'].toString(), number(d['qty']));
  }

  static const _portionFactors = {'Large': 1.5, 'Full': 1.5, 'Medium': 1.3};

  /// The cheapest portion, then the smaller one if prices are equal. Never the
  /// first key: PostgreSQL does not keep the order of JSON keys. Same rule as
  /// the server's Pricing.cs.
  String _defaultSize(J f) {
    final type = f['id'] == 'sub' ? 'bbq' : 'chicken';
    final all = sizes(f).keys.toList()
      ..sort((a, b) {
        final price = variantPrice(f, type, a) - variantPrice(f, type, b);
        if (price != 0) return price;
        final portion = (_portionFactors[a] ?? 1.0).compareTo(
          _portionFactors[b] ?? 1.0,
        );
        return portion != 0 ? portion : a.compareTo(b);
      });
    return all.first;
  }

  J defaults(J f) {
    final size = _defaultSize(f);
    switch (f['id']) {
      case 'rice':
        return {
          'size': 'Single',
          'extras': <String>[],
          'main': 'chicken',
          'rice': 'rice',
          'curries': curries.keys.where(sideAvailable).take(4).toList(),
          'mainExtras': <String, dynamic>{},
          'sideExtras': <String, dynamic>{},
        };
      case 'sub':
        return {'size': size, 'filling': 'bbq'};
      case 'kottu':
        return {'size': size, 'type': 'chicken'};
      case 'friedrice':
        return {
          'size': size,
          'type': 'chicken',
          'extras': <String>[],
          'spice': 'Medium',
        };
      default:
        return {
          'size': size,
          'extras': <String>[],
          if (f['custom'] != true) 'spice': 'Medium',
        };
    }
  }

  Quote quote(J f, J config) {
    final id = f['id'], size = config['size'].toString();
    if (!sizes(f).containsKey(size)) {
      throw StateError('Choose an available portion.');
    }
    if (id == 'kottu' &&
        config.keys.any((k) => !['size', 'type'].contains(k))) {
      throw StateError('Kottu supports type and portion only.');
    }
    if (id == 'sub' &&
        config.keys.any((k) => !['size', 'filling'].contains(k))) {
      throw StateError('Choose submarine filling and size.');
    }
    final factor = _portionFactors[size] ?? 1.0;
    var price = number(sizes(f)[size]).round();
    final recipe = <String, double>{};
    void add(String key, double qty) {
      if (qty > 0) recipe[key] = (recipe[key] ?? 0) + qty;
    }

    for (final e in obj(f['recipe']).entries) {
      final n = number(e.value);
      add(
        e.key,
        e.key == 'subroll'
            ? n
            : e.key == 'buns'
            ? (id == 'burger' && size == 'Large' ? n + .5 : n)
            : e.key == 'eggs'
            ? (n * factor).ceilToDouble()
            : id == 'burger' && e.key == 'chicken'
            ? n * (size == 'Large' ? 2 : 1)
            : n * factor,
      );
    }
    if (variants(f).isNotEmpty) {
      final type = config[id == 'sub' ? 'filling' : 'type'].toString(),
          definition = obj(variants(f)[type]);
      if (definition.isEmpty) throw StateError('Choose an available recipe.');
      price = variantPrice(f, type, size);
      for (final e in obj(definition['recipe']).entries) {
        final n = number(e.value) * factor;
        add(e.key, ['eggs', 'sausage'].contains(e.key) ? n.ceilToDouble() : n);
      }
    }
    for (final key in list(config['extras']).map((e) => e.toString()).toSet()) {
      if (!list(f['extras']).contains(key)) {
        throw StateError('That extra is unavailable.');
      }
      final definition = obj(extras[key]);
      price += number(definition['price']).round();
      for (final e in obj(definition['recipe']).entries) {
        add(e.key, number(e.value));
      }
    }
    if (id == 'rice') {
      final main = config['main'].toString(), rice = config['rice'].toString();
      if (!mains.containsKey(main) ||
          !['rice', 'redrice', 'yellowrice'].contains(rice)) {
        throw StateError('Choose your main curry and rice.');
      }
      final sides = list(config['curries']).map((e) => e.toString()).toSet();
      if (sides.length > (main == 'veg' ? 5 : 4) ||
          sides.any((s) => !curries.containsKey(s))) {
        throw StateError('Choose up to 4 sides, or 5 for veg.');
      }
      price =
          mainPrice(f, main) +
          (rice == 'yellowrice'
              ? number(obj(f['ricePricing'])['yellow'], 50).round()
              : 0);
      add(rice, .2);
      final m = obj(mains[main]);
      if (main != 'veg') add(m['ingredient'].toString(), number(m['qty']));
      for (final key in sides) {
        final d = obj(curries[key]);
        add(d['ingredient'].toString(), number(d['qty']));
      }
      for (final e in obj(config['mainExtras']).entries) {
        final qty = number(e.value);
        final d = obj(mains[e.key]);
        if (d['ingredient'] == null ||
            qty < 0 ||
            qty > 20 ||
            qty != qty.roundToDouble()) {
          throw StateError('Invalid extra main portion.');
        }
        price += mainExtraPrice(e.key) * qty.round();
        add(d['ingredient'].toString(), number(d['qty']) * qty);
      }
      for (final e in obj(config['sideExtras']).entries) {
        final qty = number(e.value);
        final d = obj(curries[e.key]);
        if (d.isEmpty || qty < 0 || qty > 20 || qty != qty.roundToDouble()) {
          throw StateError('Invalid extra side portion.');
        }
        price += sidePrice * qty.round();
        add(d['ingredient'].toString(), number(d['qty']) * qty);
      }
    }
    return Quote(price, recipe);
  }

  bool available(J food, J config, [int quantity = 1]) {
    if (food['enabled'] == false) return false;
    try {
      if (food['id'] == 'rice' &&
          [
            ...list(config['curries']),
            ...obj(config['sideExtras']).entries
                .where((e) => number(e.value) > 0)
                .map((e) => e.key),
          ].any((id) => !sideAvailable(id.toString()))) {
        return false;
      }
      return quote(food, config).recipe.entries.every(
        (e) => ingredientAvailable(e.key, e.value * quantity),
      );
    } catch (_) {
      return false;
    }
  }

  String describeOrderLine(J line) {
    try {
      return describe(food(line['menuId'].toString()), obj(line['config']));
    } catch (_) {
      return obj(line['config'])['size']?.toString() ?? '';
    }
  }

  String describe(J f, J c) {
    final parts = <String>[];
    if (f['id'] == 'rice') {
      parts.add('${obj(mains[c['main']])['name']} meal');
      parts.add(
        {
              'rice': 'White rice',
              'redrice': 'Red rice',
              'yellowrice': 'Yellow rice',
            }[c['rice']] ??
            'Rice',
      );
      parts.add(
        list(c['curries']).map((id) => obj(curries[id])['name']).join(', '),
      );
      for (final group in ['mainExtras', 'sideExtras']) {
        for (final e in obj(
          c[group],
        ).entries.where((e) => number(e.value) > 0)) {
          parts.add(
            'Extra ${obj((group == 'mainExtras' ? mains : curries)[e.key])['name']} ×${e.value}',
          );
        }
      }
    } else if (variants(f).isNotEmpty) {
      parts.add(
        obj(
          variants(f)[c[f['id'] == 'sub' ? 'filling' : 'type']],
        )['name'].toString(),
      );
    }
    parts.add(c['size'].toString());
    if (c['spice'] != null) parts.add(c['spice'].toString());
    for (final id in list(c['extras'])) {
      parts.add(obj(extras[id])['name'].toString());
    }
    return parts.where((p) => p.isNotEmpty).join(' · ');
  }

  double distance(double lat, double lng) {
    double rad(double n) => n * math.pi / 180;
    final originLat = number(settings['latitude'], 6.9271),
        originLng = number(settings['longitude'], 79.8612);
    final a =
        math.pow(math.sin(rad(lat - originLat) / 2), 2) +
        math.cos(rad(originLat)) *
            math.cos(rad(lat)) *
            math.pow(math.sin(rad(lng - originLng) / 2), 2);
    return 6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }
}

class CartLine {
  final String menuId;
  final J config;
  int qty;
  CartLine(this.menuId, this.config, {this.qty = 1});
  J toJson() => {'menuId': menuId, 'config': config, 'qty': qty};
  factory CartLine.fromJson(J j) => CartLine(
    j['menuId'].toString(),
    obj(j['config']),
    qty: (j['qty'] as num).toInt(),
  );
}
