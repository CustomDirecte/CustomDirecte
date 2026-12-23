/**
 * @fileOverview Mode démo : cours, devoirs et notes fictifs, donnés au site à la place des réponses du serveur.
 *
 * Tout passe par `HttpClient.post`, que le site utilise pour lire ses données. Il range et affiche donc
 * les données fictives comme des vraies. L'emploi du temps et le cahier de textes ne demandent plus rien au
 * serveur ; les notes gardent les périodes et les réglages de l'établissement.
 * Ce dossier est séparé de l'extension : il n'a besoin que de `noyau/` et `api/`, et marche même quand elle est coupée.
 * L'emploi du temps s'ouvre même si l'établissement l'a désactivé : il ne contient alors que du fictif.
 */

(() => {
  const CLE = "customdirecte.demo";
  const FAITS = "customdirecte.demo.faits";
  const MODULES = ["EDT", "CAHIER_DE_TEXTES", "NOTES"];
  const { versJour, listerCours, lireJour, listerDevoirs, remplacerNotes, citeDemo } = CD.demoDonnees;

  /** Vrai si la page montre des données fictives. Ne change pas sans rechargement. */
  CD.demo = localStorage.getItem(CLE) === "1";

  /** Entre dans le mode démo ou en sort. La page se recharge : le site oublie ce qu'il avait en mémoire. */
  CD.activerDemo = (active) => {
    if (active) localStorage.setItem(CLE, "1");
    else [CLE, FAITS].forEach((c) => localStorage.removeItem(c));
    location.reload();
  };

  if (!CD.demo) return;

  /* ── Réponses fictives ── */

  const faits = CD.lireMemoire(FAITS, {});

  function cocher({ idDevoirsEffectues = [], idDevoirsNonEffectues = [] }) {
    idDevoirsEffectues.forEach((id) => { faits[id] = true; });
    idDevoirsNonEffectues.forEach((id) => { faits[id] = false; });
    localStorage.setItem(FAITS, JSON.stringify(faits));
    return {};
  }

  const aujourdhui = () => versJour(new Date());

  // Adresse demandée par le site → données. Le premier groupe est ce qui suit l'élève.
  const REPONSES = [
    [/^E\/\d+\/emploidutemps$/i, (corps) => listerCours(corps.dateDebut, corps.dateFin)],
    [/^eleves\/\d+\/cahierdetexte$/i, (corps, verbe) => (verbe === "put" ? cocher(corps) : listerDevoirs(aujourdhui(), faits))],
    [/^eleves\/\d+\/cahierdetexte\/(\d{4}-\d\d-\d\d)$/i, (corps, verbe, jour) => lireJour(jour, aujourdhui(), faits)],
    // Vrais évènements : ils n'ont rien à faire au milieu des faux cours.
    [/^(E|eleves)\/\d+\/agendaEvenements$/i, () => ({ evenements: [] })],
    [/groupesflexibles/i, () => []],
  ];
  const NOTES = /^eleves\/\d+\/notes$/i;

  CD.site.intercepter(({ chemin, verbe, corps }) => {
    for (const [motif, repondre] of REPONSES) {
      const trouve = motif.exec(chemin);
      if (trouve) return { donnees: () => repondre(corps ?? {}, verbe, trouve[1]) };
    }
    // Commentaire, dépôt de copie… sur un élément fictif : rien ne doit partir vers EcoleDirecte.
    if (citeDemo(`${chemin} ${JSON.stringify(corps ?? "")}`)) return { refus: "Indisponible en mode démo" };
    if (!NOTES.test(chemin)) return null;
    return { changer: (r) => (Array.isArray(r?.data?.periodes) ? { ...r, data: remplacerNotes(r.data, aujourdhui()) } : r) };
  });

  /* ── Modules désactivés par l'établissement ── */

  /** Élève connecté, ou enfant d'un compte famille. */
  const estEleve = (compte) => compte?.typeCompte === undefined || compte.typeCompte === "E";

  const ouvrirModules = (outilDroits) => CD.greffer(outilDroits, ({ autour }) => {
    autour("isModuleEnabled", (outil, [compte, code, idEleve = 0], suite) => (
      (compte && MODULES.includes(code) && (idEleve > 0 || estEleve(compte))) || suite()
    ));
    // Le menu se construit avec cette liste. Le compte lui-même n'est pas modifié : le site l'enregistre.
    autour("getModulesEnabled", (outil, args, suite) => {
      const [compte] = args;
      if (compte?.modules && estEleve(compte)) {
        args[0] = { modules: compte.modules.map((m) => (
          MODULES.includes(m.code) && !m.enable ? Object.assign(Object.create(Object.getPrototypeOf(m)), m, { enable: true }) : m
        )) };
      }
      return suite();
    });
  });

  const adresseDepart = location.pathname;

  CD.site.quandPret(async () => {
    try {
      ouvrirModules(await CD.site.outil("droits"));
      // Le site a pu construire son menu et refuser la page demandée juste avant : on lui fait refaire les deux.
      const comptes = CD.site.service("comptes");
      if (!comptes.currentUser) return;
      CD.site.dedans(() => comptes.refreshMenu(comptes.currentUser));
      if (/\/EmploiDuTemps$/i.test(adresseDepart)) CD.site.aller(adresseDepart);
    } catch (erreur) {
      CD.mettreEnPause("Emploi du temps fictif", erreur);
    }
  });

  /* ── Rappel à l'écran ── */

  function afficherRappel() {
    const quitter = CD.creer("button", { type: "button", textContent: "Quitter" });
    quitter.addEventListener("click", () => CD.activerDemo(false));
    document.body.append(CD.creer("div", { className: "cd-demo", attributs: { role: "status" } },
      CD.creer("span", { textContent: "Données fictives" }), quitter));
  }
  if (document.body) afficherRappel();
  else document.addEventListener("DOMContentLoaded", afficherRappel);
})();
