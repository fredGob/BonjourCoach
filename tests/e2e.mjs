// Parcours complet en émulation téléphone : nouvelle partie, balade, séance, scouting, match.
// Serveur lancé (npx http-server -p 8091 -c-1 .), puis : node tests/e2e.mjs [url] [dossier-captures]
import { chromium } from 'playwright';
const URL = process.argv[2] || 'http://localhost:8091/';
const OUT = process.argv[3] || '/tmp/shots';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const erreurs = [];
page.on('pageerror', e => erreurs.push(e.message));
page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
const shot = n => page.screenshot({ path: `${OUT}/${n}.png` });
const wait = ms => page.waitForTimeout(ms);
async function dialogues(max = 30) { for (let i = 0; i < max; i++) { if (!(await page.locator('#dlg.on').count())) return; await page.locator('#dlg').click(); await wait(180); } }
async function choisir(txt, top = true) { const b = page.locator(`#${top ? 'panel2' : 'panel'} button`, { hasText: txt }).first(); await b.click(); await wait(250); }
async function teleport(x, y, dir) { await page.evaluate(([x, y, dir]) => window.__coach.W.placer(x, y, dir), [x, y, dir]); await wait(150); }
async function A() { await page.locator('#bA').dispatchEvent('pointerdown'); await wait(350); }

try {
await page.goto(URL); await wait(800); await shot('01-titre');
await page.locator('#titleBtns button').first().click(); await wait(400); await shot('02a-profil');
await page.locator('#pPrenom').fill('Fred'); await page.locator('#pNom').fill('Gauthier'); await page.locator('#pOk').click(); await wait(400); await shot('02-choix-club');
await page.locator('.clubc[data-id="staubin"]').click(); await wait(500);
await shot('03-intro'); await dialogues(); await wait(300);
// match amical de reprise avec les conseils de Momo
await shot('03b-amical'); await choisir('Jouer l');
{ let notes = false, c = 0, na = 0;
  for (let i = 0; i < 800; i++) {
    if (await page.locator('#ov2.on #panel2 [data-x]').count()) { c++; if (c <= 3) await shot('03c-conseil-' + c); await page.locator('#panel2 [data-x]').click(); await wait(300); if (notes) break; continue; }
    if (await page.locator('#ov2.on').count()) { await page.locator('#panel2 button').first().click(); await wait(300); continue; }
    if (await page.locator('#ov.on #tNext').count()) { await page.locator('#panel #tNext').click(); await wait(300); continue; }
    if (await page.locator('#ov.on #tGo').count()) { await page.locator('#panel #tGo').click(); await wait(400); continue; }
    if (await page.locator('#ov.on #aGo').count()) { await page.locator('#aGo').click(); await wait(300); continue; }
    if (await page.locator('#ov.on #panel', { hasText: 'Statistiques du match' }).count()) { await shot('03e-amical-stats'); await page.locator('#panel [data-x]').click(); await wait(500); continue; }
    if (await page.locator('#ov.on #panel', { hasText: 'Homme du match' }).count()) { await shot('03d-amical-notes'); await page.locator('#panel [data-x]').click(); notes = true; await wait(500); continue; }
    if (await page.locator('#mact [data-a]').count()) { na++; await page.locator('#mact [data-a]').nth(na % 4).click(); await wait(300); continue; }
    await page.locator('#mlog').click({ timeout: 500 }).catch(() => {}); await wait(200);
  }
  console.log('amical : conseils', c, 'actions', na);
}
await dialogues(); await wait(300); await shot('04-complexe');
// marcher au toucher vers le vestiaire
await page.mouse.click(120, 300); await wait(1500); await shot('05-marche');
// séance avec Momo : thème puis intensité (plus de mini-jeu)
await teleport(4, 10, 'up'); await A(); await shot('06-momo'); await choisir('Séance d'); await shot('06-seance-theme');
await choisir('Circulation'); await choisir('Normale'); await choisir('Quiz'); await shot('07-quiz-choix');
for (let q = 0; q < 3; q++) { await wait(300); if (q === 0) await shot('07b-question'); await page.locator('#panel2 button').first().click(); await wait(300); await dialogues(); }
await wait(400); await dialogues(); await shot('10-apres-seance');
// président (le lendemain : une seule activité par jour)
await teleport(12, 15, 'up'); await A(); await choisir('Terminer la journée'); await wait(500); await dialogues();
await teleport(11, 18, 'right'); await A(); await dialogues(); await shot('14-president'); await choisir('Accepter'); await dialogues();
// scouting au bureau (le lendemain)
await teleport(12, 15, 'up'); await A(); await choisir('Terminer la journée'); await wait(500); await dialogues();
await teleport(12, 13, 'up'); await A(); await choisir('Lancer la vidéo'); await shot('11-scouting'); await dialogues();
// tableau tactique
await teleport(10, 13, 'up'); await A(); await wait(300); await shot('12-tactique');
await page.locator('#panel #tNext').click(); await wait(300); await shot('12b-tactique-style');
await page.locator('#panel #tNext').click(); await wait(300); await shot('12c-tactique-esprit');
await page.locator('#panel #tFerme').click(); await wait(300);
// vestiaire : parler à un joueur
await teleport(2, 13, 'left'); await A(); await shot('13-joueur'); await dialogues();
// deuxième séance (match d'entraînement, intense) le lendemain : terminer la journée au bureau
await teleport(12, 15, 'up'); await A(); await choisir('Terminer la journée'); await wait(500); await dialogues();
await teleport(4, 10, 'up'); await A(); await choisir('Séance d'); await choisir('Match d'); await choisir('Intense'); await choisir('Tirer une carte'); await wait(400); await dialogues(); await shot('15-match-entrainement');
// aller au match
await teleport(12, 15, 'up'); await A(); await choisir('Aller directement au match'); await wait(500); await dialogues();
await wait(400); await shot('16-compo');
for (let k = 0; k < 2; k++) { await page.locator('#panel #tNext').click(); await wait(300); }
await page.locator('#panel #tGo').click(); await wait(300); await dialogues(); await shot('17-vestiaire');
await page.locator('#bCauserie').click(); await wait(300); await shot('17b-causerie'); await choisir('Motivante'); await dialogues();
await wait(1500); await shot('18-match');
let n = 0;
for (let i = 0; i < 600; i++) {
  if (await page.locator('#bCauserie').count() && !(await page.locator('#ov2.on, #dlg.on').count())) { await shot('19-mitemps-vestiaire'); await page.locator('#bCauserie').click(); await wait(300); continue; }
  if (await page.locator('#dlg.on').count()) { await page.locator('#dlg').click(); await wait(200); continue; }
  if (await page.locator('#ov2.on').count()) { await shot('19-mitemps-causerie'); await page.locator('#panel2 button').first().click(); await wait(300); continue; }
  if (await page.locator('#ov.on #aGo').count()) { await shot('20-mitemps'); await page.locator('#aGo').click(); await wait(300); continue; }
  if (await page.locator('#ov.on .notes').count()) { await shot('21-notes'); await page.locator('#panel [data-x]').click(); await wait(600); await shot('21b-stats'); await page.locator('#panel [data-x]').click(); await wait(500); break; }
  if (await page.locator('#mact [data-a]').count()) { n++; if (n === 1) await shot('18b-attaques'); await page.locator('#mact [data-a]').nth(n % 4).click(); await wait(400); if (n === 2) await shot('18c-tour'); continue; }
  if (n >= 1 && n <= 3 && i % 3 === 0) await shot('18d-combat-' + i);
  await wait(250);
}
console.log('attaques choisies :', n);
await wait(900); await shot('22-classement');
await dialogues(); if (await page.locator('#ov.on #panel .xbtn').count()) await page.locator('#panel .xbtn').click(); await wait(800); await dialogues(); await shot('23-lundi');
const etat = await page.evaluate(() => ({ semaine: window.__coach.C.G.semaine, jour: window.__coach.C.G.jour, res: window.__coach.C.G.histo }));
console.log(JSON.stringify(etat));
} catch (e) { console.log('ÉCHEC : ' + e.message.split('\n')[0]); await shot('zz-echec'); process.exitCode = 1; }
console.log(erreurs.length ? 'ERREURS :\n' + erreurs.join('\n') : 'Aucune erreur dans la console.');
await browser.close();
