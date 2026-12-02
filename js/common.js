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

  document.addEventListener("DOMContentLoaded", function () {
    applyMeta();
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
    outcomeClass, share, copyText
  };
})();
