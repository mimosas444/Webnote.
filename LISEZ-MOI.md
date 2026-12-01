# Webnote v9.1 — vraie webapp installable + notifications push

## Nouveautés
- **Webapp installable (PWA)** : icône sur l'écran d'accueil / dans la liste des apps, plein écran, cache propre, mode hors ligne, mises à jour avec bouton « Actualiser », pastille de notifications sur l'icône, raccourcis (appui long sur l'icône : Messages, Mon Espace, Nouvelle tâche, Chat), écrans de démarrage iPhone/iPad.
- **Pop-up d'installation** : Chrome/Edge/Android (bouton natif), iPhone/iPad Safari (guide en 3 étapes), navigateurs intégrés Facebook/Instagram (« ouvre dans ton navigateur »).
- **Bannières façon notification** à l'ouverture : nouveaux messages anonymes + tâche du jour à faire. Aussi en direct quand un message arrive pendant que l'app est ouverte.
- **Page /settings** : profil (photo, bio), apparence (thème clair/sombre/auto), notifications, discussion, application (installation, mises à jour, cache), confidentialité & export des données.
- **Mon Espace** (/growth), page messages minimaliste, push serveur : voir ci-dessous.

## À configurer UNE FOIS pour les notifications app fermée
1. **Clé VAPID** — Firebase Console → Paramètres du projet → Cloud Messaging → « Certificats Web Push » → Générer une paire de clés → colle-la dans `wn-push.js` (`VAPID_KEY`).
2. **Compte de service** — Firebase Console → Paramètres du projet → Comptes de service → Générer une nouvelle clé privée. Dans Vercel → Settings → Environment Variables : `FIREBASE_SERVICE_ACCOUNT` = tout le JSON, et `CRON_SECRET` = un mot de passe long.
3. **Redéploie** sur Vercel (le dossier `api/` et `package.json` sont prêts).
4. **Règles Firestore** à ajouter :
   ```
   match /growth/{uid} { allow read, write: if request.auth != null && request.auth.uid == uid; }
   ```
   Le document `users/{uid}` doit rester modifiable par son propriétaire (`fcmTokens`, `reminders`, `remindersOn`, `tz`, `pushMessages`, `pushPreview`, `photoURL`, `bio`).
5. **Rappels programmés** : crée un cron gratuit sur cron-job.org, toutes les 5 minutes, vers `https://TON-SITE/api/cron?key=TON_CRON_SECRET`.

## Installer l'app (pour toi et tes utilisateurs)
- **Android / Chrome / Edge** : la pop-up propose « Installer » (ou menu ⋮ → Installer l'application).
- **iPhone / iPad** : Safari → bouton Partager → « Sur l'écran d'accueil » → Ajouter. **Obligatoire pour recevoir les notifications sur iPhone** (iOS 16.4 minimum).
- **Ordinateur** : icône d'installation dans la barre d'adresse de Chrome/Edge.

## Limites honnêtes
- Aucun site web ne peut forcer l'installation : c'est toujours l'utilisateur qui accepte (Apple l'interdit).
- Firefox (ordinateur) n'installe pas les webapps ; sur Android il propose Installer dans son menu.
- Certains téléphones (Tecno, Infinix, Xiaomi…) coupent les apps en arrière-plan : désactiver l'économie de batterie pour l'app aide si les notifications tardent.
- Les icônes et écrans de démarrage sont générés automatiquement (bulle de message bleu/violet). Remplace les fichiers de `icons/` et `splash/` par ton vrai logo quand tu veux, en gardant les mêmes noms et tailles.
