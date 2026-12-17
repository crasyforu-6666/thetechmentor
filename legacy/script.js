(function () {
  "use strict";

  const PAY_API = "https://wvlivgyvuvtjejlxxllv.supabase.co/functions/v1/pay";
  const WA_NUMBER = (window.TTM_CONFIG && window.TTM_CONFIG.WHATSAPP_NUMBER) || "917848942021";
  const YOUTUBE_PLAYLIST = "https://www.youtube.com/playlist?list=PL71i23QiQd9VSrHTuXQyiOlLsi8NnGbSp";

  function loadCashfree() {
    if (window.Cashfree) return Promise.resolve();
    return new Promise(function (ok, fail) {
      const s = document.createElement("script");
      s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
      s.onload = function () { ok(); };
      s.onerror = function () { fail(new Error("Could not load the payment window.")); };
      document.head.appendChild(s);
    });
  }
  async function payApi(path, body) {
    const r = await fetch(PAY_API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.detail || "Payment could not start. Please try again.");
    return j;
  }

  /**
   * Cashfree checkout for anything the `pay` Edge Function sells. `item` is {kind:"digital", product} or
   * {kind:"server", module, duration} (or {kind:"course", slug, addons}). The server sets the price; the sale is
   * recorded on the server once Cashfree confirms it, then the buyer goes to the thank-you page.
   */
  async function payNow(item, userDetails) {
    const user = userDetails || {};
    const test = new URLSearchParams(window.location.search).get("paytest") || undefined;
    try {
      await loadCashfree();
      const order = await payApi("/order", Object.assign({}, item, {
        name: user.name || "", email: user.email || "", phone: user.phone || "", page: window.location.href, test: test,
      }));
      if (window.ttmTrack) window.ttmTrack("begin_checkout", { value: order.amount, content_name: order.program });
      const cashfree = window.Cashfree({ mode: order.mode });
      const result = await cashfree.checkout({ paymentSessionId: order.payment_session_id, redirectTarget: "_modal" });
      if (result && result.redirect) return; // Cashfree sends the buyer to the thank-you page itself.
      const v = await payApi("/verify", { order_id: order.order_id });
      if (!v.paid) {
        if (result && result.error && !result.paymentDetails) return; // closed the window without paying
        alert("Payment didn't go through. No money was taken — please try again.");
        return;
      }
      if (window.ttmTrack) window.ttmTrack("purchase", { value: v.amount, content_name: v.program, transaction_id: v.payment_id || v.order_id });
      const qs = new URLSearchParams({ pid: v.payment_id || v.order_id, program: v.program, amount: String(v.amount) });
      window.location.href = "thank-you.html?" + qs.toString();
    } catch (e) {
      alert((e && e.message) || "Payment could not start. Please try again.");
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent("Hi, I'd like to pay for: " + (item.product || item.slug || item.module || "a course")), "_blank");
    }
  }

  window.payNow = payNow;

  const playlistYoutubeLink = document.getElementById("playlist-youtube-link");
  if (playlistYoutubeLink && playlistYoutubeLink.getAttribute("href") === "#") {
    playlistYoutubeLink.href = YOUTUBE_PLAYLIST;
  }

  const navToggle = document.querySelector(".nav-toggle");
  const navLinks = document.querySelector(".nav-links");

  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(open));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  const tabs = document.querySelectorAll(".tab");
  const panels = {
    mm: document.getElementById("panel-mm"),
    ewm: document.getElementById("panel-ewm"),
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => {
        t.classList.toggle("active", t === tab);
        t.setAttribute("aria-selected", String(t === tab));
      });
      Object.entries(panels).forEach(([key, panel]) => {
        if (!panel) return;
        const active = key === target;
        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });
    });
  });

  const formatTabs = document.querySelectorAll(".format-tab");
  const pricingLive = document.getElementById("pricing-live");
  const pricingSelf = document.getElementById("pricing-self");

  formatTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const isLive = tab.dataset.format === "live";
      formatTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      if (pricingLive) {
        pricingLive.hidden = !isLive;
        pricingLive.classList.toggle("active", isLive);
      }
      if (pricingSelf) {
        pricingSelf.hidden = isLive;
        pricingSelf.classList.toggle("active", !isLive);
      }
    });
  });

  const track = document.getElementById("slides-track");
  const slides = track ? [...track.querySelectorAll(".info-slide")] : [];
  const prevBtn = document.querySelector(".slide-prev");
  const nextBtn = document.querySelector(".slide-next");
  const currentEl = document.getElementById("slide-current");
  const totalEl = document.getElementById("slide-total");
  const dotsContainer = document.getElementById("slide-dots");
  let slideIndex = 0;

  if (totalEl) totalEl.textContent = String(slides.length);

  function goToSlide(index) {
    if (!slides.length) return;
    slideIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.hidden = i !== slideIndex;
    });
    if (currentEl) currentEl.textContent = String(slideIndex + 1);
    dotsContainer?.querySelectorAll("button").forEach((dot, i) => {
      dot.classList.toggle("active", i === slideIndex);
      dot.setAttribute("aria-selected", String(i === slideIndex));
    });
  }

  if (slides.length) {
    goToSlide(0);
  }

  if (dotsContainer && slides.length) {
    slides.forEach((_, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("role", "tab");
      dot.setAttribute("aria-label", `Slide ${i + 1}`);
      if (i === 0) dot.classList.add("active");
      dot.addEventListener("click", () => goToSlide(i));
      dotsContainer.appendChild(dot);
    });
  }

  prevBtn?.addEventListener("click", () => goToSlide(slideIndex - 1));
  nextBtn?.addEventListener("click", () => goToSlide(slideIndex + 1));

  const funnelSteps = document.querySelectorAll(".funnel-step");
  const learnSection = document.getElementById("learn");
  const videoSection = document.getElementById("course-video");
  const enrollSection = document.getElementById("enroll");

  function setFunnelStep(step) {
    funnelSteps.forEach((el) => {
      el.classList.toggle("active", el.dataset.step === String(step));
    });
  }

  function updateFunnelFromScroll() {
    const mid = window.innerHeight * 0.4;
    const sections = [
      { el: enrollSection, step: 3 },
      { el: videoSection, step: 2 },
      { el: learnSection, step: 1 },
    ];
    for (const { el, step } of sections) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top < mid && rect.bottom > mid) {
        setFunnelStep(step);
        return;
      }
    }
  }

  if (funnelSteps.length) {
    updateFunnelFromScroll();
    let funnelTicking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (funnelTicking) return;
        funnelTicking = true;
        window.requestAnimationFrame(() => {
          updateFunnelFromScroll();
          funnelTicking = false;
        });
      },
      { passive: true }
    );
  }

  const courseSelect = document.getElementById("course");
  const sourceSelect = document.getElementById("source");

  document.querySelectorAll("[data-course]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.getAttribute("data-course");
      if (courseSelect && value) courseSelect.value = value;
    });
  });

  const params = new URLSearchParams(window.location.search);
  if (sourceSelect) {
    const utm = params.get("utm_source") || params.get("source");
    if (utm && /meta|facebook|instagram|fb|ig/i.test(utm)) {
      sourceSelect.value = "Meta Ads";
    }
  }

  const header = document.querySelector(".header");
  if (header) {
    let scrollTicking = false;
    const updateHeader = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 20);
      scrollTicking = false;
    };
    updateHeader();
    window.addEventListener(
      "scroll",
      () => {
        if (scrollTicking) return;
        scrollTicking = true;
        window.requestAnimationFrame(updateHeader);
      },
      { passive: true }
    );
  }

  function blogFilter(cat, btn) {
    document.querySelectorAll(".blog-tab").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    if (btn) {
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
    }

    document.querySelectorAll("#blog-grid .blog-card").forEach((card) => {
      if (cat === "all" || card.dataset.cat === cat) {
        card.style.display = "flex";
      } else {
        card.style.display = "none";
      }
    });
  }

  document.querySelector(".blog-tabs")?.addEventListener("click", (event) => {
    const btn = event.target.closest(".blog-tab");
    if (!btn) return;
    blogFilter(btn.dataset.blogCat || "all", btn);
  });

  window.blogFilter = blogFilter;

  /* ==========================================================================
     High-Ticket Funnel & Pre-Qualification Screening Logic
     ========================================================================== */

  // VSL Play Button
  const vslPlayBtn = document.getElementById("vsl-play-btn");
  const vslPoster = document.getElementById("vsl-poster");
  const vslWrapper = document.getElementById("vsl-video-wrapper");

  if (vslPlayBtn && vslPoster && vslWrapper) {
    vslPlayBtn.addEventListener("click", () => {
      vslPoster.hidden = true;
      vslWrapper.hidden = false;
    });
  }

  // Pre-qualification Routing Form Handler
  function handleScreeningSubmit(e, formEl, outputEl) {
    e.preventDefault();
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }

    const formData = new FormData(formEl);
    const rawName = formData.get("name") || "Applicant";
    const name = String(rawName).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const email = formData.get("email") || "";
    const phone = formData.get("phone") || "";
    const experience = formData.get("experience") || "Experienced Professional";
    const course = formData.get("course") || "SAP MM / EWM Mentorship";

    try {
      const currentLeads = JSON.parse(localStorage.getItem("ttm_admin_leads") || "[]");
      currentLeads.unshift({
        id: "lead_" + Date.now().toString(36),
        date: new Date().toISOString().replace("T", " ").substring(0, 16),
        name: name,
        email: email,
        phone: phone,
        module: course,
        experience: experience,
        status: "New"
      });
      localStorage.setItem("ttm_admin_leads", JSON.stringify(currentLeads));
    } catch (e) {
      console.error(e);
    }

    // Deliver the lead to the owner (Google Sheet + email) and to ad tracking.
    const pickedCourse = formData.get("course") || "";
    const pickedFormat = formData.get("format") || "";
    const selectedProgram = pickedCourse && pickedFormat
      ? `${pickedCourse} — ${pickedFormat}`
      : "Free counselling call";
    if (window.ttmSend) {
      window.ttmSend({
        type: "lead",
        name: String(rawName),
        email: email,
        phone: phone,
        role: formData.get("role") || "",
        timeline: formData.get("timeline") || "",
        status: "New",
        program: selectedProgram
      });
    }
    if (window.ttmTrack) {
      window.ttmTrack("lead", { content_name: selectedProgram, lead_status: "new" });
    }

    formEl.hidden = true;
    outputEl.hidden = false;

      outputEl.innerHTML = `
        <div class="routing-card routing-success">
          <h4>🎉 Candidate Pre-Qualified!</h4>
          <p>Congratulations ${name}! Based on your experience and commitment, your application is approved for a 15-minute Strategy Call with Anshuman Behuria.</p>
          <a href="https://wa.me/917848942021?text=Hi%20Anshuman,%20my%20application%20is%20approved.%20I%20want%20to%20schedule%20my%2015-min%20strategy%20call." target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-block">Confirm Strategy Call Slot on WhatsApp ↗</a>
          <p style="margin-top: 0.75rem; font-size: 0.85rem;">🔓 <strong>Curriculum Playlist Unlocked:</strong> <a href="https://www.youtube.com/playlist?list=PL71i23QiQd9VSrHTuXQyiOlLsi8NnGbSp" target="_blank" rel="noopener noreferrer" style="color: #3db8f5; text-decoration: underline;">Access 40+ Module Video Library ↗</a></p>
        </div>
      `;
  }

  const pageForm = document.getElementById("enroll-form");
  const pageOutput = document.getElementById("screening-routing-output");

  pageForm?.addEventListener("submit", (e) => {
    if (pageOutput) {
      handleScreeningSubmit(e, pageForm, pageOutput);
    }
  });


  // Traffic Telemetry Tracking & Custom Blog Rendering
  try {
    const rawTraffic = localStorage.getItem("ttm_admin_traffic");
    let traffic = rawTraffic ? JSON.parse(rawTraffic) : { totalVisits: 1480, uniqueVisitors: 920, checkoutClicks: 142, leadsSubmitted: 38, todayVisits: 84 };
    traffic.totalVisits += 1;
    traffic.todayVisits += 1;
    localStorage.setItem("ttm_admin_traffic", JSON.stringify(traffic));

    // Homepage Custom Blog Renderer
    const homeBlogGrid = document.querySelector("#blog .blog-grid") || document.querySelector(".blog-grid");
    const isBlogHubPage = window.location.pathname.includes("/blog/");
    if (homeBlogGrid && !isBlogHubPage) {
      const localBlogs = JSON.parse(localStorage.getItem("ttm_admin_custom_blogs") || "[]");
      const globalBlogs = window.TTM_CUSTOM_BLOGS || [];
      
      const blogMap = new Map();
      [...globalBlogs, ...localBlogs].forEach(b => {
        if (b && b.id && !blogMap.has(b.id)) {
          blogMap.set(b.id, b);
        }
      });
      // Newest first; on the homepage show at most 12 cards in total.
      const customBlogs = Array.from(blogMap.values())
        .sort((a, b) => String(b.isoDate || "").localeCompare(String(a.isoDate || "")))
        .filter((b) => !homeBlogGrid.querySelector(`a[href*="${b.slug || b.id}"]`))
        .slice(0, Math.max(0, 12 - homeBlogGrid.querySelectorAll(".blog-card").length));

      customBlogs.forEach(b => {
        let catKey = "tutorial";
        let badgeClass = "blog-post-badge--green";
        const catLower = (b.category || "").toLowerCase();
        if (catLower.includes("interview")) { catKey = "interview"; badgeClass = "blog-post-badge--blue"; }
        else if (catLower.includes("career")) { catKey = "career"; badgeClass = "blog-post-badge--amber"; }
        else if (catLower.includes("news") || catLower.includes("update") || (b.badge && b.badge.includes("SAP"))) { catKey = "news"; badgeClass = "blog-post-badge--teal"; }

        // Check if card already exists on page to prevent duplicate rendering
        const existingCard = homeBlogGrid.querySelector(`a[href*="${b.id}"]`) || (b.slug && homeBlogGrid.querySelector(`a[href*="${b.slug}"]`));
        if (existingCard) return;

        const targetHref = b.slug ? `blog/${b.slug}.html` : `blog/article.html?id=${b.id}`;
        const dateStr = b.date || "Sep 05, 2026";

        const card = document.createElement("article");
        card.className = "blog-card";
        card.dataset.cat = catKey;
        card.dataset.date = b.isoDate || (new Date(dateStr).toISOString().split('T')[0]);
        card.innerHTML = `
          <div class="blog-thumb" style="${b.imageUrl ? `background-image:url('${b.imageUrl}'); background-size:cover; background-position:center;` : 'background:#dcfce7;'}">
            ${b.imageUrl ? '' : '📝'}
          </div>
          <div class="blog-body">
            <span class="blog-post-badge ${badgeClass}">${b.category || 'Tutorial'}</span>
            <div class="blog-post-title" style="font-size:1.15rem; margin:0.5rem 0; color:#fff; font-weight:700;">${b.title}</div>
            <div class="blog-meta-line">By Anshuman Behuria &middot; ${b.readTime || '8 min read'} &middot; ${dateStr}</div>
            <a href="${targetHref}" class="blog-read-link">Read article &amp; join discussion &rarr;</a>
          </div>
        `;
        homeBlogGrid.appendChild(card);
      });

      // Universal Descending Date Sorter (Newest First)
      const allCards = Array.from(homeBlogGrid.querySelectorAll(".blog-card"));
      allCards.sort((a, b) => {
        const dateA = a.dataset.date ? new Date(a.dataset.date).getTime() : (Date.parse(a.querySelector(".blog-meta-line")?.textContent || "") || 0);
        const dateB = b.dataset.date ? new Date(b.dataset.date).getTime() : (Date.parse(b.querySelector(".blog-meta-line")?.textContent || "") || 0);
        return dateB - dateA;
      });
      allCards.forEach(c => homeBlogGrid.appendChild(c));
    }
  } catch (e) {
    console.error(e);
  }
})();
