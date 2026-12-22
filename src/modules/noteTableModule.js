log.script("MODULES/NOTETABLEMODULE.JS");

/**
 * @fileOverview Module tableau des notes : recalcul des moyennes, notes custom, tooltips Tippy.
 * @author Bastian NOEL
 * @author Viktorabe
 */

var noteTableModule = {
  groupId: "notesTable",
  _observer: null,
  _params: {},
  _reports: new WeakMap(),
  _table: null,
  _tippyState: false,
  _containerSelector: ".encart-notes, #encart-notes",

  /** Suit le rendu Angular, y compris si le tableau existe déjà au démarrage. */
  start(params) {
    this._params = params;
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) document.documentElement.setAttribute(key, value);
    }

    this._observer?.disconnect();
    this._setupCSS();
    this._injectTippy();

    const selector = this._containerSelector + ", #encart-moyennes";
    this._observer = new MutationObserver((mutations) => {
      if (this._table && !this._table.isConnected) {
        this._table = null;
        if (this._tippyState) window.postMessage("tippy-noteEvent-disable", "*");
        document.querySelector(".cd-modal-overlay")?.remove();
      }
      const changed = mutations.some(({ target, addedNodes }) => {
        const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
        if (element?.closest(selector)) return true;
        return [...addedNodes].some((node) => node.matches?.(selector) || node.querySelector?.(selector));
      });
      if (changed) this._refresh();
    });
    this._refresh();
  },

  _refresh() {
    if (!this._observer) return;
    // Nos propres ajouts ne doivent jamais déclencher un second calcul.
    this._observer.disconnect();
    try {
      // Les onglets « Moyennes » et « Évaluations » sont rendus à tour de rôle.
      // Lire seulement l'onglet consulté, sans changer de vue à la place de l'élève.
      const reportOwner = (element) => element?.closest("ed-eleve-notes-template") || element?.closest("ed-une-periode, #unePeriode");
      const report = document.querySelector("#encart-moyennes table");
      const owner = reportOwner(report);
      if (owner) this._reports.set(owner, { context: getSimulationPrefix(), data: this._averageTableAnalysis(report) });

      const container = document.querySelector(this._containerSelector);
      if (!container) return;
      this._restore(container);
      const table = container.querySelector("table");
      const header = table?.tHead?.rows[0];
      if (!header?.querySelector(".discipline") || !header.querySelector(".notes") || !table.tBodies[0]) return;
      this._table = table;
      const cached = this._reports.get(reportOwner(container));
      this._calculator(container, cached && cached.context === getSimulationPrefix() ? cached.data : undefined);
    } catch (error) {
      log.error("NOTETABLE", `Erreur lors du recalcul : ${error}`);
    } finally {
      this._observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  },

  /** Conserver les nœuds natifs et leurs événements, notamment l'ouverture du détail. */
  _restore(container) {
    container.querySelectorAll(".cd-edit-note-wrapper").forEach((wrapper) => {
      const button = wrapper.querySelector(":scope > button:not(.cd-edit-note-btn, .cd-reset-note-btn)");
      if (button) wrapper.replaceWith(button);
      else wrapper.remove();
    });
    container.querySelectorAll(
      ".cd-injected, .cd-custom-subject-row, .cd-custom-note-wrapper, .cd-add-note-btn, .cd-clear-notes-btn, .cd-global-clear-wrapper, .cd-bac-calculator-btn"
    ).forEach((node) => node.remove());
    container.querySelector("table.newTable")?.classList.remove("newTable");
  },

  onParamChange(paramId, newValue) {
    this._params[paramId] = newValue;
    document.documentElement.setAttribute(paramId, newValue);
    if (paramId === "AveragesInfluenceTooltips") this._syncTooltips();
    else if (paramId !== "AveragesColorIndicator") {
      if (paramId === "customNotesEnabled" && !newValue) document.querySelector(".cd-modal-overlay")?.remove();
      this._refresh();
    }
  },

  _syncTooltips() {
    const enabled = this._observer && this._params.AveragesInfluenceTooltips !== "none";
    window.postMessage(enabled ? "tippy-noteEvent-enable" : "tippy-noteEvent-disable", "*");
  },

  /* ─── CSS injection ─────────────────────────────────── */

  /**
   * Injecte la feuille de style CSS des notes et matières custom dans le <head>.
   * Protégé contre les injections multiples via un id unique.
   */
  _setupCSS() {
    if (document.getElementById("cd-custom-note-css")) return;
    const s = document.createElement("style");
    s.id = "cd-custom-note-css";
    s.textContent = `
      .cd-custom-note-wrapper { position: relative; display: inline-block; margin: 1px 4px; vertical-align: middle; }
      .cd-custom-note-wrapper button.cd-custom-note-btn { opacity: 0.5; filter: grayscale(20%); cursor: default; border: none; background: none; padding: 0; }
      .cd-custom-note-delete {
        position: absolute; top: -5px; right: -5px;
        width: 13px; height: 13px; border-radius: 50%; border: none;
        background: var(--primary-color); color: white;
        cursor: pointer; padding: 0;
        display: flex; align-items: center; justify-content: center;
        opacity: 0; transition: opacity 0.15s; z-index: 10;
      }
      .cd-custom-note-wrapper:hover .cd-custom-note-delete { opacity: 1; }
      .cd-add-note-btn {
        display: inline-flex; align-items: center; justify-content: center;
        width: 18px; height: 18px; border-radius: 50%;
        border: 2px solid var(--primary-color); background: transparent; color: var(--primary-color);
        cursor: pointer; padding: 0; margin-left: 4px; vertical-align: middle; transition: all 0.15s;
      }
      .cd-add-note-btn:hover { background: var(--primary-color); color: white; }
      .cd-clear-notes-btn {
        display: inline-flex; align-items: center; justify-content: center;
        width: 18px; height: 18px; border-radius: 50%;
        border: 2px solid var(--primary-color); background: transparent; color: var(--primary-color);
        cursor: pointer; padding: 0; margin-left: 2px; vertical-align: middle; transition: all 0.15s;
      }
      .cd-clear-notes-btn:hover { background: var(--primary-color); color: white; }
      .cd-modal-confirm-msg { margin: 0 0 16px; font-size: 13px; }
      .cd-global-clear-wrapper { display: flex; justify-content: flex-end; margin-top: 8px; }
      .cd-global-clear-btn {
        display: inline-flex; align-items: center;
        padding: 4px 14px; border-radius: 999px; border: none;
        cursor: pointer; font-size: 11px; font-weight: 600;
        font-family: inherit; transition: all 0.15s;
        background: var(--smalldark-placeholder-color); color: inherit;
      }
      .cd-global-clear-btn:hover { background: var(--dark-placeholder-color); }
      .cd-bac-calculator-btn {
        display: inline-flex; align-items: center; justify-content: center;
        margin: 8px 0 0 auto; padding: 6px 14px; border: 0; border-radius: 999px;
        color: #fff; background: var(--primary-color); cursor: pointer;
        font: inherit; font-size: 12px; font-weight: 600;
      }
      .cd-bac-calculator-btn:hover { filter: brightness(.92); }
      .cd-bac-draggable-average { cursor: grab; }
      .cd-bac-draggable-average:active, .cd-bac-dragging-average { cursor: grabbing; opacity: .65; }
      .cd-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 99999; display: flex; align-items: center; justify-content: center; }
      @keyframes cd-animate-pop { 0% { opacity: 0; transform: scale(0.5, 0.5); } 100% { opacity: 1; transform: scale(1, 1); } }
      .cd-modal { background: var(--body-color); border-radius: var(--table-radius); padding: 24px 28px; min-width: 300px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); animation: cd-animate-pop 0.5s cubic-bezier(0.26, 0.53, 0.74, 1.48); }
      .cd-modal h3 { margin: 0 0 4px; color: var(--primary-color); font-size: 15px; font-weight: 700; }
      .cd-modal-subject { margin: 0 0 16px; font-size: 12px; color: var(--dark-placeholder-color); }
      .cd-modal-row { display: flex; gap: 8px; align-items: flex-end; }
      .cd-modal-field { display: flex; flex-direction: column; gap: 4px; }
      .cd-modal-field label { font-size: 10px; color: var(--dark-placeholder-color); font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
      .cd-modal-field input { width: 64px; padding: 7px 8px; border: 1.5px solid var(--smalldark-placeholder-color); border-radius: var(--borderRadius-thin); font-size: 14px; text-align: center; outline: none; transition: border-color 0.15s; font-family: inherit; background: var(--light-placeholder-color); color: inherit; }
      .cd-modal-field input:focus { border-color: var(--primary-color); }
      .cd-modal-sep { font-size: 22px; color: var(--dark-placeholder-color); padding-bottom: 3px; font-weight: 300; }
      .cd-modal-coef-wrap { margin-left: 8px; }
      .cd-modal-error { color: var(--primary-color); font-size: 11px; margin-top: 8px; display: none; }
      .cd-modal-actions { display: flex; gap: 8px; margin-top: 16px; justify-content: flex-end; }
      .cd-modal-btn { padding: 8px 20px; border-radius: 999px; border: none; cursor: pointer; font-size: 13px; font-weight: 600; transition: all 0.15s; font-family: inherit; }
      .cd-modal-btn-primary { background: var(--primary-color); color: white; }
      .cd-modal-btn-primary:hover { background: var(--smalldark-primary-color); }
      .cd-modal-btn-secondary { background: var(--smalldark-placeholder-color); color: inherit; }
      .cd-modal-btn-secondary:hover { background: var(--dark-placeholder-color); }
      .cd-add-subject-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 4px 14px; border-radius: 999px;
        border: 1.5px solid var(--primary-color); background: transparent; color: var(--primary-color);
        cursor: pointer; font-size: 11px; font-weight: 600; font-family: inherit; transition: all 0.15s;
      }
      .cd-add-subject-btn:hover { background: var(--primary-color); color: white; }
      .cd-subject-delete-btn {
        display: inline-flex; align-items: center; justify-content: center;
        width: 18px; height: 18px; border-radius: 50%;
        border: 2px solid var(--primary-color); background: transparent; color: var(--primary-color);
        cursor: pointer; padding: 0; margin-left: 6px; vertical-align: middle; transition: all 0.15s;
      }
      .cd-subject-delete-btn:hover { background: var(--primary-color); color: white; }
      .cd-custom-subject-badge {
        display: inline-block; font-size: 9px; font-weight: 700;
        color: var(--primary-color); border: 1px solid var(--primary-color);
        border-radius: 3px; padding: 1px 4px; margin-left: 6px; opacity: 0.7; vertical-align: middle;
      }
      .cd-edit-note-wrapper { position: relative; display: inline-block; }
      .cd-edit-note-btn {
        position: absolute; top: -5px; left: -5px;
        width: 13px; height: 13px; border-radius: 50%; border: none;
        background: var(--primary-color); color: white;
        cursor: pointer; padding: 0;
        display: flex; align-items: center; justify-content: center;
        opacity: 0; transition: opacity 0.15s; z-index: 10;
      }
      .cd-edit-note-wrapper:hover .cd-edit-note-btn { opacity: 1; }
      .cd-reset-note-btn {
        position: absolute; top: -5px; right: -5px;
        width: 13px; height: 13px; border-radius: 50%; border: none;
        background: var(--smalldark-placeholder-color); color: var(--primary-color);
        cursor: pointer; padding: 0;
        display: flex; align-items: center; justify-content: center;
        opacity: 0; transition: opacity 0.15s; z-index: 10;
      }
      .cd-edit-note-wrapper:hover .cd-reset-note-btn { opacity: 1; }
      .cd-note-modified > button { outline: 1.5px solid var(--primary-color); border-radius: 3px; }
      .cd-reset-all-mods-btn {
        display: inline-flex; align-items: center;
        padding: 4px 14px; border-radius: 999px; border: none;
        cursor: pointer; font-size: 11px; font-weight: 600; font-family: inherit; transition: all 0.15s;
        background: var(--smalldark-placeholder-color); color: inherit;
      }
      .cd-reset-all-mods-btn:hover { background: var(--dark-placeholder-color); }
      .cd-custom-data-switch-label {
        display: flex; align-items: center; gap: 7px;
        cursor: pointer; font-size: 11px; font-weight: 600; margin-right: auto; user-select: none;
      }
      .cd-custom-data-switch-label input[type="checkbox"] { position: absolute; opacity: 0; width: 0; height: 0; }
      .cd-custom-data-switch-track {
        position: relative; display: inline-block;
        width: 28px; height: 16px;
        background: var(--smalldark-placeholder-color); border-radius: 16px; transition: background 0.2s; flex-shrink: 0;
      }
      .cd-custom-data-switch-track::before {
        content: ""; position: absolute;
        width: 12px; height: 12px; left: 2px; top: 2px;
        background: white; border-radius: 50%; transition: transform 0.2s;
      }
      .cd-custom-data-switch-label input:checked ~ .cd-custom-data-switch-track { background: var(--primary-color); }
      .cd-custom-data-switch-label input:checked ~ .cd-custom-data-switch-track::before { transform: translateX(12px); }
    `;
    document.head.appendChild(s);
    log.debug("NOTETABLE", "CSS custom notes injecté");
  },

  /* ─── Tippy injection ───────────────────────────────── */

  /**
   * Injecte le script tippy.js dans le <head>.
   * _tippyState est positionné à true immédiatement (optimiste) et corrigé à false sur erreur.
   */
  _injectTippy() {
    if (this._tippyState) return;
    try {
      const tippyScript = document.createElement("script");
      tippyScript.src = browser.runtime.getURL("/scripts/tippy.js");
      this._tippyState = true;
      tippyScript.onload = () => {
        this._syncTooltips();
      };
      tippyScript.onerror = () => {
        this._tippyState = false;
        log.warn("NOTETABLE", "Erreur chargement tippy.js");
      };
      document.head.appendChild(tippyScript);
      log.debug("NOTETABLE", "tippy.js injecté");
    } catch (err) {
      this._tippyState = false;
      log.warn("NOTETABLE", `Erreur injection tippy.js : ${err}`);
    }
  },

  /** Nombres affichés au format français, à l'exclusion des appréciations et statuts. */
  _number(text) {
    const raw = String(text ?? "").trim().replace(",", ".");
    return /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  },

  // ÉcoleDirecte laisse la cellule vide pour un coefficient nul. Une colonne
  // complètement absente signifie en revanche que le coefficient est inconnu.
  _subjectCoef(cell) {
    if (cell && !cell.textContent.trim() && cell.closest("ed-une-periode, .encart-notes")) return 0;
    return this._number(cell?.textContent);
  },

  /** Les deux vues partagent la hiérarchie des matières, mais pas les colonnes.
   * Identifier par exemple « Anglais / Oral » séparément de « Espagnol / Oral ». */
  _subjects(table) {
    const subjects = [];
    const occurrences = new Map();
    let master = null;
    for (const row of table.tBodies[0]?.rows ?? []) {
      if (row.classList.contains("groupematiere")) continue;
      const name = row.querySelector(".nommatiere, .libellediscipline")?.textContent.trim();
      if (!name) continue;
      const parent = row.classList.contains("secondary") ? master : null;
      const title = parent ? `${parent.title} / ${name}` : name;
      const occurrence = (occurrences.get(title) || 0) + 1;
      occurrences.set(title, occurrence);
      const key = occurrence === 1 ? title : `${title} (${occurrence})`;
      const subject = { row, title: key, key, parent, grades: [] };
      if (!parent) master = row.classList.contains("master") ? subject : null;
      subjects.push(subject);
    }
    return subjects;
  },

  _averageTableAnalysis(table) {
    const lines = Object.create(null);
    for (const { row, key } of this._subjects(table)) {
      // Min et max portent aussi la classe « moyenneclasse » dans le nouveau relevé.
      const classCell = row.querySelector('.moyenneclasse[headers~="colClasseMoy"], .moyenneclasse:not([headers])');
      lines[key] = {
        average: this._number(row.querySelector(".moyenneeleve")?.textContent),
        classAverage: this._number(classCell?.textContent),
        coef: this._subjectCoef(row.querySelector("td.coef")),
      };
    }
    return lines;
  },

  /** Le lecteur d'écran répète la note hors de .valeur, ne pas la compter deux fois. */
  _readNote(button) {
    const value = button.querySelector(":scope > .valeur");
    if (!value) return null;
    // Les notes entre parenthèses sont signalées non significatives par ÉcoleDirecte.
    if ([...button.children].some((child) => child.textContent.trim() === "(")) return null;
    const text = [...value.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    const note = this._number(text?.textContent);
    const scale = value.querySelector(".quotien, sub");
    const weight = value.querySelector(".coef, sup");
    const sur = scale ? this._number(scale.textContent.replace("/", "")) : 20;
    const coef = weight ? this._number(weight.textContent.replace(/[()]/g, "")) : 1;
    return Number.isFinite(note) && sur > 0 && coef > 0 ? { note, sur, coef } : null;
  },

  _noteValue({ note, sur, coef }) {
    const value = document.createElement("span");
    value.className = "valeur cd-injected";
    value.textContent = String(note).replace(".", ",");
    if (sur !== 20) {
      const scale = document.createElement("sub");
      scale.className = "quotien";
      scale.textContent = "/" + String(sur).replace(".", ",");
      value.appendChild(scale);
    }
    if (coef !== 1) {
      const weight = document.createElement("sup");
      weight.className = "coef";
      weight.textContent = "(" + String(coef).replace(".", ",") + ")";
      value.appendChild(weight);
    }
    return value;
  },

  /** Les colonnes coefficient et moyenne sont optionnelles selon l'établissement. */
  _prepareColumns(table, report, subjects) {
    const header = table.tHead.rows[0];
    const ensureColumn = (name, label, after) => {
      const existing = header.querySelector("." + name);
      if (existing) return existing;
      const th = document.createElement("th");
      th.className = name + " cd-injected";
      th.scope = "col";
      th.textContent = label;
      after.after(th);
      for (const { row, key } of subjects) {
        const cell = row.insertCell(th.cellIndex);
        cell.className = name + " cd-injected";
        const coef = report?.[key]?.coef;
        if (name === "coef") cell.textContent = Number.isFinite(coef) ? String(coef).replace(".", ",") : "1";
        if (name === "moyenneclasse" && Number.isFinite(report?.[key]?.classAverage)) {
          cell.textContent = hundredthRound(report[key].classAverage);
        }
      }
      return th;
    };

    let previous = header.querySelector(".discipline");
    if (this._params.AveragesPerSubjectDisplay) previous = ensureColumn("coef", "Coef.", previous);
    if (this._params.ClassAveragesDisplay && Object.values(report ?? {}).some((item) => Number.isFinite(item.classAverage))) {
      previous = ensureColumn("moyenneclasse", "Classe", previous);
    }
    if (this._params.AveragesPerSubjectDisplay) ensureColumn("relevemoyenne", "Moyennes", previous);
    const columns = {};
    for (const name of ["discipline", "coef", "moyenneclasse", "relevemoyenne", "notes"]) {
      columns[name] = header.querySelector("." + name)?.cellIndex;
    }
    return columns;
  },

  _calculator(tableParent, averageTableInfos) {
    const p = this._params;
    const cdCustomNotesEnabled = p.customNotesEnabled !== false;
    const refreshNotes = () => this._refresh();
    const gradeTable = tableParent.querySelector("table");
    gradeTable.classList.add("newTable");
    const subjects = this._subjects(gradeTable);
    const columns = this._prepareColumns(gradeTable, averageTableInfos, subjects);

    if (p["bacCalculator"] !== false) {
      const calculatorButton = document.createElement("button");
      calculatorButton.type = "button";
      calculatorButton.className = "cd-bac-calculator-btn";
      calculatorButton.textContent = "Ouvrir le calculateur du bac";
      calculatorButton.addEventListener("click", () => {
        browserRuntime.sendMessage({ type: "CD_OPEN_BAC_CALCULATOR" }).catch((error) => log.warn("NOTETABLE", `Ouverture du calculateur impossible : ${error}`));
      });
      tableParent.appendChild(calculatorButton);
    }

    const cdWrapper = document.createElement("div");
    cdWrapper.className = "cd-global-clear-wrapper";

    if (cdCustomNotesEnabled) {
      const cdSwitchLabel = document.createElement("span");
      cdSwitchLabel.className = "cd-custom-data-switch-label";
      cdSwitchLabel.textContent = "Notes custom activées";
      cdWrapper.appendChild(cdSwitchLabel);
    }

    const cdCustomSubjectsList = cdCustomNotesEnabled ? getCustomSubjects() : [];

    const cdAddSubjectBtn = document.createElement("button");
    cdAddSubjectBtn.type = "button";
    cdAddSubjectBtn.className = "cd-add-subject-btn";
    cdAddSubjectBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" style="pointer-events:none"><line x1="5" y1="1" x2="5" y2="9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><line x1="1" y1="5" x2="9" y2="5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg> Nouvelle matière custom';
    cdAddSubjectBtn.addEventListener("click", () => {
      openAddSubjectModal(subjects, refreshNotes);
    });
    if (cdCustomNotesEnabled) cdWrapper.appendChild(cdAddSubjectBtn);

    const cdAllKeys = cdCustomNotesEnabled ? getSimulationKeys("customNotes_") : [];
    const cdTotalCount = cdAllKeys.reduce((sum, k) => {
      try {
        return sum + JSON.parse(localStorage.getItem(k) || "[]").length;
      } catch {
        return sum;
      }
    }, 0);
    if (cdTotalCount > 0) {
      const cdSubjectCount = cdAllKeys.filter((k) => {
        try {
          return JSON.parse(localStorage.getItem(k) || "[]").length > 0;
        } catch {
          return false;
        }
      }).length;
      const cdGlobalClearBtn = document.createElement("button");
      cdGlobalClearBtn.type = "button";
      cdGlobalClearBtn.className = "cd-global-clear-btn";
      cdGlobalClearBtn.textContent = `Supprimer toutes les notes custom (${cdTotalCount})`;
      cdGlobalClearBtn.addEventListener("click", () => {
        openClearAllNotesModal(cdTotalCount, cdSubjectCount, () => {
          cdAllKeys.forEach((k) => localStorage.removeItem(k));
          refreshNotes();
        });
      });
      cdWrapper.appendChild(cdGlobalClearBtn);
    }

    const cdModAllKeys = cdCustomNotesEnabled ? getSimulationKeys("modifiedNotes_") : [];
    const cdTotalMods = cdModAllKeys.reduce((sum, k) => {
      try {
        return sum + Object.keys(JSON.parse(localStorage.getItem(k) || "{}")).length;
      } catch {
        return sum;
      }
    }, 0);
    if (cdTotalMods > 0) {
      const cdResetAllModsBtn = document.createElement("button");
      cdResetAllModsBtn.type = "button";
      cdResetAllModsBtn.className = "cd-reset-all-mods-btn";
      cdResetAllModsBtn.textContent = `Rétablir toutes les notes modifiées (${cdTotalMods})`;
      cdResetAllModsBtn.addEventListener("click", () => {
        openResetAllModsModal(cdTotalMods, () => {
          cdModAllKeys.forEach((k) => localStorage.removeItem(k));
          refreshNotes();
        });
      });
      cdWrapper.appendChild(cdResetAllModsBtn);
    }

    if (cdWrapper.children.length > 0) gradeTable.after(cdWrapper);

    /* ── Custom subject rows ── */
    cdCustomSubjectsList.forEach((subject) => {
      const tr = document.createElement("tr");
      tr.className = "ng-star-inserted cd-custom-subject-row";
      const totalCols = gradeTable.tHead.rows[0].cells.length;
      for (let i = 0; i < totalCols; i++) tr.insertCell(i).className = "ng-star-inserted";

      const { discipline: disCol, coef: coefCol, notes: notesCol, relevemoyenne: avgCol, moyenneclasse: classAvgCol } = columns;

      tr.cells[disCol].classList.add("discipline");
      const nameSpan = document.createElement("span");
      nameSpan.className = "nommatiere ng-star-inserted";
      nameSpan.textContent = subject.name;
      tr.cells[disCol].appendChild(nameSpan);
      const badge = document.createElement("span");
      badge.className = "cd-custom-subject-badge";
      badge.textContent = "custom";
      tr.cells[disCol].appendChild(badge);

      const csDelBtn = document.createElement("button");
      csDelBtn.type = "button";
      csDelBtn.className = "cd-subject-delete-btn";
      csDelBtn.title = "Supprimer cette matière";
      csDelBtn.innerHTML = '<svg width="9" height="9" viewBox="0 0 9 9" fill="none" style="pointer-events:none"><line x1="1.5" y1="1.5" x2="7.5" y2="7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><line x1="7.5" y1="1.5" x2="1.5" y2="7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
      const capturedName = subject.name;
      csDelBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDeleteSubjectModal(capturedName, () => {
          const subs = getCustomSubjects();
          const idx = subs.findIndex((s) => s.name === capturedName);
          if (idx !== -1) subs.splice(idx, 1);
          saveCustomSubjects(subs);
          removeCustomNotes(capturedName);
          refreshNotes();
        });
      });
      tr.cells[disCol].appendChild(csDelBtn);

      if (coefCol !== undefined) {
        tr.cells[coefCol].classList.add("coef");
        const coefSpan = document.createElement("span");
        coefSpan.className = "ng-star-inserted";
        coefSpan.textContent = String(subject.coef);
        tr.cells[coefCol].appendChild(coefSpan);
      }
      if (notesCol !== undefined) tr.cells[notesCol].classList.add("notes");
      if (avgCol !== undefined) tr.cells[avgCol].classList.add("relevemoyenne");
      if (classAvgCol !== undefined) tr.cells[classAvgCol].classList.add("moyenneclasse");

      gradeTable.tBodies[0].appendChild(tr);
      subjects.push({ row: tr, title: subject.name, key: subject.name, coef: subject.coef, grades: [] });
    });

    for (const subject of subjects) {
      const { row, key } = subject;
      const cell = row.cells[columns.notes];
      if (!cell) continue;
      const info = averageTableInfos?.[key];
      subject.averageCell = row.cells[columns.relevemoyenne];
      const nativeAverage = this._number(subject.averageCell?.textContent);
      const coef = this._subjectCoef(row.cells[columns.coef]);
      subject.official = Number.isFinite(nativeAverage) ? nativeAverage : info?.average;
      subject.coef ??= Number.isFinite(coef) ? coef : Number.isFinite(info?.coef) ? info.coef : 1;

      const mods = cdCustomNotesEnabled ? getModifiedNotes(key) : {};
      const occurrences = new Map();
      const addGrade = ({ note, sur, coef }) => {
        if (Number.isFinite(note) && sur > 0 && coef > 0) subject.grades.push([note * 20 / sur, coef]);
      };
      [...cell.querySelectorAll("button")].forEach((button) => {
        const original = this._readNote(button);
        if (!original) return;
        // Une nouvelle évaluation peut être insérée avant une note modifiée.
        // Seuls le titre et les valeurs d'origine affichés servent à la retrouver.
        const identity = JSON.stringify([button.title, original.note, original.sur, original.coef]);
        const occurrence = (occurrences.get(identity) || 0) + 1;
        occurrences.set(identity, occurrence);
        const noteKey = simulationId(identity) + ":" + occurrence;
        const mod = mods[noteKey];
        addGrade(mod || original);
        if (mod) subject.simulated = true;
        if (cdCustomNotesEnabled) this._installEditControls(button, key, noteKey, original, mod, refreshNotes);
      });

      if (cdCustomNotesEnabled) {
        const custom = getCustomNotes(key);
        if (custom.length) subject.simulated = true;
        custom.forEach(addGrade);
        const container = cell.querySelector(":scope > .d-flex") || cell;
        this._installCustomControls(container, key, custom, refreshNotes);
      }
    }

    // Calculer d'abord les sous-matières. Le bloc contribue une seule fois
    // à la moyenne générale, même si sa dernière sous-matière n'a aucune note.
    for (const subject of subjects.reverse()) {
      if (!p.AveragesPerSubjectRecalculation && !subject.simulated && Number.isFinite(subject.official)) {
        subject.average = subject.official;
      } else if (subject.grades.length) {
        subject.average = moyennePondere(subject.grades);
      }
      if (!Number.isFinite(subject.average)) continue;
      if (subject.parent && subject.coef > 0) {
        subject.parent.grades.push([subject.average, subject.coef]);
        if (subject.simulated) subject.parent.simulated = true;
      }
      if (subject.averageCell && (p.AveragesPerSubjectDisplay || subject.simulated || p.AveragesPerSubjectRecalculation)) {
        this._displayAverage(subject);
      }
    }

    const contributors = subjects.filter((s) => !s.parent && s.coef > 0 && Number.isFinite(s.average));
    const average = moyennePondere(contributors.map((s) => [s.average, s.coef]));
    if (p.generalAverageDisplay && (Number.isFinite(average) || !gradeTable.tFoot?.rows.length)) {
      if (!gradeTable.tFoot) gradeTable.createTFoot().classList.add("cd-injected");
      const summary = gradeTable.tFoot.insertRow(0);
      summary.classList.add("cd-injected", "cd-summary");
      const value = summary.insertCell(0);
      value.colSpan = gradeTable.tHead.rows[0].cells.length;
      value.className = "moyennegenerale-valeur averageDisplay";
      value.id = "averageDiv";
      value.textContent = Number.isFinite(average) ? "MOYENNE GÉNÉRALE : " + hundredthRound(average) : "Notes introuvables";
    }

    const total = contributors.reduce((sum, subject) => sum + subject.coef, 0);
    for (const subject of contributors) {
      const span = subject.averageSpan;
      if (!span || total <= subject.coef) continue;
      const influence = (subject.coef * (subject.average - average)) / (total - subject.coef);
      let theme = "verybad";
      if (influence > -0.2) theme = "bad";
      if (influence > -0.07) theme = "neutral";
      if (influence > 0.07) theme = "good";
      if (influence > 0.2) theme = "verygood";
      span.dataset.tippyTheme = theme;
      span.dataset.tippyContent = `<center><span class="tippyText">Influence sur la moyenne générale :<br></span><strong>${influence > 0 ? "+" : ""}${hundredthRound(influence)}</strong></center>`;
      span.classList.add("notesAdvancedInformation", `influence-${theme}`, "influence");
    }
    if (this._tippyState) this._syncTooltips();
    if (Settings.stored?.development?.parameters?.captureTable === true) this._captureSnapshot(tableParent);
  },

  _displayAverage(subject) {
    const { title, average, averageCell } = subject;
    const span = document.createElement("span");
    span.className = "cd-injected cd-average cd-bac-draggable-average";
    span.textContent = hundredthRound(average);
    span.draggable = true;
    span.title = "Glisser cette moyenne vers une case du calculateur BAC";
    span.setAttribute("aria-label", `Moyenne de ${title} : ${hundredthRound(average)}. Glisser vers le calculateur BAC`);
    span.ondragstart = (event) => {
      const payload = JSON.stringify({ subject: title, value: average });
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData("application/x-customdirecte-average", payload);
      event.dataTransfer.setData("text/plain", payload);
      span.classList.add("cd-bac-dragging-average");
    };
    span.ondragend = () => span.classList.remove("cd-bac-dragging-average");
    averageCell.appendChild(span);
    subject.averageSpan = span;
  },

  _installEditControls(btn, cdSubjectName, noteKey, original, mod, refreshNotes) {
    const edWrapper = document.createElement("span");
    edWrapper.className = "cd-edit-note-wrapper" + (mod ? " cd-note-modified" : "");
    btn.before(edWrapper);
    edWrapper.appendChild(btn);
    if (mod) btn.prepend(this._noteValue(mod));
    const { note: origNote, sur: origSur, coef: origCoef } = original;

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "cd-edit-note-btn";
    editBtn.title = "Modifier cette note";
    editBtn.innerHTML = '<svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style="pointer-events:none"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
    editBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openEditNoteModal(cdSubjectName, noteKey, origNote, origSur, origCoef, refreshNotes);
    });
    edWrapper.appendChild(editBtn);

    if (mod) {
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "cd-reset-note-btn";
      resetBtn.title = "Rétablir la note originale";
      resetBtn.innerHTML = '<svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style="pointer-events:none"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>';
      resetBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const m = getModifiedNotes(cdSubjectName);
        delete m[noteKey];
        saveModifiedNotes(cdSubjectName, m);
        refreshNotes();
      });
      edWrapper.appendChild(resetBtn);
    }
  },

  _installCustomControls(cdNotesCell, cdSubjectName, cdExistingNotes, refreshNotes) {
    cdExistingNotes.forEach((cn, cdIndex) => {
      const wrapper = document.createElement("span");
      wrapper.className = "cd-custom-note-wrapper";
      const noteBtn = document.createElement("button");
      noteBtn.type = "button";
      noteBtn.className = "cd-custom-note-btn";
      noteBtn.appendChild(this._noteValue(cn));
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "cd-custom-note-delete";
      delBtn.title = "Supprimer cette note custom";
      delBtn.innerHTML = '<svg width="7" height="7" viewBox="0 0 7 7" fill="none" style="pointer-events:none"><line x1="1" y1="1" x2="6" y2="6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="6" y1="1" x2="1" y2="6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const arr = getCustomNotes(cdSubjectName);
        arr.splice(cdIndex, 1);
        saveCustomNotes(cdSubjectName, arr);
        refreshNotes();
      });
      wrapper.appendChild(noteBtn);
      wrapper.appendChild(delBtn);
      cdNotesCell.appendChild(wrapper);
    });

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "cd-add-note-btn";
    addBtn.title = "Ajouter une note custom";
    addBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" style="pointer-events:none"><line x1="5" y1="1" x2="5" y2="9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><line x1="1" y1="5" x2="9" y2="5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openCustomNoteModal(cdSubjectName, refreshNotes);
    });
    cdNotesCell.appendChild(addBtn);

    if (cdExistingNotes.length > 0) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "cd-clear-notes-btn";
      clearBtn.title = "Supprimer toutes les notes custom";
      clearBtn.innerHTML = '<svg width="9" height="9" viewBox="0 0 9 9" fill="none" style="pointer-events:none"><line x1="1.5" y1="1.5" x2="7.5" y2="7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><line x1="7.5" y1="1.5" x2="1.5" y2="7.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
      clearBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openClearNotesModal(cdSubjectName, cdExistingNotes.length, refreshNotes);
      });
      cdNotesCell.appendChild(clearBtn);
    }
  },

  /**
   * Capture un snapshot HTML anonymisé du tableau des notes et le stocke via log.snap.
   * Les noms de matières et de professeurs sont remplacés par des identifiants génériques.
   * @param {HTMLElement} tableParent - Élément #encart-notes à capturer.
   */
  _captureSnapshot(tableParent) {
    try {
      const clone = tableParent.cloneNode(true);
      clone.querySelectorAll("[aria-label], [title], [label]").forEach((el) => {
        el.removeAttribute("aria-label");
        el.removeAttribute("title");
        el.removeAttribute("label");
      });
      clone.querySelectorAll(".screen-reader").forEach((el) => el.remove());
      let mIdx = 1;
      clone.querySelectorAll(".nommatiere").forEach((el) => {
        el.textContent = `Matière ${mIdx++}`;
      });
      clone.querySelectorAll(".libellediscipline").forEach((el) => {
        el.textContent = `Matière ${mIdx++}`;
      });
      let pIdx = 1;
      clone.querySelectorAll(`[class*="prof"], [class*="enseignant"]`).forEach((el) => {
        el.textContent = `Professeur ${pIdx++}`;
      });
      log.snap("NOTETABLE", clone.outerHTML);
      log.debug("NOTETABLE", "Snapshot HTML capturé et anonymisé");
    } catch (err) {
      log.warn("NOTETABLE", `Erreur capture snapshot : ${err}`);
    }
  },

  _teardown() {
    this._observer?.disconnect();
    this._observer = null;
    this._table = null;
    this._reports = new WeakMap();
    this._syncTooltips();
    document.querySelectorAll(this._containerSelector).forEach((container) => this._restore(container));
    document.querySelector(".cd-modal-overlay")?.remove();
  },
};

/* ═══════════════════════════════════════════════════════
   Modales
   ═══════════════════════════════════════════════════════ */

function openCustomNoteModal(subjectName, onSuccess) {
  log.debug("NOTETABLE", "Modal note custom");
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal">' +
    "<h3>Note custom</h3>" +
    '<p class="cd-modal-subject"></p>' +
    '<div class="cd-modal-row">' +
    '<div class="cd-modal-field"><label>Note</label><input type="number" id="cd-f-note" min="0" step="0.5" value="10"></div>' +
    '<div class="cd-modal-sep">/</div>' +
    '<div class="cd-modal-field"><label>Sur</label><input type="number" id="cd-f-sur" min="1" step="1" value="20"></div>' +
    '<div class="cd-modal-field cd-modal-coef-wrap"><label>Coef.</label><input type="number" id="cd-f-coef" min="0.1" step="0.5" value="1"></div>' +
    "</div>" +
    '<div class="cd-modal-error" id="cd-modal-error"></div>' +
    '<div class="cd-modal-actions">' +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-add">Ajouter</button>' +
    "</div></div>";
  overlay.querySelector(".cd-modal-subject").textContent = subjectName;
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-f-note").focus();
  overlay.querySelector("#cd-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-add").click();
  });
  overlay.querySelector("#cd-add").addEventListener("click", () => {
    const note = parseFloat(overlay.querySelector("#cd-f-note").value);
    const sur = parseFloat(overlay.querySelector("#cd-f-sur").value);
    const coef = parseFloat(overlay.querySelector("#cd-f-coef").value);
    const err = overlay.querySelector("#cd-modal-error");
    if (isNaN(note) || isNaN(sur) || isNaN(coef) || note < 0 || sur <= 0 || coef <= 0) {
      err.textContent = "Valeurs invalides.";
      err.style.display = "block";
      return;
    }
    if (note > sur) {
      err.textContent = `La note ne peut pas dépasser le barème (${sur}).`;
      err.style.display = "block";
      return;
    }
    const arr = getCustomNotes(subjectName);
    arr.push({ note, sur, coef });
    saveCustomNotes(subjectName, arr);
    log.info("NOTETABLE", "Note custom ajoutée");
    overlay.remove();
    onSuccess();
  });
}

function openClearAllNotesModal(totalNotes, subjectCount, onConfirm) {
  log.debug("NOTETABLE", `Modal suppression globale — ${totalNotes} note(s) sur ${subjectCount} matière(s)`);
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal"><h3>Tout supprimer</h3>' +
    '<p class="cd-modal-confirm-msg">' +
    totalNotes +
    " note custom sur " +
    subjectCount +
    " matière custom seront supprimées.</p>" +
    '<div class="cd-modal-actions">' +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-confirm">Supprimer tout</button>' +
    "</div></div>";
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-confirm").click();
  });
  overlay.querySelector("#cd-confirm").addEventListener("click", () => {
    log.info("NOTETABLE", `Suppression globale confirmée — ${totalNotes} note(s)`);
    overlay.remove();
    onConfirm();
  });
}

function openClearNotesModal(subjectName, count, onSuccess) {
  log.debug("NOTETABLE", `Modal suppression notes (${count})`);
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal"><h3>Supprimer tout</h3>' +
    '<p class="cd-modal-subject"></p>' +
    '<p class="cd-modal-confirm-msg">' +
    count +
    " note custom seront supprimées.</p>" +
    '<div class="cd-modal-actions">' +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-confirm">Supprimer</button>' +
    "</div></div>";
  overlay.querySelector(".cd-modal-subject").textContent = subjectName;
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-confirm").click();
  });
  overlay.querySelector("#cd-confirm").addEventListener("click", () => {
    saveCustomNotes(subjectName, []);
    log.info("NOTETABLE", "Notes custom supprimées");
    overlay.remove();
    onSuccess();
  });
}

function openAddSubjectModal(subjectsInTable, onSuccess) {
  log.debug("NOTETABLE", "Modal nouvelle matière custom");
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal"><h3>Nouvelle matière custom</h3>' +
    '<p class="cd-modal-subject">Matière custom</p>' +
    '<div style="display:flex;flex-direction:column;gap:12px;">' +
    '<div class="cd-modal-field"><label>Nom</label><input type="text" id="cd-f-subj-name" placeholder="ex. Philosophie" style="width:180px;text-align:left;"></div>' +
    '<div class="cd-modal-field"><label>Coef.</label><input type="number" id="cd-f-subj-coef" min="0.1" step="0.5" value="1"></div>' +
    '</div><div class="cd-modal-error" id="cd-modal-subj-error"></div>' +
    '<div class="cd-modal-actions">' +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-subj-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-subj-add">Ajouter</button>' +
    "</div></div>";
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-f-subj-name").focus();
  overlay.querySelector("#cd-subj-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-subj-add").click();
  });
  overlay.querySelector("#cd-subj-add").addEventListener("click", () => {
    const name = overlay.querySelector("#cd-f-subj-name").value.trim();
    const coef = parseFloat(overlay.querySelector("#cd-f-subj-coef").value);
    const err = overlay.querySelector("#cd-modal-subj-error");
    if (!name) {
      err.textContent = "Le nom ne peut pas être vide.";
      err.style.display = "block";
      return;
    }
    if (isNaN(coef) || coef <= 0) {
      err.textContent = "Le coefficient doit être supérieur à 0.";
      err.style.display = "block";
      return;
    }
    const subjects = getCustomSubjects();
    const normalize = (label) => label.trim().normalize("NFC").replace(/\s+/g, " ").toLocaleLowerCase("fr");
    const duplicate = (label) => normalize(label) === normalize(name);
    if (subjects.some((s) => duplicate(s.name)) || subjectsInTable.some((s) => duplicate(s.title))) {
      err.textContent = "Une matière avec ce nom existe déjà.";
      err.style.display = "block";
      return;
    }
    subjects.push({ name, coef });
    saveCustomSubjects(subjects);
    log.info("NOTETABLE", "Matière custom ajoutée");
    overlay.remove();
    onSuccess();
  });
}

function openEditNoteModal(subjectName, noteKey, origNote, origSur, origCoef, onSuccess) {
  log.debug("NOTETABLE", "Modal édition note");
  const mods = getModifiedNotes(subjectName);
  const current = mods[noteKey] || { note: origNote, sur: origSur, coef: origCoef };
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal"><h3>Modifier la note</h3>' +
    '<p class="cd-modal-subject"></p>' +
    '<p style="font-size:11px;color:var(--dark-placeholder-color);margin:0 0 12px;">Note originale : <strong>' +
    String(origNote).replace(".", ",") +
    "/" +
    origSur +
    (origCoef !== 1 ? " (coef. " + origCoef + ")" : "") +
    "</strong></p>" +
    '<div class="cd-modal-row">' +
    '<div class="cd-modal-field"><label>Note</label><input type="number" id="cd-f-edit-note" min="0" step="0.5" value="' +
    Number(current.note) +
    '"></div>' +
    '<div class="cd-modal-sep">/</div>' +
    '<div class="cd-modal-field"><label>Sur</label><input type="number" id="cd-f-edit-sur" min="1" step="1" value="' +
    Number(current.sur) +
    '"></div>' +
    '<div class="cd-modal-field cd-modal-coef-wrap"><label>Coef.</label><input type="number" id="cd-f-edit-coef" min="0.1" step="0.5" value="' +
    Number(current.coef) +
    '"></div>' +
    '</div><div class="cd-modal-error" id="cd-edit-modal-error"></div>' +
    '<div class="cd-modal-actions">' +
    (mods[noteKey] ? '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-edit-reset" style="margin-right:auto;">Réinitialiser</button>' : "") +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-edit-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-edit-save">Enregistrer</button>' +
    "</div></div>";
  overlay.querySelector(".cd-modal-subject").textContent = subjectName;
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-f-edit-note").focus();
  overlay.querySelector("#cd-f-edit-note").select();
  overlay.querySelector("#cd-edit-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-edit-save").click();
  });
  if (mods[noteKey]) {
    overlay.querySelector("#cd-edit-reset").addEventListener("click", () => {
      const m = getModifiedNotes(subjectName);
      delete m[noteKey];
      saveModifiedNotes(subjectName, m);
      overlay.remove();
      onSuccess();
    });
  }
  overlay.querySelector("#cd-edit-save").addEventListener("click", () => {
    const note = parseFloat(overlay.querySelector("#cd-f-edit-note").value);
    const sur = parseFloat(overlay.querySelector("#cd-f-edit-sur").value);
    const coef = parseFloat(overlay.querySelector("#cd-f-edit-coef").value);
    const err = overlay.querySelector("#cd-edit-modal-error");
    if (isNaN(note) || isNaN(sur) || isNaN(coef) || note < 0 || sur <= 0 || coef <= 0) {
      err.textContent = "Valeurs invalides.";
      err.style.display = "block";
      return;
    }
    if (note > sur) {
      err.textContent = `La note ne peut pas dépasser le barème (${sur}).`;
      err.style.display = "block";
      return;
    }
    const m = getModifiedNotes(subjectName);
    m[noteKey] = { note, sur, coef };
    saveModifiedNotes(subjectName, m);
    log.info("NOTETABLE", "Note modifiée");
    overlay.remove();
    onSuccess();
  });
}

function openResetAllModsModal(count, onConfirm) {
  log.debug("NOTETABLE", `Modal rétablissement — ${count} modification(s)`);
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal"><h3>Rétablir toutes les notes</h3>' +
    '<p class="cd-modal-confirm-msg">' +
    count +
    " modification" +
    (count > 1 ? "s" : "") +
    " seront annulées.</p>" +
    '<div class="cd-modal-actions">' +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-confirm">Rétablir tout</button>' +
    "</div></div>";
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-confirm").click();
  });
  overlay.querySelector("#cd-confirm").addEventListener("click", () => {
    log.info("NOTETABLE", `Rétablissement global confirmé — ${count} modification(s) annulée(s)`);
    overlay.remove();
    onConfirm();
  });
}

function openDeleteSubjectModal(subjectName, onConfirm) {
  log.debug("NOTETABLE", "Modal suppression matière");
  const overlay = document.createElement("div");
  overlay.className = "cd-modal-overlay";
  overlay.innerHTML =
    '<div class="cd-modal"><h3>Supprimer la matière custom</h3>' +
    '<p class="cd-modal-confirm-msg">La matière custom <strong></strong> et toutes ses notes custom seront supprimées.</p>' +
    '<div class="cd-modal-actions">' +
    '<button class="cd-modal-btn cd-modal-btn-secondary" id="cd-cancel">Annuler</button>' +
    '<button class="cd-modal-btn cd-modal-btn-primary" id="cd-confirm">Supprimer</button>' +
    "</div></div>";
  overlay.querySelector(".cd-modal-confirm-msg strong").textContent = subjectName;
  document.body.appendChild(overlay);
  overlay.querySelector("#cd-cancel").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") overlay.remove();
    if (e.key === "Enter") overlay.querySelector("#cd-confirm").click();
  });
  overlay.querySelector("#cd-confirm").addEventListener("click", () => {
    log.info("NOTETABLE", "Matière custom supprimée");
    overlay.remove();
    onConfirm();
  });
}

ModuleRunner.register(noteTableModule);
