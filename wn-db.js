// WEBNOTE — wn-db.js : Firestore avec cache hors ligne (IndexedDB, multi-onglets).
// Les messages, le chat et tes données déjà vus restent lisibles sans réseau ;
// ce que tu écris hors ligne est mis en file et envoyé au retour de la connexion.
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
export function makeDb(app) {
  try { return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch (e) { try { return getFirestore(app); } catch (e2) { return getFirestore(app); } }
}
