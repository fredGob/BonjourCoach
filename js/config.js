// Réglages du jeu à adapter à l'hébergement. Voir relais/LISEZMOI.md.
//
// IA_RELAIS : adresse du relais qui garde la clé d'API et interroge le modèle de langue.
//   - vide : pas de relais (sur claude.ai, le prototype parle directement à Claude ; ailleurs, répliques écrites seulement)
//   - './relais/ia.php' : le relais est déposé avec le jeu, chez Hostinger
// Ne jamais mettre de clé d'API ici : ce fichier est lisible par tous les visiteurs.
export const IA_RELAIS = '';
