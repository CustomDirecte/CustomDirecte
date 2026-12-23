/**
 * @fileOverview Cahier de textes : lecture par le service du site, avec son cache et ses droits, et page du site.
 */

CD.site.cahier = (() => {
  const ELEVE = "E";
  const oui = (v) => v === true || v === "1" || v === 1;
  const service = () => CD.site.serviceCharge("cahier");

  /** Texte d'un contenu du site (HTML en base64). Rien n'est exécuté ni chargé : on ne garde que le texte. */
  function versTexte(contenu) {
    if (!contenu) return "";
    const octets = Uint8Array.from(atob(contenu), (c) => c.charCodeAt(0));
    const { body } = new DOMParser().parseFromString(new TextDecoder().decode(octets), "text/html");
    body.querySelectorAll("script, style").forEach((e) => e.remove());
    // Un lien caché derrière un texte resterait introuvable : on écrit son adresse.
    body.querySelectorAll("a[href^='http']").forEach((e) => { if (!e.textContent.includes(e.getAttribute("href"))) e.append(` (${e.getAttribute("href")})`); });
    body.querySelectorAll("li").forEach((e) => e.prepend("• "));
    body.querySelectorAll("br, p, div, li, tr, h1, h2, h3, h4").forEach((e) => e.after("\n"));
    return body.textContent.replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  /** Ce qu'il y a dans le cahier de textes ce jour-là : `{ matieres }`. */
  async function lireJour(idEleve, date) {
    const s = await service();
    const recu = await CD.site.attendre(s.cahierDeTextesParDate(idEleve, ELEVE, CD.iso(date)));
    if (recu?.matieres) return recu;
    // Déjà en mémoire : le site ne renvoie rien, on lit sa mémoire.
    return CD.site.lireMaintenant(s.store.selectCahierDeTexte(ELEVE, idEleve, { dateDebut: date, dateFin: date }))?.[0] ?? { matieres: [] };
  }

  /** Devoirs à venir : `{ "AAAA-MM-JJ": [{ idDevoir, codeMatiere, matiere, interrogation, effectue }] }`. */
  async function lireAVenir(idEleve) {
    const s = await service();
    const lire = () => CD.site.lireMaintenant(s.store.selectCahierDeTexteEleveAVenir(ELEVE, idEleve));
    let jours = await CD.site.attendre(s.cahierDeTexte(idEleve, ELEVE)) ?? lire();
    // Le site a déjà lu un jour précis, mais pas encore la liste : on la lui fait demander.
    jours ??= await CD.site.attendre(s.cahierDeTexte(idEleve, ELEVE, true)) ?? lire();
    return jours ?? {};
  }

  /**
   * Ce que le site sait déjà des jours entre deux dates, sans rien lui demander de plus.
   * @returns {Promise<Map<string, { total: number, reste: number, seance: boolean }>>} Par jour "AAAA-MM-JJ".
   */
  async function lireReperes(idEleve, debut, fin) {
    const { store } = await service();
    const reperes = new Map();
    const compter = (jour, devoirs, seance = false) => reperes.set(jour, { total: devoirs.length, reste: devoirs.filter((d) => !oui(d.effectue)).length, seance });
    for (const jour of CD.site.lireMaintenant(store.selectCahierDeTexte(ELEVE, idEleve, { dateDebut: debut, dateFin: fin })) ?? []) {
      const date = typeof jour.date === "string" ? jour.date.slice(0, 10) : CD.iso(jour.date);
      compter(date, jour.matieres.map((m) => m.aFaire).filter(Boolean), jour.matieres.some(aUnContenu));
    }
    // Jours à venir : la liste des devoirs, même pour un jour jamais ouvert.
    for (const [date, devoirs] of Object.entries(CD.site.lireMaintenant(store.selectCahierDeTexteEleveAVenir(ELEVE, idEleve)) ?? {})) {
      if (Array.isArray(devoirs) && date >= CD.iso(debut) && date <= CD.iso(fin)) compter(date, devoirs, reperes.get(date)?.seance);
    }
    return reperes;
  }

  const aUnContenu = (m) => Boolean(m.contenuDeSeance?.contenu || m.contenuDeSeance?.documents?.length);

  /** Coche ou décoche un devoir, comme la case du cahier de textes. */
  const cocher = async (idEleve, idDevoir, jour, fait) => CD.site.attendre((await service()).setDevoirEffectue(idEleve, ELEVE, idDevoir, jour, fait));

  /** Droits de cet élève sur le cahier de textes. Un parent a un réglage par enfant. */
  function lireDroits(compte, idEleve) {
    const enfant = compte?.profile?.eleves?.find((e) => String(e.id) === String(idEleve));
    const module = (enfant ?? compte)?.modules?.find((m) => m.code === "CAHIER_DE_TEXTES");
    return {
      cahier: Boolean(CD.demo || module?.enable),
      seance: Boolean(CD.demo || oui(module?.params?.compteRenduSeance)),
      avance: oui(module?.params?.compteRenduSeancePrevisionnel),
      // Un parent ne coche pas les devoirs de son enfant.
      cocher: Boolean(CD.demo || (module?.enable && compte?.typeCompte === ELEVE)),
    };
  }

  /* ── Page du site ── */

  const QUOI = "Repères du cahier de textes";
  const surPage = [];
  const surJour = [];
  const surSemaine = [];
  const surMois = [];
  const semaines = new Map(); // composant → semaine affichée

  /** Onglets d'une semaine, lus à la demande : ils changent quand l'élève change de jour. */
  const creerSemaine = (composant) => ({
    get idEleve() { return composant.idEntity; },
    get estEleve() { return composant.typeEntity === ELEVE; },
    get jours() { return composant.joursSemaine ?? []; },
    get choisi() { return composant.dateSelected; },
    get boutons() { return (composant.dayButtons?.toArray() ?? []).map((b) => b.nativeElement); },
    get seancesPermises() { return oui(composant.cdtUserService?.cdtEleve?.parametrage?.compteRenduSeance); },
  });

  let mois = null; // mois affiché, au format du site : { weeks: [{ days: [{ date, label, isOtherMonth }] }] }

  const lireCases = () => [...document.querySelectorAll(`${CD.CONTRAT.elements.calendrier} ${CD.CONTRAT.composants.calendrier} table.days tbody tr`)]
    .map((ligne) => [...ligne.querySelectorAll("td[role=gridcell]")]);
  const lireLien = (case_) => case_.querySelector("[bsdatepickerdaydecorator]");

  /** Vrai si ces cases sont bien celles de ce mois : le site a d'autres calendriers, dans des fenêtres. */
  const correspond = (cases, { weeks }) => cases.length > 0 && cases.length === weeks.length && cases.every((ligne, i) => ligne.length === weeks[i].days.length
    && ligne.every((c, j) => (lireLien(c)?.textContent.trim() ?? "") === String(weeks[i].days[j].label ?? "").trim()));

  const annoncerMois = () => surMois.forEach((fn) => fn());

  /**
   * Au survol, le site remplace la case du jour par une neuve, sans redonner le mois.
   * L'observateur passe avant l'affichage : rien ne clignote.
   */
  const casesNeuves = new MutationObserver((changements) => {
    if (changements.some((c) => [...c.addedNodes].some((n) => n.nodeName === "TD"))) annoncerMois();
  });

  if (CD.extensionActive) {
    CD.site.composant("cahier", "Ouverture d'un devoir", ({ apres }) => apres("refreshCdtEleve", (composant) => {
      const page = {
        idEleve: composant.idEntity,
        // Rempli une fois la page prête. Avant, le site reviendrait à la vue « À venir ».
        get prete() { return Boolean(composant.entity); },
        ouvrirJour: (jour) => CD.site.dedans(() => { composant.cdtUserService.visualiserJourDepuisVue(jour); composant.cd.markForCheck(); }),
      };
      surPage.forEach((fn) => fn(page));
    }));

    CD.site.composant("cahierJour", "Ouverture d'un devoir", ({ exiger, apres }) => {
      exiger("setModeActif");
      apres("ngOnChanges", (composant) => {
        const { date, onglets, sideCDT } = composant;
        const ouvrirSeance = () => { if (onglets.length > 1) composant.setModeActif(sideCDT.SEANCE); };
        if (date) surJour.forEach((fn) => fn({ date, ouvrirSeance }));
      });
    });

    // Appelée pour chaque jour, à chaque affichage des onglets : aussi quand un devoir vient d'être coché.
    CD.site.composant("cahierOnglets", QUOI, ({ avant }) => avant("isNow", (composant) => {
      if (!semaines.has(composant)) {
        semaines.set(composant, creerSemaine(composant));
        CD.surRetrait(composant, () => semaines.delete(composant));
      }
      surSemaine.forEach((fn) => fn(semaines.get(composant)));
    }));

    // Le site redonne un mois neuf à chaque clic sur un jour ou une flèche.
    CD.site.composant("calendrier", QUOI, ({ champ }) => champ("calendar", (composant, calendrier) => {
      if (!calendrier?.weeks) return;
      // Une microtâche passe après le dessin du site, mais avant l'affichage.
      CD.site.dehors(() => queueMicrotask(() => {
        const cases = lireCases();
        if (composant.calendar !== calendrier || !correspond(cases, calendrier)) return;
        mois = calendrier;
        casesNeuves.observe(cases[0][0].closest("tbody"), { childList: true, subtree: true });
        annoncerMois();
      }));
    }));
  }

  /** Mois affiché, ou null : `{ mois, jours: [{ date, autreMois, case, ouvrir }] }`. `mois` change avec l'affichage. */
  function lireMois() {
    const cases = lireCases();
    if (!mois || !correspond(cases, mois)) return null;
    return {
      mois,
      jours: mois.weeks.flatMap(({ days }, i) => days.map((jour, j) => ({
        date: jour.date, autreMois: Boolean(jour.isOtherMonth), case: cases[i][j], ouvrir: () => lireLien(cases[i][j])?.click(),
      }))),
    };
  }

  return {
    versTexte, lireJour, lireAVenir, lireReperes, cocher, lireDroits, lireMois,
    /** Ouvre la page « Cahier de textes » de cet élève. */
    ouvrir: (idEleve) => CD.site.aller(`/${ELEVE}/${idEleve}/CahierDeTexte`),
    /** Semaines affichées. */
    semaines: () => [...semaines.values()],
    /** `fn({ idEleve, prete, ouvrirJour(jour) })` à chaque chargement de la page. */
    surPage: (fn) => { surPage.push(fn); },
    /** `fn({ date, ouvrirSeance() })` à chaque jour affiché. */
    surJour: (fn) => { surJour.push(fn); },
    /** `fn(semaine)` à chaque affichage des onglets de la semaine. */
    surSemaine: (fn) => { surSemaine.push(fn); },
    /** `fn()` quand le calendrier affiche des cases neuves : voir `lireMois`. */
    surMois: (fn) => { surMois.push(fn); },
  };
})();
