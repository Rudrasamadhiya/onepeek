// Browser stand-in for a native-only module. Every export is a harmless no-op:
// functions return a value you can await, .then/.catch, call or read further;
// components render their children; hooks return null; listeners return { remove }.
function chameleon(name) {
  const fn = function (props) {
    if (props && typeof props === 'object' && !Array.isArray(props) && ('children' in props || Object.keys(props).length === 0) && arguments.length <= 2) {
      return props.children ?? null; // used as a component
    }
    return chameleon(name + '()');
  };
  return new Proxy(fn, {
    get(t, k) {
      if (k === 'then') return (res) => (res ? res(undefined) : undefined);
      if (k === 'catch' || k === 'finally') return () => chameleon(name);
      if (k === '__esModule') return true;
      if (k === Symbol.toPrimitive) return () => '';
      if (k === Symbol.iterator) return [][Symbol.iterator].bind([]);
      if (k === 'toString' || k === 'valueOf') return () => '';
      if (k === 'length') return 0;
      if (k === 'displayName') return 'Onepeek(' + name + ')';
      if (k === 'prototype') return t.prototype;
      if (typeof k === 'string' && /^use[A-Z]/.test(k)) return () => null;
      if (typeof k === 'string' && /^(is|has|can)[A-Z]/.test(k)) return () => false;
      if (typeof k === 'string' && (/^(add|on)[A-Z].*(Listener|Subscription)$/.test(k) || k === 'addListener')) return () => ({ remove() {} });
      return chameleon(name + '.' + String(k));
    },
    construct() { return chameleon(name + '()'); },
  });
}
module.exports = chameleon('native');
