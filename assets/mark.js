// The scroll mark: the logo (dash dot dot dash dot dot, lib/logo.typ) runs
// along the edge of the window as the page scrolls, so where it is shows how
// far you have read. It takes over from the logo in the header once that has
// scrolled up to the top edge, sets out from there to the right, turns down
// the right edge and along the bottom edge to the side of the footer. In the
// last stretch of the page, once what is above the footer has scrolled out of
// its way, it goes on under the footer logo and makes a U-turn up onto it, so
// it lands the right way round. While it is out it stands in for both logos,
// which are hidden, so the footer keeps a space for it. It is drawn as dashes
// along one SVG path, so it bends round the corners: one stroke for the
// dashes and a thicker one for the dots. Sizes and shape are set in CSS
// (--logo-u and the other --logo-* properties, .scroll-mark). Not shown to
// readers who ask for reduced motion.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "scroll-mark");
  svg.setAttribute("aria-hidden", "true");
  // The dashes and the dots twice: first wide in the page colour (a halo, so
  // the mark stays clear over text scrolling under it), then on top of that.
  const paths = ["halo dashes", "halo dots", "dashes", "dots"].map(cls => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("class", cls);
    return path;
  });
  const dashPaths = [paths[0], paths[2]], dotPaths = [paths[1], paths[3]];
  svg.append(...paths);
  document.body.append(svg);

  const root = document.documentElement;
  const head = document.querySelector(".site-header .site-title .logo");
  const foot = document.querySelector(".site-footer .logo");
  // u: the logo's unit in pixels; shape: where its parts are, in units;
  // len: the path's length; start: the scroll position at which the header
  // logo reaches the top edge and the mark sets out; knee: where on the path
  // the logo starts when the last `late` pixels of scrolling begin, which
  // take it from beside the footer onto the footer logo.
  let u = 10, shape = null, len = 0, start = 0, knee = 0, late = 0, room = 0, shown = false;

  // The logo from cap to cap, in units: dashes `dash` long and `thick`
  // thick, dots `dot` across, `gap` between them (CSS --logo-*). As strokes
  // with round caps, a dash is a dash `dash - thick` long starting `thick / 2`
  // in, and a dot a zero-length dash at its centre.
  function readShape(cs) {
    const num = (name, d) => parseFloat(cs.getPropertyValue(name)) || d;
    const dash = num("--logo-dash", 1), thick = num("--logo-thick", 0.4);
    const dot = num("--logo-dot", 0.4), gap = num("--logo-gap", 0.6);
    const dash2 = dash + 3 * gap + 2 * dot;
    return {
      length: 2 * dash + 4 * dot + 5 * gap,
      height: Math.max(thick, dot),
      // Dashes: where the first starts, and the pattern from there.
      dashAt: thick / 2,
      dashes: [Math.max(0, dash - thick), dash2 - dash + thick, Math.max(0, dash - thick)],
      // Dots: the first centre, and the pattern from there.
      dotAt: dash + gap + dot / 2,
      dots: [0, gap + dot, 0, dash + 2 * gap + dot, 0, gap + dot, 0],
    };
  }

  function layout() {
    const cs = getComputedStyle(svg);
    const box = svg.getBoundingClientRect();
    const w = box.width, h = box.height;
    u = parseFloat(cs.getPropertyValue("--u")) || 10;
    shape = readShape(cs);
    const L = shape.length * u;
    const inset = parseFloat(cs.getPropertyValue("--inset")) || 0;
    // The path runs along the middle of the logo, half its height in.
    const i = inset + shape.height / 2 * u;
    const r = Math.max(0, Math.min(parseFloat(cs.getPropertyValue("--corner")) || 0, w / 2 - i, h / 2 - i));
    const x1 = w - i, y0 = i;
    // It sets out from right above the header logo, along the top edge.
    const a = head && head.getBoundingClientRect();
    const xs = Math.max(i, Math.min(a ? a.left : 0, x1 - r - L - 0.5 * u));
    start = a ? Math.max(0, a.top + scrollY - inset) : 0;
    let d = `M${xs} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}`;
    len = x1 - r - xs + Math.PI * r / 2;
    // Then down the right edge. With a footer logo: along the bottom edge to
    // below its left end, and a U-turn up to where it is at the bottom of the
    // page, so the mark ends on it heading right, the right way round.
    // Without one: to the bottom of the window.
    const b = foot && foot.getBoundingClientRect();
    knee = late = 0;
    if (b && b.width) {
      const y1 = h - i;
      const bottom = root.scrollHeight - innerHeight;
      const yf = Math.max(y0 + 2 * r, Math.min(y1 - u, b.top + b.height / 2 + scrollY - bottom));
      const xu = Math.max(i + (y1 - yf) / 2, Math.min(b.left, x1 - r));
      const xe = Math.max(xu, b.right);
      // The U-turn runs from the bottom edge up to the footer logo, unless
      // that would make it wider than --turn (CSS) or take it over the links
      // beside the logo: then it is tighter, and the mark comes in above the
      // bottom edge.
      const prev = foot.previousElementSibling;
      const room = prev ? xu - prev.getBoundingClientRect().right - shape.height / 2 * u - 4 : Infinity;
      const turn = parseFloat(cs.getPropertyValue("--turn")) || Infinity;
      const ru = Math.max(1.2 * u, Math.min((y1 - yf) / 2, room, turn));
      const yb = Math.min(y1, yf + 2 * ru);
      d += `V${yb - r}A${r} ${r} 0 0 1 ${x1 - r} ${yb}H${xu}A${ru} ${ru} 0 0 1 ${xu} ${yf}H${xe}`;
      // Round the bottom corner and along the bottom edge until the front of
      // the logo is two units short of the footer logo's right end: in the
      // margin, if there is one.
      const corner = len + yb - y0 - 2 * r + Math.PI * r / 2;
      knee = corner + Math.max(0, x1 - r - (xe + 2 * u)) - L;
      len = corner + x1 - r - xu + Math.PI * ru + xe - xu;
      // The rest happens while the content above the footer is still above
      // the U-turn: in the last `late` pixels, as far as the bottom of the
      // main column at the bottom of the page is above the footer logo.
      const main = document.querySelector("main");
      if (main) {
        const m = main.getBoundingClientRect();
        const above = m.bottom - (parseFloat(getComputedStyle(main).paddingBottom) || 0) + scrollY - bottom;
        late = Math.max(0, yf - shape.height / 2 * u - 2 - above);
      }
    } else {
      d += `V${h - inset}`;
      len += h - inset - y0 - r;
    }
    for (const p of paths) p.setAttribute("d", d);
    // The pattern, then a gap longer than the whole path.
    const pattern = xs => xs.map(x => x * u).concat(len + 10 * u).join(" ");
    for (const p of dashPaths) p.style.strokeDasharray = pattern(shape.dashes);
    for (const p of dotPaths) p.style.strokeDasharray = pattern(shape.dots);
    room = root.scrollHeight - innerHeight - start;
    update();
  }

  function update() {
    if (!shape) return;
    // Progress counts from where the mark sets out to the bottom of the page,
    // on every page that scrolls past the header logo; on a short one it
    // covers the way quickly.
    const out = scrollY > start && room > 0;
    if (out !== shown) {
      shown = out;
      svg.classList.toggle("shown", out);
      root.classList.toggle("mark-on", out);
    }
    const q = Math.min(Math.max(0, scrollY - start), Math.max(0, room));
    // Where the logo starts along the path: on the header logo when the mark
    // sets out, and at the bottom of the page just far enough on that its
    // front is at the end of the path, on the footer logo. It reaches the
    // knee when `late` pixels are left, and covers the rest in those.
    const s1 = Math.max(0, len - shape.length * u);
    const late1 = Math.min(late, room / 2), knee1 = Math.min(Math.max(0, knee), s1);
    const s = !(room > 0) ? 0
      : late1 > 0 && q > room - late1 ? knee1 + (q - room + late1) / late1 * (s1 - knee1)
      : late1 > 0 ? q / (room - late1) * knee1
      : q / room * s1;
    for (const p of dashPaths) p.style.strokeDashoffset = -(s + shape.dashAt * u);
    for (const p of dotPaths) p.style.strokeDashoffset = -(s + shape.dotAt * u);
  }

  // At most one redraw a frame; a layout includes an update.
  let pending = null;
  const schedule = fn => {
    if (pending === layout || pending === fn) return;
    if (!pending) requestAnimationFrame(() => { const f = pending; pending = null; f(); });
    pending = fn;
  };
  addEventListener("scroll", () => schedule(update), { passive: true });
  // Redraw the path when the window changes size, and when the page does:
  // it gets longer (images load, a note unfolds) or narrower (the editor
  // docks beside it and the logos move).
  const relayout = () => schedule(layout);
  new ResizeObserver(relayout).observe(svg);
  new ResizeObserver(relayout).observe(document.body);
})();
