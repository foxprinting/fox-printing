// SPDX-License-Identifier: GPL-3.0-only
/* Fox Printing - no dependencies, no third-party code.
   Interactive half of the mode switch (boot.js picks the side as early as
   possible; this file keeps aria-pressed, the tab title, persistence and the
   live-region announcement in step). Also: footer year and a gentle
   scroll-reveal that is skipped entirely for visitors who prefer reduced
   motion, plus hash deep-links (#aesthetic / #practical). */
(function () {
  "use strict";

  document.documentElement.classList.add("js");

  var year = document.getElementById("year");
  if (year) {
    year.textContent = String(new Date().getFullYear());
  }

  /* Mode switch: the two sides of the portfolio behave like two separate sites.
     Only one side is live at a time; the choice is remembered per visitor. */
  var options = Array.prototype.slice.call(document.querySelectorAll(".ms-opt"));
  var switchFadeTimer = null;
  /* Detail pages lock the page to one side via data-side on <html>: the theme
     and the tab title belong to that page's project, so neither is rewritten. */
  var lockedMode = document.documentElement.getAttribute("data-side");
  /* The commissions page keeps its title across side switches via
     data-keep-title: its dock picks a form category, not a portfolio side,
     so "Fox Printing - Commissions" stays put while the theme still swaps. */
  var keepTitle = document.documentElement.hasAttribute("data-keep-title");

  function applyMode(mode, persist) {
    if (lockedMode) {
      mode = lockedMode;
    } else if (mode !== "aesthetic" && mode !== "practical") {
      mode = "aesthetic";
    }
    document.documentElement.setAttribute("data-mode", mode);
    /* keep the browser UI bar (URL/status chrome on mobile) in step with the
       side: warm paper-white on Aesthetic, near-black on Practical */
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", mode === "practical" ? "#000000" : "#fffbf7");
    }
    options.forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-mode") === mode));
    });
    if (!lockedMode && !keepTitle) {
      document.title = mode === "practical"
        ? "Fox Printing - Practical"
        : "Fox Printing - Aesthetic";
    }
    if (persist) {
      /* .switch-fade flattens the scroll-reveal rise for incoming tiles while
         a swap plays, so tab-to-tab switching is a clean opacity fade (see
         body.switch-fade in style.css). Dropped again once the swap settles. */
      document.body.classList.add("switch-fade");
      window.clearTimeout(switchFadeTimer);
      switchFadeTimer = window.setTimeout(function () {
        document.body.classList.remove("switch-fade");
      }, 1000);
      try {
        window.localStorage.setItem("foxprint-mode", mode);
      } catch (err) {
        /* private mode or storage disabled - switch still works for this visit */
      }
    }
  }

  var remembered = null;
  try {
    remembered = window.localStorage.getItem("foxprint-mode");
  } catch (err) {
    /* ignore */
  }
  /* Deep links: /#aesthetic and /#practical name a side the switch would
     otherwise hide, so honour the hash on load and on back/forward. */
  function modeFromHash() {
    var h = window.location.hash.replace("#", "");
    return h === "practical" || h === "aesthetic" ? h : null;
  }

  var status = document.getElementById("mode-status");

  function announceMode(mode) {
    if (status) {
      status.textContent = mode === "practical"
        ? "Showing the Practical side"
        : "Showing the Aesthetic side";
    }
  }

  applyMode(modeFromHash() || remembered || "aesthetic", false);

  options.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mode = btn.getAttribute("data-mode");
      applyMode(mode, true);
      announceMode(mode);
    });
  });

  window.addEventListener("hashchange", function () {
    var m = modeFromHash();
    if (m) {
      applyMode(m, false);
    }
  });

  /* ---- project row: one single row of tiles, looping carousel when narrow ----
     Wide screens: equal columns (CSS grid-auto-flow: column), always fit.
     Narrow screens: the same row becomes a swipeable carousel that loops back
     around. The loop is a clone set - hidden clones per grid (CSS reveals
     them only in carousel mode) - so the wrap-around jump lands on identical
     content and reads as seamless. Mouse users get drag-scroll; touch keeps
     native momentum scrolling and native snap. */
  var carouselMeasures = [];

  function initCarousel(grid) {
    var originals = Array.prototype.slice.call(grid.children);
    originals.forEach(function (card) {
      var clone = card.cloneNode(true);
      clone.classList.add("is-clone");
      clone.setAttribute("aria-hidden", "true");
      Array.prototype.slice.call(clone.querySelectorAll("a")).forEach(function (a) {
        a.setAttribute("tabindex", "-1");
      });
      grid.appendChild(clone);
    });

    var wrapW = 0;      /* distance between a tile and its clone, in px */
    var dragging = false;
    var drag = null;
    var suppressClick = false;
    var ticking = false;

    function measure() {
      var firstClone = grid.children[originals.length];
      /* offsetParent is null while the clone set is display:none (wide mode) */
      wrapW = firstClone && firstClone.offsetParent !== null
        ? firstClone.offsetLeft - grid.children[0].offsetLeft
        : 0;
    }
    carouselMeasures.push(measure);

    /* Loop: once the view has travelled a full set, jump back by exactly one
       set. Identical content on either side of the jump, so it is invisible. */
    grid.addEventListener("scroll", function () {
      if (ticking || dragging) return;
      /* self-heal: a grid that was display:none at init (the hidden side's
         row) measures 0 until it becomes visible; re-measure on first scroll */
      if (wrapW <= 0) measure();
      if (wrapW <= 0) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        if (wrapW > 0 && grid.scrollLeft >= wrapW) {
          grid.scrollTo({ left: grid.scrollLeft % wrapW, behavior: "auto" });
        }
      });
    }, { passive: true });

    grid.addEventListener("pointerdown", function (e) {
      suppressClick = false;
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (grid.scrollWidth <= grid.clientWidth + 4) return;
      drag = { x: e.clientX, left: grid.scrollLeft, moved: 0 };
      dragging = true;
      grid.classList.add("dragging");
    });
    window.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      drag.moved = Math.max(drag.moved, Math.abs(dx));
      grid.scrollLeft = drag.left - dx;
      if (drag.moved > 6) e.preventDefault();
    });
    function endDrag() {
      if (!drag) return;
      suppressClick = drag.moved > 6;
      drag = null;
      dragging = false;
      grid.classList.remove("dragging");
    }
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    /* a drag that ended on a tile must not also count as a click on it */
    grid.addEventListener("click", function (e) {
      if (suppressClick) {
        suppressClick = false;
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    grid.addEventListener("dragstart", function (e) { e.preventDefault(); });

    measure();
  }

  Array.prototype.slice.call(document.querySelectorAll(".grid")).forEach(function (grid) {
    initCarousel(grid);
  });
  window.addEventListener("resize", function () {
    carouselMeasures.forEach(function (measure) { measure(); });
  });

  /* ---- page-to-page transition ----
     A plain left-click on an internal .html link fades <body> out on the shared
     curve, then navigates; boot.js on the landing page fades back in via the
     sessionStorage flag. Modified clicks, external links and reduced motion go
     straight through untouched. The practical side additionally runs its full
     choreography (buildPracticalShow below) before navigating. */
  var pageExiting = false;

  /* The exit show is the veil's own gridlines (CSS: .veil-practical /
     .veil-aesthetic) plus the breath - the skeleton cascade moved to the
     ARRIVAL cover, where boot.js measures the real info pieces and drops a
     rectangle over each, so the rectangles always match the content exactly. */
  /* The landing page's side, for the veil: project pages say it in the
     filename, index links say it in the hash, otherwise the current mode. */
  function sideOf(url) {
    var m = url.pathname.match(/\/(aesthetic|practical)-\d+\.html$/i);
    if (m) return m[1].toLowerCase();
    var h = url.hash.replace("#", "");
    if (h === "aesthetic" || h === "practical") return h;
    try {
      var saved = window.localStorage.getItem("foxprint-mode");
      if (saved === "practical" || saved === "aesthetic") return saved;
    } catch (err) {
      /* storage disabled: the current mode stands */
    }
    return document.documentElement.getAttribute("data-mode") || "aesthetic";
  }
  window.addEventListener("pageshow", function (e) {
    /* bfcache restore: the snapshot was taken mid fade-out, so un-fade it and
       clear the veil classes too - they would otherwise leave the cover
       painted over the restored page */
    if (e.persisted) {
      document.body.classList.remove("page-exit");
      document.documentElement.classList.remove(
        "veil-exit", "veil-start", "veil-aesthetic", "veil-practical", "pt-lift");
      pageExiting = false;
    }
  });
  document.addEventListener("click", function (e) {
    if (pageExiting) {
      e.preventDefault();
      return;
    }
    if (e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    if (a.target === "_blank" || a.hasAttribute("download")) return;
    var url;
    try {
      url = new URL(a.href, window.location.href);
    } catch (err) {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (!/\.html$/i.test(url.pathname)) return;
    /* Same-document anchors (#main, #top, #practical) are
       in-page jumps, not page transitions: let them through natively. Doing
       otherwise played the veil for a jump that never navigated, left the
       body faded out, and latched pageExiting so every later click on the
       page was swallowed. */
    if (url.pathname === window.location.pathname) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    pageExiting = true;
    try {
      window.sessionStorage.setItem("fox-pt", "1");
    } catch (err) {
      /* storage disabled: the landing page simply pops in, as before */
    }
    /* side-specific theater: the cover is keyed to the landing page's side so
       the exit sweep and the landing reveal read as one continuous move */
    var side = sideOf(url);
    /* drop any skeleton the arrival cover left in the veil: on a return trip
       those rects would reappear over the exiting page the moment the veil
       paints, adding two steps the other direction never has. The exit show
       is gridlines only, in every direction. */
    var veil = document.querySelector(".veil");
    if (veil) {
      Array.prototype.slice.call(veil.querySelectorAll(".pt-skel")).forEach(function (n) {
        n.remove();
      });
    }
    /* State hygiene before themeing this trip: the arrival cover put its own
       veil-<side> class on <html>, and it survives into later clicks on the
       same document. Leaving it here would put BOTH side themes on the
       element at once, and the stylesheet's source order (aesthetic last,
       same specificity) would then paint the WRONG side's exit show - e.g.
       a light Aesthetic cover for a Practical trip that lands on a dark
       page a second later. Drop both, then add this trip's side. */
    document.documentElement.classList.remove("veil-aesthetic", "veil-practical");
    document.documentElement.classList.add("veil-" + side, "veil-exit");
    document.body.classList.add("page-exit");
    /* let the cover animation breathe before navigating: the duration is read
       from the stylesheet so the two never drift apart - both sides run the
       same --pt-show-total choreography (only the theme differs); reduced
       motion skips the wait entirely */
    var coverMs = 980;
    try {
      var parsed = parseFloat(window.getComputedStyle(document.documentElement)
        .getPropertyValue("--pt-show-total"));
      if (parsed > 0) coverMs = Math.round(parsed * 1000);
    } catch (err) {
      /* keep the fallback */
    }
    window.setTimeout(function () {
      window.location.href = url.href;
    }, reduced ? 0 : coverMs);
  });

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- footer changelog popover ----
     The version stamp opens a liquid-glass window carrying the newest
     CHANGELOG entry (markup and copy are propagated by tools/bump_version.py,
     so this file never duplicates content). Dismissal: tap/click outside,
     any page scroll, Escape, the close button, or the stamp again. Focus
     moves to the close button on open and back to the stamp on dismiss. */
  var popToggle = document.querySelector(".version-toggle");
  var pop = document.getElementById("changelog-pop");
  if (popToggle && pop) {
    var popIsOpen = function () { return !pop.hidden; };
    /* the device's safe-area insets (notch, home indicator): the site renders
       edge to edge (viewport-fit=cover), so the clamps below must clear these
       or the window can slide under a notch in landscape. JS cannot read
       env() directly - a hidden probe does, because computed padding resolves
       env() to pixels. Appended once, invisible, no layout side effects. */
    var safeProbe = document.createElement("div");
    safeProbe.setAttribute("aria-hidden", "true");
    safeProbe.style.cssText =
      "position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;" +
      "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) " +
      "env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
    document.body.appendChild(safeProbe);
    var safeInsets = function () {
      var cs = getComputedStyle(safeProbe);
      return { t: parseFloat(cs.paddingTop) || 0,
               r: parseFloat(cs.paddingRight) || 0,
               b: parseFloat(cs.paddingBottom) || 0,
               l: parseFloat(cs.paddingLeft) || 0 };
    };
    var placePop = function () {
      var r = popToggle.getBoundingClientRect();
      var pw = pop.offsetWidth, ph = pop.offsetHeight;
      var ins = safeInsets();
      /* centred above the stamp, clamped into the viewport; flips below the
         stamp when there is no room above (the stamp sits low on short pages).
         Margins clear the safe-area insets, and the Math.max guards pin the
         window to its margin instead of inverting off-screen when a device is
         too small for it. */
      var mL = 8 + ins.l, mR = 8 + ins.r, mT = 8 + ins.t, mB = 8 + ins.b;
      var left = Math.min(Math.max(mL, r.left + r.width / 2 - pw / 2),
                          Math.max(mL, window.innerWidth - pw - mR));
      var top = r.top - ph - 12;
      if (top < mT) {
        top = Math.min(r.bottom + 12, Math.max(mT, window.innerHeight - ph - mB));
      } else {
        /* a reshape can push the anchor itself off-screen (the page reflows
           taller than the new viewport); the window still stays fully
           visible rather than following its stamp out of sight */
        top = Math.min(top, Math.max(mT, window.innerHeight - ph - mB));
      }
      pop.style.left = Math.round(left) + "px";
      pop.style.top = Math.round(top) + "px";
    };
    var openPop = function () {
      popClosing = false;
      /* disarm any close still in flight: removing .closing cancels the exit
         animation, and its animationend listener must go with it - the
         reopening pop-in would otherwise fire it and slam the window shut */
      if (popCloseHandler) {
        pop.removeEventListener("animationend", popCloseHandler);
        popCloseHandler = null;
      }
      /* a wheel timestamp from before this open must not count: settling
         momentum, a scroll-into-view or a layout-induced scroll (a mode
         switch reflow, say) would otherwise slam the fresh open shut */
      lastScrollInput = 0;
      pop.classList.remove("closing");
      pop.hidden = false;
      placePop();
      popToggle.setAttribute("aria-expanded", "true");
      var closeBtn = pop.querySelector(".changelog-pop-close");
      if (closeBtn) { closeBtn.focus(); }
    };
    var popClosing = false;
    var popCloseHandler = null;
    var finishClose = function (returnFocus) {
      popClosing = false;
      if (popCloseHandler) {
        pop.removeEventListener("animationend", popCloseHandler);
        popCloseHandler = null;
      }
      pop.classList.remove("closing");
      pop.hidden = true;
      popToggle.setAttribute("aria-expanded", "false");
      if (returnFocus) { popToggle.focus(); }
    };
    var closePop = function (returnFocus) {
      if (pop.hidden || popClosing) { return; }
      if (reduced) { finishClose(returnFocus); return; }
      popClosing = true;
      pop.classList.add("closing");
      popCloseHandler = function () { finishClose(returnFocus); };
      pop.addEventListener("animationend", popCloseHandler);
      /* backstop: if the animationend never lands (tab hidden mid-close),
         the window still hides on time */
      window.setTimeout(function () {
        if (popClosing) { finishClose(returnFocus); }
      }, 260);
    };
    popToggle.addEventListener("click", function (e) {
      e.stopPropagation();
      /* mid-close the window still counts as open (hidden flips only at the
         end); a stamp click then means "actually, show it" - cancel the exit
         and reopen instead of letting the guard swallow the click */
      if (popIsOpen() && !popClosing) { closePop(true); } else { openPop(); }
    });
    pop.querySelector(".changelog-pop-close").addEventListener("click", function () {
      closePop(true);
    });
    document.addEventListener("click", function (e) {
      if (!popIsOpen()) { return; }
      if (pop.contains(e.target) || popToggle.contains(e.target)) { return; }
      /* the mode dock is not an "outside tap": switching sides must leave
         the window open (it re-themes and re-anchors in place) */
      if (e.target.closest && e.target.closest(".mode-dock")) { return; }
      closePop(false);
    });
    /* scrolling the page away hides the window; scrolling inside it (its own
       scroll container, overscroll contained) leaves it open to read.
       Only USER-initiated scrolls count (wheel / touch / scroll keys within
       the last 1.5s - momentum included): a settling smooth-scroll or an
       anchor jump must not slam the window shut the instant it opens. */
    var lastScrollInput = 0;
    ["wheel", "touchmove"].forEach(function (ev) {
      window.addEventListener(ev, function () { lastScrollInput = Date.now(); },
                            { passive: true });
    });
    window.addEventListener("keydown", function (e) {
      if (/^(Arrow|Page|Home|End| )/.test(e.key)) { lastScrollInput = Date.now(); }
    });
    window.addEventListener("scroll", function () {
      if (popIsOpen() && Date.now() - lastScrollInput < 1500) { closePop(false); }
    }, { passive: true });
    /* the device reshapes around an open window - rotation, a phone URL bar
       collapsing, split-screen, pinch - so it re-anchors on every viewport
       signal, not just the first resize (orientationchange covers browsers
       that rotate without firing it; visualViewport catches toolbar motion) */
    window.addEventListener("resize", function () {
      if (popIsOpen()) { placePop(); }
    });
    window.addEventListener("orientationchange", function () {
      if (popIsOpen()) { window.requestAnimationFrame(placePop); }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", function () {
        if (popIsOpen()) { window.requestAnimationFrame(placePop); }
      });
    }
    /* re-anchor on a side switch: hiding one showcase and showing the other
       changes page height, so the stamp - the window's anchor - moves */
    var modeObs = new MutationObserver(function () {
      if (popIsOpen()) { window.requestAnimationFrame(placePop); }
    });
    modeObs.observe(document.documentElement,
                    { attributes: true, attributeFilter: ["data-mode"] });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && popIsOpen()) { closePop(true); }
    });
  }

  /* ---- project photo carousel: native scroll-snap strip with arrows, dots
     and arrow-key support. The UI only appears (.carousel-live) when the
     page actually carries more than one slide. ---- */
  Array.prototype.forEach.call(
    document.querySelectorAll(".detail-carousel"), function (fig) {
    var track = fig.querySelector(".carousel-track");
    var slides = fig.querySelectorAll(".carousel-slide");
    if (!track || slides.length < 2) return;
    fig.classList.add("carousel-live");
    var dots = fig.querySelectorAll(".carousel-dot");
    var prev = fig.querySelector(".carousel-prev");
    var next = fig.querySelector(".carousel-next");
    var index = function () {
      return Math.round(track.scrollLeft / track.clientWidth);
    };
    var paint = function () {
      var i = index();
      Array.prototype.forEach.call(dots, function (d, j) {
        if (j === i) { d.setAttribute("aria-current", "true"); }
        else { d.removeAttribute("aria-current"); }
      });
      if (prev) { prev.disabled = i === 0; }
      if (next) { next.disabled = i === slides.length - 1; }
    };
    var go = function (i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({
        left: i * track.clientWidth,
        behavior: reduced ? "auto" : "smooth"
      });
    };
    var raf = 0;
    track.addEventListener("scroll", function () {
      if (raf) { return; }
      raf = window.requestAnimationFrame(function () { raf = 0; paint(); });
    });
    if (prev) { prev.addEventListener("click", function () { go(index() - 1); }); }
    if (next) { next.addEventListener("click", function () { go(index() + 1); }); }
    Array.prototype.forEach.call(dots, function (d, j) {
      d.addEventListener("click", function () { go(j); });
    });
    track.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); go(index() + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(index() - 1); }
    });
    paint();
  });

  /* ---- photo zoom: click a slide, get the full-resolution original in a
     modal; click again to magnify around the click point, drag to pan,
     Esc / backdrop / button to close. Full-res files are prefetched on idle
     so zooming is instant (skipped on save-data connections). ---- */
  var lightbox = document.querySelector(".lightbox");
  if (lightbox) {
    var lbImg = lightbox.querySelector(".lightbox-img");
    var lbClose = lightbox.querySelector(".lightbox-close");
    var lastFocus = null;
    var zoomed = false, panX = 0, panY = 0, dragging = false, sx = 0, sy = 0;
    var applyPan = function () {
      lbImg.style.transform = zoomed
        ? "scale(2.4) translate(" + panX + "px, " + panY + "px)"
        : "";
    };
    var closeLb = function () {
      if (lightbox.hidden) { return; }
      lightbox.classList.remove("open");
      zoomed = false; panX = 0; panY = 0;
      lbImg.classList.remove("zoomed", "panning");
      lbImg.style.transform = "";
      document.body.classList.remove("lb-open");
      window.setTimeout(function () {
        lightbox.hidden = true;
        lbImg.removeAttribute("src");
        if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
      }, reduced ? 0 : 280);
    };
    document.addEventListener("click", function (e) {
      var img = e.target && e.target.closest
        ? e.target.closest(".carousel-slide img") : null;
      if (!img) { return; }
      lastFocus = document.activeElement;
      zoomed = false; panX = 0; panY = 0;
      lbImg.classList.remove("zoomed", "panning");
      lbImg.style.transform = "";
      lbImg.alt = img.alt;
      lbImg.src = img.getAttribute("data-full") || img.src;
      lightbox.hidden = false;
      document.body.classList.add("lb-open");
      window.requestAnimationFrame(function () {
        lightbox.classList.add("open");
        lbClose.focus();
      });
    });
    lbImg.addEventListener("click", function (e) {
      if (!zoomed) {
        var r = lbImg.getBoundingClientRect();
        lbImg.style.transformOrigin =
          Math.round(((e.clientX - r.left) / r.width) * 100) + "% " +
          Math.round(((e.clientY - r.top) / r.height) * 100) + "%";
        zoomed = true;
        lbImg.classList.add("zoomed");
      } else {
        zoomed = false; panX = 0; panY = 0;
        lbImg.classList.remove("zoomed");
      }
      applyPan();
    });
    lbImg.addEventListener("pointerdown", function (e) {
      if (!zoomed) { return; }
      dragging = true; sx = e.clientX - panX; sy = e.clientY - panY;
      lbImg.classList.add("panning");
      lbImg.setPointerCapture(e.pointerId);
    });
    lbImg.addEventListener("pointermove", function (e) {
      if (!dragging) { return; }
      panX = e.clientX - sx; panY = e.clientY - sy;
      applyPan();
    });
    lbImg.addEventListener("pointerup", function () {
      dragging = false;
      lbImg.classList.remove("panning");
    });
    lbImg.addEventListener("pointercancel", function () {
      dragging = false;
      lbImg.classList.remove("panning");
    });
    lbClose.addEventListener("click", closeLb);
    lightbox.addEventListener("click", function (e) {
      if (e.target === lightbox) { closeLb(); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !lightbox.hidden) { closeLb(); }
    });
    /* instant zoom without waiting on the file: warm the cache on idle */
    var idle = window.requestIdleCallback ||
      function (f) { return window.setTimeout(f, 1500); };
    var saveData = navigator.connection && navigator.connection.saveData;
    if (!saveData) {
      idle(function () {
        Array.prototype.forEach.call(
          document.querySelectorAll(".carousel-slide img[data-full]"),
          function (img) { (new Image()).src = img.getAttribute("data-full"); });
      });
    }
  }

  if (reduced || !("IntersectionObserver" in window)) {
    return;
  }

  var targets = document.querySelectorAll(".section-head, .card");
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        var el = entry.target;
        el.classList.add("in");
        observer.unobserve(el);
        /* Drop the reveal classes once the entrance has played: the stagger
           transition-delay must not linger on hover states afterwards. */
        window.setTimeout(function () {
          el.classList.remove("reveal", "in");
        }, 1500);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

  targets.forEach(function (el) {
    el.classList.add("reveal");
    observer.observe(el);
  });
})();
