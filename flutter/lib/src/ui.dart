/// A rectangle in CSS pixels.
class Rect {
  final int l, t, r, b;
  const Rect(this.l, this.t, this.r, this.b);
  int get w => r - l;
  int get h => b - t;
  int get cx => (l + r) ~/ 2;
  int get cy => (t + b) ~/ 2;
  int get area => (w > 0 && h > 0) ? w * h : 0;
  bool contains(Rect o) => o.l >= l && o.t >= t && o.r <= r && o.b <= b;
  @override
  bool operator ==(Object o) => o is Rect && o.l == l && o.t == t && o.r == r && o.b == b;
  @override
  int get hashCode => Object.hash(l, t, r, b);
  @override
  String toString() => '[$l,$t][$r,$b]';
}

/// One element of the screen, as Flutter's accessibility (semantics) tree reports it.
class UiNode {
  final String cls, resId, text, desc, hint, pkg;
  final bool clickable, enabled, scrollable, checkable, password;
  final Rect bounds;
  final List<UiNode> children;

  UiNode({
    this.cls = 'View',
    this.resId = '',
    this.text = '',
    this.desc = '',
    this.hint = '',
    this.pkg = 'app',
    this.clickable = false,
    this.enabled = true,
    this.scrollable = false,
    this.checkable = false,
    this.password = false,
    required this.bounds,
    this.children = const [],
  });

  bool get editable => cls == 'EditText';
  String get resTail => resId.split('/').last;

  Iterable<UiNode> all() sync* {
    yield this;
    for (final c in children) {
      yield* c.all();
    }
  }

  /// What a person would call this element: its text, its description, or the text inside it.
  String label() {
    final o = _own();
    if (o != null) return o;
    final inner = all().skip(1).map((n) => n._own()).whereType<String>().toSet().take(2).toList();
    if (inner.isNotEmpty) return _take(inner.join(' '), 60);
    if (resTail.isNotEmpty) {
      final s = resTail.replaceAll('_', ' ').replaceAllMapped(RegExp(r'([a-z])([A-Z])'), (m) => '${m[1]} ${m[2]}');
      return s[0].toUpperCase() + s.substring(1);
    }
    return '';
  }

  String? _own() {
    var s = text.trim();
    if (s.isEmpty) s = desc.trim();
    if (s.isEmpty) return null;
    return _take(s.replaceAll(RegExp(r'\s+'), ' '), 60);
  }

  /// A fingerprint of everything on screen, to tell when it has stopped changing.
  String fingerprint() {
    final sb = StringBuffer();
    for (final n in all()) {
      sb.write('${n.cls}|${n.text}|${n.desc}|${n.enabled}|${n.bounds};');
    }
    return sb.toString();
  }
}

String _take(String s, int n) => s.length <= n ? s : s.substring(0, n);
