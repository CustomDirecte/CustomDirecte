/**
 * @fileOverview Cahier de textes : repères sur les jours, dans les onglets et dans le calendrier.
 *
 * Coche verte : tous les devoirs du jour sont faits. Tableau : un professeur a noté ce qui a été fait en classe.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer } = CD;
  const { cahier } = CD.site;
  const FAIT = "Tous les devoirs sont faits";
  const SEANCE = "Contenu de séance";

  CD.module({
    id: "seances",
    groupe: "cours",
    nom: "Repères du cahier de textes",
    description: "Des icônes sur les jours : devoirs terminés, contenu de séance.",
    reglages: [
      { nom: "faits", type: "oui", libelle: "Coche verte quand tous les devoirs sont faits", defaut: true },
      { nom: "contenu", type: "oui", libelle: "Jours avec contenu de séance", defaut: true, aide: "Demande au site les jours passés de la semaine affichée." },
      { nom: "calendrier", type: "oui", libelle: "Repères aussi dans le calendrier", defaut: true },
    ],
    changer() { cahier.semaines().forEach(suivre); peindreCalendrier().catch(CD.signaler); },
  });

  const enCours = new WeakSet();
  const aRefaire = new WeakSet();
  const demandes = new Set(); // "élève|jour" déjà demandés au site

  const veut = (nom) => CD.actif("seances") && CD.reglage("seances", nom);

  /** Repères d'un jour. `compteur` : le nombre de devoirs restants, que le site n'écrit que dans les onglets. */
  function creerReperes(repere, { compteur, seances }) {
    if (!repere) return [];
    const { total, reste, seance } = repere;
    // Des <i> : dans le calendrier, le site donne à tous les <span> la taille d'un jour.
    const marque = (classe, aide, ...contenu) => creer("i", { className: `cd-jour-repere ${classe}`, title: aide }, ...contenu, creer("i", { className: "visually-hidden", textContent: aide }));
    return [
      total > 0 && reste === 0 && veut("faits") && marque("cd-jour-repere-fait", FAIT, CD.icone("check", 12)),
      compteur && reste > 0 && marque("cd-jour-repere-reste", `devoir${reste > 1 ? "s" : ""} à faire`, creer("i", { textContent: reste })),
      seance && seances && veut("contenu") && marque("cd-jour-repere-seance", SEANCE, CD.icone("presentation", 14)),
    ].filter(Boolean);
  }

  /** Remplace les repères d'un jour, seulement s'ils ont changé. */
  function poser(element, reperes) {
    if (!element) return;
    const avant = [...element.querySelectorAll(":scope > .cd-jour-repere")];
    if (avant.map((e) => e.outerHTML).join() === reperes.map((e) => e.outerHTML).join()) return;
    avant.forEach((e) => e.remove());
    element.append(...reperes);
  }

  /* ── Onglets de la semaine ── */

  const montres = new WeakMap(); // semaine → dernier jour amené à l'écran

  /** Quand les jours débordent, fait défiler leur rangée jusqu'au jour choisi. Une fois par choix. */
  function montrerJour(semaine, boutons) {
    const bouton = boutons.find((b) => b.ariaSelected === "true");
    const jour = bouton && CD.iso(semaine.choisi);
    if (!bouton || montres.get(semaine) === jour) return;
    montres.set(semaine, jour);
    const rangee = bouton.parentElement;
    const [b, r] = [bouton.getBoundingClientRect(), rangee.getBoundingClientRect()];
    if (b.left < r.left || b.right > r.right) rangee.scrollLeft += b.left - r.left - (r.width - b.width) / 2;
  }

  async function decorer(semaine) {
    const { idEleve, jours, seancesPermises: seances } = semaine;
    if (!jours.length || !semaine.estEleve) return;
    const peindre = async () => {
      const reperes = await cahier.lireReperes(idEleve, jours[0], jours.at(-1));
      if (semaine.jours !== jours) return; // autre semaine affichée entre-temps
      const { boutons } = semaine;
      jours.forEach((jour, i) => poser(boutons[i], creerReperes(reperes.get(CD.iso(jour)), { seances })));
      montrerJour(semaine, boutons);
      await peindreCalendrier();
    };
    await peindre();
    if (!seances || !veut("contenu")) return;
    for (const jour of jours) {
      const cle = `${idEleve}|${CD.iso(jour)}`;
      if (CD.iso(jour) >= CD.iso(new Date()) || demandes.has(cle)) continue;
      // Un jour après l'autre : le site ne reçoit jamais plusieurs demandes à la fois.
      await cahier.lireJour(idEleve, jour);
      demandes.add(cle);
      if (semaine.jours !== jours) return;
      await peindre();
    }
  }

  function suivre(semaine) {
    if (enCours.has(semaine)) { aRefaire.add(semaine); return; }
    enCours.add(semaine);
    CD.site.dehors(() => setTimeout(async () => {
      try {
        await decorer(semaine);
      } catch (erreur) {
        CD.signaler(erreur);
      }
      enCours.delete(semaine);
      if (aRefaire.delete(semaine)) suivre(semaine);
    }));
  }

  cahier.surSemaine(suivre);

  /* ── Calendrier ── */

  function poserLegende(visible, seances) {
    const cadre = CD.site.element("calendrier");
    cadre?.querySelector(".cd-legende-jours")?.remove();
    if (!cadre || !visible) return;
    const ligne = (classe, contenu, texte) => creer("li", {}, creer("i", { className: `cd-jour-repere ${classe}`, attributs: { "aria-hidden": "true" } }, contenu), texte);
    cadre.append(creer("ul", { className: "cd-legende-jours" },
      ligne("cd-jour-repere-reste", "1", "À faire"),
      veut("faits") && ligne("cd-jour-repere-fait", CD.icone("check", 12), "Tout est fait"),
      seances && veut("contenu") && ligne("cd-jour-repere-seance", CD.icone("presentation", 14), SEANCE)));
  }

  async function peindreCalendrier() {
    const [semaine] = cahier.semaines();
    const affiche = cahier.lireMois();
    if (!affiche || !semaine?.estEleve) return;
    const visible = veut("calendrier");
    const seances = semaine.seancesPermises;
    const { jours } = affiche;
    const reperes = visible ? await cahier.lireReperes(semaine.idEleve, jours[0].date, jours.at(-1).date) : new Map();
    const encore = cahier.lireMois();
    if (encore?.mois !== affiche.mois) return; // autre mois affiché entre-temps
    for (const { date, autreMois, case: case_, ouvrir } of encore.jours) {
      // Comme dans les onglets, un devoir oublié d'un jour passé n'est plus compté.
      const compteur = CD.iso(date) >= CD.iso(new Date());
      case_.onclick = (e) => { if (e.target.closest(".cd-jour-repere")) ouvrir(); };
      poser(case_, autreMois ? [] : creerReperes(reperes.get(CD.iso(date)), { compteur, seances }));
    }
    poserLegende(visible, seances);
  }

  cahier.surMois(() => { peindreCalendrier().catch(CD.signaler); });
})();
