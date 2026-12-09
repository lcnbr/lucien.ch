// Linnest lays out the garden at build time. Both views use those positions,
// with ordinary HTML links over an SVG edge layer.
(() => {
  const root = new URL("../", document.currentScript.src);
  let dataPromise = null;
  function loadData() {
    if (!dataPromise) {
      dataPromise = fetch(new URL("garden/graph.json", root))
        .then(response => {
          if (!response.ok) throw new Error(response.statusText);
          return response.json();
        })
        .catch(error => {
          dataPromise = null;
          console.warn("Could not load garden graph", error);
          return null;
        });
    }
    return dataPromise;
  }
  function drawAll(scope = document) {
    const targets = [...scope.querySelectorAll(".garden-graph, .local-graph")]
      .filter(el => !el.querySelector(".graph-plot"));
    if (!targets.length) return;
    loadData().then(data => {
      if (!data) return;
      targets.forEach(el => { if (el.isConnected && !el.querySelector(".graph-plot")) draw(el, data); });
    });
  }
  window.__lucienDrawGraphs = drawAll;
  drawAll(document);

  function draw(el, { nodes, links }) {
    if (!nodes.length || nodes.some(n => !Number.isFinite(n.x) || !Number.isFinite(n.y))) return;
    const neighbors = new Map(nodes.map(n => [n.id, new Set()]));
    for (const { source, target } of links) {
      if (source === target) continue;
      neighbors.get(source).add(target);
      neighbors.get(target).add(source);
    }
    const local = el.dataset.slug;
    if (local && !neighbors.get(local)?.size) return;
    const plot = document.createElement("nav");
    plot.className = "graph-plot";
    plot.setAttribute("aria-label", local ? "Linked pages" : "Garden graph");
    let focus = local;
    if (!local) {
      const controls = document.createElement("div");
      controls.className = "graph-controls";
      const label = document.createElement("label");
      label.className = "graph-filter";
      label.append("Connections");
      const select = document.createElement("select");
      select.add(new Option("All pages", ""));
      for (const n of [...nodes].sort((a, b) => a.title.localeCompare(b.title))) {
        select.add(new Option(n.title, n.id));
      }
      const edit = document.createElement("a");
      edit.textContent = "Edit";
      edit.hidden = true;
      select.addEventListener("change", () => {
        focus = select.value;
        const selected = nodes.find(n => n.id === focus);
        edit.hidden = !selected?.source;
        if (selected?.source) {
          edit.href = new URL("edit/#" + selected.source, root);
          edit.setAttribute("aria-label", "Edit " + selected.title);
        }
        render();
      });
      label.append(select);
      controls.append(label, edit);
      el.append(controls);
    }
    el.append(plot);
    const svgNS = "http://www.w3.org/2000/svg";
    let position;
    function render() {
      const shown = nodes.filter(n => !focus || n.id === focus || neighbors.get(focus).has(n.id));
      const edges = document.createElementNS(svgNS, "svg");
      edges.setAttribute("aria-hidden", "true");
      plot.replaceChildren(edges);
      const markers = new Map();
      for (const n of shown) {
        const link = document.createElement("a");
        link.className = "graph-node";
        link.href = new URL(n.url.replace(/^\//, ""), root);
        link.setAttribute("aria-label", n.title);
        link.title = n.title;
        link.dataset.kind = n.kind;
        if (n.id === local) link.setAttribute("aria-current", "page");
        if (n.id === focus) link.classList.add("graph-center");
        const label = document.createElement("span");
        label.className = "graph-label";
        label.textContent = n.title;
        link.append(label);
        plot.append(link);
        markers.set(n.id, { n, link, label });
      }
      const lines = [];
      for (const [id, a] of markers) {
        for (const other of neighbors.get(id)) {
          // The neighbor map is symmetric. Draw each visible pair once.
          if (id >= other || !markers.has(other)) continue;
          const line = document.createElementNS(svgNS, "line");
          edges.append(line);
          lines.push({ line, a, b: markers.get(other) });
        }
      }
      function highlight(node) {
        for (const { line, a, b } of lines) {
          line.classList.toggle("graph-incident", node === a || node === b);
        }
      }
      let focused = null;
      for (const marker of markers.values()) {
        const { link } = marker;
        link.addEventListener("pointerenter", () => highlight(marker));
        link.addEventListener("pointerleave", () => highlight(focused));
        link.addEventListener("focus", () => { focused = marker; highlight(marker); });
        link.addEventListener("blur", () => { focused = null; highlight(null); });
      }

      const xs = shown.map(n => n.x), ys = shown.map(n => n.y);
      const left = Math.min(...xs), top = Math.min(...ys);
      const dx = Math.max(...xs) - left, dy = Math.max(...ys) - top;
      // Place labels for the focus and highly connected pages first.
      const priority = [...markers.values()].sort((a, b) =>
        Number(b.n.id === focus) - Number(a.n.id === focus) ||
        neighbors.get(b.n.id).size - neighbors.get(a.n.id).size);
      position = () => {
        const w = plot.clientWidth, h = plot.clientHeight;
        if (!w || !h) return;
        const sx = dx ? (w - 48) / dx : Infinity;
        const sy = dy ? (h - 48) / dy : Infinity;
        const scale = Math.min(sx, sy);
        const sizes = priority.map(m => [m.label.offsetWidth, m.label.offsetHeight]);
        for (const m of markers.values()) {
          m.x = dx ? w / 2 + (m.n.x - left - dx / 2) * scale : w / 2;
          m.y = dy ? h / 2 + (m.n.y - top - dy / 2) * scale : h / 2;
          m.link.style.left = m.x + "px";
          m.link.style.top = m.y + "px";
        }
        for (const { line, a, b } of lines) {
          line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
          line.setAttribute("x2", b.x); line.setAttribute("y2", b.y);
        }
        const occupied = [...markers.values()].map(({ x, y }) => [x - 7, y - 7, x + 7, y + 7]);
        for (const [i, { link, label, x, y }] of priority.entries()) {
          const [lw, lh] = sizes[i];
          const candidates = [
            [x + 10, y - lh / 2], [x - lw - 10, y - lh / 2],
            [x - lw / 2, y + 9], [x - lw / 2, y - lh - 9],
          ];
          const fits = ([l, t]) => l >= 2 && t >= 2 && l + lw <= w - 2 && t + lh <= h - 2 &&
            occupied.every(([x0, y0, x1, y1]) => l + lw < x0 || t + lh < y0 || l > x1 || t > y1);
          const free = candidates.find(fits);
          const [l, t] = free ?? [Math.min(w - lw - 2, Math.max(2, x - lw / 2)), y + 9];
          label.style.left = (12 + l - x) + "px";
          label.style.top = (12 + t - y) + "px";
          link.classList.toggle("graph-crowded", !free);
          if (free) occupied.push([l - 2, t - 1, l + lw + 2, t + lh + 1]);
        }
      };
      position();
    }
    render();
    new ResizeObserver(() => position()).observe(plot);
    document.fonts.ready.then(() => position());
  }
})();
