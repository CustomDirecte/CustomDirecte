/**
 * @fileOverview Copie pour les widgets et les notifications : emploi du temps, devoirs et notes.
 *
 * Demandée par les services du site, avec sa connexion et ses droits. Elle ne va qu'à l'application du
 * téléphone. Les notes ne portent que la matière et la valeur : rien de ce que l'établissement masque.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { appli, planning } = CD;
  const { cahier } = CD.site;
  const SEMAINES = 3;
  const DELAI = 15 * 60_000;
  let derniere = 0;
  let enCours = null;
  let aRefaire = false;
  /** Devoirs cochés depuis une notification, pas encore enregistrés par le site : `{ eleve, id, jour }`. */
  const aCocher = [...(appli.config.faits ?? [])];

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
        annule: c.annule, modifie: c.modifie, couleur: CD.couleurCours?.(c) ?? c.couleur ?? null, devoir: c.devoir, court: appli.court(c.titre),
      }));
  }

  // Le site ne charge son service du cahier qu'à la visite de sa page : avant, la même demande est faite directement.
  const cahierDirect = (id, corps, verbe) => CD.site.attendre(CD.site.service("http").post(`Eleves/${id}/cahierdetexte`, corps, { params: { verbe } }));
  const absent = (erreur) => /^Disparu du site/.test(erreur?.message);
  appli.devoirsAVenir = async (id) => {
    try { return await cahier.lireAVenir(id); }
    catch (erreur) {
      if (!absent(erreur)) throw erreur;
      return (await cahierDirect(id, {}, "get"))?.data ?? {};
    }
  };
  appli.cocher = async (id, devoir, jour, fait) => {
    try { await cahier.cocher(id, devoir, jour, fait); }
    catch (erreur) {
      if (!absent(erreur)) throw erreur;
      const reponse = await cahierDirect(id, { idDevoirsEffectues: fait ? [devoir] : [], idDevoirsNonEffectues: fait ? [] : [devoir] }, "put");
      if (reponse?.code !== 200) throw new Error("Devoir non coché");
    }
  };

  async function lireDevoirs({ type, id }, droits) {
    if (type !== "E" || !droits.cahier) return [];
    const jours = await appli.devoirsAVenir(id);
    return Object.entries(jours).flatMap(([jour, liste]) => (Array.isArray(liste) ? liste : []).map((d) => ({
      id: String(d.idDevoir), jour, matiere: CD.nomLisible(d.matiere), court: appli.court(d.matiere), interro: Boolean(d.interrogation), fait: Boolean(d.effectue),
    }))).sort((a, b) => a.jour.localeCompare(b.jour));
  }

  async function lireNotes({ compte, type, id }) {
    if (type !== "E" || !module(compte, "NOTES")) return [];
    const reponse = await poster(`eleves/${id}/notes`, { anneeScolaire: "" });
    // Notes masquées par l'établissement : la valeur ne sort pas de la page.
    const visible = reponse?.data?.parametrage?.affichageNote !== false;
    return (reponse?.data?.notes ?? []).map((n) => ({
      id: String(n.id), matiere: CD.nomLisible(n.libelleMatiere), court: appli.court(n.libelleMatiere), valeur: visible ? String(n.valeur ?? "") : "", sur: String(n.noteSur ?? ""), saisie: n.dateSaisie ?? "",
    }));
  }

  /** Avec le service du site, donc sa connexion. Ce qui échoue reste dans l'application pour la prochaine fois. */
  async function cocherFaits() {
    while (aCocher.length) {
      const { eleve, id, jour } = aCocher[0];
      try { await appli.cocher(Number(eleve), Number(id), jour, true); }
      catch (erreur) { CD.signaler(erreur); return; }
      aCocher.shift();
      appli.envoyer("fait", { id: String(id) });
    }
  }

  /** Les modules du menu : l'application les propose en raccourcis. */
  const modules = () => CD.entreesMenu()
    .filter((e) => !e.trait && e.route && e.titre && /^[A-Z_]+$/.test(e.code))
    .map(({ code, titre }) => ({ code, titre }));

  async function lire(compte) {
    const eleves = [];
    for (const personne of personnes(compte)) {
      const droits = cahier.lireDroits(compte, personne.id);
      const eleve = { id: String(personne.id), prenom: personne.prenom ?? "", cochable: droits.cahier && droits.cocher };
      // Non lus : le compteur du menu du site.
      const messages = CD.entreesMenu().find((e) => e.code === "MESSAGERIE");
      if (messages && !eleves.length) eleve.messages = Number(messages.badge) || 0; // boîte du compte : une seule fois
      // Une demande après l'autre, et l'échec de l'une ne retient pas les autres : `null` garde l'ancienne copie.
      for (const [nom, demande] of [["cours", () => lireCours(personne)], ["devoirs", () => lireDevoirs(personne, droits)], ["notes", () => lireNotes(personne)]]) {
        try { eleve[nom] = await demande(); } catch (erreur) { CD.signaler(erreur); eleve[nom] = null; }
      }
      eleves.push(eleve);
    }
    return eleves;
  }

  /** Envoie une copie neuve à l'application. `force` : sans attendre le délai. */
  /** Sur un grand écran, rien n'est demandé si ni le résumé ni la cloche ne sont allumés. */
  const utile = () => appli.plateforme !== "web" || appli.estTelephone() || CD.actif("accueil-resume") || CD.actif("quoi-de-neuf");

  function actualiser(force = true) {
    if (enCours || !utile() || (!force && Date.now() - derniere < DELAI)) return enCours;
    const compte = CD.site.service("comptes").currentUser;
    if (!compte?.id) return null;
    derniere = Date.now();
    enCours = cocherFaits()
      .then(() => lire(compte))
      .then((eleves) => {
        const ok = eleves.some((e) => e.cours || e.devoirs || e.notes);
        if (ok) {
          appli.copie = { version: 1, maj: Date.now(), demo: Boolean(CD.demo), eleves, modules: modules() };
          appli.envoyer("agenda", appli.copie);
          suivis.forEach((fn) => fn());
        }
        appli.envoyer("fini", { ok });
      })
      .catch((erreur) => { CD.signaler(erreur); appli.envoyer("fini", { ok: false }); })
      .finally(() => {
        enCours = null;
        if (aRefaire) { aRefaire = false; actualiser(true); }
      });
    return enCours;
  }

  const suivis = [];
  /** `fn()` à chaque copie neuve, lue dans `appli.copie`. */
  appli.surCopie = (fn) => { suivis.push(fn); };
  appli.actualiser = () => actualiser(true);
  window.CDAppli.actualiser = () => { actualiser(true); };
  window.CDAppli.faits = (liste) => {
    aCocher.push(...liste.filter((f) => !aCocher.some((a) => String(a.id) === String(f.id))));
    if (enCours) aRefaire = true;
    else actualiser(true);
  };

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
    CD.surReglages((ids) => { if (ids.includes("accueil-resume") || ids.includes("quoi-de-neuf")) actualiser(false); });
    setInterval(() => { if (document.visibilityState === "visible") actualiser(false); }, DELAI);
  }));
})();
