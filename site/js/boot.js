// SPDX-License-Identifier: GPL-3.0-only
/* Fox Printing - boot: no dependencies, no third-party code.
   Runs synchronously in <head>, before the stylesheet is applied, so the
   remembered side is already on <html> at first paint - no theme flash.
   main.js does the interactive half (aria-pressed, tab title, persistence);
   this file picks the side and marks JS availability as early as the browser
   allows. */
(function () {
  "use strict";

  /* Mark JS availability in <head>, before any paint: the CSS rules that hide
     the inactive side are gated on this class, so adding it here means they
     apply from the very first frame (no stacked-sides flash). main.js re-adds
     it idempotently for the deferred half. */
  document.documentElement.classList.add("js");

  /* Detail pages author data-side on <html> to lock the page to one side;
     the index carries no data-side, so it remembers the visitor's choice. */
  var mode = document.documentElement.getAttribute("data-side");
  if (mode !== "aesthetic" && mode !== "practical") {
    mode = "aesthetic";
    try {
      var saved = window.localStorage.getItem("foxprint-mode");
      if (saved === "practical" || saved === "aesthetic") {
        mode = saved;
      }
    } catch (err) {
      /* private mode or storage disabled - the default side stands */
    }
  }
  document.documentElement.setAttribute("data-mode", mode);

  /* Page-to-page transition: main.js leaves a sessionStorage flag behind when
     it fades a page out, so the landing page can fade back in on the same
     shared curve instead of popping. The flag is consumed here, before first
     paint: <html> gets .pt-boot (body at opacity 0) and main.js's entrance is
     the class coming off a couple of frames later. */
  var pageFaded = false;
  try {
    pageFaded = window.sessionStorage.getItem("fox-pt") === "1";
    if (pageFaded) {
      window.sessionStorage.removeItem("fox-pt");
    }
  } catch (err) {
    /* storage disabled: pages simply pop in, as they always did */
  }
  if (pageFaded) {
    /* veil classes go on with the page: the cover is already up at first
       paint, so the landing reveal is a transition, not a flash */
    document.documentElement.classList.add("pt-boot", "veil-" + mode, "veil-start");
    /* html { scroll-behavior: smooth } would turn the hash jump of a return
       trip into a visible scroll after the lift; a return must land already
       positioned, so the fragment jump goes instant for the cover's duration
       and lift() hands the stylesheet's smooth behaviour back */
    document.documentElement.style.scrollBehavior = "auto";
    document.addEventListener("DOMContentLoaded", function () {
      /* Arrival cover: measure the landing page's info pieces and drop one
         skeleton rectangle exactly over each (inline box + per-rect stagger
         from the --pt-skel-* tokens). The cascade then plays behind the real
         content and the lift reveals it in the very boxes the rectangles
         filled - exact matchup on every page, every copy, every viewport.
         The commissions page skeletons its own form (see the branch below);
         the index, with no .detail flow and no hash target, gets the
         grid-only cover. */
      var veil = document.querySelector(".veil");
      /* defensive: a restored snapshot or a re-entered document can still
         carry the previous cover's rects; the fresh measurement replaces them */
      if (veil) {
        Array.prototype.slice.call(veil.querySelectorAll(".pt-skel")).forEach(function (n) {
          n.remove();
        });
      }
      var pieces = [];
      var push = function (el) { if (el) pieces.push(el); };
      if (document.querySelector(".detail")) {
        push(document.querySelector(".detail h1"));
        push(document.querySelector(".detail .section-desc"));
        push(document.querySelector(".detail .detail-media"));
        Array.prototype.forEach.call(
          document.querySelectorAll(".detail .detail-meta li"), push);
        push(document.querySelector(".detail .detail-back"));
      } else if (document.querySelector(".commission-form")) {
        /* Commissions page (owner direction, v0.10.1): the cover is three
           blocks - the title, the subtitle, and the form's content box as
           one rectangle (the per-field cascade is gone). Measuring the form
           element itself gives its border-box: the 3px accent line and the
           1px border are inside the rect's fill, so the cover matches the
           panel edge-to-edge instead of leaving the line 1px off. The hidden
           side is display:none and never queried; only the side data-mode
           names gets rectangles. */
        var activeSec = document.querySelector(".showcase--" + mode);
        if (activeSec) {
          push(activeSec.querySelector(".section-head h2"));
          push(activeSec.querySelector(".section-desc"));
          push(activeSec.querySelector(".commission-form"));
        }
      } else if (/^#[A-Za-z][\w-]*$/.test(window.location.hash)) {
        /* Return trips from a project page carry the section hash: match the
           cover to what the landing view actually shows - the section head and
           its cards - measured at the scroll position the trip landed on, so
           the rectangles sit on the index content exactly like they do on the
           detail flow. */
        var sec = null;
        try { sec = document.querySelector(window.location.hash); } catch (err) {}
        if (sec && sec.classList && sec.classList.contains("showcase")) {
          /* The browser's own fragment jump fires AFTER DOMContentLoaded and
             would move the page out from under the rects we are about to
             measure, so jump to the same spot here first - the stylesheet's
             scroll-padding-top keeps the section clear of the sticky header -
             and let the browser's later jump land on identical coordinates. */
          var pad = parseFloat(window.getComputedStyle(
            document.documentElement).scrollPaddingTop) || 0;
          var y = Math.round(sec.getBoundingClientRect().top +
            window.scrollY - pad);
          if (Math.abs(window.scrollY - y) > 1) { window.scrollTo(0, y); }
          push(sec.querySelector(".section-head h2"));
          push(sec.querySelector(".section-desc"));
          Array.prototype.forEach.call(
            sec.querySelectorAll(".grid .card:not(.is-clone)"), push);
        }
      }
      var liftMs = 260;
      if (veil && pieces.length) {
        var cs = window.getComputedStyle(document.documentElement);
        var num = function (name) {
          return parseFloat(cs.getPropertyValue(name)) || 0;
        };
        var lead = num("--skel-start"), step = num("--pt-skel-step"),
            out = num("--pt-skel-out"), fill = num("--pt-skel-fill-dur"),
            breath = num("--pt-breath");
        /* built through createElement + CSSOM, not an HTML string: the page's
           CSP (style-src 'self') makes inline style ATTRIBUTES inert, so the
           measured boxes have to go on via element.style */
        var wrap = document.createElement("div");
        wrap.className = "pt-skel";
        wrap.setAttribute("aria-hidden", "true");
        pieces.forEach(function (el, i) {
          var r = el.getBoundingClientRect();
          var d = document.createElement("div");
          d.className = "pt-skel-block pt-skel-rect";
          /* float precision, not Math.round: the form's 1px border and the
             page's fractional layout land its box on subpixel coordinates,
             and a rounded rect drifts up to 1px off the box it covers - the
             visible symptom being the accent line not meeting the content
             box edge */
          d.style.top = r.top + "px";
          d.style.left = r.left + "px";
          d.style.width = r.width + "px";
          d.style.height = r.height + "px";
          d.style.setProperty("--pt-t-skel-i", (lead + i * step).toFixed(2) + "s");
          wrap.appendChild(d);
        });
        veil.appendChild(wrap);
        /* lift once the last rectangle has filled and the breath has passed */
        liftMs = Math.round((lead + (pieces.length - 1) * step + out + fill +
          breath) * 1000);
      }
      var clearCover = function () {
        document.documentElement.classList.remove("pt-boot");
        document.documentElement.classList.remove("veil-start");
        document.documentElement.classList.remove("pt-lift");
        /* the side class that themed this cover goes with it. The gridlines
           live under the veil-<side> rules, so with the class gone the cover
           has no background left to mispaint, and <html> no longer carries a
           stale theme into the next exit show - two side classes on one
           element would let the stylesheet's source order pick the wrong
           one. */
        document.documentElement.classList.remove("veil-aesthetic", "veil-practical");
        /* in-page anchors navigate smoothly again once the cover is gone */
        document.documentElement.style.scrollBehavior = "";
      };
      var lift = function () {
        /* phase 1: the gridlines dissolve - the blueprint handing itself off
           to the page it built. Phase 2, just behind: the content fades in
           while the skeleton rectangles dissolve into it. Phase 3: once every
           layer has faded, release the cover for good. */
        document.documentElement.classList.add("pt-lift");
        window.setTimeout(function () {
          document.documentElement.classList.remove("pt-boot");
        }, 180);
        window.setTimeout(clearCover, 750);
      };
      var reducedMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reducedMotion) {
        clearCover();
        return;
      }
      window.setTimeout(lift, liftMs);
    });
  }
}());
