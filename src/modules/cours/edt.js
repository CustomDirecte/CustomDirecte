/**
 * @fileOverview Emploi du temps repensé : semaine, liste ou jour, avec les devoirs sur les cours.
 *
 * Le planning du site reste en place, caché : c'est lui qui charge les cours, avec son cache et ses agendas.
 * On reçoit les mêmes données que lui (`updateScheduler`) et on les dessine autrement.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, planning } = CD;
  const { cahier } = CD.site;
  const ETROIT = matchMedia("(max-width: 760px)");

  const enSemaine = () => CD.reglage("edt", "vue") === "semaine";
  CD.module({
    id: "edt",
    groupe: "cours",
    nom: "Emploi du temps repensé",
    description: "Un planning plus lisible, avec tes devoirs directement sur les cours. L'affichage d'EcoleDirecte reste à un clic.",
    reglages: [
      { nom: "vue", type: "choix", libelle: "Vue", defaut: "semaine", choix: { semaine: "Semaine", liste: "Liste", jour: "Jour" }, aide: "Sur téléphone, la semaine s'affiche jour par jour." },
      { nom: "densite", type: "choix", libelle: "Hauteur des cours", attribut: true, defaut: "complet", choix: { compact: "Compacte", complet: "Confortable" } },
      { nom: "carte", type: "choix", libelle: "Style des cours", attribut: true, defaut: "teinte", choix: { teinte: "Teinté", plein: "Plein", contour: "Contour" } },
      { nom: "couleurs", type: "choix", libelle: "Couleurs des cours", defaut: "site", choix: { site: "Celles du site", palette: "Une par matière", unie: "Couleur principale" }, aide: "Clique sur un cours pour choisir sa couleur." },
      { nom: "heures", type: "choix", libelle: "Heures affichées", defaut: "auto", choix: { auto: "Selon tes cours", journee: "8 h à 18 h au moins" }, si: enSemaine },
      { nom: "weekend", type: "choix", libelle: "Samedi et dimanche", defaut: "auto", choix: { auto: "S'il y a cours", toujours: "Toujours", jamais: "Jamais" } },
      { nom: "salle", type: "oui", libelle: "Salle", defaut: true },
      { nom: "prof", type: "oui", libelle: "Professeur", defaut: true },
      { nom: "horaire", type: "oui", libelle: "Horaires sur les cours", defaut: true },
      { nom: "devoirs", type: "oui", libelle: "Devoirs et contrôles", defaut: true },
      { nom: "suivant", type: "oui", libelle: "Cours actuel et prochain cours", defaut: true },
      { nom: "passes", type: "oui", libelle: "Estomper les cours passés", defaut: true, attribut: true },
      { nom: "agendas", type: "oui", libelle: "Colonne « Mes agendas »", defaut: false, attribut: true, aide: "Pour choisir quels agendas apparaissent dans le planning." },
      { nom: "choisies", type: "libre", libelle: "Couleurs choisies", defaut: {}, ecran: "couleursCours", valide: (v) => v && typeof v === "object" && Object.values(v).every((c) => /^#[0-9a-f]{6}$/i.test(c)) },
    ],
    changer: () => vues.forEach((v) => v.dessiner()),
  });

  const vues = new Set();

  /* ── Textes ── */

  const heure = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const nomJour = (d, long = true) => majuscule(d.toLocaleDateString("fr-FR", { weekday: long ? "long" : "short" }).replace(".", ""));
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  function titrePeriode(debut, fin) {
    const moisFin = fin.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    if (CD.iso(debut) === CD.iso(fin)) return majuscule(debut.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    const memeMois = debut.getMonth() === fin.getMonth();
    return `${debut.getDate()}${memeMois ? "" : ` ${debut.toLocaleDateString("fr-FR", { month: "long" })}`} – ${fin.getDate()} ${moisFin}`;
  }

  /* ── Vue ── */

  /** Planning affiché, à la place de `site`, celui d'EcoleDirecte (voir api/emploi-du-temps.js). */
  function creerVue(site) {
    const hote = site.cadre;
    const racine = creer("div", { className: "cd-edt" });
    let cours = [];
    let choisi = new Date(); // jour de la vue Jour ; donne aussi la semaine
    let devoirs = null; // { jour: [...] }, une fois lus
    let demandes = false; // la liste des devoirs n'est demandée qu'une fois
    let charge = true;
    let origine = false; // affichage d'EcoleDirecte demandé par l'élève
    let message = "";
    let minuterie = 0;

    const vue = () => (ETROIT.matches && enSemaine() ? "jour" : CD.reglage("edt", "vue"));
    const veut = (nom) => CD.reglage("edt", nom);

    /* Données */

    /** Aligne le planning du site sur la semaine voulue. Il charge les cours s'il ne les a pas. */
    function aligner() {
      const lundi = planning.lundiDe(choisi);
      const { semaine } = site;
      if (semaine && CD.iso(planning.lundiDe(semaine)) === CD.iso(lundi)) return;
      charge = true;
      site.ouvrirSemaine(lundi);
    }

    function aller(date) {
      choisi = date;
      aligner();
      dessiner();
    }

    async function lireDevoirs() {
      if (demandes || !veut("devoirs") || !site.droits.cahier) return;
      demandes = true;
      try {
        devoirs = await cahier.lireAVenir(site.idEleve);
        dessiner();
      } catch (erreur) {
        CD.signaler(erreur); // le planning reste utilisable sans les devoirs
      }
    }

    const devoirsDuJour = (jour) => (veut("devoirs") ? devoirs?.[jour] ?? [] : []);
    /** Les devoirs vont sur le premier cours non annulé de la matière ce jour-là. */
    function devoirsDe(c, duJour) {
      const premier = duJour.find((x) => x.code === c.code && !x.annule);
      return c.code && premier === c ? devoirsDuJour(c.jour).filter((d) => d.codeMatiere === c.code) : [];
    }

    /** Enregistre un devoir coché, ici ou dans la fiche d'un cours. Échoue si le site le refuse. */
    async function enregistrerDevoir(idDevoir, jour, fait) {
      const devoir = devoirs?.[jour]?.find((d) => d.idDevoir === idDevoir); // absent si le jour est passé
      const marquer = (valeur) => { if (devoir) { devoir.effectue = valeur; dessiner(); } };
      message = "";
      marquer(fait);
      try {
        await cahier.cocher(site.idEleve, idDevoir, jour, fait);
      } catch (erreur) {
        marquer(!fait);
        throw erreur;
      }
    }

    const cocher = (devoir, jour, fait) => enregistrerDevoir(devoir.idDevoir, jour, fait).catch((erreur) => {
      CD.signaler(erreur);
      message = "EcoleDirecte n'a pas enregistré ce devoir. Réessaie plus tard.";
      dessiner();
    });

    /* Morceaux */

    function ouvrir(c) {
      if (CD.actif("detailCours") && c.code) CD.ouvrirCours(c, site.idEleve, site.droits, (id, fait) => enregistrerDevoir(id, c.jour, fait));
      else site.ouvrirCours(c.id);
    }

    function creerCarte(c, duJour, maintenant) {
      const siens = devoirsDe(c, duJour);
      const controle = siens.some((d) => d.interrogation);
      const faits = siens.length > 0 && siens.every((d) => d.effectue);
      const passee = veut("devoirs") && !siens.length && c.devoir; // semaine passée : le site dit seulement qu'il y en avait
      const etat = c.annule ? "Annulé" : c.modifie ? "Modifié" : "";
      const texteDevoir = controle ? "Contrôle" : siens.length > 1 ? `${siens.length} devoirs` : "Devoir";
      const carte = creer("button", {
        type: "button",
        className: ["cd-carte", c.annule && "cd-annule", c.fin < maintenant && "cd-passe", c.debut <= maintenant && maintenant < c.fin && !c.annule && "cd-actuel"].filter(Boolean).join(" "),
        title: [`${c.titre}, ${heure(c.debut)} à ${heure(c.fin)}`, [c.salle, c.prof].filter(Boolean).join(", "), c.groupe, etat, (siens.length || passee) && !c.annule && (faits ? `${texteDevoir} fait` : texteDevoir)].filter(Boolean).join("\n"),
      },
        creer("span", { className: "cd-carte-haut" },
          veut("horaire") && creer("span", { className: "cd-heure", textContent: `${heure(c.debut)} – ${heure(c.fin)}` }),
          (siens.length || passee) && !c.annule
            ? creer("span", { className: `cd-puce ${controle ? "cd-puce-controle" : "cd-puce-devoir"} ${faits ? "cd-puce-faite" : ""}` }, CD.icone(faits ? "check" : controle ? "circle-alert" : "book-text", 13), faits ? `${texteDevoir} fait` : texteDevoir)
            : null,
          etat && creer("span", { className: `cd-puce ${c.annule ? "cd-puce-annule" : "cd-puce-modifie"}`, textContent: etat })),
        creer("span", { className: "cd-carte-titre", textContent: c.titre }),
        creer("span", { className: "cd-carte-lieux" },
          veut("salle") && c.salle ? creer("span", { className: "cd-carte-info" }, CD.icone("map-pin", 13), c.salle) : null,
          veut("prof") && c.prof ? creer("span", { className: "cd-carte-info cd-carte-prof" }, CD.icone("user", 13), c.prof) : null));
      const couleur = CD.couleurCours(c);
      if (couleur) {
        carte.style.setProperty("--c", couleur);
        carte.style.setProperty("--c-encre", CD.couleur.encre(couleur));
      }
      carte.addEventListener("click", () => ouvrir(c));
      return carte;
    }

    const cartesLongues = (duJour) => duJour.filter((c) => c.long).map((c) => {
      const bouton = creer("button", { type: "button", className: "cd-journee", textContent: c.titre });
      bouton.addEventListener("click", () => ouvrir(c));
      return bouton;
    });

    function creerBilanDevoirs(jour) {
      const liste = devoirsDuJour(jour);
      if (!liste.length) return null;
      const controles = liste.filter((d) => d.interrogation).length;
      const reste = liste.filter((d) => !d.effectue && !d.interrogation).length;
      const texte = [controles && pluriel(controles, "contrôle"), reste && pluriel(reste, "devoir")].filter(Boolean).join(", ") || "Tout est fait";
      const bouton = creer("button", { type: "button", className: `cd-bilan ${controles ? "cd-bilan-controle" : reste ? "" : "cd-bilan-fait"}`, textContent: texte, title: "Voir les devoirs de ce jour" });
      bouton.addEventListener("click", () => { CD.regler("edt", { vue: "jour" }); aller(new Date(`${jour}T00:00`)); });
      return bouton;
    }

    const enteteJour = (date) => creer("div", { className: `cd-jour-nom ${CD.iso(date) === CD.iso(new Date()) ? "cd-aujourdhui" : ""}` },
      creer("span", { textContent: nomJour(date) }), creer("b", { textContent: date.getDate() }), creerBilanDevoirs(CD.iso(date)));

    function dessinerSemaine(jours, parJour, maintenant) {
      const visibles = jours.flatMap((j) => parJour(j)).filter((c) => !c.long);
      const [debut, fin] = planning.bornes(visibles, veut("heures") === "journee");
      const position = (d) => (planning.minutes(d) / 60 - debut);
      const grille = creer("div", { className: "cd-semaine" });
      grille.style.setProperty("--jours", jours.length);
      grille.style.setProperty("--heures", fin - debut);
      grille.append(creer("div", { className: "cd-coin" }), ...jours.map((j) => creer("div", { className: "cd-tete" }, enteteJour(j), ...cartesLongues(parJour(j)))));
      grille.append(creer("div", { className: "cd-echelle", attributs: { "aria-hidden": "true" } },
        ...Array.from({ length: fin - debut + 1 }, (_, i) => { const e = creer("span", { textContent: `${debut + i} h` }); e.style.setProperty("--h", i); return e; })));
      for (const j of jours) {
        const duJour = parJour(j).filter((c) => !c.long);
        const colonne = creer("div", { className: `cd-colonne-jour ${CD.iso(j) === CD.iso(maintenant) ? "cd-aujourdhui" : ""}`, attributs: { role: "group", "aria-label": nomJour(j) } });
        for (const { cours: c, couloir, couloirs } of planning.placer(duJour)) {
          const carte = creerCarte(c, duJour, maintenant);
          const duree = (c.fin - c.debut) / 3_600_000;
          const proprietes = { "--h": position(c.debut), "--d": duree, "--couloir": couloir, "--couloirs": couloirs };
          for (const [nom, v] of Object.entries(proprietes)) carte.style.setProperty(nom, v);
          carte.classList.toggle("cd-court", duree < 0.9);
          colonne.append(carte);
        }
        const h = position(maintenant);
        if (CD.iso(j) === CD.iso(maintenant) && h >= 0 && h <= fin - debut) {
          const trait = creer("i", { className: "cd-maintenant", attributs: { "aria-hidden": "true" } });
          trait.style.setProperty("--h", h);
          colonne.append(trait);
        }
        grille.append(colonne);
      }
      return creer("div", { className: "cd-defile" }, grille);
    }

    function derouler(duJour, maintenant) {
      const courts = duJour.filter((c) => !c.long);
      const suite = planning.deroule(courts);
      if (!suite.length) return [creer("p", { className: "cd-libre", textContent: "Pas de cours" })];
      return suite.map((e) => (e.pause
        ? creer("p", { className: "cd-pause", textContent: `Pause de ${heure(e.debut)} à ${heure(e.fin)}` })
        : creerCarte(e, courts, maintenant)));
    }

    function dessinerListe(jours, parJour, maintenant) {
      const grille = creer("div", { className: "cd-liste" });
      grille.style.setProperty("--jours", jours.length);
      grille.append(...jours.map((j) => creer("section", {}, enteteJour(j), ...cartesLongues(parJour(j)), ...derouler(parJour(j), maintenant))));
      return creer("div", { className: "cd-defile" }, grille);
    }

    function dessinerDevoirs(jour) {
      const liste = devoirsDuJour(jour);
      const autorise = site.droits.cocher;
      const contenu = liste.length
        ? creer("ul", { className: "cd-devoirs" }, ...liste.map((d) => {
          const nom = CD.nomLisible(d.matiere);
          const saisie = creer("input", { type: "checkbox", className: "form-check-input", checked: Boolean(d.effectue), disabled: !autorise, ariaLabel: `${nom} : fait` });
          saisie.addEventListener("change", () => cocher(d, jour, saisie.checked));
          const cible = cours.find((c) => c.jour === jour && c.code === d.codeMatiere);
          const voir = cible && CD.creerAction("Voir le travail", () => ouvrir(cible), "btn-link cd-lien");
          return creer("li", { className: d.effectue ? "cd-devoir-fait" : "" }, saisie, creer("div", {}, creer("b", { textContent: nom }), d.interrogation ? creer("span", { className: "cd-puce cd-puce-controle", textContent: "Contrôle" }) : null, voir));
        }))
        : creer("p", { className: "cd-aide", textContent: !site.droits.cahier ? "Le cahier de textes n'est pas activé par ton établissement." : jour < CD.iso(new Date()) ? "Les devoirs passés sont dans la fiche de chaque cours." : devoirs ? "Rien à rendre ce jour-là." : "Chargement des devoirs…" });
      return creer("aside", { className: "cd-jour-devoirs" }, creer("h3", { textContent: "À rendre ce jour" }), contenu);
    }

    function dessinerJour(jours, parJour, maintenant) {
      const jour = CD.iso(choisi);
      const onglets = creer("div", { className: "cd-jours", attributs: { role: "group", "aria-label": "Jour à afficher" } }, ...jours.map((j) => {
        const actif = CD.iso(j) === jour;
        const nombre = devoirsDuJour(CD.iso(j)).filter((d) => !d.effectue).length;
        const bouton = creer("button", { type: "button", ariaPressed: String(actif), className: CD.iso(j) === CD.iso(maintenant) ? "cd-aujourdhui" : "" },
          creer("span", { textContent: nomJour(j, false) }), creer("b", { textContent: j.getDate() }), nombre ? creer("small", { textContent: pluriel(nombre, "devoir") }) : null);
        bouton.addEventListener("click", () => { choisi = j; dessiner(); });
        return bouton;
      }));
      const duJour = parJour(choisi);
      return creer("div", {}, onglets, creer("div", { className: "cd-jour-contenu" },
        creer("section", { className: "cd-jour-cours" }, ...cartesLongues(duJour), ...derouler(duJour, maintenant)),
        veut("devoirs") && dessinerDevoirs(jour)));
    }

    function dessinerSuivant(maintenant) {
      const reste = cours.filter((c) => !c.annule && !c.long && c.jour === CD.iso(maintenant) && c.fin > maintenant).sort((a, b) => a.debut - b.debut);
      const actuel = reste.find((c) => c.debut <= maintenant);
      const suivant = reste.find((c) => c.debut > maintenant);
      if (!actuel && !suivant) return null;
      const lieu = (c) => (c.salle ? `, ${c.salle}` : "");
      return creer("p", { className: "cd-suivant" }, CD.icone("clock", 16), creer("span", {},
        ...(actuel ? ["En ce moment : ", creer("b", { textContent: actuel.titre }), `${lieu(actuel)}, jusqu'à ${heure(actuel.fin)}. `] : []),
        ...(suivant ? [actuel ? "Ensuite : " : "Prochain cours : ", creer("b", { textContent: suivant.titre }), `${lieu(suivant)}, à ${heure(suivant.debut)}.`] : ["C'est ton dernier cours de la journée."])));
    }

    function creerEntete(jours) {
      const jourSeul = vue() === "jour";
      const pas = jourSeul ? 1 : 7;
      const titre = jourSeul ? titrePeriode(choisi, choisi) : titrePeriode(jours[0], jours.at(-1));
      const deplacer = (n) => {
        let date = planning.decaler(choisi, n);
        // Vue Jour : on saute les jours qui ne sont pas affichés.
        while (jourSeul && !jours.some((j) => j.getDay() === date.getDay())) date = planning.decaler(date, Math.sign(n));
        aller(date);
      };
      racine.onkeydown = (e) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey || e.target.matches("input, select, textarea")) return;
        e.preventDefault();
        deplacer(e.key === "ArrowLeft" ? -pas : pas);
      };
      const quoi = jourSeul ? "Jour" : "Semaine";
      const { choix } = CD.modules().find((m) => m.id === "edt").reglages.find((r) => r.nom === "vue");
      return creer("header", { className: "cd-edt-entete" },
        creer("div", { className: "cd-edt-date" },
          CD.creerBoutonIcone("chevron-left", `${quoi} précédent${jourSeul ? "" : "e"}`, () => deplacer(-pas)),
          CD.creerBoutonIcone("chevron-right", `${quoi} suivant${jourSeul ? "" : "e"}`, () => deplacer(pas)),
          creer("h2", { textContent: titre, attributs: { "aria-live": "polite" } }),
          CD.creerAction("Aujourd'hui", () => aller(new Date()), "btn-sm btn-outline-primary")),
        creer("div", { className: "cd-edt-outils" },
          CD.creerSegments({ nom: "Vue", choix: ETROIT.matches ? { liste: choix.liste, jour: choix.jour } : choix, valeur: vue(), changer: (v) => CD.regler("edt", { vue: v }) }),
          CD.creerBoutonIcone("table", "Affichage d'EcoleDirecte : mois, PDF", () => { origine = true; dessiner(); }),
          CD.creerBoutonIcone("settings-2", "Réglages de l'emploi du temps", () => CD.ouvrirReglages("cours"))));
    }

    /* Dessin */

    function lireJours() {
      const lundi = planning.lundiDe(choisi);
      const semaine = Array.from({ length: 7 }, (_, i) => planning.decaler(lundi, i));
      const mode = veut("weekend");
      if (mode === "toujours") return semaine;
      const occupes = new Set(mode === "jamais" ? [] : cours.map((c) => c.jour));
      if (occupes.has(CD.iso(semaine[6]))) return semaine;
      return semaine.slice(0, occupes.has(CD.iso(semaine[5])) ? 6 : 5);
    }

    function dessiner() {
      const actif = CD.actif("edt") && site.estEleve && !origine;
      const changeAffichage = hote.classList.contains("cd-edt-actif") !== actif;
      hote.classList.toggle("cd-edt-actif", actif);
      if (!actif) {
        racine.replaceChildren();
        if (CD.actif("edt") && site.estEleve) racine.append(CD.creerAction("Revenir à l'emploi du temps CustomDirecte", () => { origine = false; aligner(); dessiner(); }, "btn-sm btn-outline-primary cd-retour"));
        if (!racine.isConnected) hote.prepend(racine);
        // Caché, le planning du site n'avait pas de bonnes dimensions.
        if (changeAffichage) site.redimensionner();
        return;
      }
      lireDevoirs();
      const maintenant = new Date();
      const jours = lireJours();
      // Un jour de week-end masqué : on montre le lundi suivant plutôt qu'une page vide.
      if (vue() === "jour" && !jours.some((j) => CD.iso(j) === CD.iso(choisi))) { aller(planning.decaler(planning.lundiDe(choisi), 7)); return; }
      const parJour = (j) => cours.filter((c) => (c.long ? CD.iso(c.debut) <= CD.iso(j) && CD.iso(new Date(c.fin - 1)) >= CD.iso(j) : c.jour === CD.iso(j)));
      const dessins = { semaine: dessinerSemaine, liste: dessinerListe, jour: dessinerJour };
      const indice = racine.contains(document.activeElement) ? [...racine.querySelectorAll("button, input")].indexOf(document.activeElement) : -1;
      racine.replaceChildren(creerEntete(jours),
        creer("p", { className: "cd-aide", role: "status", textContent: message || (charge ? "Chargement des cours…" : "") }),
        (veut("suivant") && dessinerSuivant(maintenant)) || "",
        dessins[vue()](jours, parJour, maintenant));
      if (!racine.isConnected) hote.prepend(racine);
      // On vient de tout redessiner : le clavier reste au même endroit.
      if (indice >= 0) [...racine.querySelectorAll("button, input")][indice]?.focus({ preventScroll: true });
      clearTimeout(minuterie);
      CD.site.dehors(() => { minuterie = setTimeout(() => { if (racine.isConnected) dessiner(); }, 60_000); });
    }

    const surLargeur = () => dessiner();
    ETROIT.addEventListener("change", surLargeur);

    return {
      dessiner,
      recevoir(evenements) {
        cours = evenements.map(planning.lireCours).filter((c) => !Number.isNaN(c.debut.getTime()) && !Number.isNaN(c.fin.getTime()));
        charge = false;
        // L'élève a changé de semaine dans l'affichage d'origine.
        const { semaine } = site;
        if (origine && semaine && CD.iso(planning.lundiDe(semaine)) !== CD.iso(planning.lundiDe(choisi))) choisi = planning.lundiDe(semaine);
        dessiner();
      },
      detruire() {
        clearTimeout(minuterie);
        ETROIT.removeEventListener("change", surLargeur);
      },
    };
  }

  /* ── Branchement ── */

  const parPlanning = new WeakMap();

  CD.site.emploiDuTemps.surCours({
    recevoir(planningSite, evenements) {
      if (!parPlanning.has(planningSite)) {
        const vue = creerVue(planningSite);
        parPlanning.set(planningSite, vue);
        vues.add(vue);
        planningSite.surRetrait(() => { vue.detruire(); vues.delete(vue); });
      }
      parPlanning.get(planningSite).recevoir(evenements);
    },
    // Mieux vaut le planning du site qu'une page vide.
    abandonner: ({ cadre }) => cadre.classList.remove("cd-edt-actif"),
  });

  // Dans l'affichage d'origine aussi, un clic ouvre la fiche de cours.
  CD.site.emploiDuTemps.surClic(({ idEleve, estEleve, droits }, cours) => {
    if (CD.actif("detailCours") && estEleve && cours.codeMatiere) CD.ouvrirCours(planning.lireCours(cours), idEleve, droits);
  });
})();
