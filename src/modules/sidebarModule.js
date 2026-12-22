log.script("MODULES/SIDEBARMODULE.JS");

/**
 * @fileOverview Module sidebar : nouveau design, boutons de menu, CSS conditionnel.
 * @author Bastian NOEL
 */

var sidebarModule = {
  groupId: "sidebar",
  _observer: null,
  _legacy: false,
  _options: null,
  _unsubscribe: [],

  start(params) {
    this._teardown();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) this.onParamChange(key, value);
    }

    // Le raccourci et le bouton sous les notes partagent le même réglage.
    const bacCalculator = notesTable.parameters.find((parameter) => parameter.id === "bacCalculator");
    const syncBac = () => {
      const shortcut = this._options?.querySelector("#moreOption-Bac");
      if (shortcut) shortcut.parentElement.hidden = !notesTable.actived || !bacCalculator.value;
    };
    this._unsubscribe = [notesTable.onChange(syncBac), bacCalculator.onChange(syncBac)];

    // Angular peut avoir déjà créé le menu ou le remplacer après une navigation.
    const syncMenu = () => {
      const menu = document.getElementById("container-menu");
      const account = document.getElementById("user-account-link");
      const legacy = !!account && !menu?.closest("dialog.menu-dialog");
      if (menu && this._options?.parentElement === menu && legacy === this._legacy) return;
      if (this._options) this._removeMenu();
      if (!menu) return;

      this._legacy = legacy;
      if (legacy) {
        document.documentElement.classList.add("new-menu");
        menu.style.setProperty("--userName", JSON.stringify(account.textContent.trim()).replace(" ", "\\A "));
      } else {
        menu.classList.add("cd-sidebar-menu");
      }
      this._options = this._buildOptions(menu);
      syncBac();
      menu.appendChild(this._options);
    };

    this._observer = new MutationObserver(syncMenu);
    this._observer.observe(document.documentElement, { subtree: true, childList: true });
    syncMenu();
  },

  _buildOptions(menu) {
    const options = document.createElement("ul");
    options.className = "cd-sidebar-options menuMoreOptions";
    options.setAttribute("aria-label", "CustomDirecte");

    const SVG_COG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>`;
    const SVG_USER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`;
    const SVG_LOGOUT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z"/></svg>`;
    const SVG_BAC = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 7h8M8 12h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1"/></svg>`;

    function addOption(id, svg, label, action) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.id = `moreOption-${id}`;
      button.className = "cd-sidebar-action moreOption";
      button.title = label;
      button.addEventListener("click", () => {
        // En affichage étroit le dialogue natif rend le reste de la page inerte.
        menu.closest("dialog.menu-dialog:modal")?.close();
        action();
      });
      const icon = document.createElement("span");
      icon.className = "menu-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = svg;
      const text = document.createElement("span");
      text.className = "moreOption-label item-name";
      text.textContent = label;
      button.append(icon, text);
      item.appendChild(button);
      options.appendChild(item);
    }

    addOption("Options", SVG_COG, "Personnalisation", () =>
      document.documentElement.classList.add("settings-popup-active")
    );
    addOption("Bac", SVG_BAC, "Calculateur du bac", () =>
      browserRuntime.sendMessage({ type: "CD_OPEN_BAC_CALCULATOR" })
        .catch((error) => log.warn("SIDEBAR", `Ouverture du calculateur impossible : ${error}`))
    );
    // Le nouvel en-tête conserve son propre menu de compte et de déconnexion.
    if (this._legacy) {
      addOption("Account", SVG_USER, "Mon compte", () => document.getElementById("user-account-link")?.click());
      addOption("Deconnexion", SVG_LOGOUT, "Déconnexion", () => document.querySelector(".logout")?.click());
    }
    return options;
  },

  /**
   * Réagit à un changement de paramètre : met à jour l'attribut HTML correspondant.
   * @param {string} paramId - Identifiant du paramètre modifié.
   * @param {*} newValue - Nouvelle valeur.
   */
  onParamChange(paramId, newValue) {
    if (Array.isArray(newValue)) {
      newValue.forEach((v, i) => document.documentElement.setAttribute(paramId.toLowerCase() + i, v));
      log.debug("SIDEBAR", `${paramId}[] → [${newValue.join(", ")}]`);
    } else {
      document.documentElement.setAttribute(paramId, newValue);
      log.debug("SIDEBAR", `${paramId} → ${newValue}`);
    }
  },

  _removeMenu() {
    const menu = this._options?.parentElement;
    if (this._legacy) menu?.style.removeProperty("--userName");
    menu?.classList.remove("cd-sidebar-menu");
    document.documentElement.classList.remove("new-menu");
    this._options?.remove();
    this._options = null;
  },

  _teardown() {
    this._observer?.disconnect();
    this._observer = null;
    this._unsubscribe.forEach((unsubscribe) => unsubscribe());
    this._unsubscribe = [];
    this._removeMenu();
    for (const key of ["sidebarDarkmode", "pinnedSidebar", "hideCustomizationButton", "customizationButton0", "customizationButton1"]) {
      document.documentElement.removeAttribute(key);
    }
  },
};

ModuleRunner.register(sidebarModule);
