// Live CI / deploy status: compares the commit baked into this page against
// GitHub Actions for the same branch, tinting the logo's 4th dot and updating
// the clickable commit hash in the footer. Polls only while CI is running.
(function () {
  if (!/^https?:$/.test(location.protocol)) return;
  const hashEl = document.querySelector(".site-footer .ci-hash[data-sha]");
  if (!hashEl) return;

  const servedSha = hashEl.dataset.sha;
  const branch = hashEl.dataset.branch || "main";
  const repo = hashEl.dataset.repo;
  if (!servedSha || !repo) return;

  const shortOf = sha => (sha || "").slice(0, 7);
  const servedShort = shortOf(servedSha);
  const commitUrl = sha => `https://github.com/${repo}/commit/${sha}`;
  const dotEl = document.querySelector(".site-header .ci-dot-link");
  const tipEl = dotEl && dotEl.querySelector(".ci-tip");
  const root = document.documentElement;
  const CACHE_KEY = `ci.status.${repo}.${branch}`;
  const CACHE_MS = 25000;
  const POLL_MS = 12000;
  const ACTIVE = new Set(["queued", "in_progress", "waiting", "pending", "requested"]);

  let state = "";
  let pollTimer = 0;

  function apply(next, { text, tip, href, reload = false }) {
    state = next;
    if (next) root.dataset.ci = next;
    else delete root.dataset.ci;

    hashEl.textContent = text;
    hashEl.title = tip;
    hashEl.href = href;
    if (reload) {
      hashEl.removeAttribute("target");
      hashEl.removeAttribute("rel");
    } else {
      hashEl.target = "_blank";
      hashEl.rel = "noopener";
    }

    if (dotEl) {
      dotEl.href = href;
      dotEl.setAttribute("aria-label", tip);
      if (tipEl) tipEl.textContent = tip;
      if (reload) {
        dotEl.removeAttribute("target");
        dotEl.removeAttribute("rel");
      } else {
        dotEl.target = "_blank";
        dotEl.rel = "noopener";
      }
    }
  }

  function handleClick(e) {
    if (state === "new") {
      e.preventDefault();
      try { sessionStorage.removeItem(CACHE_KEY); } catch {}
      location.reload();
    }
  }
  hashEl.addEventListener("click", handleClick);
  if (dotEl) dotEl.addEventListener("click", handleClick);

  function schedulePoll(ms = POLL_MS) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(() => {
      if (!document.hidden) check(true);
    }, ms);
  }

  function pickRun(runs) {
    if (!Array.isArray(runs) || !runs.length) return null;
    const active = runs.find(r => ACTIVE.has(r.status));
    if (active) return active;
    return runs.find(r => r.conclusion !== "cancelled" && r.conclusion !== "skipped") || runs[0];
  }

  function updateFromRun(run) {
    if (!run) return;
    const runSha = run.head_sha || "";
    const runShort = shortOf(runSha) || servedShort;
    const runUrl = run.html_url || `https://github.com/${repo}/actions`;

    if (ACTIVE.has(run.status)) {
      apply("run", {
        text: `building ${runShort}…`,
        tip: `CI building ${runShort}… (click for run)`,
        href: runUrl,
      });
      schedulePoll();
      return;
    }

    if (run.conclusion === "success") {
      if (runSha && runSha !== servedSha) {
        apply("new", {
          text: `${runShort} · reload`,
          tip: `New version ${runShort} live — click to reload`,
          href: location.href,
          reload: true,
        });
      } else {
        apply("ok", {
          text: servedShort,
          tip: `Up to date · ${servedShort} (click for commit)`,
          href: commitUrl(servedSha),
        });
      }
      return;
    }

    if (run.conclusion && run.conclusion !== "cancelled" && run.conclusion !== "skipped") {
      apply("fail", {
        text: `${runShort} · failed`,
        tip: `CI failed for ${runShort} (click for logs)`,
        href: runUrl,
      });
    }
  }

  async function check(bypassCache = false) {
    if (!bypassCache) {
      try {
        const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
        if (cached && Date.now() - cached.at < CACHE_MS) {
          updateFromRun(cached.run);
          return;
        }
      } catch {}
    }

    try {
      const url = `https://api.github.com/repos/${repo}/actions/runs?branch=${encodeURIComponent(branch)}&per_page=5`;
      const r = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) return;
      const data = await r.json();
      const run = pickRun(data.workflow_runs);
      if (!run) return;
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), run })); } catch {}
      updateFromRun(run);
    } catch { /* Offline or rate-limited: keep static commit link quietly. */ }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state === "run") check(true);
  });

  // Immediately track CI after a save or delete in the docked browser editor.
  window.addEventListener("message", e => {
    const m = e.data;
    if (!m || m.source !== "lucien-edit" || m.type !== "committed") return;
    try { sessionStorage.removeItem(CACHE_KEY); } catch {}
    const sha = shortOf(m.sha);
    apply("run", {
      text: sha ? `building ${sha}…` : "building…",
      tip: sha ? `CI queued for ${sha}… (click for Actions)` : "CI queued…",
      href: `https://github.com/${repo}/actions`,
    });
    schedulePoll(4000);
  });

  check(false);
})();
