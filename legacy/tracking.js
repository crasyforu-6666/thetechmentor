/*
 * Analytics + lead delivery helpers. Reads IDs from site-config.js.
 * Exposes:
 *   window.ttmTrack(eventName, params)  -> fires Meta Pixel + GA4 events (no-op if not configured)
 *   window.ttmSend(payload)             -> POSTs a lead/sale to LEAD_WEBHOOK_URL (no-op if not configured)
 *   window.ttmUtm()                     -> UTM params captured on landing
 */
(function () {
  "use strict";
  var cfg = window.TTM_CONFIG || {};

  // ---- Cookie consent (stored per browser) ----
  // "granted" = analytics + ads cookies, "denied" = no analytics/ads cookies, null = not chosen yet.
  var CONSENT_KEY = "ttm_consent";
  function readConsent() { try { return localStorage.getItem(CONSENT_KEY); } catch (e) { return null; } }
  function saveConsent(v) { try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {} }
  var consent = readConsent();
  var isAdmin = window.location.pathname.indexOf("/admin") === 0;

  // ---- Meta Pixel (only after the visitor accepts cookies) ----
  var pixelLoaded = false;
  function loadPixel() {
    if (pixelLoaded || !cfg.META_PIXEL_ID || isAdmin) return;
    pixelLoaded = true;
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
    document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq("init", cfg.META_PIXEL_ID);
    window.fbq("track", "PageView");
  }
  if (consent === "granted") loadPixel();

  // ---- Google Analytics 4 with Consent Mode ----
  // Analytics runs unless the visitor rejects cookies; ad cookies only after they accept.
  if (cfg.GA4_ID && !isAdmin) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    var adState = consent === "granted" ? "granted" : "denied";
    window.gtag("consent", "default", {
      analytics_storage: consent === "denied" ? "denied" : "granted",
      ad_storage: adState, ad_user_data: adState, ad_personalization: adState,
    });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(cfg.GA4_ID);
    document.head.appendChild(s);
    window.gtag("js", new Date());
    window.gtag("config", cfg.GA4_ID);
  }

  function setConsent(v) {
    consent = v;
    saveConsent(v);
    if (window.gtag) {
      var g = v === "granted" ? "granted" : "denied";
      window.gtag("consent", "update", { analytics_storage: g, ad_storage: g, ad_user_data: g, ad_personalization: g });
    }
    if (v === "granted") loadPixel();
  }
  window.ttmCookieSettings = function () { showBanner(true); };

  function showBanner(force) {
    if (isAdmin || (!force && consent)) return;
    var old = document.getElementById("ttm-cookie");
    if (old) old.remove();
    var bar = document.createElement("div");
    bar.id = "ttm-cookie";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Cookie consent");
    bar.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:640px;margin:0 auto;" +
      "background:#111827;color:#f3f4f6;border:1px solid rgba(255,255,255,.15);border-radius:14px;padding:14px 16px;" +
      "box-shadow:0 18px 40px -12px rgba(0,0,0,.6);font:14px/1.5 Inter,system-ui,-apple-system,Segoe UI,sans-serif;" +
      "display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center";
    var root = (document.querySelector('link[rel="canonical"]') || {}).href ? "/" : "/";
    bar.innerHTML =
      '<p style="margin:0;flex:1 1 260px">We use cookies to understand how visitors use this site and to improve our ads. ' +
      '<a href="' + root + 'privacy.html#cookies" style="color:#c4b5fd;text-decoration:underline">Privacy policy</a></p>' +
      '<div style="display:flex;gap:8px;flex:0 0 auto">' +
      '<button type="button" data-c="denied" style="cursor:pointer;border:1px solid rgba(255,255,255,.3);background:transparent;color:#f3f4f6;border-radius:999px;padding:8px 14px;font:600 13px Inter,system-ui,sans-serif">Reject</button>' +
      '<button type="button" data-c="granted" style="cursor:pointer;border:0;background:#7c3aed;color:#fff;border-radius:999px;padding:8px 16px;font:600 13px Inter,system-ui,sans-serif">Accept</button>' +
      "</div>";
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-c]");
      if (!b) return;
      setConsent(b.getAttribute("data-c"));
      bar.remove();
    });
    document.body.appendChild(bar);
  }

  // ---- Form hardening: phone format + invisible spam trap on every form ----
  var PAGE_LOADED_AT = Date.now();
  function hardenForms(rootEl) {
    (rootEl || document).querySelectorAll('input[name="phone"], input[type="tel"]').forEach(function (inp) {
      // Safe under the browser's "v"-flag pattern rules (no unescaped brackets).
      inp.setAttribute("pattern", "[0-9+ \\-]{10,20}");
      inp.setAttribute("title", "Enter a valid phone number (at least 10 digits)");
      inp.setAttribute("maxlength", "20");
    });
    (rootEl || document).querySelectorAll("form").forEach(function (f) {
      if (f.querySelector("input[data-hp]") || f.getAttribute("role") === "search") return;
      var hp = document.createElement("input");
      hp.type = "text"; hp.name = "company_website"; hp.tabIndex = -1; hp.autocomplete = "off";
      hp.setAttribute("data-hp", ""); hp.setAttribute("aria-hidden", "true");
      hp.style.cssText = "position:absolute!important;left:-10000px!important;width:1px;height:1px;opacity:0";
      f.appendChild(hp);
    });
  }
  function onReady(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  onReady(function () {
    hardenForms();
    showBanner(false);
    // forms rendered later (React, modals)
    try {
      new MutationObserver(function (m) { m.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1 && (n.tagName === "FORM" || n.querySelector("form, input"))) hardenForms(n.tagName === "FORM" ? n.parentNode : n); }); }); })
        .observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  });

  // Returns a reason string when a submission looks automated, else "".
  function spamReason() {
    var filled = Array.prototype.some.call(document.querySelectorAll("input[data-hp]"), function (i) { return i.value; });
    if (filled) return "honeypot";
    if (Date.now() - PAGE_LOADED_AT < 3000) return "too_fast";
    try {
      var now = Date.now(), log = JSON.parse(sessionStorage.getItem("ttm_sends") || "[]").filter(function (t) { return now - t < 10 * 60 * 1000; });
      if (log.length >= 6) return "rate_limit";
      log.push(now); sessionStorage.setItem("ttm_sends", JSON.stringify(log));
    } catch (e) {}
    return "";
  }

  // ---- UTM capture (kept for the session so it survives in-page navigation) ----
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"];
  function readUtm() {
    var stored = {};
    try { stored = JSON.parse(sessionStorage.getItem("ttm_utm") || "{}"); } catch (e) {}
    var params = new URLSearchParams(window.location.search);
    var changed = false;
    UTM_KEYS.forEach(function (k) {
      if (params.get(k)) { stored[k] = params.get(k); changed = true; }
    });
    if (changed) { try { sessionStorage.setItem("ttm_utm", JSON.stringify(stored)); } catch (e) {} }
    return stored;
  }
  var utm = readUtm();
  window.ttmUtm = function () { return utm; };

  // Map our event names to Meta standard events / GA4 recommended events.
  var META_MAP = { lead: "Lead", begin_checkout: "InitiateCheckout", purchase: "Purchase", contact: "Contact" };

  window.ttmTrack = function (eventName, params) {
    params = params || {};
    try {
      if (window.fbq && META_MAP[eventName]) {
        var metaParams = {};
        if (params.value) { metaParams.value = params.value; metaParams.currency = "INR"; }
        if (params.content_name) metaParams.content_name = params.content_name;
        window.fbq("track", META_MAP[eventName], metaParams);
      }
      if (window.gtag) {
        var gaParams = Object.assign({}, params);
        if (params.value) gaParams.currency = "INR";
        window.gtag("event", eventName, gaParams);
      }
    } catch (e) { console.error(e); }
  };

  window.ttmSend = function (payload) {
    if (payload && payload.type !== "sale") {
      var why = spamReason();
      if (why) { if (window.console) console.warn("[ttm] lead not sent:", why); return Promise.resolve(false); }
    }
    if (!cfg.LEAD_WEBHOOK_URL) return Promise.resolve(false);
    var body = JSON.stringify(Object.assign({
      page: window.location.href,
      submitted_at: new Date().toISOString(),
    }, utm, payload));
    // text/plain avoids a CORS preflight, which Google Apps Script doesn't answer.
    return fetch(cfg.LEAD_WEBHOOK_URL, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: body,
    }).then(function () { return true; }).catch(function (err) {
      console.error(err);
      try { return navigator.sendBeacon(cfg.LEAD_WEBHOOK_URL, body); } catch (e) { return false; }
    });
  };
})();
