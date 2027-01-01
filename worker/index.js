// SPDX-License-Identifier: GPL-3.0-only
/* Fox Printing - the commission endpoint.
   This is the site's only Worker script. wrangler.jsonc routes just
   /api/commission through it (assets.run_worker_first); every other
   request is served straight from the static assets without invoking
   this code, so the site stays a static site everywhere else.

   The endpoint validates the submission, emails it to the owner through
   the Cloudflare Email Sending binding (no third party, no API keys in
   the repo - the addresses are plain wrangler vars), and answers with
   JSON for the page's fetch or a tiny HTML page for a no-JS form POST.

   Nothing is stored server-side: the email *is* the database. */

/* Caps mirrored in site/js/commissions.js - the client check is UX,
   this one is the real one. The platform limit is 25 MiB per message
   including attachments; base64 adds ~33%, hence the 18 MiB raw total
   (the docs' own single-file guidance). The model box advertises 18 MB
   per file - matched to the raw total, so a model-only submission fits;
   anything past the cap or the total is caught here with the cloud-link
   advice before it can burn an upload. */
var MAX_IMAGE_BYTES = 5 * 1024 * 1024;
var MAX_IMAGES = 4;
var MAX_MODEL_BYTES = 18 * 1024 * 1024;
var MAX_TOTAL_BYTES = 18 * 1024 * 1024;
var IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif",
                   "image/heic", "image/heif", "image/avif"];
var IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i;
var MODEL_EXT = /\.(stl|obj|step|stp|3mf|glb|gltf|f3d|f3z|fcstd)$/i;
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
var DIRECT_EMAIL = "business.foxprinting@gmail.com";

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

/* The no-JS fallback: a native form POST (Accept: text/html, no
   X-FP-Fetch header) gets a small standalone page instead of JSON.
   Self-contained on purpose - it must render even if the site's CSS
   ever fails to load. */
function htmlPage(title, lines, status) {
  var items = lines.map(function (l) {
    return "<p>" + escapeHtml(l) + "</p>";
  }).join("\n      ");
  return new Response(
    "<!DOCTYPE html>\n" +
    '<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\">\n" +
    "<title>" + escapeHtml(title) + " - Fox Printing</title>\n" +
    "<style>body{font-family:system-ui,sans-serif;background:#fffbf7;color:#241d2b;" +
    "margin:0;min-height:100vh;display:grid;place-items:center;padding:2rem}" +
    "main{max-width:34rem}h1{font-size:1.5rem;margin:0 0 .6rem}" +
    "p{line-height:1.6;color:#6e6577;margin:.4rem 0}" +
    "a{color:#ff8404;font-weight:600}</style>\n</head>\n<body>\n<main>\n" +
    "      <h1>" + escapeHtml(title) + "</h1>\n      " + items + "\n" +
    '      <p><a href="/">Back to Fox Printing</a></p>\n</main>\n</body>\n</html>\n',
    {
      status: status || 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function toBase64(buf) {
  var bytes = new Uint8Array(buf);
  var out = "";
  var CHUNK = 0x8000; /* keep apply() well under the argument ceiling */
  for (var i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(out);
}

function money(n) {
  return "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

/* ---- validation ------------------------------------------------------
   Returns { error } on the first problem, or the cleaned submission. */
function cleanSubmission(data) {
  var category = String(data.get("category") || "");
  if (category !== "aesthetic" && category !== "practical") {
    return { error: "That request is missing its category - please reload the page and try again." };
  }
  var name = String(data.get("name") || "").trim();
  var email = String(data.get("email") || "").trim();
  var description = String(data.get("description") || "").trim();
  var notes = String(data.get("notes") || "").trim();
  if (!name || name.length > 100) {
    return { error: "Please add a name or nickname (under 100 characters)." };
  }
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return { error: "That email address doesn't look right - please check it." };
  }
  if (!description || description.length > 4000) {
    return { error: "Please describe the project (under 4000 characters)." };
  }
  if (notes.length > 2000) {
    return { error: "The notes are a bit long - please keep them under 2000 characters." };
  }
  var budget = null;
  var rawBudget = String(data.get("budget") || "").trim();
  if (rawBudget !== "") {
    var bn = Number(rawBudget);
    if (!isFinite(bn) || bn < 0 || bn > 1000000) {
      return { error: "The budget needs to be between 0 and 1,000,000." };
    }
    budget = bn;
  }

  var refs = [];
  data.getAll("references").forEach(function (f) {
    if (f && typeof f === "object" && typeof f.arrayBuffer === "function") { refs.push(f); }
  });
  if (refs.length > MAX_IMAGES) {
    return { error: "Up to " + MAX_IMAGES + " reference images, please." };
  }
  var total = 0;
  for (var i = 0; i < refs.length; i++) {
    var isImage = IMAGE_TYPES.indexOf(refs[i].type) !== -1 || IMAGE_EXT.test(refs[i].name || "");
    if (!isImage) {
      return { error: "Reference images need to be image files (" + refs[i].name + " is not one)." };
    }
    if (refs[i].size > MAX_IMAGE_BYTES) {
      return { error: refs[i].name + " is over the 5 MB per-image limit." };
    }
    total += refs[i].size;
  }
  var models = [];
  data.getAll("model").forEach(function (f) {
    if (f && typeof f === "object" && typeof f.arrayBuffer === "function") { models.push(f); }
  });
  if (models.length > 1) {
    return { error: "One 3D model file per request, please." };
  }
  var model = models[0] || null;
  if (model) {
    if (!MODEL_EXT.test(model.name || "")) {
      return { error: model.name + " is not a 3D model format we accept (STL, OBJ, STEP, 3MF, GLB ...)." };
    }
    if (model.size > MAX_MODEL_BYTES) {
      return { error: model.name + " is over the 18 MB model limit - a cloud link in the notes works too." };
    }
    total += model.size;
  }
  /* the either/or rule (owner direction): a request must carry a 3D model or
     the "Model it for me" tick - without one of them the modeling cost can't
     be quoted. The client checks it too; the client is never trusted. */
  var modelHelp = ["1", "on", "true"].indexOf(String(data.get("model_for_me") || "").toLowerCase()) !== -1;
  if (!model && !modelHelp) {
    return { error: "Please attach a 3D model or tick \"Model it for me\" so we know how to quote it." };
  }
  if (total > MAX_TOTAL_BYTES) {
    return { error: "The attachments add up to over 18 MB - a cloud link in the notes works for big files." };
  }

  return {
    submission: {
      category: category,
      name: name,
      email: email,
      description: description,
      notes: notes,
      budget: budget,
      references: refs,
      model: model,
      modelForMe: modelHelp
    }
  };
}

/* ---- the email ------------------------------------------------------- */
function buildEmail(s) {
  var side = s.category === "practical" ? "Practical" : "Aesthetic";
  var budgetLine = s.budget === null ? "not given (quote from the details)" : money(s.budget);
  var modelLine = s.model
    ? "attached: " + s.model.name + " (" + (s.model.size / 1048576).toFixed(1) + " MB)"
    : (s.modelForMe
        ? "not attached - the requester asked us to model it (add modeling services to the quote)"
        : "none attached");

  var text = [
    "New " + side + " commission request from the Fox Printing site.",
    "",
    "Name:        " + s.name,
    "Email:       " + s.email,
    "Budget:      " + budgetLine,
    "3D model:    " + modelLine,
    "",
    "Project:",
    s.description,
    "",
    s.notes ? "Notes:\n" + s.notes : "Notes: (none)",
    "",
    s.references.length
      ? "Reference images attached: " + s.references.map(function (f) { return f.name; }).join(", ")
      : "Reference images: none attached.",
    "",
    "Reply-To is set to the requester's address, so a normal reply reaches them."
  ].join("\n");

  var row = function (label, value) {
    return '<tr><td style="padding:6px 14px 6px 0;vertical-align:top;color:#6e6577;' +
      'font-weight:600;white-space:nowrap">' + escapeHtml(label) + "</td>" +
      '<td style="padding:6px 0;color:#241d2b">' + value + "</td></tr>";
  };
  var html =
    '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px">' +
    '<h2 style="margin:0 0 4px;font-size:20px;color:#241d2b">New ' + side + " commission request</h2>" +
    '<p style="margin:0 0 16px;color:#6e6577;font-size:13px">Sent from the commissions page on foxprinting.xyz</p>' +
    "<table role=\"presentation\" style=\"border-collapse:collapse;font-size:14px;line-height:1.55\">" +
    row("Name", escapeHtml(s.name)) +
    row("Email", '<a href="mailto:' + escapeHtml(s.email) + '" style="color:#ff8404">' + escapeHtml(s.email) + "</a>") +
    row("Budget", escapeHtml(budgetLine)) +
    row("3D model", escapeHtml(modelLine)) +
    row("Project", '<span style="white-space:pre-wrap">' + escapeHtml(s.description) + "</span>") +
    (s.notes ? row("Notes", '<span style="white-space:pre-wrap">' + escapeHtml(s.notes) + "</span>") : "") +
    (s.references.length
      ? row("Images", s.references.length + " attached: " +
          escapeHtml(s.references.map(function (f) { return f.name; }).join(", ")))
      : "") +
    "</table>" +
    '<p style="margin:16px 0 0;color:#6e6577;font-size:12px">Reply-To is set to the requester\'s address, ' +
    "so a normal reply reaches them.</p></div>";

  var attachments = [];
  var push = function (f) {
    return f.arrayBuffer().then(function (buf) {
      attachments.push({
        content: toBase64(buf),
        filename: (f.name || "attachment").slice(0, 120),
        type: f.type || "application/octet-stream",
        disposition: "attachment"
      });
    });
  };
  var prep = Promise.all(s.references.map(push));
  if (s.model) { prep = prep.then(function () { return push(s.model); }); }
  return prep.then(function () {
    return { text: text, html: html, attachments: attachments };
  });
}

/* ---- error mapping: platform codes -> words a visitor can act on ----- */
function friendlyError(err) {
  var code = (err && err.code) || "";
  if (code === "E_EMAIL_SENDING_NOT_READY") {
    return { status: 503, message: "Our mail relay is still warming up - please try again shortly, or email " + DIRECT_EMAIL + " directly." };
  }
  if (code === "E_RECIPIENT_PLAN_RESTRICTED" || code === "E_RECIPIENT_NOT_ALLOWED" ||
      code === "E_SENDER_DOMAIN_NOT_AVAILABLE" || code === "E_SENDER_DOMAIN_NOT_CONFIGURED") {
    return { status: 500, message: "The site's mail relay isn't fully configured yet - please email " + DIRECT_EMAIL + " directly for now." };
  }
  if (code === "E_CONTENT_TOO_LARGE") {
    return { status: 413, message: "The attachments are too large for one email - a cloud link in the notes works." };
  }
  return { status: 502, message: "The request could not be sent right now - nothing was lost. Please try again, or email " + DIRECT_EMAIL + " directly." };
}

/* ---- uptime monitor (cron) ------------------------------------------
   Owner's pick (checklist D1, option A): no third-party checker and no extra
   account - a cron trigger on this same Worker fetches the homepage on a
   schedule and mails the owner through the Email Sending binding the
   commission form already uses. The schedule lives in wrangler.jsonc
   (`triggers.crons`); the check itself is a status test plus a content
   marker, because a 200 serving the wrong body is still an outage.

   State lives in one KV key so the owner is told about transitions rather
   than every failed tick: one mail when the site goes down, one when it
   comes back, and a nudge only if it stays down for hours. If the KV binding
   is ever missing the monitor degrades to alerting on every failure - noisy,
   but never silent. */
var UPTIME_STATE_KEY = "uptime-state";
var UPTIME_REALERT_MS = 6 * 60 * 60 * 1000;   /* nudge interval while down */
var UPTIME_TIMEOUT_MS = 15000;
var UPTIME_MARKER = "Fox Printing";

/* One check: status code plus a content marker. Never throws - a failure to
   reach the site is a result, not an exception, and the caller decides what
   to do with it. */
async function checkSite(url) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { ctrl.abort(); }, UPTIME_TIMEOUT_MS);
  try {
    var res = await fetch(url, {
      signal: ctrl.signal,
      "cf": { cacheTtl: 0 },          /* always measure the edge, never our cache */
      "headers": { "User-Agent": "fox-printing-uptime/1.0" }
    });
    var body = await res.text();
    if (res.status !== 200) {
      return { ok: false, status: res.status, detail: "HTTP " + res.status };
    }
    if (body.indexOf(UPTIME_MARKER) === -1) {
      return { ok: false, status: 200, detail: "served 200 but the page marker was missing" };
    }
    return { ok: true, status: 200, detail: "" };
  } catch (err) {
    var aborted = err && (err.name === "AbortError" || err.code === 23);
    return {
      ok: false, status: 0,
      detail: aborted ? "no response within " + (UPTIME_TIMEOUT_MS / 1000) + "s"
                      : ((err && err.message) || "the request could not be made")
    };
  } finally {
    clearTimeout(timer);
  }
}

/* The alert mail: plain text plus a light HTML body, built the same way the
   commission mail is (escaped, self-contained, no site CSS needed). */
function monitorMail(heading, lines) {
  var text = [heading, ""].concat(lines).join("\n");
  var html =
    '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px">' +
    '<h2 style="margin:0 0 12px;font-size:20px;color:#241d2b">' + escapeHtml(heading) + "</h2>" +
    lines.map(function (l) {
      return '<p style="margin:0 0 8px;line-height:1.6;color:#241d2b;font-size:14px">' +
        escapeHtml(l) + "</p>";
    }).join("") +
    '<p style="margin:16px 0 0;font-size:12px;color:#6e6577">Fox Printing uptime monitor</p>' +
    "</div>";
  return { text: text, html: html };
}

function stampNow() {
  return new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export default {
  async fetch(request, env) {
    var url = new URL(request.url);
    if (url.pathname !== "/api/commission") {
      return json({ ok: false, error: "Not found" }, 404);
    }
    if (request.method !== "POST") {
      return respond(request, { ok: false, error: "Method not allowed" }, 405);
    }

    var wantsJson = (request.headers.get("X-FP-Fetch") === "1") ||
      ((request.headers.get("Accept") || "").indexOf("application/json") !== -1);

    var data;
    try {
      data = await request.formData();
    } catch (err) {
      return respond(request, { ok: false, error: "That upload could not be read - please try again." }, 400);
    }

    /* honeypot: a filled "company" field means a bot; answer as if it
       worked so it doesn't learn anything */
    if (String(data.get("company") || "").trim() !== "") {
      return wantsJson ? json({ ok: true }) : htmlPage("Request received", ["Your request is in. We'll be in touch."]);
    }

    var cleaned;
    try {
      cleaned = cleanSubmission(data);
    } catch (err) {
      cleaned = { error: (err && err.error) || "Please check the form and try again." };
    }
    if (cleaned.error) {
      return respond(request, { ok: false, error: cleaned.error }, 400);
    }
    var s = cleaned.submission;

    try {
      var email = await buildEmail(s);
      await env.EMAIL.send({
        to: env.COMMISSION_TO || DIRECT_EMAIL,
        from: { email: env.COMMISSION_FROM || "commissions@foxprinting.xyz", name: "Fox Printing" },
        replyTo: { email: s.email, name: s.name },
        subject: "Commission request (" + (s.category === "practical" ? "Practical" : "Aesthetic") + ") - " + s.name.slice(0, 60),
        html: email.html,
        text: email.text,
        attachments: email.attachments
      });
    } catch (err) {
      var mapped = friendlyError(err);
      console.error("commission send failed:", (err && err.code) || String(err));
      return respond(request, { ok: false, error: mapped.message }, mapped.status);
    }

    console.log("commission received:", s.category, "| files:",
      s.references.length + (s.model ? 1 : 0));
    return respond(request, { ok: true });
  },

  /* Cron entry point (see the monitor notes above). Runs on the schedule in
     wrangler.jsonc; a check that fails is a normal outcome here, not an
     error, so the handler never throws at Cloudflare. */
  async scheduled(controller, env) {
    var url = env.UPTIME_URL || "https://foxprinting.xyz/";
    var kv = env.UPTIME_KV || null;
    var result = await checkSite(url);
    var now = Date.now();

    var state = { down: false, since: null, lastAlert: 0 };
    if (kv) {
      try {
        var raw = await kv.get(UPTIME_STATE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            state.down = !!parsed.down;
            state.since = parsed.since || null;
            state.lastAlert = parsed.lastAlert || 0;
          }
        }
      } catch (err) {
        /* unreadable state is treated as "up": worst case an extra alert */
        console.error("uptime: state unreadable:", (err && err.message) || String(err));
      }
    }
    var wasDown = state.down;

    var mail = async function (subject, heading, lines) {
      if (!env.EMAIL) {
        console.error("uptime: no EMAIL binding - cannot alert");
        return;
      }
      var body = monitorMail(heading, lines);
      try {
        await env.EMAIL.send({
          to: env.ALERT_TO || env.COMMISSION_TO || DIRECT_EMAIL,
          from: { email: env.COMMISSION_FROM || "commissions@foxprinting.xyz", name: "Fox Printing" },
          subject: subject,
          text: body.text,
          html: body.html
        });
      } catch (err) {
        console.error("uptime: alert mail failed:", (err && err.code) || String(err));
      }
    };

    if (result.ok) {
      if (wasDown) {
        var downFor = state.since ? Math.round((now - state.since) / 60000) : null;
        await mail("foxprinting.xyz is back up",
          "The uptime check passed again.",
          ["Checked: " + url, "Recovered at: " + stampNow()].concat(
            downFor === null ? [] : ["It had been failing for about " + downFor + " minute(s)."]));
      }
      /* write only on the transition: a healthy tick otherwise costs nothing */
      if (kv && wasDown) {
        try { await kv.delete(UPTIME_STATE_KEY); } catch (err) {
          console.error("uptime: state clear failed:", (err && err.message) || String(err));
        }
      }
      return;
    }

    /* failing: alert on the first failure, then only every UPTIME_REALERT_MS */
    var firstFailure = !wasDown;
    var dueForNudge = !firstFailure && (now - state.lastAlert) >= UPTIME_REALERT_MS;
    if (!firstFailure && !dueForNudge) { return; }

    await mail("foxprinting.xyz looks DOWN",
      "The uptime check just failed.",
      ["Checked: " + url, "Checked at: " + stampNow(),
       "What happened: " + (result.detail || "unknown"),
       "Since: " + (firstFailure ? stampNow()
                                 : (state.since ? new Date(state.since).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "unknown")),
       "Visitors are not reaching the site. Cloudflare keeps serving the last good deploy, so check the Workers dashboard and recent deploys first."]);

    if (kv) {
      try {
        await kv.put(UPTIME_STATE_KEY, JSON.stringify({
          down: true,
          since: firstFailure ? now : state.since,
          lastAlert: now
        }));
      } catch (err) {
        console.error("uptime: state write failed:", (err && err.message) || String(err));
      }
    }
  }
};

/* content negotiation in one place: JSON for the page's fetch, a small
   HTML page for a no-JS native form POST */
function respond(request, body, status) {
  status = status || 200;
  var acceptsJson = (request.headers.get("X-FP-Fetch") === "1") ||
    ((request.headers.get("Accept") || "").indexOf("application/json") !== -1);
  if (acceptsJson) { return json(body, status); }
  var ok = status >= 200 && status < 300;
  return htmlPage(
    ok ? "Request received" : "We couldn't send that",
    ok ? ["Your commission request is in. We'll reply by email with a quote and next steps."]
       : [body.error || "Something went wrong.", "Nothing was lost - go back and try again, or email " + DIRECT_EMAIL + " directly."],
    status
  );
}
