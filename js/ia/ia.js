// Dialogues générés par une IA, avec repli sur les répliques écrites.
// L'IA écrit les phrases et propose les réponses du coach, mais c'est le jeu qui applique les effets :
// chaque réponse porte une étiquette d'effet choisie dans une liste fermée (voir EFFETS), l'équilibrage reste maîtrisé.
//
// Moteurs, essayés dans l'ordre :
//  1. « claude » : le prototype publié sur claude.ai peut interroger Claude directement (capacité sample).
//  2. « relais » : plus tard, chez Hostinger, un petit relais sur le serveur qui garde la clé d'API (IA_RELAIS).
//  3. rien : on garde les répliques écrites.
// Un modèle local sur téléphone pourra devenir un 4e moteur quand ce sera fiable (voir README).

import { IA_RELAIS, IA_COMPATIBLE } from '../config.js';      // réglages par défaut (voir js/config.js et relais/LISEZMOI.md)
export { IA_RELAIS };
const DELAI = 15000;
const CLE_REGLAGE = 'bonjour-coach-ia';

// effets possibles d'une réponse du coach à un joueur (appliqués par le jeu, jamais par l'IA)
export const EFFETS = {
  encourager: 'le moral du joueur monte d\'un cran (une fois par semaine)',
  promettre: 'tu lui promets d\'être titulaire dimanche : moral +1, mais −2 s\'il ne joue pas',
  recadrer: 'tu le recadres : son moral baisse d\'un cran, sauf s\'il est en confiance',
  neutre: 'réponse neutre, sans effet',
};

let moteur = null, essai = null, dernierEchec = 0;
// Réglages choisis dans le jeu (écran titre → « Réglages de l'IA »), gardés sur l'appareil seulement.
// mode : 'auto' (Claude sur claude.ai, sinon ce que dit js/config.js), 'compatible' (n'importe quelle API compatible OpenAI :
// OpenAI, Mistral, Groq, OpenRouter… ou un modèle local avec Ollama ou LM Studio), 'relais' (relais PHP sur le serveur).
const CLE_MOTEUR = 'bonjour-coach-ia-moteur';
export function reglages() {
  let r = {}; try { r = JSON.parse(localStorage.getItem(CLE_MOTEUR) || '{}'); } catch (e) { /* rien */ }
  return { mode: 'auto', url: IA_COMPATIBLE.url, modele: IA_COMPATIBLE.modele, cle: '', relais: IA_RELAIS, ...r };
}
export function setReglages(r) { try { localStorage.setItem(CLE_MOTEUR, JSON.stringify(r)); } catch (e) { /* rien */ } moteur = null; essai = null; dernierEchec = 0; }
// lit un objet JSON dans une réponse de modèle (certains l'entourent de ```json, d'une phrase,
// ou d'un raisonnement <think>…</think> pour les modèles locaux qui « réfléchissent »)
export function extraireJson(texte) {
  const t = String(texte || '').replace(/<think>[\s\S]*?<\/think>/gi, ''), a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('pas de JSON dans la réponse' + (t.trim() ? ` (le modèle a répondu : « ${t.trim().slice(0, 140)} »)` : ' (réponse vide)'));
  try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { throw new Error(`JSON illisible (« ${t.slice(a, a + 140)} »)`); }
}
// texte d'un message : une chaîne, ou une liste de morceaux (Mistral Magistral et d'autres modèles « qui réfléchissent »
// renvoient [{type:'thinking',…},{type:'text',text:'…'}]) : on ne garde que le texte
export function texteMessage(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.filter(c => c && (c.type === 'text' || typeof c === 'string')).map(c => typeof c === 'string' ? c : c.text || '').join('');
  return '';
}
// appel direct à une API compatible OpenAI (POST <url>/chat/completions).
// On demande du JSON strict (response_format) ; si le serveur ne connaît pas l'option (erreur 400/422), on réessaie sans.
export function moteurCompatible({ url, modele, cle }) {
  const base = url.replace(/\/+$/, '');
  const appel = (prompt, strict) => fetch(base + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cle ? { Authorization: 'Bearer ' + cle } : {}) },
    body: JSON.stringify({ model: modele, temperature: 0.8, ...(strict ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'user', content: prompt + '\n\nRéponds uniquement par l\'objet JSON demandé, sans texte autour.' }] }) });
  return { nom: 'compatible', delai: 45000, json: async prompt => {
    let r = await appel(prompt, true);
    if (r.status === 400 || r.status === 422) r = await appel(prompt, false);
    if (!r.ok) throw new Error('API ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
    const d = await r.json().catch(() => null);
    if (!d) throw new Error('le serveur n\'a pas renvoyé du JSON (mauvaise adresse ?)');
    if (d.error) throw new Error('API : ' + (d.error.message || JSON.stringify(d.error)).slice(0, 200));
    const msg = d.choices?.[0]?.message;
    if (!msg) throw new Error('réponse inattendue : ' + JSON.stringify(d).slice(0, 160));
    return extraireJson(texteMessage(msg.content));
  } };
}
function moteurRelais(adresse) {
  return { nom: 'relais', json: async prompt => {
    const r = await fetch(adresse, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
    if (!r.ok) throw new Error('relais ' + r.status + ' ' + ((await r.json().catch(() => ({}))).erreur || ''));
    return (await r.json()).resultat;
  } };
}
export function iaActive() { try { return localStorage.getItem(CLE_REGLAGE) !== 'off'; } catch (e) { return true; } }
export function setIaActive(v) { try { localStorage.setItem(CLE_REGLAGE, v ? 'on' : 'off'); } catch (e) { /* rien */ } }
export function nomMoteur() { return moteur?.nom || null; }

const avant = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
async function trouverMoteur() {
  if (moteur) return moteur;
  if (!essai) essai = (async () => {
    const R = reglages();
    if (R.mode === 'compatible' && R.url && R.modele) return (moteur = moteurCompatible(R));
    if (R.mode === 'relais' && R.relais) return (moteur = moteurRelais(R.relais));
    if (R.mode !== 'auto') return null;
    if (window.claude?.use) {
      try {
        const s = await avant(window.claude.use('sample'), 8000);
        if (s) return (moteur = { nom: 'claude', json: prompt => s.json(prompt, { modelTier: 'quick', cache: false }) });
      } catch (e) { /* pas disponible */ }
    }
    if (IA_RELAIS) return (moteur = moteurRelais(IA_RELAIS));
    if (IA_COMPATIBLE.url && IA_COMPATIBLE.modele) return (moteur = moteurCompatible({ ...IA_COMPATIBLE, cle: '' }));
    return null;
  })();
  return essai;
}
// appel commun : renvoie un objet JSON validé, ou null (alors le jeu utilise les répliques écrites)
async function demander(prompt, valider) {
  if (!iaActive() || !navigator.onLine) return null;
  if (Date.now() - dernierEchec < 60000) return null; // après un échec, on se tait une minute
  const m = await trouverMoteur(); if (!m) return null;
  try {
    const v = await avant(m.json(prompt), m.delai || DELAI);
    const ok = v && valider(v);
    if (!ok) throw new Error('réponse IA invalide');
    return ok;
  } catch (e) {
    console.warn('IA :', e?.code || e?.message || e);
    if (e?.code === 'not_granted') setIaActive(false);
    dernierEchec = Date.now(); return null;
  }
}

const propre = (t, max = 260) => typeof t === 'string' ? t.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '';

const CADRE = `Tu écris les dialogues de « Bonjour Coach », un jeu mobile où l'on incarne l'entraîneur d'un club de football amateur de district en France (seniors, niveau régional bas). Ton juste et vivant, français parlé d'aujourd'hui, un peu d'humour, jamais caricatural. Les joueurs sont des amateurs qui ont un travail à côté ; ils tutoient le coach et l'appellent « coach ». Phrases courtes. Appuie-toi uniquement sur les faits donnés (situation, état du joueur, souvenirs) : n'invente ni résultat, ni chiffre, ni événement passé. Ne cite jamais les chiffres bruts (niveau, pourcentages) : un joueur parle avec ses mots. Varie les sujets : sa vie à côté (métier, famille), le vestiaire, le prochain adversaire, ce que le coach lui a dit avant.`;

// ------------------------------------------------------------------ échange avec un joueur
// ctx : { canal: 'sms'|'vestiaire', joueur:{...}, club, situation, cas, effets:[...], initiative:bool }
// renvoie { replique, options:[{ t, effet, reaction }] } ou null
export async function echangeJoueur(ctx) {
  const effets = ctx.effets.filter(e => EFFETS[e]);
  const prompt = `${CADRE}

Situation : ${ctx.situation}
Le joueur : ${JSON.stringify(ctx.joueur)}
Canal : ${ctx.canal === 'sms' ? 'messagerie sur téléphone (style SMS, abréviations légères et un emoji de temps en temps)' : 'discussion de vive voix au vestiaire'}.
${ctx.initiative ? 'C\'est le coach qui engage la conversation : "replique" doit être une chaîne vide.' : `Le joueur parle en premier ; son message correspond à ce cas : ${ctx.cas}.`}

Propose ${effets.length} réponses possibles du coach (une par effet, dans cet ordre) :
${effets.map(e => `- ${e} : ${EFFETS[e]}`).join('\n')}
Pour chaque réponse, écris aussi la réaction du joueur, cohérente avec son caractère et l'effet.

Réponds uniquement en JSON : {"replique": "message du joueur (1 ou 2 phrases)", "options": [{"effet": "…", "t": "réponse du coach (1 phrase)", "reaction": "réaction du joueur (1 phrase)"}]}`;
  return demander(prompt, v => {
    if (!v || !Array.isArray(v.options)) return null;
    const options = v.options.map(o => ({ effet: o?.effet, t: propre(o?.t, 160), reaction: propre(o?.reaction, 200) }))
      .filter(o => effets.includes(o.effet) && o.t && o.reaction);
    const vus = new Set(); const uniques = options.filter(o => !vus.has(o.effet) && vus.add(o.effet));
    if (uniques.length < Math.min(2, effets.length)) return null;
    const replique = propre(v.replique);
    if (!ctx.initiative && !replique) return null;
    return { replique, options: uniques };
  });
}

// ------------------------------------------------------------------ réplique d'un membre du staff (sans choix)
// role : 'president' | 'adjoint' | 'intendante' ; renvoie une liste de 1 à 3 phrases ou null
export async function repliqueStaff(role, perso, situation, consigne) {
  const prompt = `${CADRE}

Personnage : ${perso}
Situation : ${situation}
Consigne : ${consigne}
Réponds uniquement en JSON : {"lignes": ["phrase 1", "phrase 2"]} (1 à 3 phrases courtes, à la première personne, adressées au coach).`;
  return demander(prompt, v => {
    const l = Array.isArray(v?.lignes) ? v.lignes.map(x => propre(x, 220)).filter(Boolean).slice(0, 3) : [];
    return l.length ? l : null;
  });
}

// caractère d'un joueur, stable pour toute la partie (tiré de son identifiant)
const CARACTERES = ['blagueur, chambreur', 'timide, parle peu', 'râleur mais généreux sur le terrain', 'leader, parle fort', 'fêtard, toujours en retard', 'sérieux, très appliqué', 'anxieux, doute de lui', 'ambitieux, veut monter de niveau', 'père de famille, peu de temps', 'jeune et impatient'];
// Métiers d'un club de district (choix de Fred : variés et réalistes). Il y en a plus que de joueurs dans un effectif,
// et deux joueurs qui se suivent ont toujours des métiers différents : pas deux fois le même métier dans une équipe.
const METIERS = ['maçon', 'plombier', 'électricien', 'boulanger', 'cuisinier', 'serveur', 'chauffeur livreur', 'magasinier', 'cariste',
  'commercial', 'agent de la mairie', 'prof d\'EPS', 'prof des écoles', 'infirmier de nuit', 'aide-soignant', 'pompier', 'gendarme',
  'étudiant en STAPS', 'étudiant en BTS', 'apprenti mécanicien', 'carreleur', 'peintre en bâtiment', 'agriculteur', 'caissier',
  'vendeur en magasin de sport', 'technicien fibre', 'comptable', 'conducteur de bus', 'animateur périscolaire', 'jardinier de la ville'];
const JEUNES = ['étudiant en STAPS', 'étudiant en BTS', 'apprenti mécanicien', 'animateur périscolaire'];
const PAS = 7;      // premier avec 30 : les 18 joueurs d'un club (numéros qui se suivent) tombent sur 18 métiers différents
export function personnalite(j) {
  let h = 0; for (const c of j.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const i = j.id.lastIndexOf('-'), club = j.id.slice(0, i), n = parseInt(j.id.slice(i + 1), 10) || 0;
  let hc = 0; for (const c of club) hc = (hc * 31 + c.charCodeAt(0)) >>> 0;
  const metier = METIERS[(hc + n * PAS) % METIERS.length];
  const g = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0, jeune = JEUNES.includes(metier);
  const age = jeune ? 18 + g % 6 : 20 + g % 15;      // étudiants et apprentis : 18 à 23 ans ; les autres : 20 à 34 ans
  return { caractere: CARACTERES[h % CARACTERES.length], metier, age };
}
