const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

// Relevé fictif. Le site omet les barèmes sur 20 et les coefficients de 1.
function note(value, extra = "") {
  return `<button class="btn note" type="button"><span class="valeur"> ${value} ${extra}</span>
    <span class="screen-reader">Note de ${value}</span></button>`;
}

function row(name, grades, extras = "", kind = "") {
  return `<tr class="${kind}"><td class="discipline"><div><span class="nommatiere"><span>${name}</span></span></div></td>
    ${extras}<td class="notes"><div class="d-flex">${grades}</div></td><td class="graph"></td></tr>`;
}

function table(rows, columns = "") {
  return `<table class="table-releve ed-table"><thead><tr><th class="discipline">Matière</th>${columns}
    <th class="notes">Évaluations</th><th class="graph"></th></tr></thead><tbody>${rows}</tbody></table>`;
}

function evaluations(content, period = 0) {
  return `<div id="periode${period}"><ed-une-periode><ed-eleve-evaluations>
    <div class="encart-notes"><div class="tableReleve">${content}</div></div>
  </ed-eleve-evaluations></ed-une-periode></div>`;
}

const grades = table(
  row("Maths", note("7,5", '<sub class="quotien"> /10 <span></span></sub><sup class="coef"> (2) </sup>') +
    note("12") + note("Abs") + note("19", "<sup>(0)</sup>") +
    '<button><span>(</span><span class="valeur">20</span><span>)</span></button>') +
  row("Anglais", note("10"))
);
const menu = '<dialog class="menu-dialog" open><nav id="container-menu"><ed-menu></ed-menu></nav></dialog>';

test("CustomDirecte sur le portail élève et famille", async (t) => {
  const src = path.resolve(__dirname, "../src");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: [`--disable-extensions-except=${src}`, `--load-extension=${src}`],
  });
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  const errors = [];
  const page = context.pages()[0];
  page.on("pageerror", (error) => errors.push(error.message));
  // Aucun accès à ÉcoleDirecte. Retarder le HTML pour que le stockage
  // puisse répondre avant la création du body à document_start.
  const url = "https://www.ecoledirecte.com/E/1/Notes";
  await context.route(/^https?:/, async (route) => {
    if (route.request().url() === url) {
      return route.fulfill({ contentType: "text/html", body: `<!doctype html>
        <head><meta charset="utf-8"><style>.d-flex { display:flex; gap:0.5rem; }</style><script src="/attendre.js"></script></head><body class="ed-profil-eleve">
        ${menu}<main id="main"><ed-eleve-notes-template>${evaluations(grades)}</ed-eleve-notes-template></main></body>` });
    }
    if (route.request().url() === new URL("/attendre.js", url).href) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return route.fulfill({ contentType: "text/javascript", body: "/* chargement */" });
    }
    return route.fulfill({ status: 204 });
  });
  await page.goto(url);

  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const set = (group, changes) => worker.evaluate(async ({ group, changes }) => {
    const { settings } = await chrome.storage.sync.get("settings");
    if (typeof changes === "boolean") settings[group].actived = changes;
    else Object.assign(settings[group].parameters, changes);
    await chrome.storage.sync.set({ settings });
  }, { group, changes });
  const render = (html) => page.locator("ed-eleve-notes-template").evaluate((root, html) => {
    root.innerHTML = html;
  }, html);
  async function checkAverage(expected) {
    await page.waitForFunction((value) => document.querySelector("#averageDiv")?.textContent.endsWith(" " + value), expected);
    assert.equal(await page.locator("#averageDiv").count(), 1);
    assert.equal(await page.locator(".cd-bac-calculator-btn").count(), 1);
  }

  await checkAverage("12");
  assert.deepEqual(await page.locator(".cd-bac-draggable-average").allTextContents(), ["14", "10"]);
  await page.locator(".cd-popup-close").click();
  await page.locator(".notesAdvancedInformation").first().hover();
  await page.locator(".tippy-content").getByText("Influence", { exact: false }).waitFor();

  // Le même composant reçoit un autre tableau, puis les valeurs sont mises à jour en place.
  await render(evaluations(""));
  await page.locator(".tableReleve").evaluate((root, html) => { root.innerHTML = html; }, grades);
  await checkAverage("12");
  const original = page.locator("button.note").first();
  await page.locator(".cd-add-note-btn").first().click();
  await page.fill("#cd-f-note", "18");
  await page.click("#cd-add");
  await checkAverage("12,5");
  await render(evaluations(grades, 1));
  await checkAverage("12");
  await render(evaluations(grades));
  await checkAverage("12,5");
  await page.evaluate(() => history.pushState({}, "", "/F/2/E/3/Notes"));
  await render(evaluations(grades));
  await checkAverage("12");
  await page.evaluate(() => history.pushState({}, "", "/E/1/Notes"));
  await render(evaluations(grades));
  await checkAverage("12,5");
  await set("notesTable", { customNotesEnabled: false });
  await checkAverage("12");
  assert.equal(await page.locator(".cd-add-note-btn").count(), 0);
  await set("notesTable", { customNotesEnabled: true });
  await checkAverage("12,5");
  await page.locator(".cd-custom-note-delete").click();
  await checkAverage("12");
  await original.evaluate((el) => { el.onclick = () => { el.dataset.opened = "true"; }; });
  await page.locator(".cd-edit-note-btn").first().click();
  await page.fill("#cd-f-edit-note", "0");
  await page.click("#cd-edit-save");
  await checkAverage("7");
  await page.click(".cd-reset-note-btn");
  await checkAverage("12");
  await original.click();
  assert.equal(await original.getAttribute("data-opened"), "true");
  await original.evaluate((el) => { el.querySelector(".valeur").firstChild.data = "9"; });
  await checkAverage("13");

  // Un changement de vue recrée ed-une-periode et peut afficher des minima de classe.
  await render(`<div id="periode0"><ed-une-periode><div id="encart-moyennes"><table><tbody><tr>
    <td class="libellediscipline">Maths</td><td class="moyenneeleve">16</td>
    <td class="moyenneclasse" headers="colClasseMin">3</td>
    <td class="moyenneclasse" headers="colClasseMoy">11,5</td></tr></tbody></table></div></ed-une-periode></div>`);
  await render(evaluations(grades));
  await checkAverage("13");
  assert.equal(await page.locator("td.moyenneclasse").first().textContent(), "11,5");
  await set("notesTable", { AveragesPerSubjectRecalculation: true });
  await checkAverage("12");

  const coef = (value) => `<td class="coef">${value}</td>`;
  await render(evaluations(table(
    row("Langues", "", coef(2), "master") + row("Oral", note(18), coef(1), "secondary") +
    row("Écrit", note(12), coef(2), "secondary") + row("Musique", note(20), coef(1)) +
    row("Option", note(9), coef("")), '<th class="coef">Coef.</th>'
  )));
  await checkAverage("16");
  await set("notesTable", false);
  await page.locator(".cd-summary").waitFor({ state: "detached" });
  assert.equal(await page.locator(".cd-injected, .cd-edit-note-wrapper, .cd-bac-calculator-btn").count(), 0);
  await set("notesTable", true);
  await checkAverage("16");

  // Deux langues peuvent avoir une sous-matière de même nom.
  await render(evaluations(table(
    row("Anglais", "", "", "master") + row("Oral", note(16), "", "secondary") +
    row("Espagnol", "", "", "master") + row("Oral", note(10), "", "secondary")
  ), 2));
  await checkAverage("13");
  await page.locator("tr.secondary .cd-add-note-btn").first().click();
  await page.fill("#cd-f-note", "20");
  await page.click("#cd-add");
  await checkAverage("14");
  assert.equal(await page.locator(".cd-custom-note-wrapper").count(), 1);
  await page.locator(".cd-custom-note-delete").click();
  await checkAverage("13");

  // Un nouveau devoir peut être inséré avant celui dont la valeur est simulée.
  await render(evaluations(table(row("Musique", note(16) + note(10))), 3));
  await page.locator(".cd-edit-note-btn").last().click();
  await page.fill("#cd-f-edit-note", "0");
  await page.click("#cd-edit-save");
  await checkAverage("8");
  await render(evaluations(table(row("Musique", note(12) + note(16) + note(10))), 3));
  await checkAverage("9,33");
  await page.locator(".cd-reset-note-btn").click();
  await checkAverage("12,67");

  // Si aucune évaluation n’est chiffrée, préserver le pied de tableau du site.
  const textGrades = table(row("Arts", note("EA"))).replace("</table>",
    '<tfoot><tr><td class="official">10</td></tr></tfoot></table>');
  await render(evaluations(textGrades, 4));
  await page.locator("table.newTable .official").waitFor();
  assert.equal(await page.locator(".official").innerText(), "10");

  // La saisie d’une matière ne doit pas fusionner ses notes avec celles du site.
  await page.click(".cd-add-subject-btn");
  await page.fill("#cd-f-subj-name", " arts ");
  await page.click("#cd-subj-add");
  await page.locator("#cd-modal-subj-error").waitFor();
  await page.fill("#cd-f-subj-name", "Latin");
  await page.click("#cd-subj-add");
  await page.click(".cd-custom-subject-row .cd-add-note-btn");
  await page.fill("#cd-f-note", "17");
  await page.click("#cd-add");
  await checkAverage("17");
  await page.click(".cd-subject-delete-btn");
  await page.click("#cd-confirm");
  await page.locator("table.newTable .official").waitFor();

  await set("sidebar", true);
  await page.locator("#moreOption-Options").click();
  const popup = page.frameLocator(".settings-popup");
  await popup.locator('#navbar [data-group-id="notesTable"]').first().waitFor();
  const version = await worker.evaluate(() => chrome.runtime.getManifest().version_name);
  assert.equal(await popup.locator("#version").textContent(), `V${version}`);
  await set("interface", { interfaceStyle: "legacy" });
  await popup.locator(".legacy-interface .optionSwitch").first().waitFor({ state: "attached" });
  assert.equal(await popup.locator("#version").textContent(), `Version ${version}`);
  await set("interface", { interfaceStyle: "classic" });
  await popup.locator('#navbar [data-group-id="notesTable"]').first().waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".settings-popup").waitFor({ state: "hidden" });
  await page.locator("dialog").evaluate((el, html) => { el.outerHTML = html; }, menu);
  await page.locator("#moreOption-Bac").waitFor();
  await set("notesTable", { bacCalculator: false });
  await page.locator("#moreOption-Bac").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".cd-bac-calculator-btn").count(), 0);

  await set("customizations", { cornerCustomization: "wide", colorCustomization: 180 });
  await page.waitForFunction(() => {
    const style = getComputedStyle(document.body);
    return style.getPropertyValue("--ed-border-radius-container").trim() === "8px" &&
      style.getPropertyValue("--ed-primary").includes("180");
  });
  await set("customizations", { darkmode: true });
  await page.waitForFunction(() => window.DarkReader?.isEnabled());
  await set("customizations", false);
  await page.waitForFunction(() => !window.DarkReader.isEnabled());
  await set("customizations", true);
  await page.waitForFunction(() => window.DarkReader.isEnabled());
  await set("customizations", { darkmode: false });
  await page.waitForFunction(() => !window.DarkReader.isEnabled());

  // Le transfert fonctionne également avec le tableau de la version précédente.
  await render(`<div id="unePeriode"><div id="encart-notes">${grades}</div></div>`);
  await set("notesTable", { bacCalculator: true });
  await checkAverage("12");
  const payload = await page.locator(".cd-bac-draggable-average").first().evaluate((el) => {
    const dataTransfer = new DataTransfer();
    el.dispatchEvent(new DragEvent("dragstart", { dataTransfer }));
    return dataTransfer.getData("application/x-customdirecte-average");
  });
  const bac = await context.newPage();
  await bac.goto(new URL("/pages/bac/sidebar.html", worker.url()).href);
  const input = bac.locator("input[data-bac-drop-target]").first();
  await input.evaluate((field, payload) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData("application/x-customdirecte-average", payload);
    field.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
  }, payload);
  assert.equal(await input.inputValue(), "14");
  // Simuler le retour d'une installation précédente avec ses préférences.
  await page.evaluate(() => {
    localStorage.setItem("customdirecte:popup:app-version", "3.0.3");
    localStorage.setItem("customdirecte:popup:update-seen", "3.0.3");
  });
  await page.reload();
  await page.locator(".cd-popup-intro").getByText(`Nouveautés de la version ${version}`).waitFor();
  await page.locator(".cd-popup-close").click();
  assert.equal(await page.locator("html").getAttribute("colorcustomization"), "180");
  assert.equal(await page.locator("html").getAttribute("cornercustomization"), "wide");
  assert.equal(await page.locator("#moreOption-Options").count(), 1);
  assert.deepEqual(errors, []);
  assert.deepEqual(await worker.evaluate(() => allDevLogs.filter((entry) => entry.lvl === "ERR")), []);
});
