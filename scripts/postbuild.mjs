// Vérifications après compilation : fichiers requis présents, aucune URL externe dans le code livré.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist/extension');
const required = ['manifest.json', 'background.js', 'content.js', 'admin.html', 'popup.html', 'icons/icon128.png'];
const missing = required.filter((f) => !existsSync(join(dist, f)));
if (missing.length) {
  console.error('Fichiers manquants dans dist/extension :', missing.join(', '));
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
// Les seules URL tolérées sont des espaces de noms XML/SVG, la doc React et des URL locales.
const ALLOWED = [/^https:\/\/hote\//, /^http:\/\/fb\.me\//, /^https?:\/\/www\.w3\.org\//, /^https?:\/\/(localhost|127\.0\.0\.1)/, /^https:\/\/react\.dev\//, /^https:\/\/reactjs\.org\//, /^http:\/\/localhost/];
const offenders = [];
for (const file of walk(dist).filter((f) => /\.(js|html|css|json)$/.test(f))) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/https?:\/\/[a-zA-Z0-9.-]+[^\s"'`)]*/g)) {
    if (!ALLOWED.some((re) => re.test(m[0]))) offenders.push(`${file.replace(root + '/', '')}: ${m[0].slice(0, 80)}`);
  }
}
if (offenders.length) {
  console.warn('URL externes présentes dans le code compilé (à vérifier — aucune ne doit être appelée) :');
  for (const o of [...new Set(offenders)].slice(0, 30)) console.warn('  ' + o);
}
console.log('Extension compilée : dist/extension (chargeable via chrome://extensions ou edge://extensions).');
