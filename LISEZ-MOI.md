# Webnote v28 : passe « moins IA »

- Typographie : un seul jeu de polices (Plus Jakarta Sans 400 à 600), plus de gras 700 à 900, plus de majuscules espacées ni d'italique.
- Détails : espacements alignés sur une grille de 4 px, ombres neutres, plus de lueurs violettes, verre flouté limité à la barre du haut et aux fonds de fenêtres, icônes de type de message en traits à la place des emoji, badges à coins sobres.
- Mouvement : plus d'animations en boucle décoratives (logo, bulles, lueurs, anneaux), une seule courbe d'accélération, pas d'effet de survol qui déplace.
- Accueil : vraie démonstration (message reçu et discussion) au lieu de bulles flottantes, titre et textes concrets.
- Couleurs : fonds neutres, violet réservé aux actions principales et à l'état actif.

# Webnote v27 : refonte du design

- **Thème** blanc et violet, couleurs unies (164 dégradés supprimés), coins « squircle » à la Apple (sur les navigateurs compatibles), cartes blanches à fine bordure. Boutons principaux violets, secondaires mauves.
- **Menu unique** sur toutes les pages (Pages + thème + déconnexion), ouvert par le bouton à trois barres, fermé en balayant. Barre du haut allégée : menu, titre, notifications, avatar (ouvre les réglages).
- **Aperçus de liens** : image de couverture commune (`og-cover.jpg`) pour toutes les pages ; visuels générés avec le nom (profil, groupe) pour les liens uniques et les groupes (`api/ogimg.js` utilise `satori` et les polices de `api/fonts`).
- **Chargement** : écran avec logo uniquement après une connexion ou une inscription ; ailleurs, squelette.
- **Chat de groupe** : « Salon global » (public) distinct des groupes (privés), bandeau d'espaces en haut (toucher ou glisser l'en-tête pour changer), bouton « Nouveau groupe », en-tête simplifié.
- **Mon Espace** : 5 onglets (Aujourd'hui, Objectifs, Habitudes, Focus, Agenda avec Planning, Horaire, Notes, Progrès).
- **Messages anonymes** et **Discussions anonymes** se renvoient l'une vers l'autre.

# Webnote v26

- **Liens partageables** : ceux qui fonctionnent partout, `/discussion?u=pseudo` (discussion) et `/u/pseudo` (message). Les anciens `/d/pseudo` et `/c/…` redirigent vers eux. **Aperçu des liens** (WhatsApp, Telegram, etc.) avec la photo de profil en rond sur fond flou, anneau de couleur et pictogramme différent selon le type (`api/og.js`, `api/ogimg.js`).
- **Discussion** : répondre (bouton au survol, glisser vers la droite, appui long ou clic droit), copier, supprimer ; côté pro : épingler, recherche, **réponses rapides**, **message d'accueil**.
- **Menus** simplifiés : Pages + Compte seulement, fermeture par balayage ; le bouton rapide de la messagerie ne garde que Discussions, Chat de groupe et tes groupes.
- **Carte de profil** minimale, verre très flouté.
- **Réglages** : couleur d'accent, densité, forme des bulles.
- **Performance** : 200 derniers messages chargés (bouton « plus anciens »), rendu différé des messages hors écran, sondage adaptatif, préconnexions, cache du site mis à jour.

# Webnote v25

- **Carte de profil** (toucher un pseudo, une photo ou une mention dans le chat) : fond sombre flouté, carte en verre avec anneau de statut animé (Disponible, Occupé, Ne pas déranger, En vacances, Absent, Hors ligne), bio, ancienneté, nombre de messages, rôle, et actions (Mentionner, Copier @pseudo, Message anonyme, Discussion anonyme). Le statut choisi est maintenant publié pour les autres.
- **Discussion anonyme** : reprise **automatique sur le même navigateur** (même sans cookies ou en navigation privée, grâce à une empreinte du navigateur chiffrée), code pour un autre navigateur, « écrit… », accusés « Vu », séparateurs de date, statut du destinataire.

# Webnote v24

- **Discussion anonyme refaite** : lien dédié `/d/pseudo` avec sa propre interface (page `discussion.html`) : accueil avec photo du destinataire, chat pro, **réponses citées** (bouton ou glisser vers la droite), **suggestion d'activer les notifications** après le premier message puis à chaque réponse reçue, reprise automatique sur le même navigateur (stockage + cookie 30 jours) et par code sur un autre navigateur. Le lien se copie depuis l'espace `/discussions`. Sur la page publique `/u/pseudo`, une carte « Discuter en direct » mène vers cette interface.
- Suppression du lien de suivi après un message simple (et du bouton « Répondre en gardant son anonymat »).
- **Réactions** : comme avant (instantanées, sans message d'erreur), avec une seule réaction par personne.
- **Réponses dans les groupes** : citation courte sur une ligne.
- **Menus** : uniquement des liens et actions qui fonctionnent, organisés (Aller à, Sur cette page, Compte).
- **Genre et prénom** : le site s'accorde (prêt / prête…) et affiche parfois une astuce personnalisée avec ton prénom.

# Webnote v23

- **Discussion anonyme** : sur le lien public `/u/pseudo`, deux onglets : « Message anonyme » (envoi unique) et « Discussion anonyme » (réponses en direct). Le destinataire est notifié, répond depuis son nouvel **espace pro** `/discussions` (liste, non lues, bloquer, fermer, supprimer, réglages). Côté anonyme : page `/c/CODE`, rouvrir le lien sur le même navigateur, code de reprise pour un autre navigateur, suggestion d'activer les notifications. Discussions **éphémères 24 h** par défaut (désactivable dans les réglages), nettoyage automatique (cron). Les infos de l'appareil sont **hachées**, jamais montrées au destinataire.
- **Lien de groupe** `/g/CODE` : aperçu avec la photo du groupe (visuel 1200x630 flou + photo ronde via `sharp`) ; visiteur non connecté : carte premium (photo, cadenas, fond flouté, « connexion requise »), puis retour automatique vers le groupe après connexion (`?next=`).
- **Réactions instantanées** (affichage immédiat, envoi en arrière-plan). Messages système plus lisibles et centrés.

# Webnote v22

- **Mentions @** dans le chat global et les groupes : menu de suggestions (avatar, rôle), @tous réservé aux admins, pastilles colorées, message surligné, bouton « N mentions », **notification push même app fermée** (`api/mention.js`) qui ouvre le message exact (`/dashboard?open=ID&m=MSG`). Réglage dans Paramètres, Notifications.
- **Conversation anonyme** : chaque message envoyé reçoit un lien secret `/t/CODE` (page `thread.html`). Le destinataire répond depuis la messagerie (« Répondre en gardant son anonymat »), peut fermer ou bloquer. L'expéditeur ne peut écrire qu'après une première réponse (anti-harcèlement). API : `api/thread.js`.
- Panneau du chat : seulement **Animés** et **Stickers (en développement)** ; boutons photos/fichiers en développement.
- Menu et fenêtres : fond beaucoup plus flou ; le bouton Retour ferme d'abord le menu.

# Webnote v21

- **En-têtes** plus épais (verre liquide opaque), moins chargés, avec **menu burger** propre à chaque page (Messages, Mon Espace, Paramètres) ; le chat garde son menu latéral.
- **Connexion Google** (puis choix du genre et création d'un mot de passe obligatoires), connexion par **@pseudo ou email**, **genre** demandé à l'inscription, aux anciens comptes, et modifiable dans Paramètres. Les textes « prêt(e) » s'accordent selon le genre.
- **Groupes** : messages « X a rejoint le groupe » / quitté / renommé / admin / fermé, droits (les membres ne modifient le nom et la photo que si le créateur l'autorise), lien `/g/CODE` avec aperçu (nom + photo), carte de groupe dans le chat, squelette de chargement au lieu du chat général.
- **Chat** : photo de profil à côté du nom, une seule réaction par personne, aperçu de lien avec image en haut et brume de verre sombre, particules d'emoji supprimées (effet Telegram seul).
- **Messages anonymes** : carte profil recomposée sur mobile, icône d'actualisation classique, groupes rejoints dans le bouton rapide.
- Activer **Google** dans Firebase : Authentication, Sign-in method, Google, Activer.

## Règles Firestore : REMPLACER tout le bloc `match /groups/{gid} { ... }` par :
```
    match /groups/{gid} {
      function gdata() { return get(/databases/$(database)/documents/groups/$(gid)).data; }
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.ownerId == request.auth.uid
        && request.resource.data.members == [request.auth.uid];
      allow update: if request.auth != null && (
        resource.data.ownerId == request.auth.uid
        || request.auth.token.email == "kennysauvegardej3@gmail.com"
        || (request.resource.data.diff(resource.data).affectedKeys().hasOnly(['members','memberCount'])
            && (request.resource.data.members.toSet().difference(resource.data.members.toSet()).hasOnly([request.auth.uid])
                || resource.data.members.toSet().difference(request.resource.data.members.toSet()).hasOnly([request.auth.uid])))
        || (request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name','desc','photoURL','wallpaper'])
            && request.auth.uid in resource.data.members
            && (request.auth.uid in resource.data.get('admins', []) || resource.data.get('membersCanEdit', false) == true)));
      allow delete: if request.auth != null && (
        resource.data.ownerId == request.auth.uid
        || request.auth.token.email == "kennysauvegardej3@gmail.com"
        || resource.data.members.size() <= 1);

      match /messages/{mid} {
        allow read: if request.auth != null && request.auth.uid in gdata().members;
        allow create: if request.auth != null && request.auth.uid in gdata().members
          && (request.resource.data.get('type', '') == 'system'
              || gdata().get('closed', false) == false
              || request.auth.uid == gdata().ownerId
              || request.auth.uid in gdata().get('admins', []));
        allow update: if request.auth != null && request.auth.uid in gdata().members;
        allow delete: if request.auth != null && (
          resource.data.senderId == request.auth.uid
          || request.auth.token.email == "kennysauvegardej3@gmail.com"
          || request.auth.uid == gdata().ownerId
          || request.auth.uid in gdata().get('admins', []));
      }

      match /meta/{d} {
        allow read, write: if request.auth != null && request.auth.uid in gdata().members;
      }
    }

# Webnote v20

- **En-têtes liquid glass** flottants sur toutes les pages (verre, reflet animé, mode sombre) avec le **nom de la page** (Messages, Mon Espace). Menu latéral du chat en verre, avec Mon Espace et Mes groupes.
- **Groupes** : le créateur peut changer la photo (même si l'option « photo pour tous » est coupée), nommer des **admins**, **fermer la discussion** (seuls les admins écrivent), retirer un membre, régénérer le code, épingler un groupe. Badges **Créateur** et **Admin** à côté du nom dans les messages. Nouvelle fenêtre « Mes groupes » en cartes + fiche « Infos du groupe ».
- **Messages anonymes** : bouton rapide façon Pinterest (fond assombri, 4 raccourcis), carte profil avec lien + Copier + Partager.
- **Minuteur** : sonnerie d'environ 14 s (touche l'écran pour la couper) et vibration plus longue.
- **Emojis** : l'heure est masquée sur les grands emojis et pendant l'animation.

## Règles Firestore : REMPLACER le bloc `match /messages/{mid}` dans `match /groups/{gid}`
```
      match /messages/{mid} {
        allow read: if request.auth != null
          && request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.members;
        allow create: if request.auth != null
          && request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.members
          && (get(/databases/$(database)/documents/groups/$(gid)).data.get('closed', false) == false
              || request.auth.uid == get(/databases/$(database)/documents/groups/$(gid)).data.ownerId
              || request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.get('admins', []));
        allow update: if request.auth != null
          && request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.members;
        allow delete: if request.auth != null && (
          resource.data.senderId == request.auth.uid
          || request.auth.token.email == "kennysauvegardej3@gmail.com"
          || request.auth.uid == get(/databases/$(database)/documents/groups/$(gid)).data.ownerId
          || request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.get('admins', []));
      }
```

# Webnote v19

- **Effets des grands emojis** : le fichier d'effet cherchait un chemin inexistant (`U+1F389/0.tgs`) ; il utilise maintenant les vrais `.tgs` du dossier `effects/` (les JSON du dossier `effects/telegram/` du zip v16 sont des pointeurs Git LFS vides, inutilisables). L'heure n'apparaît plus sur les grands emojis.
- **Réglage « Enregistrer mes données en ligne »** (Paramètres, Confidentialité & données), activé par défaut. Désactivé : Mon Espace reste sur ce navigateur. Bouton « Tester la synchronisation » qui indique la règle manquante.
- **Aperçus de liens et stickers** refaits (style Telegram), **lien unique + bouton Copier** dans la carte profil des messages anonymes.

# Webnote v18

- **Groupes personnalisés** (page Discussion) : touche le nom du groupe ou le bouton « + » de l'en-tête. Créer un groupe (nom, description, photo, fond d'écran : 8 dégradés ou ta propre image), rejoindre avec un code ou un lien `/dashboard?g=CODE`, quitter, modifier, supprimer. Chaque groupe a ses messages, réactions et épingle. Le groupe « Discussion Webnote » reste le groupe global.
- **Réglages admin** (dans le panneau Groupes, visibles seulement par le compte admin) : « Photo de groupe pour tous » et « Création de groupes pour tous ».
- **En-tête liquid glass** (verre dépoli, reflet animé, mode sombre).
- **Un seul bouton emoji** : le panneau fusionne Emojis, Stickers, Animés (effets plein écran) et Mes stickers avec un sélecteur en haut. Un appui sur un grand emoji joue son effet plein écran et une pluie d'emojis.
- **Objectifs** : priorité, objectif chiffré (+1 / +5), notes, épingler, catégories personnalisables (synchronisées), recherche, filtre par catégorie, tri (échéance, priorité, progression, récents).

## Règles Firestore à AJOUTER pour les groupes (Firebase Console, Firestore, Règles)
```
match /groups/{gid} {
  allow read: if request.auth != null;
  allow create: if request.auth != null && request.resource.data.ownerId == request.auth.uid
                && request.resource.data.members == [request.auth.uid];
  allow update: if request.auth != null && (
      resource.data.ownerId == request.auth.uid
      || request.auth.token.email == 'kennysauvegardej3@gmail.com'
      || (request.resource.data.diff(resource.data).affectedKeys().hasOnly(['members','memberCount'])
          && (request.resource.data.members.toSet().difference(resource.data.members.toSet()).hasOnly([request.auth.uid])
              || resource.data.members.toSet().difference(request.resource.data.members.toSet()).hasOnly([request.auth.uid]))));
  allow delete: if request.auth != null && (resource.data.ownerId == request.auth.uid
      || request.auth.token.email == 'kennysauvegardej3@gmail.com'
      || resource.data.members.size() <= 1);
  match /messages/{mid} {
    allow read, create: if request.auth != null && request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.members;
    allow update: if request.auth != null && request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.members;
    allow delete: if request.auth != null && (resource.data.senderId == request.auth.uid
      || request.auth.token.email == 'kennysauvegardej3@gmail.com'
      || request.auth.uid == get(/databases/$(database)/documents/groups/$(gid)).data.ownerId);
  }
  match /meta/{d} {
    allow read, write: if request.auth != null && request.auth.uid in get(/databases/$(database)/documents/groups/$(gid)).data.members;
  }
}
match /settings/groups {
  allow read: if request.auth != null;
  allow write: if request.auth != null && request.auth.token.email == 'kennysauvegardej3@gmail.com';
}
```
Sans ces règles, la création de groupe affichera « règles Firestore ? ».

# Webnote v17

- **Synchronisation fiable (Mon Espace)** : les objectifs, tâches, habitudes, notes/humeur, rappels, sessions Focus et horaires sont maintenant fusionnés **élément par élément** (le plus récent gagne pour chacun), avec pierres tombales pour les suppressions. Plus d'écrasement global entre Chrome, Opera, Firefox ou le téléphone. Écriture par transaction Firestore, reprise automatique au retour du réseau et au retour sur l'onglet. Les données locales existantes sont conservées et fusionnées, rien n'est supprimé.
- **Minuteur Focus synchronisé** entre appareils (démarrage, pause, reprise, durée, tâche liée).
- **Paramètres liés au compte** (thème, fond d'écran, taille de police, sons, vibrations, aperçu de liens, défilement auto, statut, emojis récents) : ils suivent l'utilisateur d'un navigateur à l'autre. Avant, ils étaient uniquement dans le localStorage de chaque navigateur.
- **Stickers** : le dossier s'appelait `stikers/` alors que l'app lit `/stickers/` : il est renommé `stickers/`. `packs.json` n'est plus mis en cache longtemps.
- **Boutons du minuteur** (Pause / Reprendre / Réinitialiser / Appliquer) : plus petits, en grille, responsives sur mobile.
- **Emojis** : un appui sur un emoji (panneau ou message) déclenche une animation (rebond + éclats), et l'effet plein écran si l'emoji en a un.
- **Mises à jour** : le service worker passe en v8 (réseau d'abord pour pages, scripts, styles et listes ; cache seulement en secours hors ligne) et `vercel.json` envoie `must-revalidate` pour tous les .js/.css/.json. Plus d'anciens fichiers après un déploiement.
- Le zip `Webnote-v16-telegram-emojis.zip` (8,6 Mo) n'a pas à être déployé : retiré.

# Webnote v16

- **Effets animés** (animations Lottie « .tgs » du zip Telegram) : onglet ✨ du panneau d'émojis (124 emojis). Un gros emoji envoyé joue son effet en plein écran chez tout le monde ; un appui sur un gros emoji le rejoue. Dossier `effects/` (voir `effects/LISEZ-MOI.txt`, **attention aux droits d'auteur**).
- **Panneau d'émojis** : se ferme en touchant le fond, avec la croix, en glissant vers le bas ou avec Échap.


- **Mes stickers** : tes propres grandes images dans le chat. Mets-les dans `stickers/`, liste-les dans `stickers/packs.json` (voir `stickers/LISEZ-MOI.txt`). 4 stickers d'exemple animés sont fournis.
- Correction : un clic sur un onglet du panneau d'émojis ne le ferme plus.


- **Fiche d'un message** (page messages anonymes) : un appui sur le message l'ouvre ; en mode sombre elle est maintenant opaque (plus de transparence). Les **communiqués** ont un bouton « Partager » : image stylée, texte ou copie.
- **Navigation** : squelette animé identique à la page de destination dès le clic, ouverture instantanée depuis le cache (mise à jour en arrière-plan), préchargement des pages principales.
- **Chat** : panneau d'émojis façon iOS avec carrousel de grands stickers animés par catégories, beaucoup plus d'émojis, et chaque émoji seul a sa propre animation. Les animations sont contenues dans une boîte fixe : la page ne bouge plus.
- **Mon Espace** : nouvel onglet **Horaire** (emploi du temps hebdomadaire : vue jour avec ligne de l'heure actuelle, vue semaine, carte « En cours / À suivre », temps libre, répartition de la semaine, rappels avant chaque cours) ; badges animés avec confettis à chaque déblocage.

# Webnote v13

- **Chat de groupe** : l'heure de TON message s'affiche immédiatement (plus de « .. » côté expéditeur) ; aperçu de lien compact et stylé (titre, description, image, site) ; les liens Webnote (`/u/pseudo`, `/join`, `/growth`…) ont une carte distincte aux couleurs de l'app, avec photo et bio de la personne.
- **Stories** : plus de génération en rafale. Seules les cartes visibles se préparent, une à la fois, avec une barre de progression sur chaque carte ; rien ne se prépare pendant le défilement.
- L'aperçu de lien utilise la fonction serveur `api/link-preview.js` (protégée contre l'accès aux réseaux internes). Sans elle, le chat affiche quand même une carte avec le nom du site.

# Webnote v12 — notifications fiabilisées

## Si les notifications n'arrivent pas : le diagnostic (30 secondes)
1. Sur ton téléphone : **Paramètres → Diagnostic des notifications**. Chaque étape passe au vert ou au rouge, avec la solution écrite en dessous.
2. Touche **Test réel (8 s)**, ferme l'app : une vraie notification est envoyée par le serveur.
3. Côté serveur, ouvre `https://TON-SITE/api/health` : tu dois voir `"ok":true`.

Causes les plus fréquentes (toutes détectées par le diagnostic) :
- variable `FIREBASE_SERVICE_ACCOUNT` absente ou mal collée sur Vercel, ou clé générée dans un autre projet Firebase ;
- dossier `api/` ou `package.json` pas poussé sur GitHub (donc pas déployé) ;
- règles Firestore qui interdisent d'écrire `pushSubs` dans `users/{uid}` ;
- notifications bloquées dans les réglages du navigateur ; sur iPhone, app non ajoutée à l'écran d'accueil.

## Ce qui a changé en v12
- « Notifications activées » n'est affiché que si l'appareil est **réellement enregistré** sur le serveur.
- Un message n'est marqué « notifié » qu'après un vrai envoi ; le cron (toutes les 5 min) rattrape les messages des 20 dernières minutes.
- Notification retardée par le réseau ? Elle est conservée 24 h par le service du téléphone et s'affiche au retour de la connexion.
- Icône « groupe » pour le chat de groupe, barre de saisie du chat en verre épais, onglets Mon Espace lisibles en mode clair, textes de la page messages un peu plus petits.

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
