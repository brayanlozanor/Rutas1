const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const swPath = path.join(publicDir, 'sw.js');
const versionJsonPath = path.join(publicDir, 'version.json');
const apiJsPath = path.join(publicDir, 'assets', 'js', 'api.js');
const commonJsPath = path.join(publicDir, 'assets', 'js', 'common.js');

function parseArgs(argv) {
  let setNumber = null;
  let dateTag = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--set' && argv[i + 1]) {
      setNumber = Number(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--date' && argv[i + 1]) {
      dateTag = String(argv[i + 1]).trim();
      i += 1;
    }
  }
  return { setNumber, dateTag };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const swText = fs.readFileSync(swPath, 'utf8');
  const swMatch = swText.match(/wifimex-netops-static-v(\d+)/);
  const currentNum = swMatch ? Number(swMatch[1]) : 68;
  const nextNum = Number.isInteger(args.setNumber) && args.setNumber > 0 ? args.setNumber : currentNum + 1;

  const existingTagMatch = fs.readFileSync(path.join(publicDir, 'mapa.html'), 'utf8').match(/\?v=(\d{8})-v\d+/);
  const datePart = args.dateTag || (existingTagMatch ? existingTagMatch[1] : '20261229');
  const assetTag = `${datePart}-v${nextNum}`;
  const dotDate = `${datePart.slice(0, 4)}.${datePart.slice(4, 6)}.${datePart.slice(6, 8)}`;
  const appVersion = `v${dotDate}-v${nextNum}`;

  // 1. Update public/sw.js
  const nextSw = swText.replace(/wifimex-netops-static-v\d+/g, `wifimex-netops-static-v${nextNum}`);
  if (nextSw !== swText) fs.writeFileSync(swPath, nextSw, 'utf8');

  // 2. Update public/*.html local asset ?v= tags consistently
  const htmlFiles = fs.readdirSync(publicDir).filter(f => f.endsWith('.html')).sort();
  const updatedHtml = [];
  for (const file of htmlFiles) {
    const filePath = path.join(publicDir, file);
    const original = fs.readFileSync(filePath, 'utf8');
    const replaced = original.replace(/(assets\/[^"'\s?]+)\?v=[^"'\s>]+/g, `$1?v=${assetTag}`);
    if (replaced !== original) {
      fs.writeFileSync(filePath, replaced, 'utf8');
      updatedHtml.push(file);
    }
  }

  // 3. Update public/assets/js/api.js APP_VERSION and common.js dynamic loader tags
  const apiText = fs.readFileSync(apiJsPath, 'utf8');
  const nextApi = apiText.replace(/const APP_VERSION\s*=\s*['"][^'"]+['"];/, `const APP_VERSION = '${appVersion}';`);
  if (nextApi !== apiText) fs.writeFileSync(apiJsPath, nextApi, 'utf8');

  const commonText = fs.readFileSync(commonJsPath, 'utf8');
  const nextCommon = commonText
    .replace(/const NETOPS_THEME_PRO_VERSION\s*=\s*['"][^'"]+['"];/, `const NETOPS_THEME_PRO_VERSION = '${assetTag}';`)
    .replace(/const NETOPS_PERFIL_JS_VERSION\s*=\s*['"][^'"]+['"];/, `const NETOPS_PERFIL_JS_VERSION = '${assetTag}';`);
  if (nextCommon !== commonText) fs.writeFileSync(commonJsPath, nextCommon, 'utf8');

  // 4. Update public/version.json
  fs.writeFileSync(versionJsonPath, JSON.stringify({
    version: appVersion,
    assetTag,
    staticCache: `wifimex-netops-static-v${nextNum}`,
    updatedAt: new Date().toISOString()
  }, null, 2) + '\n', 'utf8');

  console.log(JSON.stringify({
    previousStaticVersion: `v${currentNum}`,
    nextStaticVersion: `v${nextNum}`,
    assetTag,
    appVersion,
    updatedHtmlCount: updatedHtml.length
  }, null, 2));
}

main();
