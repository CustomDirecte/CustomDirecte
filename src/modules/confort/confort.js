/**
 * @fileOverview Confort : place à l'écran, menu latéral, page de départ.
 *
 * Les réglages se posent comme attributs sur <html>, et confort.css fait le reste. Le pied de page est créé
 * dès le démarrage du site, avant que l'extension puisse modifier ses composants : ne pas y revenir.
 */

CD.module({
  id: "place",
  groupe: "confort",
  nom: "Gagner de la place",
  description: "Moins de cadres vides, plus de contenu à l'écran.",
  reglages: [
    { nom: "entete", type: "choix", libelle: "Barre du haut", attribut: true, defaut: "fine",
      choix: { normale: "Normale", fine: "Fine", retractable: "Rétractable" }, aide: "Rétractable : elle s'efface quand tu descends et revient quand tu remontes." },
    { nom: "titre", type: "choix", libelle: "Titre des pages", attribut: true, defaut: "reduit", choix: { normal: "Normal", reduit: "Réduit", masque: "Masqué" } },
    { nom: "tableaux", type: "choix", libelle: "Hauteur des lignes de tableau", attribut: true, defaut: "normale", choix: { normale: "Normale", compacte: "Compacte", mini: "Mini" } },
    { nom: "professeurs", type: "oui", libelle: "Noms des professeurs dans les notes", attribut: true, defaut: true },
    { nom: "pied", type: "oui", libelle: "Pied de page", attribut: true, defaut: true, aide: "Accessibilité, mentions légales, contact et aide." },
  ],
  demarrer() {
    // La page défile dans #main, pas dans la fenêtre.
    let avant = 0;
    document.addEventListener("scroll", (e) => {
      if (e.target.id !== "main") return;
      const y = e.target.scrollTop;
      // Une barre qui bouge change la hauteur de la page : on ignore les petits mouvements.
      if (Math.abs(y - avant) < 60 && y > 0) return;
      document.documentElement.classList.toggle("cd-descend", y > avant && y > 80);
      avant = y;
    }, { capture: true, passive: true });
  },
});

CD.module({
  id: "menu",
  groupe: "confort",
  nom: "Trier le menu",
  description: "Choisis l'ordre des rubriques, leurs lignes de séparation, et cache celles que tu n'ouvres jamais.",
  defaut: false,
  reglages: [
    { nom: "caches", type: "libre", libelle: "Rubriques visibles", defaut: [], ecran: "menu", valide: (v) => Array.isArray(v) && v.every((c) => typeof c === "string") },
    { nom: "ordre", type: "libre", libelle: "Ordre des rubriques", defaut: [], valide: (v) => Array.isArray(v) && v.every((c) => typeof c === "string") },
  ],
  changer() {
    const lire = (nom) => (CD.actif("menu") ? CD.reglage("menu", nom) : []);
    CD.trierMenu({ caches: lire("caches"), ordre: lire("ordre") });
  },
  demarrer() { this.changer(); },
});

CD.module({
  id: "depart",
  groupe: "confort",
  nom: "Page de départ",
  description: "Ouvre directement la page que tu consultes le plus après ta connexion.",
  defaut: false,
  reglages: [
    { nom: "page", type: "choix", libelle: "Ouvrir", defaut: "Notes", choix: { Notes: "Notes", EmploiDuTemps: "Emploi du temps", CahierDeTexte: "Cahier de textes", Messagerie: "Messagerie" } },
  ],
  demarrer() {
    const VU = "customdirecte.depart";
    CD.site.surPage((adresse) => {
      if (/^\/login/i.test(adresse)) { sessionStorage.removeItem(VU); return; }
      const accueil = /^\/([A-Z])\/(\d+)\/?(?:Accueil)?$/i.exec(adresse.split("?")[0]);
      // Une seule fois par connexion : le bouton « Accueil » doit continuer à marcher.
      if (sessionStorage.getItem(VU)) return;
      sessionStorage.setItem(VU, "1");
      if (!accueil || !CD.actif("depart")) return;
      const page = CD.reglage("depart", "page");
      CD.site.apresAffichage(() => CD.site.aller(page === "Messagerie" ? "/Messagerie" : `/${accueil[1]}/${accueil[2]}/${page}`));
    });
  },
});
