import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:foody_mobile/models/catalog.dart';
import 'package:foody_mobile/services/app_store.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test(
    'late order response cannot expose the previous customer history',
    () async {
      final store = AppStore.forTest(
        obj(jsonDecode(File('assets/catalog.json').readAsStringSync())),
      );
      store.user = {'id': 'account-a'};
      final started = Completer<void>(), response = Completer<http.Response>();
      await http.runWithClient(
        () async {
          final pending = store.refreshOrders();
          await started.future;
          store.user = {'id': 'account-b'};
          response.complete(
            http.Response(
              jsonEncode({
                'orders': [
                  {'id': 'private-a-order', 'customer': 'Customer A'},
                ],
              }),
              200,
              headers: {'content-type': 'application/json'},
            ),
          );
          await pending;
          expect(store.orders, isEmpty);
        },
        () => MockClient((_) async {
          started.complete();
          return response.future;
        }),
      );
      store.dispose();
    },
  );
  test(
    'signing out removes private account state from the device view',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final store = AppStore.forTest(
        obj(jsonDecode(File('assets/catalog.json').readAsStringSync())),
      );
      store.user = {'id': 'account-a'};
      store.orders.add({'id': 'a-order'});
      store.addresses.add({'id': 'a-address'});
      store.favorites.add('burger');
      store.cart.add(CartLine('burger', {'size': 'Small', 'extras': []}));
      await http.runWithClient(
        () => store.logout(),
        () => MockClient(
          (_) async => http.Response(
            '{"message":"Signed out"}',
            200,
            headers: {'content-type': 'application/json'},
          ),
        ),
      );
      expect(store.user, isNull);
      expect(store.orders, isEmpty);
      expect(store.addresses, isEmpty);
      expect(store.cart, isEmpty);
      expect(store.favorites, isEmpty);
      store.dispose();
    },
  );
}
