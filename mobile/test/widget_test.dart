import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:foody_mobile/main.dart';
import 'package:foody_mobile/models/catalog.dart';
import 'package:foody_mobile/services/app_store.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('customer can open menu, build burger, and view basket', (
    tester,
  ) async {
    final raw = obj(jsonDecode(File('assets/catalog.json').readAsStringSync()));
    for (final item in list(raw['stock'])) {
      item['expires'] = '2099-12-31';
      item['qty'] = 50;
    }
    obj(raw['settings']);
    raw['settings'] = {...obj(raw['settings']), 'open': true};
    final store = AppStore.forTest(raw);
    await tester.pumpWidget(FoodyApp(store: store));
    await tester.pumpAndSettle();
    expect(find.text('FOODY'), findsOneWidget);
    await tester.tap(find.text('Build your favourite →'));
    await tester.pumpAndSettle();
    expect(find.text('Choose your portion'), findsOneWidget);
    await tester.tap(find.textContaining('Add to basket ·'));
    await tester.pumpAndSettle();
    expect(store.cart.length, 1);
    await tester.tap(find.byIcon(Icons.shopping_bag_outlined).last);
    await tester.pumpAndSettle();
    expect(find.text('Your happy little basket'), findsOneWidget);
    expect(find.text('Continue to checkout →'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
    await tester.ensureVisible(find.text('Continue to checkout →'));
    await tester.tap(find.text('Continue to checkout →'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome back.'), findsWidgets);
    expect(store.orders, isEmpty);
    expect(find.text('Place demo order'), findsNothing);
    await tester.pumpWidget(const SizedBox());
    await tester.pumpAndSettle();
  });
}
