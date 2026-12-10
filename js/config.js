// Réglages par défaut du jeu, à adapter à l'hébergement. Voir relais/LISEZMOI.md.
// Chaque joueur peut aussi choisir son IA dans le jeu : écran titre → « Réglages de l'IA » (gardé sur son appareil).
//
// IA_RELAIS : adresse du relais PHP qui garde la clé d'API sur le serveur.
//   - vide : pas de relais
//   - './relais/ia.php' : le relais est déposé avec le jeu, chez Hostinger
// IA_COMPATIBLE : une API compatible OpenAI appelée directement par le navigateur, sans clé (typiquement un modèle local).
//   ex. { url: 'http://localhost:11434/v1', modele: 'llama3.2' } pour Ollama sur le même ordinateur.
// Ne jamais mettre de clé d'API ici : ce fichier est lisible par tous les visiteurs.
export const IA_RELAIS = '';
export const IA_COMPATIBLE = { url: '', modele: '' };
