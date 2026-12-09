// react-native-web's Alert.alert() does nothing, so an app's messages ("Add an address
// first", "Could not place order") vanish in the browser. This shows them as a dialog
// styled like the phone's, with the app's own buttons and callbacks.
function el(tag, css, text) {
  const e = document.createElement(tag);
  e.style.cssText = css;
  if (text != null) e.textContent = String(text);
  return e;
}

function alert(title, message, buttons, options) {
  if (typeof document === 'undefined') return;
  const list = Array.isArray(buttons) && buttons.length ? buttons : [{ text: 'OK' }];
  const cancelable = options && options.cancelable;
  const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches && options && options.userInterfaceStyle === 'dark';
  const fg = dark ? '#f4f1ee' : '#1c1b1a', bg = dark ? '#2a2826' : '#ffffff', sub = dark ? '#b9b4ae' : '#5c5955';

  const shade = el('div', 'position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.42);display:flex;align-items:center;justify-content:center;padding:28px;opacity:0;transition:opacity .16s;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif');
  shade.setAttribute('role', 'alertdialog');
  shade.setAttribute('aria-modal', 'true');
  const box = el('div', `background:${bg};color:${fg};border-radius:22px;width:100%;max-width:300px;padding:22px 22px 12px;box-shadow:0 20px 60px rgba(0,0,0,.3);transform:scale(.94);transition:transform .16s`);
  if (title) box.appendChild(el('div', 'font-size:17px;font-weight:650;line-height:1.3;margin-bottom:6px', title));
  if (message) box.appendChild(el('div', `font-size:14.5px;line-height:1.45;color:${sub};white-space:pre-wrap`, message));
  const row = el('div', `display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;margin-top:16px;${list.length > 2 ? 'flex-direction:column;align-items:stretch' : ''}`);

  const close = (b) => {
    shade.style.opacity = '0';
    setTimeout(() => shade.remove(), 160);
    document.removeEventListener('keydown', onKey, true);
    if (b && typeof b.onPress === 'function') { try { b.onPress(); } catch (e) { setTimeout(() => { throw e; }); } }
    else if (!b && options && typeof options.onDismiss === 'function') options.onDismiss();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(list.find((b) => b.style === 'cancel') || (cancelable ? null : list[list.length - 1])); }
    if (e.key === 'Enter') { e.preventDefault(); close(list[list.length - 1]); }
  };
  list.forEach((b) => {
    const color = b.style === 'destructive' ? '#d93025' : b.style === 'cancel' ? sub : '#1a73e8';
    const btn = el('button', `appearance:none;border:0;background:none;color:${color};font:600 14.5px inherit;font-family:inherit;padding:10px 12px;border-radius:10px;cursor:pointer;text-transform:uppercase;letter-spacing:.02em`, b.text || 'OK');
    btn.onclick = () => close(b);
    row.appendChild(btn);
  });
  box.appendChild(row);
  shade.appendChild(box);
  shade.addEventListener('click', (e) => { if (e.target === shade && cancelable) close(null); });
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(shade);
  requestAnimationFrame(() => { shade.style.opacity = '1'; box.style.transform = 'none'; });
  const last = row.lastChild;
  if (last) last.focus();
}

function prompt(title, message, callbackOrButtons, type, defaultValue) {
  const v = typeof window !== 'undefined' ? window.prompt([title, message].filter(Boolean).join('\n\n'), defaultValue || '') : null;
  if (v == null) return;
  if (typeof callbackOrButtons === 'function') return callbackOrButtons(v);
  const ok = (callbackOrButtons || []).find((b) => b.style !== 'cancel');
  if (ok && ok.onPress) ok.onPress(v);
}

const Alert = { alert, prompt };
exports.__esModule = true;
exports.default = Alert;
