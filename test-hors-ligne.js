// Test du mode hors ligne : `node test-hors-ligne.js`
// Vérifie que sw.js (liste CORE) couvre tous les fichiers chargés par index.html et le manifeste,
// que chaque fichier listé existe, et que le paramètre de version ?v= est le même partout.
const assert = require('assert');
const fs = require('fs');
const lire = f => fs.readFileSync(__dirname + '/' + f, 'utf8');

const html = lire('index.html');
const sw = lire('sw.js');
const core = [...lire('sw.js').match(/const CORE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
assert(core.length > 5, 'liste CORE introuvable dans sw.js');

// Fichiers locaux appelés par index.html (scripts, styles, manifeste, icônes), sans le ?v=
const locaux = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1])
  .filter(u => !/^(https?:)?\/\//.test(u) && !u.startsWith('data:'));
const sansVersion = u => u.split('?')[0];
for (const u of locaux) assert(core.includes(sansVersion(u)), 'absent de sw.js (hors ligne cassé) : ' + u);

// Icônes du manifeste
const manifeste = JSON.parse(lire('manifest.webmanifest'));
for (const i of manifeste.icons) assert(core.includes(i.src), 'icône du manifeste absente de sw.js : ' + i.src);

// Scripts chargés par le code : le Worker de la voix
for (const m of lire('app.js').matchAll(/new Worker\('([^']+)'/g)) assert(core.includes(m[1]), 'Worker absent de sw.js : ' + m[1]);

// Chaque entrée de CORE existe (sauf « ./ » = la page d'accueil)
for (const f of core.filter(f => f !== './')) assert(fs.existsSync(__dirname + '/' + f), 'fichier de CORE introuvable : ' + f);

// Pas de doublon dans CORE
assert.strictEqual(new Set(core).size, core.length, 'doublon dans CORE');

// Version ?v= identique pour tous les fichiers d'index.html
const versions = new Set(locaux.map(u => (u.match(/\?v=(\w+)/) || [])[1]).filter(Boolean));
assert.strictEqual(versions.size, 1, 'versions ?v= différentes dans index.html : ' + [...versions].join(', '));

// Le cache garde bien le préfixe attendu par le nettoyage des anciennes versions
assert(/const CACHE = 'phraseo-site-/.test(sw), "le nom du cache doit commencer par 'phraseo-site-'");

console.log('hors ligne OK :', core.length, 'fichiers couverts, version ?v=' + [...versions][0]);
