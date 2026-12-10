// Profil d'entraîneur (données pures, sans affichage) : prénom, nom, âge, genre, avatar.
export const PEAUX = ['#f2d6bc', '#e6c09a', '#c8946c', '#9a6440', '#5e3c26'];
export const CHEVEUX = ['#1c1616', '#4a2e1e', '#7a5232', '#b07038', '#d8bc78', '#a8a8a8'];
export const TENUES = ['#24384e', '#1e1e24', '#6a2228', '#2e5a36', '#c8c8c4', '#d07a28'];
export const COUPES = { courte: 'Courte', rase: 'Rasée', degarnie: 'Dégarnie', boucles: 'Bouclée', longue: 'Longue', chignon: 'Chignon' };
export const BARBES = { non: 'Aucune', moustache: 'Moustache', courte: 'Barbe courte', bouc: 'Bouc' };
export const HABITS = { survet: 'Survêtement', doudoune: 'Doudoune', veste: 'Veste et chemise' };
export const ORDRE = { coupe: Object.keys(COUPES), barbe: Object.keys(BARBES), habit: Object.keys(HABITS) };

const PRENOMS = { h: ['Didier', 'Laurent', 'Karim', 'Patrice', 'Sébastien', 'Yannick', 'Stéphane', 'Mehdi', 'Franck', 'Jérôme'], f: ['Corinne', 'Sandrine', 'Nadège', 'Sophie', 'Leïla', 'Audrey', 'Valérie', 'Céline', 'Amandine', 'Karine'] };
const NOMS = ['Garnier', 'Rousseau', 'Benali', 'Lefèvre', 'Moreau', 'Pujol', 'Marchand', 'Da Silva', 'Fournier', 'Lacombe', 'Perrin', 'Ndiaye'];
const r = n => Math.floor(Math.random() * n), pick = a => a[r(a.length)];

export function avatarHasard(genre = 'h') {
  return {
    peau: r(PEAUX.length), cheveux: r(CHEVEUX.length), tenue: r(TENUES.length), habit: pick(ORDRE.habit),
    coupe: genre === 'f' ? pick(['courte', 'boucles', 'longue', 'chignon']) : pick(['courte', 'rase', 'degarnie', 'boucles', 'courte']),
    barbe: genre === 'f' ? 'non' : pick(['non', 'non', 'moustache', 'courte', 'bouc']),
    lunettes: Math.random() < 0.3, casquette: Math.random() < 0.2,
  };
}
export function coachHasard(genre = Math.random() < 0.5 ? 'h' : 'f') {
  return { prenom: pick(PRENOMS[genre]), nom: pick(NOMS), age: 30 + r(26), genre, avatar: avatarHasard(genre) };
}
// profil donné aux anciennes sauvegardes : le coach en survêtement bleu d'avant
export function coachParDefaut() {
  return { prenom: '', nom: '', age: 40, genre: 'h', defaut: true, avatar: { peau: 1, cheveux: 1, tenue: 0, habit: 'survet', coupe: 'courte', barbe: 'non', lunettes: false, casquette: false } };
}

// ------------------------------------------------------------------ manières de nommer le coach
export const nomComplet = c => c && c.nom ? `${c.prenom} ${c.nom}`.trim() : 'Coach';
export const civilite = c => c && c.nom ? `${c.genre === 'f' ? 'Madame' : 'Monsieur'} ${c.nom}` : 'Coach';
export const coachNom = c => c && c.nom ? `Coach ${c.nom}` : 'Coach';
export const accord = (c, m, f) => (c && c.genre === 'f' ? f : m);

