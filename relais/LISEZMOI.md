# Brancher une IA (LLM) sur les dialogues de Bonjour Coach

Le jeu demande ses répliques dans cet ordre :
1. **Sur claude.ai** (version jouable publiée) : le jeu interroge Claude directement. Il n'y a rien à régler.
2. **Ailleurs** (Hostinger, GitHub Pages…) : le jeu interroge un **relais**, le fichier `relais/ia.php` posé sur ton serveur.
   Le relais garde la clé d'API et appelle Claude.
3. **Sans relais, sans réseau, ou en cas d'erreur** : le jeu utilise les répliques écrites (`js/data/repliques.js`).

On ne met jamais la clé d'API dans le jeu lui-même : n'importe quel visiteur pourrait la lire et l'utiliser à tes frais.

## Mise en place chez Hostinger (une seule fois)

1. **Clé d'API.** Crée un compte sur console.anthropic.com. Ajoute quelques euros de crédit (5 € suffisent pour des mois de tests),
   puis crée une clé dans « API Keys ».
2. **Configuration.** Dans `relais/`, copie `config.exemple.php` en `config.php`, puis remplis-le :
   - `cle` : ta clé ;
   - `modele` : laisse `claude-haiku-5-5` (rapide et peu cher) ;
   - `origines` : l'adresse de ton jeu, par exemple `https://bonjourcoach.fr`.
3. **Bibliothèque Claude.** Dans le dossier `relais/`, lance `composer install`. Ça crée le dossier `vendor/`.
   Tu peux le faire en SSH chez Hostinger (offres Premium et Business), ou sur ton PC puis envoyer `vendor/` par FTP.
4. **Envoi.** Dépose le dossier `relais/` avec le jeu (`config.php` et `vendor/` compris). Le fichier `.htaccess` empêche de lire autre chose que `ia.php`.
5. **Branchement.** Dans `js/config.js`, mets `export const IA_RELAIS = './relais/ia.php';`.
6. **Vérification.** Ouvre le jeu, parle à un joueur au vestiaire : une réplique marquée ✦ vient de l'IA.
   En cas de souci, la console du navigateur affiche `IA : relais 500 …` avec la raison.

## Garde-fous du relais

- Il n'accepte que les consignes écrites par le jeu (elles commencent toutes par le même cadre).
- Il limite le nombre d'appels : `max_par_heure_par_ip` par joueur et par heure, `max_par_jour` au total. Au-delà, le jeu revient aux répliques écrites.
- Coût indicatif avec Haiku : quelques centimes par saison jouée.

## Utiliser un autre modèle

- **Autre modèle Claude** : change `modele` dans `config.php`.
- **Autre fournisseur, ou modèle local plus tard** : seule l'étape 4 de `ia.php` (l'appel au modèle) est à remplacer.
  Le relais doit toujours renvoyer `{ "resultat": { ...objet JSON demandé par la consigne... } }`.
