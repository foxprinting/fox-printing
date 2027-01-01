// SPDX-License-Identifier: GPL-3.0-only
/* Fox Printing - commissions page: the request forms and the guard around
   them. Loaded only on commissions.html, after main.js - the dock itself
   belongs to main.js (it owns the theme swap, persistence and the live
   region); this file only stands in front of it. Loaded with defer, so it
   runs after main.js has bound the dock, and its capture-phase listeners
   still see every dock/link click before main.js does.

   What lives here:
   - file pickers: the native inputs stay (they work without JS and carry
     the files); JS adds chip lists, per-file validation and drag-and-drop
   - the wipe guard: switching sides - or leaving the page - with a started
     request opens the glass warning; confirm wipes and proceeds, cancel
     keeps everything
   - the submit flow: POST to /api/commission (the Worker endpoint), with
     the model-or-tick rule the browser can't express, a sent state,
     and error paths that never lose what was typed
   - beforeunload as the last net for tab-close/refresh (the in-page guards
     above handle every navigation this file can see) */
(function () {
  "use strict";

  var forms = Array.prototype.slice.call(document.querySelectorAll(".commission-form"));
  if (!forms.length) { return; }

  var reduced = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Shared with the endpoint's own caps (worker/index.js): the client
     checks first so mistakes surface before a upload, the server checks
     again because the client is never trusted. */
  var IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif",
                     "image/heic", "image/heif", "image/avif"];
  var IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i;
  var MODEL_EXT = /\.(stl|obj|step|stp|3mf|glb|gltf|f3d|f3z|fcstd)$/i;
  /* platform-safe: Cloudflare Email Sending caps one message at 25 MiB and
     base64 adds ~33%, so ~18 MiB of raw attachments is the real ceiling */
  var TOTAL_BYTES = 18 * 1024 * 1024;

  function fmtSize(bytes) {
    if (bytes >= 1024 * 1024) { return (bytes / (1024 * 1024)).toFixed(1) + " MB"; }
    if (bytes >= 1024) { return Math.round(bytes / 1024) + " KB"; }
    return bytes + " B";
  }

  function currentMode() {
    return document.documentElement.getAttribute("data-mode") === "practical"
      ? "practical" : "aesthetic";
  }
  function visibleForm() {
    return document.querySelector('.commission-form[data-side="' + currentMode() + '"]');
  }

  /* ---------- dirtiness: content-based, so typing-then-deleting is clean ---------- */
  function formDirty(form) {
    if (!form) { return false; }
    var els = form.querySelectorAll(
      'input[type="text"]:not([name="company"]), input[type="email"], input[type="number"], input[type="checkbox"]:checked, textarea');
    for (var i = 0; i < els.length; i++) {
      if (els[i].value && els[i].value.trim()) { return true; }
    }
    var files = form.querySelectorAll('input[type="file"]');
    for (var j = 0; j < files.length; j++) {
      if (files[j].files && files[j].files.length) { return true; }
    }
    return false;
  }

  /* ---------- file pickers ---------- */
  function setFiles(input, files) {
    /* FileList is read-only; DataTransfer is the standard way to replace it
       (all current browsers). Without it the native input stays authoritative
       and the chip list simply isn't rendered. */
    if (typeof DataTransfer === "undefined") { return false; }
    var dt = new DataTransfer();
    for (var i = 0; i < files.length; i++) { dt.items.add(files[i]); }
    input.files = dt.files;
    return true;
  }

  function fileProblem(field, f) {
    var kind = field.getAttribute("data-kind");
    var maxBytes = parseInt(field.getAttribute("data-max-bytes"), 10);
    if (kind === "images") {
      var isImage = IMAGE_TYPES.indexOf(f.type) !== -1 || IMAGE_EXT.test(f.name);
      if (!isImage) { return "'" + f.name + "' is not an image file"; }
      if (f.size > maxBytes) {
        return "'" + f.name + "' is " + fmtSize(f.size) + " - the limit is " +
          fmtSize(maxBytes) + " per image";
      }
    } else {
      if (!MODEL_EXT.test(f.name)) {
        return "'" + f.name + "' is not a 3D model format we accept (STL, OBJ, STEP, 3MF, GLB ...)";
      }
      if (f.size > maxBytes) {
        return "'" + f.name + "' is " + fmtSize(f.size) + " - the limit is " +
          fmtSize(maxBytes) + ". A cloud link in the notes works too";
      }
    }
    return null;
  }

  /* Validate a candidate set atomically-ish: keep what passes, report what
     doesn't. Returns the kept files plus the error lines. */
  function validateSet(field, list) {
    var max = parseInt(field.getAttribute("data-max"), 10);
    var kept = [], errors = [], total = 0, i;
    for (i = 0; i < list.length; i++) {
      var problem = fileProblem(field, list[i]);
      if (problem) { errors.push(problem); continue; }
      kept.push(list[i]);
      total += list[i].size;
    }
    if (kept.length > max) {
      errors.unshift("Too many files - the limit for this box is " + max +
        (max === 1 ? " file." : "."));
      kept = kept.slice(0, max);
    }
    if (total > TOTAL_BYTES) {
      errors.push("That is " + fmtSize(total) + " in total - keep uploads under " +
        fmtSize(TOTAL_BYTES) + " (a cloud link in the notes works for big files)");
    }
    return { kept: kept, errors: errors };
  }

  function renderFiles(field) {
    var input = field.querySelector('input[type="file"]');
    var list = field.querySelector(".file-list");
    list.textContent = "";
    var files = input.files;
    if (!files || !files.length) { list.hidden = true; return; }
    list.hidden = false;
    for (var i = 0; i < files.length; i++) {
      (function (f, idx) {
        var li = document.createElement("li");
        var chip = document.createElement("span");
        chip.className = "file-chip";
        var nm = document.createElement("span");
        nm.className = "fname";
        nm.textContent = f.name;
        nm.title = f.name;
        var sz = document.createElement("span");
        sz.className = "fsize";
        sz.textContent = fmtSize(f.size);
        var rm = document.createElement("button");
        rm.type = "button";
        rm.className = "file-remove";
        rm.setAttribute("aria-label", "Remove " + f.name);
        rm.textContent = "\u00d7";
        rm.addEventListener("click", function () {
          var next = [];
          for (var j = 0; j < input.files.length; j++) {
            if (j !== idx) { next.push(input.files[j]); }
          }
          if (setFiles(input, next)) { renderFiles(field); }
        });
        chip.appendChild(nm);
        chip.appendChild(sz);
        chip.appendChild(rm);
        li.appendChild(chip);
        list.appendChild(li);
      })(files[i], i);
    }
  }

  function showFileError(field, text) {
    var msg = field.querySelector(".file-msg");
    msg.textContent = text;
    msg.hidden = false;
  }
  function hideFileError(field) {
    var msg = field.querySelector(".file-msg");
    msg.textContent = "";
    msg.hidden = true;
  }

  function onFilesChanged(field, candidate) {
    var input = field.querySelector('input[type="file"]');
    var res = validateSet(field, candidate || input.files);
    if (typeof DataTransfer !== "undefined") { setFiles(input, res.kept); }
    renderFiles(field);
    if (res.errors.length) { showFileError(field, res.errors.join(". ") + "."); }
    else { hideFileError(field); }
  }

  Array.prototype.forEach.call(document.querySelectorAll(".field--files"), function (field) {
    var input = field.querySelector('input[type="file"]');
    input.addEventListener("change", function () { onFilesChanged(field); });

    /* drag and drop: the whole field is the target; a drop merges with
       whatever is already selected and goes through the same validation */
    var dragDepth = 0;
    field.addEventListener("dragenter", function (e) {
      e.preventDefault();
      dragDepth++;
      field.classList.add("drag");
    });
    field.addEventListener("dragover", function (e) { e.preventDefault(); });
    field.addEventListener("dragleave", function () {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) { field.classList.remove("drag"); }
    });
    field.addEventListener("drop", function (e) {
      e.preventDefault();
      dragDepth = 0;
      field.classList.remove("drag");
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) { return; }
      var merged = [];
      for (var i = 0; i < input.files.length; i++) { merged.push(input.files[i]); }
      for (var j = 0; j < e.dataTransfer.files.length; j++) { merged.push(e.dataTransfer.files[j]); }
      onFilesChanged(field, merged);
    });
  });

  /* ---------- wipe ---------- */
  function wipeAll() {
    forms.forEach(function (form) {
      form.reset();
      Array.prototype.forEach.call(form.querySelectorAll(".field--files"), function (field) {
        hideFileError(field);
        renderFiles(field); /* empties the chip list, hides it */
      });
      var msg = form.querySelector(".form-msg");
      msg.textContent = "";
      msg.hidden = true;
      msg.classList.remove("err");
      msg.setAttribute("role", "status");
    });
  }

  /* ---------- the warning dialog ---------- */
  var backdrop = document.getElementById("confirm-backdrop");
  var titleEl = document.getElementById("confirm-title");
  var descEl = document.getElementById("confirm-desc");
  var okBtn = document.getElementById("confirm-ok");
  var cancelBtn = document.getElementById("confirm-cancel");
  var cfg = null;
  var lastFocus = null;
  var forced = false; /* true while re-dispatching a click the guard allowed */

  function openConfirm(c) {
    cfg = c;
    lastFocus = document.activeElement;
    titleEl.textContent = c.title;
    descEl.textContent = "";
    c.parts.forEach(function (part) {
      if (typeof part === "string") { descEl.appendChild(document.createTextNode(part)); }
      else {
        var b = document.createElement("strong");
        b.textContent = part.b;
        descEl.appendChild(b);
      }
    });
    okBtn.textContent = c.okLabel;
    backdrop.hidden = false;
    document.body.classList.add("modal-open");
    cancelBtn.focus();
  }

  function closeConfirm(refocus) {
    backdrop.hidden = true;
    document.body.classList.remove("modal-open");
    cfg = null;
    if (refocus !== false && lastFocus && lastFocus.focus) { lastFocus.focus(); }
  }

  cancelBtn.addEventListener("click", function () { closeConfirm(true); });
  backdrop.addEventListener("click", function (e) {
    if (e.target === backdrop) { closeConfirm(true); }
  });
  backdrop.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); closeConfirm(true); return; }
    if (e.key !== "Tab") { return; }
    /* two-button focus trap: the dialog is the whole world while it is open */
    var idx = document.activeElement === okBtn ? 1 : 0;
    if (e.shiftKey && idx === 0) { e.preventDefault(); okBtn.focus(); }
    else if (!e.shiftKey && idx === 1) { e.preventDefault(); cancelBtn.focus(); }
    else if (document.activeElement !== okBtn && document.activeElement !== cancelBtn) {
      e.preventDefault(); cancelBtn.focus();
    }
  });
  okBtn.addEventListener("click", function () {
    var c = cfg;
    closeConfirm(false);
    if (c) { c.onOk(); }
  });

  function sideName(mode) { return mode === "practical" ? "Practical" : "Aesthetic"; }

  function askSwitch(mode, btn) {
    openConfirm({
      title: "Switch and clear this request?",
      parts: ["WARNING: This submission was started on the ", { b: sideName(currentMode()) },
              " side. Switching to ", { b: sideName(mode) },
              " clears the form. Are you sure you want to switch?"],
      okLabel: "Switch & clear",
      onOk: function () {
        wipeAll();
        /* hand the click back to main.js with the guard stood down, so the
           theme swap, persistence and live region all behave exactly as on
           the rest of the site */
        forced = true;
        btn.click();
        forced = false;
      }
    });
  }

  function isInternalPageLink(a) {
    if (a.target === "_blank" || a.hasAttribute("download")) { return false; }
    var url;
    try { url = new URL(a.href, window.location.href); } catch (err) { return false; }
    if (url.origin !== window.location.origin) { return false; }
    if (!/\.html$/i.test(url.pathname)) { return false; }
    return url.pathname !== window.location.pathname;
  }

  function askLeave(anchor) {
    openConfirm({
      title: "Leave this page?",
      parts: ["You've started a commission request. Leaving the page clears the form - what you've typed and any files you've attached will be lost."],
      okLabel: "Leave anyway",
      onOk: function () {
        /* let main.js run its exit choreography on the re-dispatched click */
        forced = true;
        anchor.click();
        forced = false;
      }
    });
  }

  /* The guard: capture phase on document, so it sees every dock and link
     click before main.js (or anything else) does. Clean form -> the click
     flows through untouched; started request -> the warning decides. */
  document.addEventListener("click", function (e) {
    if (forced || e.defaultPrevented) { return; }
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { return; }
    if (!formDirty(visibleForm())) { return; }
    var t = e.target;
    if (!t || !t.closest) { return; }
    var opt = t.closest(".ms-opt");
    if (opt) {
      var mode = opt.getAttribute("data-mode");
      if (mode === currentMode()) { return; }
      e.preventDefault();
      e.stopPropagation();
      askSwitch(mode, opt);
      return;
    }
    var a = t.closest("a[href]");
    if (a && isInternalPageLink(a)) {
      e.preventDefault();
      e.stopPropagation();
      askLeave(a);
    }
  }, true);

  /* last net for tab-close / refresh / browser-back: only fires with a
     started request, and only on navigations no in-page guard can see */
  window.addEventListener("beforeunload", function (e) {
    if (formDirty(visibleForm())) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  /* ---------- submit ---------- */
  var donePanel = document.getElementById("form-done");
  var doneMsg = document.getElementById("done-msg");
  var doneTitle = document.getElementById("form-done-title");
  var doneAgain = document.getElementById("done-again");
  var showcases = Array.prototype.slice.call(document.querySelectorAll("main .showcase"));

  function showMsg(msgEl, text, isErr) {
    msgEl.textContent = text;
    msgEl.hidden = false;
    msgEl.classList.toggle("err", !!isErr);
    msgEl.setAttribute("role", isErr ? "alert" : "status");
  }

  function totalBytes(form) {
    var total = 0;
    var files = form.querySelectorAll('input[type="file"]');
    for (var i = 0; i < files.length; i++) {
      for (var j = 0; j < files[i].files.length; j++) { total += files[i].files[j].size; }
    }
    return total;
  }

  function onSent(form) {
    var name = (form.elements.name.value || "").trim();
    var email = (form.elements.email.value || "").trim();
    showcases.forEach(function (s) { s.hidden = true; });
    doneMsg.textContent = "";
    doneMsg.appendChild(document.createTextNode("Thanks"));
    if (name) {
      doneMsg.appendChild(document.createTextNode(", "));
      var nb = document.createElement("strong");
      nb.textContent = name;
      doneMsg.appendChild(nb);
    }
    doneMsg.appendChild(document.createTextNode(
      email ? " - we'll reply to " + email + " with a quote and next steps."
            : " - we'll reply with a quote and next steps."));
    donePanel.hidden = false;
    wipeAll();
    doneTitle.setAttribute("tabindex", "-1");
    doneTitle.focus({ preventScroll: true });
    donePanel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  forms.forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = form.querySelector(".form-msg");
      var btn = form.querySelector('button[type="submit"]');

      /* the either/or rule the markup can't express: a request must carry a
         3D model or the "Model it for me" tick (the Worker enforces it again
         server-side - the client is never trusted) */
      var modelInput = form.querySelector('input[type="file"][name="model"]');
      var modelTick = form.querySelector('input[type="checkbox"][name="model_for_me"]');
      var hasModel = modelInput && modelInput.files && modelInput.files.length > 0;
      if (!hasModel && !(modelTick && modelTick.checked)) {
        showMsg(msg, "Please attach a 3D model or tick \"Model it for me\" so we know how to quote it.", true);
        if (modelTick) { modelTick.focus(); }
        return;
      }
      var total = totalBytes(form);
      if (total > TOTAL_BYTES) {
        showMsg(msg, "The attachments add up to " + fmtSize(total) + " - keep uploads under " +
          fmtSize(TOTAL_BYTES) + " (a cloud link in the notes works for big files).", true);
        return;
      }

      btn.disabled = true;
      showMsg(msg, "Sending your request...", false);
      fetch("/api/commission", {
        method: "POST",
        body: new FormData(form),
        headers: { "X-FP-Fetch": "1" },
        credentials: "same-origin"
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          return { ok: res.ok, body: body };
        });
      }).then(function (r) {
        if (r.ok && r.body.ok !== false) {
          onSent(form);
          return;
        }
        btn.disabled = false;
        showMsg(msg, (r.body && r.body.error) ||
          "Something went wrong on our side - nothing was lost. Please try again.", true);
      }).catch(function () {
        btn.disabled = false;
        showMsg(msg, "The request could not be sent - nothing was lost. Please check the connection and try again.", true);
      });
    });
  });

  doneAgain.addEventListener("click", function () {
    donePanel.hidden = true;
    showcases.forEach(function (s) { s.hidden = false; });
    var form = visibleForm();
    if (form && form.elements.name) {
      form.elements.name.focus({ preventScroll: true });
      var sec = form.closest(".showcase");
      if (sec) { sec.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); }
    }
  });
}());
