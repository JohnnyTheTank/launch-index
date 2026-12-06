/* Searchable, sortable, filterable launch log. */
(function () {
  "use strict";

  const PAGE_SIZE_DEFAULT = 25;
  const COLUMNS = [
    { key: "date", label: "Date", sort: "date" },
    { key: "vehicle", label: "Vehicle", sort: "vehicle" },
    { key: "provider", label: "Provider", sort: "provider" },
    { key: "country", label: "Country", sort: "country" },
    { key: "site", label: "Site", sort: "site" },
    { key: "orbit", label: "Orbit", sort: "orbit" },
    { key: "outcome", label: "Outcome", sort: "outcome" },
    { key: "mission", label: "Mission", sort: "mission" }
  ];

  let all = [];
  let filtered = [];
  let state = {
    year: "all",
    provider: "all",
    country: "all",
    vehicle: "all",
    orbit: "all",
    outcome: "all",
    q: "",
    sort: "date",
    dir: "desc",
    page: 0,
    pageSize: PAGE_SIZE_DEFAULT
  };

  function unique(key) {
    const set = new Set(all.map(function (r) { return r[key]; }));
    return Array.from(set).filter(Boolean).sort(function (a, b) { return a.localeCompare(b); });
  }

  function fillSelect(id, values, allLabel) {
    const el = document.getElementById(id);
    if (!el) return;
    const current = el.value || "all";
    el.innerHTML = "";
    const opt0 = document.createElement("option");
    opt0.value = "all";
    opt0.textContent = allLabel;
    el.appendChild(opt0);
    values.forEach(function (v) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = v;
      el.appendChild(o);
    });
    if (Array.from(el.options).some(function (o) { return o.value === current; })) {
      el.value = current;
    }
  }

  function yearsFromData() {
    const ys = Array.from(new Set(all.map(function (r) { return r.date.slice(0, 4); }))).sort();
    const el = document.getElementById("filter-year");
    if (!el) return;
    el.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "All years";
    el.appendChild(allOpt);
    ys.forEach(function (y) {
      const o = document.createElement("option");
      o.value = y;
      const n = all.filter(function (r) { return r.date.indexOf(y) === 0; }).length;
      o.textContent = y + " (" + n + ")";
      el.appendChild(o);
    });
  }

  function applyFilters() {
    const q = state.q.trim().toLowerCase();
    filtered = all.filter(function (r) {
      if (state.year !== "all" && r.date.indexOf(state.year) !== 0) return false;
      if (state.provider !== "all" && r.provider !== state.provider) return false;
      if (state.country !== "all" && r.country !== state.country) return false;
      if (state.vehicle !== "all" && r.vehicle !== state.vehicle) return false;
      if (state.orbit !== "all" && r.orbit !== state.orbit) return false;
      if (state.outcome !== "all" && r.outcome !== state.outcome) return false;
      if (q) {
        const hay = [r.date, r.vehicle, r.provider, r.country, r.site, r.orbit, r.outcome, r.mission, r.tag, r.time]
          .join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    const dir = state.dir === "asc" ? 1 : -1;
    const key = state.sort;
    filtered.sort(function (a, b) {
      if (key === "date") {
        const c = a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || "");
        return c * dir;
      }
      const c = String(a[key] || "").localeCompare(String(b[key] || ""), undefined, { sensitivity: "base" });
      return (c || a.date.localeCompare(b.date)) * (c ? dir : 1);
    });
  }

  function pageCount() {
    return Math.max(1, Math.ceil(filtered.length / state.pageSize));
  }

  function render() {
    applyFilters();
    const pages = pageCount();
    if (state.page > pages - 1) state.page = pages - 1;
    if (state.page < 0) state.page = 0;
    const start = state.page * state.pageSize;
    const slice = filtered.slice(start, start + state.pageSize);
    const from = filtered.length === 0 ? 0 : start + 1;
    const to = start + slice.length;

    const status = document.getElementById("table-status");
    if (status) {
      status.innerHTML = "";
      const strong = document.createElement("strong");
      strong.textContent = filtered.length.toLocaleString("en-US");
      status.append("Showing " + from + "–" + to + " of ", strong, filtered.length === 1 ? " launch" : " launches");
    }

    const tb = document.querySelector("#launch-table tbody");
    tb.innerHTML = "";
    if (slice.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = COLUMNS.length;
      td.textContent = "No launches match these filters.";
      tr.appendChild(td);
      tb.appendChild(tr);
    } else {
      slice.forEach(function (r) {
        const tr = document.createElement("tr");
        COLUMNS.forEach(function (col) {
          const td = document.createElement("td");
          td.className = col.key;
          if (col.key === "outcome") {
            const span = document.createElement("span");
            span.className = window.LEO.outcomeClass(r.outcome);
            span.textContent = r.outcome;
            td.appendChild(span);
          } else if (col.key === "date") {
            td.textContent = r.date;
            td.classList.add("num");
            if (r.time) {
              const small = document.createElement("small");
              small.textContent = r.time.slice(0, 5);
              td.appendChild(small);
              td.title = r.date + " " + r.time + " UTC";
            }
          } else if (col.key === "mission") {
            td.textContent = r.mission || "—";
            if (r.tag) {
              const small = document.createElement("small");
              small.textContent = r.tag;
              td.appendChild(small);
            }
          } else if (col.key === "provider" || col.key === "country" || col.key === "site" || col.key === "orbit") {
            // On narrow screens these four render inline as one meta line.
            td.textContent = (r[col.key] || "—");
            td.setAttribute("data-sep", col.key === "orbit" ? "" : " · ");
          } else {
            td.textContent = r[col.key] || "—";
          }
          tr.appendChild(td);
        });
        tb.appendChild(tr);
      });
    }

    updateChips();

    document.querySelectorAll("#launch-table thead th.sortable").forEach(function (th) {
      const k = th.getAttribute("data-sort");
      if (k === state.sort) th.setAttribute("aria-sort", state.dir === "asc" ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    });

    const pageLabel = document.getElementById("page-label");
    if (pageLabel) pageLabel.textContent = "Page " + (state.page + 1) + " of " + pages;
    const prev = document.getElementById("page-prev");
    const next = document.getElementById("page-next");
    if (prev) prev.disabled = state.page === 0;
    if (next) next.disabled = state.page >= pages - 1;

    syncQuery();
  }

  function readControls() {
    state.year = (document.getElementById("filter-year") || {}).value || "all";
    state.provider = (document.getElementById("filter-provider") || {}).value || "all";
    state.country = (document.getElementById("filter-country") || {}).value || "all";
    state.vehicle = (document.getElementById("filter-vehicle") || {}).value || "all";
    state.orbit = (document.getElementById("filter-orbit") || {}).value || "all";
    state.outcome = (document.getElementById("filter-outcome") || {}).value || "all";
    state.q = (document.getElementById("filter-q") || {}).value || "";
    const ps = Number((document.getElementById("filter-pagesize") || {}).value || PAGE_SIZE_DEFAULT);
    state.pageSize = ps;
    state.page = 0;
    render();
  }

  function syncQuery() {
    const params = new URLSearchParams();
    ["year", "provider", "country", "vehicle", "orbit", "outcome"].forEach(function (k) {
      if (state[k] && state[k] !== "all") params.set(k, state[k]);
    });
    if (state.q) params.set("q", state.q);
    if (state.sort !== "date") params.set("sort", state.sort);
    if (state.dir !== "desc") params.set("dir", state.dir);
    if (state.page > 0) params.set("page", String(state.page + 1));
    if (state.pageSize !== PAGE_SIZE_DEFAULT) params.set("size", String(state.pageSize));
    const qs = params.toString();
    const next = qs ? "?" + qs : location.pathname;
    if (location.search !== (qs ? "?" + qs : "") ) {
      history.replaceState(null, "", next);
    }
  }

  function loadQuery() {
    const p = new URLSearchParams(location.search);
    ["year", "provider", "country", "vehicle", "orbit", "outcome"].forEach(function (k) {
      if (p.get(k)) state[k] = p.get(k);
    });
    if (p.get("q")) state.q = p.get("q");
    if (p.get("sort")) state.sort = p.get("sort");
    if (p.get("dir")) state.dir = p.get("dir");
    if (p.get("page")) state.page = Math.max(0, Number(p.get("page")) - 1);
    if (p.get("size")) state.pageSize = Number(p.get("size")) || PAGE_SIZE_DEFAULT;
  }

  function applyStateToControls() {
    function set(id, val) {
      const el = document.getElementById(id);
      if (el && val != null) el.value = val;
    }
    set("filter-year", state.year);
    set("filter-provider", state.provider);
    set("filter-country", state.country);
    set("filter-vehicle", state.vehicle);
    set("filter-orbit", state.orbit);
    set("filter-outcome", state.outcome);
    set("filter-q", state.q);
    set("filter-pagesize", String(state.pageSize));
  }

  function updateChips() {
    document.querySelectorAll("[data-quick]").forEach(function (chip) {
      const parts = chip.getAttribute("data-quick").split(":");
      chip.setAttribute("aria-pressed", state[parts[0]] === parts[1] ? "true" : "false");
    });
  }

  function initChips() {
    document.querySelectorAll("[data-quick]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        const parts = chip.getAttribute("data-quick").split(":");
        const key = parts[0], val = parts[1];
        state[key] = state[key] === val ? "all" : val;
        state.page = 0;
        applyStateToControls();
        render();
      });
    });
  }

  function resetFilters() {
    state = {
      year: "all", provider: "all", country: "all", vehicle: "all",
      orbit: "all", outcome: "all", q: "", sort: "date", dir: "desc",
      page: 0, pageSize: PAGE_SIZE_DEFAULT
    };
    applyStateToControls();
    render();
  }

  async function init() {
    const L = window.LEO;
    loadQuery();
    try {
      all = await L.loadJSON("data/launches-table.json");
    } catch (err) {
      console.error(err);
      const el = document.getElementById("data-error");
      if (el) {
        el.hidden = false;
        el.textContent = "The launch log could not be loaded. Try refreshing the page.";
      }
      return;
    }
    yearsFromData();
    fillSelect("filter-provider", unique("provider"), "All providers");
    fillSelect("filter-country", unique("country"), "All countries");
    fillSelect("filter-vehicle", unique("vehicle"), "All vehicles");
    fillSelect("filter-orbit", unique("orbit"), "All orbits");
    fillSelect("filter-outcome", unique("outcome"), "All outcomes");
    applyStateToControls();

    ["filter-year", "filter-provider", "filter-country", "filter-vehicle", "filter-orbit", "filter-outcome", "filter-pagesize"]
      .forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.addEventListener("change", readControls);
      });
    const q = document.getElementById("filter-q");
    if (q) q.addEventListener("input", readControls);
    initChips();
    const reset = document.getElementById("filter-reset");
    if (reset) reset.addEventListener("click", resetFilters);
    document.getElementById("page-prev").addEventListener("click", function () {
      state.page -= 1; render();
    });
    document.getElementById("page-next").addEventListener("click", function () {
      state.page += 1; render();
    });
    document.querySelectorAll("#launch-table thead th.sortable").forEach(function (th) {
      const btn = th.querySelector("button") || th;
      btn.addEventListener("click", function () {
        const k = th.getAttribute("data-sort");
        if (state.sort === k) state.dir = state.dir === "asc" ? "desc" : "asc";
        else { state.sort = k; state.dir = k === "date" ? "desc" : "asc"; }
        state.page = 0;
        render();
      });
    });
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
