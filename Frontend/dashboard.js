/* =========================================================================
   Zewail City Institutional Analytics — dashboard
   Data is loaded from the Flask API at startup (4 tables). No hardcoded data.
   ========================================================================= */

const DB = { Schools: [], Programs: [], Enrollments: [], Course_Metrics: [] };
let YEARS = []; // academic years, filled from the loaded data

// One color per school, used by every chart that shows schools
const SCHOOL_COLORS = {
  CSAI: "#3B5998",
  ENG: "#4B7F6B",
  SCI: "#D99B26",
  BUS: "#6B7280"
};
const MUTED = "#6B7280";      // axis titles and secondary text
const GOOD = "#4B7F6B";       // positive KPI delta
const RISK = "#dc2626";       // negative KPI delta, academic probation
const HEAT_MIN = "#E5E7EB";   // heatmap low end
const HEAT_MAX = "#3B5998";   // heatmap high end
const PROGRAM_TINTS = ["#1e3a8a", "#3B5998", "#5b7ab8", "#8fa8d0", "#c2d0e8"]; // blue ramp for program slices

// KPI cards: one definition drives the card markup and the delta updates
const KPI_DEFS = [
  { label: "Total Enrolled Students", id: "kpiStudents", delta: "kpiStudentsDelta", key: "totalStudents", sub: true },
  { label: "Weighted Average GPA",    id: "kpiGpa",      delta: "kpiGpaDelta",      key: "weightedGpa" },
  { label: "90-Day Employment Rate",  id: "kpiEmp",      delta: "kpiEmpDelta",      key: "weightedEmp" },
  { label: "Net Tuition Revenue",     id: "kpiRevenue",  delta: "kpiRevenueDelta",  key: "totalRev" },
  { label: "Scholarship Coverage",    id: "kpiScholar",  delta: "kpiScholarDelta",  key: "aidPct" }
];

/* ---------- Helpers ---------- */

// Current values of the Academic Year and School filters
function getActiveFilters() {
  return {
    year: Number(document.getElementById("yearFilter").value),
    school: document.getElementById("schoolFilter").value
  };
}

// Enrollment rows for one year, optionally for a single school
function getFilteredEnrollments(year, school) {
  return DB.Enrollments.filter(r =>
    r.year === year && (school === "ALL" || r.school_code === school)
  );
}

// Adds a muted axis title; vertical titles go on the left axis
function axisTitle(root, axis, text, vertical) {
  if (vertical) {
    axis.children.unshift(am5.Label.new(root, { text, rotation: -90, y: am5.p50, centerX: am5.p50, fill: am5.color(MUTED), fontSize: 11 }));
  } else {
    axis.children.push(am5.Label.new(root, { text, x: am5.p50, centerX: am5.p50, paddingTop: 8, fill: am5.color(MUTED), fontSize: 11 }));
  }
}

/* ---------- KPIs ---------- */

// KPI values for one year and school selection
function computeKPIs(year, school) {
  const rows = getFilteredEnrollments(year, school);
  const totalStudents = rows.reduce((s, r) => s + r.total_students, 0);
  const weightedGpa = totalStudents ? rows.reduce((s, r) => s + (r.avg_gpa * r.total_students), 0) / totalStudents : 0;
  const weightedEmp = totalStudents ? rows.reduce((s, r) => s + (r.employment_rate * r.total_students), 0) / totalStudents : 0;
  const totalRev = rows.reduce((s, r) => s + r.net_revenue_m_egp, 0);
  const totalAid = rows.reduce((s, r) => s + r.full_scholarship + r.partial_scholarship, 0);
  const aidPct = totalStudents ? (totalAid / totalStudents) * 100 : 0;
  return { totalStudents, weightedGpa, weightedEmp, totalRev, aidPct };
}

// Writes the KPI values and their "vs previous year" deltas
function updateKPIs() {
  const { year, school } = getActiveFilters();
  const k = computeKPIs(year, school);
  const programCount = getFilteredEnrollments(year, school).length;
  const set = (id, text) => { document.getElementById(id).textContent = text; };

  set("kpiStudents", k.totalStudents.toLocaleString());
  set("kpiStudentsSub", `${programCount} active programs in ${year}`);
  set("kpiGpa", k.weightedGpa.toFixed(2));
  set("kpiEmp", `${k.weightedEmp.toFixed(1)}%`);
  set("kpiRevenue", `${k.totalRev.toFixed(1)}M`);
  set("kpiScholar", `${k.aidPct.toFixed(1)}%`);
  updateKpiDeltas(year, school, k);
}

// Percent change under each KPI; hidden when there is no previous year in the data
function updateKpiDeltas(year, school, cur) {
  const prev = YEARS.includes(year - 1) ? computeKPIs(year - 1, school) : null;
  KPI_DEFS.forEach(k => {
    const el = document.getElementById(k.delta);
    if (!prev) { el.textContent = ""; return; }
    const d = pctDelta(cur[k.key], prev[k.key]);
    el.textContent = `${d >= 0 ? "+" : ""}${d.toFixed(1)}% vs ${year - 1}`;
    el.style.color = d >= 0 ? GOOD : RISK;
  });
}

function pctDelta(cur, prev) {
  if (!prev) return 0;
  return ((cur - prev) / prev) * 100;
}

/* ---------- Summary ---------- */

// One-sentence summary under the filters
function updateSummary() {
  const { year, school } = getActiveFilters();
  const rows = getFilteredEnrollments(year, school);
  const totalStudents = rows.reduce((s, r) => s + r.total_students, 0);
  const bySchool = {};
  rows.forEach(r => { bySchool[r.school_code] = (bySchool[r.school_code] || 0) + r.total_students; });
  const sorted = Object.entries(bySchool).sort((a, b) => b[1] - a[1]);
  const largest = sorted.length ? sorted[0][0] : "—";
  const largestShare = sorted.length && totalStudents ? (sorted[0][1] / totalStudents * 100).toFixed(1) : "0.0";
  document.getElementById("summary").textContent =
    `In ${year}, ${totalStudents.toLocaleString()} students are enrolled across ${rows.length} programs` +
    (school === "ALL" ? `; ${largest} is the largest school at ${largestShare}% of headcount.` : ".");
}

/* ---------- amCharts root manager ---------- */
const chartRoots = {};

// Disposes the previous chart in a div (avoids leaks) and returns a fresh root
function getCleanRoot(divId) {
  if (chartRoots[divId]) chartRoots[divId].dispose();
  const root = am5.Root.new(divId);
  root.setThemes([am5themes_Animated.new(root)]);
  chartRoots[divId] = root;
  return root;
}

/* ---------- CHART 4: Enrollment by School & Scholarship Tier ---------- */
function renderColumnChart() {
  const { year, school } = getActiveFilters();
  const mode = (document.querySelector('input[name="colMode"]:checked') || { value: "clustered" }).value;
  const isStacked = mode === "stacked";
  const rows = getFilteredEnrollments(year, school);
  const schoolsToShow = school === "ALL" ? DB.Schools : DB.Schools.filter(s => s.code === school);
  const data = schoolsToShow.map(s => {
    const sRows = rows.filter(r => r.school_code === s.code);
    return {
      school: s.code,
      full: sRows.reduce((a, b) => a + b.full_scholarship, 0),
      partial: sRows.reduce((a, b) => a + b.partial_scholarship, 0),
      self: sRows.reduce((a, b) => a + b.self_funded, 0)
    };
  });

  const root = getCleanRoot("chartColumn");
  const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));
  const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "school", renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }) }));
  xAxis.data.setAll(data);
  axisTitle(root, xAxis, "School", false);
  const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, { min: 0, renderer: am5xy.AxisRendererY.new(root, {}) }));
  axisTitle(root, yAxis, "Students", true);

  function makeSeries(name, field, colorHex) {
    const series = chart.series.push(am5xy.ColumnSeries.new(root, {
      name, xAxis, yAxis, valueYField: field, categoryXField: "school",
      stacked: isStacked, fill: am5.color(colorHex), stroke: am5.color(colorHex)
    }));
    series.columns.template.setAll({
      tooltipText: "{name} ({categoryX}): [bold]{valueY}[/] students",
      cornerRadiusTL: isStacked ? 0 : 4, cornerRadiusTR: isStacked ? 0 : 4,
      width: am5.percent(72)
    });
    series.data.setAll(data);
    series.appear(600);
  }
  // Tint ramp of the primary blue: full = dark, partial = mid, self-funded = light
  makeSeries("Full Scholarship", "full", "#1e3a8a");
  makeSeries("Partial Scholarship", "partial", "#3B5998");
  makeSeries("Self-Funded", "self", "#9db4d8");

  const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 8 }));
  legend.data.setAll(chart.series.values);
  chart.appear(600, 100);
}

/* ---------- CHART 2: University Share by School ---------- */
function renderDonutChart() {
  const { year, school } = getActiveFilters();
  const metric = (document.querySelector('input[name="donutMetric"]:checked') || { value: "revenue" }).value;
  const rows = getFilteredEnrollments(year, school);

  // All schools: one slice per school. One school: one slice per program.
  let data = [];
  if (school === "ALL") {
    data = DB.Schools.map(s => {
      const sRows = rows.filter(r => r.school_code === s.code);
      const val = metric === "students"
        ? sRows.reduce((a, b) => a + b.total_students, 0)
        : Number(sRows.reduce((a, b) => a + b.net_revenue_m_egp, 0).toFixed(2));
      return { label: s.code, value: val, color: SCHOOL_COLORS[s.code] };
    });
  } else {
    data = rows.map((r, idx) => ({
      label: r.program_code,
      value: metric === "students" ? r.total_students : r.net_revenue_m_egp,
      color: PROGRAM_TINTS[idx % PROGRAM_TINTS.length]
    }));
  }

  const root = getCleanRoot("chartDonut");
  const chart = root.container.children.push(am5percent.PieChart.new(root, { layout: root.verticalLayout, innerRadius: am5.percent(55) }));
  const series = chart.series.push(am5percent.PieSeries.new(root, { valueField: "value", categoryField: "label" }));
  series.set("colors", am5.ColorSet.new(root, { colors: data.map(d => am5.color(d.color)) }));
  series.slices.template.setAll({
    stroke: am5.color("#ffffff"), strokeWidth: 2,
    tooltipText: metric === "students"
      ? "{category}: [bold]{value}[/] students ({valuePercentTotal.formatNumber('0.0')}%)"
      : "{category}: [bold]{value}M EGP[/] ({valuePercentTotal.formatNumber('0.0')}%)"
  });
  // outside labels with category + percent; no duplicate slice text; legend hidden
  series.labels.template.setAll({ text: "{category}\n{valuePercentTotal.formatNumber('0.0')}%" });
  series.labels.template.set("visible", true);
  series.ticks.template.set("visible", true);
  series.data.setAll(data);
  series.appear(600, 100);
}

/* ---------- CHART 1: Multi-Year Growth & GPA Trajectory ---------- */
function renderLineChart() {
  const metric = (document.querySelector('input[name="lineMetric"]:checked') || { value: "students" }).value;
  const checkedSchools = Array.from(document.querySelectorAll(".lineSchoolCb:checked")).map(cb => cb.value);
  const { school } = getActiveFilters();
  const perProgram = school !== "ALL"; // school selected -> break down into its programs

  let seriesKeys;
  if (perProgram) {
    const progs = DB.Programs.filter(p => p.school_code === school).map(p => p.code);
    seriesKeys = progs;
  } else {
    seriesKeys = DB.Schools.filter(s => checkedSchools.includes(s.code)).map(s => s.code);
  }

  const data = YEARS.map(yr => {
    const entry = { year: String(yr) };
    if (perProgram) {
      DB.Programs.filter(p => p.school_code === school).forEach(p => {
        const row = DB.Enrollments.find(r => r.year === yr && r.program_code === p.code);
        if (metric === "students") {
          entry[p.code] = row ? row.total_students : 0;
        } else {
          entry[p.code] = row ? row.avg_gpa : null;
        }
      });
    } else {
      DB.Schools.forEach(s => {
        const sRows = DB.Enrollments.filter(r => r.year === yr && r.school_code === s.code);
        const total = sRows.reduce((a, b) => a + b.total_students, 0);
        if (metric === "students") {
          entry[s.code] = total;
        } else {
          const wGpa = sRows.reduce((a, b) => a + (b.avg_gpa * b.total_students), 0) / (total || 1);
          entry[s.code] = Number(wGpa.toFixed(2));
        }
      });
    }
    return entry;
  });

  const root = getCleanRoot("chartLine");
  const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));
  const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "year", renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }) }));
  xAxis.data.setAll(data);
  axisTitle(root, xAxis, "Academic Year", false);
  const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, {
    min: metric === "gpa" ? 3.0 : 0,
    max: metric === "gpa" ? 3.8 : undefined,
    renderer: am5xy.AxisRendererY.new(root, {})
  }));
  axisTitle(root, yAxis, metric === "gpa" ? "Avg GPA (axis starts at 3.0)" : "Students", true);

  const PROGRAM_COLORS = ["#1e3a8a", "#5b7ab8", "#8fa8d0", "#c2d0e8", "#3B5998", "#a8bcd8"];
  seriesKeys.forEach((key, idx) => {
    const color = perProgram ? PROGRAM_COLORS[idx % PROGRAM_COLORS.length] : SCHOOL_COLORS[key];
    const series = chart.series.push(am5xy.LineSeries.new(root, {
      name: key, xAxis, yAxis, valueYField: key, categoryXField: "year",
      stroke: am5.color(color), fill: am5.color(color),
      tooltip: am5.Tooltip.new(root, {
        labelText: metric === "students"
          ? "{name} ({categoryX}): [bold]{valueY}[/] students"
          : "{name} ({categoryX}): [bold]{valueY}[/] Avg GPA"
      })
    }));
    series.strokes.template.setAll({ strokeWidth: 3 });
    series.fills.template.setAll({ visible: perProgram, fillOpacity: 0.08 }); // area fill only in per-program view
    series.bullets.push(() => am5.Bullet.new(root, {
      sprite: am5.Circle.new(root, { radius: 4.5, fill: am5.color(color), stroke: am5.color("#ffffff"), strokeWidth: 2 })
    }));
    // direct label on the last point (replaces legend)
    series.bullets.push((root, s, di) => {
      if (!di || di.index !== di.component.dataItems.length - 1) return null;
      return am5.Bullet.new(root, { sprite: am5.Label.new(root, {
        text: s.get("name"), centerY: am5.p50, dx: 8, fontSize: 11, fill: am5.color(color)
      }) });
    });
    series.data.setAll(data);
    series.appear(600);
  });

  chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));
  // legend for chart 1 (school colors; per-program view uses program tints)
  const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 4 }));
  legend.data.setAll(chart.series.values);
  chart.appear(600, 100);
}

/* ---------- CHART 5: Course Pass Rate Heatmap ---------- */
function renderHeatmapChart() {
  const { year, school } = getActiveFilters();
  const filtered = DB.Course_Metrics.filter(m =>
    m.year === year && (school === "ALL" || m.school_code === school)
  );

  const root = getCleanRoot("chartHeatmap");
  const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));
  const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "semester", renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }) }));
  const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "school_code", renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 20 }) }));

  const series = chart.series.push(am5xy.ColumnSeries.new(root, {
    calculateAggregates: true, stroke: am5.color("#ffffff"), clustered: false,
    xAxis, yAxis, categoryXField: "semester", categoryYField: "school_code", valueField: "pass_rate"
  }));
  series.columns.template.setAll({
    tooltipText: "{categoryY} ({categoryX} " + year + "): [bold]{value}%[/] Pass Rate",
    strokeOpacity: 1, strokeWidth: 2, width: am5.percent(100), height: am5.percent(100),
    cornerRadiusTL: 6, cornerRadiusTR: 6, cornerRadiusBL: 6, cornerRadiusBR: 6
  });
  // data-scaled min/max (not hard-coded 0-100 bounds)
  const vals = filtered.map(m => m.pass_rate);
  const minVal = vals.length ? Math.min(...vals) : 0;
  const maxVal = vals.length ? Math.max(...vals) : 100;
  series.set("heatRules", [{
    target: series.columns.template,
    min: am5.color(HEAT_MIN), max: am5.color(HEAT_MAX),
    dataField: "value", key: "fill"
  }]);
  // legend ends reflect the actual data range
  const loLabel = vals.length ? `${minVal}% (Risk)` : "72% (Risk)";
  const hiLabel = vals.length ? `${maxVal}% (Strong)` : "98% (Strong)";
  // red stroke only on cells with value <= 80 (nothing else stroked red)
  series.columns.template.adapters.add("stroke", (stroke, target) => {
    const v = target.dataItem && target.dataItem.get("value");
    if (v != null && v <= 80) return am5.color("#dc2626");
    return stroke;
  });
  series.bullets.push(() => am5.Bullet.new(root, {
    sprite: am5.Label.new(root, {
      text: "{value}%", centerX: am5.p50, centerY: am5.p50, populateText: true,
      fontWeight: "700", fontSize: 12, fill: am5.color("#1F2933")
    })
  }));

  xAxis.data.setAll([{ semester: "Fall" }, { semester: "Spring" }, { semester: "Summer" }]);
  const yCats = (school === "ALL" ? DB.Schools : DB.Schools.filter(s => s.code === school))
    .map(s => ({ school_code: s.code }));
  yAxis.data.setAll(yCats);
  series.data.setAll(filtered);

  const heatLegend = chart.children.push(am5.HeatLegend.new(root, {
    orientation: "horizontal",
    startColor: am5.color(HEAT_MIN), endColor: am5.color(HEAT_MAX),
    startText: loLabel, endText: hiLabel, stepCount: 5, marginTop: 12
  }));
  heatLegend.startLabel.setAll({ fontSize: 11, fill: am5.color(MUTED) });
  heatLegend.endLabel.setAll({ fontSize: 11, fill: am5.color(MUTED) });
  chart.appear(600, 100);
}

/* ---------- CHART 6: Academic Standing Breakdown ---------- */
function renderStandingChart() {
  const { year, school } = getActiveFilters();
  const rows = getFilteredEnrollments(year, school);

  const root = getCleanRoot("chartStanding");
  const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));

  // sort data before setAll (highest probation share first)
  const sorted = [...rows].sort((a, b) =>
    (b.probation_count / (b.total_students || 1)) - (a.probation_count / (a.total_students || 1)));
  const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "program_code", renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 16 }) }));
  yAxis.data.setAll(sorted);
  axisTitle(root, yAxis, "Program", true);
  const xAxis = chart.xAxes.push(am5xy.ValueAxis.new(root, { min: 0, max: 100, strictMinMax: true, calculateTotals: true, numberFormat: "#'%'", renderer: am5xy.AxisRendererX.new(root, {}) }));
  axisTitle(root, xAxis, "Share of students", false);

  function addStandingSeries(name, field, colorHex) {
    const series = chart.series.push(am5xy.ColumnSeries.new(root, {
      name, stacked: true, xAxis, yAxis, valueXField: field,
      valueXShow: "valueXTotalPercent", categoryYField: "program_code",
      fill: am5.color(colorHex), stroke: am5.color(colorHex)
    }));
    series.columns.template.setAll({
      tooltipText: "{program_name} — {name}: [bold]{valueXTotalPercent.formatNumber('0.0')}%[/] ({valueX} students)",
      height: am5.percent(80) // bar thickness
    });
    series.data.setAll(sorted);
    series.appear(600);
  }
  // Blue tints for honors / good standing; red accent for probation
  addStandingSeries("Dean's Honors", "honors_count", "#1e3a8a");
  addStandingSeries("Good Standing", "good_standing_count", "#9db4d8");
  addStandingSeries("Academic Probation", "probation_count", RISK);

  const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 4 }));
  legend.data.setAll(chart.series.values);
  chart.appear(600, 100);
}

/* ---------- CHART 3: Employment Rate by Program ---------- */
function renderEmploymentChart() {
  const { year, school } = getActiveFilters();
  const rows = getFilteredEnrollments(year, school);
  const sorted = [...rows].sort((a, b) => b.employment_rate - a.employment_rate);
  const lo = sorted.length ? Math.floor(Math.min(...sorted.map(r => r.employment_rate)) - 5) : 0;

  const root = getCleanRoot("chartHierarchy"); // same div id, no HTML change needed
  const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));
  const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "program_code", renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 16 }) }));
  yAxis.data.setAll(sorted);
  axisTitle(root, yAxis, "Program", true);
  const xAxis = chart.xAxes.push(am5xy.ValueAxis.new(root, { min: lo, max: 100, strictMinMax: true, numberFormat: "#'%'", renderer: am5xy.AxisRendererX.new(root, {}) }));
  axisTitle(root, xAxis, `90-day employment rate (axis starts at ${lo}%)`, false);

  const series = chart.series.push(am5xy.ColumnSeries.new(root, { xAxis, yAxis, valueXField: "employment_rate", categoryYField: "program_code" }));
  series.columns.template.setAll({ height: am5.percent(70), tooltipText: "{program_name}: [bold]{valueX}%[/] employed within 90 days" });
  const byCode = (c, t) => { const d = t.dataItem && t.dataItem.dataContext; return d && SCHOOL_COLORS[d.school_code] ? am5.color(SCHOOL_COLORS[d.school_code]) : c; };
  series.columns.template.adapters.add("fill", byCode);
  series.columns.template.adapters.add("stroke", byCode);
  series.data.setAll(sorted);
  chart.appear(600, 100);
}

/* ---------- Master refresh ---------- */

// Re-renders the KPIs, the summary and all six charts for the current filters
function renderAllCharts() {
  updateKPIs();
  updateSummary();
  renderColumnChart();
  renderDonutChart();
  renderLineChart();
  renderHeatmapChart();
  renderStandingChart();
  renderEmploymentChart();
}

/* ---------- Filters ---------- */

// Adds one labelled <select> to the filter bar; changing it re-renders everything
function addFilter(bar, id, labelText, options, selected) {
  const wrap = document.createElement("div");
  wrap.className = "filter-wrap";
  const label = document.createElement("label");
  label.textContent = labelText;
  label.htmlFor = id;
  const sel = document.createElement("select");
  sel.id = id;
  options.forEach(([value, text]) => sel.add(new Option(text, value)));
  sel.value = selected;
  sel.addEventListener("change", renderAllCharts);
  wrap.appendChild(label);
  wrap.appendChild(sel);
  bar.appendChild(wrap);
}

// Academic Year (newest first, newest selected) and School filters
function buildFilters() {
  const bar = document.getElementById("filterBar");
  bar.innerHTML = "";
  addFilter(bar, "yearFilter", "Academic Year", YEARS.slice().reverse().map(y => [y, y]), YEARS[YEARS.length - 1]);
  addFilter(bar, "schoolFilter", "School", [["ALL", "All"], ...DB.Schools.map(s => [s.code, s.code])], "ALL");
}

/* ---------- KPI cards ---------- */

// Builds the KPI cards from KPI_DEFS
function buildKPIs() {
  const grid = document.getElementById("kpiGrid");
  grid.innerHTML = "";
  KPI_DEFS.forEach(k => {
    const card = document.createElement("div");
    card.className = "kpi-card";
    card.innerHTML =
      `<div class="kpi-label">${k.label}</div>` +
      `<div class="kpi-value" id="${k.id}">—</div>` +
      `<div class="kpi-delta" id="${k.delta}"></div>` +
      (k.sub ? `<div class="kpi-delta" id="${k.id}Sub" style="color:${MUTED}"></div>` : "");
    grid.appendChild(card);
  });
}

/* ---------- In-card controls ---------- */

// Adds one radio or checkbox pill to a card header
function addPill(container, type, name, value, label, checked, onChange) {
  const lab = document.createElement("label");
  lab.className = "pill";
  const input = document.createElement("input");
  input.type = type;
  input.value = value;
  input.checked = checked;
  if (type === "radio") input.name = name;
  if (type === "checkbox") input.className = "lineSchoolCb";
  input.addEventListener("change", onChange);
  lab.append(input, " " + label);
  container.appendChild(lab);
}

// Builds the toggles for charts 1, 2 and 3
function buildControls() {
  const c1 = document.getElementById("ctrl1");
  c1.innerHTML = "";
  addPill(c1, "radio", "colMode", "clustered", "Clustered", true, renderColumnChart);
  addPill(c1, "radio", "colMode", "stacked", "Stacked", false, renderColumnChart);

  const c2 = document.getElementById("ctrl2");
  c2.innerHTML = "";
  addPill(c2, "radio", "donutMetric", "revenue", "Revenue (M EGP)", true, renderDonutChart);
  const c3 = document.getElementById("ctrl3");
  c3.innerHTML = "";
  DB.Schools.forEach(s => addPill(c3, "checkbox", null, s.code, s.code, true, renderLineChart));
  addPill(c3, "radio", "lineMetric", "students", "Headcount", true, renderLineChart);
  addPill(c3, "radio", "lineMetric", "gpa", "Avg GPA", false, renderLineChart);


}

/* ---------- Data modal ---------- */
let activeTableName = "Schools";

// Shows one fetched table in the data modal
function escapeHtml(v) {
  return String(v).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
// currently-selected filters applied to row-level tables (not Schools/Programs)
function filteredTable(tableName) {
  const rows = DB[tableName] || [];
  if (tableName !== "Enrollments" && tableName !== "Course_Metrics") return rows;
  const { year, school } = getActiveFilters();
  return rows.filter(r => r.year === year && (school === "ALL" || r.school_code === school));
}
function renderDbTable(tableName) {
  activeTableName = tableName;
  const rows = filteredTable(tableName);
  const container = document.getElementById("dbTableContainer");
  if (!rows.length) { container.innerHTML = '<p class="muted">No records match the current filters.</p>'; updateTabCounts(); return; }
  const cols = Object.keys(rows[0]);
  let html = '<table class="data-table"><thead><tr>';
  cols.forEach(c => { html += `<th>${escapeHtml(c)}</th>`; });
  html += '</tr></thead><tbody>';
  rows.forEach(r => {
    html += '<tr>';
    cols.forEach(c => { html += `<td>${escapeHtml(r[c])}</td>`; });
    html += '</tr>';
  });
  html += '</tbody></table>';
  container.innerHTML = html;
  updateTabCounts();
}
const TABLE_LABELS = { Schools: "Schools", Programs: "Programs", Enrollments: "Enrollments", Course_Metrics: "Course_Metrics" };
function updateTabCounts() {
  document.querySelectorAll(".tab-btn").forEach(btn => {
    const t = btn.dataset.table;
    btn.textContent = `${TABLE_LABELS[t] || t} (${filteredTable(t).length})`;
  });
}

function openDbModal() {
  document.getElementById("dbModal").classList.add("open");
  renderDbTable(activeTableName);
}

// Downloads the table currently shown in the modal as CSV
function exportCsv() {
  const rows = filteredTable(activeTableName);
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const cell = v => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...rows.map(r => cols.map(c => cell(r[c])).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `zewail_city_${activeTableName.toLowerCase()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Init ---------- */

// Loads the 4 tables from Flask, builds the UI, then renders
async function start() {
  try {
    const [schools, programs, enrollments, metrics] = await Promise.all([
      fetch("/api/schools").then(r => r.json()),
      fetch("/api/programs").then(r => r.json()),
      fetch("/api/enrollments").then(r => r.json()),
      fetch("/api/course_metrics").then(r => r.json()),
    ]);
    DB.Schools = schools;
    DB.Programs = programs;
    DB.Enrollments = enrollments;
    DB.Course_Metrics = metrics;
  } catch (e) {
    const box = document.getElementById("errorBox");
    box.style.display = "block";
    box.textContent = "Could not reach the data server. Start Flask (python backend/app.py) and reload.";
    return;
  }

  YEARS = [...new Set(DB.Enrollments.map(r => r.year))].sort((a, b) => a - b);

  document.getElementById("categoryTag").textContent = "INSTITUTIONAL ANALYTICS";
  document.getElementById("dashboardTitle").textContent = "Zewail City Institutional Analytics";
  document.getElementById("infoTooltip").textContent = "Filters recompute every chart, KPI, and the summary sentence instantly. All figures reflect the currently filtered rows.";
  document.getElementById("footerText").textContent = "Synthetic data created for this project. Net revenue assumes partial scholarships waive 50% of tuition. Revenue in million EGP.";
  document.getElementById("recordCount").textContent = `${DB.Programs.length} programs · ${YEARS[0]}-${YEARS[YEARS.length - 1]}`;

  buildFilters();
  buildKPIs();
  buildControls();

  document.getElementById("infoBadge").addEventListener("click", () => {
    document.getElementById("infoBadge").classList.toggle("show");
  });

  // "View data tables" button, added to the header row
  document.getElementById("viewDbBtn").addEventListener("click", openDbModal);

  document.getElementById("closeDbModalBtn").addEventListener("click", () => {
    document.getElementById("dbModal").classList.remove("open");
  });
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderDbTable(btn.dataset.table);
    });
  });
  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);

  renderAllCharts();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start);
} else {
  start();
}