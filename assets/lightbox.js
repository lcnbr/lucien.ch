// Zero-dependency uncropped DP mosaic layout and 1x-5x zooming photo viewer.
//
// Galleries with `data-layout="mosaic"` pack mixed portrait and landscape
// photos into exact rectangular bands combining full-height shots and stacked
// pairs, preserving every photo's aspect ratio with zero cropping (falling back
// to CSS columns without JS).
//
// Clicking any photo opens a native <dialog class="lightbox"> with prev/next
// buttons, keyboard shortcuts (←/→/Esc/+/-/0), cursor-centered wheel zoom,
// double-click 2.5× toggle, two-finger pinch zoom, bounds-clamped drag panning,
// touch swipe, instant thumb -> full-res swap via Image.decode(), captions,
// EXIF strip, neighbor preloading, and #p-<n> deep links.
//
// In edit mode (docked or /edit/ preview), normal clicks are left alone so the
// editor can focus the clicked photo; Alt+click or Shift+click still opens it.
(function () {
  function computeMosaic(items, width) {
    if (!items.length || width <= 0) return { boxes: [], height: 0 };
    const ratios = items.map(p => p.width / p.height);
    const compact = width < 520;
    const medium = !compact && width < 760;
    const gap = compact ? 6 : 8;
    const targetHeight = width * (compact ? 0.72 : medium ? 0.52 : 0.43);
    const maxColumns = compact ? 2 : medium ? 3 : 4;
    const minEdge = compact ? 78 : medium ? 95 : 105;

    const best = Array(items.length + 1).fill(Infinity);
    const next = Array(items.length);
    best[items.length] = 0;

    for (let start = items.length - 1; start >= 0; start--) {
      function consider(end, columns) {
        if (columns.length) {
          const sum = columns.reduce((v, c) => v + c.ratio, 0);
          const stackGaps = columns.reduce((v, c) => v + (c.indices.length - 1) * gap * c.ratio, 0);
          const height = (width - (columns.length - 1) * gap + stackGaps) / sum;
          const sizes = columns.flatMap(c => c.indices.map(index => {
            const colW = (height - (c.indices.length - 1) * gap) * c.ratio;
            return { width: colW, height: colW / ratios[index] };
          }));
          const smallest = Math.min(...sizes.map(s => Math.min(s.width, s.height)));
          const single = columns.some(c => c.indices.length === 1);
          const stacked = columns.some(c => c.indices.length === 2);
          const mixed = single && stacked;
          const balance = (height / targetHeight - 1) ** 2 * 3;
          const tooSmall = Math.max(0, minEdge / smallest - 1) ** 2 * 12;
          const lonely = end - start === 1 && items.length > 1 ? 3 : 0;
          const score = (balance + tooSmall + lonely + (mixed ? 0 : 0.35)) * (end - start) + best[end];
          if (score < best[start]) {
            best[start] = score;
            next[start] = { end, columns, height };
          }
        }
        if (columns.length === maxColumns) return;
        for (let count = 1; count <= 2 && end + count <= items.length; count++) {
          const indices = Array.from({ length: count }, (_, k) => end + k);
          const ratio = 1 / indices.reduce((s, idx) => s + 1 / ratios[idx], 0);
          consider(end + count, columns.concat({ indices, ratio }));
        }
      }
      consider(start, []);
    }

    const boxes = Array(items.length);
    let top = 0;
    for (let start = 0; start < items.length;) {
      const band = next[start];
      let left = 0;
      for (const col of band.columns) {
        const colW = (band.height - (col.indices.length - 1) * gap) * col.ratio;
        let y = top;
        for (const index of col.indices) {
          const h = colW / ratios[index];
          boxes[index] = { left, top: y, width: colW, height: h };
          y += h + gap;
        }
        left += colW + gap;
      }
      top += band.height + gap;
      start = band.end;
    }
    return { boxes, height: Math.max(0, top - gap) };
  }

  let dialog = null;
  let viewport = null;
  let viewerImage = null;
  let captionEl = null;
  let exifEl = null;
  let countEl = null;
  let prevBtn = null;
  let nextBtn = null;
  let closeBtn = null;
  let zoomInBtn = null;
  let zoomOutBtn = null;
  let zoomResetBtn = null;

  let items = [];
  let index = 0;
  let zoom = 1;
  let offset = { x: 0, y: 0 };
  let photoRatio = 1;
  let imageRequest = 0;
  let originalLoader = null;
  let originScroll = 0;
  let lastTrigger = null;
  let openFromHash = false;
  let clickBound = false;
  let keyBound = false;
  let mosaicObserver = null;
  let splitObserver = null;
  const mosaicWidths = new WeakMap();
  const splitWidths = new WeakMap();

  const pointers = new Map();
  let swipeStart = null;
  let downPoint = null;
  let didDrag = false;
  let hadMultiTouch = false;

  const isEditing = () =>
    document.documentElement.hasAttribute("data-edit-preview") ||
    document.documentElement.classList.contains("editing");

  function collectItems(scope = document) {
    return [...scope.querySelectorAll("a.photo-link[data-lightbox]")];
  }

  function layoutMosaicGallery(gallery, force = false) {
    const tiles = [...gallery.children].filter(el => el.matches && el.matches("figure.photo-tile"));
    if (!tiles.length) return;
    const width = gallery.clientWidth;
    if (!width) return;
    if (!force && mosaicWidths.get(gallery) === width) return;

    const entries = tiles.map(tile => {
      const img = tile.querySelector("img");
      const link = tile.querySelector("a.photo-link");
      let w = Number(img?.getAttribute("width") || link?.dataset.w || 0);
      let h = Number(img?.getAttribute("height") || link?.dataset.h || 0);
      if ((!w || !h) && img?.naturalWidth && img?.naturalHeight) {
        w = img.naturalWidth;
        h = img.naturalHeight;
      }
      if ((!w || !h) && img && !img.dataset.mosaicPending) {
        img.dataset.mosaicPending = "1";
        img.addEventListener("load", () => layoutMosaicGallery(gallery, true), { once: true });
      }
      return { tile, width: w > 0 ? w : 3, height: h > 0 ? h : 2 };
    });

    const plan = computeMosaic(entries, width);
    gallery.classList.add("is-mosaic");
    gallery.style.height = plan.height + "px";
    entries.forEach((entry, i) => {
      const b = plan.boxes[i];
      entry.tile.style.left = b.left + "px";
      entry.tile.style.top = b.top + "px";
      entry.tile.style.width = b.width + "px";
      entry.tile.style.height = b.height + "px";
    });
    mosaicWidths.set(gallery, width);
  }

  function initMosaics(scope = document) {
    const galleries = [...scope.querySelectorAll('.photo-gallery[data-layout="mosaic"]')];
    if (!galleries.length) return;
    if (typeof ResizeObserver !== "undefined" && !mosaicObserver) {
      mosaicObserver = new ResizeObserver(entries => {
        for (const entry of entries) layoutMosaicGallery(entry.target);
      });
    }
    for (const g of galleries) {
      layoutMosaicGallery(g, true);
      mosaicObserver?.observe(g);
    }
  }

  // Exact affine solver for nested alternating-axis slicing trees (#collage, #automosaic):
  // every node satisfies width = a * height + b, yielding zero cropping and exact gap alignment.
  function placeSplitNode(node, left, top, width, height, gap, boxes) {
    if (node.isLeaf) {
      boxes.push({ el: node.el, left, top, width, height });
      return;
    }
    if (node.axis === "h") {
      let x = left;
      for (const c of node.children) {
        const cw = Math.max(1, c.a * height + c.b);
        placeSplitNode(c, x, top, cw, height, gap, boxes);
        x += cw + gap;
      }
    } else {
      let y = top;
      for (const c of node.children) {
        const ch = Math.max(1, (width - c.b) / c.a);
        placeSplitNode(c, left, y, width, ch, gap, boxes);
        y += ch + gap;
      }
    }
  }

  function computeSplitLayout(spec, width, gap = 8) {
    function measure(n) {
      if (!n.children) return { isLeaf: true, a: n.width / n.height, b: 0 };
      const cs = n.children.map(measure);
      if (n.axis === "h") {
        return {
          isLeaf: false, axis: "h", children: cs,
          a: cs.reduce((s, c) => s + c.a, 0),
          b: cs.reduce((s, c) => s + c.b, 0) + (cs.length - 1) * gap,
        };
      }
      const S = cs.reduce((s, c) => s + 1 / c.a, 0);
      const C = cs.reduce((s, c) => s + c.b / c.a, 0) - (cs.length - 1) * gap;
      return { isLeaf: false, axis: "v", children: cs, a: 1 / S, b: C / S };
    }
    const root = measure(spec);
    const height = (width - root.b) / root.a;
    const boxes = [];
    placeSplitNode(root, 0, 0, width, height, gap, boxes);
    return { height, boxes: boxes.map(({ left, top, width: w, height: h }) => ({ left, top, width: w, height: h })) };
  }

  function captureSplitModel(el) {
    if (el.matches && el.matches("figure.photo-tile")) {
      const img = el.querySelector("img");
      const link = el.querySelector("a.photo-link");
      const w = Number(img?.getAttribute("width") || link?.dataset.w || img?.naturalWidth || 0);
      const h = Number(img?.getAttribute("height") || link?.dataset.h || img?.naturalHeight || 0);
      return { el, isLeaf: true, r: w > 0 && h > 0 ? w / h : 1.5 };
    }
    const axis = el.dataset?.axis === "v" ? "v" : "h";
    return { el, isLeaf: false, axis, children: [...el.children].map(captureSplitModel) };
  }

  function measureModel(node, gap) {
    if (node.isLeaf) return { el: node.el, isLeaf: true, a: node.r, b: 0 };
    const cs = node.children.map(c => measureModel(c, gap));
    if (node.axis === "h") {
      return {
        isLeaf: false, axis: "h", children: cs,
        a: cs.reduce((s, c) => s + c.a, 0),
        b: cs.reduce((s, c) => s + c.b, 0) + (cs.length - 1) * gap,
      };
    }
    const S = cs.reduce((s, c) => s + 1 / c.a, 0);
    const C = cs.reduce((s, c) => s + c.b / c.a, 0) - (cs.length - 1) * gap;
    return { isLeaf: false, axis: "v", children: cs, a: 1 / S, b: C / S };
  }

  function layoutSplitTreeFromModel(tree, force = false) {
    const model = tree._splitModel;
    const width = tree.clientWidth;
    if (!model || !width) return;
    if (!force && splitWidths.get(tree) === width) return;
    const gap = width < 520 ? 6 : 8;
    const measured = measureModel(model, gap);
    const height = Math.max(1, (width - measured.b) / measured.a);
    const boxes = [];
    placeSplitNode(measured, 0, 0, width, height, gap, boxes);

    tree.classList.add("is-exact");
    tree.style.height = height + "px";
    for (const b of boxes) {
      b.el.style.position = "absolute";
      b.el.style.margin = "0";
      b.el.style.left = b.left + "px";
      b.el.style.top = b.top + "px";
      b.el.style.width = b.width + "px";
      b.el.style.height = b.height + "px";
      if (b.el.parentElement !== tree) tree.append(b.el);
    }
    for (const node of [...tree.querySelectorAll(".split-node")]) {
      if (!node.children.length) node.remove();
    }
    splitWidths.set(tree, width);
  }

  function initSplitTrees(scope = document) {
    const trees = [...scope.querySelectorAll(".split-tree")];
    if (!trees.length) return;
    if (typeof ResizeObserver !== "undefined" && !splitObserver) {
      splitObserver = new ResizeObserver(entries => {
        for (const entry of entries) layoutSplitTreeFromModel(entry.target);
      });
    }
    for (const tree of trees) {
      if (!tree._splitModel) {
        const rootChild = [...tree.children].find(el => el.matches && el.matches(".split-node, figure.photo-tile"));
        if (rootChild) tree._splitModel = captureSplitModel(rootChild);
      }
      layoutSplitTreeFromModel(tree, true);
      splitObserver?.observe(tree);
    }
  }

  function initCompareSliders(scope = document) {
    for (const range of scope.querySelectorAll(".compare-range")) {
      if (range.dataset.bound) continue;
      range.dataset.bound = "1";
      const stage = range.closest(".compare-stage");
      const update = () => { if (stage) stage.style.setProperty("--pos", range.value + "%"); };
      range.addEventListener("input", update);
      update();
    }
  }

  function initFilmstrips(scope = document) {
    for (const strip of scope.querySelectorAll(".photo-filmstrip")) {
      if (strip.dataset.bound) continue;
      strip.dataset.bound = "1";
      const track = strip.querySelector(".filmstrip-track");
      if (!track) continue;
      const prev = document.createElement("button");
      prev.type = "button"; prev.className = "filmstrip-btn filmstrip-prev"; prev.setAttribute("aria-label", "Scroll left"); prev.textContent = "‹";
      const next = document.createElement("button");
      next.type = "button"; next.className = "filmstrip-btn filmstrip-next"; next.setAttribute("aria-label", "Scroll right"); next.textContent = "›";
      const step = dir => track.scrollBy({ left: dir * Math.round(track.clientWidth * 0.75), behavior: "smooth" });
      prev.addEventListener("click", e => { e.stopPropagation(); step(-1); });
      next.addEventListener("click", e => { e.stopPropagation(); step(1); });
      const sync = () => {
        const overflow = track.scrollWidth > track.clientWidth + 4;
        prev.hidden = !overflow || track.scrollLeft <= 2;
        next.hidden = !overflow || track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      };
      track.addEventListener("scroll", sync, { passive: true });
      if (typeof ResizeObserver !== "undefined") new ResizeObserver(sync).observe(track);
      strip.append(prev, next);
      sync();
    }
  }

  function captionNodesFor(link) {
    const pairItem = link.closest(".photo-pair-item");
    if (pairItem) {
      const sub = pairItem.querySelector(".photo-subcaption");
      if (sub && sub.childNodes.length && sub.textContent.trim()) return [...sub.childNodes].map(n => n.cloneNode(true));
      const figCap = pairItem.closest("figure")?.querySelector(":scope > figcaption");
      if (figCap && figCap.childNodes.length && figCap.textContent.trim()) return [...figCap.childNodes].map(n => n.cloneNode(true));
      return [];
    }
    const fig = link.closest("figure");
    const cap = fig?.querySelector(":scope > figcaption");
    return cap && cap.childNodes.length && cap.textContent.trim() ? [...cap.childNodes].map(n => n.cloneNode(true)) : [];
  }

  function preload(i) {
    if (i < 0 || i >= items.length) return;
    const href = items[i]?.getAttribute("href");
    if (!href) return;
    const pre = new Image();
    pre.decoding = "async";
    pre.src = href;
  }

  function updateHash(i) {
    if (isEditing() || location.origin === "null") return;
    try {
      const url = new URL(location.href);
      url.hash = i === null ? "" : `p-${i + 1}`;
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    } catch {}
  }

  function fittedSize() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    const ratio = photoRatio > 0 ? photoRatio : 1;
    const fittedWidth = Math.min(width, height * ratio);
    const fittedHeight = fittedWidth / ratio;
    return { width, height, fittedWidth, fittedHeight };
  }

  function paintZoom() {
    if (!viewport || !viewerImage) return;
    const { width, height, fittedWidth, fittedHeight } = fittedSize();
    const maxX = Math.max(0, (fittedWidth * zoom - width) / 2);
    const maxY = Math.max(0, (fittedHeight * zoom - height) / 2);
    offset.x = Math.max(-maxX, Math.min(maxX, offset.x));
    offset.y = Math.max(-maxY, Math.min(maxY, offset.y));
    viewerImage.style.transform = `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`;
    zoomResetBtn.textContent = Math.round(zoom * 100) + "%";
    zoomOutBtn.disabled = zoom <= 1;
    zoomInBtn.disabled = zoom >= 5;
    viewport.classList.toggle("is-zoomed", zoom > 1);
    viewport.classList.toggle("is-dragging", zoom > 1 && pointers.size > 0);
  }

  function resetZoom() {
    zoom = 1;
    offset = { x: 0, y: 0 };
    pointers.clear();
    swipeStart = null;
    downPoint = null;
    didDrag = false;
    hadMultiTouch = false;
    paintZoom();
  }

  function relativePoint(point) {
    const bounds = viewport.getBoundingClientRect();
    return { x: point.x - bounds.left - bounds.width / 2, y: point.y - bounds.top - bounds.height / 2 };
  }

  function changeZoom(value, point = { x: 0, y: 0 }, previousPoint = point) {
    const next = Math.max(1, Math.min(5, value));
    const factor = next / zoom;
    offset.x = point.x - (previousPoint.x - offset.x) * factor;
    offset.y = point.y - (previousPoint.y - offset.y) * factor;
    zoom = next;
    paintZoom();
  }

  function pinchGeometry() {
    const [first, second] = [...pointers.values()];
    return {
      center: relativePoint({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }),
      distance: Math.hypot(first.x - second.x, first.y - second.y),
    };
  }

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "lightbox";
    dialog.setAttribute("aria-label", "Photo viewer");
    dialog.innerHTML = `
      <div class="lightbox-top">
        <p class="lightbox-count" aria-live="polite"></p>
        <div class="lightbox-tools">
          <button type="button" class="lightbox-tool lightbox-zoom-out" aria-label="Zoom out">−</button>
          <button type="button" class="lightbox-tool lightbox-zoom-reset" aria-label="Reset zoom">100%</button>
          <button type="button" class="lightbox-tool lightbox-zoom-in" aria-label="Zoom in">+</button>
          <button type="button" class="lightbox-tool lightbox-close" aria-label="Close">×</button>
        </div>
      </div>
      <div class="lightbox-stage">
        <div class="lightbox-viewport">
          <img class="lightbox-img" alt="" draggable="false" decoding="async">
        </div>
        <button type="button" class="lightbox-nav lightbox-prev" aria-label="Previous photo">‹</button>
        <button type="button" class="lightbox-nav lightbox-next" aria-label="Next photo">›</button>
      </div>
      <div class="lightbox-bottom">
        <div class="lightbox-caption"></div>
        <div class="lightbox-exif"></div>
      </div>`;
    document.body.append(dialog);

    viewport = dialog.querySelector(".lightbox-viewport");
    viewerImage = dialog.querySelector(".lightbox-img");
    captionEl = dialog.querySelector(".lightbox-caption");
    exifEl = dialog.querySelector(".lightbox-exif");
    countEl = dialog.querySelector(".lightbox-count");
    prevBtn = dialog.querySelector(".lightbox-prev");
    nextBtn = dialog.querySelector(".lightbox-next");
    closeBtn = dialog.querySelector(".lightbox-close");
    zoomInBtn = dialog.querySelector(".lightbox-zoom-in");
    zoomOutBtn = dialog.querySelector(".lightbox-zoom-out");
    zoomResetBtn = dialog.querySelector(".lightbox-zoom-reset");

    closeBtn.addEventListener("click", () => close());
    prevBtn.addEventListener("click", () => show(index - 1));
    nextBtn.addEventListener("click", () => show(index + 1));
    zoomInBtn.addEventListener("click", () => changeZoom(zoom * 1.5));
    zoomOutBtn.addEventListener("click", () => changeZoom(zoom / 1.5));
    zoomResetBtn.addEventListener("click", resetZoom);

    viewport.addEventListener("wheel", e => {
      if (!dialog.open) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.clientHeight : 1;
      const delta = Math.max(-200, Math.min(200, e.deltaY * unit));
      changeZoom(zoom * Math.exp(-delta * 0.003), relativePoint({ x: e.clientX, y: e.clientY }));
    }, { passive: false });

    viewport.addEventListener("dblclick", e => {
      e.preventDefault();
      if (zoom > 1) resetZoom();
      else changeZoom(2.5, relativePoint({ x: e.clientX, y: e.clientY }));
    });

    viewport.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !dialog.open || pointers.size >= 2) return;
      e.preventDefault();
      const point = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, point);
      try { viewport.setPointerCapture(e.pointerId); } catch {}
      if (pointers.size === 1) {
        downPoint = point;
        didDrag = false;
        hadMultiTouch = false;
        swipeStart = zoom === 1 && e.pointerType !== "mouse" ? point : null;
      } else {
        hadMultiTouch = true;
        swipeStart = null;
      }
      paintZoom();
    });

    viewport.addEventListener("pointermove", e => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const before = pointers.size === 2 ? pinchGeometry() : null;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (downPoint && Math.hypot(e.clientX - downPoint.x, e.clientY - downPoint.y) > 6) {
        didDrag = true;
      }
      if (before) {
        const after = pinchGeometry();
        if (before.distance > 0) changeZoom(zoom * after.distance / before.distance, after.center, before.center);
      } else if (zoom > 1) {
        offset.x += e.clientX - prev.x;
        offset.y += e.clientY - prev.y;
        paintZoom();
      }
    });

    function endPointer(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (e.type === "pointerup" && pointers.size === 0) {
        if (swipeStart && zoom === 1) {
          const dx = e.clientX - swipeStart.x;
          const dy = e.clientY - swipeStart.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            show(index + (dx < 0 ? 1 : -1));
            swipeStart = null;
            downPoint = null;
            paintZoom();
            return;
          }
        }
        // Close on clean click in empty backdrop area around an unzoomed photo.
        if (zoom === 1 && !hadMultiTouch && !didDrag && downPoint) {
          const pt = relativePoint({ x: e.clientX, y: e.clientY });
          const { fittedWidth, fittedHeight } = fittedSize();
          if (Math.abs(pt.x) > fittedWidth / 2 + 4 || Math.abs(pt.y) > fittedHeight / 2 + 4) {
            close();
            return;
          }
        }
      }
      if (pointers.size === 0) {
        swipeStart = null;
        downPoint = null;
        didDrag = false;
        hadMultiTouch = false;
      }
      paintZoom();
    }

    viewport.addEventListener("pointerup", endPointer);
    viewport.addEventListener("pointercancel", endPointer);
    viewport.addEventListener("lostpointercapture", endPointer);

    dialog.addEventListener("cancel", e => {
      e.preventDefault();
      close();
    });
    dialog.addEventListener("close", () => {
      if (document.documentElement.classList.contains("lightbox-open")) close(false);
    });

    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => { if (dialog.open) paintZoom(); }).observe(viewport);
    }

    return dialog;
  }

  function show(nextIndex) {
    if (!items.length) return;
    index = ((nextIndex % items.length) + items.length) % items.length;
    const link = items[index];
    const thumb = link.querySelector("img");
    const request = ++imageRequest;
    if (originalLoader) originalLoader.src = "";
    originalLoader = null;

    const w = Number(link.dataset.w || thumb?.naturalWidth || thumb?.getAttribute("width") || 0);
    const h = Number(link.dataset.h || thumb?.naturalHeight || thumb?.getAttribute("height") || 0);
    photoRatio = w > 0 && h > 0 ? w / h : 1.5;

    viewerImage.src = thumb?.currentSrc || thumb?.getAttribute("src") || link.getAttribute("href") || "";
    viewerImage.alt = thumb?.getAttribute("alt") || "";

    const capNodes = captionNodesFor(link);
    captionEl.replaceChildren(...capNodes);
    captionEl.hidden = capNodes.length === 0;

    const exif = link.dataset.exif || "";
    exifEl.textContent = exif;
    exifEl.hidden = !exif;

    const multi = items.length > 1;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    countEl.textContent = `${index + 1} / ${items.length}`;

    resetZoom();

    const fullHref = link.getAttribute("href");
    if (fullHref && fullHref !== viewerImage.src) {
      const original = new Image();
      originalLoader = original;
      original.src = fullHref;
      const apply = () => {
        if (request !== imageRequest || !dialog.open) return;
        viewerImage.src = original.src;
        if (original.naturalWidth > 0 && original.naturalHeight > 0) {
          photoRatio = original.naturalWidth / original.naturalHeight;
        }
        paintZoom();
      };
      if (typeof original.decode === "function") {
        original.decode().then(apply).catch(() => {});
      } else {
        original.addEventListener("load", apply, { once: true });
      }
    }

    preload(index - 1);
    preload(index + 1);
    updateHash(index);
  }

  function open(i, trigger = null) {
    if (!items.length) return;
    lastTrigger = trigger;
    originScroll = window.scrollY;
    const dlg = ensureDialog();
    document.documentElement.classList.add("lightbox-open");
    if (!dlg.open) dlg.showModal();
    show(i);
    closeBtn.focus({ preventScroll: true });
  }

  function close(restorePosition = true) {
    imageRequest++;
    if (originalLoader) originalLoader.src = "";
    originalLoader = null;
    if (dialog && dialog.open) dialog.close();
    document.documentElement.classList.remove("lightbox-open");
    resetZoom();
    updateHash(null);
    if (restorePosition) {
      if (lastTrigger && typeof lastTrigger.focus === "function") {
        try { lastTrigger.focus({ preventScroll: true }); } catch {}
      }
      if (typeof window.scrollTo === "function") {
        try { window.scrollTo({ top: originScroll, behavior: "instant" }); } catch { window.scrollTo(0, originScroll); }
      }
    }
    lastTrigger = null;
  }

  function handleClick(e) {
    const link = e.target.closest("a.photo-link[data-lightbox]");
    if (!link) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey) return;
    if (isEditing() && !(e.altKey || e.shiftKey)) return;
    const list = collectItems(document);
    const i = list.indexOf(link);
    if (i === -1) return;
    e.preventDefault();
    items = list;
    open(i, link);
  }

  function handleKeydown(e) {
    if (!dialog || !dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (["+", "=", "-", "0", "ArrowLeft", "ArrowRight", "Escape"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "Escape") close();
      else if (e.key === "0") resetZoom();
      else if (e.key === "ArrowRight") show(index + 1);
      else if (e.key === "ArrowLeft") show(index - 1);
      else changeZoom(zoom * (e.key === "-" ? 1 / 1.5 : 1.5));
    }
  }

  function init(scope = document) {
    if (!clickBound) {
      document.addEventListener("click", handleClick);
      clickBound = true;
    }
    if (!keyBound) {
      document.addEventListener("keydown", handleKeydown);
      keyBound = true;
    }
    initMosaics(scope);
    initSplitTrees(scope);
    initCompareSliders(scope);
    initFilmstrips(scope);
    items = collectItems(scope);
    if (!openFromHash && !isEditing() && items.length) {
      const m = /^#p-(\d+)$/.exec(location.hash);
      if (m) {
        const i = Number(m[1]) - 1;
        if (i >= 0 && i < items.length) {
          openFromHash = true;
          open(i, items[i]);
        }
      }
    }
  }

  window.__lucienMosaic = computeMosaic;
  window.__lucienSplitLayout = computeSplitLayout;
  window.__lucienLayoutSplit = layoutSplitTreeFromModel;
  window.__lucienInitLightbox = init;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init(document), { once: true });
  } else {
    init(document);
  }
})();
