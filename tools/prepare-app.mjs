// Prépare le dossier www/ que Capacitor embarque dans l'application Android :
// copie du jeu tel quel (pages, styles, scripts, icônes). À relancer après chaque modification du jeu.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(racine, 'www');
rmSync(www, { recursive: true, force: true });
mkdirSync(www);
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons']) cpSync(join(racine, f), join(www, f), { recursive: true });
console.log('www/ prêt');
