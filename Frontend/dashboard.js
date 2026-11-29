
  /* =========================================================================
     DASHBOARD_CONFIG — edit everything project-specific here.
     ========================================================================= */
  const DASHBOARD_CONFIG = {
    title: "Executive Scorecard",
    categoryTag: "ANALYTICS",
    infoNote: "Filters recompute every chart, KPI, and the summary sentence instantly. All figures reflect the currently filtered rows.",
    footer: "", // optional footer line ("" hides it)

    // ---------- Sample data (640 records) ----------
    data: (() => {
      const categories = ["Electronics", "Apparel", "Home", "Beauty", "Sports", "Grocery"];
      const regions = ["North", "South", "East", "West"];
      const baseRev = { Electronics: 120, Apparel: 80, Home: 95, Beauty: 60, Sports: 70, Grocery: 50 };
      const rows = [];
      let seed = 42;
      function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
      for (let i = 0; i < 640; i++) {
        const cat = categories[Math.floor(rnd() * categories.length)];
        const reg = regions[Math.floor(rnd() * regions.length)];
        const period = 1 + Math.floor(rnd() * 24);
        const revenue = Math.max(5, Math.round((baseRev[cat] + rnd() * 60 - 10) * (1 + (period - 12) * 0.01)));
        const satisfaction = Math.min(100, Math.max(40, Math.round(70 + rnd() * 25 + (cat === "Beauty" ? 5 : 0))));
        const quality = Math.min(100, Math.max(40, Math.round(75 + rnd() * 20)));
        const delivery = Math.min(100, Math.max(40, Math.round(68 + rnd() * 24)));
        const efficiency = Math.min(100, Math.max(40, Math.round(65 + rnd() * 30)));
        rows.push({ period, category: cat, region: reg, revenue, satisfaction, quality, delivery, efficiency });
      }
      return rows;
    })(),

    // ---------- Filters ----------
    filters: [
      { key: "region", label: "Region", allLabel: "All Regions" },
      { key: "category", label: "Category", allLabel: "All Categories" }
    ],

    // ---------- Executive summary generator ----------
    summary: (rows) => {
      if (!rows.length) return "No records match the selected filters.";
      const totalRevenue = rows.reduce((a, b) => a + b.revenue, 0);
      const avgSat = rows.reduce((a, b) => a + b.satisfaction, 0) / rows.length;
      const byCat = {};
      rows.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + r.revenue; });
      const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
      const topCat = sorted.length ? sorted[0][0] : "—";
      const bottomCat = sorted.length ? sorted[sorted.length - 1][0] : "—";
      return "Across " + rows.length + " records, total revenue is " + formatValue(totalRevenue, "currency", { compact: true, prefix: "$" }) +
        " with an average satisfaction of " + avgSat.toFixed(1) + "%. " + topCat + " leads revenue, while " + bottomCat + " trails.";
    },

    // ---------- KPIs ----------
    kpis: [
      { label: "Total Revenue", format: "currency", compact: true, prefix: "$", value: (rows) => rows.reduce((a, b) => a + b.revenue, 0) },
      { label: "Avg Satisfaction", format: "percent", fraction: false, decimals: 1, value: (rows) => rows.reduce((a, b) => a + b.satisfaction, 0) / (rows.length || 1) },
      { label: "Avg Quality", format: "decimal", decimals: 1, value: (rows) => rows.reduce((a, b) => a + b.quality, 0) / (rows.length || 1) },
      { label: "Avg Efficiency", format: "percent", fraction: false, decimals: 1, value: (rows) => rows.reduce((a, b) => a + b.efficiency, 0) / (rows.length || 1) }
    ],

    // ---------- Chart mappings ----------
    charts: {
      trend: {
        title: "Revenue Trend by Period",
        periodField: "period",
        valueField: "revenue",
        aggregate: "sum",
        format: "compact"
      },
      distribution: {
        title: "Revenue Distribution by Category",
        categoryField: "category",
        valueField: "revenue"
      },
      gauge: {
        title: "Target Achievement",
        label: "Efficiency vs Target",
        format: "percent",
        fraction: true,
        decimals: 1,
        max: 1,
        value: (rows) => (rows.reduce((a, b) => a + b.efficiency, 0) / (rows.length || 1)) / 100
      },
      ranked: {
        title: "Top Categories by Revenue",
        categoryField: "category",
        valueField: "revenue",
        aggregate: "sum",
        format: "compact"
      },
      radar: {
        title: "Performance Radar",
        entityField: "category",
        dimensions: [
          { field: "satisfaction", label: "Satisfaction" },
          { field: "quality", label: "Quality" },
          { field: "delivery", label: "Delivery" },
          { field: "efficiency", label: "Efficiency" }
        ],
        aggregate: "avg",
        max: 100
      },
      cumulative: {
        title: "Pareto: Revenue by Category",
        categoryField: "category",
        valueField: "revenue",
        aggregate: "sum",
        format: "compact"
      }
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
  function quartiles(arr) {
    const s = [...arr].sort((a, b) => a - b);
    const q = (p) => {
      if (!s.length) return 0;
      const idx = (s.length - 1) * p;
      const lo = Math.floor(idx), hi = Math.ceil(idx);
      if (lo === hi) return s[lo];
      return s[lo] * (hi - idx) + s[hi] * (idx - lo);
    };
    return { min: s[0], q1: q(0.25), median: q(0.5), q3: q(0.75), max: s[s.length - 1] };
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

  // ---------- Canvas helpers ----------
  function setupCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height };
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawTooltipBox(ctx, x, y, lines, w, h) {
    const pad = 8, lineH = 16;
    ctx.font = "12px system-ui";
    const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + pad * 2;
    const th = lines.length * lineH + pad * 2;
    let tx = x + 12, ty = y - 12 - th;
    if (tx + tw > w) tx = x - tw - 12;
    if (ty < 0) ty = y + 12;
    if (tx < 0) tx = 4;
    if (ty + th > h) ty = h - th - 4;
    ctx.fillStyle = "rgba(31,41,51,0.92)";
    roundRect(ctx, tx, ty, tw, th, 6); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "left";
    lines.forEach((l, i) => ctx.fillText(l, tx + pad, ty + pad + (i + 1) * lineH - 4));
  }
  function noData(ctx, w, h) {
    ctx.fillStyle = "#6B7280"; ctx.font = "13px system-ui"; ctx.textAlign = "center";
    ctx.fillText("No data", w / 2, h / 2);
  }
  const CAT_COLORS = ["#3B5998", "#D99B26", "#4B7F6B", "#6B7280", "#1F2933", "#9CA3AF"];
  function truncate(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function formatAxis(v) {
    if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + "k";
    return Math.round(v).toString();
  }

  // ---------- Chart: Trend ----------
  function drawTrend() {
    const canvas = document.getElementById("chartTrend");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cfg = DASHBOARD_CONFIG.charts.trend;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.periodField);
    const data = [...groups.entries()]
      .map(([k, v]) => ({ x: k, y: aggregateRows(v, cfg.valueField, cfg.aggregate || "sum") }))
      .sort((a, b) => comparePeriod(a.x, b.x));
    canvas._data = data;
    const pad = { l: 44, r: 16, t: 16, b: 32 };
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
    if (!data.length) { noData(ctx, w, h); return; }
    const ys = data.map(d => d.y);
    const maxY = Math.max(...ys, 1);
    const minY = Math.min(0, Math.min(...ys));
    const range = maxY - minY || 1;
    const xScale = (i) => pad.l + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const yScale = (v) => pad.t + plotH - ((v - minY) / range) * plotH;

    // grid
    ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 1;
    ctx.fillStyle = "#6B7280"; ctx.font = "10px system-ui"; ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const val = minY + (range * i / 4);
      const y = yScale(val);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(formatAxis(val), pad.l - 6, y + 3);
    }
    // x labels
    ctx.textAlign = "center";
    const step = Math.max(1, Math.ceil(data.length / 8));
    data.forEach((d, i) => {
      if (i % step === 0 || i === data.length - 1) {
        ctx.fillText(String(d.x), xScale(i), h - 12);
      }
    });

    // area
    const grad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
    grad.addColorStop(0, "rgba(59,89,152,0.25)");
    grad.addColorStop(1, "rgba(59,89,152,0.02)");
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = xScale(i), y = yScale(d.y);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(xScale(data.length - 1), h - pad.b);
    ctx.lineTo(xScale(0), h - pad.b);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    // line
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = xScale(i), y = yScale(d.y);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#3B5998"; ctx.lineWidth = 2; ctx.stroke();

    // points
    data.forEach((d, i) => {
      const x = xScale(i), y = yScale(d.y);
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = i === data.length - 1 ? "#D99B26" : "#3B5998";
      ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    });

    // callout latest
    const last = data[data.length - 1];
    const lx = xScale(data.length - 1), ly = yScale(last.y);
    const label = formatValue(last.y, cfg.format || "number", cfg);
    ctx.font = "bold 11px system-ui";
    const tw = ctx.measureText(label).width + 12;
    let rx = lx - tw / 2, ry = ly - 26;
    if (rx < pad.l) rx = pad.l;
    if (rx + tw > w - pad.r) rx = w - pad.r - tw;
    ctx.fillStyle = "#1F2933";
    roundRect(ctx, rx, ry, tw, 18, 4); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center";
    ctx.fillText(label, rx + tw / 2, ry + 13);
    ctx.beginPath();
    ctx.moveTo(lx, ry + 18); ctx.lineTo(lx - 4, ry + 18); ctx.lineTo(lx, ly - 6); ctx.lineTo(lx + 4, ry + 18);
    ctx.closePath(); ctx.fill();

    // hover
    const mouse = canvas._mouse;
    if (mouse) {
      let hi = -1, best = 1e9;
      data.forEach((d, i) => {
        const dx = Math.abs(xScale(i) - mouse.x);
        if (dx < best) { best = dx; hi = i; }
      });
      if (best < 24) {
        const d = data[hi];
        const x = xScale(hi), y = yScale(d.y);
        ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.strokeStyle = "#D99B26"; ctx.lineWidth = 2; ctx.stroke();
        drawTooltipBox(ctx, x, y, [String(d.x), formatValue(d.y, cfg.format || "number", cfg)], w, h);
      }
    }
  }

  // ---------- Chart: Distribution (boxplot) ----------
  function drawDist() {
    const canvas = document.getElementById("chartDist");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cfg = DASHBOARD_CONFIG.charts.distribution;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.categoryField);
    const data = [...groups.entries()].map(([cat, vs]) => {
      const vals = vs.map(r => Number(r[cfg.valueField]));
      const q = quartiles(vals);
      return { cat, ...q, n: vals.length };
    }).sort((a, b) => b.median - a.median);
    canvas._data = data;
    const pad = { l: 40, r: 16, t: 16, b: 34 };
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
    if (!data.length) { noData(ctx, w, h); return; }
    const allVals = data.flatMap(d => [d.min, d.max]);
    const maxY = Math.max(...allVals, 1);
    const minY = Math.min(0, Math.min(...allVals));
    const range = maxY - minY || 1;
    const yScale = (v) => pad.t + plotH - ((v - minY) / range) * plotH;
    const slotW = plotW / data.length;

    // grid
    ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 1;
    ctx.fillStyle = "#6B7280"; ctx.font = "10px system-ui"; ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const val = minY + (range * i / 4);
      const y = yScale(val);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(formatAxis(val), pad.l - 6, y + 3);
    }

    // boxes
    data.forEach((d, i) => {
      const cx = pad.l + slotW * (i + 0.5);
      const bw = slotW * 0.5;
      const top = yScale(d.q3);
      const bottom = yScale(d.q1);
      // whisker
      ctx.strokeStyle = "#6B7280"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, yScale(d.max)); ctx.lineTo(cx, yScale(d.min)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 5, yScale(d.max)); ctx.lineTo(cx + 5, yScale(d.max)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 5, yScale(d.min)); ctx.lineTo(cx + 5, yScale(d.min)); ctx.stroke();
      // box
      ctx.fillStyle = "rgba(59,89,152,0.18)";
      ctx.strokeStyle = "#3B5998"; ctx.lineWidth = 1.5;
      ctx.fillRect(cx - bw / 2, top, bw, bottom - top);
      ctx.strokeRect(cx - bw / 2, top, bw, bottom - top);
      // median
      ctx.strokeStyle = "#D99B26"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - bw / 2, yScale(d.median)); ctx.lineTo(cx + bw / 2, yScale(d.median)); ctx.stroke();
    });

    // x labels
    ctx.fillStyle = "#6B7280"; ctx.font = "10px system-ui"; ctx.textAlign = "center";
    data.forEach((d, i) => {
      const cx = pad.l + slotW * (i + 0.5);
      ctx.fillText(truncate(d.cat, 10), cx, h - 12);
    });

    // hover
    const mouse = canvas._mouse;
    if (mouse) {
      const idx = Math.floor((mouse.x - pad.l) / slotW);
      if (idx >= 0 && idx < data.length) {
        const d = data[idx];
        const cx = pad.l + slotW * (idx + 0.5);
        const y = yScale(d.median);
        drawTooltipBox(ctx, cx, y, [
          String(d.cat),
          "min " + formatValue(d.min, "compact", cfg),
          "Q1 " + formatValue(d.q1, "compact", cfg),
          "med " + formatValue(d.median, "compact", cfg),
          "Q3 " + formatValue(d.q3, "compact", cfg),
          "max " + formatValue(d.max, "compact", cfg)
        ], w, h);
      }
    }
  }

  // ---------- Chart: Gauge ----------
  function drawGauge() {
    const canvas = document.getElementById("chartGauge");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cfg = DASHBOARD_CONFIG.charts.gauge;
    const rows = filteredRows();
    const raw = cfg.value(rows);
    const max = cfg.max != null ? cfg.max : 1;
    const frac = Math.max(0, Math.min(1, raw / max));
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 10;
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#E5E7EB";
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = "#3B5998";
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#1F2933"; ctx.font = "bold 14px system-ui";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(Math.round(frac * 100) + "%", cx, cy);
    ctx.textBaseline = "alphabetic";

    const valEl = document.getElementById("gaugeValue");
    valEl.textContent = formatValue(raw, cfg.format || "percent", cfg);
    document.getElementById("gaugeLabel").textContent = cfg.label || cfg.title;
  }

  // ---------- Chart: Ranked ----------
  function drawRanked() {
    const canvas = document.getElementById("chartRanked");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cfg = DASHBOARD_CONFIG.charts.ranked;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.categoryField);
    const data = [...groups.entries()]
      .map(([cat, vs]) => ({ cat, val: aggregateRows(vs, cfg.valueField, cfg.aggregate || "sum") }))
      .sort((a, b) => b.val - a.val);
    canvas._data = data;
    const pad = { l: 92, r: 56, t: 10, b: 10 };
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
    if (!data.length) { noData(ctx, w, h); return; }
    const maxVal = Math.max(...data.map(d => d.val), 1);
    const slotH = plotH / data.length;

    data.forEach((d, i) => {
      const y = pad.t + slotH * (i + 0.5);
      // label
      ctx.textAlign = "right"; ctx.fillStyle = "#1F2933"; ctx.font = "12px system-ui";
      ctx.fillText(truncate(d.cat, 14), pad.l - 8, y + 4);
      // guide line
      ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      // dot
      const x = pad.l + (d.val / maxVal) * plotW;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = CAT_COLORS[i % CAT_COLORS.length]; ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
      // value
      ctx.textAlign = "left"; ctx.fillStyle = "#6B7280"; ctx.font = "11px system-ui";
      ctx.fillText(formatValue(d.val, cfg.format || "compact", cfg), x + 8, y + 4);
    });

    // hover
    const mouse = canvas._mouse;
    if (mouse) {
      const idx = Math.floor((mouse.y - pad.t) / slotH);
      if (idx >= 0 && idx < data.length) {
        const d = data[idx];
        const y = pad.t + slotH * (idx + 0.5);
        const x = pad.l + (d.val / maxVal) * plotW;
        drawTooltipBox(ctx, x, y, [String(d.cat), formatValue(d.val, cfg.format || "compact", cfg)], w, h);
      }
    }
  }

  // ---------- Chart: Radar ----------
  function drawRadar() {
    const canvas = document.getElementById("chartRadar");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cfg = DASHBOARD_CONFIG.charts.radar;
    const rows = filteredRows();
    const dims = cfg.dimensions || [];
    const n = dims.length;
    if (!n) { noData(ctx, w, h); return; }
    const entityField = cfg.entityField;
    let entities = [];
    if (entityField) {
      const groups = groupRows(rows, entityField);
      entities = [...groups.entries()].map(([name, vs]) => ({
        name,
        values: dims.map(d => aggregateRows(vs, d.field, cfg.aggregate || "avg"))
      }));
      entities.sort((a, b) => {
        const av = a.values.reduce((x, y) => x + y, 0) / a.values.length;
        const bv = b.values.reduce((x, y) => x + y, 0) / b.values.length;
        return bv - av;
      });
      entities = entities.slice(0, 5);
    } else {
      entities = [{ name: "Overall", values: dims.map(d => aggregateRows(rows, d.field, cfg.aggregate || "avg")) }];
    }
    if (!entities.length) { noData(ctx, w, h); return; }

    const maxV = cfg.max != null ? cfg.max : 100;
    // Reserve a strip at the bottom for the legend so it never collides
    // with the lowest axis label.
    const legendH = 24;
    const cx = w / 2, cy = (h - legendH) / 2;
    const r = Math.min(w, h - legendH) / 2 - 30;
    const angleFor = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;

    // grid circles
    ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 1;
    for (let level = 1; level <= 4; level++) {
      const rr = r * (level / 4);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = angleFor(i);
        const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
    }
    // axes
    ctx.strokeStyle = "#E5E7EB";
    dims.forEach((d, i) => {
      const a = angleFor(i);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); ctx.stroke();
    });
    // axis labels
    ctx.fillStyle = "#6B7280"; ctx.font = "11px system-ui";
    dims.forEach((d, i) => {
      const a = angleFor(i);
      const lx = cx + (r + 16) * Math.cos(a), ly = cy + (r + 16) * Math.sin(a);
      ctx.textAlign = Math.cos(a) > 0.1 ? "left" : (Math.cos(a) < -0.1 ? "right" : "center");
      ctx.textBaseline = Math.sin(a) > 0.1 ? "top" : (Math.sin(a) < -0.1 ? "bottom" : "middle");
      ctx.fillText(d.label, lx, ly);
    });
    ctx.textBaseline = "alphabetic";

    // entities
    entities.forEach((ent, ei) => {
      const color = CAT_COLORS[ei % CAT_COLORS.length];
      ctx.beginPath();
      ent.values.forEach((v, i) => {
        const rr = r * (Math.min(v, maxV) / maxV);
        const a = angleFor(i);
        const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = color + "26"; ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      ent.values.forEach((v, i) => {
        const rr = r * (Math.min(v, maxV) / maxV);
        const a = angleFor(i);
        ctx.beginPath(); ctx.arc(cx + rr * Math.cos(a), cy + rr * Math.sin(a), 3, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill();
      });
    });

    // legend
    let ly = h - 12;
    ctx.font = "11px system-ui"; ctx.textAlign = "left";
    entities.forEach((ent, ei) => {
      const color = CAT_COLORS[ei % CAT_COLORS.length];
      const x = 12 + ei * 110;
      if (x + 100 > w) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, ly - 9, 10, 10);
      ctx.fillStyle = "#6B7280";
      ctx.fillText(truncate(ent.name, 12), x + 14, ly);
    });
  }

  // ---------- Chart: Cumulative ----------
  function drawCumulative() {
    const canvas = document.getElementById("chartCumulative");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cfg = DASHBOARD_CONFIG.charts.cumulative;
    const rows = filteredRows();
    const groups = groupRows(rows, cfg.categoryField);
    const base = [...groups.entries()]
      .map(([cat, vs]) => ({ cat, val: aggregateRows(vs, cfg.valueField, cfg.aggregate || "sum") }))
      .sort((a, b) => b.val - a.val);
    let cum = 0;
    const total = base.reduce((a, b) => a + b.val, 0) || 1;
    const data = base.map(d => {
      cum += d.val;
      return { cat: d.cat, val: d.val, cum: (cum / total) * 100 };
    });
    canvas._data = data;
    const pad = { l: 44, r: 40, t: 24, b: 46 };
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
    if (!data.length) { noData(ctx, w, h); return; }
    const maxVal = Math.max(...data.map(d => d.val), 1);
    const slotW = plotW / data.length;

    // grid (left)
    ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 1;
    ctx.fillStyle = "#6B7280"; ctx.font = "10px system-ui"; ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const val = (maxVal * i / 4);
      const y = pad.t + plotH - (val / maxVal) * plotH;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(formatAxis(val), pad.l - 6, y + 3);
    }
    // right axis percent
    ctx.textAlign = "left";
    for (let i = 0; i <= 4; i++) {
      const pct = i * 25;
      const y = pad.t + plotH - (pct / 100) * plotH;
      ctx.fillText(pct + "%", w - pad.r + 6, y + 3);
    }

    // bars
    data.forEach((d, i) => {
      const x = pad.l + slotW * i + slotW * 0.15;
      const bw = slotW * 0.7;
      const bh = (d.val / maxVal) * plotH;
      const y = pad.t + plotH - bh;
      ctx.fillStyle = "rgba(59,89,152,0.7)";
      ctx.fillRect(x, y, bw, bh);
    });

    // cumulative line
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = pad.l + slotW * i + slotW * 0.5;
      const y = pad.t + plotH - (d.cum / 100) * plotH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#D99B26"; ctx.lineWidth = 2; ctx.stroke();
    data.forEach((d, i) => {
      const x = pad.l + slotW * i + slotW * 0.5;
      const y = pad.t + plotH - (d.cum / 100) * plotH;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#D99B26"; ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    });

    // x labels rotated
    ctx.fillStyle = "#6B7280"; ctx.font = "10px system-ui"; ctx.textAlign = "right";
    data.forEach((d, i) => {
      const x = pad.l + slotW * i + slotW * 0.5;
      ctx.save();
      ctx.translate(x, h - pad.b + 4);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText(truncate(d.cat, 10), 0, 0);
      ctx.restore();
    });

    // legend
    ctx.font = "11px system-ui"; ctx.textAlign = "left";
    ctx.strokeStyle = "#D99B26"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(12, 12); ctx.lineTo(32, 12); ctx.stroke();
    ctx.fillStyle = "#6B7280"; ctx.fillText("Cumulative %", 36, 16);

    // hover
    const mouse = canvas._mouse;
    if (mouse) {
      const idx = Math.floor((mouse.x - pad.l) / slotW);
      if (idx >= 0 && idx < data.length) {
        const d = data[idx];
        const x = pad.l + slotW * idx + slotW * 0.5;
        const y = pad.t + plotH - (d.cum / 100) * plotH;
        drawTooltipBox(ctx, x, y, [
          String(d.cat),
          formatValue(d.val, cfg.format || "compact", cfg),
          "cum " + d.cum.toFixed(1) + "%"
        ], w, h);
      }
    }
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

  function registerCharts() {
    const ids = ["chartTrend", "chartDist", "chartGauge", "chartRanked", "chartRadar", "chartCumulative"];
    const draws = {
      chartTrend: drawTrend, chartDist: drawDist, chartGauge: drawGauge,
      chartRanked: drawRanked, chartRadar: drawRadar, chartCumulative: drawCumulative
    };
    ids.forEach(id => {
      const c = document.getElementById(id);
      c._draw = draws[id];
      c._mouse = null;
      if (id !== "chartGauge") {
        c.addEventListener("mousemove", (e) => {
          const rect = c.getBoundingClientRect();
          c._mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          c._draw();
        });
        c.addEventListener("mouseleave", () => {
          c._mouse = null;
          c._draw();
        });
      }
      const ro = new ResizeObserver(() => c._draw());
      ro.observe(c);
    });
  }

  function refreshAll() {
    const rows = filteredRows();
    document.getElementById("recordCount").textContent = rows.length + " records";
    updateKPIs();
    updateSummary();
    ["chartTrend", "chartDist", "chartGauge", "chartRanked", "chartRadar", "chartCumulative"].forEach(id => {
      const c = document.getElementById(id);
      if (c && c._draw) c._draw();
    });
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
    registerCharts();
    document.getElementById("infoBadge").addEventListener("click", () => {
      document.getElementById("infoBadge").classList.toggle("show");
    });
    refreshAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
  