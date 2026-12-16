// Produit release/itsm-guardian-<version>.zip à partir de dist/extension (après `npm run build`).
// Archive destinée au chargement manuel ou au dépôt dans un magasin privé ; aucun envoi réseau.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist/extension');
if (!existsSync(resolve(dist, 'manifest.json'))) {
  console.error('dist/extension absent : exécutez d\'abord `npm run build`.');
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(resolve(dist, 'manifest.json'), 'utf8'));
const outDir = resolve(root, 'release');
mkdirSync(outDir, { recursive: true });
const out = resolve(outDir, `itsm-guardian-${version}.zip`);
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-q', '-X', out, '.'], { cwd: dist, stdio: 'inherit' });
console.log(`Archive créée : ${out}`);
