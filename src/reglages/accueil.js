/**
 * @fileOverview Bienvenue à la première visite, puis un seul message de remerciement, bien plus tard.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;
  const CLE = "customdirecte.accueil"; // { depuis, visites, derniere, bienvenue, merci }
  const STORE = "https://chromewebstore.google.com/detail/customdirecte/ngibpoegkheookihjcnjihkfhfnglfei";
  const JOUR = 86_400_000;
  // Assez d'usage pour avoir un avis.
  const JOURS_AVANT_MERCI = 14;
  const VISITES_AVANT_MERCI = 10;
  const NOUVELLE_VISITE = 3_600_000; // une heure sans passer sur le site

  const lire = () => ({ depuis: Date.now(), visites: 0, derniere: 0, bienvenue: false, merci: false, ...CD.lireMemoire(CLE, {}) });
  const enregistrer = (changements) => CD.ecrireMemoire(CLE, { ...lire(), ...changements });

  /** Grand choix cliquable : icône, titre, phrase. */
  function creerChoix(icone, titre, texte, action) {
    const bouton = creer("button", { type: "button", className: "cd-choix" }, CD.icone(icone, 22),
      creer("span", {}, creer("b", { textContent: titre }), creer("small", { textContent: texte })), CD.icone("chevron-right", 18));
    bouton.addEventListener("click", action);
    return bouton;
  }

  CD.ouvrirBienvenue = () => {
    let suite = null; // à ouvrir une fois cette fenêtre partie : avant, son fond gris resterait sur la page
    CD.ouvrirFenetre({
      titre: "Bienvenue dans CustomDirecte",
      surFermeture: () => { if (suite) setTimeout(suite); },
      remplir(corps, pied, fermer) {
        corps.classList.add("cd-accueil");
        const aller = (page) => () => { suite = () => CD.ouvrirReglages(page); fermer(); };
        corps.append(
          creer("p", { textContent: "EcoleDirecte s'adapte maintenant à toi. Par quoi veux-tu commencer ?" }),
          creerChoix("palette", "Apparence", "Un thème prêt, clair ou sombre, ou le tien.", aller("apparence")),
          creerChoix("chart-column", "Notes", "Moyennes, simulations, analyse et calculateur du bac.", aller("notes")),
          creerChoix("calendar-days", "Cours et devoirs", "Un emploi du temps plus clair, avec tes devoirs.", aller("cours")),
          creerChoix("house", "Confort", "Plus de place à l'écran et un menu rangé à ta façon.", aller("confort")),
          creer("p", { className: "cd-aide", textContent: "Tu retrouves ces réglages quand tu veux : clique sur « CustomDirecte » dans le menu de gauche." }),
          creer("p", { className: "cd-avis" }, CD.icone("info", 18), creer("span", { textContent: "CustomDirecte change seulement l'affichage d'EcoleDirecte. Les notes et moyennes officielles restent celles de ton établissement. Tu es responsable de l'utilisation que tu fais de l'extension." })));
        pied.append(creerAction("Plus tard", fermer), creerAction("Découvrir les réglages", aller(), "btn-primary ms-auto"));
      },
    });
  };

  async function partager(message) {
    const texte = "J'utilise CustomDirecte pour améliorer EcoleDirecte :";
    try {
      if (navigator.share) { await navigator.share({ title: "CustomDirecte", text: texte, url: STORE }); return; }
      await navigator.clipboard.writeText(`${texte} ${STORE}`);
      message.textContent = "Lien copié. Colle-le où tu veux.";
    } catch (erreur) {
      if (erreur.name !== "AbortError") message.textContent = `Voici le lien à partager : ${STORE}`;
    }
  }

  CD.ouvrirMerci = () => CD.ouvrirFenetre({
    titre: "Merci d'utiliser CustomDirecte",
    remplir(corps, pied, fermer) {
      corps.classList.add("cd-accueil");
      const message = creer("p", { className: "cd-aide", role: "status" });
      corps.append(
        creer("p", { textContent: "CustomDirecte est gratuit et vit grâce aux élèves qui en parlent. Si l'extension te sert, tu peux l'aider en une minute." }),
        creerChoix("star", "Donner mon avis sur Chrome", "Ouvre la page de l'extension dans un nouvel onglet.", () => open(`${STORE}/reviews`, "_blank", "noopener")),
        creerChoix("message-square", "Partager à mes amis", "Envoie-leur le lien pour l'installer.", () => partager(message)),
        message);
      pied.append(creer("p", { className: "cd-aide", textContent: "Ce message ne reviendra pas." }), creerAction("Fermer", fermer, "btn-primary ms-auto"));
    },
  });

  /** Vrai quand l'élève est connecté et que rien d'autre n'est ouvert. */
  const libre = () => document.visibilityState === "visible" && !document.querySelector("modal-container")
    && CD.entreesMenu().some((e) => !e.trait && !e.code.startsWith("cd-"));

  CD.site.quandPret(() => CD.site.dehors(() => {
    const attente = setInterval(() => {
      if (!libre()) return;
      clearInterval(attente);
      const { depuis, visites, derniere, bienvenue, merci } = lire();
      const total = visites + (Date.now() - derniere > NOUVELLE_VISITE ? 1 : 0);
      enregistrer({ depuis, visites: total, derniere: Date.now() });
      if (!bienvenue) {
        enregistrer({ bienvenue: true });
        CD.ouvrirBienvenue();
      } else if (!merci && total >= VISITES_AVANT_MERCI && Date.now() - depuis >= JOURS_AVANT_MERCI * JOUR) {
        enregistrer({ merci: true });
        CD.ouvrirMerci();
      }
    }, 1500);
  }));
})();
