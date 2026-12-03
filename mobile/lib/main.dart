import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import 'models/catalog.dart';
import 'services/app_store.dart';
import 'widgets/food_photo.dart';
import 'widgets/account_view.dart';

const coral = Color(0xffed7853),
    ink = Color(0xff303c32),
    cream = Color(0xfffaf8f2);
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  LicenseRegistry.addLicense(() async* {
    yield LicenseEntryWithLineBreaks([
      'Manrope',
    ], await rootBundle.loadString('assets/fonts/OFL-Manrope.txt'));
  });
  final store = AppStore();
  runApp(FoodyApp(store: store));
  store.initialize();
}

class FoodyApp extends StatelessWidget {
  final AppStore store;
  const FoodyApp({super.key, required this.store});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'FOODY',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      fontFamily: 'Manrope',
      colorScheme: ColorScheme.fromSeed(
        seedColor: coral,
        primary: coral,
        secondary: ink,
        surface: cream,
      ),
      scaffoldBackgroundColor: cream,
      appBarTheme: const AppBarTheme(
        backgroundColor: cream,
        foregroundColor: ink,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
        ),
      ),
    ),
    home: Home(store: store),
  );
}

void tell(BuildContext c, Object e) {
  ScaffoldMessenger.of(c).showSnackBar(
    SnackBar(content: Text(e.toString().replaceFirst('Bad state: ', ''))),
  );
}

class Home extends StatefulWidget {
  final AppStore store;
  const Home({super.key, required this.store});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> with WidgetsBindingObserver {
  int tab = 0;
  String category = 'All', search = '';
  AppStore get s => widget.store;

  /// Keeps meal availability current: stock changes in the kitchen while the
  /// app is open, so the menu is reloaded every 30 seconds and whenever the
  /// app comes back to the foreground.
  Timer? menuTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    menuTimer = Timer.periodic(const Duration(seconds: 30), (_) => s.refresh());
  }

  @override
  void dispose() {
    menuTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) s.refresh();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: s,
    builder: (context, _) => Scaffold(
      appBar: AppBar(
        title: const Text(
          'FOODY',
          style: TextStyle(
            fontSize: 32,
            fontWeight: FontWeight.w900,
            letterSpacing: -1,
          ),
        ),
        actions: [
          IconButton(
            tooltip: s.loggedIn ? 'Your account' : 'Sign in',
            onPressed: () => setState(() => tab = 4),
            icon: const Icon(Icons.person_outline),
          ),
        ],
      ),
      body: !s.loaded
          ? const Center(child: CircularProgressIndicator())
          : IndexedStack(
              index: tab,
              children: [
                menu(),
                basket(),
                history(),
                menu(favorites: true),
                settings(),
              ],
            ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (v) {
          setState(() => tab = v);
          if (v == 2 && s.loggedIn) {
            s.refreshOrders().catchError((Object e) {
              if (context.mounted) tell(context, e);
            });
          }
        },
        destinations: [
          const NavigationDestination(
            icon: Icon(Icons.restaurant_menu),
            label: 'Menu',
          ),
          NavigationDestination(
            icon: Badge(
              label: Text('${s.cart.fold<int>(0, (sum, l) => sum + l.qty)}'),
              isLabelVisible: s.cart.isNotEmpty,
              child: const Icon(Icons.shopping_bag_outlined),
            ),
            label: 'Basket',
          ),
          const NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            label: 'Orders',
          ),
          const NavigationDestination(
            icon: Icon(Icons.favorite_outline),
            label: 'Saved',
          ),
          const NavigationDestination(icon: Icon(Icons.tune), label: 'Account'),
        ],
      ),
    ),
  );
  Widget menu({bool favorites = false}) {
    final foods = s.catalog.menu
        .where(
          (f) =>
              (!favorites || s.favorites.contains(f['id'])) &&
              (category == 'All' || f['category'] == category) &&
              ('${f['name']} ${f['description']}').toLowerCase().contains(
                search.toLowerCase(),
              ),
        )
        .toList();
    return RefreshIndicator(
      onRefresh: s.refresh,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          if (!favorites) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(24),
              child: Stack(
                children: [
                  Image.asset(
                    'assets/hero-burger.png',
                    height: 260,
                    width: double.infinity,
                    fit: BoxFit.cover,
                  ),
                  Positioned(
                    left: 20,
                    bottom: 20,
                    right: 20,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Good food.\nYour kind of good.',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 28,
                            fontWeight: FontWeight.w900,
                            shadows: [Shadow(blurRadius: 18)],
                          ),
                        ),
                        const SizedBox(height: 10),
                        FilledButton(
                          onPressed: () => openMeal(s.catalog.food('burger')),
                          child: const Text('Build your favourite →'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            channels(),
            if (s.error.isNotEmpty) notice(s.error),
            if (s.notice.isNotEmpty) notice(s.notice),

            if (s.catalog.settings['open'] == false)
              notice('Kitchen paused. Please come back soon.'),
            const SizedBox(height: 20),
            const Text(
              'In a hurry?',
              style: TextStyle(fontSize: 23, fontWeight: FontWeight.bold),
            ),
            const Text('A favourite rice meal, ready in one tap.'),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: s.catalog.mains.keys.map((id) {
                  final f = s.catalog.food('rice'), c = s.catalog.defaults(f);
                  c['main'] = id;
                  if (id == 'veg') {
                    c['curries'] = s.catalog.curries.keys
                        .where(s.catalog.sideAvailable)
                        .take(5)
                        .toList();
                  }
                  return Padding(
                    padding: const EdgeInsets.only(
                      right: 8,
                      top: 10,
                      bottom: 14,
                    ),
                    child: ActionChip(
                      label: Text(
                        '${obj(s.catalog.mains[id])['name']} · ${money(s.catalog.quote(f, c).price)}',
                      ),
                      onPressed: s.catalog.available(f, c)
                          ? () => add(f, c)
                          : null,
                    ),
                  );
                }).toList(),
              ),
            ),
          ],
          Text(
            favorites ? 'Your saved favourites' : 'What sounds good?',
            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 27),
          ),
          const SizedBox(height: 14),
          TextField(
            decoration: const InputDecoration(
              hintText: 'Find your favourite…',
              prefixIcon: Icon(Icons.search),
            ),
            onChanged: (v) => setState(() => search = v),
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children:
                  [
                        'All',
                        ...s.catalog.menu
                            .map((f) => f['category'].toString())
                            .toSet(),
                      ]
                      .map(
                        (v) => Padding(
                          padding: const EdgeInsets.only(right: 7),
                          child: ChoiceChip(
                            label: Text(v),
                            selected: category == v,
                            onSelected: (_) => setState(() => category = v),
                          ),
                        ),
                      )
                      .toList(),
            ),
          ),
          const SizedBox(height: 16),
          if (foods.isEmpty)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Text('No meals here yet. Try another category.'),
            ),
          LayoutBuilder(
            builder: (context, constraints) {
              final count = constraints.maxWidth > 700
                  ? 3
                  : constraints.maxWidth > 480
                  ? 2
                  : 1;
              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: count,
                  mainAxisExtent: 385,
                  crossAxisSpacing: 14,
                  mainAxisSpacing: 14,
                ),
                itemCount: foods.length,
                itemBuilder: (_, i) => foodCard(foods[i]),
              );
            },
          ),
          const SizedBox(height: 20),
        ],
      ),
    );
  }

  Widget channels() => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    child: SegmentedButton<String>(
      segments: const [
        ButtonSegment(
          value: 'Dine-in',
          label: Text('Dine-in'),
          icon: Icon(Icons.restaurant),
        ),
        ButtonSegment(
          value: 'Takeaway',
          label: Text('Takeaway'),
          icon: Icon(Icons.shopping_bag_outlined),
        ),
        ButtonSegment(
          value: 'Delivery',
          label: Text('Delivery'),
          icon: Icon(Icons.delivery_dining),
        ),
      ],
      selected: {s.channel},
      onSelectionChanged: (v) => s.chooseChannel(v.first),
    ),
  );
  Widget notice(String text) => Container(
    margin: const EdgeInsets.symmetric(vertical: 8),
    padding: const EdgeInsets.all(13),
    decoration: BoxDecoration(
      color: const Color(0xfff7edd7),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Text(text, style: const TextStyle(fontSize: 12)),
  );
  Widget foodCard(J f) {
    final c = s.catalog.defaults(f),
        available =
            s.catalog.available(f, c) && s.catalog.settings['open'] != false;
    return Card(
      color: Colors.white,
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Stack(
            children: [
              FoodPhoto(
                catalog: s.catalog,
                food: f,
                config: c,
                apiBase: s.apiBase,
                height: 190,
              ),
              Positioned(
                top: 4,
                right: 4,
                child: IconButton(
                  tooltip: 'Save favourite',
                  onPressed: () => s.toggleFavorite(f['id'].toString()),
                  icon: Icon(
                    s.favorites.contains(f['id'])
                        ? Icons.favorite
                        : Icons.favorite_border,
                    color: coral,
                  ),
                ),
              ),
            ],
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    f['name'].toString(),
                    style: const TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    f['description'].toString(),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: Colors.grey.shade600, fontSize: 12),
                  ),
                  const Spacer(),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'From ${money(s.catalog.minimum(f))}',
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                      TextButton(
                        onPressed: f['enabled'] == false
                            ? null
                            : () => openMeal(f),
                        child: const Text('Make it yours'),
                      ),
                    ],
                  ),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.tonal(
                      onPressed: available ? () => add(f, c) : null,
                      child: Text(available ? 'Quick add' : 'Unavailable'),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  void add(J f, J c) {
    try {
      s.add(f, c);
      tell(context, 'Added ${f['name']} to your basket.');
    } catch (e) {
      tell(context, e);
    }
  }

  void openMeal(J f) => Navigator.push(
    context,
    MaterialPageRoute(
      builder: (_) => MealBuilder(store: s, food: f),
    ),
  );
  Widget basket() {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (s.notice.isNotEmpty) notice(s.notice),
        const Text(
          'Your happy little basket',
          style: TextStyle(fontSize: 27, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 16),
        channels(),
        const SizedBox(height: 12),
        if (s.cart.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 60),
            child: Column(
              children: [
                const Icon(Icons.shopping_bag_outlined, size: 64, color: coral),
                const SizedBox(height: 16),
                const Text('Something delicious belongs here.'),
                TextButton(
                  onPressed: () => setState(() => tab = 0),
                  child: const Text('Explore the menu'),
                ),
              ],
            ),
          ),
        for (var i = 0; i < s.cart.length; i++) cartRow(i),
        if (s.cart.isNotEmpty) ...[
          const Divider(),
          totalRow('Meals', s.subtotal),
          if (s.channel == 'Delivery')
            totalRow('Restaurant delivery · 15 km', s.deliveryFee),
          totalRow('Total', s.subtotal + s.deliveryFee, bold: true),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: s.busy ? null : goCheckout,
            child: const Text('Continue to checkout →'),
          ),
        ],
      ],
    );
  }

  Widget cartRow(int index) {
    final line = s.cart[index], f = s.catalog.food(line.menuId);
    return Card(
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              f['name'].toString(),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            Text(
              s.catalog.describe(f, line.config),
              style: const TextStyle(fontSize: 12),
            ),
            Row(
              children: [
                Text(
                  money(s.catalog.quote(f, line.config).price * line.qty),
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                const Spacer(),
                IconButton(
                  onPressed: () => s.changeQty(index, -1),
                  icon: const Icon(Icons.remove_circle_outline),
                ),
                Text('${line.qty}'),
                IconButton(
                  onPressed: () => s.changeQty(index, 1),
                  icon: const Icon(Icons.add_circle_outline),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget totalRow(String label, int value, {bool bold = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 7),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              fontWeight: bold ? FontWeight.bold : FontWeight.normal,
              fontSize: bold ? 20 : 14,
            ),
          ),
        ),
        Text(
          money(value),
          style: TextStyle(
            fontWeight: bold ? FontWeight.bold : FontWeight.normal,
            fontSize: bold ? 22 : 14,
          ),
        ),
      ],
    ),
  );
  Widget history() {
    if (!s.loggedIn) return SignInPage(store: s);
    return RefreshIndicator(
      onRefresh: s.refreshOrders,
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'Your orders',
            style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
          ),
          const Text(
            'Private to your account. Tap an order to see its progress.',
          ),
          if (s.orders.isEmpty)
            const Padding(
              padding: EdgeInsets.all(50),
              child: Text('Your next favourite meal is waiting.'),
            ),
          for (final o in s.orders)
            Card(
              color: Colors.white,
              child: ListTile(
                title: Text(o['number'].toString()),
                subtitle: Text(
                  '${statusLabel(o['status'])} · ${o['channel']}\n${money(number(o['total']))}',
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => OrderPage(store: s, order: o),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget settings() => AccountView(store: s);
  Future<void> goCheckout() async {
    if (!s.loggedIn) {
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (ctx) =>
              SignInPage(store: s, onSuccess: () => Navigator.pop(ctx)),
        ),
      );
    }
    if (mounted && s.loggedIn) {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => Checkout(store: s)),
      );
    }
  }
}

class MealBuilder extends StatefulWidget {
  final AppStore store;
  final J food;
  const MealBuilder({super.key, required this.store, required this.food});
  @override
  State<MealBuilder> createState() => _MealBuilderState();
}

class _MealBuilderState extends State<MealBuilder> {
  late J c;
  AppStore get s => widget.store;
  J get f => widget.food;
  Catalog get cat => s.catalog;
  @override
  void initState() {
    super.initState();
    c = cat.defaults(f);
  }

  Widget heading(String text) => Padding(
    padding: const EdgeInsets.only(top: 20, bottom: 9),
    child: Text(
      text,
      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 20),
    ),
  );
  Widget choices(Map<String, String> values, String key) => Wrap(
    spacing: 8,
    runSpacing: 7,
    children: values.entries
        .map(
          (e) => ChoiceChip(
            label: Text(e.value),
            selected: c[key] == e.key,
            onSelected: (_) => setState(() {
              c[key] = e.key;
              if (key == 'main' &&
                  e.key != 'veg' &&
                  list(c['curries']).length > 4) {
                c['curries'] = list(c['curries']).take(4).toList();
              }
            }),
          ),
        )
        .toList(),
  );
  @override
  Widget build(BuildContext context) {
    final available = cat.available(f, c) && cat.settings['open'] != false;
    return Scaffold(
      appBar: AppBar(title: Text(f['name'].toString())),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: FilledButton(
            onPressed: available
                ? () {
                    try {
                      s.add(f, c);
                      Navigator.pop(context);
                      tell(context, 'Your meal is in the basket.');
                    } catch (e) {
                      tell(context, e);
                    }
                  }
                : null,
            child: Text(
              available
                  ? 'Add to basket · ${money(cat.quote(f, c).price)}'
                  : 'Currently unavailable',
            ),
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        children: [
          Container(
            decoration: BoxDecoration(
              color: const Color(0xffefe9dc),
              borderRadius: BorderRadius.circular(25),
            ),
            child: FoodPhoto(
              catalog: cat,
              food: f,
              config: c,
              apiBase: s.apiBase,
              height: 300,
              builder: true,
            ),
          ),
          const SizedBox(height: 8),
          const Text(
            'Your ingredients, brought together.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Color(0xff8e8e7a), fontSize: 12),
          ),
          if (f['id'] == 'rice')
            ...riceControls()
          else ...[
            if (cat.variants(f).isNotEmpty) ...[
              heading(
                f['id'] == 'sub' ? 'Choose your filling' : 'Choose your recipe',
              ),
              choices({
                for (final e in cat.variants(f).entries)
                  e.key: '${obj(e.value)['name']}',
              }, f['id'] == 'sub' ? 'filling' : 'type'),
            ],
            heading('Choose your portion'),
            choices({
              for (final size in cat.sizes(f).keys)
                size:
                    '$size · ${money(cat.variants(f).isEmpty ? number(cat.sizes(f)[size]) : cat.variantPrice(f, c[f['id'] == 'sub' ? 'filling' : 'type'].toString(), size))}',
            }, 'size'),
            if (!['sub', 'kottu'].contains(f['id']) && f['custom'] != true) ...[
              heading('Make it your way'),
              choices({
                'Mild': 'Mild',
                'Medium': 'Medium',
                'Hot': 'Hot',
              }, 'spice'),
              for (final id in list(f['extras']))
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(obj(cat.extras[id])['name'].toString()),
                  subtitle: Text(
                    '+ ${money(number(obj(cat.extras[id])['price']))}',
                  ),
                  value: list(c['extras']).contains(id),
                  onChanged: (v) => setState(() {
                    final values = List<dynamic>.from(list(c['extras']));
                    v == true ? values.add(id) : values.remove(id);
                    c['extras'] = values;
                  }),
                ),
            ],
            if (f['id'] == 'kottu')
              const Padding(
                padding: EdgeInsets.only(top: 20),
                child: Text(
                  'Prepared kitchen recipes · Choose type and portion only.',
                ),
              ),
          ],
          const SizedBox(height: 20),
        ],
      ),
    );
  }

  List<Widget> riceControls() => [
    heading('Pick your main curry'),
    choices({
      for (final e in cat.mains.entries)
        e.key: '${obj(e.value)['name']} · ${money(cat.mainPrice(f, e.key))}',
    }, 'main'),
    heading('Your rice'),
    choices({
      'rice': 'White · included',
      'redrice': 'Red · included',
      'yellowrice':
          'Yellow · + ${money(number(obj(f['ricePricing'])['yellow'], 50))}',
    }, 'rice'),
    heading('Spoon in ${c['main'] == 'veg' ? '5' : '4'} included curries'),
    Text(
      '${list(c['curries']).length} selected · No extra charge for your included sides.',
    ),
    Wrap(
      spacing: 8,
      runSpacing: 8,
      children: cat.curries.entries.map((e) {
        final selected = list(c['curries']).contains(e.key),
            enabled = cat.sideAvailable(e.key);
        return FilterChip(
          avatar: Text(obj(e.value)['emoji']?.toString() ?? '🥣'),
          label: Text(obj(e.value)['name'].toString()),
          selected: selected,
          onSelected: enabled
              ? (v) => setState(() {
                  final values = List<dynamic>.from(list(c['curries']));
                  if (v) {
                    if (values.length >= (c['main'] == 'veg' ? 5 : 4)) {
                      tell(
                        context,
                        'Your included curries are full. Use extra portions below.',
                      );
                      return;
                    }
                    values.add(e.key);
                  } else {
                    values.remove(e.key);
                  }
                  c['curries'] = values;
                })
              : null,
        );
      }).toList(),
    ),
    heading('A little extra?'),
    for (final e in cat.mains.entries.where((e) => e.key != 'veg'))
      extraRow(
        e.key,
        obj(e.value)['name'].toString(),
        cat.mainExtraPrice(e.key),
        'mainExtras',
      ),
    for (final e in cat.curries.entries)
      extraRow(
        e.key,
        obj(e.value)['name'].toString(),
        cat.sidePrice,
        'sideExtras',
      ),
    const Padding(
      padding: EdgeInsets.only(top: 16),
      child: Text(
        'Single portion · Rice and curries are already cooked, so there is no spice selector.',
      ),
    ),
  ];
  Widget extraRow(String id, String name, int price, String group) {
    final qty = number(obj(c[group])[id]).round();
    return Row(
      children: [
        Expanded(child: Text('$name · + ${money(price)}')),
        IconButton(
          onPressed: qty > 0
              ? () => setState(() => objSet(group, id, qty - 1))
              : null,
          icon: const Icon(Icons.remove_circle_outline),
        ),
        Text('$qty'),
        IconButton(
          onPressed: qty < 20
              ? () => setState(() => objSet(group, id, qty + 1))
              : null,
          icon: const Icon(Icons.add_circle_outline),
        ),
      ],
    );
  }

  void objSet(String group, String id, int qty) {
    final values = obj(c[group]);
    values[id] = qty;
    c[group] = values;
  }
}

class Checkout extends StatefulWidget {
  final AppStore store;
  const Checkout({super.key, required this.store});
  @override
  State<Checkout> createState() => _CheckoutState();
}

class _CheckoutState extends State<Checkout> {
  final name = TextEditingController(),
      phone = TextEditingController(),
      table = TextEditingController(),
      address = TextEditingController(),
      first = TextEditingController(),
      last = TextEditingController(),
      billing = TextEditingController(),
      city = TextEditingController();
  LatLng? pin;
  String payment = 'Cash', brand = 'VISA';
  bool saveAddress = false;
  AppStore get s => widget.store;
  @override
  void initState() {
    super.initState();
    name.text = s.user?['name']?.toString() ?? '';
    phone.text = s.user?['phone']?.toString() ?? '';
    final pending = s.pendingRequest;
    if (pending != null) {
      name.text = pending['name']?.toString() ?? name.text;
      phone.text = pending['phone']?.toString() ?? phone.text;
      table.text = pending['table']?.toString() ?? '';
      address.text = pending['address']?.toString() ?? '';
      first.text = pending['billingFirstName']?.toString() ?? '';
      last.text = pending['billingLastName']?.toString() ?? '';
      billing.text = pending['billingAddress']?.toString() ?? '';
      city.text = pending['billingCity']?.toString() ?? '';
      payment = pending['payment']?.toString() ?? 'Cash';
      if (pending['latitude'] is num && pending['longitude'] is num) {
        pin = LatLng(number(pending['latitude']), number(pending['longitude']));
      }
    }
  }

  @override
  void dispose() {
    for (final c in [name, phone, table, address, first, last, billing, city]) {
      c.dispose();
    }
    super.dispose();
  }

  Widget field(TextEditingController c, String label, {TextInputType? type}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 13),
        child: TextField(
          controller: c,
          keyboardType: type,
          decoration: InputDecoration(labelText: label),
        ),
      );
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: s,
    builder: (context, _) => Scaffold(
      appBar: AppBar(title: const Text('Almost delicious')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            '${s.channel} · ${money(s.subtotal + s.deliveryFee)}',
            style: const TextStyle(fontSize: 25, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 20),
          field(name, 'Your name'),
          field(phone, 'Mobile number', type: TextInputType.phone),
          if (s.channel == 'Dine-in')
            field(table, 'Table number · 1–99', type: TextInputType.number),
          if (s.channel == 'Delivery') ...[
            if (s.addresses.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 15),
                child: DropdownButtonFormField<String>(
                  decoration: const InputDecoration(labelText: 'Saved address'),
                  items: s.addresses
                      .map(
                        (a) => DropdownMenuItem(
                          value: a['id'].toString(),
                          child: Text(a['label'].toString()),
                        ),
                      )
                      .toList(),
                  onChanged: (id) {
                    final a = s.addresses.firstWhere((a) => a['id'] == id);
                    setState(() {
                      address.text = a['address'].toString();
                      pin = LatLng(
                        number(a['latitude']),
                        number(a['longitude']),
                      );
                    });
                  },
                ),
              ),
            field(address, 'Delivery address'),
            OutlinedButton.icon(
              onPressed: choosePin,
              icon: const Icon(Icons.location_on_outlined),
              label: Text(
                pin == null
                    ? 'Choose your delivery pin'
                    : '${pin!.latitude.toStringAsFixed(5)}, ${pin!.longitude.toStringAsFixed(5)}',
              ),
            ),
            Text(
              pin == null
                  ? 'Restaurant delivery within 15 km.'
                  : '${s.catalog.distance(pin!.latitude, pin!.longitude).toStringAsFixed(1)} km from the kitchen',
              style: TextStyle(
                color:
                    pin != null &&
                        s.catalog.distance(pin!.latitude, pin!.longitude) > 15
                    ? Colors.red
                    : ink,
              ),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Save this address to my account'),
              value: saveAddress,
              onChanged: (v) => setState(() => saveAddress = v ?? false),
            ),
            const SizedBox(height: 15),
          ],
          const Text(
            'Payment',
            style: TextStyle(fontSize: 23, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 12),
          SegmentedButton<String>(
            segments: [
              const ButtonSegment(
                value: 'Cash',
                label: Text('Cash / COD'),
                icon: Icon(Icons.payments_outlined),
              ),
              ButtonSegment(
                value: 'Card',
                label: const Text('Card'),
                icon: const Icon(Icons.credit_card),
                enabled: s.catalog.settings['onlinePayments'] == true,
              ),
            ],
            selected: {payment},
            onSelectionChanged: (v) => setState(() => payment = v.first),
          ),
          if (s.catalog.settings['onlinePayments'] != true)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: Text(
                'Card checkout is temporarily unavailable.',
                style: TextStyle(fontSize: 12),
              ),
            ),
          if (payment == 'Card') ...[
            const SizedBox(height: 18),
            const Text(
              'Your card number and CVV are entered only on PayHere. We need these billing details for the secure checkout.',
              style: TextStyle(fontSize: 13),
            ),
            const SizedBox(height: 14),
            field(first, 'Billing first name'),
            field(last, 'Billing last name'),
            field(billing, 'Billing address'),
            field(city, 'Billing city'),
            DropdownButtonFormField<String>(
              initialValue: brand,
              decoration: const InputDecoration(labelText: 'Card type'),
              items: const [
                DropdownMenuItem(value: 'VISA', child: Text('Visa')),
                DropdownMenuItem(value: 'MASTER', child: Text('Mastercard')),
                DropdownMenuItem(
                  value: 'AMEX',
                  child: Text('American Express'),
                ),
              ],
              onChanged: (v) => setState(() => brand = v ?? 'VISA'),
            ),
          ],
          const SizedBox(height: 25),
          Row(
            children: [
              const Expanded(child: Text('Meals')),
              Text(money(s.subtotal)),
            ],
          ),
          if (s.channel == 'Delivery')
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Row(
                children: [
                  const Expanded(child: Text('Restaurant delivery')),
                  Text(money(s.deliveryFee)),
                ],
              ),
            ),
          const Divider(height: 30),
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Total',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 22),
                ),
              ),
              Text(
                money(s.subtotal + s.deliveryFee),
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 22,
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          const Text(
            'Current prices and availability are confirmed securely before ordering.',
            style: TextStyle(fontSize: 12),
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: s.busy ? null : submit,
            child: Text(
              s.busy
                  ? 'Placing your order…'
                  : payment == 'Card'
                  ? 'Continue to secure card checkout'
                  : 'Place order',
            ),
          ),
          const SizedBox(height: 25),
        ],
      ),
    ),
  );
  Future<void> choosePin() async {
    final selected = await Navigator.push<LatLng>(
      context,
      MaterialPageRoute(
        builder: (_) => PinPage(catalog: s.catalog, initial: pin),
      ),
    );
    if (selected != null && mounted) setState(() => pin = selected);
  }

  Future<void> submit() async {
    try {
      final order = await s.place(
        name: name.text,
        phone: phone.text,
        table: table.text,
        address: address.text,
        latitude: pin?.latitude,
        longitude: pin?.longitude,
        payment: payment,
        billingFirstName: first.text,
        billingLastName: last.text,
        billingAddress: billing.text,
        billingCity: city.text,
      );
      if (saveAddress && s.channel == 'Delivery' && pin != null) {
        try {
          await s.saveAddress(address.text, pin!.latitude, pin!.longitude);
        } catch (_) {}
      }
      String? url;
      if (payment == 'Card') {
        try {
          url = await s.checkoutCard(order, brand);
        } catch (e) {
          if (mounted) tell(context, e);
        }
      }
      if (!mounted) return;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => OrderPage(store: s, order: order),
        ),
      );
      if (url != null) {
        await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      }
    } catch (e) {
      if (mounted) tell(context, e);
    }
  }
}

class PinPage extends StatefulWidget {
  final Catalog catalog;
  final LatLng? initial;
  const PinPage({super.key, required this.catalog, this.initial});
  @override
  State<PinPage> createState() => _PinPageState();
}

class _PinPageState extends State<PinPage> {
  late LatLng pin, origin;
  @override
  void initState() {
    super.initState();
    origin = LatLng(
      number(widget.catalog.settings['latitude'], 6.9271),
      number(widget.catalog.settings['longitude'], 79.8612),
    );
    pin = widget.initial ?? origin;
  }

  @override
  Widget build(BuildContext context) {
    final distance = widget.catalog.distance(pin.latitude, pin.longitude);
    return Scaffold(
      appBar: AppBar(title: const Text('Tap your delivery location')),
      body: Column(
        children: [
          Expanded(
            child: FlutterMap(
              options: MapOptions(
                initialCenter: pin,
                initialZoom: 13,
                onTap: (_, point) => setState(() => pin = point),
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'lk.foody.foody_mobile',
                ),
                CircleLayer(
                  circles: [
                    CircleMarker(
                      point: origin,
                      radius: 15000,
                      useRadiusInMeter: true,
                      color: coral.withValues(alpha: .08),
                      borderColor: coral,
                      borderStrokeWidth: 1,
                    ),
                  ],
                ),
                MarkerLayer(
                  markers: [
                    Marker(
                      point: origin,
                      child: const Icon(Icons.restaurant, color: ink, size: 28),
                    ),
                    Marker(
                      point: pin,
                      child: const Icon(
                        Icons.location_on,
                        color: coral,
                        size: 42,
                      ),
                    ),
                  ],
                ),
                const RichAttributionWidget(
                  attributions: [
                    TextSourceAttribution('OpenStreetMap contributors'),
                  ],
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Text(
                  '${distance.toStringAsFixed(1)} km · Tap map to move the pin',
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed:
                      distance <=
                          number(
                            widget.catalog.settings['deliveryRadiusKm'],
                            15,
                          )
                      ? () => Navigator.pop(context, pin)
                      : null,
                  child: Text(
                    distance <= 15
                        ? 'Use this location'
                        : 'Outside our 15 km delivery area',
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class OrderPage extends StatefulWidget {
  final AppStore store;
  final J order;
  const OrderPage({super.key, required this.store, required this.order});
  @override
  State<OrderPage> createState() => _OrderPageState();
}

class _OrderPageState extends State<OrderPage> with WidgetsBindingObserver {
  Timer? timer;
  bool refreshing = false;
  String error = '';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    refresh();
    timer = Timer.periodic(const Duration(seconds: 10), (_) => refresh());
  }

  @override
  void dispose() {
    timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) refresh();
  }

  Future<void> refresh() async {
    if (refreshing) return;
    refreshing = true;
    try {
      await widget.store.refreshOrder(widget.order);
      if (mounted) setState(() => error = '');
    } catch (_) {
      if (mounted) {
        setState(
          () => error =
              'Could not refresh. Please check your connection and retry.',
        );
      }
    } finally {
      refreshing = false;
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.store,
    builder: (context, _) {
      final o = widget.order;
      final stages = [
        'New',
        'Preparing',
        'Ready',
        if (o['channel'] == 'Delivery') 'OutForDelivery',
        'Completed',
      ];
      final index = stages.indexOf(o['status'].toString());
      return Scaffold(
        appBar: AppBar(
          title: Text(o['number'].toString()),
          actions: [
            IconButton(onPressed: refresh, icon: const Icon(Icons.refresh)),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Icon(
              o['status'] == 'AwaitingPayment'
                  ? Icons.credit_card
                  : Icons.check_circle_outline,
              color: coral,
              size: 72,
            ),
            const SizedBox(height: 18),
            Text(
              o['status'] == 'AwaitingPayment'
                  ? 'Awaiting card payment'
                  : o['status'] == 'PaymentReview'
                  ? 'Payment needs review'
                  : o['status'] == 'Cancelled'
                  ? 'Order cancelled'
                  : 'Your order is in!',
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 27),
            ),
            const SizedBox(height: 10),
            Text(
              '${o['channel']} · ${money(number(o['total']))}',
              textAlign: TextAlign.center,
            ),
            if (error.isNotEmpty)
              Padding(
                padding: const EdgeInsets.all(12),
                child: Text(error, style: const TextStyle(color: Colors.red)),
              ),
            if (o['status'] == 'AwaitingPayment')
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 20),
                child: Text(
                  'Your order enters the kitchen after PayHere confirms the payment. Confirmation may take a moment. Check the status before paying again.',
                ),
              ),
            if (o['status'] == 'PaymentReview')
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 20),
                child: Text(
                  'Please contact the restaurant before paying again. The kitchen will review this payment for fulfilment or refund.',
                ),
              ),
            if (index >= 0)
              for (var i = 0; i < stages.length; i++)
                ListTile(
                  leading: Icon(
                    i <= index
                        ? Icons.check_circle
                        : Icons.radio_button_unchecked,
                    color: i <= index ? coral : Colors.grey,
                  ),
                  title: Text(statusLabel(stages[i])),
                  subtitle: i == index ? const Text('Current status') : null,
                ),
            const Divider(),
            for (final raw in list(o['items']))
              ListTile(
                title: Text('${obj(raw)['qty']} × ${obj(raw)['name']}'),
                subtitle: Text(
                  widget.store.catalog.describeOrderLine(obj(raw)),
                ),
              ),
            ListTile(
              title: Text(
                '${o['payment'] == 'Card' ? 'Card' : 'Cash'} · ${o['paymentStatus']}',
              ),
              subtitle: o['payment'] == 'Cash'
                  ? Text(
                      o['channel'] == 'Delivery'
                          ? 'Cash on delivery'
                          : 'Cash at restaurant',
                    )
                  : null,
            ),
            if (o['channel'] == 'Delivery')
              ListTile(
                leading: const Icon(Icons.location_on_outlined),
                title: Text(o['address'].toString()),
              ),
            if (['New', 'AwaitingPayment'].contains(o['status']) &&
                o['paymentStatus'] != 'Paid')
              OutlinedButton(
                onPressed: () async {
                  final confirmed = await showDialog<bool>(
                    context: context,
                    builder: (c) => AlertDialog(
                      title: const Text('Cancel this unpaid order?'),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(c, false),
                          child: const Text('Keep order'),
                        ),
                        TextButton(
                          onPressed: () => Navigator.pop(c, true),
                          child: const Text('Cancel order'),
                        ),
                      ],
                    ),
                  );
                  if (confirmed == true) {
                    try {
                      await widget.store.cancelOrder(o);
                    } catch (e) {
                      if (context.mounted) tell(context, e);
                    }
                  }
                },
                child: const Text('Cancel order'),
              ),
            if (o['canReview'] == true) ...[
              const Divider(),
              ReviewSummary(
                review: o['review'] == null ? null : obj(o['review']),
                onRate: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  builder: (_) =>
                      ReviewSheet(store: widget.store, order: o),
                ),
              ),
            ],
            const SizedBox(height: 18),
            OutlinedButton(
              onPressed: () {
                try {
                  for (final raw in list(o['items'])) {
                    final l = obj(raw);
                    final qty = number(l['qty'], 1).round();
                    for (var n = 0; n < qty; n++) {
                      widget.store.add(
                        widget.store.catalog.food(l['menuId'].toString()),
                        obj(l['config']),
                      );
                    }
                  }
                  tell(
                    context,
                    'Meals added to basket. Review current prices and quantities.',
                  );
                } catch (e) {
                  tell(context, e);
                }
              },
              child: const Text('Order these favourites again'),
            ),
          ],
        ),
      );
    },
  );
}

/// A friendly name for an order status.
String statusLabel(dynamic status) =>
    const {
      'AwaitingPayment': 'Awaiting card payment',
      'New': 'Received',
      'Preparing': 'In the kitchen',
      'Ready': 'Ready',
      'OutForDelivery': 'On the way',
      'Completed': 'Completed',
      'Cancelled': 'Cancelled',
      'PaymentReview': 'Payment review',
    }[status?.toString()] ??
    status.toString();

String starText(dynamic value) {
  final rounded = number(value).round();
  final n = rounded < 0 ? 0 : (rounded > 5 ? 5 : rounded);
  return '★' * n + '☆' * (5 - n);
}

/// Shows the customer's review of an order, or a button to add one.
class ReviewSummary extends StatelessWidget {
  final J? review;
  final VoidCallback onRate;
  const ReviewSummary({super.key, required this.review, required this.onRate});

  @override
  Widget build(BuildContext context) {
    final r = review;
    if (r == null) {
      return FilledButton.icon(
        onPressed: onRate,
        icon: const Icon(Icons.star_outline),
        label: const Text('Rate this order'),
      );
    }
    return Card(
      color: const Color(0xfffff0e8),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Your review',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text('Food ${starText(r['food'])}'),
            Text('Service ${starText(r['service'])}'),
            Text('Restaurant ${starText(r['restaurant'])}'),
            if ((r['comment'] ?? '').toString().isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text('“${r['comment']}”'),
              ),
            if (r['hidden'] == true)
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: Text(
                  'The restaurant has hidden this review from the public page.',
                  style: TextStyle(color: Colors.grey),
                ),
              ),
            TextButton(onPressed: onRate, child: const Text('Edit review')),
          ],
        ),
      ),
    );
  }
}

/// Bottom sheet where the customer rates food, service and the restaurant.
class ReviewSheet extends StatefulWidget {
  final AppStore store;
  final J order;
  const ReviewSheet({super.key, required this.store, required this.order});

  @override
  State<ReviewSheet> createState() => _ReviewSheetState();
}

class _ReviewSheetState extends State<ReviewSheet> {
  late int food, service, restaurant;
  late final TextEditingController comment;
  bool saving = false;
  String error = '';

  @override
  void initState() {
    super.initState();
    final r = obj(widget.order['review']);
    food = number(r['food']).round();
    service = number(r['service']).round();
    restaurant = number(r['restaurant']).round();
    comment = TextEditingController(text: (r['comment'] ?? '').toString());
  }

  @override
  void dispose() {
    comment.dispose();
    super.dispose();
  }

  Widget starRow(String label, int value, ValueChanged<int> onChanged) => Row(
    children: [
      SizedBox(
        width: 100,
        child: Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
      ),
      for (var n = 1; n <= 5; n++)
        IconButton(
          tooltip: '$n star${n > 1 ? 's' : ''}',
          onPressed: () => setState(() => onChanged(n)),
          icon: Icon(
            n <= value ? Icons.star : Icons.star_border,
            color: coral,
          ),
        ),
    ],
  );

  Future<void> save() async {
    if (food < 1 || service < 1 || restaurant < 1) {
      setState(() => error = 'Give food, service and the restaurant a rating.');
      return;
    }
    setState(() {
      saving = true;
      error = '';
    });
    try {
      await widget.store.saveReview(
        widget.order,
        food: food,
        service: service,
        restaurant: restaurant,
        comment: comment.text,
      );
      if (mounted) {
        final messenger = ScaffoldMessenger.of(context);
        Navigator.pop(context);
        messenger.showSnackBar(
          const SnackBar(content: Text('Thank you! Your review helps our kitchen.')),
        );
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString().replaceFirst('Bad state: ', ''));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      24,
      24,
      24,
      24 + MediaQuery.of(context).viewInsets.bottom,
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Rate order ${widget.order['number']}',
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 12),
        starRow('Food', food, (n) => food = n),
        starRow('Service', service, (n) => service = n),
        starRow('Restaurant', restaurant, (n) => restaurant = n),
        TextField(
          controller: comment,
          maxLength: 500,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: 'Comment (optional)',
            hintText: 'What did you enjoy? What could be better?',
          ),
        ),
        const Text(
          'Your first name and rating are shown on our website.',
          style: TextStyle(color: Colors.grey),
        ),
        if (error.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(error, style: const TextStyle(color: Colors.red)),
          ),
        const SizedBox(height: 12),
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            onPressed: saving ? null : save,
            child: Text(widget.order['review'] == null ? 'Send review' : 'Update review'),
          ),
        ),
      ],
    ),
  );
}
