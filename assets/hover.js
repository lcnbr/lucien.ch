// Hover previews (MyST-style) and inline windows (Rookery-style). No dependencies.
//
// Hovering an internal link in the running text of a page shows its target in
// a card: the element with the link's #id (an equation, figure, citation,
// footnote) or the opening of the linked page. Navigation (header, footer,
// trails, lists of pages, the pager, backlinks) gets no card. The card holds
// the target page's own HTML, so MathML and SVG diagrams render as they do
// there. Garden links in notes also get a small toggle that unfolds the
// target inline.
//
// Touch screens have no hover: a tap on a link to another page just follows
// it. Only a reference to something on the same page shows the card on the
// first tap, as jumping there would lose your place; a second tap jumps.
(function () {
  const pages = new Map(); // url without hash -> Promise<Document>
  const MAX_DEPTH = 3;
  let card = null, owner = null, showTimer = 0, hideTimer = 0, lastPointer = "mouse";

  // The editor's preview is an about:srcdoc frame (origin "null"); its links
  // resolve against the site, which is the frame's base URL.
  const origin = location.origin !== "null" ? location.origin : new URL(document.baseURI).origin;
  const internal = a => {
    if (!a.href || a.target || a.hasAttribute("download") || a.closest(".hover-card")) return false;
    const u = new URL(a.href, location.href);
    if (u.origin !== origin) return false;
    if (/\.(xml|json|pdf|png|jpe?g|webp|avif|svg)$/i.test(u.pathname)) return false;
    return true;
  };
  const pageKey = u => { const x = new URL(u, location.href); x.hash = ""; return x.href; };
  const samePage = u => pageKey(u) === pageKey(location.href);
  // Links in running text: in the article, but not in its navigation (lists
  // of pages, the pager) or the reference list's links back to citations.
  const prose = a => !!a.closest("main article")
    && !a.closest("nav, .list, .pager, [role=doc-bibliography], [role=doc-endnotes], [role=doc-backlink], .window-open");
  const previewable = a => internal(a) && prose(a);

  function load(url) {
    const key = pageKey(url);
    if (samePage(url)) return Promise.resolve(document);
    if (!pages.has(key)) {
      pages.set(key, fetch(key).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(t => new DOMParser().parseFromString(t, "text/html"))
        .catch(e => { pages.delete(key); throw e; }));
    }
    return pages.get(key);
  }

  // Obsidian embeds can name a whole note, a section or a single equation.
  // Keep the source link available, including when the target cannot be read.
  async function showEmbed(marker, placeholder) {
    const link = marker.querySelector("a[href]");
    if (!link || !internal(link)) return;
    const url = new URL(link.href);
    const doc = await load(url.href);
    const article = doc?.querySelector("main article");
    if (!article) return;
    const id = decodeURIComponent(url.hash.slice(1));
    const target = id ? doc.getElementById(id) : article;
    if (!target || !article.contains(target)) return;
    const copy = document.createElement("div");
    copy.className = "window";
    if (target === article) {
      for (const child of article.children) copy.append(child.cloneNode(true));
    } else {
      copy.append(target.cloneNode(true));
      if (/^H[1-6]$/.test(target.tagName)) {
        for (let el = target.nextElementSibling; el; el = el.nextElementSibling) {
          if (/^H[1-6]$/.test(el.tagName) && el.tagName <= target.tagName) break;
          copy.append(el.cloneNode(true));
        }
      }
    }
    rebase(copy, url.href);
    // Only the original document's embeds are expanded, so cycles terminate.
    placeholder.replaceWith(copy);
  }
  const lastEmbed = new WeakMap();
  document.querySelectorAll("main article .obsidian-embed").forEach(marker => {
    const paragraph = marker.closest("p") || marker;
    const placeholder = document.createComment("embed");
    (lastEmbed.get(paragraph) || paragraph).after(placeholder);
    lastEmbed.set(paragraph, placeholder);
    showEmbed(marker, placeholder).catch(() => {});
  });

  // Rewrite relative links in borrowed HTML so they resolve from the target page.
  function rebase(node, base) {
    node.querySelectorAll("a[href], img[src]").forEach(el => {
      const attr = el.tagName === "A" ? "href" : "src", v = el.getAttribute(attr);
      if (v) el.setAttribute(attr, new URL(v, base).href);
    });
    node.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
    // Sidenotes aren't shown in previews; leaving them in would also match the
    // page's body:has(.sidenote) layout rule and shift the page sideways.
    node.querySelectorAll(".sidenote").forEach(el => el.remove());
    return node;
  }

  // What to show for a URL: the #target element, or the page's head and opening.
  async function preview(url) {
    const u = new URL(url, location.href), doc = await load(u.href), frag = document.createElement("div");
    const id = decodeURIComponent(u.hash.slice(1));
    if (id) {
      const el = doc.getElementById(id);
      if (!el) return null;
      const box = el.closest("figure, li, p, math[display=block], .diagram, h2, h3, h4") || el;
      frag.append(box.cloneNode(true));
      if (/^H[2-4]$/.test(box.tagName)) { // a section: heading plus what follows
        let n = box.nextElementSibling;
        for (let i = 0; n && i < 3 && !/^H[2-4]$/.test(n.tagName); i++, n = n.nextElementSibling) frag.append(n.cloneNode(true));
      }
    } else {
      const h1 = doc.querySelector("main h1"), meta = doc.querySelector("main .page-head .meta"), art = doc.querySelector("main article");
      if (h1) { const t = document.createElement("div"); t.className = "hover-title"; t.textContent = h1.textContent; frag.append(t); }
      if (meta) frag.append(meta.cloneNode(true));
      if (art) {
        let used = 0;
        for (const el of art.children) {
          if (used >= 3 || (used > 0 && /^H[2-4]$/.test(el.tagName))) break;
          frag.append(el.cloneNode(true)); used++;
        }
      } else if (!h1) return null;
    }
    return rebase(frag, u.href);
  }

  // ---- popover card ----------------------------------------------------------
  function place(a) {
    // The page's width without a scrollbar, so the card never reaches under one.
    const vw = document.documentElement.clientWidth;
    const r = a.getBoundingClientRect(), w = Math.min(448, vw - 16);
    card.style.width = w + "px";
    let x = r.left + window.scrollX, y = r.bottom + window.scrollY + 6;
    x = Math.max(8 + window.scrollX, Math.min(x, window.scrollX + vw - w - 8));
    card.style.left = x + "px"; card.style.top = y + "px";
    const cr = card.getBoundingClientRect(); // flip above if it would leave the screen
    if (cr.bottom > window.innerHeight - 8 && r.top > cr.height + 12) card.style.top = (r.top + window.scrollY - cr.height - 6) + "px";
  }
  function hide() { if (card) card.remove(); card = null; owner = null; }
  async function show(a) {
    if (owner === a && card) return;
    let body;
    try { body = await preview(a.href); } catch { return; }
    if (!body || !a.matches(":hover, :focus") && lastPointer !== "touch") return;
    hide();
    card = document.createElement("div");
    card.className = "hover-card"; card.setAttribute("role", "tooltip");
    card.append(body);
    card.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    card.addEventListener("mouseleave", () => { hideTimer = setTimeout(hide, 250); });
    document.body.append(card); owner = a; place(a);
  }

  document.addEventListener("pointerdown", e => { lastPointer = e.pointerType; }, true);
  document.addEventListener("mouseover", e => {
    const a = e.target.closest("a"); if (!a || !previewable(a) || lastPointer === "touch") return;
    clearTimeout(hideTimer); clearTimeout(showTimer);
    showTimer = setTimeout(() => show(a), 300);
  });
  document.addEventListener("mouseout", e => {
    const a = e.target.closest("a"); if (!a || !previewable(a)) return;
    clearTimeout(showTimer); hideTimer = setTimeout(hide, 250);
  });
  // Keyboard focus only: a click or tap that focuses a link isn't a request
  // for its preview.
  document.addEventListener("focusin", e => {
    const a = e.target.closest("a");
    if (a && previewable(a) && a.matches(":focus-visible")) show(a);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
  // Touch: a reference to something on this page previews on the first tap
  // and jumps on the second. Links to other pages are left alone.
  document.addEventListener("click", e => {
    const a = e.target.closest("a");
    if (!a || lastPointer !== "touch" || !previewable(a) || !samePage(a.href) || owner === a) return;
    e.preventDefault(); show(a);
  });
  document.addEventListener("click", e => { if (card && !e.target.closest(".hover-card, a")) hide(); });

  // ---- inline windows ----------------------------------------------------------
  function addToggles(root, depth) {
    if (depth >= MAX_DEPTH) return;
    root.querySelectorAll("a").forEach(a => {
      if (!internal(a) || a.classList.contains("window-open") || samePage(a.href) || new URL(a.href).hash || !/\/garden\//.test(new URL(a.href).pathname)) return;
      if (a.nextElementSibling && a.nextElementSibling.classList.contains("window-toggle")) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "window-toggle"; b.textContent = "+";
      b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-label", "Unfold " + a.textContent + " here");
      b.addEventListener("click", async () => {
        const block = a.closest("p, li, td, figcaption") || a.parentElement;
        const open = b.getAttribute("aria-expanded") === "true";
        if (open) { b._window && b._window.remove(); b.setAttribute("aria-expanded", "false"); b.textContent = "+"; return; }
        let body; try { body = await preview(a.href); } catch { return; }
        if (!body) return;
        const w = document.createElement("div"); w.className = "window";
        const link = document.createElement("a"); link.className = "window-open"; link.href = a.href; link.textContent = "Open note →";
        w.append(body, link); block.after(w); b._window = w;
        b.setAttribute("aria-expanded", "true"); b.textContent = "−";
        addToggles(w, depth + 1);
      });
      a.after(b);
    });
  }
  if (document.body.classList.contains("note")) document.querySelectorAll("main article").forEach(art => addToggles(art, 0));
})();
