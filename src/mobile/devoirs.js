/**
 * @fileOverview Devoirs au doigt : une liste par échéance, des filtres, la consigne au toucher et le calendrier
 * en panneau. Les données viennent du cahier de textes du site, avec ses droits.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, creerAction, planning, appli } = CD;
  const { cahier } = CD.site;
  const { feuille } = appli.vues;

  const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const format = (d, options) => majuscule(d.toLocaleDateString("fr-FR", options));
  const depuisIso = (jour) => new Date(`${jour.slice(0, 10)}T00:00`);
  const jourLong = (jour) => format(depuisIso(jour), { weekday: "long", day: "numeric", month: "long" });

  /** La page du site, pour y ouvrir un jour : les fichiers se téléchargent là. */
  let pageSite = null;
  cahier.surPage((page) => { pageSite = page; });

  const lireCompte = () => { try { return CD.site.service("comptes").currentUser; } catch { return null; } };

  function couleurDe(devoir) {
    return CD.couleurCours?.({ code: devoir.codeMatiere, titre: CD.nomLisible(devoir.matiere), couleur: null }) ?? "var(--cd-accent)";
  }

  /* ── Détail d'un jour ── */

  function creerTexte(texte) {
    const morceaux = texte.split(/(https?:\/\/[^\s<>"')]+)/);
    return creer("p", { className: "cd-texte" }, ...morceaux.map((m, i) => (i % 2 ? creer("a", { href: m, target: "_blank", rel: "noopener noreferrer", textContent: m }) : m)));
  }

  function creerContenu({ matiere, titre, contenu, puces = [], pied }) {
    const texte = cahier.versTexte(contenu?.contenu);
    const pieces = contenu?.documents?.map((d) => d.libelle).filter(Boolean) ?? [];
    return creer("section", { className: "cd-m-contenu" },
      creer("h3", { textContent: CD.nomLisible(matiere) }),
      creer("p", { className: "cd-m-etiquettes" }, creer("span", { textContent: titre }), ...puces),
      texte ? creerTexte(texte) : creer("p", { className: "cd-aide", textContent: "Pas de consigne écrite." }),
      pieces.length ? creer("ul", { className: "cd-m-pieces", ariaLabel: "Pièces jointes" }, ...pieces.map((p) => creer("li", {}, CD.icone("paperclip", 15), p))) : null,
      pied);
  }

  const puce = (genre, texte) => creer("span", { className: `cd-m-etiquette cd-m-${genre}`, textContent: texte });

  /**
   * Panneau d'un jour du cahier de textes. `seul` : un seul devoir, celui qu'on a touché.
   * @param {{ idEleve: string, jour: string, droits: object, seul?: number, changer: (id, fait) => Promise }} options
   */
  function ouvrirJour({ idEleve, jour, droits, seul, changer }) {
    feuille({
      titre: jourLong(jour),
      classe: "cd-m-detail",
      async remplir(corps, fermer) {
        corps.append(creer("p", { className: "cd-aide", textContent: "Chargement…" }));
        let matieres = [];
        try { ({ matieres = [] } = await cahier.lireJour(idEleve, depuisIso(jour))); }
        catch (erreur) {
          CD.signaler(erreur);
          corps.replaceChildren(creer("p", { className: "cd-aide", textContent: "Le cahier de textes n'a pas pu être lu. Réessaie plus tard." }));
          return;
        }
        const passe = jour < CD.iso(new Date());
        const fichiers = () => {
          const bouton = creerAction("Ouvrir dans EcoleDirecte pour les fichiers", () => {
            fermer();
            appli.vues.origine("devoirs");
            pageSite?.ouvrirJour(depuisIso(jour));
          }, "btn-sm btn-outline-primary");
          return bouton;
        };
        const blocs = matieres.filter((m) => seul === undefined || m.id === seul).flatMap((m) => {
          const faire = m.aFaire;
          const seance = seul === undefined && m.contenuDeSeance && droits.seance && (droits.avance || passe) ? m.contenuDeSeance : null;
          const liste = [];
          if (faire) {
            const donne = faire.donneLe && puce("note", `Donné le ${depuisIso(faire.donneLe).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`);
            let pied = null;
            if (droits.cocher) {
              const bouton = creerAction("", async () => {
                const fait = bouton.ariaPressed !== "true";
                bouton.disabled = true;
                try { await changer(m.id, fait); montrer(fait); }
                catch (erreur) { CD.signaler(erreur); bouton.textContent = "EcoleDirecte n'a pas enregistré"; }
                bouton.disabled = false;
              }, "cd-m-fait");
              const montrer = (fait) => {
                bouton.ariaPressed = String(fait);
                bouton.replaceChildren(CD.icone("circle-check", 18), fait ? "Fait" : "Marquer comme fait");
              };
              montrer(Boolean(faire.effectue));
              pied = bouton;
            }
            liste.push(creerContenu({
              matiere: m.matiere, contenu: faire, titre: m.nomProf?.trim() ?? "",
              puces: [puce(m.interrogation ? "controle" : "devoir", m.interrogation ? "Contrôle" : "Devoir"), donne, faire.rendreEnLigne && puce("modifie", "À rendre en ligne")].filter(Boolean),
              pied: creer("div", { className: "cd-m-actions" }, pied, faire.documents?.length || faire.rendreEnLigne ? fichiers() : null),
            }));
          }
          if (seance && (cahier.versTexte(seance.contenu) || seance.documents?.length)) {
            liste.push(creerContenu({ matiere: m.matiere, contenu: seance, titre: "Fait en classe", pied: seance.documents?.length ? fichiers() : null }));
          }
          return liste;
        });
        corps.replaceChildren(...(blocs.length ? blocs : [creer("p", { className: "cd-aide", textContent: "Rien dans le cahier de textes ce jour-là." })]));
      },
    });
  }

  /* ── Vue ── */

  const FILTRES = { faire: "À faire", controle: "Contrôles", devoir: "Devoirs", faits: "Faits", tous: "Tous" };

  function creerVue(hote, { id, type }) {
    const compte = lireCompte();
    const droits = compte ? cahier.lireDroits(compte, id) : { cahier: false };
    let jours = null; // { "AAAA-MM-JJ": [devoir] }
    let probleme = "";
    let filtre = "faire";
    let matiere = "";

    const barre = creer("div", { className: "cd-m-filtres" });
    const liste = creer("div", { className: "cd-m-devoirs" });
    hote.append(barre, liste, creerAction("Version d'EcoleDirecte", () => appli.vues.origine("devoirs"), "btn-sm btn-link cd-m-large"));

    async function changer(idDevoir, jour, fait) {
      await cahier.cocher(id, idDevoir, jour, fait);
      const d = jours?.[jour]?.find((x) => x.idDevoir === idDevoir);
      if (d) d.effectue = fait;
      dessinerListe();
    }

    const tous = () => Object.entries(jours ?? {}).sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([jour, devoirs]) => (Array.isArray(devoirs) ? devoirs : []).map((d) => ({ ...d, jour })));

    function section(jour) {
      const aujourdhui = new Date();
      const lundi = planning.lundiDe(aujourdhui);
      if (jour < CD.iso(aujourdhui)) return "Avant";
      if (jour === CD.iso(aujourdhui)) return "Aujourd'hui";
      if (jour === CD.iso(planning.decaler(aujourdhui, 1))) return "Demain";
      if (jour < CD.iso(planning.decaler(lundi, 7))) return "Cette semaine";
      if (jour < CD.iso(planning.decaler(lundi, 14))) return "Semaine prochaine";
      return "Plus tard";
    }

    const convient = (d) => (!matiere || d.codeMatiere === matiere) && (
      filtre === "tous" || (filtre === "faits" ? d.effectue : !d.effectue && (filtre === "faire" || (filtre === "controle") === Boolean(d.interrogation))));

    function ligne(d) {
      const nom = CD.nomLisible(d.matiere);
      const case_ = creer("button", { type: "button", className: "cd-m-rond", ariaPressed: String(Boolean(d.effectue)), ariaLabel: `${nom} : fait`, disabled: !droits.cocher }, CD.icone("check", 16));
      case_.addEventListener("click", async () => {
        case_.disabled = true;
        case_.ariaPressed = String(!d.effectue);
        try { await changer(d.idDevoir, d.jour, !d.effectue); }
        catch (erreur) { CD.signaler(erreur); case_.ariaPressed = String(Boolean(d.effectue)); case_.disabled = false; }
      });
      const corps = creer("button", { type: "button", className: "cd-m-devoir-corps" },
        creer("span", { className: "cd-m-devoir-titre" }, creer("b", { textContent: nom }), puce(d.interrogation ? "controle" : "devoir", d.interrogation ? "Contrôle" : "Devoir")),
        creer("span", { className: "cd-m-devoir-infos" },
          creer("span", { className: "cd-m-info" }, CD.icone("calendar-days", 14), format(depuisIso(d.jour), { weekday: "short", day: "numeric", month: "short" })),
          d.rendreEnLigne ? creer("span", { className: "cd-m-info" }, CD.icone("external-link", 14), "En ligne") : null,
          d.documentsAFaire ? creer("span", { className: "cd-m-info" }, CD.icone("paperclip", 14), "Fichiers") : null));
      corps.addEventListener("click", () => ouvrirJour({ idEleve: id, jour: d.jour, droits, seul: d.idDevoir, changer: (_, fait) => changer(d.idDevoir, d.jour, fait) }));
      const element = creer("li", { className: d.effectue ? "cd-m-termine" : "" }, case_, corps);
      element.style.setProperty("--c", couleurDe(d));
      return element;
    }

    function dessinerListe() {
      if (!jours) {
        liste.replaceChildren(creer("p", { className: "cd-m-vide", textContent: probleme || "Chargement…" }));
        return;
      }
      const groupes = new Map();
      for (const d of tous().filter(convient)) {
        const nom = section(d.jour);
        if (!groupes.has(nom)) groupes.set(nom, []);
        groupes.get(nom).push(d);
      }
      liste.replaceChildren(...(groupes.size ? [...groupes].flatMap(([nom, devoirs]) => [
        creer("h2", {}, nom, creer("span", { textContent: devoirs.length })),
        creer("ul", {}, ...devoirs.map(ligne)),
      ]) : [creer("p", { className: "cd-m-vide", textContent: filtre === "faire" ? "Tout est fait." : "Aucun devoir ici." })]));
    }

    function dessinerBarre() {
      const matieres = new Map(tous().map((d) => [d.codeMatiere, CD.nomLisible(d.matiere)]));
      const choix = creer("select", { className: "cd-m-pastille", ariaLabel: "Matière" },
        new Option("Matières", ""), ...[...matieres].sort((a, b) => a[1].localeCompare(b[1])).map(([code, nom]) => new Option(nom, code)));
      choix.value = matiere;
      choix.addEventListener("change", () => { matiere = choix.value; dessinerListe(); });
      const pastilles = Object.entries(FILTRES).map(([cle, texte]) => {
        const bouton = creer("button", { type: "button", className: "cd-m-pastille", textContent: texte, ariaPressed: String(filtre === cle) });
        bouton.addEventListener("click", () => {
          filtre = cle;
          pastilles.forEach((b) => { b.ariaPressed = String(b === bouton); });
          dessinerListe();
        });
        return bouton;
      });
      barre.replaceChildren(
        creer("div", { className: "cd-m-rangee" }, ...pastilles, choix,
          CD.creerBoutonIcone("calendar-days", "Calendrier", ouvrirCalendrier, "cd-m-calendrier-bouton")));
    }

    /* Calendrier */

    function ouvrirCalendrier() {
      let mois = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      feuille({
        titre: "Calendrier",
        classe: "cd-m-calendrier",
        remplir(corps) {
          const dessiner = async () => {
            const debut = planning.lundiDe(mois);
            const fin = planning.decaler(debut, 41);
            let reperes = new Map();
            try { reperes = await cahier.lireReperes(id, debut, fin); } catch (erreur) { CD.signaler(erreur); }
            const fleche = (icone, nom, n) => CD.creerBoutonIcone(icone, nom, () => { mois = new Date(mois.getFullYear(), mois.getMonth() + n, 1); dessiner(); });
            const cases = Array.from({ length: 42 }, (_, i) => {
              const date = planning.decaler(debut, i);
              const jour = CD.iso(date);
              const devoirs = jours?.[jour] ?? [];
              const repere = reperes.get(jour);
              const bouton = creer("button", {
                type: "button",
                className: ["cd-m-case", date.getMonth() !== mois.getMonth() && "cd-m-autre", jour === CD.iso(new Date()) && "cd-aujourdhui"].filter(Boolean).join(" "),
                ariaLabel: format(date, { day: "numeric", month: "long" }),
              }, creer("span", { textContent: date.getDate() }),
                devoirs.length || repere?.total ? creer("i", { className: devoirs.some((d) => d.interrogation) ? "cd-m-controle" : (devoirs.some((d) => !d.effectue) || repere?.reste) ? "cd-m-devoir" : "cd-m-fait" }) : "");
              bouton.addEventListener("click", () => ouvrirJour({ idEleve: id, jour, droits, changer: (idDevoir, fait) => changer(idDevoir, jour, fait) }));
              return bouton;
            });
            corps.replaceChildren(
              creer("div", { className: "cd-m-mois" }, fleche("chevron-left", "Mois précédent", -1), creer("b", { textContent: format(mois, { month: "long", year: "numeric" }) }), fleche("chevron-right", "Mois suivant", 1)),
              creer("div", { className: "cd-m-grille-mois" }, ...["L", "M", "M", "J", "V", "S", "D"].map((t) => creer("small", { textContent: t })), ...cases));
          };
          dessiner();
        },
      });
    }

    function charger() {
      if (type !== "E" || !droits.cahier) {
        probleme = "Le cahier de textes n'est pas activé par ton établissement.";
        dessinerListe();
        return;
      }
      cahier.lireAVenir(id).then((recu) => { jours = recu; dessinerBarre(); dessinerListe(); }).catch((erreur) => {
        CD.signaler(erreur);
        probleme = "Les devoirs n'ont pas pu être lus. Réessaie plus tard.";
        dessinerListe();
      });
    }

    let demande = false;
    return {
      dessiner() {
        dessinerBarre();
        dessinerListe();
        if (!demande) { demande = true; charger(); }
      },
    };
  }

  appli.vues.ajouterPage({ code: "devoirs", adresse: /\/CahierDeTexte\/?$/i, creer: creerVue });
})();
