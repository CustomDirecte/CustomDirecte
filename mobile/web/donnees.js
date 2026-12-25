/**
 * @fileOverview Copie pour les widgets et les notifications : emploi du temps, devoirs et notes.
 *
 * Demandée par les services du site, avec sa connexion et ses droits. Elle ne va qu'à l'application du
 * téléphone. Les notes ne portent que la matière et la valeur : rien de ce que l'établissement masque.
 */

(() => {
  if (!CD.extensionActive) return;
  const { appli, planning } = CD;
  const { cahier } = CD.site;
  const SEMAINES = 3;
  const DELAI = 15 * 60_000;
  let derniere = 0;
  let enCours = null;

  const heure = (d) => `${CD.iso(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const poster = (chemin, corps) => CD.site.attendre(CD.site.service("http").post(chemin, corps, { params: { verbe: "get" } }));
  const module = (compte, code) => Boolean(CD.demo || compte?.modules?.find((m) => m.code === code)?.enable);

  /** Personnes à suivre : l'élève, les enfants d'un compte famille, ou le professeur. */
  function personnes(compte) {
    if (compte.typeCompte === "E" || compte.typeCompte === undefined) return [{ compte, type: "E", id: compte.id, prenom: compte.prenom }];
    if (compte.typeCompte === "P") return [{ compte, type: "P", id: compte.id, prenom: compte.prenom }];
    return (compte.profile?.eleves ?? []).slice(0, 4).map((e) => ({ compte: e, type: "E", id: e.id, prenom: e.prenom }));
  }

  async function lireCours({ compte, type, id }) {
    if (!module(compte, "EDT")) return [];
    const lundi = planning.lundiDe(new Date());
    const reponse = await poster(`${type}/${id}/emploidutemps`, { dateDebut: CD.iso(lundi), dateFin: CD.iso(planning.decaler(lundi, SEMAINES * 7 - 1)), avecTrous: false });
    return (reponse?.data ?? []).map(planning.lireCours)
      .filter((c) => !Number.isNaN(c.debut.getTime()) && !Number.isNaN(c.fin.getTime()) && !c.long)
      .sort((a, b) => a.debut - b.debut)
      .map((c) => ({
        id: String(c.id ?? ""), debut: heure(c.debut), fin: heure(c.fin), titre: c.titre, salle: c.salle, prof: c.prof,
        annule: c.annule, modifie: c.modifie, couleur: CD.couleurCours?.(c) ?? c.couleur ?? null, devoir: c.devoir,
      }));
  }

  async function lireDevoirs({ type, id }, droits) {
    if (type !== "E" || !droits.cahier) return [];
    const jours = await cahier.lireAVenir(id);
    return Object.entries(jours).flatMap(([jour, liste]) => (Array.isArray(liste) ? liste : []).map((d) => ({
      id: String(d.idDevoir), jour, matiere: CD.nomLisible(d.matiere), interro: Boolean(d.interrogation), fait: Boolean(d.effectue),
    }))).sort((a, b) => a.jour.localeCompare(b.jour));
  }

  async function lireNotes({ compte, type, id }) {
    if (type !== "E" || !module(compte, "NOTES")) return [];
    const reponse = await poster(`eleves/${id}/notes`, { anneeScolaire: "" });
    return (reponse?.data?.notes ?? []).map((n) => ({
      id: String(n.id), matiere: CD.nomLisible(n.libelleMatiere), valeur: String(n.valeur ?? ""), sur: String(n.noteSur ?? ""), saisie: n.dateSaisie ?? "",
    }));
  }

  async function lire(compte) {
    const eleves = [];
    for (const personne of personnes(compte)) {
      const droits = cahier.lireDroits(compte, personne.id);
      const eleve = { id: String(personne.id), prenom: personne.prenom ?? "" };
      // Une demande après l'autre, et l'échec de l'une ne retient pas les autres : `null` garde l'ancienne copie.
      for (const [nom, demande] of [["cours", () => lireCours(personne)], ["devoirs", () => lireDevoirs(personne, droits)], ["notes", () => lireNotes(personne)]]) {
        try { eleve[nom] = await demande(); } catch (erreur) { CD.signaler(erreur); eleve[nom] = null; }
      }
      eleves.push(eleve);
    }
    return eleves;
  }

  /** Envoie une copie neuve à l'application. `force` : sans attendre le délai. */
  function actualiser(force = true) {
    if (enCours || (!force && Date.now() - derniere < DELAI)) return enCours;
    const compte = CD.site.service("comptes").currentUser;
    if (!compte?.id) return null;
    derniere = Date.now();
    enCours = lire(compte)
      .then((eleves) => {
        const ok = eleves.some((e) => e.cours || e.devoirs || e.notes);
        if (ok) appli.envoyer("agenda", { version: 1, maj: Date.now(), demo: Boolean(CD.demo), eleves });
        appli.envoyer("fini", { ok });
      })
      .catch((erreur) => { CD.signaler(erreur); appli.envoyer("fini", { ok: false }); })
      .finally(() => { enCours = null; });
    return enCours;
  }

  appli.actualiser = () => actualiser(true);
  window.CDAppli.actualiser = () => { actualiser(true); };

  CD.site.quandPret(() => CD.site.dehors(() => {
    // Après la connexion : le compte arrive, parfois quelques secondes plus tard.
    const attente = setInterval(() => {
      let connecte = false;
      try { connecte = Boolean(CD.site.service("comptes").currentUser?.id); } catch { /* pas encore chargé */ }
      if (!connecte) return;
      clearInterval(attente);
      setTimeout(() => actualiser(true), 1500);
    }, 1000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") actualiser(false); });
    setInterval(() => { if (document.visibilityState === "visible") actualiser(false); }, DELAI);
  }));
})();
