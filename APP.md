# Bonjour Coach en application Android (jalon 2)

Preuve de concept : le jeu tel quel, embarqué dans une application Android avec Capacitor.
L'IA locale (llama.cpp) viendra à l'étape suivante.

## Une seule fois
1. Installer Android Studio, l'ouvrir une fois pour qu'il installe le SDK Android.
2. Sur le téléphone : activer les options pour les développeurs (taper 7 fois sur « Numéro de build »),
   puis « Débogage USB ». Brancher le téléphone en USB et accepter l'autorisation.
3. Dans le dossier du jeu :
   ```
   npm install
   npm run app          # copie le jeu dans www/ (la 1re fois, « sync » peut se plaindre : normal)
   npx cap add android  # crée le projet Android (dossier android/)
   ```

## À chaque essai
```
npm run app              # recopie le jeu et met à jour le projet Android
npx cap open android     # ouvre Android Studio
```
Dans Android Studio : choisir le téléphone en haut, puis le bouton ▶ (Run).
