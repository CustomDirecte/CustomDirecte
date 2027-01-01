/**
 * @fileOverview Accueil et centre de notifications : la journée d'un coup d'œil, et « Quoi de neuf » refait.
 *
 * On réunit la copie faite pour les widgets (cours, devoirs, notes), le fil d'actualité du site et ses
 * post-its et évènements. Rien n'est demandé ailleurs qu'à EcoleDirecte.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, creerAction, planning, appli } = CD;
  const { cahier } = CD.site;
  const { feuille } = appli.vues;

  CD.CONTRAT.services.fil = ["eleveTimeline", "communTimeline"];

  const surOrdinateur = appli.plateforme === "web";
  if (surOrdinateur) {
    CD.module({ id: "accueil-resume", groupe: "confort", nom: "Devoirs et dernières notes sur l'accueil", mots: "accueil résumé tableau de bord prochain cours" });
    CD.module({ id: "quoi-de-neuf", groupe: "confort", nom: "Cloche « Quoi de neuf »", mots: "notifications nouveautés alertes" });
  }

  const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const depuisIso = (jour) => new Date(String(jour).replace(" ", "T").length > 10 ? String(jour).replace(" ", "T") : `${jour}T00:00`);
  const heure = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const AUJOURDHUI = () => CD.iso(new Date());

  /** « Aujourd'hui », « Demain », « Hier », ou le jour. */
  function quand(jour) {
    const d = String(jour).slice(0, 10);
    const maintenant = new Date();
    if (d === AUJOURDHUI()) return "Aujourd'hui";
    if (d === CD.iso(planning.decaler(maintenant, 1))) return "Demain";
    if (d === CD.iso(planning.decaler(maintenant, -1))) return "Hier";
    return majuscule(depuisIso(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }));
  }

  /** Aller à un module du menu. */
  function ouvrir(code) {
    const route = CD.entreesMenu().find((e) => e.code === code)?.route;
    if (route) CD.site.aller(appli.adresseDe(route));
  }
  const aLeModule = (code) => CD.entreesMenu().some((e) => e.code === code && e.route);

  const eleve = () => {
    const { id } = appli.vues.contexte();
    return appli.copie?.eleves.find((e) => e.id === id) ?? appli.copie?.eleves[0] ?? null;
  };

  /* ── Fil du site ── */

  const fils = new Map(); // élève → { nouveautes, postits, evenements, le }
  const suivis = new Set();
  const annoncer = () => { suivis.forEach((fn) => fn()); appli.vues.dessinerHaut(); };

  async function lireFil() {
    const { type, id } = appli.vues.contexte();
    if (type !== "E" || !id) return;
    const connu = fils.get(id);
    if (connu && Date.now() - connu.le < 10 * 60_000) return;
    const fil = connu ?? { nouveautes: [], postits: [], evenements: [] };
    fils.set(id, { ...fil, le: Date.now() });
    try {
      const service = await CD.site.serviceCharge("fil");
      const [nouveautes, commun] = await Promise.all([
        CD.site.attendre(service.eleveTimeline(Number(id), false)).catch(() => null),
        CD.site.attendre(service.communTimeline("E", Number(id), false)).catch(() => null),
      ]);
      fils.set(id, {
        le: Date.now(),
        nouveautes: Array.isArray(nouveautes) ? nouveautes : fil.nouveautes,
        postits: commun?.postits ?? fil.postits,
        evenements: commun?.evenements ?? fil.evenements,
      });
      annoncer();
    } catch (erreur) {
      CD.signaler(erreur);
    }
  }

  const fil = () => fils.get(appli.vues.contexte().id) ?? { nouveautes: [], postits: [], evenements: [] };

  /* ── Notifications ── */

  const TYPES = {
    Note: ["notes", "NOTES", "chart-column"],
    VieScolaire: ["vie", "VIE_SCOLAIRE", "school"],
    Messagerie: ["messages", "MESSAGERIE", "mail"],
    Document: ["documents", "DOCUMENTS", "book-text"],
    DocumentFamille: ["documents", "DOCUMENTS", "book-text"],
    ReunionPP: ["vie", null, "user"],
    ReunionPPFamille: ["vie", null, "user"],
    Actualite: ["autres", null, "info"],
  };
  const FILTRES = { tout: "Tout", cours: "Cours", devoirs: "Devoirs", notes: "Notes", messages: "Messages", vie: "Vie scolaire", documents: "Documents" };

  /** Tout ce qui mérite d'être signalé : d'abord ce qui arrive, puis ce qui vient de se passer. */
  function notifications() {
    const liste = [];
    const e = eleve();
    const maintenant = new Date();
    const limite = CD.iso(planning.decaler(maintenant, 7));
    const demain = CD.iso(planning.decaler(maintenant, 1));

    for (const c of e?.cours ?? []) {
      const jour = c.debut.slice(0, 10);
      if (!(c.annule || c.modifie) || depuisIso(c.fin) < maintenant || jour > limite) continue;
      liste.push({ id: `cours|${c.id}|${c.debut}|${c.annule}`, genre: "cours", icone: "calendar-days", avenir: true, date: c.debut, titre: `${c.annule ? "Cours annulé" : "Cours modifié"} : ${c.court ?? c.titre}`, texte: `${quand(jour)} à ${heure(depuisIso(c.debut))}`, aller: "EDT" });
    }
    const aFaire = (e?.devoirs ?? []).filter((d) => !d.fait && d.jour >= AUJOURDHUI());
    for (const d of aFaire.filter((d) => d.interro && d.jour <= limite)) {
      liste.push({ id: `controle|${d.id}`, genre: "devoirs", icone: "circle-alert", avenir: true, urgent: d.jour <= demain, date: d.jour, titre: `Contrôle : ${d.matiere}`, texte: quand(d.jour), aller: "CAHIER_DE_TEXTES" });
    }
    const pourDemain = aFaire.filter((d) => !d.interro && d.jour === demain);
    if (pourDemain.length) {
      liste.push({ id: `demain|${pourDemain.map((d) => d.id).join()}`, genre: "devoirs", icone: "book-text", avenir: true, date: demain, titre: `Pour demain : ${pluriel(pourDemain.length, "devoir")}`, texte: pourDemain.map((d) => d.court ?? d.matiere).join(", "), aller: "CAHIER_DE_TEXTES" });
    }
    if (e?.messages) {
      liste.push({ id: `messages|${e.messages}`, genre: "messages", icone: "mail", avenir: true, date: AUJOURDHUI(), titre: pluriel(e.messages, "message non lu").replace("message non lus", "messages non lus"), texte: "Messagerie", aller: "MESSAGERIE" });
    }
    liste.sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const passe = fil().nouveautes.map((n) => {
      const [genre, code, icone] = TYPES[n.typeElement] ?? ["autres", null, "info"];
      return { id: `fil|${n.typeElement}|${n.idElement}|${n.date}`, genre, icone, date: n.date, titre: n.titre, texte: [n.soustitre, n.contenu].filter(Boolean).join(" · "), aller: code };
    }).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return [...liste, ...passe];
  }

  const lireVus = () => new Set(CD.lireMemoire("customdirecte.vus", []));
  const nonVus = () => { const vus = lireVus(); return notifications().filter((n) => !vus.has(n.id)).length; };

  function ligneNotification(n, vus, fermer) {
    const element = creer(n.aller && aLeModule(n.aller) ? "button" : "div", { className: `cd-m-notif cd-g-${n.genre} ${vus.has(n.id) ? "" : "cd-m-neuve"} ${n.urgent ? "cd-m-urgente" : ""}` },
      creer("span", { className: "cd-m-notif-icone" }, CD.icone(n.icone, 18)),
      creer("span", { className: "cd-m-notif-texte" }, creer("b", { textContent: n.titre ?? "" }), n.texte ? creer("small", { textContent: n.texte }) : null),
      n.avenir ? null : creer("time", { textContent: quand(n.date) }));
    if (element.tagName === "BUTTON") {
      element.type = "button";
      element.addEventListener("click", () => { fermer(); ouvrir(n.aller); });
    }
    return element;
  }

  function ouvrirCentre() {
    let filtre = "tout";
    let redessin = null;
    const vus = lireVus();
    feuille({
      titre: "Quoi de neuf ?",
      classe: appli.estTelephone() ? "cd-m-centre" : "cd-m-centre cd-m-cote",
      remplir(corps, fermer) {
        const dessiner = () => {
          const toutes = notifications();
          const genres = new Set(toutes.map((n) => n.genre));
          const pastilles = Object.entries(FILTRES).filter(([cle]) => cle === "tout" || genres.has(cle)).map(([cle, texte]) => {
            const bouton = creer("button", { type: "button", className: "cd-m-pastille", textContent: texte, ariaPressed: String(cle === filtre) });
            bouton.addEventListener("click", () => { filtre = cle; dessiner(); });
            return bouton;
          });
          const visibles = toutes.filter((n) => filtre === "tout" || n.genre === filtre);
          const groupe = (titre, liste) => (liste.length ? [creer("h3", { textContent: titre }), ...liste.map((n) => ligneNotification(n, vus, fermer))] : []);
          corps.replaceChildren(
            creer("div", { className: "cd-m-rangee" }, ...pastilles),
            ...groupe("À venir", visibles.filter((n) => n.avenir)),
            ...groupe("Nouveautés", visibles.filter((n) => !n.avenir)),
            ...(visibles.length ? [] : [creer("p", { className: "cd-m-vide", textContent: "Rien de neuf." })]));
        };
        dessiner();
        suivis.add(dessiner);
        redessin = dessiner;
      },
      surFermeture() {
        suivis.delete(redessin);
        CD.ecrireMemoire("customdirecte.vus", notifications().map((n) => n.id).slice(0, 200));
        appli.vues.dessinerHaut();
      },
    });
  }

  /**
   * Sur ordinateur, un seul centre de notifications : notre cloche remplace celle du site et sa colonne. Seulement
   * pour un compte élève : les autres n'y trouveraient pas toutes leurs nouveautés.
   */
  function clocheSurOrdinateur() {
    let compte = null;
    try { compte = CD.site.service("comptes").currentUser; } catch { /* pas encore chargé */ }
    const oui = CD.actif("quoi-de-neuf") && compte?.typeCompte === "E";
    document.documentElement.toggleAttribute("data-cd-cloche", oui);
    return oui;
  }

  appli.vues.ajouterBoutonHaut({
    id: "notifs",
    visible: () => !surOrdinateur || (appli.estTelephone() ? CD.actif("quoi-de-neuf") : clocheSurOrdinateur()),
    creer() {
      const bouton = creer("button", { type: "button", className: "cd-m-cloche" }, CD.icone("bell", 21), creer("i"));
      bouton.addEventListener("click", ouvrirCentre);
      return bouton;
    },
    actualiser(bouton) {
      const n = nonVus();
      const badge = bouton.querySelector("i");
      const texte = n > 9 ? "9+" : n ? String(n) : "";
      if (badge.textContent !== texte) badge.textContent = texte;
      badge.hidden = !n;
      const nom = n ? `Quoi de neuf, ${pluriel(n, "nouveauté")}` : "Quoi de neuf";
      if (bouton.ariaLabel !== nom) bouton.ariaLabel = nom;
    },
  });

  /* ── Accueil ── */

  const carte = (titre, lien, ...contenu) => creer("section", { className: "cd-m-carte" },
    creer("header", {}, creer("h2", { textContent: titre }), lien ?? null), ...contenu);

  const voir = (texte, action) => {
    const bouton = creer("button", { type: "button", className: "cd-m-voir" }, texte, CD.icone("chevron-right", 15));
    bouton.addEventListener("click", action);
    return bouton;
  };

  function teinter(element, couleur) {
    if (couleur) element.style.setProperty("--c", couleur);
    return element;
  }

  function carteCours(e) {
    const maintenant = new Date();
    const suite = (e?.cours ?? []).filter((c) => !c.annule && depuisIso(c.fin) > maintenant);
    if (!suite.length) return null;
    const jour = suite[0].debut.slice(0, 10);
    const duJour = (e.cours ?? []).filter((c) => c.debut.slice(0, 10) === jour);
    const premier = suite[0];
    const debut = depuisIso(premier.debut);
    const enCours = debut <= maintenant;
    const minutes = Math.round((debut - maintenant) / 60_000);
    const moment = enCours ? `En cours jusqu'à ${heure(depuisIso(premier.fin))}` : minutes < 60 ? `Dans ${minutes} min` : `${quand(jour)} à ${heure(debut)}`;
    const vedette = teinter(creer("button", { type: "button", className: "cd-m-vedette" },
      creer("small", { textContent: moment }),
      creer("b", { textContent: premier.titre }),
      creer("span", { textContent: [premier.salle, premier.prof].filter(Boolean).join(" · ") })), premier.couleur);
    if (enCours) {
      const jauge = creer("i", { className: "cd-m-jauge" });
      jauge.style.setProperty("--p", `${Math.min(100, Math.round((maintenant - debut) / (depuisIso(premier.fin) - debut) * 100))}%`);
      vedette.append(jauge);
    }
    vedette.addEventListener("click", () => ouvrir("EDT"));
    const lignes = duJour.map((c) => {
      const ligne = teinter(creer("li", { className: [c.annule && "cd-annule", depuisIso(c.fin) <= maintenant && "cd-passe", c === premier && "cd-actuel"].filter(Boolean).join(" ") },
        creer("time", { textContent: heure(depuisIso(c.debut)) }), creer("b", { textContent: c.court ?? c.titre }), creer("span", { textContent: c.salle })), c.couleur);
      return ligne;
    });
    return carte(quand(jour) === "Aujourd'hui" ? "Ma journée" : "Prochaine journée", voir("Tout voir", () => ouvrir("EDT")), vedette,
      creer("ul", { className: "cd-m-journee-liste" }, ...lignes));
  }

  function carteDevoirs(e, dessiner) {
    const aFaire = (e?.devoirs ?? []).filter((d) => !d.fait && d.jour >= AUJOURDHUI());
    if (!e?.devoirs || !aLeModule("CAHIER_DE_TEXTES")) return null;
    const lignes = aFaire.slice(0, 4).map((d) => {
      const rond = creer("button", { type: "button", className: "cd-m-rond", ariaPressed: "false", ariaLabel: `${d.matiere} : fait`, disabled: !e.cochable }, CD.icone("check", 16));
      rond.addEventListener("click", async () => {
        rond.disabled = true;
        rond.ariaPressed = "true";
        try {
          await appli.cocher(Number(e.id), Number(d.id), d.jour, true);
          d.fait = true;
          dessiner();
        } catch (erreur) {
          CD.signaler(erreur);
          rond.ariaPressed = "false";
          rond.disabled = false;
        }
      });
      const texte = creer("button", { type: "button", className: "cd-m-ligne-texte" },
        creer("b", { textContent: d.matiere }),
        creer("small", { textContent: `${quand(d.jour)}${d.interro ? " · Contrôle" : ""}` }));
      texte.addEventListener("click", () => ouvrir("CAHIER_DE_TEXTES"));
      return creer("li", { className: d.interro ? "cd-m-controle" : "" }, rond, texte);
    });
    return carte(aFaire.length ? `À faire (${aFaire.length})` : "À faire", voir("Tout voir", () => ouvrir("CAHIER_DE_TEXTES")),
      lignes.length ? creer("ul", { className: "cd-m-faire" }, ...lignes) : creer("p", { className: "cd-m-vide", textContent: "Tout est fait." }));
  }

  function carteNotes(e) {
    const notes = [...(e?.notes ?? [])].filter((n) => /\d/.test(n.valeur)).sort((a, b) => b.saisie.localeCompare(a.saisie)).slice(0, 4);
    if (!notes.length) return null;
    return carte("Dernières notes", voir("Tout voir", () => ouvrir("NOTES")), creer("div", { className: "cd-m-dernieres" }, ...notes.map((n) => {
      const bouton = creer("button", { type: "button" },
        creer("b", { textContent: n.valeur }), creer("small", { textContent: `/${n.sur}` }), creer("span", { textContent: n.court ?? n.matiere }));
      bouton.addEventListener("click", () => ouvrir("NOTES"));
      return bouton;
    })));
  }

  const texteDe = (base64) => { try { return cahier.versTexte(base64); } catch { return ""; } };

  function carteAgenda() {
    const { postits, evenements } = fil();
    const aujourdhui = AUJOURDHUI();
    const avenir = evenements.filter((e) => (e.dateFin || e.dateDebut || "") >= aujourdhui).sort((a, b) => String(a.dateDebut).localeCompare(String(b.dateDebut))).slice(0, 4);
    const cartes = [];
    if (postits.length) {
      cartes.push(carte("Post-its", null, creer("div", { className: "cd-m-postits" }, ...postits.slice(0, 4).map((p) => creer("article", {},
        creer("p", { textContent: texteDe(p.contenu) }), creer("small", { textContent: p.auteur?.name ?? (typeof p.auteur === "string" ? p.auteur : "") }))))));
    }
    if (avenir.length) {
      cartes.push(carte("Évènements", null, creer("ul", { className: "cd-m-evenements" }, ...avenir.map((e) => creer("li", {},
        creer("time", { textContent: quand(e.dateDebut) }),
        creer("span", {}, creer("b", { textContent: e.libelle || e.titreEvenement || "Évènement" }),
          e.heureDebut ? creer("small", { textContent: e.heureDebut.slice(0, 5) }) : null))))));
    }
    return cartes;
  }

  function carteNouveautes(dessiner) {
    const recentes = notifications().filter((n) => !n.avenir).slice(0, 3);
    if (!recentes.length) return null;
    const vus = lireVus();
    return carte("Quoi de neuf ?", voir("Tout voir", ouvrirCentre), ...recentes.map((n) => ligneNotification(n, vus, dessiner)));
  }

  function raccourcis(e) {
    const ICONES = { MESSAGERIE: "mail", VIE_SCOLAIRE: "school", CLOUD: "archive", DOCUMENTS: "book-text", VIE_DE_LA_CLASSE: "user", QCM: "circle-check", MANUELS_SCOLAIRES: "graduation-cap", CLOUDET: "presentation" };
    const boutons = CD.entreesMenu().filter((m) => m.route && ICONES[m.code]).slice(0, 8).map((m) => {
      const badge = m.code === "MESSAGERIE" ? e?.messages ?? m.badge : m.badge;
      const bouton = creer("button", { type: "button" }, creer("span", {}, CD.icone(ICONES[m.code], 21), badge ? creer("i", { textContent: badge > 9 ? "9+" : badge }) : null), m.titre);
      bouton.addEventListener("click", () => ouvrir(m.code));
      return bouton;
    });
    return boutons.length ? creer("nav", { className: "cd-m-raccourcis", attributs: { "aria-label": "Raccourcis" } }, ...boutons) : null;
  }

  /* ── Sur un grand écran ── */

  /** Quand la journée est finie, la carte du site est vide : on annonce le cours suivant. */
  function carteProchain(e) {
    const maintenant = new Date();
    const suivant = (e?.cours ?? []).find((c) => !c.annule && depuisIso(c.fin) > maintenant);
    if (!suivant || suivant.debut.slice(0, 10) === AUJOURDHUI()) return null;
    const bouton = teinter(creer("button", { type: "button", className: "cd-m-vedette" },
      creer("small", { textContent: `Prochain cours · ${quand(suivant.debut)} à ${heure(depuisIso(suivant.debut))}` }),
      creer("b", { textContent: suivant.titre }),
      creer("span", { textContent: [suivant.salle, suivant.prof].filter(Boolean).join(" · ") })), suivant.couleur);
    bouton.addEventListener("click", () => ouvrir("EDT"));
    return bouton;
  }

  /**
   * Nos blocs prennent place en tête des colonnes de l'accueil du site, sans répéter ce qu'il montre déjà
   * (emploi du temps, informations, agenda, nouveautés).
   */
  function colonnes() {
    const gauche = creer("div", { className: "cd-accueil" });
    const droite = creer("div", { className: "cd-accueil" });
    const enCarte = (element) => {
      if (element.classList.contains("cd-m-carte")) element.classList.add("card", "card-accueil");
      return element;
    };
    function placer() {
      const site = document.querySelector("#main .accueileleve");
      if (!site) return;
      const a = site.querySelector(".row > .d-flex.flex-column:not(.blocs-colonne)");
      const b = site.querySelector(".row > .blocs-colonne");
      // Une seule colonne (ou aucune, le site n'ayant rien à montrer) : tout va dans celle qui reste.
      const repli = site.firstElementChild;
      for (const [bloc, colonne] of [[gauche, a ?? b], [droite, b ?? a]]) {
        const cible = colonne ?? repli;
        if (!cible || (bloc.parentElement === cible && bloc.isConnected)) continue;
        if (bloc === droite && cible === gauche.parentElement) gauche.after(bloc);
        else cible.prepend(bloc);
      }
    }
    return {
      placer,
      remplir(e, dessiner) {
        gauche.replaceChildren(...[e && carteDevoirs(e, dessiner)].filter(Boolean).map(enCarte));
        droite.replaceChildren(...[e && carteProchain(e), e && carteNotes(e)].filter(Boolean).map(enCarte));
        placer();
      },
      detruire() { gauche.remove(); droite.remove(); },
    };
  }

  function creerVue(hote, contexte, telephone) {
    let minuterie = 0;
    const ordinateur = telephone ? null : colonnes();
    const dessiner = () => {
      clearTimeout(minuterie);
      lireFil();
      const e = eleve();
      if (ordinateur) {
        ordinateur.remplir(e, dessiner);
        CD.site.dehors(() => { minuterie = setTimeout(() => { if (hote.isConnected) dessiner(); }, 60_000); });
        return;
      }
      const maintenant = new Date();
      let prenom = e?.prenom ?? "";
      try { prenom ||= CD.site.service("comptes").currentUser?.prenom ?? ""; } catch { /* pas encore chargé */ }
      const aSigner = document.querySelector("ed-recap-signatures-manquantes")?.textContent.trim();
      const signature = creer("button", { type: "button", className: "cd-m-alerte" }, CD.icone("circle-alert", 18), "Des documents attendent ta signature");
      signature.addEventListener("click", () => appli.vues.origine("accueil"));
      hote.replaceChildren(...[
        creer("header", { className: "cd-m-bonjour" },
          creer("h2", { textContent: prenom ? `Bonjour ${prenom}` : "Bonjour" }),
          creer("p", { textContent: majuscule(maintenant.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })) })),
        aSigner ? signature : null,
        ...(e ? [carteCours(e), carteDevoirs(e, dessiner), carteNotes(e)] : [creer("p", { className: "cd-m-vide", textContent: "Chargement…" })]),
        raccourcis(e),
        carteNouveautes(dessiner),
        ...carteAgenda(),
        creerAction("Accueil d'EcoleDirecte", () => appli.vues.origine("accueil"), "btn-sm btn-link cd-m-large"),
      ].filter(Boolean));
      CD.site.dehors(() => { minuterie = setTimeout(() => { if (hote.isConnected) dessiner(); }, 60_000); });
    };
    suivis.add(dessiner);
    return {
      dessiner,
      placer: () => ordinateur?.placer(),
      detruire() { clearTimeout(minuterie); suivis.delete(dessiner); ordinateur?.detruire(); },
    };
  }

  appli.surCopie(() => annoncer());
  appli.vues.ajouterPage({ code: "accueil", adresse: /^\/(accueil|eleve|e\/\d+(\/accueil)?|eleves\/\d+(\/accueil)?)?\/?$/i, bureau: () => surOrdinateur && CD.actif("accueil-resume"), creer: creerVue });
})();
