/**
 * @fileOverview Aperçu des widgets et des notifications dans les réglages, avec les vraies données du compte
 * quand on les a, sinon un exemple.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, appli } = CD;

  const EXEMPLE = {
    cours: [
      { court: "Maths", salle: "B12", prof: "M. Martin", couleur: "#2563eb", debut: "10:00", fin: "11:00" },
      { court: "Anglais", salle: "L02", prof: "Mrs Smith", couleur: "#7c3aed", debut: "11:00", fin: "12:00" },
      { court: "Phys.-ch.", salle: "Labo 1", prof: "Mme Petit", couleur: "#16a34a", debut: "14:00", fin: "16:00" },
    ],
    devoirs: [{ court: "Maths", jour: "Demain", interro: true }, { court: "Français", jour: "Demain" }, { court: "SES", jour: "Jeudi" }],
    notes: [{ court: "Maths", valeur: "15,5", sur: "20" }, { court: "Anglais", valeur: "17", sur: "20" }],
    messages: 2,
  };

  /** Les données du compte, ramenées à la forme de l'exemple ; ce qui manque est remplacé par lui. */
  function donnees() {
    const e = appli.copie?.eleves[0];
    if (!e) return EXEMPLE;
    const maintenant = new Date();
    const suite = (e.cours ?? []).filter((c) => !c.annule && new Date(c.fin.replace(" ", "T")) > maintenant);
    const jour = suite[0]?.debut.slice(0, 10);
    const cours = suite.filter((c) => c.debut.slice(0, 10) === jour).slice(0, 4)
      .map((c) => ({ ...c, court: c.court ?? c.titre, debut: c.debut.slice(11), fin: c.fin.slice(11) }));
    const devoirs = (e.devoirs ?? []).filter((d) => !d.fait && d.jour >= CD.iso(maintenant)).slice(0, 3)
      .map((d) => ({ court: d.court ?? d.matiere, interro: d.interro, jour: new Date(`${d.jour}T00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }) }));
    const notes = [...(e.notes ?? [])].sort((a, b) => b.saisie.localeCompare(a.saisie)).slice(0, 2).map((n) => ({ ...n, court: n.court ?? n.matiere }));
    return {
      cours: cours.length ? cours : EXEMPLE.cours,
      devoirs: devoirs.length ? devoirs : EXEMPLE.devoirs,
      notes: notes.length ? notes : EXEMPLE.notes,
      messages: e.messages ?? 0,
    };
  }

  const barre = (cours, reglages, enfant) => {
    const element = creer("div", { className: "cd-w-ligne" }, ...enfant);
    element.style.setProperty("--c", reglages.accent === "matiere" ? cours.couleur ?? "#475569" : reglages.accent);
    return element;
  };

  function widget(nom, taille, reglages, ...contenu) {
    const sombre = reglages.apparence === "sombre" || (reglages.apparence === "auto" && document.documentElement.hasAttribute("data-cd-sombre"));
    const element = creer("div", { className: `cd-w cd-w-${taille} ${sombre ? "cd-w-sombre" : ""} ${reglages.texte === "grand" ? "cd-w-grand" : ""}` }, ...contenu);
    element.style.setProperty("--fond", `${reglages.fond}%`);
    if (reglages.accent !== "matiere") element.style.setProperty("--accent", reglages.accent);
    return creer("figure", { className: `cd-w-cadre cd-w-cadre-${taille}` }, element, creer("figcaption", { textContent: nom }));
  }

  const lieu = (c, r) => [r.salle && c.salle, r.prof && c.prof].filter(Boolean).join(" · ");

  function widgets({ widgets: r }) {
    const d = donnees();
    const [premier, second] = d.cours;
    const devoirs = () => d.devoirs.map((x) => creer("div", { className: "cd-w-devoir" }, creer("i"), creer("span", { textContent: x.court }), x.interro ? creer("em", { textContent: "Contrôle" }) : creer("small", { textContent: x.jour })));
    const notes = d.notes.map((n) => creer("div", { className: "cd-w-note" }, creer("span", { textContent: n.court }), creer("b", { textContent: r.valeur && n.valeur ? `${n.valeur}/${n.sur}` : "• • •" })));
    const prochain = () => barre(premier, r, [creer("small", { textContent: premier.debut }), creer("b", { textContent: premier.court }), creer("span", { textContent: lieu(premier, r) })]);
    return [creer("div", { className: "cd-w-mur" },
      widget("Prochain cours", "petit", r, prochain()),
      widget("Devoirs", "petit", r, creer("header", {}, "À faire", creer("b", { textContent: d.devoirs.length })), ...devoirs().slice(0, 2)),
      widget("Journée", "moyen", r, creer("header", {}, "Aujourd'hui", creer("small", { textContent: `${d.cours.length} cours · fin ${d.cours.at(-1).fin}` })),
        ...d.cours.slice(0, 3).map((c) => barre(c, r, [creer("small", { textContent: c.debut }), creer("b", { textContent: c.court }), creer("span", { textContent: r.salle ? c.salle : "" })])),
        creer("header", {}, "Pour demain"), ...devoirs().slice(0, 2)),
      widget("Notes", "petit", r, ...notes),
      widget("Prochain cours", "petit", r, prochain(), second ? creer("small", { textContent: `Puis ${second.court} à ${second.debut}` }) : ""),
      widget("Ma journée", "moyen", r, prochain(), ...devoirs().slice(0, 2), creer("small", { textContent: d.messages ? `${d.messages} message${d.messages > 1 ? "s" : ""} non lu${d.messages > 1 ? "s" : ""}` : "" })))];
  }

  function notifications(v) {
    const d = donnees();
    const [premier] = d.cours;
    const notif = (titre, texte) => creer("div", { className: "cd-n" }, creer("span", { className: "cd-n-icone", textContent: "C" }), creer("div", {}, creer("b", { textContent: titre }), creer("small", { textContent: texte })));
    const [devoir] = d.devoirs;
    const [note] = d.notes;
    const liste = [
      v.notifications && v.avant && notif(`${premier.court} dans ${v.avant} min`, lieu(premier, { salle: true, prof: true })),
      v.notifications && v.matin && notif(`${d.cours.length} cours, à partir de ${premier.debut}`, `Résumé de ${v.matin} h`),
      v.notifications && v.devoirs && notif(`Pour demain : ${d.devoirs.length} devoirs`, d.devoirs.map((x) => x.court).join(", ")),
      v.notifications && v.controles && notif(`Contrôle de ${devoir.court}`, v.controles === 7 ? "Dans une semaine" : `Dans ${v.controles} jour${v.controles > 1 ? "s" : ""}`),
      v.notifications && v.notes && notif(`Nouvelle note : ${note.court}`, v.valeur && note.valeur ? `${note.valeur}/${note.sur}` : "Ouvre l'application pour la voir"),
      v.notifications && v.messages && notif("Nouveau message", "Messagerie"),
    ].filter(Boolean);
    const ile = v.suivi ? creer("div", { className: "cd-ile", attributs: { "aria-label": "Aperçu de la Dynamic Island" } },
      creer("b", { textContent: premier.court }), creer("i"), creer("b", { textContent: premier.salle || "" })) : null;
    return [ile, ...(liste.length ? liste : [creer("p", { className: "cd-aide", textContent: "Aucune notification." })]).slice(0, 4)];
  }

  appli.apercu = { widgets, notifications };
})();
