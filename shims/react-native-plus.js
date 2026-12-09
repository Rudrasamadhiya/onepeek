// "react-native" for bare apps: react-native-web, plus the native-only pieces
// that packages reach for at import time (TurboModuleRegistry, codegen…), answered
// with "not available" so packages take their fallback path instead of crashing.
const React = require('react');
const RNW = require('react-native-web');
const empty = require('./empty');

const extra = {
  TurboModuleRegistry: { get: () => null, getEnforcing: () => empty },
  NativeModules: {},
  requireNativeComponent: () => RNW.View,
  codegenNativeComponent: () => RNW.View,
  codegenNativeCommands: () => empty,
  NativeEventEmitter: function NativeEventEmitter() { return { addListener: () => ({ remove() {} }), removeAllListeners() {}, emit() {}, listenerCount: () => 0 }; },
  UIManager: { getViewManagerConfig: () => null, hasViewManagerConfig: () => false, measure() {}, dispatchViewManagerCommand() {} },
  DevSettings: { addMenuItem() {}, reload() { location.reload(); } },
  LogBox: { ignoreLogs() {}, ignoreAllLogs() {} },
  // Newer React Native APIs react-native-web doesn't have yet.
  useAnimatedValue: (initial, config) => {
    const ref = React.useRef(null);
    if (ref.current == null) ref.current = new RNW.Animated.Value(initial, config);
    return ref.current;
  },
  PlatformColor: () => undefined,
  DynamicColorIOS: (c) => (c && (c.light || c.dark)) || undefined,
  ToastAndroid: { SHORT: 0, LONG: 1, TOP: 0, BOTTOM: 1, CENTER: 2, show() {}, showWithGravity() {}, showWithGravityAndOffset() {} },
  PermissionsAndroid: { PERMISSIONS: {}, RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' }, check: async () => true, request: async () => 'granted', requestMultiple: async (ps) => Object.fromEntries((ps || []).map((p) => [p, 'granted'])) },
  experimental_LayoutConformance: ({ children }) => children,
};

const out = {};
for (const k of Object.keys(RNW)) out[k] = RNW[k];
for (const k of Object.keys(extra)) if (out[k] == null) out[k] = extra[k];
module.exports = out;
