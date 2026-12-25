/**
 * @fileOverview « Rester connecté » : la mémoire de session du site disparaît quand le téléphone ferme
 * l'application. L'application en garde une copie chiffrée et la remet au démarrage.
 *
 * Le site n'y met pas le mot de passe (il le remplace par `???`) ; tout champ de ce nom est quand même retiré.
 */

(() => {
  // Le jeton, les comptes et l'établissement : rien d'autre n'est copié.
  const CLES = ["credentials", "accounts", "etablissement"];
  const SECRET = /mot.?de.?passe|password|^pass$|^pwd$/i;

  const sansSecret = (texte) => {
    try { return JSON.stringify(JSON.parse(texte, (cle, valeur) => (SECRET.test(cle) ? undefined : valeur))); }
    catch { return null; }
  };

  const garder = () => CD.extensionActive && CD.actif("appli-connexion") && CD.reglage("appli-connexion", "garder");

  // Avant le démarrage du site : il lit cette mémoire une fois.
  const { session } = CD.appli.config;
  if (session && !sessionStorage.getItem("accounts")) {
    for (const cle of CLES) if (typeof session[cle] === "string") sessionStorage.setItem(cle, session[cle]);
  }

  let envoyee = session ? JSON.stringify(session) : "";
  let ouverte = Boolean(sessionStorage.getItem("accounts"));
  let attente = 0;
  function copier() {
    clearTimeout(attente);
    // La déconnexion : l'application efface aussi ce qu'elle a gardé pour les widgets.
    const avant = ouverte;
    ouverte = Boolean(sessionStorage.getItem("accounts"));
    if (avant && !ouverte) CD.appli.envoyer("deconnexion");
    const copie = {};
    if (garder() && sessionStorage.getItem("accounts")) {
      for (const cle of CLES) {
        const valeur = sessionStorage.getItem(cle);
        const propre = valeur && sansSecret(valeur);
        if (propre) copie[cle] = propre;
      }
    }
    const texte = Object.keys(copie).length ? JSON.stringify(copie) : "";
    if (texte === envoyee) return;
    envoyee = texte;
    CD.appli.envoyer("session", { valeur: texte ? copie : null });
  }

  const planifier = () => { clearTimeout(attente); attente = setTimeout(copier, 400); };
  for (const methode of ["setItem", "removeItem", "clear"]) {
    const origine = Storage.prototype[methode];
    Storage.prototype[methode] = function (...args) {
      const resultat = origine.apply(this, args);
      if (this === sessionStorage) planifier();
      return resultat;
    };
  }
  addEventListener("pagehide", copier);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") copier(); });
  CD.appli.copierSession = copier;
})();
