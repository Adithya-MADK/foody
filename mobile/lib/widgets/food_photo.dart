import 'dart:ui' as ui;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../models/catalog.dart';

class FoodPhoto extends StatefulWidget {
  final Catalog catalog;
  final J food, config;
  final String apiBase;
  final double height;

  /// In the "Make it yours" builder, meals with an animated ingredient scene
  /// show the scene (it follows the customer's choices) instead of the
  /// owner's uploaded menu photo.
  final bool builder;
  const FoodPhoto({
    super.key,
    required this.catalog,
    required this.food,
    required this.config,
    this.apiBase = '',
    this.height = 240,
    this.builder = false,
  });
  @override
  State<FoodPhoto> createState() => _FoodPhotoState();
}

class _FoodPhotoState extends State<FoodPhoto> {
  static final Map<String, Future<ui.Image>> cache = {};
  Map<String, ui.Image> images = {};
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final files = widget.catalog.sprites.values
        .map((v) => obj(v)['file'].toString())
        .toSet();
    for (final file in files) {
      try {
        final image = await cache.putIfAbsent(file, () async {
          final data = await rootBundle.load(file);
          final codec = await ui.instantiateImageCodec(
            data.buffer.asUint8List(),
          );
          final frame = await codec.getNextFrame();
          codec.dispose();
          return frame.image;
        });
        if (!mounted) return;
        images[file] = image;
      } catch (_) {}
    }
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final photo = widget.food['photo']?.toString();
    final hasScene = ['burger', 'sub', 'rice', 'pizza'].contains(widget.food['id']);
    if (photo != null && widget.apiBase.isNotEmpty && !(widget.builder && hasScene)) {
      return SizedBox(
        height: widget.height,
        width: double.infinity,
        child: Image.network(
          '${widget.apiBase}$photo',
          fit: BoxFit.cover,
          alignment: Alignment.center,
          errorBuilder: (_, _, _) => const Icon(Icons.restaurant, size: 80),
        ),
      );
    }
    if (!['burger', 'sub', 'rice', 'pizza'].contains(widget.food['id'])) {
      return SizedBox(
        height: widget.height,
        width: double.infinity,
        child: Image.asset(
          'assets/${widget.food['image'] ?? 'bakery'}.jpg',
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) =>
              const Icon(Icons.restaurant, size: 64, color: Color(0xffed7853)),
        ),
      );
    }
    return Semantics(
      label:
          '${widget.food['name']}, ${widget.catalog.describe(widget.food, widget.config)}',
      image: true,
      child: AnimatedSwitcher(
        duration: const Duration(milliseconds: 320),
        child: SizedBox(
          key: ValueKey(widget.config.toString()),
          height: widget.height,
          width: double.infinity,
          child: CustomPaint(
            painter: MealPainter(
              widget.catalog,
              widget.food['id'].toString(),
              widget.config,
              images,
            ),
          ),
        ),
      ),
    );
  }
}

class Part {
  final String name;
  double x, y, w, z, rise;
  Part(
    this.name, {
    this.x = 50,
    this.y = 50,
    this.w = 80,
    this.z = 1,
    this.rise = 0,
  });
}

class MealPainter extends CustomPainter {
  final Catalog catalog;
  final String id;
  final J c;
  final Map<String, ui.Image> images;
  MealPainter(this.catalog, this.id, this.c, this.images);
  List<Part> stack(List<Part> parts) {
    double center = 0, low = 10000, high = -10000;
    for (final p in parts) {
      center += p.rise;
      p.y = center;
      final r = list(obj(catalog.sprites[p.name])['rect']);
      final h = p.w * number(r[3]) / number(r[2]);
      if (center - h / 2 < low) low = center - h / 2;
      if (center + h / 2 > high) high = center + h / 2;
    }
    final scale = (86 / (high - low)).clamp(0.0, 1.0);
    for (final p in parts) {
      p.y = 50 - (p.y - (high + low) / 2) * scale;
      p.w *= scale;
    }
    return parts;
  }

  List<Part> parts() {
    final extras = list(c['extras']);
    if (id == 'burger') {
      final w = c['size'] == 'Large' ? 81.0 : 77.0;
      return stack([
        Part('burger-bottom', w: w * .97),
        Part('burger-patty', w: w * 1.02, rise: 9),
        if (c['size'] == 'Large') ...[
          Part('burger-bottom', w: w * .94, rise: 7),
          Part('burger-patty', w: w * 1.02, rise: 9),
        ],
        if (extras.contains('patty'))
          Part('burger-patty', w: w * 1.02, rise: 9),
        if (extras.contains('cheese'))
          Part('burger-cheese', w: w * 1.02, rise: 3),
        Part('burger-tomato', w: w, rise: 5),
        Part('burger-lettuce', w: w * 1.04, rise: 5),
        if (extras.contains('egg')) Part('fried-egg', w: w * .88, rise: 5),
        Part('burger-top', w: w * .97, rise: 13),
      ]);
    }
    if (id == 'sub') {
      final w = c['size'] == 'Large' ? 93.0 : 84.0;
      return stack([
        Part('sub-bottom', w: w),
        Part('sub-greens', w: w * .99, rise: 5),
        Part('sub-${c['filling']}', w: w * .98, rise: 8),
        Part('sub-top', w: w, rise: 13),
      ]);
    }
    if (id == 'pizza') {
      final w =
          {'Regular': 74.0, 'Medium': 83.0, 'Large': 91.0}[c['size']] ?? 74;
      return [
        Part('pizza-base', w: w),
        for (final e in extras)
          if ({'cheese', 'mushrooms', 'patty'}.contains(e))
            Part('pizza-${e == 'patty' ? 'chicken' : e}', w: w * .65),
      ];
    }
    final result = [
      Part('plate', w: 96),
      Part(
        {
              'rice': 'rice-white',
              'redrice': 'rice-red',
              'yellowrice': 'rice-yellow',
            }[c['rice']] ??
            'rice-white',
        x: 46,
        y: 49,
        w: 47,
      ),
      if (c['main'] != 'veg') Part('main-${c['main']}', x: 62, y: 72, w: 29),
    ];
    const xy = [
      [28, 28],
      [61, 26],
      [78, 47],
      [25, 65],
      [51, 78],
    ];
    var i = 0;
    for (final side in list(c['curries'])) {
      final pos = xy[i++ % 5];
      result.add(
        Part('side-$side', x: pos[0].toDouble(), y: pos[1].toDouble(), w: 26),
      );
    }
    i = 0;
    for (final kind in ['main', 'side']) {
      for (final e in obj(c['${kind}Extras']).entries) {
        if (number(e.value) > 0) {
          result.add(
            Part(
              '$kind-${e.key}',
              x: 32 + (i % 4) * 14,
              y: 82 - (i ~/ 4) * 11,
              w: 18,
            ),
          );
          i++;
        }
      }
    }
    return result;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final unit = (size.width < size.height ? size.width : size.height) / 100;
    final offset = Offset(
      (size.width - unit * 100) / 2,
      (size.height - unit * 100) / 2,
    );
    for (final p in parts()) {
      final sprite = obj(catalog.sprites[p.name]),
          image = images[sprite['file']];
      if (image == null) continue;
      final r = list(sprite['rect']);
      if (r.length != 4) continue;
      final source = Rect.fromLTWH(
        number(r[0]),
        number(r[1]),
        number(r[2]),
        number(r[3]),
      );
      final width = p.w * unit, height = width * source.height / source.width;
      canvas.drawImageRect(
        image,
        source,
        Rect.fromCenter(
          center: offset + Offset(p.x * unit, p.y * unit),
          width: width,
          height: height,
        ),
        Paint()..filterQuality = FilterQuality.high,
      );
    }
  }

  @override
  bool shouldRepaint(covariant MealPainter oldDelegate) => true;
}
