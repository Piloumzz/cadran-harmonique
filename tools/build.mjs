// Prépare le site à publier : copie les seuls fichiers utiles et inscrit dans sw.js l'empreinte de chacun. Sans dépendance.
// Usage : node tools/build.mjs [dossier de sortie]
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const COPY = ['index.html', 'icon.svg', 'manifest.webmanifest', 'LICENSE', 'css', 'fonts', 'icons', 'js', 'samples', 'sw.js'];
const MARK = '.cadran-site';
export async function build(out, src = ROOT) {
  out = resolve(out); await mkdir(out, { recursive: true });
  // On ne vide que ce que cet outil a lui-même créé : tout autre dossier non vide est refusé, intact.
  const old = await readdir(out); if (old.length && !old.includes(MARK)) throw new Error(`${out} n'est pas vide et ne vient pas de cet outil : choisis un autre dossier`);
  await writeFile(join(out, MARK), ''); for (const f of COPY) if (old.includes(f)) await rm(join(out, f), { recursive: true });
  for (const f of COPY) await cp(join(src, f), join(out, f), { recursive: true });
  const list = async d => (await readdir(join(out, d), { recursive: true, withFileTypes: true })).filter(x => x.isFile()).map(x => join(x.parentPath, x.name).slice(out.length + 1).replaceAll('\\', '/'));
  // Les sons ne sont pas dans la version : 7,5 Mo pris à l'écoute, ou d'un coup sur demande.
  const files = ['icon.svg', 'manifest.webmanifest', ...await list('css'), ...(await list('fonts')).filter(f => f.endsWith('.woff2')), ...await list('icons'), ...await list('js')].sort(), sums = {};
  const sha = async f => createHash('sha256').update(await readFile(join(out, f))).digest('hex');
  sums['./'] = await sha('index.html'); for (const f of files) sums[f] = await sha(f);
  // Version tirée du contenu : republier le même site ne dérange personne.
  const v = createHash('sha256').update(JSON.stringify(sums)).digest('hex').slice(0, 12), sw = await readFile(join(out, 'sw.js'), 'utf8'), a = 'const BUILD = null;';
  if (sw.split(a).length !== 2) throw new Error('sw.js : repère BUILD introuvable');
  await writeFile(join(out, 'sw.js'), sw.replace(a, () => `const BUILD = ${JSON.stringify({ v, files: sums })};`));
  return { v, n: files.length + 1 };
}
if (process.argv[1] && basename(process.argv[1]) === 'build.mjs') { const out = process.argv[2] || 'site', r = await build(out); console.log(`${out} : version ${r.v}, ${r.n} fichiers vérifiés`); }
