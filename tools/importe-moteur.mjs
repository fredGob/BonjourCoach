// Recopie le moteur de match de foot-match-engine (dépôt de Fred) en module ES pour Bonjour Coach.
// node tools/importe-moteur.mjs [chemin/vers/foot-match-engine]
// Seules l'en-tête UMD et la dernière ligne sont remplacées : le moteur lui-même n'est pas modifié.
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const src = process.argv[2] || '../fredgob/foot-match-engine';
let code = readFileSync(src + '/engine.js', 'utf8');
const debut = code.indexOf('(function (root, factory) {'), corps = code.indexOf("function () {\n'use strict';");
if (debut < 0 || corps < 0 || !code.trimEnd().endsWith('});')) throw new Error('en-tête UMD introuvable : le moteur a changé de forme');
let ver = '?'; try { ver = execSync('git -C ' + src + ' rev-parse --short HEAD').toString().trim(); } catch (e) { /* pas de git */ }
code = code.slice(0, debut) + `// Copie de foot-match-engine (commit ${ver}), générée par tools/importe-moteur.mjs : ne pas modifier à la main.\nconst MatchEngine = (` + code.slice(corps) ;
code = code.trimEnd().replace(/\}\);$/, '})();\nexport default MatchEngine;\n');
writeFileSync('js/engine/moteur/engine.js', code);
console.log('moteur copié (commit ' + ver + ')');
