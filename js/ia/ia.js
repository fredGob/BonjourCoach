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
const DELAI = 20000;          // préparation en arrière-plan (ce que le coach attend : DELAI_JOUEUR, 10 s)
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
  const appel = (prompt, strict, max) => fetch(base + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cle ? { Authorization: 'Bearer ' + cle } : {}) },
    body: JSON.stringify({ model: modele, temperature: 0.8, max_tokens: max || 400, ...(strict ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'user', content: prompt + '\n\nRéponds uniquement par l\'objet JSON demandé, sans texte autour.' }] }) });
  return { nom: 'compatible', json: async (prompt, { max } = {}) => {
    let r = await appel(prompt, true, max);
    if (r.status === 400 || r.status === 422) r = await appel(prompt, false, max);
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
// L'IA est-elle branchée ? (un moteur répond présent) : alors le jeu n'utilise plus de réplique toute faite.
export async function iaBranchee() { return !!(iaActive() && await trouverMoteur()); }
// dernière erreur, pour l'afficher au joueur au lieu d'inventer une réponse
export let derniereErreur = '', dureeDernierAppel = 0;
export function relancer() { dernierEchec = 0; }
// les appels passent un par un (les API gratuites limitent souvent à 1 requête par seconde)
let fileAppels = Promise.resolve();
// appel commun : renvoie un objet JSON validé, ou null (derniereErreur dit pourquoi)
// Fred : une réponse doit arriver en 10 secondes maximum, sinon on le dit clairement.
export const DELAI_JOUEUR = 10000;
async function demander(prompt, valider, { prioritaire = false, max = 400 } = {}) {
  if (!iaActive()) { derniereErreur = 'IA désactivée'; return null; }
  if (!navigator.onLine) { derniereErreur = 'pas de connexion'; return null; }
  if (!prioritaire && Date.now() - dernierEchec < 60000) return null; // après un échec, la préparation en arrière-plan se tait une minute
  const m = await trouverMoteur(); if (!m) { derniereErreur = 'aucune IA configurée'; return null; }
  const go = async () => {
    try {
      const t0 = performance.now(), delai = prioritaire ? DELAI_JOUEUR : (m.delai || DELAI);
      const v = await avant(m.json(prompt, { max }), delai);
      dureeDernierAppel = Math.round(performance.now() - t0);
      console.info(`IA : ${dureeDernierAppel} ms, prompt ${prompt.length} car.`);
      if (v == null) throw new Error(`pas de réponse en ${delai / 1000} s (modèle trop lent : essaie un modèle plus petit, ex. mistral-small-latest)`);
      const ok = valider(v);
      if (!ok) throw new Error('réponse de l\'IA incomplète');
      derniereErreur = ''; return ok;
    } catch (e) {
      console.warn('IA :', e?.code || e?.message || e);
      if (e?.code === 'not_granted') setIaActive(false);
      derniereErreur = String(e?.message || e).slice(0, 200);
      dernierEchec = Date.now(); return null;
    }
  };
  if (prioritaire) return go(); // ce que le coach attend passe devant la préparation en arrière-plan
  const p = fileAppels.then(go, go); fileAppels = p.catch(() => null);
  return p;
}

// nettoie un texte de l'IA ; s'il est trop long, on coupe à la fin d'une phrase (jamais au milieu, demande de Fred)
const propre = (t, max = 260) => {
  if (typeof t !== 'string') return '';
  t = t.replace(/[<>]/g, '').replace(/\[[^\]]{1,40}\]/g, 'un coéquipier').replace(/\s+/g, ' ').trim(); // marqueur oublié par le modèle, ex. « [titulaire] »
  if (t.length <= max) return t;
  const fins = [...t.slice(0, max + 1).matchAll(/[.!?…](?=\s|$)/g)];
  return fins.length ? t.slice(0, fins[fins.length - 1].index + 1) : t; // pas de fin de phrase : on garde tout
};

const CADRE = `Tu écris les dialogues de « Bonjour Coach », un jeu mobile où l'on incarne l'entraîneur d'un club de football amateur de district en France (seniors, niveau régional bas). Ton juste et vivant, français parlé d'aujourd'hui, un peu d'humour, jamais caricatural. N'écris jamais de texte à compléter ni de mot entre crochets : écris directement les vrais mots. TOUT EST COURT : un message ou une réponse = une seule phrase de 15 mots maximum (deux toutes petites phrases au plus), toujours terminée. Les joueurs sont des amateurs qui ont un travail à côté ; ils tutoient le coach et l'appellent « coach ». Phrases courtes. Appuie-toi uniquement sur les faits donnés (situation, état du joueur, souvenirs) : n'invente ni résultat, ni chiffre, ni événement passé. Ne cite jamais les chiffres bruts (niveau, pourcentages) : un joueur parle avec ses mots. Varie les sujets : sa vie à côté (métier, famille), le vestiaire, le prochain adversaire, ce que le coach lui a dit avant.`;

// mi-temps (Fred, 23/12 : le remplaçant parlait de n'importe quoi) : on ne parle QUE du match en cours
const CADRE_MI_TEMPS = CADRE.replace(/ Varie les sujets[^.]*\./, '') + ` C'EST LA MI-TEMPS d'un match en cours : le joueur ne parle QUE de ce match (la 1re période qui vient de se jouer, la 2e qui arrive), avec ses mots, à chaud, dans le vestiaire. Pas de boulot, pas de famille, pas d'entraînement, pas de « dimanche » ni de prochain adversaire : le match, c'est maintenant. Ne cite que les faits donnés (score, buteurs, occasions).`;
const cadre = ctx => ctx.miTemps ? CADRE_MI_TEMPS : CADRE;

// ------------------------------------------------------------------ échange avec un joueur
// Deux appels (demande de Fred, 10/12) : 1) le message du joueur et 3 réponses possibles du coach ;
// 2) après le choix du coach, la vraie réaction du joueur à ce qui a été dit. Rien n'est écrit d'avance.
// ctx : { canal: 'sms'|'vestiaire', joueur:{...}, situation, fil:[lignes], cas, effets:[...], initiative:bool }
const canalTxt = c => c === 'sms' ? 'messagerie sur téléphone (style SMS : phrases courtes, abréviations légères, un emoji de temps en temps, pas à chaque message)'
  : c === 'miTemps' ? 'de vive voix, au vestiaire, à la mi-temps du match (le joueur est essoufflé, il parle vite)'
  : c === 'avantMatch' ? 'de vive voix, au vestiaire, le jour du match, juste avant le coup d\'envoi'
  : 'discussion de vive voix au vestiaire, avant l\'entraînement';
const filTxt = fil => fil === null ? '\n' : fil?.length ? `\nVos derniers échanges (du plus ancien au plus récent) :\n${fil.map(l => '- ' + l).join('\n')}\n` : '\nVous ne vous êtes encore jamais parlé en privé.\n';
const contexteJoueur = ctx => `Situation : ${ctx.situation}
Le joueur : ${JSON.stringify(ctx.joueur)}
${ctx.equipe ? `L'équipe : ${ctx.equipe}\nS'il parle d'un coéquipier, il le nomme par son prénom, pris dans cette liste (jamais d'autre nom).\n` : ''}${filTxt(ctx.fil)}Canal : ${canalTxt(ctx.canal)}.`;
const SENS = {
  encourager: 'réponse chaleureuse ou rassurante, qui fait du bien au joueur',
  promettre: 'le coach lui promet une place de titulaire dimanche',
  recadrer: 'réponse ferme ou exigeante, qui le recadre',
  neutre: 'réponse simple, pratique ou neutre',
};
// effet compris par le jeu à partir de ce que le coach a dit
const EFFET_REACTION = {
  encourager: 'le coach l\'a encouragé ou rassuré',
  promettre: 'le coach lui a promis qu\'il serait titulaire dimanche',
  recadrer: 'le coach l\'a recadré',
  neutre: 'le coach a répondu simplement',
};
export async function echangeJoueur(ctx) {
  const effets = ctx.effets.filter(e => EFFETS[e]);
  const prompt = `${cadre(ctx)}

${contexteJoueur(ctx)}
${ctx.initiative ? 'C\'est le coach qui engage la conversation : "replique" doit être une chaîne vide, et les 3 réponses sont des messages d\'ouverture du coach, adaptés à ce qui se passe pour ce joueur en ce moment.' : `Le joueur ${ctx.fil?.length ? 'reprend la conversation' : 'écrit au coach'} ; son message correspond à ce cas : ${ctx.cas}. Il tient compte de vos échanges passés s'il y en a.`}

Écris ensuite 3 réponses possibles du coach, naturelles et vraiment différentes les unes des autres (ton, contenu), comme un vrai coach de district les dirait : pas de formule toute faite, pas de langue de bois. Elles répondent précisément à ce que dit le joueur.
Classe chaque réponse dans une de ces catégories (le jeu en tire l'effet) : ${effets.map(e => `"${e}" (${SENS[e]})`).join(', ')}. Au moins deux catégories différentes.

Réponds uniquement en JSON : {"replique": "message du joueur (1 phrase courte, 20 mots max)", "options": [{"t": "réponse du coach (1 phrase courte, 15 mots max)", "effet": "catégorie"}]}`;
  return demander(prompt, v => {
    if (!v || !Array.isArray(v.options)) return null;
    const options = v.options.map(o => ({ effet: effets.includes(o?.effet) ? o.effet : 'neutre', t: propre(o?.t, 160) })).filter(o => o.t).slice(0, 3);
    if (options.length < 2) return null;
    const replique = propre(v.replique, 220);
    if (!ctx.initiative && !replique) return null;
    return { replique, options };
  }, { prioritaire: ctx.prioritaire, max: 450 });
}
// réaction du joueur à la réponse choisie par le coach ; renvoie 1 ou 2 messages, ou null (derniereErreur dit pourquoi)
export async function reactionJoueur(ctx, coach, effet) {
  const prompt = `${cadre(ctx)}

${contexteJoueur(ctx)}
${ctx.replique ? `Le joueur vient de dire : « ${ctx.replique} »\n` : ''}Le coach lui répond : « ${coach} » (${EFFET_REACTION[effet] || EFFET_REACTION.neutre}).

Écris la réaction du joueur, à chaud, avec sa personnalité, son état du moment et votre passé commun. Il peut être touché, vexé, rassuré, blagueur, sec… selon ce qu'a dit le coach et son caractère. Ne répète pas la phrase du coach.
Réponds uniquement en JSON : {"reaction": ["1er message", "2e message facultatif"]} (1 ou 2 messages, chacun une phrase courte de 15 mots max).`;
  return demander(prompt, v => {
    const l = (Array.isArray(v?.reaction) ? v.reaction : [v?.reaction]).map(x => propre(x, 260)).filter(Boolean).slice(0, 2);
    return l.length ? l : null;
  }, { prioritaire: true, max: 220 });
}

// ------------------------------------------------------------------ saisie libre (demande de Fred, 14/12)
// Le coach écrit ce qu'il veut. 1) messageJoueur : le joueur ouvre la conversation (sans réponses proposées) ;
// 2) repondreJoueur : UN SEUL appel écrit la réponse du joueur ET classe l'échange dans un effet fermé (EFFETS),
//    que le jeu applique lui-même. L'effet porte sur toute la discussion (plusieurs allers-retours possibles).
export async function messageJoueur(ctx) {
  const prompt = `${CADRE}

${contexteJoueur(ctx)}
Le joueur ${ctx.fil?.length ? 'reprend la conversation' : 'écrit au coach'} ; son message correspond à ce cas : ${ctx.cas}. Il tient compte de vos échanges passés s'il y en a.
Réponds uniquement en JSON : {"replique": "message du joueur (1 phrase courte, 20 mots max)"}`;
  return demander(prompt, v => { const replique = propre(v?.replique, 220); return replique ? { replique } : null; }, { prioritaire: ctx.prioritaire, max: 160 });
}
const ligneEchange = (l, prenom) => `${l.de === 'moi' ? 'Le coach' : prenom} : « ${l.t} »`;
// echanges : [{ de: 'moi'|'eux', t }] de la discussion en cours, le dernier est le message du coach
export async function repondreJoueur(ctx, echanges, effets) {
  effets = effets.filter(e => EFFETS[e]);
  const prenom = ctx.joueur?.prenom || 'le joueur';
  // Fred (14/12) : réponses en 2 bulles systématiques, « Salut » répété, joueur qui parle du stress du coach.
  // D'où : UNE réponse, tu ES le joueur, tu parles de toi, pas de nouveau salut, pas de redite.
  const prompt = `${CADRE}

${contexteJoueur(ctx)}

Tu ES ${prenom}. Le coach t'écrit, tu lui réponds en parlant de TOI (ton état, ton ressenti, ta vie), à la première personne.
La discussion d'aujourd'hui (du plus ancien au plus récent) :
${echanges.map(l => '- ' + (l.de === 'moi' ? 'Le coach' : `Toi (${prenom})`) + ` : « ${l.t} »`).join('\n')}

1) Écris TA réponse au dernier message du coach : une seule phrase courte (15 mots max), avec ta personnalité et ton état du moment.
   ${echanges.some(l => l.de === 'eux') ? 'La discussion a déjà commencé : ne dis pas bonjour/salut, ne répète pas ce que tu as déjà dit, fais avancer la conversation.' : 'Tu peux saluer brièvement.'}
   Ne prête pas de sentiments au coach (ne lui dis pas qu'il est stressé, fatigué…). Ne répète pas sa phrase.
   Si son message est incompréhensible ou hors sujet, fais-le remarquer avec humour.
2) Classe ce que le coach a dit dans TOUTE la discussion dans une seule catégorie (le jeu en tire l'effet) : ${effets.map(e => `"${e}" (${SENS[e]})`).join(', ')}. "promettre" seulement si le coach t'annonce clairement que tu seras titulaire dimanche.
Réponds uniquement en JSON : {"reponse": "ta phrase", "effet": "catégorie"}`;
  return demander(prompt, v => {
    const l = (Array.isArray(v?.reponse) ? v.reponse : [v?.reponse]).map(x => propre(x, 260)).filter(Boolean).slice(0, 1);
    if (!l.length) return null;
    return { reponse: l, effet: effets.includes(v?.effet) ? v.effet : 'neutre' };
  }, { prioritaire: true, max: 160 });
}
// Momo, le président : discussion libre, sans effet sur le jeu
export async function repondreStaff(perso, situation, echanges) {
  const prompt = `${CADRE}

Personnage : ${perso}
Situation : ${situation}
La conversation par SMS avec le coach (du plus ancien au plus récent) :
${echanges.map(l => '- ' + (l.de === 'moi' ? 'Le coach' : 'Toi') + ` : « ${l.t} »`).join('\n')}

Réponds au dernier message du coach, avec ta personnalité, en restant dans les faits de la situation : une seule phrase courte (15 mots max). Ne répète pas sa phrase ni ce que tu as déjà dit, ne redis pas bonjour si vous avez déjà échangé.
Réponds uniquement en JSON : {"reponse": "ta phrase"}`;
  return demander(prompt, v => {
    const l = (Array.isArray(v?.reponse) ? v.reponse : [v?.reponse]).map(x => propre(x, 260)).filter(Boolean).slice(0, 1);
    return l.length ? l : null;
  }, { prioritaire: true, max: 200 });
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
