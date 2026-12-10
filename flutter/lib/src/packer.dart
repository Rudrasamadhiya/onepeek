import 'dart:convert';
import 'dart:io';
import 'crawler.dart';
import 'viewer.g.dart';

class Summary {
  final File file;
  final int bytes, screens, connections;
  Summary(this.file, this.bytes, this.screens, this.connections);
}

/// Writes a crawl as ONE self-contained HTML file: screenshots, hotspots, the 3D map and the viewer,
/// and, with [live], the real app running in the phone.
/// Same file format as onepeek for Android and React Native.
Summary pack(CrawlResult r, File out, {String accent = '#6d5cff', String? live}) {
  final blobs = StringBuffer();
  final list = <Map<String, Object?>>[];
  var connections = 0;
  var deviceH = 844.0;
  double round(double v) => (v * 10000).round() / 10000;
  for (final s in r.screens) {
    blobs.write('<script type="application/x-onepeek-img" id="op-i-${s.id}">${base64Encode(s.image)}</script>\n');
    final w = s.width.toDouble(), h = s.height.toDouble();
    if (s.id == r.start) deviceH = 390 * h / w;
    list.add({
      'id': s.id, 'name': s.name, 'kind': s.kind, 'activity': '', 'type': 'image/jpeg',
      // What tells this screen apart (its title, its buttons, its bars): the live app is matched against it.
      'title': s.signature.title, 'texts': s.signature.texts.toList(),
      'spots': [
        for (final p in s.spots)
          {
            'x': round(p.bounds.l / w), 'y': round(p.bounds.t / h), 'w': round(p.bounds.w / w), 'h': round(p.bounds.h / h),
            'label': p.label,
            if (p.to != null) 'to': p.to,
            if (p.external != null) 'ext': p.external,
          }
      ],
    });
    connections += s.spots.where((p) => p.to != null && p.to != s.id).length;
  }
  final manifest = {
    'app': {'name': r.app.name, 'platform': 'flutter'},
    'device': {'w': 390, 'h': deviceH.round()},
    'start': r.start,
    'colors': {'tabs': '#7c7bff', 'stack': '#38bdf8', 'auth': '#f472b6'},
    'screens': list,
  };
  String esc(String s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  final html = snapHtml
      .replaceAll('%%TITLE%%', esc(r.app.name))
      .replaceAll('%%ACCENT%%', accent.replaceAll(RegExp(r'[^#A-Za-z0-9]'), ''))
      .replaceAll('%%COUNT%%', '${r.screens.length}')
      .replaceFirst('%%CSS%%', shellCss)
      .replaceFirst('%%MANIFEST%%', jsonEncode(manifest).replaceAll('<', r'<'))
      .replaceFirst('%%GRAPH3D%%', graph3dJs)
      .replaceFirst('%%SNAPJS%%', snapJs)
      .replaceFirst('%%BLOBS%%', blobs.toString())
      // The real app, as a page the viewer runs in the phone. Kept as text inside a script tag,
      // so the two sequences that could end that tag early are masked; the viewer unmasks them.
      .replaceFirst('%%LIVE%%', live == null ? '' :
          '<script type="text/plain" id="op-live-app">${live.replaceAll('</script', '</op-script').replaceAll('<!--', '<!op--')}</script>');
  out.parent.createSync(recursive: true);
  out.writeAsStringSync(html);
  return Summary(out, out.lengthSync(), r.screens.length, connections);
}
