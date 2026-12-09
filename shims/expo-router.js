// Same module as `expo-router`, plus a handle on its imperative router so the
// onepeek shell (screen map, screen list) can move the app between screens.
const real = require('expo-router/build/index');
try { globalThis.__onepeekRouter = real.router; } catch (e) {}
module.exports = real;
