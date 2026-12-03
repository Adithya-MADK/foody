import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:foody_mobile/services/app_store.dart';

class RealNetwork extends HttpOverrides {}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('verified customer places a private API order', () async {
    await http.runWithClient(() async {
      FlutterSecureStorage.setMockInitialValues({});
      SharedPreferences.setMockInitialValues({});
      final store = AppStore(
        apiBase: const String.fromEnvironment(
          'FOODY_TEST_API',
          defaultValue: 'http://localhost:5080',
        ),
      );
      await store.initialize();
      await store.login(
        const String.fromEnvironment('FOODY_TEST_EMAIL'),
        const String.fromEnvironment('FOODY_TEST_PASSWORD'),
      );
      final food = store.catalog.food('burger');
      store.add(food, {...store.catalog.defaults(food), 'size': 'Small'});
      final o = await store.place(name: 'Native customer', phone: '0771234567');
      expect(o['total'], 950);
      await store.refreshOrder(o);
      expect(o['status'], 'New');
      await store.cancelOrder(o);
      expect(o['status'], 'Cancelled');
      await store.logout();
      expect(store.orders, isEmpty);
      expect(store.user, isNull);
      store.dispose();
    }, () => IOClient(RealNetwork().createHttpClient(null)));
  }, skip: !const bool.fromEnvironment('FOODY_LIVE_API_TEST'));
}
