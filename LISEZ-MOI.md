# Webnote v10 — vraie PWA + notifications push

## Ce qui change
- **Design** : palette chaude et vive (indigo → violet → fuchsia), surfaces pleines, textes nettement plus grands (base 18 px sur mobile), thème sombre aubergine.
- **Installation** : pop-up premium (Android/Chrome/Edge bouton natif, iPhone/iPad guide Safari animé), **barre d'installation + bouton « Installer l'app » dès la page d'accueil**.
- **Notifications** : vrai Web Push (clé déjà générée, rien à créer). Bannières type notification native dans l'app, notifications système app fermée, pastille sur l'icône.
- **Chargement** : animation (story, images, exports) qui n'apparaît que si l'opération dure plus de 0,35 s.
- **Performance** : suppression des flous coûteux sur mobile, listes optimisées, scripts lourds différés, cache hors ligne (service worker v5).

## Pour que les notifications arrivent app fermée : UNE seule étape
Le serveur d'envoi a besoin d'accéder à ta base Firebase :
1. Firebase Console → ⚙️ Paramètres du projet → **Comptes de service** → **Générer une nouvelle clé privée** (télécharge un fichier .json).
2. Vercel → ton projet → Settings → **Environment Variables** → ajoute `FIREBASE_SERVICE_ACCOUNT` = tout le contenu du .json.
3. **Redéploie**. C'est tout. Paramètres → (compte admin) affiche « Prêt » quand ça marche.

Optionnel (rappels programmés à heure fixe) : ajoute `CRON_SECRET` (mot de passe au choix) et crée un cron gratuit sur cron-job.org toutes les 5 min vers `https://TON-SITE/api/cron?key=TON_CRON_SECRET`.

Sécurité : les clés VAPID incluses sont des clés d'exemple propres à ce projet ; pour les remplacer par les tiennes, définis `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` sur Vercel et mets la même clé publique dans `wn-push.js`.

## Règles Firestore à ajouter (Mon Espace)
```
match /growth/{uid} { allow read, write: if request.auth != null && request.auth.uid == uid; }
```
Le document `users/{uid}` doit rester modifiable par son propriétaire (`pushSubs`, `reminders`, `remindersOn`, `tz`, `pushMessages`, `pushPreview`, `photoURL`, `bio`).

## Installer l'app
- **Android / Chrome / Edge** : « Installer » dans la pop-up ou la barre de l'accueil.
- **iPhone / iPad** : Safari → Partager → « Sur l'écran d'accueil ». **Obligatoire pour recevoir les notifications sur iPhone** (iOS 16.4+).
- **Ordinateur** : icône d'installation dans la barre d'adresse.

## Limites honnêtes
- Aucun site ne peut installer une app de force : l'utilisateur doit toujours accepter (Apple l'interdit aussi).
- Certains téléphones (Tecno, Infinix, Xiaomi…) coupent les apps en arrière-plan : désactiver l'économie de batterie pour l'app aide si les notifications tardent.
- Icônes et écrans de démarrage générés automatiquement : remplace `icons/` et `splash/` par ton vrai logo (mêmes noms, mêmes tailles).
