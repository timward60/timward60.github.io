(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* Keep year counts current between rebuilds (values are also set at build time) */
  var now = new Date();
  $$("[data-years-since]").forEach(function (el) {
    var parts = el.getAttribute("data-years-since").split("-");
    var years = now.getFullYear() - Number(parts[0]);
    if (now.getMonth() + 1 < Number(parts[1] || 1)) years--;
    el.textContent = years;
  });

  /* Theme toggle: remembers an explicit choice, otherwise follows the OS */
  function currentTheme() {
    return root.getAttribute("data-theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }

  $$(".theme-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
      var frame = $("iframe.giscus-frame");
      if (frame) {
        frame.contentWindow.postMessage(
          { giscus: { setConfig: { theme: next === "dark" ? "dark_dimmed" : "light" } } },
          "https://giscus.app"
        );
      }
    });
  });

  /* Mobile navigation */
  var nav = $("#site-nav");
  var navToggle = $(".nav-toggle");
  if (nav && navToggle) {
    navToggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("click", function (e) {
      if (!nav.contains(e.target) && !navToggle.contains(e.target)) {
        nav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* Header background once scrolled, and reading progress on posts */
  var header = $(".site-header");
  var progress = $(".reading-progress span");
  var article = $(".post .prose");
  function onScroll() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
    if (progress && article) {
      var rect = article.getBoundingClientRect();
      var total = rect.height - window.innerHeight * 0.6;
      var done = Math.min(Math.max(-rect.top + window.innerHeight * 0.2, 0), total);
      progress.style.setProperty("--progress", total > 0 ? (done / total).toFixed(4) : 0);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Scroll reveal, staggered within each group */
  var reveals = $$(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      var i = 0;
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var el = entry.target;
          el.style.setProperty("--delay", Math.min(i++ * 0.06, 0.3) + "s");
          el.classList.add("is-visible");
          // Drop the stagger afterwards so hover effects respond instantly
          setTimeout(function () { el.style.removeProperty("--delay"); }, 1000);
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-visible"); });
  }

  /* Spotlight that follows the pointer on cards */
  $$(".post-card, .project-card").forEach(function (card) {
    card.addEventListener("pointermove", function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", (e.clientX - r.left) + "px");
      card.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });

  /* Writing page: search and topic filter */
  var search = $("#post-search");
  var timeline = $("#post-timeline");
  if (search && timeline) {
    var activeFilter = "";
    var items = $$(".timeline-item", timeline);
    var years = $$(".timeline-year", timeline);
    var empty = $(".empty-state", timeline);

    var apply = function () {
      var q = search.value.trim().toLowerCase();
      var shown = 0;
      items.forEach(function (li) {
        var ok = (!activeFilter || li.dataset.category === activeFilter) &&
          (!q || li.dataset.title.indexOf(q) !== -1);
        li.hidden = !ok;
        if (ok) { shown++; li.classList.add("is-visible"); }
      });
      years.forEach(function (y) {
        y.hidden = !$$(".timeline-item", y).some(function (li) { return !li.hidden; });
      });
      if (empty) empty.hidden = shown !== 0;
    };

    search.addEventListener("input", apply);
    $$(".filter-chips .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        $$(".filter-chips .chip").forEach(function (c) { c.classList.remove("is-active"); });
        chip.classList.add("is-active");
        activeFilter = chip.dataset.filter;
        apply();
      });
    });

    // Posts link to /blog/#topic=<slug> to open the list filtered by their category
    var m = location.hash.match(/^#topic=([\w-]+)$/);
    var preset = m && $('.filter-chips .chip[data-filter="' + m[1] + '"]');
    if (preset) preset.click();
  }

  /* Posts: heading anchors and table of contents */
  if (article) {
    var headings = $$("h1, h2, h3", article).filter(function (h) { return h.id; });
    headings.forEach(function (h) {
      var a = document.createElement("a");
      a.className = "heading-anchor";
      a.href = "#" + h.id;
      a.setAttribute("aria-label", "Link to this section");
      a.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
      h.insertBefore(a, h.firstChild);
    });

    var toc = $(".toc");
    var tocNav = $(".toc-nav");
    if (toc && tocNav && headings.length >= 3) {
      var top = headings[0].tagName;
      headings.forEach(function (h) {
        var link = document.createElement("a");
        link.href = "#" + h.id;
        link.textContent = h.textContent.trim();
        if (h.tagName !== top) link.className = "toc-sub";
        tocNav.appendChild(link);
      });
      toc.hidden = false;

      var links = $$("a", tocNav);
      if ("IntersectionObserver" in window) {
        var tocIo = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              links.forEach(function (l) {
                l.classList.toggle("is-active", l.getAttribute("href") === "#" + entry.target.id);
              });
            }
          });
        }, { rootMargin: "-15% 0px -70% 0px" });
        headings.forEach(function (h) { tocIo.observe(h); });
      }
    }

    /* Code blocks: copy button */
    $$("pre", article).forEach(function (pre) {
      var host = pre.closest(".highlighter-rouge") || pre;
      if (host.parentNode.classList.contains("code-block")) return;
      var wrap = document.createElement("div");
      wrap.className = "code-block";
      host.parentNode.insertBefore(wrap, host);
      wrap.appendChild(host);

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-button";
      btn.textContent = "Copy";
      btn.addEventListener("click", function () {
        var text = pre.innerText;
        var done = function () {
          btn.textContent = "Copied";
          btn.classList.add("is-copied");
          setTimeout(function () { btn.textContent = "Copy"; btn.classList.remove("is-copied"); }, 1800);
        };
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(done);
      });
      wrap.appendChild(btn);
    });

    /* Images: figure with caption (from alt text) and click to zoom */
    $$("img", article).forEach(function (img) {
      var alt = (img.getAttribute("alt") || "").trim();
      var looksLikeFile = /\.(png|jpe?g|gif|svg|webp)$/i.test(alt);
      var container = img.parentNode.tagName === "P" && img.parentNode.childNodes.length === 1 ? img.parentNode : null;

      var figure = document.createElement("figure");
      var frame = document.createElement("span");
      frame.className = "zoomable";
      img.loading = "lazy";
      if (looksLikeFile) {
        img.alt = alt.replace(/\.[a-z]+$/i, "").replace(/[_+-]+/g, " ");
      }

      (container || img).parentNode.insertBefore(figure, container || img);
      frame.appendChild(img);
      figure.appendChild(frame);
      if (container) container.remove();
      if (alt && !looksLikeFile) {
        var cap = document.createElement("figcaption");
        cap.textContent = alt;
        figure.appendChild(cap);
      }

      frame.addEventListener("click", function () { openLightbox(img); });
    });
  }

  function openLightbox(img) {
    var box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", img.alt || "Image");
    var big = document.createElement("img");
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    box.appendChild(big);
    document.body.appendChild(box);
    requestAnimationFrame(function () { box.classList.add("is-open"); });

    var close = function () {
      box.classList.remove("is-open");
      document.removeEventListener("keydown", onKey);
      setTimeout(function () { box.remove(); }, 300);
    };
    var onKey = function (e) { if (e.key === "Escape") close(); };
    box.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
  }
})();
