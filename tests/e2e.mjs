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
// joue un combat au tour par tour : en attaque, on touche un coéquipier (passe) ou on dribble / frappe ; en défense, une consigne
async function jouerCombat(nom, max = 600) {
  let n = 0;
  for (let i = 0; i < max; i++) {
    if (await page.locator('#ov2.on').count()) { await shot(`${nom}-choix-${i}`); await page.locator('#panel2 button').first().click(); await wait(300); continue; }
    if (await page.locator('#ov.on #aGo').count()) { await shot(`${nom}-mitemps`); await page.locator('#aGo').click(); await wait(300); continue; }
    if (await page.locator('#ov.on .notes').count() || !(await page.locator('#match.on').count())) return n;
    if (await page.locator('#dlg.on').count()) { await page.locator('#dlg').click(); await wait(200); continue; }
    if (await page.locator('#mact [data-c]').count()) {          // défense
      n++; if (n === 2) await shot(`${nom}-defense`);
      await page.locator('#mact [data-c]').nth(n % 3).click(); await wait(300); continue;
    }
    if (await page.locator('#mact #mAuto').count()) {            // attaque
      n++; if (n === 1) await shot(`${nom}-attaque`);
      const cibles = JSON.parse(await page.locator('#mcv').getAttribute('data-cibles') || '[]');
      const frappe = page.locator('#mact [data-a="frappe"]');
      if (await frappe.count() && n % 2) { await frappe.click(); }
      else if (cibles.length && n % 4 !== 0) {
        const box = await page.locator('#mcv').boundingBox(), c = cibles.sort((a, b) => a[1] - b[1])[0];      // le plus avancé
        await page.mouse.click(box.x + c[0], box.y + c[1]);
      } else await page.locator('#mAuto').click();
      await wait(300); if (n === 3) await shot(`${nom}-action`); continue;
    }
    await wait(300);
  }
  throw new Error('combat trop long');
}

try {
await page.goto(URL); await wait(800); await shot('01-titre');
await page.locator('#titleBtns button').first().click(); await wait(400); await shot('02-choix-club');
await page.locator('.clubc[data-id="staubin"]').click(); await wait(500);
await shot('03-intro'); await dialogues(); await wait(300); await shot('04-complexe');
// marcher au toucher vers le vestiaire
await page.mouse.click(120, 300); await wait(1500); await shot('05-marche');
// séance avec Momo (le joueur dirige : mini-jeu)
await teleport(4, 10, 'up'); await A(); await shot('06-seance-theme');
await choisir('Possession'); await choisir('Normale'); await choisir('Je dirige'); await wait(400); await shot('07-minijeu-intro');
await page.locator('#jcv').click(); await wait(1800);
for (let i = 0; i < 40; i++) { const box = await page.locator('#jcv').boundingBox(); const a = (i % 6) * Math.PI / 3 - Math.PI / 2; await page.mouse.click(box.width / 2 + Math.cos(a) * box.width * 0.4, box.height / 2 + Math.sin(a) * box.width * 0.4); await wait(500); if (i === 6) await shot('08-toro'); }
await page.waitForFunction(() => document.querySelector('#jhud').textContent.includes('⏱ 0'), null, { timeout: 60000 }); await wait(2500); await shot('09-toro-fin'); await page.locator('#jcv').click(); await wait(500); await dialogues(); await shot('10-apres-seance');
// président
await teleport(11, 18, 'right'); await A(); await dialogues(); await shot('14-president'); await choisir('Accepter'); await dialogues();
// scouting au bureau (le lendemain : une seule action de bureau par jour)
await teleport(12, 15, 'up'); await A(); await choisir('Terminer la journée'); await wait(500); await dialogues();
await teleport(12, 13, 'up'); await A(); await choisir('Lancer la vidéo'); await shot('11-scouting'); await dialogues();
// tableau tactique
await teleport(10, 13, 'up'); await A(); await wait(300); await shot('12-tactique');
await page.locator('#panel .xbtn').click(); await wait(300);
// vestiaire : parler à un joueur
await teleport(2, 13, 'left'); await A(); await shot('13-joueur'); await dialogues();
// deuxième séance (Chasse au ballon) le lendemain : terminer la journée au bureau
await teleport(12, 15, 'up'); await A(); await choisir('Terminer la journée'); await wait(500); await dialogues();
await teleport(4, 10, 'up'); await A(); await choisir('Pressing haut'); await choisir('Intense'); await choisir('Je dirige'); await page.locator('#jcv').click(); await wait(1800);
for (let i = 0; i < 30; i++) { const box = await page.locator('#jcv').boundingBox(); await page.mouse.click(box.width * (0.3 + 0.4 * (i % 2)), box.height * (0.3 + 0.1 * (i % 3))); await wait(700); if (i === 5) await shot('15-chasse'); }
await page.waitForFunction(() => document.querySelector('#jhud').textContent.includes('⏱ 0'), null, { timeout: 60000 }); await wait(2500); await shot('15b-chasse-fin'); await page.locator('#jcv').click(); await wait(500); await dialogues();
// troisième séance le lendemain : match d'entraînement au tour par tour
await teleport(12, 15, 'up'); await A(); await choisir('Terminer la journée'); await wait(500); await dialogues();
await teleport(4, 10, 'up'); await A(); await choisir('Match d'); await wait(300); await page.locator('#panel #tGo').click(); await wait(300); await dialogues();
console.log('actions jouées à l\'entraînement :', await jouerCombat('15c-entrainement')); await dialogues(); await shot('15d-apres-entrainement');
// aller au match
await teleport(12, 15, 'up'); await A(); await choisir('Aller directement au match'); await wait(500); await dialogues();
await wait(400); await shot('16-compo');
await page.locator('#panel #tGo').click(); await wait(300); await shot('17-causerie'); await choisir('Motivante'); await dialogues();
await wait(1500); await shot('18-match');
console.log('actions jouées en match :', await jouerCombat('19-match'));
await shot('21-notes'); await page.locator('#panel [data-x]').click(); await wait(500);
await wait(900); await shot('22-classement');
await page.locator('#panel .xbtn').click(); await wait(800); await dialogues(); await shot('23-lundi');
const etat = await page.evaluate(() => ({ semaine: window.__coach.C.G.semaine, jour: window.__coach.C.G.jour, res: window.__coach.C.G.histo }));
console.log(JSON.stringify(etat));
} catch (e) { console.log('ÉCHEC : ' + e.message.split('\n')[0]); await shot('zz-echec'); process.exitCode = 1; }
console.log(erreurs.length ? 'ERREURS :\n' + erreurs.join('\n') : 'Aucune erreur dans la console.');
await browser.close();
