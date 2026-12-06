/* Home-page charts and headline figures. */
(function () {
  "use strict";

  const COLORS = {
    spacex: "#eef1f5",
    china: "#e0783f",
    other: "#4f5a68",
    ink: "#e6eaf0",
    muted: "#8e98a5",
    grid: "rgba(255, 255, 255, 0.07)",
    orbits: ["#eef1f5", "#9aa6b5", "#e0783f", "#4f5a68", "#f0a170", "#2c3440"],
    price: "#eef1f5",
    bg: "#0b0e13"
  };

  function fontFamily() {
    return '"Barlow", "Helvetica Neue", Arial, sans-serif';
  }

  function baseOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: window.LEO && window.LEO.reduceMotion ? false : { duration: 1100, easing: "easeOutQuart" },
      plugins: {
        legend: {
          labels: { font: { family: fontFamily(), size: 12 }, color: COLORS.ink, boxWidth: 12, boxHeight: 12 }
        },
        tooltip: {
          backgroundColor: "rgba(10, 13, 18, 0.96)",
          borderColor: "rgba(255, 255, 255, 0.16)",
          borderWidth: 1,
          cornerRadius: 0,
          padding: 12,
          titleColor: "#ffffff",
          bodyColor: "#c5ccd5",
          footerColor: "#ffffff",
          titleFont: { family: fontFamily(), weight: "600" },
          bodyFont: { family: fontFamily() },
          footerFont: { family: fontFamily(), weight: "600" }
        }
      }
    };
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  // Last UTC day covered by the log window (the rebuild date), e.g. "2026-12-04".
  function windowEndIso(stats) {
    const meta = window.LEO_META || {};
    return meta.window_end || stats.coverage_end || "";
  }

  let coverageEndIso = "";

  function isCompleteMonth(row) {
    const y = Number(row.month.slice(0, 4));
    const m = Number(row.month.slice(5, 7));
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return coverageEndIso > last;
  }

  function fillOverview(stats) {
    const L = window.LEO;
    coverageEndIso = windowEndIso(stats);
    const n = stats.n;
    const years = stats.by_year || { "2025": stats.n_2025, "2026": stats.n_2026 };
    const yearEntries = Object.keys(years).sort().map(function (y) { return { year: y, n: years[y] }; });

    setText("stat-n", L.formatInt(n));
    const start = (window.LEO_META && window.LEO_META.coverage_start_pretty) || stats.coverage_start;
    const end = (window.LEO_META && window.LEO_META.coverage_end_pretty) || stats.coverage_end;
    setText("stat-n-detail", start + " – " + end);

    // Primary year cards: first two years if present, otherwise collapse later via CSS isn't needed;
    // the HTML has 2025 and 2026 slots, fill dynamically.
    const y0 = yearEntries[0];
    const y1 = yearEntries[1];
    if (y0) {
      setText("stat-y0", L.formatInt(y0.n));
      setText("stat-y0-label", "In " + y0.year);
      const detail0 = y0.year === "2025" ? "Record year in this catalog" : y0.year + " attempts";
      setText("stat-y0-detail", detail0);
    }
    if (y1) {
      setText("stat-y1", L.formatInt(y1.n));
      setText("stat-y1-label", "In " + y1.year);
      const yearDone = coverageEndIso > y1.year + "-12-31";
      setText("stat-y1-detail", yearDone ? "Full year" : "Year to date, through " + end);
    }

    setText("stat-success", L.formatPct(stats.full_success_rate));
    setText("stat-success-detail", L.formatInt(stats.full_success) + " of " + L.formatInt(n) + "; " + L.formatInt(stats.partial) + " partial outcomes excluded");

    const spacexShare = L.share(stats.spacex, n);
    const us = (stats.countries || []).find(function (c) { return c[0] === "United States"; });
    const cn = (stats.countries || []).find(function (c) { return c[0] === "China"; });
    const usN = us ? us[1] : 0;
    const cnN = cn ? cn[1] : 0;

    const monthsByYear = {};
    (stats.monthly || []).forEach(function (m) {
      const y = m.month.slice(0, 4);
      (monthsByYear[y] || (monthsByYear[y] = [])).push(m);
    });
    // Only complete calendar months count toward the monthly pace.
    function rate(year) {
      const rows = (monthsByYear[year] || []).filter(isCompleteMonth);
      const total = rows.reduce(function (s, r) { return s + r.total; }, 0);
      return rows.length ? (total / rows.length) : 0;
    }
    const r2025 = rate("2025");
    const r2026 = rate("2026");
    let pace = "";
    if (r2025 && r2026) {
      const cmp = r2026 < r2025 ? "a little slower" : (r2026 > r2025 ? "a little faster" : "about even");
      pace = " Counting complete months only, " + (yearEntries[1] ? yearEntries[1].year : "the later year") +
        " is running " + cmp + ", at " + r2026.toFixed(1) + " attempts a month versus " + r2025.toFixed(1) + " in 2025.";
    }
    const busiest = yearEntries.slice().sort(function (a, b) { return b.n - a.n; })[0];
    const callout = (busiest ? busiest.year + " was the busiest year in this catalog, at " + L.formatInt(busiest.n) + " attempts." : "") +
      pace +
      " SpaceX flew " + L.formatInt(stats.spacex) + " attempts (" + spacexShare + "). U.S. launch sites accounted for " +
      L.formatInt(usN) + " (" + L.share(usN, n) + "), and China for " + L.formatInt(cnN) + " (" + L.share(cnN, n) + ").";
    setText("overview-callout", callout.trim());

    setText("share-spacex", spacexShare);
    setText("share-us", L.share(usN, n));
    setText("share-cn", L.share(cnN, n));

    const last = stats.last;
    if (last) {
      setText("latest-vehicle", last.vehicle || "—");
      setText("latest-mission", last.mission || last.launch_tag || "");
      setText("latest-date", last.date_utc + (last.time_utc ? " " + last.time_utc : ""));
      setText("latest-site", [last.launch_site, last.country].filter(Boolean).join(", "));
      const out = document.getElementById("latest-outcome");
      if (out) {
        out.textContent = "";
        const b = document.createElement("span");
        b.className = L.outcomeClass(last.outcome);
        b.textContent = last.outcome || "—";
        out.appendChild(b);
      }
    }
    if (L.armCountUps) L.armCountUps();
  }

  function cadenceChart(stats) {
    const monthly = stats.monthly || [];
    const labels = monthly.map(function (m) {
      return window.LEO.monthLabel(m.month, "year");
    });
    const showTick = monthly.map(function (m, i) {
      const mon = Number(m.month.slice(5));
      return mon === 1 || mon === 5 || mon === 9 || i === monthly.length - 1;
    });
    const ctx = document.getElementById("chart-cadence");
    if (!ctx || !window.Chart) return;
    new Chart(ctx, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          { label: "SpaceX", data: monthly.map(function (m) { return m.spacex; }), backgroundColor: COLORS.spacex, stack: "c" },
          { label: "China", data: monthly.map(function (m) { return m.china; }), backgroundColor: COLORS.china, stack: "c" },
          { label: "Other", data: monthly.map(function (m) { return m.other; }), backgroundColor: COLORS.other, stack: "c" }
        ]
      },
      options: Object.assign(baseOptions(), {
        interaction: { mode: "index", intersect: false },
        scales: {
          x: {
            stacked: true,
            grid: { display: false }, border: { color: "rgba(255,255,255,0.18)" },
            ticks: {
              color: COLORS.muted,
              font: { family: fontFamily(), size: 11 },
              maxRotation: 0,
              autoSkip: false,
              callback: function (value, index) {
                return showTick[index] ? this.getLabelForValue(value) : "";
              }
            }
          },
          y: {
            stacked: true,
            beginAtZero: true,
            suggestedMax: 45,
            grid: { color: COLORS.grid }, border: { display: false },
            ticks: { color: COLORS.muted, font: { family: fontFamily(), size: 11 } }
          }
        },
        plugins: Object.assign(baseOptions().plugins, {
          legend: { display: false },
          tooltip: Object.assign(baseOptions().plugins.tooltip, {
            callbacks: {
              title: function (items) {
                if (!items.length) return "";
                const row = monthly[items[0].dataIndex];
                if (!row) return "";
                return window.LEO.monthLabel(row.month, "year") + (isCompleteMonth(row) ? "" : " (month to date)");
              },
              footer: function (items) {
                const row = monthly[items[0].dataIndex];
                return row ? "Total: " + row.total : "";
              }
            }
          })
        })
      })
    });
  }

  function barChart(canvasId, rows, total) {
    const ctx = document.getElementById(canvasId);
    if (!ctx || !window.Chart) return;
    const labels = rows.map(function (r) { return r[0]; });
    const values = rows.map(function (r) { return r[1]; });
    new Chart(ctx, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: values.map(function (_, i) { return i === 0 ? COLORS.spacex : (i === 1 ? COLORS.china : COLORS.other); }),
          barPercentage: 0.62,
          categoryPercentage: 0.9
        }]
      },
      options: Object.assign(baseOptions(), {
        indexAxis: "y",
        plugins: {
          legend: { display: false },
          tooltip: Object.assign(baseOptions().plugins.tooltip, {
            callbacks: {
              label: function (item) {
                const n = item.raw;
                return " " + window.LEO.formatInt(n) + "  (" + window.LEO.share(n, total) + ")";
              }
            }
          })
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: COLORS.grid }, border: { display: false },
            ticks: { color: COLORS.muted, font: { family: fontFamily(), size: 11 } }
          },
          y: {
            grid: { display: false }, border: { color: "rgba(255,255,255,0.18)" },
            ticks: { color: COLORS.ink, font: { family: fontFamily(), size: 12 } }
          }
        }
      })
    });
  }

  function rollup(pairs, keep, otherLabel) {
    const head = pairs.slice(0, keep);
    const rest = pairs.slice(keep);
    const other = rest.reduce(function (s, r) { return s + r[1]; }, 0);
    if (other) head.push([otherLabel, other]);
    return head;
  }

  function orbitChart(stats) {
    const ctx = document.getElementById("chart-orbit");
    if (!ctx || !window.Chart) return;
    const main = ["LEO", "SSO", "GTO"];
    const parts = [];
    let other = 0;
    let otherBits = [];
    (stats.orbits || []).forEach(function (row) {
      if (main.indexOf(row[0]) >= 0) parts.push(row);
      else {
        other += row[1];
        otherBits.push(row[0] + " " + row[1]);
      }
    });
    if (other) parts.push(["Other", other]);
    new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: parts.map(function (r) { return r[0]; }),
        datasets: [{
          data: parts.map(function (r) { return r[1]; }),
          backgroundColor: COLORS.orbits,
          borderColor: COLORS.bg,
          borderWidth: 3,
          hoverOffset: 6
        }]
      },
      options: Object.assign(baseOptions(), {
        cutout: "72%",
        plugins: {
          legend: { position: "right", labels: { font: { family: fontFamily(), size: 13, weight: "600" }, color: COLORS.ink, boxWidth: 12, boxHeight: 12, padding: 16 } },
          tooltip: Object.assign(baseOptions().plugins.tooltip, {
            callbacks: {
              label: function (item) {
                return " " + item.label + ": " + window.LEO.formatInt(item.raw) + " (" + window.LEO.share(item.raw, stats.n) + ")";
              }
            }
          })
        }
      })
    });
    const note = document.getElementById("orbit-note");
    if (note && otherBits.length) {
      const named = (stats.orbits || []).filter(function (r) { return main.indexOf(r[0]) < 0; })
        .map(function (r) { return r[0] + " (" + r[1] + ")"; }).join(", ");
      note.textContent = "Other orbits are " + named + ". ISS and Chinese space-station flights are counted as LEO. Supersynchronous transfer and GEO missions are counted with GTO.";
    }
  }

  function priceChart(prices) {
    const ctx = document.getElementById("chart-price");
    if (!ctx || !window.Chart) return;
    const rows = prices.filter(function (p) { return p.chart_usd_per_kg_leo; })
      .map(function (p) {
        return {
          vehicle: p.vehicle,
          value: Number(p.chart_usd_per_kg_leo),
          label: p.chart_label || ("$" + Number(p.chart_usd_per_kg_leo).toLocaleString("en-US")),
          meta: p.chart_meta || ""
        };
      })
      .sort(function (a, b) { return b.value - a.value; });
    new Chart(ctx, {
      type: "bar",
      data: {
        labels: rows.map(function (r) { return r.vehicle; }),
        datasets: [{
          data: rows.map(function (r) { return r.value; }),
          backgroundColor: rows.map(function (_, i) { return i === 0 ? COLORS.china : COLORS.spacex; }),
          barPercentage: 0.6
        }]
      },
      options: Object.assign(baseOptions(), {
        indexAxis: "y",
        plugins: {
          legend: { display: false },
          tooltip: Object.assign(baseOptions().plugins.tooltip, {
            callbacks: {
              label: function (item) {
                const row = rows[item.dataIndex];
                return " " + row.label + " per kg to LEO — " + row.meta;
              }
            }
          })
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: COLORS.grid }, border: { display: false },
            ticks: {
              color: COLORS.muted,
              font: { family: fontFamily(), size: 11 },
              callback: function (v) { return "$" + Number(v).toLocaleString("en-US"); }
            }
          },
          y: {
            grid: { display: false }, border: { color: "rgba(255,255,255,0.18)" },
            ticks: { color: COLORS.ink, font: { family: fontFamily(), size: 12 } }
          }
        }
      })
    });
  }

  function money(n) {
    if (n === "" || n == null) return "—";
    const x = Number(n);
    if (!isFinite(x)) return "—";
    if (x >= 1e6) return "$" + (x / 1e6).toFixed(x % 1e6 === 0 ? 0 : 1) + " million";
    return "$" + x.toLocaleString("en-US");
  }

  function fillPriceTable(prices) {
    const tb = document.querySelector("#price-table tbody");
    if (!tb) return;
    tb.innerHTML = "";
    prices.forEach(function (p) {
      const tr = document.createElement("tr");
      const implied = p.chart_usd_per_kg_leo
        ? ("$" + Number(p.chart_usd_per_kg_leo).toLocaleString("en-US"))
        : "—";
      const figure = p.figure ? money(p.figure) : "—";
      const leo = p.leo_payload_kg ? Number(p.leo_payload_kg).toLocaleString("en-US") + " kg" : "—";
      const cells = [p.vehicle, figure, p.what || "—", leo, implied];
      cells.forEach(function (c, i) {
        const td = document.createElement("td");
        td.textContent = c;
        if (i === 1 || i === 3 || i === 4) td.className = "num";
        if (i === 0) td.className = "strong";
        if (i === 2) td.className = "muted";
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  }

  async function init() {
    const L = window.LEO;
    if (window.Chart) {
      Chart.defaults.font.family = fontFamily();
      Chart.defaults.color = COLORS.muted;
      Chart.defaults.borderColor = COLORS.grid;
    }
    try {
      const [stats, prices] = await Promise.all([
        L.loadJSON("data/stats.json"),
        L.loadJSON("data/prices.json")
      ]);
      fillOverview(stats);
      cadenceChart(stats);
      const providers = rollup(stats.providers || [], 8, "Other");
      // Label the Other provider row with a count of remaining providers
      const otherProviders = (stats.providers || []).length - 8;
      if (otherProviders > 0 && providers.length && providers[providers.length - 1][0] === "Other") {
        providers[providers.length - 1][0] = "Other (" + otherProviders + " providers)";
      }
      const countries = rollup(stats.countries || [], 7, "Other");
      barChart("chart-providers", providers, stats.n);
      barChart("chart-countries", countries, stats.n);
      orbitChart(stats);
      priceChart(prices);
      fillPriceTable(prices);
    } catch (err) {
      console.error(err);
      const el = document.getElementById("data-error");
      if (el) {
        el.hidden = false;
        el.textContent = "The charts could not be loaded. Try refreshing, or download the CSV from the data folder.";
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
