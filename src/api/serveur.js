/**
 * @fileOverview Réponses du serveur, vues au point de passage unique du site (`HttpClient.post`).
 * Sert au mode démo. L'extension publique ne s'en sert pas et n'envoie jamais rien d'elle-même.
 */

/**
 * @param {(demande: { chemin: string, verbe: string, corps: any }) => ({ donnees: () => any } | { refus: string } | { changer: (reponse: any) => any } | null)} traiter
 *   `donnees` répond sans appeler le serveur, `refus` échoue, `changer` modifie la vraie réponse, `null` laisse passer.
 */
CD.site.intercepter = (traiter) => CD.site.quandPret(() => {
  const Observable = CD.site.lireObservable();
  CD.greffer(CD.site.classe("http").prototype, ({ autour }) => autour("post", (http, [adresse, corps, options], suite) => {
    const decision = traiter({
      chemin: String(adresse).replace(/^https?:\/\/[^/]+\/(v3\/)?/, "").replace(/(\.awp)?(\?.*)?$/, ""),
      verbe: options?.params?.get?.("verbe") ?? "get",
      corps,
    });
    if (!decision) return suite();
    if (decision.refus) return CD.site.refuser(decision.refus, Observable);
    if (decision.changer) return CD.site.transformer(suite(), decision.changer, Observable);
    return CD.site.repondre(() => ({ code: 200, token: "", message: "", data: decision.donnees() }), Observable);
  }));
});
