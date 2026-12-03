import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models/catalog.dart';

class AppStore extends ChangeNotifier {
  late Catalog catalog;
  final List<CartLine> cart = [];
  final List<J> orders = [], addresses = [];
  final Set<String> favorites = {};
  String channel = 'Takeaway', error = '', notice = '';
  bool loaded = false, busy = false, apiOnline = false;
  final String apiBase;
  String _token = '';
  J? user, pendingRequest;
  SharedPreferences? _prefs;
  final FlutterSecureStorage _secure = const FlutterSecureStorage();
  bool get loggedIn => user != null;
  bool get isApi => true;
  AppStore({
    this.apiBase = const String.fromEnvironment(
      'FOODY_API_URL',
      defaultValue: 'http://10.0.2.2:5080',
    ),
  });
  AppStore.forTest(J data) : apiBase = 'http://localhost:5080' {
    catalog = Catalog(data);
    loaded = true;
    apiOnline = true;
  }
  Future<void> initialize() async {
    _prefs = await SharedPreferences.getInstance();
    final raw = obj(
      jsonDecode(await rootBundle.loadString('assets/catalog.json')),
    );
    raw['settings'] = {
      ...obj(raw['settings']),
      'name': 'FOODY',
      'open': false,
    };
    catalog = Catalog(raw);
    try {
      final cached = _prefs?.getString('foody-public-menu');
      if (cached != null) {
        final record = obj(jsonDecode(cached));
        if (record['base'] == apiBase) {
          catalog = Catalog(obj(record['data']));
          catalog.data['settings'] = {...catalog.settings, 'open': false};
        }
      }
      _token = await _secure.read(key: 'foody-session:$apiBase') ?? '';
    } catch (_) {
      notice = 'Secure sign-in is unavailable on this device.';
    }
    await refresh();
    if (_token.isNotEmpty) {
      try {
        user = obj((await request('/api/account/me'))['user']);
        await loadPrivate();
      } catch (_) {
        user = null;
      }
    }
    loaded = true;
    notifyListeners();
  }

  Future<J> request(String path, {J? body, String method = 'GET'}) async {
    final tokenAtStart = _token;
    final uri = Uri.parse('$apiBase$path');
    final request = http.Request(
      body != null && method == 'GET' ? 'POST' : method,
      uri,
    );
    request.headers['Accept'] = 'application/json';
    if (_token.isNotEmpty) request.headers['Authorization'] = 'Bearer $_token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final http.Response response;
    try {
      response = await http.Response.fromStream(
        await request.send().timeout(const Duration(seconds: 20)),
      );
    } on TimeoutException {
      throw StateError(
        "Can't reach FOODY right now. Check your internet connection and try again.",
      );
    } on http.ClientException {
      throw StateError(
        "Can't reach FOODY right now. Check your internet connection and try again.",
      );
    }
    J data;
    try {
      data = obj(jsonDecode(response.body));
    } catch (_) {
      throw StateError(
        'Ordering is temporarily unavailable. Please try again shortly.',
      );
    }
    if (response.statusCode >= 400) {
      if (response.statusCode == 401 && _token == tokenAtStart) {
        await clearSession();
      }
      throw StateError(
        data['error']?.toString() ?? 'Please try again shortly.',
      );
    }
    return data;
  }

  Future<void> refresh() async {
    try {
      final data = await request('/api/menu');
      catalog = Catalog(data);
      apiOnline = true;
      error = '';
      await _prefs?.setString(
        'foody-public-menu',
        jsonEncode({'base': apiBase, 'data': data}),
      );
      await sanitizeCart();
    } catch (_) {
      apiOnline = false;
      catalog.data['settings'] = {...catalog.settings, 'open': false};
      error = 'The kitchen is temporarily unavailable online. Please check back shortly.';
    }
    notifyListeners();
  }

  Future<void> login(String email, String password) async {
    final response = await request(
      '/api/auth/login',
      body: {'email': email.trim(), 'password': password, 'client': 'mobile'},
    );
    _token = response['accessToken'].toString();
    await _secure.write(key: 'foody-session:$apiBase', value: _token);
    user = obj(response['user']);
    await loadPrivate(keepCart: true);
    notifyListeners();
  }

  Future<String> register(String name, String email) async => (await request(
    '/api/auth/register',
    body: {'name': name.trim(), 'email': email.trim()},
  ))['message'].toString();
  Future<String> forgotPassword(String email) async => (await request(
    '/api/auth/forgot-password',
    body: {'email': email.trim()},
  ))['message'].toString();
  Future<void> loadPrivate({bool keepCart = false}) async {
    if (user == null) return;
    final accountId = user!['id'];
    favorites
      ..clear()
      ..addAll(list(user!['favorites']).map((v) => v.toString()));
    if (!keepCart || cart.isEmpty) {
      cart.clear();
      final value = _prefs?.getString('foody-cart:${user!['id']}');
      if (value != null) {
        try {
          cart.addAll(
            list(jsonDecode(value)).map((v) => CartLine.fromJson(obj(v))),
          );
        } catch (_) {}
      }
    }
    await sanitizeCart();
    await refreshOrders();
    final addressData = await request('/api/account/addresses');
    if (user?['id'] != accountId) return;
    addresses
      ..clear()
      ..addAll(list(addressData['addresses']).map(obj));
    try {
      final value = await _secure.read(key: 'foody-pending:${user!['id']}');
      if (value != null) pendingRequest = obj(jsonDecode(value));
    } catch (_) {}
  }

  Future<void> refreshOrders() async {
    if (!loggedIn) return;
    final accountId = user?['id'];
    final data = await request('/api/account/orders');
    if (user?['id'] != accountId) return;
    orders
      ..clear()
      ..addAll(list(data['orders']).map(obj));
    notifyListeners();
  }

  Future<void> updateProfile(String name, String phone) async {
    final id = user?['id'];
    final response = await request(
      '/api/account/me',
      method: 'PUT',
      body: {'name': name, 'phone': phone},
    );
    if (user?['id'] != id) return;
    user = obj(response['user']);
    notifyListeners();
  }

  Future<void> changePassword(String current, String next) async {
    await request(
      '/api/account/password',
      body: {'currentPassword': current, 'password': next},
    );
  }

  Future<void> saveAddress(
    String address,
    double lat,
    double lng, {
    String label = 'Home',
  }) async {
    final accountId = user?['id'];
    final a = await request(
      '/api/account/addresses',
      body: {
        'label': label,
        'address': address,
        'latitude': lat,
        'longitude': lng,
      },
    );
    if (user?['id'] != accountId) return;
    addresses.add(a);
    notifyListeners();
  }

  Future<void> removeAddress(String id) async {
    await request('/api/account/addresses/$id', method: 'DELETE');
    addresses.removeWhere((a) => a['id'] == id);
    notifyListeners();
  }

  Future<void> deleteAccount(String password) async {
    final id = user?['id'];
    await request(
      '/api/account/me',
      method: 'DELETE',
      body: {'password': password},
    );
    if (user?['id'] == id) await clearSession();
  }

  Future<void> logout() async {
    final id = user?['id'];
    try {
      await request('/api/account/logout', body: {});
    } finally {
      if (user?['id'] == id) await clearSession();
    }
  }

  Future<void> clearSession() async {
    final id = user?['id'];
    _token = '';
    user = null;
    cart.clear();
    orders.clear();
    addresses.clear();
    favorites.clear();
    pendingRequest = null;
    try {
      await _secure.delete(key: 'foody-session:$apiBase');
      if (id != null) {
        await _prefs?.remove('foody-cart:$id');
        await _secure.delete(key: 'foody-pending:$id');
      }
    } catch (_) {}
    notifyListeners();
  }

  Future<void> sanitizeCart() async {
    final before = cart.length;
    cart.removeWhere((l) {
      try {
        catalog.quote(catalog.food(l.menuId), l.config);
        return l.qty < 1 || l.qty > 20;
      } catch (_) {
        return true;
      }
    });
    if (before != cart.length) {
      pendingRequest = null;
      notice = 'Some basket items changed on the menu and were removed. Please choose their updated portions.';
    }
    await persist();
  }

  Future<void> persist() async {
    if (user != null) {
      await _prefs?.setString(
        'foody-cart:${user!['id']}',
        jsonEncode(cart.map((l) => l.toJson()).toList()),
      );
    }
  }

  Future<void> toggleFavorite(String id) async {
    if (!loggedIn) throw StateError('Sign in to save your favourites.');
    final accountId = user!['id'];
    final next = {...favorites};
    next.contains(id) ? next.remove(id) : next.add(id);
    final response = await request(
      '/api/account/me',
      method: 'PUT',
      body: {'favorites': next.toList()},
    );
    if (user?['id'] != accountId) return;
    user = obj(response['user']);
    favorites
      ..clear()
      ..addAll(next);
    notifyListeners();
  }

  void chooseChannel(String next) {
    channel = next;
    pendingRequest = null;
    notifyListeners();
  }

  int get subtotal => cart.fold(
    0,
    (sum, l) =>
        sum + catalog.quote(catalog.food(l.menuId), l.config).price * l.qty,
  );
  int get deliveryFee => channel == 'Delivery'
      ? number(catalog.settings['deliveryFee']).round()
      : 0;
  void add(J food, J config) {
    if (!apiOnline || catalog.settings['open'] == false) {
      throw StateError('The kitchen is not accepting orders right now.');
    }
    if (!catalog.available(food, config)) {
      throw StateError('This meal is currently unavailable.');
    }
    final found = cart.where(
      (l) =>
          l.menuId == food['id'] && jsonEncode(l.config) == jsonEncode(config),
    );
    if (found.isNotEmpty) {
      if (found.first.qty >= 20) throw StateError('Maximum 20 of each meal.');
      found.first.qty++;
    } else {
      if (cart.length >= 30) {
        throw StateError('Your basket can contain up to 30 different meals.');
      }
      cart.add(CartLine(food['id'].toString(), copy(config)));
    }
    pendingRequest = null;
    persist();
    notifyListeners();
  }

  void changeQty(int index, int delta) {
    final l = cart[index];
    if (l.qty + delta <= 0) {
      cart.removeAt(index);
    } else if (l.qty + delta <= 20) {
      l.qty += delta;
    }
    pendingRequest = null;
    persist();
    notifyListeners();
  }

  Future<J> place({
    required String name,
    required String phone,
    String table = '',
    String address = '',
    double? latitude,
    double? longitude,
    String payment = 'Cash',
    String billingFirstName = '',
    String billingLastName = '',
    String billingAddress = '',
    String billingCity = '',
  }) async {
    if (!loggedIn) throw StateError('Sign in before placing your order.');
    if (busy) throw StateError('Your order is already being submitted.');
    if (!apiOnline) {
      throw StateError('Reconnect to the kitchen before placing an order.');
    }
    if (cart.isEmpty) throw StateError('Your basket is empty.');
    if (name.trim().isEmpty ||
        !RegExp(r'^(?:\+94|0)7\d{8}$')
            .hasMatch(phone.replaceAll(RegExp(r'[ -]'), ''))) {
      throw StateError('Enter your name and a valid Sri Lankan mobile number.');
    }
    if (channel == 'Dine-in' && !RegExp(r'^[1-9]\d?$').hasMatch(table)) {
      throw StateError('Enter a table number from 1 to 99.');
    }
    if (channel == 'Delivery' &&
        (address.trim().isEmpty ||
            latitude == null ||
            longitude == null ||
            catalog.distance(latitude, longitude) > 15)) {
      throw StateError('Choose a delivery address and pin within 15 km.');
    }
    final accountId = user!['id'];
    busy = true;
    notifyListeners();
    try {
      final data = {
        'name': name.trim(),
        'phone': phone.replaceAll(RegExp(r'[ -]'), ''),
        'channel': channel,
        'table': table,
        'address': address,
        'latitude': latitude,
        'longitude': longitude,
        'payment': payment,
        'billingFirstName': billingFirstName.trim(),
        'billingLastName': billingLastName.trim(),
        'billingAddress': billingAddress.trim(),
        'billingCity': billingCity.trim(),
        'items': cart.map((l) => l.toJson()).toList(),
      };
      final fingerprint = jsonEncode(data);
      if (pendingRequest?['_fingerprint'] != fingerprint) {
        pendingRequest = {
          ...data,
          'clientRequestId': const Uuid().v4(),
          '_fingerprint': fingerprint,
        };
      }
      await _secure.write(
        key: 'foody-pending:${user!['id']}',
        value: jsonEncode(pendingRequest),
      );
      final payload = copy(pendingRequest!)..remove('_fingerprint');
      final order = await request('/api/orders', body: payload);
      if (user?['id'] != accountId) {
        throw StateError(
          'Your order was received on the previous account. Sign in to that account to view it.',
        );
      }
      orders.removeWhere((o) => o['id'] == order['id']);
      orders.insert(0, order);
      cart.clear();
      pendingRequest = null;
      await persist();
      try {
        await _secure.delete(key: 'foody-pending:${user!['id']}');
      } catch (_) {}
      notifyListeners();
      return order;
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  Future<String> checkoutCard(J order, String brand) async => (await request(
    '/api/orders/${order['id']}/payment',
    body: {'brand': brand},
  ))['checkoutUrl'].toString();
  Future<void> refreshOrder(J order) async {
    order.addAll(await request('/api/orders/${order['id']}'));
    notifyListeners();
  }

  Future<void> cancelOrder(J order) async {
    order.addAll(await request('/api/orders/${order['id']}/cancel', body: {}));
    notifyListeners();
    await refresh();
  }

  /// Rates a completed order: food, service and restaurant, 1 to 5 stars each.
  Future<void> saveReview(
    J order, {
    required int food,
    required int service,
    required int restaurant,
    String comment = '',
  }) async {
    order['review'] = await request(
      '/api/orders/${order['id']}/review',
      body: {
        'food': food,
        'service': service,
        'restaurant': restaurant,
        'comment': comment.trim(),
      },
    );
    notifyListeners();
  }
}
