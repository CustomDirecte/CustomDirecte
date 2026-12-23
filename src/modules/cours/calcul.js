/**
 * @fileOverview Mise en place des cours dans une semaine. Aucun accès au site.
 */

CD.planning = (() => {
  const MINUTE = 60_000;

  const versDate = (v) => new Date(typeof v === "string" ? v.replace(" ", "T") : v);
  const minutes = (date) => date.getHours() * 60 + date.getMinutes();
  const decaler = (date, jours) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + jours);
  const lundiDe = (date) => decaler(date, -((date.getDay() + 6) % 7));

  /** Évènement du site → cours prêt à afficher. */
  function lireCours(e) {
    const debut = versDate(e.start_date);
    const fin = versDate(e.end_date);
    return {
      source: e,
      id: e.id,
      debut,
      fin,
      jour: CD.iso(debut),
      titre: CD.nomLisible(e.matiere || e.text || e.libelle || e.titreEvenement || "Sans titre").trim(),
      code: e.codeMatiere || "",
      prof: e.prof?.trim() || "",
      salle: e.salle?.trim() || "",
      groupe: e.groupe?.trim() || "",
      couleur: /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : null,
      annule: Boolean(e.isAnnule),
      modifie: Boolean(e.isModifie),
      devoir: Boolean(e.devoirAFaire),
      // Évènement d'une journée ou plus : il ne tient pas dans la grille des heures.
      long: CD.iso(debut) !== CD.iso(new Date(fin - MINUTE)) || fin - debut >= 14 * 60 * MINUTE,
    };
  }

  /**
   * Répartit en couloirs les cours qui se chevauchent.
   * @returns {{ cours: object, couloir: number, couloirs: number }[]}
   */
  function placer(cours) {
    const places = [];
    let bloc = [];
    let finBloc = 0;
    const fermer = () => {
      const couloirs = Math.max(0, ...bloc.map((p) => p.couloir + 1));
      bloc.forEach((p) => { p.couloirs = couloirs; });
      places.push(...bloc);
      bloc = [];
    };
    for (const c of [...cours].sort((a, b) => a.debut - b.debut || b.fin - a.fin)) {
      if (bloc.length && c.debut >= finBloc) { fermer(); finBloc = 0; }
      const pris = new Set(bloc.filter((p) => p.cours.fin > c.debut).map((p) => p.couloir));
      let couloir = 0;
      while (pris.has(couloir)) couloir++;
      bloc.push({ cours: c, couloir });
      finBloc = Math.max(finBloc, c.fin.getTime());
    }
    fermer();
    return places;
  }

  /** Première et dernière heures à montrer. */
  function bornes(cours, fixes) {
    let [debut, fin] = fixes ? [8, 18] : [24, 0];
    for (const c of cours) {
      debut = Math.min(debut, Math.floor(minutes(c.debut) / 60));
      fin = Math.max(fin, Math.ceil(minutes(c.fin) / 60));
    }
    return debut < fin ? [debut, fin] : [8, 18];
  }

  /** Cours du jour et pauses d'au moins une demi-heure entre eux, dans l'ordre. */
  function deroule(cours) {
    const suite = [];
    let fin = null;
    for (const c of [...cours].sort((a, b) => a.debut - b.debut)) {
      if (fin && c.debut - fin >= 30 * MINUTE) suite.push({ pause: true, debut: fin, fin: c.debut });
      suite.push(c);
      if (!c.annule && (!fin || c.fin > fin)) fin = c.fin;
    }
    return suite;
  }

  return { minutes, decaler, lundiDe, lireCours, placer, bornes, deroule };
})();
