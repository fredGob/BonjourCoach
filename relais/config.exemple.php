<?php
// Copie ce fichier en « config.php » (même dossier) et remplis-le. config.php ne doit jamais être mis sur GitHub.
return [
    // Clé d'API Anthropic (console.anthropic.com → API Keys). Elle reste sur le serveur, les joueurs ne la voient jamais.
    'cle' => 'sk-ant-...',
    // Modèle : Haiku est rapide et le moins cher, largement suffisant pour des répliques courtes.
    'modele' => 'claude-haiku-5-5',
    // Adresses autorisées à appeler le relais (l'adresse de ton jeu, sans / à la fin). Vide = toutes (déconseillé).
    'origines' => ['https://ton-domaine.fr'],
    // Garde-fous contre les abus et les mauvaises surprises sur la facture.
    'max_par_heure_par_ip' => 60,      // un joueur parle rarement plus de 20 fois par heure
    'max_par_jour' => 2000,            // tous joueurs confondus ; au-delà, le jeu passe aux répliques écrites
];
