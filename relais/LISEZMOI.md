# Brancher une IA (LLM) sur les dialogues de Bonjour Coach

Le jeu fonctionne avec **n'importe quel modèle** : Claude, un fournisseur « compatible OpenAI » (OpenAI, Mistral, Groq,
OpenRouter…) avec ta propre clé, ou un **modèle local** (Ollama, LM Studio). Sans IA, il utilise ses répliques écrites.

## Solution 1 : réglage dans le jeu (pour toi, sur ton appareil)

Écran titre → **Réglages de l'IA** → **Ma clé / local** :
1. Touche un modèle prérempli (Ollama, LM Studio, OpenAI, Mistral, OpenRouter) ou tape l'adresse de l'API.
2. Indique le nom du modèle et ta clé (vide pour un modèle local).
3. **Tester** : le modèle doit renvoyer une phrase. Puis **Enregistrer**.

La clé reste dans le navigateur de cet appareil et n'est envoyée qu'à l'adresse indiquée. C'est parfait pour jouer toi-même ;
pour une version publique, utilise le relais (solution 2) afin que personne ne paie avec ta clé.

### Modèle local avec Ollama (sur ton ordinateur)
1. Installe Ollama (ollama.com), puis dans un terminal : `ollama pull llama3.2`.
2. Autorise les pages web à l'appeler : variable d'environnement `OLLAMA_ORIGINS=*`, puis redémarre Ollama.
3. Lance le jeu sur le même ordinateur, réglage « Ollama (local) », Tester.
Depuis ton téléphone : remplace `localhost` par l'adresse de ton PC sur le Wi-Fi (ex. `http://192.168.1.20:11434/v1`)
et lance Ollama avec `OLLAMA_HOST=0.0.0.0`. Le jeu doit alors être ouvert en http (pas en https), sinon le navigateur bloque l'appel.

### LM Studio
Onglet Developer : charge un modèle, coche « Enable CORS », démarre le serveur (port 1234), recopie le nom du modèle.

Remarque : la version publiée sur claude.ai ne peut appeler aucun autre service (sécurité de claude.ai) ; elle utilise Claude.
Ces réglages servent pour le jeu hébergé ailleurs (Hostinger, GitHub Pages, ou ouvert depuis ton ordinateur).

## Solution 2 : relais sur le serveur (version publique chez Hostinger)

Le relais `relais/ia.php` garde la clé sur le serveur ; les joueurs ne la voient jamais.
1. Dans `relais/`, copie `config.exemple.php` en `config.php` et remplis-le :
   - `fournisseur` : `'anthropic'` (Claude) ou `'compatible'` (tout le reste) ;
   - `url` : pour `'compatible'`, l'adresse de l'API (ex. `https://api.mistral.ai/v1`) ;
   - `cle`, `modele`, et `origines` (l'adresse de ton jeu).
2. Pour Claude seulement : lance `composer install` dans `relais/` (SSH Hostinger ou sur ton PC, puis envoie `vendor/`).
   Pour `'compatible'`, rien à installer.
3. Dépose `relais/` avec le jeu (`config.php` compris ; `.htaccess` ne laisse lire que `ia.php`).
4. Dans `js/config.js` : `IA_RELAIS = './relais/ia.php'` (ou, pour chaque joueur, Réglages de l'IA → Relais du serveur).
5. Parle à un joueur au vestiaire : une réplique marquée ✦ vient de l'IA. En cas de souci, la console du navigateur affiche `IA : …`.

Garde-fous du relais : il n'accepte que les consignes du jeu, limite les appels par joueur et par heure (`max_par_heure_par_ip`)
et par jour (`max_par_jour`). Au-delà, le jeu revient aux répliques écrites.
