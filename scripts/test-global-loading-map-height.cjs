const fs = require('fs');

const api = fs.readFileSync('public/assets/js/api.js', 'utf8');
const css = fs.readFileSync('public/assets/css/style.css', 'utf8');
const htmlPages = [
  'antenas', 'dashboard', 'historial', 'login', 'mapa', 'material',
  'nodos', 'ordenes', 'planificar', 'rutas', 'tecnicos'
];
const minimumAssetDate = '20260831';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(
  api.includes('function showLoading(') && api.includes('showOverlay'),
  'api.js debe exponer showLoading con control showOverlay'
);
assert(
  api.includes('overlayDelay'),
  'api.js debe soportar overlayDelay en beginLoadingOperation'
);
assert(
  css.includes('.plan-fullscreen-card'),
  'style.css debe definir .plan-fullscreen-card'
);

for (const page of htmlPages) {
  const html = fs.readFileSync(`public/${page}.html`, 'utf8');
  for (const asset of ['assets/js/api.js', 'assets/css/style.css']) {
    const version = html.match(new RegExp(`${asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\?v=(\\d{8})[^"'\\s]*`));
    assert(version && version[1] >= minimumAssetDate, `${page}.html conserva ${asset} en cache`);
  }
}

console.log('Carga global y altura del mapa de Planificar: OK');
