// SPDX-License-Identifier: AGPL-3.0-or-later
// Pone la versión de aquí en las webs que usan el lector: node herramientas/actualizar.mjs [carpeta…]
// Sin carpetas, en las de webs.json (que no se publica: cada cual tiene las suyas). Con --mirar, solo dice cuál va atrasada.
// La copia es exacta: si en una web se ha tocado el lector, avisa y no la pisa. Lo de cada web va en su CSS y en sus opciones.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const RAIZ = path.resolve(import.meta.dirname, '..'), ORIGEN = path.join(RAIZ, 'lector'), SELLO = 'version.json';
const mirar = process.argv.includes('--mirar'), forzar = process.argv.includes('--pisar');
const pedidas = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const lista = path.join(RAIZ, 'webs.json');
const webs = pedidas.length ? pedidas : fs.existsSync(lista) ? JSON.parse(fs.readFileSync(lista)).map((x) => path.resolve(RAIZ, x)) : [];
const archivos = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((x) => x.isFile() && x.name !== SELLO).map((x) => path.relative(d, path.join(x.parentPath, x.name))).sort();
const huella = (d) => { const h = createHash('sha256'); for (const f of archivos(d)) h.update(f).update(fs.readFileSync(path.join(d, f))); return h.digest('hex').slice(0, 16); };
const version = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ORIGEN, 'lector.js'), 'utf8'))[1], suya = huella(ORIGEN);

if (!webs.length) { console.error('Di en qué carpeta va: node herramientas/actualizar.mjs ../mi-web/lector'); process.exit(1); }
let mal = 0;
for (const w of webs) {
  const sello = path.join(w, SELLO), hay = fs.existsSync(sello) ? JSON.parse(fs.readFileSync(sello)) : null;
  if (fs.existsSync(w) && archivos(w).length && !forzar) {
    if (!hay) { console.error(`${w}: ya hay algo y no lo puso esta orden. No se toca (--pisar para sustituirlo)`); mal++; continue; }
    if (huella(w) !== hay.huella) { console.error(`${w}: el lector se ha cambiado ahí. Pasa el cambio a este proyecto (--pisar para perderlo)`); mal++; continue; }
  }
  if (hay?.huella === suya) { console.log(`${w}: al día (${version})`); continue; }
  if (mirar) { console.log(`${w}: tiene la ${hay?.version || '—'} y aquí está la ${version}`); mal++; continue; }
  for (const f of fs.existsSync(w) ? archivos(w) : []) fs.rmSync(path.join(w, f));
  fs.cpSync(ORIGEN, w, { recursive: true });
  fs.writeFileSync(sello, JSON.stringify({ version, huella: suya, de: 'lector-documentos' }) + '\n');
  console.log(`${w}: ${hay?.version || 'nuevo'} → ${version}`);
}
process.exit(mal ? 1 : 0);
