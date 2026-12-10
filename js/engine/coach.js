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

// portraits tout faits (choix de Fred, 10/12) : 4 hommes, 4 femmes ; l'avatar garde le même format que les sauvegardes
export const PORTRAITS = [
  { id: 'tacticien', nom: 'Le tacticien', genre: 'h', avatar: { peau: 1, cheveux: 5, tenue: 1, habit: 'veste', coupe: 'courte', barbe: 'courte', lunettes: true, casquette: false } },
  { id: 'ancienpro', nom: 'L\'ancien pro', genre: 'h', avatar: { peau: 4, cheveux: 0, tenue: 0, habit: 'survet', coupe: 'rase', barbe: 'bouc', lunettes: false, casquette: false, sifflet: true } },
  { id: 'copain', nom: 'Le copain du village', genre: 'h', avatar: { peau: 2, cheveux: 2, tenue: 3, habit: 'doudoune', coupe: 'boucles', barbe: 'moustache', lunettes: false, casquette: false, echarpe: '#d8b040' } },
  { id: 'briscard', nom: 'Le vieux briscard', genre: 'h', avatar: { peau: 0, cheveux: 5, tenue: 2, habit: 'doudoune', coupe: 'degarnie', barbe: 'moustache', lunettes: false, casquette: true, echarpe: '#e8e4dc' } },
  { id: 'stratege', nom: 'La stratège', genre: 'f', avatar: { peau: 1, cheveux: 1, tenue: 1, habit: 'veste', coupe: 'chignon', barbe: 'non', lunettes: true, casquette: false } },
  { id: 'anciennejoueuse', nom: 'L\'ancienne joueuse', genre: 'f', avatar: { peau: 0, cheveux: 4, tenue: 0, habit: 'survet', coupe: 'longue', barbe: 'non', lunettes: false, casquette: false, sifflet: true } },
  { id: 'meneuse', nom: 'La meneuse', genre: 'f', avatar: { peau: 3, cheveux: 0, tenue: 2, habit: 'survet', coupe: 'boucles', barbe: 'non', lunettes: false, casquette: false, sifflet: true } },
  { id: 'passionnee', nom: 'La passionnée', genre: 'f', avatar: { peau: 0, cheveux: 3, tenue: 3, habit: 'doudoune', coupe: 'courte', barbe: 'non', lunettes: false, casquette: true, echarpe: '#6a2228' } },
];
export const portraitsDe = genre => PORTRAITS.filter(p => p.genre === genre);
export function avatarHasard(genre = 'h') { const p = pick(portraitsDe(genre)); return { ...p.avatar, portrait: p.id }; }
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

