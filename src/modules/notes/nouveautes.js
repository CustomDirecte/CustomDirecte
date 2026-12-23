/**
 * @fileOverview Nouvelles notes : retient dans ce navigateur les notes déjà vues.
 */

(() => {
  if (!CD.extensionActive) return;
  CD.module({
    id: "nouveautes",
    groupe: "notes",
    nom: "Nouvelles notes",
    description: "Souligne les notes arrivées depuis ta dernière visite.",
    reglages: [
      { nom: "jours", type: "choix", libelle: "Rester nouvelle pendant", defaut: "3", choix: { 1: "1 jour", 3: "3 jours", 7: "7 jours" } },
    ],
    changer: () => { nouvelles.clear(); CD.site.notes.actualiser(); },
  });

  const VUES = "customdirecte.vues.";
  const JOUR = 86_400_000;
  const nouvelles = new Map(); // élève → numéros des notes nouvelles

  /** Notes arrivées depuis peu. Une note reste nouvelle quelques jours après la première visite où on la voit. */
  CD.lireNouvelles = () => {
    const cle = CD.site.notes.cle();
    if (!CD.actif("nouveautes")) return new Set();
    if (nouvelles.has(cle)) return nouvelles.get(cle);
    const duree = Number(CD.reglage("nouveautes", "jours")) * JOUR;
    const connues = CD.lireMemoire(VUES + cle);
    const maintenant = Date.now();
    const toutes = new Map(CD.lirePeriodes().flatMap((p) => p.matieres.flatMap((m) => m.notes)).filter((n) => n.id > 0).map((n) => [n.id, n]));
    // Première visite : c'est la date de saisie qui dit si une note est récente.
    const vues = Object.fromEntries([...toutes].map(([id, n]) => [id, connues ? connues[id] ?? maintenant : Date.parse(n.saisie) || 0]));
    CD.ecrireMemoire(VUES + cle, vues);
    const recentes = new Set([...toutes.keys()].filter((id) => maintenant - vues[id] < duree));
    nouvelles.set(cle, recentes);
    return recentes;
  };
})();
