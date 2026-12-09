// @react-navigation/native, with a handle on the app's NavigationContainer so the
// onepeek shell can open any screen and highlight the current one on the map.
const React = require('react');
const real = require('@react-navigation/native');

const W = Object.assign({}, real);
const Container = real.NavigationContainer;

function currentName(nav) {
  try { const r = nav.getCurrentRoute(); return r && r.name; } catch (e) { return null; }
}

if (Container) {
  W.NavigationContainer = React.forwardRef(function OnepeekNavigationContainer(props, ref) {
    const own = React.useRef(null);
    const setRef = React.useCallback((nav) => {
      own.current = nav;
      if (nav) window.__onepeekNav = nav;
      // The screen being opened, known before it renders: if it crashes while
      // rendering, the viewer can still say which screen it was.
      if (nav && !nav.__onepeekHooked && nav.addListener) {
        nav.__onepeekHooked = true;
        nav.addListener('__unsafe_action__', (e) => {
          let p = e && e.data && e.data.action && e.data.action.payload;
          let name = p && p.name;
          while (p && p.params && p.params.screen) { name = p.params.screen; p = p.params; }
          if (name) window.__onepeekPending = name;
        });
      }
      if (typeof ref === 'function') ref(nav);
      else if (ref) ref.current = nav;
    }, [ref]);
    const report = () => {
      const name = own.current && currentName(own.current);
      window.__onepeekPending = null;
      if (name && window.__onepeek && window.__onepeek.setRoute) window.__onepeek.setRoute(name);
    };
    return React.createElement(Container, Object.assign({}, props, {
      ref: setRef,
      onReady: function () { report(); if (props.onReady) return props.onReady.apply(this, arguments); },
      onStateChange: function () { report(); if (props.onStateChange) return props.onStateChange.apply(this, arguments); },
    }));
  });
  W.NavigationContainer.displayName = 'NavigationContainer';
}

module.exports = W;
