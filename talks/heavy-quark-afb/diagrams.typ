// Genuine Linnest GammaLoop V1 Feynman graphs and CeTZ physics schematics.
// ALL Feynman diagrams call `/lib/gammaloop.typ:feynman` using GammaLoop's
// native particle metadata/presets ("e-", "e+", "photon", "q", "qbar", "gluon")
// with zero custom substitute particle styles.

#import "/lib/gammaloop.typ": feynman, graph
#import graph: build as gbuild, node, edge, pos, source, sink
#import "@local/cetz-linnest:0.5.1": canvas, draw
#import "theme.typ": pal, ui-font, mono-font, math-font

// Fixed-pin layout pass so GammaLoop preserves our exact physics topology
// while applying its full V1 particle rendering and label placement.
#let pinned-layout = ((
  layout-algo: "force",
  seed: 7,
  steps: 0,
  label-layout: "fixed-gap",
  internal-label-length-scale: 0.55,
  external-label-length-scale: 0.55,
  label-steps: 80,
),)

// ---------------------------------------------------------------------------
// SLIDE 1: Born e+ e- -> gamma*/Z -> t tbar with beam axis & bare-top angle
// ---------------------------------------------------------------------------
#let born-ttbar-graph(unit: 11.4pt) = {
  let g = gbuild({
    node(<L>, pos: pos(x: 0, y: 0))
    node(<R>, pos: pos(x: 3.6, y: 0))

    // Incoming e- and e+
    edge(sink(<L>), pos: pos(ref: <L>, dx: -2.1, dy: 1.35), particle: "e-", label: $e^-$)
    edge(source(<L>), pos: pos(ref: <L>, dx: -2.1, dy: -1.35), particle: "e+", label: $e^+$)

    // Electroweak s-channel gamma*/Z propagator
    edge(source(<L>), sink(<R>), pos: pos(x: 1.8, y: 0), particle: "photon", label: $gamma^*\/Z$)

    // Outgoing massive top and antitop
    edge(source(<R>), pos: pos(ref: <R>, dx: 2.35, dy: 1.4), particle: "q", label: $t$)
    edge(sink(<R>), pos: pos(ref: <R>, dx: 2.35, dy: -1.4), particle: "qbar", label: $overline(t)$)
  })

  let annotate(_, bounds) = {
    // Reference e- direction axis from <R> for cos(theta_t) > 0
    draw.line(
      (3.6, 0), (6.15, 0),
      stroke: (paint: pal.muted, thickness: 0.75pt, dash: "dashed"),
      mark: (end: ">", fill: pal.muted, scale: 0.55),
    )
    draw.content(
      (6.28, 0),
      text(font: ui-font, size: 8.0pt, fill: pal.muted)[$hat(z) parallel arrow(p)_(e^-)$],
      anchor: "west",
    )
    // Scattering angle arc theta_t between beam axis and bare outgoing top
    let th = calc.atan2(2.35, 1.4)
    draw.arc(
      (4.95, 0),
      start: 0deg,
      stop: th,
      radius: 1.35,
      stroke: 0.95pt + pal.accent,
    )
    draw.content(
      (5.22, 0.44),
      text(size: 9.2pt, fill: pal.accent)[$theta_t$],
      anchor: "west",
    )
    // Coupling annotations at vertices (clear of lower legs)
    draw.content(
      (0.22, -0.78),
      text(font: ui-font, size: 7.8pt, fill: pal.strong)[$(v_e, a_e)$],
      anchor: "north",
    )
    draw.content(
      (3.38, -0.78),
      text(font: ui-font, size: 7.8pt, fill: pal.strong)[$(v_t, a_t)$],
      anchor: "north",
    )
  }

  feynman(
    g,
    mode: "generic",
    unit: unit,
    layouts: pinned-layout,
    draw: (draw-after: annotate, padding: (left: 0.35, right: 0.95, top: 0.22, bottom: 0.35)),
  )
}

// ---------------------------------------------------------------------------
// SLIDE 1 ANIMATION: Schematic for bare-top signed direction, correlated (N, D)
// covariance, and NLO soft-pinch damping (purely geometric, zero invented numbers).
// Parameter s in [0, 2]:
//   s = 0 : Signed bare-top hemisphere definition (F vs B)
//   s = 1 : Correlated (N, D) sampling from shared MC events
//   s = 2 : Soft-pinch damping restoring finite NLO MC variance
// Fixed invisible bounding box guarantees 0.00pt drift across all tween frames.
// ---------------------------------------------------------------------------
#let top-afb-schematic(s) = {
  let rad = calc.min(1.0, calc.max(0.0, s))          // real gluon appears [0,1]
  let soft = calc.min(1.0, calc.max(0.0, s - 1.0))   // soft-pinch focus [1,2]

  canvas(length: 1cm, {
    import draw: *
    // Fixed outer bounding box with transparent stroke for guaranteed zero drift
    rect((0.0, 0.0), (13.45, 5.55), stroke: rgb(0, 0, 0, 0), fill: none)

    // Top step status bar
    let banner-fill = if s < 0.35 {
      pal.tint
    } else if s < 1.35 {
      pal.strong.lighten(90%)
    } else {
      pal.teal.lighten(90%)
    }
    let banner-stroke = if s < 0.35 {
      pal.border
    } else if s < 1.35 {
      pal.strong.lighten(55%)
    } else {
      pal.teal.lighten(45%)
    }
    let step-label = if s < 0.35 {
      text(font: ui-font, size: 8.2pt, weight: "semibold", fill: pal.strong)[Step 1 · Bare outgoing top direction relative to incoming $e^-$]
    } else if s < 1.35 {
      text(font: ui-font, size: 8.2pt, weight: "semibold", fill: pal.strong)[Step 2 · Correlated $(N, D)$ sampling from shared MC events]
    } else {
      text(font: ui-font, size: 8.2pt, weight: "semibold", fill: pal.teal)[Step 3 · Soft-pinch damping restores finite NLO MC variance]
    }
    rect((0.1, 4.86), (13.3, 5.46), radius: 0.14, fill: banner-fill, stroke: 0.65pt + banner-stroke)
    content((6.7, 5.16), step-label, anchor: "center")

    // =========================================================================
    // LEFT PANEL: Bare-top hemisphere geometry & real/soft gluon schematic
    // =========================================================================
    let lx0 = 0.12
    let lx1 = 6.22
    let ly0 = 0.22
    let ly1 = 4.62
    let cx = 3.17
    let cy = 2.42

    // Hemisphere shaded halves
    rect((lx0, ly0), (cx, ly1), radius: (top-left: 0.14, bottom-left: 0.14), fill: pal.teal.transparentize(88%), stroke: none)
    rect((cx, ly0), (lx1, ly1), radius: (top-right: 0.14, bottom-right: 0.14), fill: pal.accent.transparentize(88%), stroke: none)
    rect((lx0, ly0), (lx1, ly1), radius: 0.14, fill: none, stroke: 0.65pt + pal.border)

    // Hemisphere divider at cos(theta_t) = 0
    line((cx, ly0 + 0.1), (cx, ly1 - 0.1), stroke: (paint: pal.muted, thickness: 0.7pt, dash: "dotted"))
    content((lx0 + 1.48, ly1 - 0.34), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.teal)[B ($cos theta_t < 0$)], anchor: "center")
    content((lx1 - 1.48, ly1 - 0.34), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.accent)[F ($cos theta_t > 0$)], anchor: "center")

    // Beam axis e- -> (+z) and e+ <- (-z)
    line((lx0 + 0.35, cy), (lx1 - 0.35, cy), stroke: (paint: pal.muted.lighten(10%), thickness: 0.75pt, dash: "dashed"), mark: (end: ">", fill: pal.muted, scale: 0.45))
    line((lx0 + 0.42, cy), (cx - 0.38, cy), stroke: 1.15pt + pal.strong, mark: (end: ">", fill: pal.strong, scale: 0.48))
    content((lx0 + 0.62, cy + 0.26), text(size: 8.4pt, fill: pal.strong)[$e^-$], anchor: "south")
    content((lx1 - 0.35, cy - 0.18), text(size: 7.6pt, fill: pal.muted)[$hat(z)$], anchor: "north-east")

    // Bare outgoing top & antitop vectors (recoil turns on at step 2, relaxes toward soft limit at step 3)
    let recoil = rad * (1.0 - 0.65 * soft)
    let t-ang = 36deg - 8deg * recoil
    let tb-ang = 216deg + 16deg * recoil
    let tx = cx + 1.85 * calc.cos(t-ang)
    let ty = cy + 1.85 * calc.sin(t-ang)
    let tbx = cx + 1.68 * calc.cos(tb-ang)
    let tby = cy + 1.68 * calc.sin(tb-ang)

    line((cx, cy), (tx, ty), stroke: 1.65pt + pal.fermion, mark: (end: ">", fill: pal.fermion, scale: 0.55))
    line((cx, cy), (tbx, tby), stroke: 1.45pt + pal.fermion.lighten(12%), mark: (end: ">", fill: pal.fermion.lighten(12%), scale: 0.50))
    content((tx + 0.12, ty + 0.06), text(size: 9.0pt, weight: "bold", fill: pal.fermion)[$t$], anchor: "west")
    content((tbx - 0.10, tby - 0.04), text(size: 8.6pt, fill: pal.fermion)[$overline(t)$], anchor: "east")

    // Scattering angle arc theta_t
    arc((cx + 0.82, cy), start: 0deg, stop: t-ang, radius: 0.82, stroke: 0.95pt + pal.accent)
    content((cx + 1.06, cy + 0.30), text(size: 8.5pt, fill: pal.accent)[$theta_t$], anchor: "west")

    // Real gluon emission (grows in [0,1], softens in [1,2] to illustrate soft-pinch region)
    if rad > 0.05 {
      let g-len = 1.48 * rad * (1.0 - 0.55 * soft)
      let g-ang = -44deg
      let gx = cx + g-len * calc.cos(g-ang)
      let gy = cy + g-len * calc.sin(g-ang)
      line((cx, cy), (gx, gy),
        stroke: (paint: pal.accent, thickness: 1.35pt, dash: "densely-dashed"),
        mark: (end: ">", fill: pal.accent, scale: 0.46))
      if rad > 0.35 {
        let glbl = if soft > 0.45 { [soft $g$] } else { [$g$] }
        content((gx + 0.10, gy - 0.04), text(font: ui-font, size: 8.0pt, weight: "semibold", fill: pal.accent, glbl), anchor: "west")
      }
      if soft > 0.35 {
        let r-ring = 0.48 + 0.14 * (1.0 - soft)
        circle((cx, cy), radius: r-ring, fill: pal.teal.transparentize(85%), stroke: (paint: pal.teal, thickness: 0.9pt, dash: "dashed"))
      }
    }

    circle((cx, cy), radius: 0.09, fill: pal.strong, stroke: none)

    // Bottom caption inside left frame
    let lcap = if s < 0.45 {
      text(font: ui-font, size: 7.7pt, fill: pal.strong)[Sign $s = "sgn"(cos theta_t) in {+1, -1}$]
    } else if s < 1.45 {
      text(font: ui-font, size: 7.7pt, fill: pal.strong)[NLO $t overline(t)(+g)$ · bare outgoing $t$ angle]
    } else {
      text(font: ui-font, size: 7.7pt, fill: pal.teal)[Soft region $E_g -> 0$ damped locally]
    }
    content((cx, ly0 + 0.34), lcap, anchor: "center")

    // =========================================================================
    // RIGHT PANEL: Step-dependent conceptual schematic (zero invented numbers!)
    // =========================================================================
    let rx0 = 6.52
    let rx1 = 13.30
    let ry0 = 0.22
    let ry1 = 4.62
    let rcx = (rx0 + rx1) * 0.5

    rect((rx0, ry0), (rx1, ry1), radius: 0.14, fill: pal.paper, stroke: 0.65pt + pal.border)

    if s < 0.5 {
      // STEP 1: Signed event weight routing into N = F - B and D = F + B
      content((rcx, ry1 - 0.34), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.strong)[SIGNED HEMISPHERE ROUTING], anchor: "center")

      // Event node
      rect((rx0 + 0.35, 2.08), (rx0 + 1.85, 2.86), radius: 0.12, fill: pal.surface, stroke: 0.8pt + pal.strong)
      content((rx0 + 1.10, 2.47), text(font: ui-font, size: 8.0pt, weight: "semibold", fill: pal.strong)[Event $w$], anchor: "center")

      // Forward branch
      line((rx0 + 1.85, 2.66), (rx0 + 2.65, 3.36), stroke: 1.0pt + pal.accent, mark: (end: ">", fill: pal.accent, scale: 0.44))
      rect((rx0 + 2.72, 2.94), (rx1 - 0.32, 3.78), radius: 0.12, fill: pal.accent.lighten(91%), stroke: 0.75pt + pal.accent)
      content((rx0 + 4.58, 3.50), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.accent)[$cos theta_t > 0$ (Forward)], anchor: "center")
      content((rx0 + 4.58, 3.14), text(font: mono-font, size: 7.5pt, fill: pal.ink)[$Delta N = +w, quad Delta D = +w$], anchor: "center")

      // Backward branch
      line((rx0 + 1.85, 2.28), (rx0 + 2.65, 1.58), stroke: 1.0pt + pal.teal, mark: (end: ">", fill: pal.teal, scale: 0.44))
      rect((rx0 + 2.72, 1.16), (rx1 - 0.32, 2.00), radius: 0.12, fill: pal.teal.lighten(91%), stroke: 0.75pt + pal.teal)
      content((rx0 + 4.58, 1.72), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.teal)[$cos theta_t < 0$ (Backward)], anchor: "center")
      content((rx0 + 4.58, 1.36), text(font: mono-font, size: 7.5pt, fill: pal.ink)[$Delta N = -w, quad Delta D = +w$], anchor: "center")

      content((rcx, ry0 + 0.38), text(font: ui-font, size: 8.0pt, fill: pal.muted)[Same sample feeds both $N = F - B$ and $D = F + B$], anchor: "center")

    } else if s < 1.5 {
      // STEP 2: Qualitative correlated (D, N) covariance ellipse schematic
      content((rcx, ry1 - 0.34), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.strong)[CORRELATED $(D, N)$ COVARIANCE], anchor: "center")

      let ax0 = rx0 + 0.95
      let ax1 = rx1 - 0.55
      let ay0 = ry0 + 0.92
      let ay1 = ry1 - 0.82

      // Schematic axes (no numeric ticks)
      line((ax0 - 0.1, ay0), (ax1, ay0), stroke: 0.85pt + pal.ink, mark: (end: ">", fill: pal.ink, scale: 0.44))
      line((ax0, ay0 - 0.1), (ax0, ay1), stroke: 0.85pt + pal.ink, mark: (end: ">", fill: pal.ink, scale: 0.44))
      content((ax1 - 0.05, ay0 - 0.22), text(font: ui-font, size: 7.8pt, fill: pal.ink)[$D = F + B$], anchor: "north-east")
      content((ax0 + 0.16, ay1 - 0.06), text(font: ui-font, size: 7.8pt, fill: pal.ink)[$N = F - B$], anchor: "west")

      // Origin ray of constant slope A_FB = N/D
      let ex = ax0 + 2.85
      let ey = ay0 + 1.48
      line((ax0, ay0), (ax0 + 4.45, ay0 + 2.31), stroke: (paint: pal.accent, thickness: 0.95pt, dash: "dashed"))
      content((ax0 + 4.45, ay0 + 2.38), text(font: ui-font, size: 7.4pt, weight: "semibold", fill: pal.accent)[slope $A_"FB"$], anchor: "south-east")

      // Tilted covariance ellipse along the ray (schematic!)
      let epts = ()
      let n-seg = 40
      let ra = 1.15
      let rb = 0.42
      let phi = 27.5deg
      for i in range(n-seg) {
        let th = 360deg * (i / n-seg)
        let u = ra * calc.cos(th)
        let v = rb * calc.sin(th)
        let px = ex + u * calc.cos(phi) - v * calc.sin(phi)
        let py = ey + u * calc.sin(phi) + v * calc.cos(phi)
        epts.push((px, py))
      }
      line(..epts, close: true, fill: pal.teal.transparentize(78%), stroke: 1.2pt + pal.teal)
      circle((ex, ey), radius: 0.08, fill: pal.strong, stroke: none)
      content((ex + 0.42, ey - 0.42), text(font: ui-font, size: 7.4pt, weight: "semibold", fill: pal.teal)[$"Cov"(N, D)$], anchor: "north-west")

      content((rcx, ry0 + 0.32), text(font: ui-font, size: 7.7pt, fill: pal.muted)[Ratio $N\/D$ cancels correlated MC fluctuations], anchor: "center")

    } else {
      // STEP 3: Qualitative soft-pinch damping schematic (finite MC variance)
      content((rcx, ry1 - 0.34), text(font: ui-font, size: 8.0pt, weight: "bold", fill: pal.teal)[SOFT-PINCH DAMPING SCHEMATIC], anchor: "center")

      let ax0 = rx0 + 0.90
      let ax1 = rx1 - 0.48
      let ay0 = ry0 + 1.12
      let ay1 = ry1 - 0.80
      let w = ax1 - ax0 - 0.2
      let h = ay1 - ay0 - 0.22

      // Schematic axes (no numeric ticks)
      line((ax0 - 0.1, ay0), (ax1, ay0), stroke: 0.85pt + pal.ink, mark: (end: ">", fill: pal.ink, scale: 0.44))
      line((ax0, ay0 - 0.1), (ax0, ay1), stroke: 0.85pt + pal.ink, mark: (end: ">", fill: pal.ink, scale: 0.44))
      content((ax1 - 0.02, ay0 - 0.16), text(font: ui-font, size: 7.6pt, fill: pal.ink)[gluon energy $E_g$], anchor: "north-east")
      content((ax0 + 0.14, ay1 - 0.05), text(font: ui-font, size: 7.6pt, fill: pal.ink)[integrand], anchor: "west")

      // Undamped 1/E_g spike (dashed vermilion)
      let undamped = ()
      let damped = ()
      let n-seg = 36
      for i in range(n-seg + 1) {
        let u = 0.06 + 0.92 * (i / n-seg)
        let px = ax0 + u * w
        let y-un = calc.min(1.0, 0.14 / (u + 0.05) + 0.10)
        let y-da = 0.50 * (u / (u + 0.16)) * (1.0 - 0.48 * u) + 0.18 * (1.0 - 0.35 * u)
        undamped.push((px, ay0 + y-un * h))
        damped.push((px, ay0 + y-da * h))
      }
      line(..undamped, stroke: (paint: pal.accent, thickness: 1.25pt, dash: "dashed"))
      line(..damped, stroke: 1.75pt + pal.teal)

      content((ax0 + 0.72, ay1 - 0.32), text(font: ui-font, size: 7.3pt, weight: "semibold", fill: pal.accent)[undamped pinch ($sigma^2_"MC" -> infinity$)], anchor: "west")
      content((ax0 + 1.55, ay0 + 1.32), text(font: ui-font, size: 7.4pt, weight: "semibold", fill: pal.teal)[damped (finite variance)], anchor: "west")

      content((rcx, ry0 + 0.32), text(font: ui-font, size: 7.5pt, fill: pal.muted)[Finite NLO variance (distinct from threshold sub.)], anchor: "center")
    }
  })
}

// ---------------------------------------------------------------------------
// SLIDE 2: Four Genuine GammaLoop V1 O(alpha_s^3) Cut Topologies (2p to 5p)
// 4-loop forward-scattering graphs gamma*/Z -> gamma*/Z with unitary cuts.
// ---------------------------------------------------------------------------

#let draw-unitary-cut(x-cut, y-bot, y-top, cut-label) = (_, bounds) => {
  draw.line(
    (x-cut, y-bot), (x-cut, y-top),
    stroke: (paint: pal.accent, thickness: 1.1pt, dash: "dashed"),
  )
  draw.content(
    (x-cut, y-top + 0.16),
    text(font: ui-font, size: 7.4pt, weight: "bold", fill: pal.accent, cut-label),
    anchor: "south",
  )
}

// 1) 2-parton cut (Q Qbar): 2-loop left x 1-loop right (V x VV)
#let cut-2p-graph(unit: 9.0pt) = {
  let g = gbuild({
    node(<L>, pos: pos(x: 0.0, y: 0.0))
    node(<t1>, pos: pos(x: 1.15, y: 1.25))
    node(<t2>, pos: pos(x: 2.35, y: 1.45))
    node(<t3>, pos: pos(x: 4.35, y: 1.35))
    node(<b1>, pos: pos(x: 1.15, y: -1.25))
    node(<b2>, pos: pos(x: 2.35, y: -1.45))
    node(<b3>, pos: pos(x: 4.35, y: -1.35))
    node(<R>, pos: pos(x: 5.55, y: 0.0))

    edge(sink(<L>), pos: pos(ref: <L>, dx: -1.3, dy: 0), particle: "photon", label: $gamma^*\/Z$)
    edge(source(<R>), pos: pos(ref: <R>, dx: 1.3, dy: 0), particle: "photon")

    edge(source(<L>), sink(<t1>), particle: "q")
    edge(source(<t1>), sink(<t2>), particle: "q")
    edge(source(<t2>), sink(<t3>), pos: pos(x: 3.35, y: 1.5), particle: "q")
    edge(source(<t3>), sink(<R>), particle: "q")

    edge(source(<R>), sink(<b3>), particle: "q")
    edge(source(<b3>), sink(<b2>), pos: pos(x: 3.35, y: -1.5), particle: "q")
    edge(source(<b2>), sink(<b1>), particle: "q")
    edge(source(<b1>), sink(<L>), particle: "q")

    edge(source(<t1>), sink(<b1>), pos: pos(x: 1.15, y: 0.0), particle: "gluon")
    edge(source(<t2>), sink(<b2>), pos: pos(x: 2.35, y: 0.0), particle: "gluon")
    edge(source(<t3>), sink(<b3>), pos: pos(x: 4.35, y: 0.0), particle: "gluon")
  })

  feynman(
    g,
    mode: "generic",
    unit: unit,
    layouts: pinned-layout,
    draw: (
      draw-after: draw-unitary-cut(3.35, -1.95, 1.95, [2-parton cut]),
      padding: (left: 0.12, right: 0.12, top: 0.45, bottom: 0.12),
    ),
  )
}

// 2) 3-parton cut (Q Qbar g): 1-loop left x 1-loop right + 1 real gluon (RV x RV)
#let cut-3p-graph(unit: 8.8pt) = {
  let g = gbuild({
    node(<L>, pos: pos(x: 0.0, y: 0.0))
    node(<t1>, pos: pos(x: 1.15, y: 1.25))
    node(<t2>, pos: pos(x: 2.25, y: 1.45))
    node(<t3>, pos: pos(x: 3.85, y: 1.45))
    node(<t4>, pos: pos(x: 4.75, y: 1.15))
    node(<b1>, pos: pos(x: 1.15, y: -1.25))
    node(<b4>, pos: pos(x: 4.75, y: -1.15))
    node(<R>, pos: pos(x: 5.75, y: 0.0))

    edge(sink(<L>), pos: pos(ref: <L>, dx: -1.25, dy: 0), particle: "photon", label: $gamma^*\/Z$)
    edge(source(<R>), pos: pos(ref: <R>, dx: 1.25, dy: 0), particle: "photon")

    edge(source(<L>), sink(<t1>), particle: "q")
    edge(source(<t1>), sink(<t2>), particle: "q")
    edge(source(<t2>), sink(<t3>), pos: pos(x: 3.05, y: 1.65), particle: "q")
    edge(source(<t3>), sink(<t4>), particle: "q")
    edge(source(<t4>), sink(<R>), particle: "q")

    edge(source(<R>), sink(<b4>), particle: "q")
    edge(source(<b4>), sink(<b1>), pos: pos(x: 3.05, y: -1.5), particle: "q")
    edge(source(<b1>), sink(<L>), particle: "q")

    edge(source(<t1>), sink(<b1>), pos: pos(x: 1.15, y: 0.0), particle: "gluon")
    edge(source(<t2>), sink(<t3>), pos: pos(x: 3.05, y: 0.25), particle: "gluon")
    edge(source(<t4>), sink(<b4>), pos: pos(x: 4.75, y: 0.0), particle: "gluon")
  })

  feynman(
    g,
    mode: "generic",
    unit: unit,
    layouts: pinned-layout,
    draw: (
      draw-after: draw-unitary-cut(3.05, -1.95, 1.95, [3-parton cut]),
      padding: (left: 0.12, right: 0.12, top: 0.45, bottom: 0.12),
    ),
  )
}

// 3) 4-parton cut (Q Qbar g g): 1 virtual loop left + 2 real gluons across cut (RRV)
#let cut-4p-graph(unit: 8.9pt) = {
  let g = gbuild({
    node(<L>, pos: pos(x: 0.0, y: 0.0))
    node(<t1>, pos: pos(x: 1.1, y: 1.2))
    node(<t2>, pos: pos(x: 2.2, y: 1.48))
    node(<t3>, pos: pos(x: 4.35, y: 1.42))
    node(<b1>, pos: pos(x: 1.1, y: -1.2))
    node(<b2>, pos: pos(x: 2.2, y: -1.48))
    node(<b3>, pos: pos(x: 4.35, y: -1.42))
    node(<R>, pos: pos(x: 5.6, y: 0.0))

    edge(sink(<L>), pos: pos(ref: <L>, dx: -1.25, dy: 0), particle: "photon", label: $gamma^*\/Z$)
    edge(source(<R>), pos: pos(ref: <R>, dx: 1.25, dy: 0), particle: "photon")

    edge(source(<L>), sink(<t1>), particle: "q")
    edge(source(<t1>), sink(<t2>), particle: "q")
    edge(source(<t2>), sink(<t3>), pos: pos(x: 3.28, y: 1.68), particle: "q")
    edge(source(<t3>), sink(<R>), particle: "q")

    edge(source(<R>), sink(<b3>), particle: "q")
    edge(source(<b3>), sink(<b2>), pos: pos(x: 3.28, y: -1.68), particle: "q")
    edge(source(<b2>), sink(<b1>), particle: "q")
    edge(source(<b1>), sink(<L>), particle: "q")

    edge(source(<t1>), sink(<b1>), pos: pos(x: 1.1, y: 0.0), particle: "gluon")
    edge(source(<t2>), sink(<t3>), pos: pos(x: 3.28, y: 0.58), particle: "gluon")
    edge(source(<b2>), sink(<b3>), pos: pos(x: 3.28, y: -0.58), particle: "gluon")
  })

  feynman(
    g,
    mode: "generic",
    unit: unit,
    layouts: pinned-layout,
    draw: (
      draw-after: draw-unitary-cut(3.28, -1.98, 1.98, [4-parton cut]),
      padding: (left: 0.12, right: 0.12, top: 0.45, bottom: 0.12),
    ),
  )
}

// 4) 5-parton cut (Q Qbar g g g): pure tree x tree with g -> g g splitting (RRR)
#let cut-5p-graph(unit: 8.4pt) = {
  let g = gbuild({
    node(<L>, pos: pos(x: 0.0, y: 0.0))
    node(<t1>, pos: pos(x: 1.25, y: 1.35))
    node(<gL>, pos: pos(x: 2.1, y: 0.42))
    node(<gR>, pos: pos(x: 4.1, y: 0.42))
    node(<t2>, pos: pos(x: 4.95, y: 1.35))
    node(<b1>, pos: pos(x: 1.45, y: -1.4))
    node(<b2>, pos: pos(x: 4.75, y: -1.4))
    node(<R>, pos: pos(x: 6.1, y: 0.0))

    edge(sink(<L>), pos: pos(ref: <L>, dx: -1.2, dy: 0), particle: "photon", label: $gamma^*\/Z$)
    edge(source(<R>), pos: pos(ref: <R>, dx: 1.2, dy: 0), particle: "photon")

    edge(source(<L>), sink(<t1>), particle: "q")
    edge(source(<t1>), sink(<t2>), pos: pos(x: 3.1, y: 1.72), particle: "q")
    edge(source(<t2>), sink(<R>), particle: "q")

    edge(source(<R>), sink(<b2>), particle: "q")
    edge(source(<b2>), sink(<b1>), pos: pos(x: 3.1, y: -1.72), particle: "q")
    edge(source(<b1>), sink(<L>), particle: "q")

    edge(source(<t1>), sink(<gL>), pos: pos(x: 1.65, y: 0.92), particle: "gluon")
    edge(source(<gL>), sink(<gR>), pos: pos(x: 3.1, y: 0.88), particle: "gluon")
    edge(source(<gL>), sink(<gR>), pos: pos(x: 3.1, y: -0.05), particle: "gluon")
    edge(source(<gR>), sink(<t2>), pos: pos(x: 4.55, y: 0.92), particle: "gluon")
    edge(source(<b1>), sink(<b2>), pos: pos(x: 3.1, y: -0.88), particle: "gluon")
  })

  feynman(
    g,
    mode: "generic",
    unit: unit,
    layouts: pinned-layout,
    draw: (
      draw-after: draw-unitary-cut(3.1, -2.02, 2.02, [5-parton cut]),
      padding: (left: 0.12, right: 0.12, top: 0.45, bottom: 0.12),
    ),
  )
}

// ---------------------------------------------------------------------------
// SLIDE 2 ANIMATION: 4D Local Unitarity Shared-Momentum Cut-Sum Mechanism
// Replaces dimensional-regularization eps-pole meter with local 4D cancellation
// in shared loop momenta before MC integration (framed as target architecture).
// ---------------------------------------------------------------------------
#let lu-cancellation-bar(from) = {
  let stage = if from(4) { 4 } else if from(3) { 3 } else if from(2) { 2 } else { 1 }
  let done = stage == 4

  let cuts = (
    (idx: 1, name: [2p · VVV], sub: [$Q overline(Q)$]),
    (idx: 2, name: [3p · RVV], sub: [$Q overline(Q) g$]),
    (idx: 3, name: [4p · RRV], sub: [$Q overline(Q) g g, med Q overline(Q) q' overline(q)'$]),
    (idx: 4, name: [5p · RRR], sub: [$Q overline(Q) g g g, med Q overline(Q) q' overline(q)' g$]),
  )

  canvas(length: 1cm, {
    import draw: *
    // Fixed full-width outer frame with transparent stroke for zero drift
    rect((0.0, 0.0), (25.6, 1.72), stroke: rgb(0, 0, 0, 0), fill: none)

    // Left heading
    content((0.08, 1.18), text(font: ui-font, size: 8.2pt, weight: "bold", fill: pal.strong)[4D LOCAL UNITARITY], anchor: "west")
    content((0.08, 0.56), text(font: ui-font, size: 7.8pt, fill: pal.muted)[sum in shared $arrow(k)$ before MC], anchor: "west")

    // Four accumulating cut blocks
    let x0 = 4.25
    let bw = 2.72
    let gap = 0.44
    for (i, c) in cuts.enumerate() {
      let cx = x0 + i * (bw + gap)
      let active = stage >= c.idx
      let bfill = if done {
        pal.teal.lighten(88%)
      } else if active {
        pal.accent.lighten(88%)
      } else {
        pal.tint
      }
      let bstroke = if done {
        pal.teal
      } else if active {
        pal.accent
      } else {
        pal.border
      }
      let fg = if done {
        pal.teal
      } else if active {
        pal.accent
      } else {
        pal.muted.lighten(25%)
      }

      if i > 0 {
        content(
          (cx - gap * 0.5, 0.86),
          text(font: mono-font, size: 9.5pt, weight: "bold", fill: if active { pal.strong } else { pal.border })[+],
          anchor: "center",
        )
      }
      rect((cx, 0.22), (cx + bw, 1.50), radius: 0.14, fill: bfill, stroke: 0.85pt + bstroke)
      content((cx + bw * 0.5, 1.12), text(font: ui-font, size: 8.0pt, weight: "bold", fill: fg, c.name), anchor: "center")
      content((cx + bw * 0.5, 0.56), text(size: 7.3pt, fill: fg, c.sub), anchor: "center")
    }

    // Arrow into local-cancellation outcome box
    let ax0 = x0 + 4 * bw + 3 * gap + 0.16
    let ax1 = ax0 + 0.78
    line((ax0, 0.86), (ax1, 0.86),
      stroke: 1.15pt + if done { pal.teal } else { pal.accent },
      mark: (end: ">", fill: if done { pal.teal } else { pal.accent }, scale: 0.48))

    // Outcome box on right (explicitly framed as 4D cancellation mechanism, NOT finished N³LO result)
    let rx0 = ax1 + 0.20
    let rx1 = 25.52
    rect(
      (rx0, 0.16), (rx1, 1.56),
      radius: 0.16,
      fill: if done { pal.strong } else { pal.accent.lighten(92%) },
      stroke: 0.9pt + if done { pal.strong } else { pal.accent },
    )
    content(
      ((rx0 + rx1) * 0.5, 1.12),
      text(font: ui-font, size: 8.4pt, weight: "bold", fill: if done { white } else { pal.accent },
        if done { [Local 4D IR cancellation before MC] }
        else { [Uncancelled local IR singularities] }),
      anchor: "center",
    )
    content(
      ((rx0 + rx1) * 0.5, 0.54),
      text(font: ui-font, size: 7.5pt, fill: if done { pal.paper.transparentize(10%) } else { pal.muted },
        if done { [N³LO architecture · all $n = 2..5$ under one $cal(J)_"FB"$] }
        else { [#stage / 4 cuts summed in shared $arrow(k)$ — requires all $n = 2..5$] }),
      anchor: "center",
    )
  })
}

// ---------------------------------------------------------------------------
// SLIDE 3: Genuine GammaLoop V1 Secondary-Flavor Splitting Diagram
// gamma*/Z -> b bbar + g*(-> b bbar) — illustrates multi-b assignment at M_Z
// (kinematically absent for t tbar at sqrt(s) = 400–500 GeV < 4 m_t).
// ---------------------------------------------------------------------------
#let secondary-flavor-graph(unit: 8.4pt) = {
  let g = gbuild({
    node(<Z>, pos: pos(x: 0.0, y: 0.0))
    node(<v1>, pos: pos(x: 1.75, y: 1.25))
    node(<v2>, pos: pos(x: 3.15, y: 0.25))

    edge(sink(<Z>), pos: pos(ref: <Z>, dx: -1.6, dy: 0), particle: "photon", label: $gamma^*\/Z$)

    // Primary heavy-quark pair
    edge(source(<Z>), sink(<v1>), particle: "q")
    edge(source(<v1>), pos: pos(x: 4.85, y: 1.95), particle: "q", label: $b$)
    edge(sink(<Z>), pos: pos(x: 4.85, y: -1.85), particle: "qbar", label: $overline(b)$)

    // Secondary gluon -> b bbar splitting
    edge(source(<v1>), sink(<v2>), pos: pos(x: 2.45, y: 0.75), particle: "gluon", label: $g^*$)
    edge(source(<v2>), pos: pos(x: 4.85, y: 0.85), particle: "q", label: $b$)
    edge(sink(<v2>), pos: pos(x: 4.85, y: -0.45), particle: "qbar", label: $overline(b)$)
  })

  let note-split(_, bounds) = {
    draw.rect(
      (2.80, -0.88), (5.82, 1.24),
      radius: 0.20,
      stroke: (paint: pal.gold, thickness: 0.8pt, dash: "dashed"),
      fill: pal.gold.transparentize(92%),
    )
  }

  feynman(
    g,
    mode: "generic",
    unit: unit,
    layouts: pinned-layout,
    draw: (draw-after: note-split, padding: (left: 0.12, right: 0.22, top: 0.15, bottom: 0.15)),
  )
}

// ---------------------------------------------------------------------------
// SLIDE 3 ANIMATION: Selected Massive N³LO Targets, Benchmarks & Anchors
// Explicitly distinguishes:
//   - Existing N³LO inclusive rate & LP signed b-flux (validation anchors)
//   - Reachable exact massive NNLO benchmarks (quark & oriented thrust axes)
//   - Selected Target 1: Massive t tbar quark-axis (OS), LO/NLO ALREADY VALIDATED
//   - Selected Target 2: Massive b bbar at M_Z (quark & thrust axes), prospective
// Zero massless target. Zero-crossing anchor arrows on step 3.
// ---------------------------------------------------------------------------
#let roadmap-status-map(from) = {
  let show-targets = from(2)
  let show-anchors = from(3)

  let rows = (
    (
      name: [Inclusive heavy-pair rate $sigma_"tot"$],
      note: [PRL 132, 101901 · $cal(J)_"FB" -> 1$ anchor],
      kind: "done",
      done-order: 3,
      target-order: 3,
      tag: [exact],
    ),
    (
      name: [Signed $b$-flux (leading power)],
      note: [arXiv:2609.13366 · matching-definition anchor],
      kind: "lp",
      done-order: 3,
      target-order: 3,
      tag: [LP],
    ),
    (
      name: [Massive $A_"FB"$ (quark & oriented thrust)],
      note: [arXiv:1611.07942 · 2301.12632 · reachable NNLO benchmarks],
      kind: "done",
      done-order: 2,
      target-order: 2,
      tag: [exact],
    ),
    (
      name: [Target 1 · Massive $t overline(t)$ quark-axis (OS)],
      note: [LO/NLO validated (07f3579969bd) · e.g. $400$–$500$ GeV $< 4 m_t$],
      kind: "target-top",
      done-order: 1,
      target-order: 3,
      tag: [selected],
    ),
    (
      name: [Target 2 · Massive $b overline(b)$ at $m_Z$ (OS · quark & thrust)],
      note: [on-shell $m_b$ · multi-$b$ & thrust-sign prescription open],
      kind: "target-bot",
      done-order: -1,
      target-order: 3,
      tag: [selected],
    ),
  )

  let cols = ("LO", "NLO", "NNLO", "N³LO")
  let x-col0 = 11.45
  let dx = 3.25
  let y-top = 4.02
  let dy = 0.78

  canvas(length: 1cm, {
    import draw: *
    // Fixed outer bounding box with transparent stroke for zero drift
    rect((0.0, 0.35), (25.6, 4.68), stroke: rgb(0, 0, 0, 0), fill: none)

    // Column headers & vertical guide lines
    for (j, lbl) in cols.enumerate() {
      let cx = x-col0 + j * dx
      let is-n3lo = j == 3
      content(
        (cx, 4.48),
        text(
          font: mono-font,
          size: 8.4pt,
          weight: if is-n3lo { "bold" } else { "semibold" },
          fill: if is-n3lo { pal.accent } else { pal.muted },
          lbl,
        ),
        anchor: "center",
      )
      line(
        (cx, 0.56), (cx, 4.24),
        stroke: (
          paint: if is-n3lo { pal.accent.transparentize(65%) } else { pal.border },
          thickness: if is-n3lo { 0.85pt } else { 0.55pt },
          dash: if is-n3lo { "dashed" } else { "dotted" },
        ),
      )
    }

    // Highlight band behind BOTH selected targets (rows 3 and 4) on step 2+
    if show-targets {
      let y-t1 = y-top - 3 * dy
      let y-t2 = y-top - 4 * dy
      rect(
        (0.05, y-t2 - 0.35), (25.52, y-t1 + 0.35),
        radius: 0.14,
        fill: pal.accent.transparentize(93%),
        stroke: 0.75pt + pal.accent.transparentize(55%),
      )
    }

    // Draw rows
    for (i, r) in rows.enumerate() {
      let ry = y-top - i * dy
      let is-target = r.kind == "target-top" or r.kind == "target-bot"

      content(
        (0.20, ry + 0.14),
        text(
          font: ui-font,
          size: 8.8pt,
          weight: if is-target { "bold" } else { "semibold" },
          fill: if is-target { pal.accent } else { pal.strong },
          r.name,
        ),
        anchor: "west",
      )
      content(
        (0.20, ry - 0.18),
        text(font: mono-font, size: 7.0pt, fill: pal.muted, r.note),
        anchor: "west",
      )

      if r.kind == "done" {
        let end-x = x-col0 + r.done-order * dx
        line((x-col0, ry), (end-x, ry), stroke: 2.0pt + pal.teal)
        for j in range(r.done-order + 1) {
          let cx = x-col0 + j * dx
          let is-last = j == r.done-order
          circle((cx, ry), radius: if is-last { 0.15 } else { 0.095 }, fill: pal.teal, stroke: none)
          if is-last {
            content((cx + 0.28, ry), text(font: ui-font, size: 7.6pt, weight: "semibold", fill: pal.teal, r.tag), anchor: "west")
          }
        }
      } else if r.kind == "lp" {
        let end-x = x-col0 + r.done-order * dx
        line((x-col0, ry), (end-x, ry), stroke: 2.0pt + pal.fermion)
        for j in range(r.done-order + 1) {
          let cx = x-col0 + j * dx
          let is-last = j == r.done-order
          if is-last {
            rect((cx - 0.16, ry - 0.14), (cx + 0.16, ry + 0.14), radius: 0.05, fill: pal.fermion, stroke: none)
            content((cx + 0.28, ry), text(font: ui-font, size: 7.6pt, weight: "semibold", fill: pal.fermion, r.tag), anchor: "west")
          } else {
            circle((cx, ry), radius: 0.095, fill: pal.fermion, stroke: none)
          }
        }
      } else if r.kind == "target-top" {
        // Solid teal LO -> NLO (validated!), dashed vermilion NLO -> N³LO (selected target)
        let x-nlo = x-col0 + 1 * dx
        let x-end = x-col0 + 3 * dx
        line((x-col0, ry), (x-nlo, ry), stroke: 2.2pt + pal.teal)
        line((x-nlo, ry), (x-end, ry), stroke: (paint: pal.accent, thickness: 2.0pt, dash: "dashed"))
        circle((x-col0, ry), radius: 0.10, fill: pal.teal, stroke: none)
        circle((x-nlo, ry), radius: 0.15, fill: pal.teal, stroke: none)
        content((x-nlo + 0.18, ry - 0.23), text(font: ui-font, size: 6.9pt, weight: "bold", fill: pal.teal)[NLO done], anchor: "west")
        circle((x-col0 + 2 * dx, ry), radius: 0.10, fill: pal.paper, stroke: 1.3pt + pal.accent)
        circle((x-end, ry), radius: 0.18, fill: pal.paper, stroke: 1.8pt + pal.accent)
        circle((x-end, ry), radius: 0.065, fill: pal.accent, stroke: none)
        content((x-end + 0.30, ry), text(font: ui-font, size: 7.7pt, weight: "bold", fill: pal.accent, r.tag), anchor: "west")
      } else {
        // Target 2 (massive b bbar at M_Z): prospective dashed LO -> N³LO
        let x-end = x-col0 + 3 * dx
        line((x-col0, ry), (x-end, ry), stroke: (paint: pal.accent, thickness: 2.0pt, dash: "dashed"))
        for j in range(3) {
          circle((x-col0 + j * dx, ry), radius: 0.10, fill: pal.paper, stroke: 1.3pt + pal.accent)
        }
        circle((x-end, ry), radius: 0.18, fill: pal.paper, stroke: 1.8pt + pal.accent)
        circle((x-end, ry), radius: 0.065, fill: pal.accent, stroke: none)
        content((x-end + 0.30, ry), text(font: ui-font, size: 7.7pt, weight: "bold", fill: pal.accent, r.tag), anchor: "west")
      }
    }

    // Step 3: Strictly non-crossing anchor arrows into the two selected N³LO targets
    if show-anchors {
      let tx = x-col0 + 3 * dx
      let y-nnlo-row = y-top - 2 * dy
      let y-t1 = y-top - 3 * dy
      let y-t2 = y-top - 4 * dy

      // 1) Direct vertical drop at NNLO column from Row 2 to both Targets
      let x-nnlo = x-col0 + 2 * dx
      line(
        (x-nnlo, y-nnlo-row - 0.18),
        (x-nnlo, y-t2 + 0.16),
        stroke: 1.05pt + pal.strong,
        mark: (end: ">", fill: pal.strong, scale: 0.45),
      )
      content(
        (x-nnlo - 0.20, y-nnlo-row - 0.34),
        text(font: ui-font, size: 7.0pt, weight: "semibold", fill: pal.strong)[NNLO both axes],
        anchor: "east",
      )

      // 2) Inner right-rail curve: Row 1 (LP signed b-flux) -> Target 2 (b bbar), strictly inside outer arc
      bezier(
        (tx + 1.05, y-top - dy),
        (tx + 2.02, y-t2 + 0.12),
        (tx + 2.55, y-top - 1.9 * dy),
        (tx + 2.55, y-t2 + 0.55),
        stroke: 0.95pt + pal.fermion,
        mark: (end: ">", fill: pal.fermion, scale: 0.44),
      )
      content(
        (tx + 2.38, y-top - 2.35 * dy),
        text(font: ui-font, size: 7.0pt, weight: "semibold", fill: pal.fermion)[LP def.],
        anchor: "west",
      )

      // 3) Outer right-rail curve: Row 0 (Inclusive N³LO) -> both targets (nested strictly outside LP arc)
      bezier(
        (tx + 1.45, y-top),
        (tx + 2.02, y-t2 - 0.12),
        (tx + 4.45, y-top - 0.55),
        (tx + 4.45, y-t2 + 0.10),
        stroke: 0.95pt + pal.teal,
        mark: (end: ">", fill: pal.teal, scale: 0.44),
      )
      content(
        (tx + 3.98, y-top - 1.55 * dy),
        text(font: ui-font, size: 7.2pt, weight: "semibold", fill: pal.teal)[$cal(J) -> 1$],
        anchor: "west",
      )
    }
  })
}
