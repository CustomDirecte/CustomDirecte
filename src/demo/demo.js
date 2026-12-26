/**
 * @fileOverview Mode démo : contenu fictif donné au site, à la place des réponses du serveur ou en plus.
 *
 * Tout passe par `HttpClient.post`, que le site utilise pour lire ses données. Il range et affiche donc
 * les données fictives comme des vraies. L'emploi du temps et le cahier de textes ne demandent plus rien au
 * serveur ; les notes gardent les périodes et les réglages de l'établissement. Les QCM et la vie scolaire sont
 * remplacés ; les post-its, l'agenda, les nouveautés et les messages s'ajoutent aux vrais.
 * Ce dossier est séparé de l'extension : il n'a besoin que de `noyau/` et `api/`, et marche même quand elle est coupée.
 * L'emploi du temps s'ouvre même si l'établissement l'a désactivé : il ne contient alors que du fictif.
 */

(() => {
  const CLE = "customdirecte.demo";
  const FAITS = "customdirecte.demo.faits";
  const MODULES = ["EDT", "CAHIER_DE_TEXTES", "NOTES", "QCM", "VIE_SCOLAIRE"];
  const {
    versJour, listerCours, lireJour, listerDevoirs, remplacerNotes, citeDemo,
    listerPostits, listerEvenements, listerNouveautes, listerMessages, listerQCM, listerVie,
  } = CD.demoDonnees;

  /** Vrai si la page montre des données fictives. Ne change pas sans rechargement. */
  CD.demo = localStorage.getItem(CLE) === "1";

  /** Entre dans le mode démo ou en sort. La page se recharge : le site oublie ce qu'il avait en mémoire. */
  CD.activerDemo = (active) => {
    if (active) localStorage.setItem(CLE, "1");
    else [CLE, FAITS].forEach((c) => localStorage.removeItem(c));
    location.reload();
  };

  /* ── Rappel à l'écran ── */

  const CLE_DATE = "customdirecte.demo.date"; // choisie dans le menu de l'icône, appliquée par date.js
  const dateSimulee = localStorage.getItem(CLE_DATE) !== null;

  function afficherRappel() {
    const jour = dateSimulee && new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const texte = [CD.demo && "Données fictives", jour && (CD.demo ? jour : `Date simulée : ${jour}`)].filter(Boolean).join(", ");
    const quitter = CD.creer("button", { type: "button", textContent: "Quitter" });
    quitter.addEventListener("click", () => {
      localStorage.removeItem(CLE_DATE);
      if (CD.demo) CD.activerDemo(false);
      else location.reload();
    });
    document.body.append(CD.creer("div", { className: "cd-demo", attributs: { role: "status" } }, CD.creer("span", { textContent: texte }), quitter));
  }
  if (CD.demo || dateSimulee) {
    if (document.body) afficherRappel();
    else document.addEventListener("DOMContentLoaded", afficherRappel);
  }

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
    [/^(E|eleves)\/\d+\/qcms\/0\/associations$/i, () => listerQCM(aujourdhui())],
    [/^(E|eleves)\/\d+\/viescolaire$/i, () => listerVie(aujourdhui())],
    [/^(E|eleves)\/\d+\/messages\/(99\d{7})$/i, (corps, verbe, _, id) => listerMessages(aujourdhui()).find((m) => m.id === Number(id)) ?? {}],
  ];

  const MESSAGERIE = /^(E|eleves)\/\d+\/messages$/i;
  /** La vraie liste de la messagerie, avec les messages fictifs en tête. */
  function ajouterMessages(data) {
    if (!Array.isArray(data?.messages?.received)) return data;
    const fictifs = listerMessages(aujourdhui());
    const { pagination } = data;
    return {
      ...data,
      messages: { ...data.messages, received: [...fictifs, ...data.messages.received] },
      pagination: pagination && {
        ...pagination,
        messagesRecusCount: (pagination.messagesRecusCount ?? 0) + fictifs.length,
        messagesRecusNotReadCount: (pagination.messagesRecusNotReadCount ?? 0) + fictifs.filter((m) => !m.read).length,
      },
    };
  }

  // Ce que l'établissement envoie reste : le fictif s'ajoute.
  const AJOUTS = [
    [MESSAGERIE, ajouterMessages],
    [/\/timelineAccueilCommun$/i, (data) => ({
      ...data,
      postits: [...listerPostits(aujourdhui()), ...(data?.postits ?? [])],
      evenements: [...listerEvenements(aujourdhui()), ...(data?.evenements ?? [])],
    })],
    [/^eleves\/\d+\/timeline$/i, (data) => [...listerNouveautes(aujourdhui()), ...(Array.isArray(data) ? data : [])]],
  ];
  const NOTES = /^eleves\/\d+\/notes$/i;

  CD.site.intercepter(({ chemin, verbe, corps }) => {
    for (const [motif, repondre] of REPONSES) {
      const trouve = motif.exec(chemin);
      if (trouve) return { donnees: () => repondre(corps ?? {}, verbe, trouve[1], trouve[2]) };
    }
    // Lire, classer ou effacer un message fictif : rien à envoyer, et pas d'erreur à afficher.
    if (MESSAGERIE.test(chemin) && verbe !== "get" && citeDemo(JSON.stringify(corps ?? ""))) return { donnees: () => ({}) };
    // Commentaire, dépôt de copie… sur un élément fictif : rien ne doit partir vers EcoleDirecte.
    if (citeDemo(`${chemin} ${JSON.stringify(corps ?? "")}`)) return { refus: "Indisponible en mode démo" };
    const ajout = verbe === "get" && AJOUTS.find(([motif]) => motif.test(chemin))?.[1];
    if (ajout) return { changer: (r) => (r?.data ? { ...r, data: ajout(r.data) } : r) };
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

  // L'accueil demande une seule fois, en s'ouvrant, si l'emploi du temps est actif. Au chargement de la page, il peut
  // s'ouvrir avant que les droits soient complétés : l'encart manquait alors jusqu'à la prochaine ouverture.
  CD.site.composant("accueilEleve", "Emploi du temps sur l'accueil", ({ avant }) => avant("refreshData", (accueil) => {
    accueil.isEDTEnabled = true;
  }));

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
})();
