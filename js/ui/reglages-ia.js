// Écran « Réglages de l'IA » : quelle IA écrit les dialogues (Claude sur claude.ai, une API compatible OpenAI avec ta clé,
// un modèle local avec Ollama ou LM Studio, le relais du serveur) ou aucune (répliques écrites).
// La clé reste sur cet appareil (stockage du navigateur) : elle n'est envoyée qu'à l'adresse indiquée.
import { tap, esc } from '../ctx.js';
import { sfx } from '../audio.js';
import { openPanel, closePanel, whenClosed } from './dialogue.js';
import * as IA from '../ia/ia.js';

const MODELES = [
  { nom: 'Ollama (local)', url: 'http://localhost:11434/v1', modele: 'llama3.2', aide: 'Installe Ollama, lance « ollama pull llama3.2 », et autorise le jeu : variable OLLAMA_ORIGINS=* puis redémarre Ollama.' },
  { nom: 'LM Studio (local)', url: 'http://localhost:1234/v1', modele: '', aide: 'Dans LM Studio, onglet Developer : charge un modèle, coche « Enable CORS », démarre le serveur. Recopie le nom du modèle.' },
  { nom: 'OpenAI', url: 'https://api.openai.com/v1', modele: '', aide: 'Clé sur platform.openai.com. Indique un modèle de ta liste (un petit modèle suffit).' },
  { nom: 'Mistral', url: 'https://api.mistral.ai/v1', modele: '', aide: 'Clé sur console.mistral.ai. Indique un modèle de ta liste (un petit modèle suffit).' },
  { nom: 'OpenRouter', url: 'https://openrouter.ai/api/v1', modele: '', aide: 'Clé sur openrouter.ai : un seul compte pour des dizaines de modèles.' },
];
const MODES = [['auto', 'Automatique'], ['compatible', 'Ma clé / local'], ['relais', 'Relais du serveur'], ['aucune', 'Aucune']];

export async function ecranReglagesIA() {
  let R = { ...IA.reglages(), actif: IA.iaActive() }, aide = '', test = '';
  const lire = p => { for (const k of ['url', 'modele', 'cle', 'relais']) { const el = p.querySelector(`[name=${k}]`); if (el) R[k] = el.value.trim(); } };
  const draw = () => {
    const mode = R.actif ? R.mode : 'aucune';
    const p = openPanel(`<h3>Réglages de l'IA</h3>
      <p class="muted" style="font-size:14px">Qui écrit les dialogues des joueurs, du président et du staff. Sans IA, le jeu utilise ses répliques écrites.</p>
      <div class="seg" style="margin:8px 0">${MODES.map(([m, n]) => `<button data-m="${m}" class="${mode === m ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${mode === 'auto' ? '<p style="font-size:14px">Sur claude.ai, c\'est Claude qui écrit. Ailleurs, le jeu utilise ce qui est réglé dans <code>js/config.js</code> (relais ou modèle local), sinon les répliques écrites.</p>' : ''}
      ${mode === 'compatible' ? `<p style="font-size:14px">Toute API « compatible OpenAI » : un fournisseur avec ta clé, ou un modèle qui tourne sur ton ordinateur.</p>
        <div class="presets">${MODELES.map((x, i) => `<button class="btn small" data-p="${i}">${x.nom}</button>`).join('')}</div>
        ${aide ? `<p class="muted" style="font-size:13px">${esc(aide)}</p>` : ''}
        <label class="champ">Adresse de l'API<input name="url" value="${esc(R.url)}" placeholder="http://localhost:11434/v1" autocomplete="off"></label>
        <label class="champ">Modèle<input name="modele" value="${esc(R.modele)}" placeholder="llama3.2" autocomplete="off"></label>
        <label class="champ">Clé d'API <small>(vide pour un modèle local)</small><input name="cle" type="password" value="${esc(R.cle)}" placeholder="sk-…" autocomplete="off"></label>
        <p class="muted" style="font-size:12px">La clé reste sur cet appareil et n'est envoyée qu'à l'adresse ci-dessus.</p>` : ''}
      ${mode === 'relais' ? `<label class="champ">Adresse du relais<input name="relais" value="${esc(R.relais)}" placeholder="./relais/ia.php" autocomplete="off"></label>
        <p class="muted" style="font-size:13px">Le relais garde la clé sur ton serveur (voir relais/LISEZMOI.md). C'est la bonne solution pour une version publique.</p>` : ''}
      ${mode === 'compatible' ? `<div class="row"><button class="btn small" id="iaTest">Tester</button></div>${test ? `<p style="font-size:14px">${test}</p>` : ''}` : ''}
      <div class="row"><button class="btn primary" id="iaOk">Enregistrer</button></div>`, { keep: true });
    p.querySelectorAll('[data-m]').forEach(el => tap(el, () => { lire(p); const m = el.dataset.m; R.actif = m !== 'aucune'; if (R.actif) R.mode = m; test = ''; sfx.menu(); draw(); }));
    p.querySelectorAll('[data-p]').forEach(el => tap(el, () => { lire(p); const x = MODELES[+el.dataset.p]; R.url = x.url; if (x.modele || !R.modele) R.modele = x.modele; aide = x.aide; test = ''; sfx.menu(); draw(); }));
    const t = p.querySelector('#iaTest');
    if (t) tap(t, async () => {
      lire(p); test = '⏳ Je demande une phrase au modèle…'; draw();
      try {
        const t0 = performance.now();
        const v = await IA.moteurCompatible(R).json('Tu écris les dialogues de « Bonjour Coach », un jeu de football amateur. Donne un objet JSON {"phrase": "..."} où phrase est ce que dit un joueur de district qui arrive à l\'entraînement sous la pluie (une phrase courte, en français).');
        const s = (performance.now() - t0) / 1000;
        test = `<span class="${s <= 5 ? 'good' : 'bad'}">Ça marche, réponse en ${s.toFixed(1)} s.</span> « ${esc(String(v.phrase || JSON.stringify(v)).slice(0, 200))} »`
          + (s > 5 ? '<br><small class="muted">Trop lent pour un dialogue (un échange complet demande deux réponses) : choisis un modèle plus petit, par exemple mistral-small-latest ou ministral-8b-latest.</small>' : '');
      } catch (e) {
        const m = String(e?.message || e);
        test = `<span class="bad">Échec :</span> ${esc(m.slice(0, 320))}` + (/fetch|NetworkError|Load failed/i.test(m) ? '<br><small class="muted">Le navigateur n\'a pas pu joindre l\'adresse : vérifie qu\'elle est juste, que le serveur tourne, et qu\'il autorise les appels depuis une page web (CORS, voir l\'aide ci-dessus).</small>' : '');
      }
      draw();
    });
    tap(p.querySelector('#iaOk'), () => { lire(p); IA.setIaActive(R.actif); IA.setReglages({ mode: R.mode, url: R.url, modele: R.modele, cle: R.cle, relais: R.relais }); sfx.menu(); closePanel(); });
  };
  draw();
  await whenClosed();
}
