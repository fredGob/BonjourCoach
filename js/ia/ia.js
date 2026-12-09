// Dialogues générés par une IA, avec repli sur les répliques écrites.
// L'IA écrit les phrases et propose les réponses du coach, mais c'est le jeu qui applique les effets :
// chaque réponse porte une étiquette d'effet choisie dans une liste fermée (voir EFFETS), l'équilibrage reste maîtrisé.
//
// Moteurs, essayés dans l'ordre :
//  1. « claude » : le prototype publié sur claude.ai peut interroger Claude directement (capacité sample).
//  2. « relais » : plus tard, chez Hostinger, un petit relais sur le serveur qui garde la clé d'API (IA_RELAIS).
//  3. rien : on garde les répliques écrites.
// Un modèle local sur téléphone pourra devenir un 4e moteur quand ce sera fiable (voir README).

import { IA_RELAIS } from '../config.js';      // adresse du relais (voir js/config.js et relais/LISEZMOI.md)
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
export function iaActive() { try { return localStorage.getItem(CLE_REGLAGE) !== 'off'; } catch (e) { return true; } }
export function setIaActive(v) { try { localStorage.setItem(CLE_REGLAGE, v ? 'on' : 'off'); } catch (e) { /* rien */ } }
export function nomMoteur() { return moteur?.nom || null; }

const avant = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
async function trouverMoteur() {
  if (moteur) return moteur;
  if (!essai) essai = (async () => {
    if (window.claude?.use) {
      try {
        const s = await avant(window.claude.use('sample'), 8000);
        if (s) return (moteur = { nom: 'claude', json: prompt => s.json(prompt, { modelTier: 'quick', cache: false }) });
      } catch (e) { /* pas disponible */ }
    }
    if (IA_RELAIS) {
      return (moteur = { nom: 'relais', json: async prompt => {
        const r = await fetch(IA_RELAIS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
        if (!r.ok) throw new Error('relais ' + r.status + ' ' + ((await r.json().catch(() => ({}))).erreur || ''));
        return (await r.json()).resultat;
      } });
    }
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
    const v = await avant(m.json(prompt), DELAI);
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
const METIERS = ['plombier', 'étudiant en STAPS', 'infirmier de nuit', 'commercial', 'boulanger', 'agent de la mairie', 'chauffeur livreur', 'électricien', 'prof de sport', 'cuisinier', 'magasinier', 'apprenti mécanicien'];
export function personnalite(j) {
  let h = 0; for (const c of j.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { caractere: CARACTERES[h % CARACTERES.length], metier: METIERS[(h >>> 4) % METIERS.length] };
}
