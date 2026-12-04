/* =========================================================================
   Zewail City Institutional Analytics — dashboard
   Data is loaded from the Flask API at startup. No hardcoded chart data.
   ========================================================================= */

const DB = {
  Schools: [], Programs: [], Enrollments: [], Course_Metrics: [],
  Research_Publications: [], Research_Areas: [], Publication_Schools: [], Publication_Areas: []
};
let YEARS = []; // academic years, filled from the loaded data

const DB_SCHOOL_COLORS = {};
const MUTED = "#6B7280";      // axis titles and secondary text
const GOOD = "#4B7F6B";       // positive KPI delta
const RISK = "#dc2626";       // negative KPI delta, academic probation
const PROGRAM_COLORS = ["#6D28D9", "#C2410C", "#007F5F", "#A4133C", "#00509D"];
const CHART_BLUE_PALETTE = ["#CBD7EA", "#A9BEDB", "#809DC9", "#5878B8", "#3B5F9A", "#1E3A8A"];
const INTENSITY_COLORS = [CHART_BLUE_PALETTE[5], CHART_BLUE_PALETTE[3], CHART_BLUE_PALETTE[0]];
const HEATMAP_BLUE_RAMP = [CHART_BLUE_PALETTE[0], CHART_BLUE_PALETTE[5]]; // light (70%) -> dark (100%)
const RESEARCH_AREA_COLORS = [...CHART_BLUE_PALETTE].reverse();
let compactResearchLayout = null;
let showTotalRevenue = false;

// KPI cards: one definition drives the card markup and the delta updates
const KPI_DEFS = [
  { label: "Total Enrollment",        id: "kpiStudents", delta: "kpiStudentsDelta", key: "totalStudents", deltaType: "percent" },
  { label: "Weighted Average GPA",    id: "kpiGpa",      delta: "kpiGpaDelta",      key: "weightedGpa", deltaType: "gpaPoints", note: "Enrollment-weighted on a 4.00 scale." },
  { label: "Employment Estimate",     id: "kpiEmp",      delta: "kpiEmpDelta",      key: "weightedEmp", deltaType: "percentagePoints" },
  { label: "Net Tuition Revenue",     id: "kpiRevenue",  delta: "kpiRevenueDelta",  key: "totalRev", deltaType: "percent", note: "Partial scholarships use an assumed 50% tuition waiver." },
  { label: "Students Receiving Aid",  id: "kpiScholar",  delta: "kpiScholarDelta",  key: "aidPct", deltaType: "percentagePoints", note: "Full and partial recipients count equally; not tuition coverage." }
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

function getResearchFacts() {
  const schoolsByPublication = new Map();
  DB.Publication_Schools.forEach(link => {
    if (!schoolsByPublication.has(link.publication_id)) schoolsByPublication.set(link.publication_id, []);
    schoolsByPublication.get(link.publication_id).push(link);
  });
  const areasByPublication = new Map();
  DB.Publication_Areas.forEach(link => {
    if (!areasByPublication.has(link.publication_id)) areasByPublication.set(link.publication_id, []);
    areasByPublication.get(link.publication_id).push(link);
  });
  const areasById = new Map(DB.Research_Areas.map(area => [area.research_area_id, area]));
  const facts = [];

  DB.Research_Publications.forEach(publication => {
    const schoolLinks = schoolsByPublication.get(publication.publication_id) || [];
    const areaLinks = areasByPublication.get(publication.publication_id) || [];
    schoolLinks.forEach(schoolLink => areaLinks.forEach(areaLink => {
      const area = areasById.get(areaLink.research_area_id);
      facts.push({
        publication_id: publication.publication_id,
        publication_year: publication.publication_year,
        school_code: schoolLink.school_code,
        school_is_primary: schoolLink.is_primary,
        research_area_id: areaLink.research_area_id,
        research_area: area.name,
        area_is_primary: areaLink.is_primary,
        data_status: publication.data_status
      });
    }));
  });
  return facts;
}

function countUniqueResearchPublications(rows, keyForRow) {
  const grouped = new Map();
  rows.forEach(row => {
    const key = keyForRow(row);
    if (!grouped.has(key)) grouped.set(key, new Set());
    grouped.get(key).add(row.publication_id);
  });
  return grouped;
}

function getProgramColor(code) {
  const index = DB.Programs.findIndex(p => p.code === code);
  return PROGRAM_COLORS[Math.max(index, 0) % PROGRAM_COLORS.length];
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
  const set = (id, text) => { document.getElementById(id).textContent = text; };

  set("kpiStudents", k.totalStudents.toLocaleString());
  set("kpiGpa", `${k.weightedGpa.toFixed(2)} / 4.00`);
  set("kpiEmp", `${k.weightedEmp.toFixed(1)}%`);
  set("kpiRevenue", `EGP ${k.totalRev.toFixed(1)}M`);
  set("kpiScholar", `${k.aidPct.toFixed(1)}%`);
  updateKpiDeltas(year, school, k);
}

// Percent change under each KPI; hidden when there is no previous year in the data
function updateKpiDeltas(year, school, cur) {
  const prev = YEARS.includes(year - 1) ? computeKPIs(year - 1, school) : null;
  KPI_DEFS.forEach(k => {
    const el = document.getElementById(k.delta);
    if (!prev) { el.textContent = ""; return; }
    const d = k.deltaType === "percent" ? pctDelta(cur[k.key], prev[k.key]) : cur[k.key] - prev[k.key];
    const precision = k.deltaType === "gpaPoints" ? 2 : 1;
    const unit = k.deltaType === "gpaPoints"
      ? " points"
      : k.deltaType === "percentagePoints"
        ? " percentage points"
        : "%";
    el.textContent = `${d >= 0 ? "+" : ""}${d.toFixed(precision)}${unit} vs ${year - 1}`;
    el.style.color = d >= 0 ? GOOD : RISK;
  });
}

function pctDelta(cur, prev) {
  if (!prev) return 0;
  return ((cur - prev) / prev) * 100;
}

/* ---------- Summary ---------- */

// Summary under the filters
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
    (school === "ALL" ? `. ${largest} leads with ${largestShare}% of enrollment.` : ".");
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

/* ---------- CHART 4: Student Aid Status Mix by School ---------- */
function renderColumnChart() {
  const { year, school } = getActiveFilters();
  const rows = getFilteredEnrollments(year, school);
  const schoolsToShow = school === "ALL" ? DB.Schools : DB.Schools.filter(s => s.code === school);
  const data = schoolsToShow.map(s => {
    const sRows = rows.filter(r => r.school_code === s.code);
    const total = sRows.reduce((sum, row) => sum + row.total_students, 0);
    return {
      school: s.code,
      full: total ? sRows.reduce((sum, row) => sum + row.full_scholarship, 0) / total * 100 : 0,
      partial: total ? sRows.reduce((sum, row) => sum + row.partial_scholarship, 0) / total * 100 : 0,
      self: total ? sRows.reduce((sum, row) => sum + row.self_funded, 0) / total * 100 : 0
    };
  });

  const root = getCleanRoot("chartColumn");
  const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));
  const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "school", renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }) }));
  xAxis.data.setAll(data);
  axisTitle(root, xAxis, "School", false);
  const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, {
    min: 0, max: 100, strictMinMax: true, numberFormat: "#'%'",
    renderer: am5xy.AxisRendererY.new(root, {})
  }));
  axisTitle(root, yAxis, "Share of enrolled students", true);

  function makeSeries(name, field, colorHex) {
    const series = chart.series.push(am5xy.ColumnSeries.new(root, {
      name, xAxis, yAxis, valueYField: field, categoryXField: "school",
      stacked: true, fill: am5.color(colorHex), stroke: am5.color(colorHex)
    }));
    series.columns.template.setAll({
      tooltipText: "{name} ({categoryX}): [bold]{valueY.formatNumber('0.0')}%[/] of students",
      width: am5.percent(72)
    });
    series.data.setAll(data);
    series.appear(600);
  }
  // Scholarship tiers use the shared chart blue palette.
  makeSeries("Full Scholarship", "full", INTENSITY_COLORS[0]);
  makeSeries("Partial Scholarship", "partial", INTENSITY_COLORS[1]);
  makeSeries("Self-Funded", "self", INTENSITY_COLORS[2]);

  const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 8 }));
  legend.data.setAll(chart.series.values);
  chart.appear(600, 100);
}

/* ---------- CHART 2: Revenue by School ---------- */
function renderRevenueChart() {
  const { year, school } = getActiveFilters();
  const rows = getFilteredEnrollments(year, school);
  const data = DB.Schools
    .filter(item => school === "ALL" || item.code === school)
    .map(s => {
      const schoolRows = rows.filter(row => row.school_code === s.code);
      const totalStudents = schoolRows.reduce((sum, row) => sum + row.total_students, 0);
      const totalRevenueM = schoolRows.reduce((sum, row) => sum + row.net_revenue_m_egp, 0);
      return {
        school_code: s.code,
        total_revenue_m_egp: totalRevenueM,
        revenue_per_student: totalStudents ? Math.round(totalRevenueM * 1000000 / totalStudents) : 0
      };
    });
  const valueField = showTotalRevenue ? "total_revenue_m_egp" : "revenue_per_student";
  data.sort((a, b) => b[valueField] - a[valueField]);

  const toggleButton = document.getElementById("revenueMetricToggle");
  toggleButton.textContent = showTotalRevenue ? "Show revenue per student" : "Show total revenue";
  toggleButton.setAttribute("aria-pressed", String(showTotalRevenue));
  document.getElementById("revenueTitle").textContent = showTotalRevenue
    ? "2. Total Tuition Revenue by School"
    : "2. Tuition Revenue by School";

  const root = getCleanRoot("chartRevenue");
  const chart = root.container.children.push(am5xy.XYChart.new(root, {
    panX: false, panY: false, layout: root.verticalLayout, paddingRight: 24
  }));
  const xAxis = chart.xAxes.push(am5xy.ValueAxis.new(root, {
    min: 0,
    numberFormat: showTotalRevenue ? "#,##0.0" : "#,###",
    renderer: am5xy.AxisRendererX.new(root, {})
  }));
  const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, {
    categoryField: "school_code",
    renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 20 })
  }));
  yAxis.data.setAll(data);
  axisTitle(root, xAxis, showTotalRevenue
    ? "Total net tuition revenue (million EGP)"
    : "Net tuition revenue per student (EGP)", false);
  axisTitle(root, yAxis, "School", true);

  const series = chart.series.push(am5xy.ColumnSeries.new(root, {
    xAxis, yAxis, valueXField: valueField, categoryYField: "school_code"
  }));
  series.columns.template.setAll({
    height: am5.percent(65),
    tooltipText: showTotalRevenue
      ? "{school_code}: [bold]{valueX.formatNumber('#,##0.0')} million EGP[/] total net tuition revenue"
      : "{school_code}: [bold]{valueX.formatNumber('#,###')} EGP/student[/]"
  });
  const schoolColor = (color, target) => {
    const code = target.dataItem && target.dataItem.dataContext && target.dataItem.dataContext.school_code;
    return code && DB_SCHOOL_COLORS[code] ? am5.color(DB_SCHOOL_COLORS[code]) : color;
  };
  series.columns.template.adapters.add("fill", schoolColor);
  series.columns.template.adapters.add("stroke", schoolColor);
  series.data.setAll(data);
  chart.appear(600, 100);
}

/* ---------- CHART 1: Enrollment and GPA Trends (All Years) ---------- */
function renderLineChart() {
  const metric = (document.querySelector('input[name="lineMetric"]:checked') || { value: "students" }).value;
  const checkedSchools = Array.from(document.querySelectorAll(".lineSchoolCb:checked")).map(cb => cb.value);
  const { school } = getActiveFilters();
  const perProgram = school !== "ALL"; // school selected -> break down into its programs
  document.querySelectorAll(".lineSchoolCb").forEach(cb => {
    cb.closest(".pill").style.display = perProgram ? "none" : "";
  });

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

  seriesKeys.forEach(key => {
    const color = perProgram ? getProgramColor(key) : DB_SCHOOL_COLORS[key];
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
  // legend for chart 1 (school colors; per-program view uses categorical colors)
  const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 4 }));
  legend.data.setAll(chart.series.values);
  chart.appear(600, 100);
}

/* ---------- CHART 5: Average Semester Pass Rate by School (All Years) ---------- */
function renderPassRateHeatmap() {
  const { school } = getActiveFilters();
  const schoolsToShow = school === "ALL"
    ? DB.Schools
    : DB.Schools.filter(s => s.code === school);
  const semesterAverages = new Map();
  DB.Course_Metrics
    .filter(metric => school === "ALL" || metric.school_code === school)
    .forEach(metric => {
      const key = `${metric.school_code}|${metric.year}`;
      const aggregate = semesterAverages.get(key) || { total: 0, count: 0 };
      aggregate.total += metric.pass_rate;
      aggregate.count += 1;
      semesterAverages.set(key, aggregate);
    });
  const years = YEARS.map(String);
  const data = schoolsToShow.flatMap(schoolData => years.map(year => {
    const aggregate = semesterAverages.get(`${schoolData.code}|${year}`);
    return {
      school_code: schoolData.code,
      year,
      pass_rate: aggregate ? Number((aggregate.total / aggregate.count).toFixed(1)) : 0
    };
  }));

  const root = getCleanRoot("chartPassRate");
  const chart = root.container.children.push(am5xy.XYChart.new(root, {
    panX: false, panY: false, layout: root.verticalLayout
  }));
  const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, {
    categoryField: "year",
    renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 28 })
  }));
  xAxis.data.setAll(years.map(year => ({ year })));
  axisTitle(root, xAxis, "Academic Year", false);
  const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, {
    categoryField: "school_code",
    renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 24 })
  }));
  yAxis.data.setAll(schoolsToShow.map(item => ({ school_code: item.code })));
  axisTitle(root, yAxis, "School", true);

  const series = chart.series.push(am5xy.ColumnSeries.new(root, {
    xAxis,
    yAxis,
    categoryXField: "year",
    categoryYField: "school_code",
    valueField: "pass_rate",
    calculateAggregates: true
  }));
  series.columns.template.setAll({
    width: am5.percent(92),
    height: am5.percent(88),
    stroke: am5.color("#ffffff"),
    strokeWidth: 2,
    tooltipText: "{school_code} ({year}): [bold]{value.formatNumber('0.0')}%[/] average semester pass rate"
  });
  series.set("heatRules", [{
    target: series.columns.template,
    dataField: "value", // heat rules read the series value key, not the custom field name
    key: "fill",
    min: am5.color(HEATMAP_BLUE_RAMP[0]),
    max: am5.color(HEATMAP_BLUE_RAMP[1]),
    minValue: 70,
    maxValue: 100
  }]);
  series.data.setAll(data);
  series.bullets.push(() => {
    const label = am5.Label.new(root, {
      text: "{pass_rate.formatNumber('0')}%",
      populateText: true,
      centerX: am5.p50,
      centerY: am5.p50,
      fontSize: 12,
      fill: am5.color("#ffffff")
    });
    // dark text on the light end of the ramp, white on the dark end
    label.adapters.add("fill", (fill, target) => {
      const item = target.dataItem && target.dataItem.dataContext;
      return item && item.pass_rate < 85 ? am5.color("#1F2933") : fill;
    });
    return am5.Bullet.new(root, { sprite: label });
  });
  chart.appear(600, 100);
}

/* ---------- CHART 3: Publication Share by Primary Research Area ---------- */
function renderResearchSharePie() {
  const { year, school } = getActiveFilters();
  const filtered = getResearchFacts().filter(row =>
    row.publication_year === year && (school === "ALL" || row.school_code === school)
  );
  const areas = [...DB.Research_Areas].sort((a, b) => a.research_area_id.localeCompare(b.research_area_id));
  const primaryAreas = filtered.filter(row => row.area_is_primary);
  const areaCounts = countUniqueResearchPublications(primaryAreas, row => row.research_area_id);
  const pieData = areas.map((area, index) => {
    const publications = areaCounts.get(area.research_area_id);
    return {
      label: area.name,
      value: publications ? publications.size : 0,
      color: RESEARCH_AREA_COLORS[index % RESEARCH_AREA_COLORS.length]
    };
  }).filter(item => item.value > 0);

  const pieRoot = getCleanRoot("chartResearchPie");
  compactResearchLayout = document.getElementById("chartResearchPie").clientWidth < 520;
  if (pieData.length === 1) {
    pieRoot.container.children.push(am5.Label.new(pieRoot, {
      text: `All ${pieData[0].value} synthetic publications in this selection are in "${pieData[0].label}" (100% share).`,
      x: am5.p50,
      y: am5.p50,
      centerX: am5.p50,
      centerY: am5.p50,
      maxWidth: 280,
      oversizedBehavior: "wrap",
      textAlign: "center",
      fontSize: 14,
      fill: am5.color(MUTED)
    }));
    return;
  }
  const pieChart = pieRoot.container.children.push(am5percent.PieChart.new(pieRoot, {
    layout: compactResearchLayout ? pieRoot.verticalLayout : pieRoot.horizontalLayout,
    innerRadius: am5.percent(48)
  }));
  pieChart.seriesContainer.setAll({
    width: am5.percent(compactResearchLayout ? 100 : 54),
    height: am5.percent(compactResearchLayout ? 68 : 100)
  });
  const pieSeries = pieChart.series.push(am5percent.PieSeries.new(pieRoot, {
    valueField: "value",
    categoryField: "label",
    radius: am5.percent(78)
  }));
  pieSeries.set("colors", am5.ColorSet.new(pieRoot, {
    colors: pieData.map(item => am5.color(item.color))
  }));
  pieSeries.slices.template.setAll({
    stroke: am5.color("#ffffff"),
    strokeWidth: 2,
    tooltipText: "{category}: [bold]{value}[/] synthetic publications ({valuePercentTotal.formatNumber('0.0')}%)"
  });
  pieSeries.labels.template.setAll({
    text: "{valuePercentTotal.formatNumber('0.0')}%",
    radius: 18,
    fontSize: 11,
    fontWeight: "600",
    fill: am5.color("#1F2933"),
    textAlign: "center"
  });
  pieSeries.labels.template.set("visible", true);
  pieSeries.ticks.template.setAll({
    visible: true,
    stroke: am5.color(MUTED),
    strokeWidth: 1,
    strokeOpacity: 0.8
  });
  pieSeries.data.setAll(pieData);
  const legend = pieChart.children.push(am5.Legend.new(pieRoot, {
    width: am5.percent(compactResearchLayout ? 100 : 46),
    height: am5.percent(compactResearchLayout ? 32 : 100),
    layout: pieRoot.verticalLayout,
    centerY: compactResearchLayout ? am5.p100 : am5.p50,
    y: compactResearchLayout ? am5.p100 : am5.p50,
    marginLeft: compactResearchLayout ? 0 : 6,
    marginTop: compactResearchLayout ? 2 : 0
  }));
  legend.labels.template.setAll({
    fontSize: compactResearchLayout ? 9 : 11,
    maxWidth: compactResearchLayout ? 280 : 150,
    oversizedBehavior: "wrap"
  });
  legend.valueLabels.template.setAll({ text: "{value}", fontSize: 11 });
  legend.data.setAll(pieSeries.dataItems);
  pieSeries.appear(600, 100);
}

window.addEventListener("resize", () => {
  const chart = document.getElementById("chartResearchPie");
  if (!chart || !DB.Research_Areas.length) return;
  const compact = chart.clientWidth < 520;
  if (compact !== compactResearchLayout) renderResearchSharePie();
});

/* ---------- CHART 6: Program Employment Estimate (Synthetic) ---------- */
function renderEmploymentChart() {
  const { year, school } = getActiveFilters();
  const rows = getFilteredEnrollments(year, school);
  const sorted = [...rows].sort((a, b) => b.employment_rate - a.employment_rate);

  const root = getCleanRoot("chartEmployment");
  const chart = root.container.children.push(am5xy.XYChart.new(root, {
    panX: false, panY: false, layout: root.verticalLayout
  }));
  const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, {
    categoryField: "program_name",
    renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 16 })
  }));
  yAxis.data.setAll(sorted);
  yAxis.get("renderer").labels.template.setAll({
    fontSize: 10, maxWidth: 190, oversizedBehavior: "wrap"
  });
  axisTitle(root, yAxis, "Program", true);
  const xAxis = chart.xAxes.push(am5xy.ValueAxis.new(root, {
    min: 0,
    max: 100,
    strictMinMax: true,
    numberFormat: "#'%'",
    renderer: am5xy.AxisRendererX.new(root, {})
  }));
  axisTitle(root, xAxis, "Synthetic employment estimate (%)", false);

  const series = chart.series.push(am5xy.ColumnSeries.new(root, {
    xAxis, yAxis, valueXField: "employment_rate", categoryYField: "program_name"
  }));
  series.columns.template.setAll({
    height: am5.percent(70),
    tooltipText: "{program_name}: [bold]{valueX}%[/] synthetic employment estimate"
  });
  const schoolColor = (color, target) => {
    const data = target.dataItem && target.dataItem.dataContext;
    return data && DB_SCHOOL_COLORS[data.school_code] ? am5.color(DB_SCHOOL_COLORS[data.school_code]) : color;
  };
  series.columns.template.adapters.add("fill", schoolColor);
  series.columns.template.adapters.add("stroke", schoolColor);
  series.bullets.push(() => am5.Bullet.new(root, {
    locationX: 1,
    sprite: am5.Label.new(root, {
      text: "{valueX.formatNumber('0.0')}%",
      populateText: true,
      centerY: am5.p50,
      centerX: am5.p100,
      dx: -6,
      fill: am5.color("#ffffff"),
      fontSize: 11,
      fontWeight: "600"
    })
  }));
  series.data.setAll(sorted);
  chart.appear(600, 100);

  const legend = document.getElementById("employmentLegend");
  legend.innerHTML = "";
  DB.Schools
    .filter(item => school === "ALL" || item.code === school)
    .forEach(item => {
      const entry = document.createElement("span");
      entry.className = "school-legend-item";
      entry.title = item.name;
      const swatch = document.createElement("span");
      swatch.className = "school-legend-swatch";
      swatch.style.backgroundColor = DB_SCHOOL_COLORS[item.code];
      entry.append(swatch, document.createTextNode(item.code));
      legend.appendChild(entry);
    });
}

/* ---------- Master refresh ---------- */

// Re-renders the KPIs, the summary and all charts for the current filters
function renderAllCharts() {
  updateKPIs();
  updateSummary();
  renderColumnChart();
  renderRevenueChart();
  renderLineChart();
  renderPassRateHeatmap();
  renderResearchSharePie();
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
      (k.sub ? `<div class="kpi-delta" id="${k.id}Sub" style="color:${MUTED}"></div>` : "") +
      (k.note ? `<div class="kpi-note">${k.note}</div>` : "");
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

// Builds the toggles for chart 1
function buildControls() {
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
  const { year, school } = getActiveFilters();
  if (tableName === "Enrollments" || tableName === "Course_Metrics") {
    return rows.filter(r => r.year === year && (school === "ALL" || r.school_code === school));
  }
  if (tableName === "Research_Areas") return rows;
  if (["Research_Publications", "Publication_Schools", "Publication_Areas"].includes(tableName)) {
    const publicationIds = new Set(getResearchFacts()
      .filter(row => row.publication_year === year && (school === "ALL" || row.school_code === school))
      .map(row => row.publication_id));
    if (tableName === "Research_Publications") {
      return rows.filter(row => row.publication_year === year && publicationIds.has(row.publication_id));
    }
    if (tableName === "Publication_Schools") {
      return rows.filter(row =>
        publicationIds.has(row.publication_id) && (school === "ALL" || row.school_code === school)
      );
    }
    return rows.filter(row => publicationIds.has(row.publication_id));
  }
  return rows;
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
const TABLE_LABELS = {
  Schools: "Schools",
  Programs: "Programs",
  Enrollments: "Enrollments",
  Course_Metrics: "Course_Metrics",
  Research_Publications: "Research Publications",
  Research_Areas: "Research Areas",
  Publication_Schools: "Publication Schools",
  Publication_Areas: "Publication Areas"
};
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

// Loads the dashboard tables from Flask, builds the UI, then renders
async function start() {
  try {
    const [schools, programs, enrollments, metrics, researchData] = await Promise.all([
      fetch("/api/schools").then(r => r.json()),
      fetch("/api/programs").then(r => r.json()),
      fetch("/api/enrollments").then(r => r.json()),
      fetch("/api/course_metrics").then(r => r.json()),
      fetch("/api/research_data").then(r => r.json()),
    ]);
    DB.Schools = schools;
    DB.Schools.forEach(school => { DB_SCHOOL_COLORS[school.code] = school.color; });
    DB.Programs = programs;
    DB.Enrollments = enrollments;
    DB.Course_Metrics = metrics;
    DB.Research_Publications = researchData.Research_Publications;
    DB.Research_Areas = researchData.Research_Areas;
    DB.Publication_Schools = researchData.Publication_Schools;
    DB.Publication_Areas = researchData.Publication_Areas;
  } catch (e) {
    const box = document.getElementById("errorBox");
    box.style.display = "block";
    box.textContent = "Could not reach the data server. Start Flask (python backend/app.py) and reload.";
    return;
  }

  YEARS = [...new Set(DB.Enrollments.map(r => r.year))].sort((a, b) => a - b);

  document.getElementById("categoryTag").textContent = "INSTITUTIONAL ANALYTICS";
  document.getElementById("dashboardTitle").textContent = "Zewail City Institutional Analytics";
  document.getElementById("infoTooltip").textContent = "The Academic Year filter applies to the KPIs, summary, and charts 2, 3, 4, and 6. Charts 1 and 5 intentionally show all years; the School filter applies to both. All figures, including 2026, are synthetic demo data, not verified institutional results.";
  document.getElementById("footerText").textContent = "All figures are synthetic demo data, not official university statistics. Net revenue assumes partial scholarships waive 50% of tuition; revenue is in million EGP.";
  const schoolLabel = DB.Schools.length === 1 ? "School" : "Schools";
  const programLabel = DB.Programs.length === 1 ? "Program" : "Programs";
  document.getElementById("recordCount").textContent =
    `${DB.Schools.length} ${schoolLabel} · ${DB.Programs.length} ${programLabel} · ${YEARS[0]}–${YEARS[YEARS.length - 1]}`;

  buildFilters();
  buildKPIs();
  buildControls();

  document.getElementById("infoBadge").addEventListener("click", () => {
    document.getElementById("infoBadge").classList.toggle("show");
  });

  // "View data tables" button, added to the header row
  document.getElementById("viewDbBtn").addEventListener("click", openDbModal);
  document.getElementById("revenueMetricToggle").addEventListener("click", () => {
    showTotalRevenue = !showTotalRevenue;
    renderRevenueChart();
  });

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