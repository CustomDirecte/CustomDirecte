/**
 * @fileOverview Emploi du temps au doigt : liste, jour ou semaine. Les jours défilent sur le côté, un par un.
 *
 * Il remplace celui de l'extension (`modules/cours/edt.js`, fait pour l'ordinateur) et demande les cours avec
 * la connexion du site. L'affichage d'EcoleDirecte reste à un bouton.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, planning, appli } = CD;
  const { cahier } = CD.site;
  /** Semaines prêtes de chaque côté du jour regardé. */
  const RAYON = 4;

  // L'extension a déjà déclaré ce module, avec ces réglages et d'autres : les deux dessins les partagent.
  if (!CD.modules().some((m) => m.id === "edt")) {
    CD.module({
      id: "edt",
      groupe: "cours",
      nom: "Emploi du temps repensé",
      mots: "planning cours devoirs semaine jour liste",
      reglages: [
        { nom: "vue", type: "choix", libelle: "Vue", defaut: "jour", choix: { liste: "Liste", jour: "Jour", semaine: "Semaine" } },
        { nom: "couleurs", type: "choix", libelle: "Couleurs des cours", defaut: "site", choix: { site: "Celles du site", palette: "Une par matière", unie: "Couleur principale" }, aide: "Touche un cours pour choisir sa couleur." },
        { nom: "weekend", type: "choix", libelle: "Samedi et dimanche", defaut: "auto", choix: { auto: "S'il y a cours", toujours: "Toujours", jamais: "Jamais" } },
        { nom: "salle", type: "oui", libelle: "Salle", defaut: true },
        { nom: "prof", type: "oui", libelle: "Professeur", defaut: true },
        { nom: "devoirs", type: "oui", libelle: "Devoirs et contrôles", defaut: true },
        { nom: "passes", type: "oui", libelle: "Estomper les cours passés", defaut: true },
        { nom: "choisies", type: "libre", libelle: "Couleurs choisies", defaut: {}, ecran: "couleursCours", valide: (v) => v && typeof v === "object" && Object.values(v).every((c) => /^#[0-9a-f]{6}$/i.test(c)) },
      ],
    });
  }

  const heure = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const format = (d, options) => majuscule(d.toLocaleDateString("fr-FR", options).replace(".", ""));
  const depuisIso = (jour) => new Date(`${jour}T00:00`);
  const veut = (nom) => CD.reglage("edt", nom);
  const vue = () => veut("vue");

  /* ── Données ── */

  /** Cours déjà lus, par élève : `lundi` → cours. */
  const memoire = new Map();

  function creerSource({ type, id }) {
    const cle = `${type}${id}`;
    if (!memoire.has(cle)) memoire.set(cle, new Map());
    const semaines = memoire.get(cle);
    const enCours = new Set();
    let devoirs = null; // { jour: [devoir] }
    let compte = null;
    try { compte = CD.site.service("comptes").currentUser; } catch { /* pas encore chargé */ }
    const droits = compte ? cahier.lireDroits(compte, id) : { cahier: false };

    /** Demande les semaines qui manquent entre deux lundis. `suite()` quand elles arrivent. */
    function charger(debut, fin, suite, echec) {
      const manquantes = [];
      for (let lundi = debut; lundi <= fin; lundi = planning.decaler(lundi, 7)) {
        const c = CD.iso(lundi);
        if (!semaines.has(c) && !enCours.has(c)) manquantes.push(c);
      }
      if (!manquantes.length) return;
      manquantes.forEach((c) => enCours.add(c));
      const dernier = CD.iso(planning.decaler(depuisIso(manquantes.at(-1)), 6));
      const demande = CD.site.service("http").post(`${type}/${id}/emploidutemps`, { dateDebut: manquantes[0], dateFin: dernier, avecTrous: false }, { params: { verbe: "get" } });
      CD.site.attendre(demande).then((reponse) => {
        const cours = (reponse?.data ?? []).map(planning.lireCours).filter((c) => !Number.isNaN(c.debut.getTime()) && !Number.isNaN(c.fin.getTime()));
        for (const c of manquantes) semaines.set(c, []);
        for (const c of cours) semaines.get(CD.iso(planning.lundiDe(c.debut)))?.push(c);
        for (const c of manquantes) enCours.delete(c);
        suite();
      }).catch((erreur) => {
        manquantes.forEach((c) => enCours.delete(c));
        CD.signaler(erreur);
        echec();
      });
    }

    function lireDevoirs(suite) {
      if (type !== "E" || !droits.cahier || devoirs || !veut("devoirs")) return;
      devoirs = {};
      appli.devoirsAVenir(id).then((jours) => { devoirs = jours; suite(); }).catch(CD.signaler);
    }

    return {
      id, droits, charger, lireDevoirs,
      duJour(jour) {
        const semaine = semaines.get(CD.iso(planning.lundiDe(depuisIso(jour)))) ?? [];
        return semaine.filter((c) => (c.long ? CD.iso(c.debut) <= jour && CD.iso(new Date(c.fin - 1)) >= jour : c.jour === jour)).sort((a, b) => a.debut - b.debut);
      },
      connue: (jour) => semaines.has(CD.iso(planning.lundiDe(depuisIso(jour)))),
      tous: () => [...semaines.values()].flat(),
      devoirs: (jour) => devoirs?.[jour] ?? [],
      cocher: async (devoir, jour, fait) => {
        await appli.cocher(id, devoir, jour, fait);
        const d = devoirs?.[jour]?.find((x) => x.idDevoir === devoir);
        if (d) d.effectue = fait;
      },
    };
  }

  /* ── Vue ── */

  function creerVue(hote, contexte) {
    const source = creerSource(contexte);
    let choisi = CD.iso(new Date()); // premier jour visible
    let jours = []; // jours de la bande, "AAAA-MM-JJ"
    let echec = false;
    let minuterie = 0;
    let pose = 0;
    let centre = ""; // jour sur lequel l'écran s'est déjà placé

    const tete = creer("header", { className: "cd-m-edt-tete" });
    const outils = creer("div", { className: "cd-m-edt-outils" });
    const axe = creer("div", { className: "cd-m-axe", attributs: { "aria-hidden": "true" } });
    const bande = creer("div", { className: "cd-m-bande" });
    const cadre = creer("div", { className: "cd-m-cadre" }, axe, bande);
    const revenir = creer("button", { type: "button", className: "cd-m-flottant" }, CD.icone("rotate-ccw", 16), "Aujourd'hui");
    revenir.addEventListener("click", () => aller(CD.iso(new Date()), true));
    const duSite = CD.creerAction("Version d'EcoleDirecte : mois, agendas, PDF", () => { appli.vues.origine("edt"); dispatchEvent(new Event("resize")); }, "btn-sm btn-link cd-m-large");
    hote.append(tete, outils, cadre, duSite, revenir);

    const parEcran = () => (vue() === "semaine" ? 5 : 1);

    function jourAffichable(jour) {
      const d = depuisIso(jour);
      if (d.getDay() % 6) return true;
      const mode = veut("weekend");
      return mode === "toujours" || (mode === "auto" && source.duJour(jour).some((c) => !c.annule));
    }

    /** Le premier jour affiché à partir de `jour`, dans le sens donné. */
    function prochainAffichable(jour, sens = 1) {
      let d = depuisIso(jour);
      for (let i = 0; i < 14 && !jourAffichable(CD.iso(d)); i++) d = planning.decaler(d, sens);
      return CD.iso(d);
    }

    function lireJours() {
      const lundi = planning.decaler(planning.lundiDe(depuisIso(choisi)), -7 * RAYON);
      return Array.from({ length: 7 * (2 * RAYON + 1) }, (_, i) => CD.iso(planning.decaler(lundi, i))).filter(jourAffichable);
    }

    function charger() {
      const lundi = planning.lundiDe(depuisIso(choisi));
      echec = false;
      source.charger(planning.decaler(lundi, -7), planning.decaler(lundi, 14), () => { if (hote.isConnected) dessinerBande(); }, () => { echec = true; dessinerTete(); });
      source.lireDevoirs(() => { if (hote.isConnected) dessinerBande(); });
    }

    /* Cours */

    function lireEtiquettes(c, jour) {
      const siens = veut("devoirs") && c.code ? source.devoirs(jour).filter((d) => d.codeMatiere === c.code) : [];
      const reste = siens.filter((d) => !d.effectue);
      return [
        c.annule && ["annule", "Annulé"],
        !c.annule && c.modifie && ["modifie", "Modifié"],
        !c.annule && siens.length && (siens.some((d) => d.interrogation) ? ["controle", "Contrôle"] : reste.length ? ["devoir", "Devoir"] : ["fait", "Fait"]),
      ].filter(Boolean);
    }

    function carte(c, jour, mode) {
      const maintenant = new Date();
      const etiquettes = lireEtiquettes(c, jour).map(([genre, texte]) => creer("span", { className: `cd-m-etiquette cd-m-${genre}`, textContent: texte }));
      const info = (icone, texte) => (texte ? creer("span", { className: "cd-m-info" }, icone && CD.icone(icone, 14), texte) : null);
      const bouton = creer("button", {
        type: "button",
        className: ["cd-m-cours", c.annule && "cd-annule", veut("passes") && c.fin < maintenant && "cd-passe", c.debut <= maintenant && maintenant < c.fin && !c.annule && "cd-actuel"].filter(Boolean).join(" "),
        ariaLabel: [c.titre, `${heure(c.debut)} à ${heure(c.fin)}`, c.salle, c.prof, c.annule ? "annulé" : ""].filter(Boolean).join(", "),
        attributs: { "data-fin": String(c.fin.getTime()) },
      });
      if (mode === "liste") {
        bouton.append(
          creer("span", { className: "cd-m-cours-haut" }, creer("b", { textContent: c.titre }), info("clock", `${heure(c.debut)} – ${heure(c.fin)}`)),
          ...[etiquettes.length > 0 && creer("span", { className: "cd-m-etiquettes" }, ...etiquettes), veut("salle") && info("map-pin", c.salle), veut("prof") && info("user", c.prof), c.groupe && creer("span", { className: "cd-m-groupe", textContent: c.groupe })].filter(Boolean));
      } else if (mode === "jour") {
        bouton.append(
          creer("span", { className: "cd-m-cours-haut" }, creer("b", { textContent: c.titre }), creer("span", { className: "cd-m-etiquettes" }, ...etiquettes)),
          creer("span", { className: "cd-m-cours-infos" },
            ...[info(null, `${heure(c.debut)} – ${heure(c.fin)}`), veut("salle") && info("map-pin", c.salle), veut("prof") && info("user", c.prof)].filter(Boolean)));
      } else {
        const genre = lireEtiquettes(c, jour).find(([g]) => g === "controle" || g === "devoir")?.[0];
        bouton.append(
          creer("b", { textContent: appli.court(c.titre) }),
          ...[veut("salle") && info(null, c.salle), info(null, heure(c.debut))].filter(Boolean),
          genre ? creer("i", { className: `cd-m-point cd-m-${genre}` }) : "");
      }
      const couleur = CD.couleurCours(c);
      if (couleur) bouton.style.setProperty("--c", couleur);
      bouton.addEventListener("click", () => CD.ouvrirCours(c, source.id, source.droits, (idDevoir, fait) => source.cocher(idDevoir, jour, fait).then(dessinerBande)));
      return bouton;
    }

    /* Bande des jours */

    function contenuListe(jour, duJour) {
      const courts = duJour.filter((c) => !c.long);
      if (!courts.length) return [creer("p", { className: "cd-m-vide", textContent: source.connue(jour) ? "Pas de cours" : "Chargement…" })];
      return planning.deroule(courts).map((e) => {
        if (!e.pause) return carte(e, jour, "liste");
        const midi = e.debut.getHours() <= 13 && e.fin.getHours() >= 12;
        return creer("p", { className: "cd-m-pause" }, creer("span", { textContent: `${midi ? "Pause déjeuner" : "Pause"} ${heure(e.debut)} – ${heure(e.fin)}` }));
      });
    }

    function contenuGrille(jour, duJour, [debut, fin], mode) {
      const colonne = creer("div", { className: "cd-m-colonne" });
      const position = (d) => planning.minutes(d) / 60 - debut;
      for (const { cours: c, couloir, couloirs } of planning.placer(duJour.filter((c) => !c.long))) {
        const bloc = carte(c, jour, mode);
        const duree = (c.fin - c.debut) / 3_600_000;
        for (const [nom, v] of Object.entries({ "--h": position(c.debut), "--d": duree, "--k": couloir, "--n": couloirs })) bloc.style.setProperty(nom, v);
        bloc.classList.toggle("cd-court", duree < 0.9);
        colonne.append(bloc);
      }
      const maintenant = new Date();
      const h = position(maintenant);
      if (jour === CD.iso(maintenant) && h >= 0 && h <= fin - debut) {
        const trait = creer("i", { className: "cd-m-maintenant", attributs: { "aria-hidden": "true" } });
        trait.style.setProperty("--h", h);
        colonne.append(trait);
      }
      return colonne;
    }

    function dessinerBande() {
      clearTimeout(minuterie);
      const mode = vue();
      // La grille garde les mêmes heures d'un jour à l'autre : le trait et les cours restent alignés.
      const heures = planning.bornes(source.tous().filter((c) => !c.long && !c.annule), true);
      cadre.dataset.mode = mode;
      cadre.style.setProperty("--heures", heures[1] - heures[0]);
      axe.replaceChildren(...(mode === "liste" ? [] : Array.from({ length: heures[1] - heures[0] + 1 }, (_, i) => {
        const e = creer("span", { textContent: `${String(heures[0] + i).padStart(2, "0")}` });
        e.style.setProperty("--h", i);
        return e;
      })));
      jours = lireJours();
      bande.dataset.mode = mode;
      const aujourdhui = CD.iso(new Date());
      const pages = jours.map((jour) => {
        const duJour = source.duJour(jour);
        const date = depuisIso(jour);
        const longs = duJour.filter((c) => c.long).map((c) => creer("span", { className: "cd-m-journee", textContent: c.titre }));
        const page = creer("section", { className: `cd-m-jour ${jour === aujourdhui ? "cd-aujourdhui" : ""}`, attributs: { "data-jour": jour, "aria-label": format(date, { weekday: "long", day: "numeric", month: "long" }) } });
        if (mode === "semaine") {
          const reste = source.devoirs(jour).filter((d) => !d.effectue);
          page.append(creer("div", { className: "cd-m-nom" },
            creer("span", { textContent: format(date, { weekday: "short" }) }), creer("b", { textContent: date.getDate() }),
            reste.length && veut("devoirs") ? creer("small", { className: reste.some((d) => d.interrogation) ? "cd-m-controle" : "cd-m-devoir", textContent: reste.length }) : null));
        }
        if (longs.length) page.append(...longs);
        page.append(...(mode === "liste" ? contenuListe(jour, duJour) : [contenuGrille(jour, duJour, heures, mode)]));
        return page;
      });
      bande.replaceChildren(...pages);
      placer(false);
      dessinerTete();
      centrer();
      CD.site.dehors(() => { minuterie = setTimeout(() => { if (hote.isConnected) dessinerBande(); }, 60_000); });
    }

    const largeur = () => bande.clientWidth / parEcran();

    /** Aujourd'hui : amène à l'écran le cours en cours ou le prochain, une fois par jour affiché. */
    function centrer() {
      const aujourdhui = CD.iso(new Date());
      if (choisi !== aujourdhui && !(vue() === "semaine" && jours.slice(jours.indexOf(choisi), jours.indexOf(choisi) + 5).includes(aujourdhui))) { centre = ""; return; }
      const cible = [...bande.querySelectorAll(`[data-jour="${aujourdhui}"] .cd-m-cours:not(.cd-annule)`)].find((e) => Number(e.dataset.fin) > Date.now());
      const cadreDefilant = document.querySelector("#main");
      if (!cible || !cadreDefilant || centre === `${vue()} ${aujourdhui}`) return;
      centre = `${vue()} ${aujourdhui}`;
      requestAnimationFrame(() => {
        const [cours, zone] = [cible.getBoundingClientRect(), cadreDefilant.getBoundingClientRect()];
        if (cours.bottom > zone.bottom - 70 || cours.top < zone.top) cadreDefilant.scrollTop += cours.top - zone.top - zone.height / 3;
      });
    }

    /** Amène le jour choisi au bord gauche. */
    function placer(glisser) {
      const i = Math.max(0, jours.indexOf(choisi) >= 0 ? jours.indexOf(choisi) : jours.findIndex((j) => j > choisi));
      bande.scrollTo({ left: Math.round(i * largeur()), behavior: glisser ? "smooth" : "instant" });
    }

    function aller(jour, glisser = false) {
      const cible = prochainAffichable(vue() === "semaine" ? CD.iso(planning.lundiDe(depuisIso(jour))) : jour, jour < choisi ? -1 : 1);
      const proche = jours.includes(cible) && Math.abs(jours.indexOf(cible) - jours.indexOf(choisi)) < 15;
      choisi = cible;
      charger();
      if (proche) { placer(glisser); dessinerTete(); }
      else { jours = []; dessinerBande(); }
    }

    /** Le doigt a fini de glisser : le jour au bord devient le jour choisi. */
    function surDefilement() {
      clearTimeout(pose);
      pose = setTimeout(() => {
        const i = Math.round(bande.scrollLeft / largeur());
        const jour = jours[i];
        if (!jour || jour === choisi) return;
        choisi = jour;
        charger();
        dessinerTete();
        // Près d'un bord de la bande : on la refait autour de ce jour.
        if (i < 8 || i > jours.length - 8 - parEcran()) dessinerBande();
      }, 90);
    }
    bande.addEventListener("scroll", surDefilement, { passive: true });

    /* En-tête */

    function dessinerTete() {
      const date = depuisIso(choisi);
      const aujourdhui = CD.iso(new Date());
      const pas = vue() === "semaine" ? 7 : 1;
      const deplacer = (sens) => {
        const cible = CD.iso(planning.decaler(date, sens * pas));
        aller(pas === 1 ? prochainAffichable(cible, sens) : cible, true);
      };
      const i = jours.indexOf(choisi);
      const dernier = vue() === "semaine" ? depuisIso(jours[Math.min(jours.length - 1, i + 4)] ?? choisi) : date;
      tete.replaceChildren(
        creer("div", { className: `cd-m-date ${choisi === aujourdhui ? "cd-aujourdhui" : ""}`, attributs: { "aria-live": "polite" } },
          creer("span", { className: "cd-m-numero", textContent: date.getDate() }),
          creer("div", {},
            creer("b", { textContent: vue() === "semaine" ? "Semaine" : format(date, { weekday: "long" }) }),
            creer("span", { textContent: echec ? "Cours indisponibles" : vue() === "semaine" ? `au ${dernier.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) }))),
        CD.creerBoutonIcone("chevron-left", vue() === "semaine" ? "Semaine précédente" : "Jour précédent", () => deplacer(-1)),
        CD.creerBoutonIcone("chevron-right", vue() === "semaine" ? "Semaine suivante" : "Jour suivant", () => deplacer(1)));
      const visibles = jours.slice(i, i + parEcran());
      const ici = vue() === "semaine" ? visibles.includes(aujourdhui) || CD.iso(planning.lundiDe(date)) === CD.iso(planning.lundiDe(new Date())) : choisi === prochainAffichable(aujourdhui);
      revenir.hidden = ici;
    }

    function dessinerOutils() {
      const boutons = [["liste", "list", "Liste"], ["jour", "square", "Jour"], ["semaine", "columns-3", "Semaine"]].map(([mode, icone, nom]) => {
        const bouton = creer("button", { type: "button", ariaPressed: String(vue() === mode) }, CD.icone(icone, 16), nom);
        bouton.addEventListener("click", () => {
          if (vue() === mode) return;
          if (mode === "semaine") choisi = prochainAffichable(CD.iso(planning.lundiDe(depuisIso(choisi))));
          CD.regler("edt", { vue: mode });
        });
        return bouton;
      });
      outils.replaceChildren(
        creer("div", { className: "cd-m-segments", attributs: { role: "group", "aria-label": "Vue" } }, ...boutons),
        CD.creerBoutonIcone("settings-2", "Réglages de l'emploi du temps", () => CD.ouvrirReglages("cours")));
    }

    const surLargeur = () => placer(false);
    addEventListener("resize", surLargeur);
    choisi = prochainAffichable(choisi);

    return {
      dessiner() {
        if (vue() === "semaine") choisi = prochainAffichable(CD.iso(planning.lundiDe(depuisIso(choisi))));
        dessinerOutils();
        charger();
        dessinerBande();
      },
      detruire() {
        clearTimeout(minuterie);
        clearTimeout(pose);
        removeEventListener("resize", surLargeur);
      },
    };
  }

  appli.vues.ajouterPage({ code: "edt", adresse: /\/EmploiDuTemps\/?$/i, creer: creerVue });
})();
