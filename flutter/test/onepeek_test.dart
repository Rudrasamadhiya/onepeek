import 'dart:io';
import 'package:onepeek/onepeek.dart';
import 'package:test/test.dart';

/// A made-up shop: sign-in gated by an email field, three tabs, a product, a dangerous button.
class FakeShop extends Device {
  String at = 'signin';
  final stack = <String>[];
  String email = '';
  String? outside;
  final tapped = <String>[];

  UiNode btn(String label, int t, {bool enabled = true}) =>
      UiNode(cls: 'Button', text: label, clickable: true, enabled: enabled, bounds: Rect(20, t, 370, t + 44));
  UiNode text(String s, int t, {String cls = 'View'}) => UiNode(cls: cls, text: s, bounds: Rect(20, t, 370, t + 30));
  List<UiNode> tabs() => [
        UiNode(cls: 'Tab', text: 'Home', clickable: true, bounds: const Rect(0, 780, 130, 844)),
        UiNode(cls: 'Tab', text: 'Search', clickable: true, bounds: const Rect(130, 780, 260, 844)),
        UiNode(cls: 'Tab', text: 'Profile', clickable: true, bounds: const Rect(260, 780, 390, 844)),
      ];

  List<UiNode> screen() => switch (at) {
        'signin' => [
            text('Welcome', 40, cls: 'Heading'),
            UiNode(cls: 'EditText', text: email, hint: 'Email', clickable: true, bounds: const Rect(20, 120, 370, 170)),
            btn('Continue', 200, enabled: email.contains('@')),
            btn('Terms', 260),
          ],
        'home' => [text('Corner Shop', 40, cls: 'Heading'), btn('Mangoes', 120), btn('Bread', 180), ...tabs()],
        'search' => [text('Search', 40, cls: 'Heading'), UiNode(cls: 'EditText', hint: 'Search products', clickable: true, bounds: const Rect(20, 120, 370, 170)), ...tabs()],
        'profile' => [text('Profile', 40, cls: 'Heading'), btn('Settings', 120), btn('Log out', 180), ...tabs()],
        'product' => [text('Mangoes', 40, cls: 'Heading'), btn('Pay now', 300)],
        'settings' => [text('Settings', 40, cls: 'Heading'), text('Notifications: on', 120)],
        _ => [],
      };

  void go(String to) {
    stack.add(at);
    at = to;
  }

  @override
  Future<UiNode?> read() async => outside != null
      ? UiNode(pkg: outside!, bounds: const Rect(0, 0, 390, 844))
      : UiNode(cls: 'Window', bounds: const Rect(0, 0, 390, 844), children: screen());

  @override
  Future<List<int>> screenshot() async => [0xFF, 0xD8, 0xFF, 0xD9];

  @override
  Future<void> tap(int x, int y) async {
    final hit = (await read())!.all().where((n) => n.clickable && n.enabled && n.bounds.l <= x && x <= n.bounds.r && n.bounds.t <= y && y <= n.bounds.b).lastOrNull;
    if (hit == null) return;
    tapped.add(hit.label());
    switch (hit.label()) {
      case 'Continue': at = 'home'; stack.clear();
      case 'Terms': outside = 'https://example.com/terms';
      case 'Home': at = 'home';
      case 'Search': at = 'search';
      case 'Profile': at = 'profile';
      case 'Mangoes' || 'Bread': go('product');
      case 'Settings': go('settings');
    }
  }

  @override
  Future<void> type(String text) async {
    if (at == 'signin') email = text;
  }

  @override
  Future<void> back() async {
    if (outside != null) { outside = null; return; }
    if (stack.isNotEmpty) at = stack.removeLast();
  }

  @override
  Future<void> launch() async { at = email.contains('@') ? 'home' : 'signin'; stack.clear(); }

  @override
  Future<void> stop() async { outside = null; }

  @override
  Future<void> pause(int ms) async {}
}

void main() {
  test('crawls every screen, never taps dangerous buttons, notes links out', () async {
    final app = FakeShop();
    final r = await Crawler(app, Options(name: 'Corner Shop', timeLimitSec: 20)).run();
    final names = r.screens.map((s) => s.name).toSet();
    expect(names, containsAll(['Welcome', 'Corner Shop', 'Search', 'Profile', 'Mangoes', 'Settings']));
    expect(names.length, 6, reason: 'Mangoes and Bread open the same product screen');
    expect(app.tapped, isNot(contains('Pay now')));
    expect(app.tapped, isNot(contains('Log out')));
    final welcome = r.screens.firstWhere((s) => s.name == 'Welcome');
    expect(welcome.kind, 'auth');
    expect(welcome.spots.any((p) => p.label == 'Terms' && p.external == 'the browser'), isTrue);
    expect(r.screens.firstWhere((s) => s.name == 'Search').kind, 'tabs');
  });

  test('packs one self-contained file', () async {
    final r = await Crawler(FakeShop(), Options(name: 'Corner <Shop>', timeLimitSec: 20)).run();
    final dir = Directory.systemTemp.createTempSync('onepeek-test');
    addTearDown(() => dir.deleteSync(recursive: true));
    final out = File('${dir.path}/shop.html');
    final s = pack(r, out);
    final html = out.readAsStringSync();
    expect(s.screens, 6);
    expect(html, contains('Corner &lt;Shop&gt; · interactive preview'));
    expect(html, contains('"platform":"flutter"'));
    expect(html, isNot(contains('%%')));
    expect(RegExp('id="op-i-s').allMatches(html).length, 6);
  });

  test('same layout with other content is the same screen; other layouts are not', () {
    UiNode page(String title, List<String> buttons) => UiNode(bounds: const Rect(0, 0, 390, 844), children: [
          UiNode(cls: 'Heading', text: title, bounds: const Rect(20, 40, 300, 80)),
          for (final (i, b) in buttons.indexed) UiNode(cls: 'Button', text: b, clickable: true, bounds: Rect(20, 200 + i * 60, 370, 240 + i * 60)),
        ]);
    final a = Crawler.sig(page('Mangoes', ['Add to cart', 'Back']));
    final b = Crawler.sig(page('Bread', ['Add to cart', 'Back']));
    final c = Crawler.sig(page('Settings', ['Notifications', 'Language', 'Back']));
    expect(Crawler.score(a, b), isNotNull);
    expect(Crawler.score(a, c), isNull);
  });
}
