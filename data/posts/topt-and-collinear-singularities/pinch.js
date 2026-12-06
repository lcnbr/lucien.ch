(() => {
  const NS = "http://www.w3.org/2000/svg";
  const fmt = (v, d = 2) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d).replace("-", "−");
  const isLmb = () => Boolean(document.querySelector('input[data-rep="lmb"]:checked'));

  function el(parent, tag, attrs = {}, text) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function arrow(parent, x1, y1, x2, y2, cls, head = 6) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1.5) return;
    const ux = dx / len, uy = dy / len;
    const bx = x2 - ux * head, by = y2 - uy * head;
    el(parent, "line", { x1: x1.toFixed(2), y1: y1.toFixed(2), x2: bx.toFixed(2), y2: by.toFixed(2), class: cls });
    const px = -uy * (head * 0.55), py = ux * (head * 0.55);
    const pts = [
      `${x2.toFixed(2)},${y2.toFixed(2)}`,
      `${(bx + px).toFixed(2)},${(by + py).toFixed(2)}`,
      `${(bx - px).toFixed(2)},${(by - py).toFixed(2)}`,
    ].join(" ");
    el(parent, "polygon", { points: pts, class: cls + "-head" });
  }

  // Complex arithmetic helpers
  const cMul = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
  const cSub = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
  const cDiv = (a, b) => {
    const d = b.re * b.re + b.im * b.im;
    return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
  };
  const cSqrt = (z) => {
    const r = Math.hypot(z.re, z.im);
    const re = Math.sqrt(Math.max(0, (r + z.re) / 2));
    const im = Math.sqrt(Math.max(0, (r - z.re) / 2)) * (z.im < 0 ? -1 : 1);
    return { re, im };
  };

  function setupK0(root) {
    const ktIn = root.querySelector("[data-k0-kt]");
    const kpIn = root.querySelector("[data-k0-kp]");
    const ktOut = root.querySelector("[data-k0-kt-out]");
    const kpOut = root.querySelector("[data-k0-kp-out]");
    const svg = root.querySelector("[data-k0-svg]");
    const status = root.querySelector("[data-k0-status]");
    if (!ktIn || !kpIn || !svg) return null;

    const sx = (r) => 36 + ((r + 1.65) / 4.3) * 532;
    const y0 = 114;
    const dy = 24;

    function draw() {
      const kt = Number(ktIn.value);
      const kp = Number(kpIn.value);
      const lmb = isLmb();
      ktOut.textContent = kt.toFixed(2);
      kpOut.textContent = fmt(kp, 2);

      const e4 = Math.hypot(kp, kt);
      const e1 = Math.hypot(1 - kp, kt);
      const gap = 1 - e1 - e4;
      const inSegment = kp > 0.005 && kp < 0.995;
      const pinched = inSegment && kt < 0.015;
      const sameBelow = kp >= 0.995;
      const sameAbove = kp <= 0.005;

      svg.replaceChildren();

      // Subtle shaded region 0 < Re(k0) < P0 where opposite-side pinch is possible
      el(svg, "rect", {
        x: sx(0).toFixed(2),
        y: 34,
        width: (sx(1) - sx(0)).toFixed(2),
        height: 158,
        class: "pinch-zone",
      });

      // Axes
      el(svg, "line", { x1: 24, y1: y0, x2: 582, y2: y0, class: "pinch-axis" });
      el(svg, "line", { x1: sx(0).toFixed(2), y1: 26, x2: sx(0).toFixed(2), y2: 198, class: "pinch-axis" });
      el(svg, "text", { x: 582, y: y0 - 7, class: "pinch-axis-label", "text-anchor": "end" }, "Re k⁰ / P⁰");
      el(svg, "text", { x: sx(0) + 6, y: 34, class: "pinch-axis-label", "text-anchor": "start" }, "Im k⁰");

      for (const tick of [-1, 0, 1, 2]) {
        const tx = sx(tick);
        el(svg, "line", { x1: tx.toFixed(2), y1: y0 - 4, x2: tx.toFixed(2), y2: y0 + 4, class: "pinch-axis" });
        const txt = tick === 1 ? "1" : tick === -1 ? "−1" : String(tick);
        el(svg, "text", { x: tx.toFixed(2), y: y0 + 18, class: "pinch-tick", "text-anchor": "middle" }, txt);
      }

      // Contour path: straight on the real axis when opposite-side, arched around same-side poles
      const pts = [];
      let bumpX = null, bumpDir = 0;
      if (sameBelow) {
        bumpX = sx((e4 + (1 + e1)) / 2);
        bumpDir = -1; // arch upward (above both lower poles)
      } else if (sameAbove) {
        bumpX = sx((-e4 + (1 - e1)) / 2);
        bumpDir = 1; // arch downward (below both upper poles)
      }
      for (let i = 0; i <= 120; i++) {
        const x = 28 + (548 * i) / 120;
        let y = y0;
        if (bumpX !== null) {
          const u = (x - bumpX) / 46;
          y = y0 + bumpDir * 32 * Math.exp(-u * u);
        }
        pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
      }
      el(svg, "polyline", {
        points: pts.join(" "),
        class: pinched ? "pinch-contour pinched" : "pinch-contour",
      });
      // Contour direction chevron
      arrow(svg, 56, y0, 74, y0, pinched ? "pinch-contour-arrow pinched" : "pinch-contour-arrow", 6);

      // Gap bracket between 1 - E1 and E4 when in segment
      if (inSegment) {
        const xa = sx(1 - e1), xb = sx(e4);
        if (xb - xa > 3) {
          el(svg, "line", {
            x1: xa.toFixed(2), y1: y0, x2: xb.toFixed(2), y2: y0,
            class: "pinch-gap-bar",
          });
        }
        if (pinched) {
          const px = sx(kp);
          el(svg, "circle", { cx: px.toFixed(2), cy: y0, r: 12, class: "pinch-ring" });
          arrow(svg, px, y0 - 20, px, y0 - 5, "pinch-squeeze", 5);
          arrow(svg, px, y0 + 20, px, y0 + 5, "pinch-squeeze", 5);
        }
      }

      const poles = [
        {
          id: "g-", re: -e4, side: 1, cls: "pole-gluon muted",
          label: lmb ? "−|𝐤| + i0" : "−E₄ + i0",
        },
        {
          id: "q+", re: 1 - e1, side: 1, cls: "pole-quark",
          label: lmb ? "P⁰ − |𝐏−𝐤| + i0" : "P⁰ − E₁ + i0",
        },
        {
          id: "g+", re: e4, side: -1, cls: "pole-gluon",
          label: lmb ? "+|𝐤| − i0" : "+E₄ − i0",
        },
        {
          id: "q-", re: 1 + e1, side: -1, cls: "pole-quark muted",
          label: lmb ? "P⁰ + |𝐏−𝐤| − i0" : "P⁰ + E₁ − i0",
        },
      ];

      // Draw vertical drop-lines and pole dots
      poles.forEach((p) => {
        p.x = sx(p.re);
        p.y = y0 - p.side * dy;
        el(svg, "line", {
          x1: p.x.toFixed(2), y1: y0, x2: p.x.toFixed(2), y2: p.y.toFixed(2),
          class: "pinch-stem",
        });
        el(svg, "circle", {
          cx: p.x.toFixed(2), cy: p.y.toFixed(2), r: p.cls.includes("muted") ? 4.3 : 5.3,
          class: p.cls,
        });
      });

      // Place upper and lower pole labels without overlap
      for (const side of [1, -1]) {
        const pair = poles.filter((p) => p.side === side).sort((a, b) => a.x - b.x);
        const minGap = lmb ? 116 : 86;
        let lx0 = pair[0].x, lx1 = pair[1].x;
        if (lx1 - lx0 < minGap) {
          const mid = (lx0 + lx1) / 2;
          lx0 = mid - minGap / 2;
          lx1 = mid + minGap / 2;
        }
        lx0 = Math.max(54, Math.min(546 - minGap, lx0));
        lx1 = Math.max(lx0 + minGap, Math.min(546, lx1));
        const ly = side === 1 ? 60 : 182;
        pair.forEach((p, idx) => {
          const lx = idx === 0 ? lx0 : lx1;
          if (Math.abs(lx - p.x) > 8) {
            el(svg, "line", {
              x1: p.x.toFixed(2), y1: (p.y - side * 7).toFixed(2),
              x2: lx.toFixed(2), y2: (ly + side * 7).toFixed(2),
              class: "pinch-leader",
            });
          }
          el(svg, "text", {
            x: lx.toFixed(2),
            y: ly,
            class: "pinch-pole-label " + p.cls,
            "text-anchor": "middle",
          }, p.label);
        });
      }

      // Status readout
      const gapSym = lmb ? "P⁰ − |𝐏−𝐤| − |𝐤|" : "P⁰ − E₁ − E₄";
      const gapStr = `${gapSym} = ${fmt(gap, 3)} P⁰`;
      let badge, note;
      if (pinched) {
        badge = "Pinched in k⁰";
        note = `${gapStr}. Opposite-side poles collide at k⁰ = ${fmt(kp, 2)} P⁰ and trap the real contour.`;
      } else if (inSegment) {
        badge = "Opposite-side poles";
        note = `${gapStr}. Slide k⊥ → 0 to close the gap and pinch the contour at k⁰ = ${fmt(kp, 2)} P⁰.`;
      } else if (sameBelow) {
        const sep = Math.abs(e4 - (1 + e1));
        badge = "Same-side (not a pinch)";
        note = `Both lower poles sit below the axis (separation ${fmt(sep, 3)} P⁰); the contour bends above them, while ${gapStr} < 0.`;
      } else {
        const sep = Math.abs(-e4 - (1 - e1));
        badge = "Same-side (not a pinch)";
        note = `Both upper poles sit above the axis (separation ${fmt(sep, 3)} P⁰); the contour bends below them, while ${gapStr} < 0.`;
      }
      status.replaceChildren();
      const bEl = document.createElement("strong");
      bEl.className = pinched ? "pinch-badge is-pinch" : "pinch-badge";
      bEl.textContent = badge;
      status.append(bEl, document.createTextNode(" · " + note));
    }

    ktIn.addEventListener("input", draw);
    kpIn.addEventListener("input", draw);
    root.querySelectorAll(".topt-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.kt !== undefined) ktIn.value = btn.dataset.kt;
        if (btn.dataset.kp !== undefined) kpIn.value = btn.dataset.kp;
        draw();
      });
    });
    draw();
    return draw;
  }

  function setupKt(root) {
    const einIn = root.querySelector("[data-kt-ein]");
    const kpIn = root.querySelector("[data-kt-kp]");
    const einOut = root.querySelector("[data-kt-ein-out]");
    const kpOut = root.querySelector("[data-kt-kp-out]");
    const spaceSvg = root.querySelector("[data-kt-space]");
    const cplxSvg = root.querySelector("[data-kt-complex]");
    const status = root.querySelector("[data-kt-status]");
    if (!einIn || !kpIn || !spaceSvg || !cplxSvg) return null;

    // Spatial panel coordinate transform (isotropic)
    const scaleS = 148, sx0 = 76, sy0 = 114;
    const spX = (u) => sx0 + u * scaleS;
    const spY = (v) => sy0 - v * scaleS;

    // Complex k_perp coordinate transform (isotropic)
    const scaleC = 178, cx0 = 150, cy0 = 114;
    const cpX = (re) => cx0 + re * scaleC;
    const cpY = (im) => cy0 - im * scaleC;

    function draw() {
      const ein = Number(einIn.value);
      const kp = Number(kpIn.value);
      const lmb = isLmb();
      einOut.textContent = ein.toFixed(2);
      kpOut.textContent = kp.toFixed(2);

      const collinear = ein <= 1.0001;
      const ktStar = collinear
        ? 0
        : Math.sqrt(Math.max(0, (ein * ein - 1) * (ein * ein - (2 * kp - 1) * (2 * kp - 1)))) / (2 * ein);

      const e4 = Math.hypot(kp, ktStar);
      const e2 = Math.hypot(1 - kp, ktStar);
      const gx = kp / e4 - (1 - kp) / e2;
      const gy = ktStar * (1 / e4 + 1 / e2);
      const gmag = Math.hypot(gx, gy);

      // --- Left SVG: spatial (k_parallel, k_perp) ---
      spaceSvg.replaceChildren();
      el(spaceSvg, "line", { x1: 18, y1: sy0, x2: 284, y2: sy0, class: "pinch-axis" });
      el(spaceSvg, "line", { x1: spX(0), y1: 18, x2: spX(0), y2: 208, class: "pinch-axis" });
      el(spaceSvg, "text", { x: 284, y: sy0 - 7, class: "pinch-axis-label", "text-anchor": "end" }, "k∥");
      el(spaceSvg, "text", { x: spX(0) + 6, y: 24, class: "pinch-axis-label", "text-anchor": "start" }, "k⊥");

      // Slice line at k_parallel
      const sliceX = spX(kp);
      el(spaceSvg, "line", {
        x1: sliceX.toFixed(2), y1: 24, x2: sliceX.toFixed(2), y2: 204,
        class: "pinch-slice",
      });

      // Threshold ellipse or collapsed collinear segment
      if (collinear) {
        el(spaceSvg, "line", {
          x1: spX(0).toFixed(2), y1: sy0, x2: spX(1).toFixed(2), y2: sy0,
          class: "pinch-segment",
        });
      } else {
        const rx = (ein / 2) * scaleS;
        const ry = 0.5 * Math.sqrt(ein * ein - 1) * scaleS;
        el(spaceSvg, "ellipse", {
          cx: spX(0.5).toFixed(2), cy: sy0,
          rx: rx.toFixed(2), ry: ry.toFixed(2),
          class: "pinch-ellipse",
        });
      }

      // Foci: 0 and P+q (or Q3)
      el(spaceSvg, "circle", { cx: spX(0), cy: sy0, r: 3.3, class: "pinch-focus" });
      el(spaceSvg, "circle", { cx: spX(1), cy: sy0, r: 3.3, class: "pinch-focus" });
      el(spaceSvg, "text", { x: spX(0) - 7, y: sy0 + 15, class: "pinch-tick", "text-anchor": "end" }, "0");
      el(spaceSvg, "text", {
        x: spX(1) + 5, y: sy0 + 15, class: "pinch-tick", "text-anchor": "start",
      }, lmb ? "𝐏+𝐪" : "Q₃");

      // Intersections + outward gradient arrows
      if (collinear) {
        el(spaceSvg, "circle", { cx: sliceX.toFixed(2), cy: sy0, r: 9, class: "pinch-ring" });
        el(spaceSvg, "circle", { cx: sliceX.toFixed(2), cy: sy0, r: 4.5, class: "pole-quark" });
        el(spaceSvg, "text", {
          x: spX(0.5), y: sy0 - 16, class: "pinch-pole-label pole-quark", "text-anchor": "middle",
        }, "∇(E₂+E₄) = 0".replace("E₂+E₄", lmb ? "|𝐏+𝐪−𝐤|+|𝐤|" : "E₂+E₄"));
      } else {
        const yTop = spY(ktStar), yBot = spY(-ktStar);
        const arrowScale = 28;
        arrow(spaceSvg, sliceX, yTop, sliceX + gx * arrowScale, yTop - gy * arrowScale, "pinch-grad", 5.5);
        arrow(spaceSvg, sliceX, yBot, sliceX + gx * arrowScale, yBot + gy * arrowScale, "pinch-grad", 5.5);
        el(spaceSvg, "circle", { cx: sliceX.toFixed(2), cy: yTop.toFixed(2), r: 4.6, class: "pole-gluon" });
        el(spaceSvg, "circle", { cx: sliceX.toFixed(2), cy: yBot.toFixed(2), r: 4.6, class: "pole-quark" });
        el(spaceSvg, "text", {
          x: Math.min(258, sliceX + gx * arrowScale + 6),
          y: Math.max(24, yTop - gy * arrowScale - 4),
          class: "pinch-grad-label",
          "text-anchor": "start",
        }, "∇");
      }

      // --- Right SVG: complex k_perp plane ---
      cplxSvg.replaceChildren();
      el(cplxSvg, "line", { x1: 18, y1: cy0, x2: 284, y2: cy0, class: "pinch-axis" });
      el(cplxSvg, "line", { x1: cx0, y1: 18, x2: cx0, y2: 208, class: "pinch-axis" });
      el(cplxSvg, "text", { x: 284, y: cy0 - 7, class: "pinch-axis-label", "text-anchor": "end" }, "Re k⊥");
      el(cplxSvg, "text", { x: cx0 + 6, y: 24, class: "pinch-axis-label", "text-anchor": "start" }, "Im k⊥");

      // Exact complex poles of E_in + i*eta - E_a - E_b = 0
      const eta = 0.026;
      const E = { re: ein, im: eta };
      const E2 = cMul(E, E);
      const a = 2 * kp - 1;
      const num = cMul(cSub(E2, { re: 1, im: 0 }), cSub(E2, { re: a * a, im: 0 }));
      const kt2 = cDiv(num, { re: 4 * E2.re, im: 4 * E2.im });
      const rPos = cSqrt(kt2); // Q1: Re > 0, Im > 0
      const rNeg = { re: -rPos.re, im: -rPos.im }; // Q3: Re < 0, Im < 0

      // Deformed S-curve contour passing below Q1 pole and above Q3 pole
      const sigma = Math.max(0.24, ktStar * 1.05);
      const amp = collinear ? 0.16 : 0.44;
      const cPts = [];
      for (let i = 0; i <= 100; i++) {
        const t = -0.66 + (1.32 * i) / 100;
        const im = -amp * t * Math.exp(-(t * t) / (2 * sigma * sigma));
        cPts.push(`${cpX(t).toFixed(2)},${cpY(im).toFixed(2)}`);
      }
      el(cplxSvg, "polyline", {
        points: cPts.join(" "),
        class: collinear ? "pinch-contour pinched" : "pinch-contour",
      });
      // Contour direction arrow on left side
      arrow(cplxSvg, cpX(-0.62), cy0 + 2, cpX(-0.50), cpY(amp * 0.5 * Math.exp(-0.25 / (2 * sigma * sigma))), collinear ? "pinch-contour-arrow pinched" : "pinch-contour-arrow", 5.5);

      const xPos = cpX(rPos.re), yPos = cpY(rPos.im);
      const xNeg = cpX(rNeg.re), yNeg = cpY(rNeg.im);

      if (collinear) {
        el(cplxSvg, "circle", { cx: cx0, cy: cy0, r: 14, class: "pinch-ring" });
        arrow(cplxSvg, xPos, yPos, cx0 + 4, cy0 - 4, "pinch-squeeze", 4.5);
        arrow(cplxSvg, xNeg, yNeg, cx0 - 4, cy0 + 4, "pinch-squeeze", 4.5);
      }

      el(cplxSvg, "circle", { cx: xPos.toFixed(2), cy: yPos.toFixed(2), r: 5, class: "pole-gluon" });
      el(cplxSvg, "circle", { cx: xNeg.toFixed(2), cy: yNeg.toFixed(2), r: 5, class: "pole-quark" });

      el(cplxSvg, "text", {
        x: Math.min(266, xPos + 9).toFixed(2),
        y: Math.max(28, yPos - 9).toFixed(2),
        class: "pinch-pole-label pole-gluon",
        "text-anchor": xPos > 215 ? "end" : "start",
      }, collinear ? "+(1+i)√0" : "+k⊥* + i0");

      el(cplxSvg, "text", {
        x: Math.max(34, xNeg - 9).toFixed(2),
        y: Math.min(204, yNeg + 17).toFixed(2),
        class: "pinch-pole-label pole-quark",
        "text-anchor": xNeg < 85 ? "start" : "end",
      }, collinear ? "−(1+i)√0" : "−k⊥* − i0");

      // Status readout
      const gradExpr = lmb ? "|∇(|𝐏+𝐪−𝐤|+|𝐤|)|" : "|∇(E₂+E₄)|";
      const sSym = lmb ? "s/|𝐏+𝐪|²" : "s/E₃²";
      const sVal = Math.max(0, ein * ein - 1);
      status.replaceChildren();
      const bEl = document.createElement("strong");
      bEl.className = collinear ? "pinch-badge is-pinch" : "pinch-badge";
      if (collinear) {
        bEl.textContent = "Collinear pinch";
        status.append(
          bEl,
          document.createTextNode(
            ` · s = 0, ${gradExpr} = 0. Both roots meet at k⊥ = 0 from opposite sides; no contour deformation avoids the origin.`
          )
        );
      } else {
        bEl.textContent = "Deformable threshold";
        status.append(
          bEl,
          document.createTextNode(
            ` · ${sSym} = ${sVal.toFixed(2)}, ${gradExpr} = ${gmag.toFixed(2)}, pole separation 2k⊥* = ${(2 * ktStar).toFixed(2)}. The contour threads safely between the poles as i0 → 0.`
          )
        );
      }
    }

    einIn.addEventListener("input", draw);
    kpIn.addEventListener("input", draw);
    root.querySelectorAll(".topt-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.ein !== undefined) einIn.value = btn.dataset.ein;
        if (btn.dataset.kp !== undefined) kpIn.value = btn.dataset.kp;
        draw();
      });
    });
    draw();
    return draw;
  }

  const redraws = [];
  document.querySelectorAll('[data-pinch="k0"]').forEach((el) => {
    const fn = setupK0(el);
    if (fn) redraws.push(fn);
  });
  document.querySelectorAll('[data-pinch="kt"]').forEach((el) => {
    const fn = setupKt(el);
    if (fn) redraws.push(fn);
  });
  document.addEventListener("change", (e) => {
    if (e.target && e.target.dataset && e.target.dataset.rep) {
      redraws.forEach((fn) => fn());
    }
  });
})();
