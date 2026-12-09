// react-native-skia's web build leaves Font.measureText unimplemented; this fills it in from glyph widths + metrics.
const real = require('@shopify/react-native-skia/lib/module/skia/web/JsiSkFont');
const P = real.JsiSkFont && real.JsiSkFont.prototype;
if (P) {
  P.measureText = function (text, paint) {
    const width = this.getTextWidth(String(text), paint);
    const m = this.ref.getMetrics();
    return { x: 0, y: m.ascent, width, height: m.descent - m.ascent };
  };
}
module.exports = real;
