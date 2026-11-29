  /* =========================================================================
     DASHBOARD_CONFIG — edit everything project-specific here.
     ========================================================================= */
  const DASHBOARD_CONFIG = {
    title: "Blaban Sales Dashboard",
    categoryTag: "SALES",
    infoNote: "Filters recompute every chart, KPI, and the summary sentence instantly. All figures reflect the currently filtered rows.",
    footer: "",

    // ---------- Data (loaded from SQLite via Flask) ----------
    data: [],

    // ---------- Filters ----------
    filters: [
      { key: "Region", label: "Region", allLabel: "All Regions" },
      { key: "Category", label: "Category", allLabel: "All Categories" }
    ],

    // ---------- Executive summary generator ----------
    summary: (rows) => {
      if (!rows.length) return "No records match the selected filters.";
      const totalSales = rows.reduce((a, b) => a + (Number(b.Total_Sales) || 0), 0);
      const avgRating = rows.reduce((a, b) => a + (Number(b.Store_Rating) || 0), 0) / rows.length;
      const byCat = {};
      rows.forEach(r => { byCat[r.Category] = (byCat[r.Category] || 0) + (Number(r.Total_Sales) || 0); });
      const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
      const topCat = sorted.length ? sorted[0][0] : "—";
      return "Across " + rows.length + " records, total sales are " + formatValue(totalSales, "currency", { compact: true, prefix: "$" }) +
        " with an average store rating of " + avgRating.toFixed(2) + ". " + topCat + " leads sales.";
    },

    // ---------- KPIs ----------
    kpis: [
      { label: "Total Sales", format: "currency", compact: true, prefix: "$", value: (rows) => rows.reduce((a, b) => a + (Number(b.Total_Sales) || 0), 0) },
      { label: "Avg Store Rating", format: "decimal", decimals: 2, value: (rows) => rows.reduce((a, b) => a + (Number(b.Store_Rating) || 0), 0) / (rows.length || 1) },
      { label: "Avg Delivery Time", format: "number", value: (rows) => rows.reduce((a, b) => a + (Number(b.Delivery_Time_Min) || 0), 0) / (rows.length || 1) },
      { label: "Total Quantity", format: "number", value: (rows) => rows.reduce((a, b) => a + (Number(b.Quantity) || 0), 0) }
    ],

    // ---------- Chart mappings ----------
    charts: {
      trend: { title: "Sales by Hour of Day", periodField: "Hour_of_Day", valueField: "Total_Sales", aggregate: "sum", format: "compact" },
      distribution: { title: "Sales Distribution by Category", categoryField: "Category", valueField: "Total_Sales" },
      gauge: { title: "Store Rating", label: "Avg Rating vs 5", format: "decimal", decimals: 2, max: 5, value: (rows) => rows.reduce((a, b) => a + (Number(b.Store_Rating) || 0), 0) / (rows.length || 1) },
      ranked: { title: "Top Regions by Sales", categoryField: "Region", valueField: "Total_Sales", aggregate: "sum", format: "compact" },
      radar: { title: "Performance Radar", entityField: "Category", dimensions: [ { field: "Store_Rating", label: "Rating" }, { field: "Unit_Price", label: "Price" }, { field: "Quantity", label: "Qty" }, { field: "Discount_Rate", label: "Discount" } ], aggregate: "avg", max: 100 },
      cumulative: { title: "Pareto: Sales by Category", categoryField: "Category", valueField: "Total_Sales", aggregate: "sum", format: "compact" }
    }
  };

  /* =========================================================================
     ENGINE (generic — no project-specific code below)
     ========================================================================= */

  // ---------- Helpers ----------
  function formatValue(v, format, opts) {
    opts = opts || {};
    switch (format) {
      case "number": return Math.round(v).toLocaleString();
      case "decimal": return Number(v).toFixed(opts.decimals != null ? opts.decimals : 1);
      case "currency": {
        const num = opts.compact ? compactNumber(v) : Number(v).toFixed(opts.decimals != null ? opts.decimals : 0);
        return (opts.prefix || "") + num + (opts.suffix || "");
      }
      case "compact": return compactNumber(v);
      case "percent": {
        const val = opts.fraction ? v * 100 : v;
        return val.toFixed(opts.decimals != null ? opts.decimals : 1) + "%";
      }
      default: return String(v);
    }
  }
  function compactNumber(n) {
    const abs = Math.abs(n);
    if (abs >= 1e6) return (n / 1e6).toFixed(1) + "M";
    if (abs >= 1e3) return (n / 1e3).toFixed(1) + "k";
    return Number(n).toFixed(0);
  }
  function groupRows(rows, field) {
    const m = new Map();
    rows.forEach(r => {
      const k = r[field];
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    });
    return m;
  }
  function aggregateRows(rows, field, agg) {
    const vals = rows.map(r => Number(r[field])).filter(n => Number.isFinite(n));
    if (!vals.length) return 0;
    switch (agg) {
      case "sum": return vals.reduce((a, b) => a + b, 0);
      case "avg": return vals.reduce((a, b) => a + b, 0) / vals.length;
      case "min": return Math.min(...vals);
      case "max": return Math.max(...vals);
      case "count": return vals.length;
      case "median": {
        const s = [...vals].sort((a, b) => a - b);
        const mid = Math.floor(s.length / 2);
        return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
      }
      default: return vals.reduce((a, b) => a + b, 0);
    }
  }
  function comparePeriod(a, b) {
    const na = Number(a), nb = Number(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  }
  function filteredRows() {
    let rows = DASHBOARD_CONFIG.data.slice();
    (DASHBOARD_CONFIG.filters || []).forEach(f => {
      const sel = document.getElementById("filter_" + f.key);
      const val = sel ? sel.value : "ALL";
      if (val !== "ALL") rows = rows.filter(r => String(r[f.key]) === String(val));
    });
    return rows;
  }
  const CAT_COLORS = ["#3B5998", "#D99B26", "#4B7F6B", "#6B7280", "#1F2933", "#9CA3AF"];
  function truncate(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

  // ---------- amCharts root manager ----------
  const chartRoots = {};
  function getCleanRoot(divId) {
    if (chartRoots[divId]) {
      chartRoots[divId].dispose();
    }
    const root = am5.Root.new(divId);
    root.setThemes([am5themes_Animated.new(root)]);
    chartRoots[divId] = root;
    return root;
  }

  // ---------- Chart: Trend (XY line/area) ----------
  function renderTrend() {
    const cfg = DASHBOARD_CONFIG.charts.trend;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.periodField);
    const data = [...groups.entries()]
      .map(([k, v]) => ({ hour: String(k), sales: aggregateRows(v, cfg.valueField, cfg.aggregate || "sum") }))
      .sort((a, b) => comparePeriod(a.hour, b.hour));

    const root = getCleanRoot("chartTrend");
    const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));

    const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "hour", renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }) }));
    xAxis.data.setAll(data);
    xAxis.children.push(am5.Label.new(root, { text: "Hour of Day", x: am5.p50, centerX: am5.p50, paddingTop: 8, fill: am5.color("#6B7280"), fontSize: 11 }));

    const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, { numberFormat: "#,###", renderer: am5xy.AxisRendererY.new(root, {}) }));
    yAxis.children.unshift(am5.Label.new(root, { text: "Total Sales", rotation: -90, y: am5.p50, centerX: am5.p50, fill: am5.color("#6B7280"), fontSize: 11 }));

    const series = chart.series.push(am5xy.LineSeries.new(root, {
      name: "Sales",
      xAxis, yAxis,
      valueYField: "sales",
      categoryXField: "hour",
      stroke: am5.color("#3B5998"),
      fill: am5.color("#3B5998"),
      tooltip: am5.Tooltip.new(root, { labelText: "Hour {categoryX}: {valueY.formatNumber('#,###')}" })
    }));
    series.strokes.template.setAll({ strokeWidth: 2 });
    series.fills.template.setAll({ visible: true, fillOpacity: 0.15 });
    series.bullets.push(() => am5.Bullet.new(root, { sprite: am5.Circle.new(root, { radius: 3, fill: am5.color("#3B5998"), stroke: am5.color("#ffffff"), strokeWidth: 1.5 }) }));
    series.data.setAll(data);

    chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));
    chart.set("scrollbarX", am5.Scrollbar.new(root, { orientation: "horizontal" }));
    chart.appear(600, 100);
  }

  // ---------- Chart: Distribution (Pie) ----------
  function renderDist() {
    const cfg = DASHBOARD_CONFIG.charts.distribution;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.categoryField);
    const data = [...groups.entries()].map(([cat, v], i) => ({ category: cat, value: aggregateRows(v, cfg.valueField, "sum"), color: CAT_COLORS[i % CAT_COLORS.length] }));

    const root = getCleanRoot("chartDist");
    const chart = root.container.children.push(am5percent.PieChart.new(root, { innerRadius: am5.percent(40), layout: root.verticalLayout }));
    const series = chart.series.push(am5percent.PieSeries.new(root, { valueField: "value", categoryField: "category" }));
    series.set("colors", am5.ColorSet.new(root, { colors: data.map(d => am5.color(d.color)) }));
    series.slices.template.setAll({ tooltipText: "{category}: {value} ({valuePercentTotal.formatNumber('0.0')}%)" });
    series.labels.template.setAll({ text: "{category}", fontSize: 11 });
    series.data.setAll(data);
    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 10 }));
    legend.data.setAll(series.dataItems);
    series.appear(600, 100);
  }

  // ---------- Chart: Gauge (Pie) ----------
  function renderGauge() {
    const cfg = DASHBOARD_CONFIG.charts.gauge;
    const rows = filteredRows();
    const raw = cfg.value(rows);
    const max = cfg.max != null ? cfg.max : 1;
    const data = [{ label: "Rating", value: raw }, { label: "Remaining", value: Math.max(0, max - raw) }];

    const root = getCleanRoot("chartGauge");
    const chart = root.container.children.push(am5percent.PieChart.new(root, { innerRadius: am5.percent(70), layout: root.verticalLayout }));
    const series = chart.series.push(am5percent.PieSeries.new(root, { valueField: "value", categoryField: "label" }));
    series.set("colors", am5.ColorSet.new(root, { colors: [am5.color("#3B5998"), am5.color("#E5E7EB")] }));
    series.slices.template.setAll({ stroke: am5.color("#ffffff"), strokeWidth: 1, tooltipText: "{category}: {value}" });
    series.labels.template.set("visible", false);
    series.ticks.template.set("visible", false);
    series.data.setAll(data);
    series.appear(600, 100);

    const valEl = document.getElementById("gaugeValue");
    valEl.textContent = formatValue(raw, cfg.format || "percent", cfg);
    document.getElementById("gaugeLabel").textContent = cfg.label || cfg.title;
  }

  // ---------- Chart: Ranked (horizontal bars) ----------
  function renderRanked() {
    const cfg = DASHBOARD_CONFIG.charts.ranked;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.categoryField);
    const data = [...groups.entries()]
      .map(([cat, v]) => ({ region: cat, sales: aggregateRows(v, cfg.valueField, cfg.aggregate || "sum") }))
      .sort((a, b) => b.sales - a.sales);

    const root = getCleanRoot("chartRanked");
    const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));

    const yAxis = chart.yAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "region", renderer: am5xy.AxisRendererY.new(root, { inversed: true, minGridDistance: 10 }) }));
    yAxis.data.setAll(data);
    const xAxis = chart.xAxes.push(am5xy.ValueAxis.new(root, { numberFormat: "#,###", renderer: am5xy.AxisRendererX.new(root, {}) }));
    xAxis.children.push(am5.Label.new(root, { text: "Total Sales", x: am5.p50, centerX: am5.p50, paddingTop: 8, fill: am5.color("#6B7280"), fontSize: 11 }));

    const series = chart.series.push(am5xy.ColumnSeries.new(root, {
      name: "Sales",
      xAxis, yAxis,
      valueXField: "sales",
      categoryYField: "region",
      fill: am5.color("#3B5998"),
      tooltip: am5.Tooltip.new(root, { labelText: "{categoryY}: {valueX.formatNumber('#,###')}" })
    }));
    series.columns.template.setAll({ tooltipText: "{categoryY}: {valueX.formatNumber('#,###')}", height: am5.percent(70), cornerRadiusTR: 4, cornerRadiusBR: 4 });
    series.data.setAll(data);

    chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));
    chart.appear(600, 100);
  }

  // ---------- Chart: Radar (normalized scales) ----------
  function renderRadar() {
    const cfg = DASHBOARD_CONFIG.charts.radar;
    const rows = filteredRows();
    const dims = cfg.dimensions || [];
    const groups = groupRows(rows, cfg.entityField);
    let entities = [...groups.entries()].map(([name, v]) => ({ name, values: dims.map(d => aggregateRows(v, d.field, cfg.aggregate || "avg")) }));
    entities.sort((a, b) => {
      const av = a.values.reduce((x, y) => x + y, 0) / (a.values.length || 1);
      const bv = b.values.reduce((x, y) => x + y, 0) / (b.values.length || 1);
      return bv - av;
    });
    entities = entities.slice(0, 5);

    // Normalize each dimension to a 0-100 index so different measurement scales
    // (rating 0-5, price ~, quantity ~, discount 0-1) can be compared fairly.
    const dimMax = dims.map((d, di) => Math.max(...entities.map(e => e.values[di]), 1));
    entities.forEach(e => {
      e.normValues = e.values.map((v, di) => (v / dimMax[di]) * 100);
    });

    const data = dims.map((d, i) => {
      const row = { metric: d.label };
      entities.forEach(e => { row[e.name] = e.normValues[i]; });
      return row;
    });

    const root = getCleanRoot("chartRadar");
    const chart = root.container.children.push(am5radar.RadarChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));
    const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "metric", renderer: am5radar.AxisRendererCircular.new(root, {}) }));
    xAxis.data.setAll(data);
    const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, { min: 0, max: 100, numberFormat: "#", renderer: am5radar.AxisRendererRadial.new(root, { minGridDistance: 25 }) }));

    entities.forEach((ent, ei) => {
      const series = chart.series.push(am5radar.RadarLineSeries.new(root, {
        name: ent.name,
        xAxis, yAxis,
        valueYField: ent.name,
        categoryXField: "metric",
        stroke: am5.color(CAT_COLORS[ei % CAT_COLORS.length]),
        fill: am5.color(CAT_COLORS[ei % CAT_COLORS.length]),
        tooltip: am5.Tooltip.new(root, { labelText: "{name}: {valueY.formatNumber('0.0')} / 100" })
      }));
      series.strokes.template.setAll({ strokeWidth: 2 });
      series.fills.template.setAll({ visible: true, fillOpacity: 0.12 });
      series.data.setAll(data);
      series.appear(600);
    });
    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
    legend.data.setAll(chart.series.values);
    chart.appear(600, 100);
  }

  // ---------- Chart: Cumulative / Pareto (column + line) ----------
  function renderCumulative() {
    const cfg = DASHBOARD_CONFIG.charts.cumulative;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.categoryField);
    const base = [...groups.entries()]
      .map(([cat, v]) => ({ cat, val: aggregateRows(v, cfg.valueField, cfg.aggregate || "sum") }))
      .sort((a, b) => b.val - a.val);
    let cum = 0;
    const total = base.reduce((a, b) => a + b.val, 0) || 1;
    const data = base.map(d => {
      cum += d.val;
      return { category: d.cat, sales: d.val, cum: Number((cum / total * 100).toFixed(1)) };
    });

    const root = getCleanRoot("chartCumulative");
    const chart = root.container.children.push(am5xy.XYChart.new(root, { panX: false, panY: false, layout: root.verticalLayout }));

    const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "category", renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }) }));
    xAxis.data.setAll(data);
    xAxis.get("renderer").labels.template.setAll({ rotation: -45, centerY: am5.p50, centerX: am5.p100 });

    const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, { numberFormat: "#,###", renderer: am5xy.AxisRendererY.new(root, {}) }));
    yAxis.children.unshift(am5.Label.new(root, { text: "Sales", rotation: -90, y: am5.p50, centerX: am5.p50, fill: am5.color("#6B7280"), fontSize: 11 }));

    const yAxis2 = chart.yAxes.push(am5xy.ValueAxis.new(root, { min: 0, max: 100, numberFormat: "#'%'", renderer: am5xy.AxisRendererY.new(root, { opposite: true }) }));
    yAxis2.children.push(am5.Label.new(root, { text: "Cumulative %", rotation: -90, y: am5.p50, centerX: am5.p50, fill: am5.color("#6B7280"), fontSize: 11 }));

    const colSeries = chart.series.push(am5xy.ColumnSeries.new(root, {
      name: "Sales",
      xAxis, yAxis,
      valueYField: "sales",
      categoryXField: "category",
      fill: am5.color("#3B5998"),
      tooltip: am5.Tooltip.new(root, { labelText: "{categoryX}: {valueY.formatNumber('#,###')}" })
    }));
    colSeries.columns.template.setAll({ tooltipText: "{categoryX}: {valueY.formatNumber('#,###')}", width: am5.percent(70), cornerRadiusTL: 4, cornerRadiusTR: 4 });

    const lineSeries = chart.series.push(am5xy.LineSeries.new(root, {
      name: "Cumulative %",
      xAxis, yAxis: yAxis2,
      valueYField: "cum",
      categoryXField: "category",
      stroke: am5.color("#D99B26"),
      tooltip: am5.Tooltip.new(root, { labelText: "Cumulative: {valueY}%" })
    }));
    lineSeries.strokes.template.setAll({ strokeWidth: 2 });
    lineSeries.bullets.push(() => am5.Bullet.new(root, { sprite: am5.Circle.new(root, { radius: 4, fill: am5.color("#D99B26"), stroke: am5.color("#ffffff"), strokeWidth: 1.5 }) }));

    colSeries.data.setAll(data);
    lineSeries.data.setAll(data);

    const legend = chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50, marginTop: 4 }));
    legend.data.setAll(chart.series.values);

    chart.set("cursor", am5xy.XYCursor.new(root, { behavior: "none" }));
    chart.appear(600, 100);
  }

  // ---------- Build UI ----------
  function buildFilters() {
    const bar = document.getElementById("filterBar");
    bar.innerHTML = "";
    (DASHBOARD_CONFIG.filters || []).forEach(f => {
      const wrap = document.createElement("div");
      wrap.className = "filter-wrap";
      const label = document.createElement("label");
      label.textContent = f.label; label.htmlFor = "filter_" + f.key;
      const sel = document.createElement("select");
      sel.id = "filter_" + f.key;
      const allOpt = document.createElement("option");
      allOpt.value = "ALL"; allOpt.textContent = f.allLabel || "All";
      sel.appendChild(allOpt);
      const vals = [...new Set(DASHBOARD_CONFIG.data.map(r => r[f.key]))]
        .sort((a, b) => (typeof a === "number" && typeof b === "number") ? a - b : String(a).localeCompare(String(b)));
      vals.forEach(v => {
        const o = document.createElement("option");
        o.value = v; o.textContent = v;
        sel.appendChild(o);
      });
      sel.addEventListener("change", refreshAll);
      wrap.appendChild(label); wrap.appendChild(sel);
      bar.appendChild(wrap);
    });
  }
  function buildKPIs() {
    const grid = document.getElementById("kpiGrid");
    grid.innerHTML = "";
    (DASHBOARD_CONFIG.kpis || []).forEach((k, i) => {
      const card = document.createElement("div");
      card.className = "kpi-card";
      card.innerHTML = '<div class="kpi-label">' + k.label + '</div><div class="kpi-value" id="kpi_' + i + '">—</div>';
      grid.appendChild(card);
    });
  }
  function updateKPIs() {
    const rows = filteredRows();
    (DASHBOARD_CONFIG.kpis || []).forEach((k, i) => {
      const el = document.getElementById("kpi_" + i);
      const v = k.value(rows);
      el.textContent = formatValue(v, k.format, k);
    });
  }
  function updateSummary() {
    const rows = filteredRows();
    document.getElementById("summary").textContent = DASHBOARD_CONFIG.summary(rows);
  }

  function refreshAll() {
    const rows = filteredRows();
    document.getElementById("recordCount").textContent = rows.length + " records";
    updateKPIs();
    updateSummary();
    renderTrend();
    renderDist();
    renderGauge();
    renderRanked();
    renderRadar();
    renderCumulative();
  }

  function init() {
    document.getElementById("categoryTag").textContent = DASHBOARD_CONFIG.categoryTag;
    document.getElementById("dashboardTitle").textContent = DASHBOARD_CONFIG.title;
    document.getElementById("infoTooltip").textContent = DASHBOARD_CONFIG.infoNote;
    document.getElementById("footerText").textContent = DASHBOARD_CONFIG.footer;
    const c = DASHBOARD_CONFIG.charts;
    document.getElementById("titleTrend").textContent = c.trend.title;
    document.getElementById("titleDist").textContent = c.distribution.title;
    document.getElementById("titleGauge").textContent = c.gauge.title;
    document.getElementById("titleRanked").textContent = c.ranked.title;
    document.getElementById("titleRadar").textContent = c.radar.title;
    document.getElementById("titleCumulative").textContent = c.cumulative.title;
    buildFilters();
    buildKPIs();
    document.getElementById("infoBadge").addEventListener("click", () => {
      document.getElementById("infoBadge").classList.toggle("show");
    });
    refreshAll();
  }

  async function start() {
    const res = await fetch("/api/rows");
    const rows = await res.json();
    DASHBOARD_CONFIG.data = rows;
    init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
