log.script("MODULES/CUSTOMIZATIONMODULE.JS");

/**
 * @fileOverview Module de personnalisation : injection CSS, DarkReader, attributs HTML.
 * @author Bastian NOEL
 */

var customizationModule = {
  groupId: "customizations",

  setFavicon() {
    if (window.top !== window) return;

    let favicon = document.querySelector('link[rel~="icon"]');
    this._originalIcon = favicon?.cloneNode() ?? null;
    if (!favicon) {
      favicon = document.createElement("link");
      favicon.rel = "icon";
      document.head.appendChild(favicon);
    }
    this._icon = favicon;
    favicon.type = "image/x-icon";
    favicon.href = browser.runtime.getURL("/icons/EcoleDirecte/magenta.ico");
    log.debug("CUSTOMIZATION", "Favicon magenta appliqué");
  },

  /**
   * Démarre le module : synchronise les attributs HTML, injecte le CSS custom et DarkReader.
   * @param {Object} params - Paramètres du groupe "customizations".
   */
  start(params) {
    log.info("CUSTOMIZATION", "Démarrage");

    this.setFavicon();

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) document.documentElement.setAttribute(key, value);
    }
    log.debug("CUSTOMIZATION", `${Object.keys(params).length} attribut(s) HTML synchronisés`);

    if (!document.querySelector("style[data-custom-directe-customizations-css]")) {
      const css = document.createElement("style");
      css.dataset.customDirecteCustomizationsCss = "";
      fetch(browser.runtime.getURL("/styles/customizations.css"))
        .then((r) => r.text())
        .then((d) => { css.innerHTML = d; })
        .catch((err) => log.error("CUSTOMIZATION", `Erreur chargement customizations.css : ${err}`));
      document.head.appendChild(css);
      log.debug("CUSTOMIZATION", "customizations.css injecté");
    }

    if (!this._darkReader) {
      this._darkReader = document.createElement("script");
      this._darkReader.src = browser.runtime.getURL("/scripts/darkreader.js");
      this._darkReader.onload = () => this._syncDarkMode();
      this._darkReader.onerror = () => {
        this._darkReader.remove();
        this._darkReader = null;
        log.error("CUSTOMIZATION", "Échec chargement darkreader.js");
      };
      document.head.appendChild(this._darkReader);
    } else {
      this._syncDarkMode();
    }
    log.info("CUSTOMIZATION", "Démarrage complet");
  },

  _syncDarkMode() {
    const active = document.documentElement.matches('[group-customizations-active][darkmode="true"]');
    window.postMessage(active ? "DarkReader-enable" : "DarkReader-disable", "*");
  },

  _teardown() {
    this._syncDarkMode();
    if (this._originalIcon) this._icon.replaceWith(this._originalIcon);
    else this._icon?.remove();
    for (const key of Object.keys(Settings.stored.customizations.parameters)) {
      document.documentElement.removeAttribute(key);
    }
  },

  /**
   * Réagit à un changement de paramètre : met à jour l'attribut HTML et gère le mode sombre.
   * @param {string} paramId - Identifiant du paramètre modifié.
   * @param {*} newValue - Nouvelle valeur.
   */
  onParamChange(paramId, newValue) {
    document.documentElement.setAttribute(paramId, newValue);
    log.debug("CUSTOMIZATION", `${paramId} → ${newValue}`);
    if (paramId === "darkmode") {
      this._syncDarkMode();
      log.info("CUSTOMIZATION", `Mode sombre ${newValue === true ? "activé" : "désactivé"}`);
    }
  },
};

ModuleRunner.register(customizationModule);
