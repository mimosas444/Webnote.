# Webnote v11

## Nouveautés v11
- **Police réduite** (base 16 px) et design plus chaud / vif (indigo → violet → fuchsia).
- **App 100 % hors ligne** : pages, bibliothèques (Firebase, QR, images), polices et icônes sont stockées à la 1re visite ; messages, chat et Mon Espace restent lisibles sans réseau (cache Firestore IndexedDB) et ce que tu écris hors ligne est envoyé au retour du réseau.
- **Rappels hors ligne** : l'app installée (Android Chrome / Edge / Opera / Samsung) se réveille périodiquement pour afficher tes rappels même sans internet ; en plus des notifications push serveur.
- **Notifications avancées** : types (message / rappel), heures calmes, notifications silencieuses la nuit, groupement, pastille sur l'icône, boutons d'action.
- **Page messages** : 3 onglets (Boîte, Partager, Stats), cartes refaites, menu « ⋯ », génération d'image avec barre de progression et anti double-clic, stories générées à la demande (rapides, sans bloquer le défilement).
- **Chat** : texte non sélectionnable (plus de poignées bleues) ; un appui long ouvre UNE fenêtre : réactions, répondre, copier, épingler, modifier, supprimer. Menu latéral réorganisé et redessiné.
- **Connexion** : écran épuré avec bandeau de marque.
- **Mon Espace** : tâches (heure, priorité, catégorie, répétition, sous-tâches, saisie intelligente « Appeler Marie demain 18h !haute #travail »), planning semaine, mode Focus (Pomodoro), niveaux/XP et badges, rappels automatiques par tâche.
- **Paramètres** : heures calmes, rappels, statut hors ligne.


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
