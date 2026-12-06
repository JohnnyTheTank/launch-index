/* Shared helpers for the LEO Launch Cost & Cadence Index. */
(function () {
  "use strict";

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.from((root || document).querySelectorAll(sel));
  }

  function formatInt(n) {
    return Number(n).toLocaleString("en-US");
  }

  function formatPct(n, digits) {
    return Number(n).toFixed(digits == null ? 1 : digits) + "%";
  }

  function monthLabel(ym, style) {
    const [y, m] = ym.split("-").map(Number);
    const short = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    if (style === "short") return short[m - 1];
    const showYear = style === "year" || m === 1 || m === 9;
    const yy = String(y).slice(2);
    return showYear ? short[m - 1] + " " + yy : short[m - 1];
  }

  function applyMeta() {
    const meta = window.LEO_META || {};
    $$("[data-meta]").forEach(function (el) {
      const key = el.getAttribute("data-meta");
      if (key && meta[key] != null && meta[key] !== "") {
        el.textContent = meta[key];
        if (el.tagName === "TIME") {
          if (key === "generated_at_pacific" && meta.generated_at_utc) {
            el.setAttribute("datetime", meta.generated_at_utc);
          } else if (key.indexOf("coverage") === 0 && meta[key.replace("_pretty", "")]) {
            el.setAttribute("datetime", meta[key.replace("_pretty", "")]);
          }
        }
      }
    });
    $$("[data-cite]").forEach(function (el) {
      if (meta.citation) el.textContent = meta.citation;
    });
    const siteUrl = meta.site_url || "https://YOUR-SITE-URL/";
    $$("[data-site-url]").forEach(function (el) {
      el.textContent = siteUrl;
      if (el.tagName === "A" && siteUrl.indexOf("YOUR-SITE-URL") === -1) {
        el.setAttribute("href", siteUrl);
      }
    });
  }

  async function loadJSON(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error("Failed to load " + path + " (" + res.status + ")");
    return res.json();
  }

  function outcomeClass(outcome) {
    if (outcome === "Failure") return "badge badge-fail";
    if (outcome && outcome.indexOf("Partial") === 0) return "badge badge-partial";
    if (outcome && outcome.indexOf("Success") === 0) return "badge badge-success";
    return "badge";
  }

  function share(n, total) {
    if (!total) return "0%";
    return Math.round((n / total) * 100) + "%";
  }

  function copyText(text, button) {
    const done = function () {
      if (!button) return;
      const prev = button.textContent;
      button.textContent = "Copied";
      setTimeout(function () { button.textContent = prev; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text); done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }


  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initHeader() {
    const header = $("[data-header]");
    if (!header) return;
    const hero = $(".hero");
    function onScroll() {
      const limit = hero ? Math.max(40, hero.offsetHeight * 0.12) : 10;
      header.classList.toggle("is-solid", window.scrollY > limit || document.body.classList.contains("menu-open"));
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const toggle = $("[data-menu-toggle]", header);
    const nav = $("#site-nav");
    if (!toggle || !nav) return;
    function setOpen(open) {
      document.body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      onScroll();
      if (open) { const first = $("a", nav); if (first) first.focus(); }
    }
    toggle.addEventListener("click", function () {
      setOpen(!document.body.classList.contains("menu-open"));
    });
    $$("a", nav).forEach(function (a) { a.addEventListener("click", function () { setOpen(false); }); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("menu-open")) { setOpen(false); toggle.focus(); }
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 896 && document.body.classList.contains("menu-open")) setOpen(false);
    });
  }

  function initReveal() {
    const items = $$("[data-reveal]");
    if (!items.length) return;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("is-in"); io.unobserve(entry.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  // Animate a number from 0 to the element's current text (e.g. "618", "96.4%").
  function animateNumber(el) {
    const text = el.textContent.trim();
    const m = text.match(/^([^0-9-]*)(-?[0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/);
    if (!m || reduceMotion) return;
    const prefix = m[1], suffix = m[3];
    const target = Number(m[2].replace(/,/g, ""));
    const decimals = (m[2].split(".")[1] || "").length;
    const useComma = m[2].indexOf(",") >= 0 || target >= 1000;
    const dur = 1600;
    const t0 = performance.now();
    function fmt(v) {
      const s = v.toFixed(decimals);
      return useComma ? Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : s;
    }
    function frame(t) {
      const p = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 4);
      el.textContent = prefix + fmt(target * e) + suffix;
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = text;
    }
    requestAnimationFrame(frame);
  }

  // Call after the final numbers are written into [data-countup] elements.
  function armCountUps(root) {
    const els = $$("[data-countup]", root);
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { animateNumber(entry.target); io.unobserve(entry.target); }
      });
    }, { threshold: 0.4 });
    els.forEach(function (el) { io.observe(el); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    applyMeta();
    initHeader();
    initReveal();
    document.querySelectorAll("[data-copy-cite]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const meta = window.LEO_META || {};
        const text = meta.citation || (document.querySelector("[data-cite]") || {}).textContent || "";
        copyText(text, btn);
      });
    });
  });

  window.LEO = {
    $, $$, formatInt, formatPct, monthLabel, applyMeta, loadJSON,
    outcomeClass, share, copyText, armCountUps, reduceMotion
  };
})();
