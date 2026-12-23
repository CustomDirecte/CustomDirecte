/**
 * @fileOverview Graphiques d'origine du site, redessinés avec l'API de Highcharts.
 *
 * Les données restent celles du site : seule la présentation change. Highcharts dessine en `styledMode` : il ne pose
 * que des classes, et graphiques.css donne les couleurs. Le thème et le mode sombre s'appliquent donc sans redessiner.
 */

(() => {
  if (!CD.extensionActive) return;

  CD.module({
    id: "graphes",
    groupe: "notes",
    nom: "Graphiques plus lisibles",
    description: "Les graphiques d'EcoleDirecte redessinés : ta moyenne, celle de la classe et l'écart entre les deux.",
    changer: () => CD.site.graphiques.redessiner(),
  });

  const NOTE = (max) => ({
    min: 0, max, tickInterval: max / 4, title: { text: null }, gridLineWidth: 1,
    plotLines: [{ value: max / 2, className: "cd-hc-milieu", zIndex: 1 }],
  });
  const vide = (serie) => !serie.data.some((d) => (Array.isArray(d) ? d.some((v) => v !== null && !Number.isNaN(v)) : d !== null && !Number.isNaN(d?.y ?? d)));

  /** Une ligne d'infobulle. Les textes viennent d'ici, les valeurs sont des nombres. */
  const infobulle = (nom, max) => ({
    pointFormatter() { return `${nom} : <b>${this.low === undefined ? CD.formater(this.y) : `${CD.formater(this.low)} à ${CD.formater(this.high)}`}</b>/${max}<br/>`; },
  });

  /** Une matière par ligne : l'étendue de la classe, sa moyenne, et la tienne par-dessus. */
  function habillerMoyennes({ series, xAxis, yAxis }) {
    const { max } = yAxis;
    const [moi, classe, etendue] = series;
    const point = { type: "line", lineWidth: 0, states: { hover: { lineWidthPlus: 0 } }, connectNulls: false };
    return {
      hauteur: Math.max(260, xAxis.categories.length * 46 + 96),
      options: {
        chart: { inverted: true, spacing: [8, 24, 8, 8] },
        xAxis: { lineWidth: 0, tickWidth: 0, labels: { style: { fontSize: null } }, crosshair: true },
        yAxis: { ...NOTE(max), labels: { format: "{value}" } },
        tooltip: { shared: true, headerFormat: "<b>{point.key}</b><br/>" },
      },
      series: [
        { ...moi, ...point, name: "Toi", className: "cd-hc-moi cd-hc-points", marker: { symbol: "circle", radius: 7 }, tooltip: infobulle("Toi", max),
          dataLabels: { enabled: true, y: -8, crop: false, overflow: "allow", allowOverlap: true, formatter() { return CD.formater(this.y); } } },
        { ...classe, ...point, name: "Moyenne de la classe", className: "cd-hc-classe cd-hc-points", marker: { symbol: "diamond", radius: 6 }, tooltip: infobulle("Classe", max) },
        { ...etendue, name: "De la plus basse à la plus haute", className: "cd-hc-etendue", pointWidth: 10, borderRadius: 5, tooltip: infobulle("De la plus basse à la plus haute", max) },
      ],
    };
  }

  function habillerRadar({ series, yAxis }) {
    const { max } = yAxis;
    const [moi, classe] = series;
    return {
      hauteur: 520,
      options: {
        chart: { marginTop: 70, marginBottom: 40, className: "cd-hc-radar" },
        pane: { size: "88%" },
        xAxis: { lineWidth: 0 },
        yAxis: { ...NOTE(max), plotLines: [], gridLineInterpolation: "polygon", lineWidth: 0 },
        tooltip: { shared: true, headerFormat: "<b>{point.key}</b><br/>" },
      },
      series: [
        { ...moi, type: "area", threshold: 0, name: "Toi", className: "cd-hc-moi", zIndex: 2, marker: { symbol: "circle", radius: 4 }, tooltip: infobulle("Toi", max) },
        { ...classe, name: "Moyenne de la classe", className: "cd-hc-classe", zIndex: 1, marker: { symbol: "diamond", radius: 4 }, tooltip: infobulle("Classe", max) },
      ],
    };
  }

  /** Notes d'une matière au fil de la période, dans la fenêtre du site. */
  function habillerEvolution({ series, yAxis }) {
    const { max } = yAxis;
    return {
      hauteur: 420,
      options: {
        chart: { height: null, spacing: [16, 20, 12, 8] },
        xAxis: { lineWidth: 1, tickWidth: 0, crosshair: true, labels: { format: "{value:%e %b}", rotation: 0, align: "center" } },
        yAxis: NOTE(max),
        tooltip: { headerFormat: "<b>{point.key}</b><br/>" },
      },
      series: series.map((s) => ({ ...s, className: "cd-hc-moi", marker: { enabled: true, symbol: "circle", radius: 5 }, tooltip: infobulle("Note", max) })),
    };
  }

  /** Répartition des évaluations. Les couleurs sont celles de l'établissement : elles ont un sens. */
  function habillerRepartition({ series, plotOptions }) {
    return {
      hauteur: 380,
      couleurs: plotOptions.pie.colors,
      options: { plotOptions: { pie: { innerSize: "62%", borderRadius: 4, dataLabels: { distance: 18 } } } },
      series: series.map((s) => ({ ...s, className: "cd-hc-parts" })),
    };
  }

  /** Présentation d'un graphique du site, ou null s'il n'est pas connu : il reste alors comme il est. */
  function habiller(origine) {
    const { series = [], chart = {}, xAxis } = origine;
    if (series[2]?.type === "columnrange") return habillerMoyennes(origine);
    if (chart.polar && series.length === 2) return habillerRadar(origine);
    if (chart.type === "line" && xAxis?.type === "datetime") return habillerEvolution(origine);
    if (chart.type === "pie" && origine.plotOptions?.pie?.colors) return habillerRepartition(origine);
    return null;
  }

  const LEGENDE = { align: "left", verticalAlign: "top", layout: "horizontal", borderWidth: 0, shadow: false, symbolRadius: 4, itemDistance: 24, padding: 4, margin: 18 };

  /** Rend au graphique son apparence d'origine. */
  function rendre(element) {
    element.classList.remove("cd-hc");
    element.style.height = "";
  }

  function preparer({ options: origine, element, Highcharts }) {
    const habit = origine && CD.actif("graphes") ? habiller(origine) : null;
    element.classList.toggle("cd-hc", Boolean(habit));
    element.style.height = habit ? `${habit.hauteur}px` : "";
    if (!habit) return origine;
    habit.couleurs?.forEach((c, i) => { if (CSS.supports("color", c)) element.style.setProperty(`--cd-hc-${i}`, c); });
    const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
    return Highcharts.merge(origine, { chart: { styledMode: true, animation: !calme }, legend: LEGENDE, credits: { enabled: false }, plotOptions: { series: { animation: calme ? false : { duration: 500 } } } }, habit.options, {
      // Une série sans valeur (masquée par l'établissement) n'a rien à faire dans la légende.
      series: habit.series.map((s) => (vide(s) ? { ...s, showInLegend: false } : s)),
    });
  }

  CD.site.graphiques.presenterAvec(preparer, rendre);
})();
