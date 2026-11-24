# Webnote v9 — Mon Espace + notifications push

## Ce qui est nouveau
- **/growth — Mon Espace** : tâches du jour, objectifs avec étapes à cocher, habitudes (séries), notes (note du jour + notes libres), progression (score, humeur, heatmap, conseils) et rappels.
- **Notifications PUSH réelles** : un message anonyme (ou un rappel) arrive même si le site est fermé.
- **Page messages** refaite en style minimaliste (outils regroupés, analyses repliables).
- Accueil, chat et menus mis à jour pour présenter Mon Espace.

## À faire UNE FOIS pour activer le push (app fermée)
Sans ça, le site marche mais les notifications ne sont reçues que quand l'onglet est ouvert.

1. **Clé VAPID** — Firebase Console → Paramètres du projet → *Cloud Messaging* → « Certificats Web Push » → *Générer une paire de clés*. Colle la clé publique dans `wn-push.js` (ligne `VAPID_KEY`).
2. **Compte de service** — Firebase Console → Paramètres du projet → *Comptes de service* → *Générer une nouvelle clé privée*. Dans Vercel → Settings → Environment Variables, crée :
   - `FIREBASE_SERVICE_ACCOUNT` = tout le contenu du fichier JSON
   - `CRON_SECRET` = un mot de passe long de ton choix
3. **Redéploie** sur Vercel (le dossier `api/` et `package.json` sont déjà prêts).
4. **Règles Firestore** — ajoute :
   ```
   match /growth/{uid} {
     allow read, write: if request.auth != null && request.auth.uid == uid;
   }
   ```
   Le document `users/{uid}` doit rester modifiable par son propriétaire (champs `fcmTokens`, `reminders`, `remindersOn`, `tz`, `pushMessages`, `pushPreview`). Le champ `pushedAt` de `messages` n'est écrit que par le serveur.
5. **Rappels programmés** (note du jour, habitudes, échéances) : crée un cron GRATUIT sur cron-job.org qui appelle toutes les 5 minutes
   `https://TON-SITE/api/cron?key=TON_CRON_SECRET`
   (le plan gratuit de Vercel n'autorise qu'un cron par jour, d'où le service externe).

## Bon à savoir
- iPhone : les notifications web ne marchent que si Webnote est ajouté à l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil).
- Certains téléphones (Tecno, Infinix, Xiaomi…) coupent les apps en arrière-plan : si les notifications tardent, désactive l'économie de batterie pour le navigateur.
- Mon Espace marche même sans les règles Firestore (données gardées sur l'appareil), la synchro entre appareils s'active avec la règle `growth`.
