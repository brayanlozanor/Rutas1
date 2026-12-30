const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const scriptsDir = path.join(root, 'scripts');

function checkSyntaxAll() {
  const jsFiles = [
    ...fs.readdirSync(root).filter(f => f.endsWith('.js')).map(f => path.join(root, f)),
    ...fs.readdirSync(path.join(root, 'public', 'assets', 'js')).filter(f => f.endsWith('.js')).map(f => path.join(root, 'public', 'assets', 'js', f))
  ];
  for (const file of jsFiles) {
    execFileSync(process.execPath, ['--check', file], { cwd: root, stdio: 'pipe' });
  }
  return jsFiles.length;
}

function main() {
  const start = Date.now();
  const filterArg = process.argv.slice(2).find(a => !a.startsWith('-')) || '';
  const checkedCount = checkSyntaxAll();
  console.log(`[syntax] ${checkedCount} archivos JS verificados sin errores.`);

  const testFiles = fs.readdirSync(scriptsDir)
    .filter(f => /^test-.*\.cjs$/i.test(f))
    .filter(f => !filterArg || f.includes(filterArg))
    .sort();

  const results = [];
  for (const file of testFiles) {
    const t0 = Date.now();
    const fullPath = path.join(scriptsDir, file);
    try {
      execFileSync(process.execPath, [fullPath], { cwd: root, stdio: 'pipe', timeout: 60000 });
      const ms = Date.now() - t0;
      results.push({ file, ok: true, ms });
      console.log(`PASS (${ms}ms) ${file}`);
    } catch (err) {
      const ms = Date.now() - t0;
      const stderr = String(err?.stderr || err?.stdout || err?.message || err).trim();
      results.push({ file, ok: false, ms, error: stderr });
      console.error(`FAIL (${ms}ms) ${file}:\n${stderr}`);
    }
  }

  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok);
  const elapsed = ((Date.now() - start) / 1000).toFixed(2);
  console.log(`\nResumen test:all -> ${passed} PASS, ${failed.length} FAIL (de ${results.length} suites, ${elapsed}s).`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main();
