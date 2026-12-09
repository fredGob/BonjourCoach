<?php
// Copie ce fichier en « config.php » (même dossier) et remplis-le. config.php ne doit jamais être mis sur GitHub.
return [
    // Fournisseur : 'anthropic' (Claude) ou 'compatible' (toute API compatible OpenAI : OpenAI, Mistral, Groq, OpenRouter,
    // ou un modèle local Ollama / LM Studio qui tourne sur une machine joignable par le serveur).
    'fournisseur' => 'anthropic',
    // Pour 'compatible' seulement : adresse de l'API, ex. 'https://api.mistral.ai/v1' ou 'http://192.168.1.20:11434/v1'.
    'url' => '',
    // Clé d'API du fournisseur (vide pour un modèle local). Elle reste sur le serveur, les joueurs ne la voient jamais.
    'cle' => 'sk-...',
    // Modèle : pour Claude, Haiku est rapide et le moins cher ; pour un autre fournisseur, le nom de son modèle (ex. 'llama3.2').
    'modele' => 'claude-haiku-5-5',
    // Adresses autorisées à appeler le relais (l'adresse de ton jeu, sans / à la fin). Vide = toutes (déconseillé).
    'origines' => ['https://ton-domaine.fr'],
    // Garde-fous contre les abus et les mauvaises surprises sur la facture.
    'max_par_heure_par_ip' => 60,      // un joueur parle rarement plus de 20 fois par heure
    'max_par_jour' => 2000,            // tous joueurs confondus ; au-delà, le jeu passe aux répliques écrites
];
