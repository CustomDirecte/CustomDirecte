/**
 * @fileOverview Simulation de ce que les applications dessinent hors du site : widgets, suivi, écran verrouillé,
 * notifications. Elle suit `ios/Commun/Vues.swift`, `android/.../Widgets.kt` et `Logique` : c'est une maquette
 * fidèle, pas le rendu du téléphone. Un changement de design natif est à reporter ici.
 */

const NATIF = (() => {
  const ACCENTS = { bordeaux: "#A3133C", bleu: "#0044D9", vert: "#087F5B", violet: "#5F3DC4", orange: "#C2410C", noir: "#1D1F24" };
  const AVANCE = 30 * 60_000;

  /* ── Outils ── */

  const el = (balise, classe, ...enfants) => {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    e.append(...enfants.filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
    return e;
  };
  const date = (texte) => new Date(texte.replace(" ", "T"));
  const jourDe = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const memeJour = (a, b) => jourDe(a).getTime() === jourDe(b).getTime();
  const hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function nomJour(d, maintenant) {
    if (memeJour(d, maintenant)) return "Aujourd'hui";
    if (memeJour(d, new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1))) return "Demain";
    return majuscule(d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }));
  }
  const reste = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  };

  /* ── Règles (Logique) ── */

  const tries = (cours) => [...cours].sort((a, b) => date(a.debut) - date(b.debut));

  function suivi(cours, t) {
    const duJour = tries(cours.filter((c) => !c.annule && memeJour(date(c.debut), t)));
    const actuel = duJour.find((c) => t >= date(c.debut) && t < date(c.fin));
    if (actuel) return { enCours: true, cours: actuel, suivant: duJour.find((c) => date(c.debut) >= date(actuel.fin)) };
    const suivant = duJour.find((c) => date(c.debut) > t);
    if (!suivant) return null;
    const commence = duJour.some((c) => date(c.fin) <= t);
    return commence || date(suivant.debut) - t <= AVANCE ? { enCours: false, cours: suivant } : null;
  }

  const aVenir = (cours, t) => tries(cours.filter((c) => !c.annule && date(c.fin) > t));
  const aFaire = (devoirs, t) => devoirs.filter((d) => !d.fait && date(`${d.jour} 00:00`) >= jourDe(t)).sort((a, b) => a.jour.localeCompare(b.jour));
  const pourDemain = (devoirs, t) => {
    const demain = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
    return devoirs.filter((d) => !d.fait && memeJour(date(`${d.jour} 00:00`), demain));
  };

  /* ── Widgets ── */

  const lieu = (c, o) => [o.salle && c.salle, o.prof && c.prof].filter(Boolean).join(" · ");

  function carte(o, plateforme, largeur, hauteur, classes = "") {
    const w = el("div", `widget ${plateforme} ${classes}`);
    const accent = ACCENTS[o.couleur];
    w.style.width = `${largeur}px`;
    w.style.height = `${hauteur}px`;
    w.style.setProperty("--accent", accent);
    if (o.apparence === "couleur") w.classList.add("plein");
    else if (o.apparence === "clair") w.classList.add("clair");
    else if (o.apparence === "sombre") w.classList.add("sombre");
    if (o.couleur === "noir") w.classList.add("noir");
    if (plateforme === "android") w.style.setProperty("--opacite", `${o.opacite}%`);
    return w;
  }

  function ligne(c, o, heures, surligne) {
    const l = el("div", `cours${surligne ? " surligne" : ""}${c.annule ? " annule" : ""}`,
      el("i"), el("div", "", el("b", "", c.titre), el("span", "", [heures, c.annule ? "Annulé" : lieu(c, o)].filter(Boolean).join(" · "))));
    l.style.setProperty("--matiere", c.couleur || "var(--accent)");
    return l;
  }

  const vide = (w, texte) => (w.append(el("div", "vide", texte)), w);

  function prochain(o, eleve, t, plateforme, largeur, hauteur, taille) {
    const w = carte(o, plateforme, largeur, hauteur, `prochain ${taille}`);
    const liste = aVenir(eleve.cours, t);
    const c = liste[0];
    if (!c) return vide(w, "Aucun cours à venir");
    const debut = date(c.debut);
    const android = plateforme === "android";
    const court = android ? largeur - 16 < 170 : true;
    const apres = (x) => el("div", "puis", el("i"), el("b", "", x.titre), el("span", "", hm(date(x.debut))));
    const moment = debut <= t ? `${court ? "" : "En cours, jusqu'à "}${court ? "Jusqu'à " : ""}${hm(date(c.fin))}`
      : memeJour(debut, t) ? `À ${hm(debut)}` : `${nomJour(debut, t)} à ${hm(debut)}`;
    const basse = android && hauteur - 16 < 70;
    const tete = el("div", "tete",
      el("span", "moment", basse && lieu(c, o) ? `${moment} · ${lieu(c, o)}` : moment),
      el("b", "titre", c.titre),
      !basse && el("span", "lieu", lieu(c, o)));
    w.append(tete);
    const memeJournee = liste.slice(1).filter((x) => memeJour(date(x.debut), debut));
    if (android) {
      const place = Math.max(0, Math.min(6, Math.floor((hauteur - 112) / 26)));
      w.append(...memeJournee.slice(0, place).map((x) => ligne(x, o, hm(date(x.debut)))));
    } else if (taille !== "petite") {
      w.classList.add("deux");
      w.append(el("div", "suite", ...memeJournee.slice(0, 3).map((x) => ligne(x, o, hm(date(x.debut))))));
    } else if (memeJournee[0]) {
      const puis = apres(memeJournee[0]);
      puis.style.setProperty("--matiere", memeJournee[0].couleur || "var(--accent)");
      w.append(puis);
    }
    return w;
  }

  function journee(o, eleve, t, plateforme, largeur, hauteur, taille) {
    const w = carte(o, plateforme, largeur, hauteur, `journee ${taille}`);
    const premier = tries(eleve.cours.filter((c) => date(c.fin) > t))[0];
    if (!premier) return vide(w, "Aucun cours à venir");
    const jour = date(premier.debut);
    let duJour = tries(eleve.cours.filter((c) => memeJour(date(c.debut), jour)));
    if (plateforme === "ios") {
      const place = taille === "grande" ? 8 : 3;
      const fini = duJour.findIndex((c) => date(c.fin) > t);
      const depart = Math.min(Math.max(0, fini), Math.max(0, duJour.length - place));
      duJour = duJour.slice(depart, depart + place);
    }
    const large = plateforme === "android" && largeur - 16 >= 240;
    const tenus = tries(eleve.cours.filter((c) => !c.annule && memeJour(date(c.debut), jour)));
    const fin = tenus.length ? ` · fin ${hm(new Date(Math.max(...tenus.map((c) => date(c.fin)))))}` : "";
    const liste = el("div", "liste",
      ...duJour.map((c) => ligne(c, o, large ? `${hm(date(c.debut))} – ${hm(date(c.fin))}` : hm(date(c.debut)), date(c.debut) <= t && t < date(c.fin))));
    // Sur un widget haut, les devoirs de demain suivent les cours.
    const demain = hauteur >= 220 && (plateforme === "android" || taille === "grande") ? pourDemain(eleve.devoirs, t) : [];
    if (demain.length) liste.append(el("span", "moment", "Pour demain"), ...demain.slice(0, 4).map((d) => el("div", "devoir", el("span", "", d.matiere), d.interro && el("b", "", "Contrôle"))));
    w.append(el("div", "entete", el("span", "moment", nomJour(jour, t)), el("span", "compte", largeur < 220 ? fin.replace(" · ", "") : `${tenus.length} cours${fin}`)), liste);
    return w;
  }

  function devoirs(o, eleve, t, plateforme, largeur, hauteur, taille) {
    const w = carte(o, plateforme, largeur, hauteur, `devoirs ${taille}`);
    let liste = aFaire(eleve.devoirs, t);
    if (!liste.length) return vide(w, "Rien à faire");
    if (plateforme === "ios") liste = liste.slice(0, taille === "grande" ? 10 : 4);
    const corps = el("div", "liste");
    let dernier = "";
    for (const d of liste) {
      if (d.jour !== dernier) corps.append(el("span", "moment", nomJour(date(`${d.jour} 00:00`), t)));
      dernier = d.jour;
      corps.append(el("div", "devoir", el("span", "", d.matiere), d.interro && el("b", "", "Contrôle")));
    }
    w.append(corps);
    return w;
  }

  /* ── Suivi en direct ── */

  function progres(s, t) {
    const debut = date(s.cours.debut), fin = date(s.cours.fin);
    return Math.min(100, Math.max(0, ((t - debut) / (fin - debut)) * 100));
  }
  const salleTitre = (c) => (c.salle ? `${c.titre} · ${c.salle}` : c.titre);
  const fin = (s) => date(s.enCours ? s.cours.fin : s.cours.debut);

  /** La Live Activity d'iOS (VueSuivi). */
  function activite(s, t) {
    const a = el("div", "activite",
      el("div", "haut", el("b", "", salleTitre(s.cours)), el("span", "compte", reste(fin(s) - t))),
      el("div", "avance", el("i")),
      el("span", "bas", s.enCours ? `Jusqu'à ${hm(date(s.cours.fin))}${s.suivant ? ` · puis ${s.suivant.titre} ${s.suivant.salle}` : ""}` : `Commence à ${hm(date(s.cours.debut))}`));
    a.style.setProperty("--matiere", s.cours.couleur || "#A3133C");
    a.querySelector("i").style.width = `${s.enCours ? progres(s, t) : 100 - Math.min(100, ((fin(s) - t) / AVANCE) * 100)}%`;
    return a;
  }

  /* ── Notifications ── */

  /** Les textes des applications (Notifications.kt et Alertes.swift). */
  function alerte(genre, eleve, t) {
    const prochains = aVenir(eleve.cours, t).filter((c) => date(c.debut) > t);
    const c = prochains[0] ?? eleve.cours[0];
    if (genre === "devoirs") {
      const liste = pourDemain(eleve.devoirs, t);
      const choix = liste.length ? liste : aFaire(eleve.devoirs, t).slice(0, 2);
      return {
        titre: choix.length === 1 ? "1 devoir pour demain" : `${choix.length} devoirs pour demain`,
        texte: choix.map((d) => (d.interro ? `${d.matiere} (contrôle)` : d.matiere)).join(", "),
        // Sur iOS, les boutons apparaissent en appuyant longuement sur la notification.
        actions: choix.map((d) => (choix.length === 1 ? "Devoir fait" : `Fait : ${d.matiere}`)),
      };
    }
    if (genre === "note") return { titre: "Nouvelle note : Mathématiques", texte: "" };
    if (!c) return { titre: "Aucun cours", texte: "" };
    const quand = `${nomJour(date(c.debut), t).toLowerCase()} à ${hm(date(c.debut))}`;
    if (genre === "annule") return { titre: `Cours annulé : ${c.titre}`, texte: quand };
    if (genre === "salle") return { titre: `${c.titre} : salle CDI`, texte: `${quand}, au lieu de ${c.salle}` };
    return { titre: `${c.titre} à ${hm(date(c.debut))}`, texte: [c.salle, c.prof].filter(Boolean).join(" · ") };
  }

  function notification(plateforme, { titre, texte, actions = [] }, quand = "maintenant") {
    return el("div", `notif ${plateforme}`,
      el("span", "pastille", "C"),
      el("div", "",
        plateforme === "android" && el("span", "appli", `CustomDirecte · ${quand}`),
        el("div", "haut", el("b", "", titre), plateforme === "ios" && el("span", "quand", quand)),
        texte && el("span", "texte", texte),
        actions.length > 0 && el("div", "actions", ...actions.slice(0, plateforme === "ios" ? 4 : 3).map((a) => el("span", "", a)))));
  }

  /** La notification permanente d'Android. */
  function notificationSuivi(s, t) {
    const n = el("div", "notif android suivi",
      el("span", "pastille", "C"),
      el("div", "",
        el("span", "appli", `CustomDirecte · ${reste(fin(s) - t)}`),
        el("b", "", salleTitre(s.cours)),
        el("span", "texte", s.enCours ? `Jusqu'à ${hm(date(s.cours.fin))}${s.suivant ? ` · puis ${salleTitre(s.suivant)}` : ""}` : `Commence à ${hm(date(s.cours.debut))}`),
        s.enCours && el("div", "avance", el("i"))));
    n.style.setProperty("--matiere", s.cours.couleur || "#A3133C");
    if (s.enCours) n.querySelector("i").style.width = `${progres(s, t)}%`;
    return n;
  }

  /* ── Écrans ── */

  function ecranWidgets(etat, eleve, t) {
    const { options: o, modele } = etat;
    const p = modele.plateforme;
    const large = modele.largeur - 32;
    const petit = Math.floor((large - 16) / 2);
    const rang = (...w) => el("div", "rang", ...w);
    const titre = (texte) => el("h2", "", texte);
    const grille = el("div", "grille");
    if (p === "ios") {
      grille.append(
        titre("Prochain cours"), rang(prochain(o, eleve, t, p, petit, petit, "petite")),
        rang(prochain(o, eleve, t, p, large, petit, "moyenne")),
        titre("Journée"), rang(journee(o, eleve, t, p, large, petit, "moyenne")), rang(journee(o, eleve, t, p, large, large + 12, "grande")),
        titre("Devoirs"), rang(devoirs(o, eleve, t, p, petit, petit, "petite")), rang(devoirs(o, eleve, t, p, large, petit, "moyenne")), rang(devoirs(o, eleve, t, p, large, large + 12, "grande")));
    } else {
      grille.append(
        titre("2 × 1"), rang(prochain(o, eleve, t, p, petit, 80, "petite"), prochain(o, eleve, t, p, petit, 80, "petite")),
        titre("2 × 2"), rang(prochain(o, eleve, t, p, petit, petit, "petite"), journee(o, eleve, t, p, petit, petit, "petite")),
        rang(devoirs(o, eleve, t, p, petit, petit, "petite")),
        titre("4 × 2"), rang(prochain(o, eleve, t, p, large, 180, "moyenne")), rang(journee(o, eleve, t, p, large, 180, "moyenne")),
        rang(devoirs(o, eleve, t, p, large, 180, "moyenne")),
        titre("4 × 3"), rang(prochain(o, eleve, t, p, large, 260, "grande")), rang(journee(o, eleve, t, p, large, 260, "grande")));
    }
    return el("div", "fond accueil", grille);
  }

  function ecranVerrou(etat, eleve, t) {
    const p = etat.modele.plateforme;
    const s = suivi(eleve.cours, t);
    const c = aVenir(eleve.cours, t)[0];
    const jour = majuscule(t.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }));
    const fond = el("div", `fond verrou ${p}`);
    if (p === "ios") {
      fond.append(el("div", "date", c ? `${hm(date(c.debut))} ${c.titre} ${c.salle}` : jour), el("div", "horloge", `${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}`));
      if (c) {
        fond.append(el("div", "complications",
          el("div", "rect", el("b", "", c.titre), el("span", "", date(c.debut) <= t ? `Jusqu'à ${hm(date(c.fin))}` : `À ${hm(date(c.debut))}`), el("span", "second", c.salle)),
          el("div", "rond", el("b", "", hm(date(c.debut))), el("span", "", c.salle))));
      }
      fond.append(el("div", "pile", s && activite(s, t), notification(p, alerte("devoirs", eleve, t), "18:00")));
    } else {
      fond.append(el("div", "horloge", hm(t)), el("div", "date", jour),
        el("div", "pile", s && notificationSuivi(s, t), notification(p, alerte("devoirs", eleve, t), "18:00")));
    }
    return fond;
  }

  function ecranNotifs(etat, eleve, t, arrivees) {
    const p = etat.modele.plateforme;
    const s = suivi(eleve.cours, t);
    const liste = [...arrivees].reverse().map((g) => notification(p, alerte(g, eleve, t)));
    const exemples = ["rappel", "devoirs", "salle"].map((g) => notification(p, alerte(g, eleve, t), "il y a 1 h"));
    return el("div", `fond centre ${p}`,
      el("h2", "", p === "ios" ? "Centre de notifications" : "Notifications"),
      el("div", "pile", s && (p === "ios" ? activite(s, t) : notificationSuivi(s, t)), ...liste, ...exemples));
  }

  return { ACCENTS, suivi, alerte, notification, activite, ecranWidgets, ecranVerrou, ecranNotifs, reste, date, fin, hm, el };
})();
