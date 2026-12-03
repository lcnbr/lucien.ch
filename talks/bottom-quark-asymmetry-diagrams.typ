// Tightly scoped Linnest + CeTZ diagram helpers for talks/bottom-quark-asymmetry.typ.
// Uses explicit pinned node/edge coordinates with @local/linnest:0.1.0 so Typstage
// `scene()` tween frames stay smooth, deterministic, and drift-free.

#import "@local/linnest:0.1.0": graph, draw as linnest-draw, fermion, gluon, photon
#import "@local/cetz-linnest:0.5.1": canvas as cetz-canvas, draw as cetz

// Editorial palette harmonized with typstage's `themes.editorial`.
#let col-ink = rgb("#2a2622")
#let col-strong = rgb("#7b2d26")
#let col-rust = rgb("#ad412a")
#let col-teal = rgb("#126a64")
#let col-slate = rgb("#345b7d")
#let col-gold = rgb("#a37432")
#let col-muted = rgb("#6b5c50")
#let col-surface = rgb("#fffdf7")
#let col-border = rgb("#ded2ba")

// Smoothstep easing on [0, 1].
#let smooth(t) = {
  let x = calc.max(0.0, calc.min(1.0, t))
  x * x * (3.0 - 2.0 * x)
}

#let lerp(a, b, t) = a + (b - a) * t

#let mix-color(c1, c2, t) = color.mix((c1, (1.0 - t) * 100%), (c2, t * 100%))

#let with-alpha(c, a) = {
  let clamped = calc.max(0.0, calc.min(1.0, a))
  c.transparentize((1.0 - clamped) * 100%)
}

// Styled particle helpers built on @local/linnest:0.1.0 styles.
#let styled-fermion(paint, thickness: 1.4pt, scale: 0.64) = fermion + (
  stroke: (paint: paint, thickness: thickness, cap: "round"),
  mark: (
    end: (
      symbol: ">",
      fill: paint,
      stroke: paint + 0.25pt,
      anchor: "center",
      shorten-to: auto,
    ),
    scale: scale,
  ),
  mark-position: "center-if-dangling",
  mark-orientation: "edge",
)

#let styled-boson(paint, thickness: 1.4pt, amplitude: 0.13, wavelength: 0.44) = photon + (
  stroke: (paint: paint, thickness: thickness, cap: "round"),
  pattern: "wave",
  pattern-amplitude: amplitude,
  pattern-wavelength: wavelength,
)

#let styled-z(paint, thickness: 1.5pt) = (
  stroke: (paint: paint, thickness: thickness, cap: "round"),
  pattern: "zigzag",
  pattern-amplitude: 0.14,
  pattern-wavelength: 0.46,
)

#let styled-gluon(paint, thickness: 1.3pt) = gluon + (
  stroke: (paint: paint, thickness: thickness, cap: "round"),
  pattern-amplitude: 0.15,
  pattern-wavelength: 0.42,
  pattern-fit: false,
  pattern-natural-endpoints: false,
  pattern-coil-longitudinal-scale: 1.35,
)

#let dispatch-edge-style(edge) = {
  let d = edge.at("data", default: (:))
  let kind = if type(d) == dictionary { d.at("kind", default: "fermion") } else { "fermion" }
  let paint = if type(d) == dictionary { d.at("paint", default: col-ink) } else { col-ink }
  let thick = if type(d) == dictionary { d.at("thickness", default: 1.4pt) } else { 1.4pt }
  if kind == "z" {
    styled-z(paint, thickness: thick)
  } else if kind == "photon" {
    styled-boson(paint, thickness: thick)
  } else if kind == "gluon" {
    styled-gluon(paint, thickness: thick)
  } else if kind == "plain" {
    (stroke: (paint: paint, thickness: thick, cap: "round"))
  } else {
    styled-fermion(paint, thickness: thick)
  }
}

#let diagram-card(body) = block(
  width: 100%,
  fill: col-surface,
  stroke: 0.8pt + col-border,
  radius: 5pt,
  inset: (x: 6pt, y: 6pt),
  align(center + horizon, body),
)

// ============================================================================
// Slide 1: e+ e- -> Z -> b bbar with animated scattering angle across boundary
// u in [0, 1]: b sweeps smoothly from forward (36 deg) to backward (144 deg).
// u in [1, 2]: b sweeps back to forward (36 deg) with forward excess (sigma_F > sigma_B).
// ============================================================================
#let slide1-diagram(u) = {
  set text(size: 11pt, fill: col-ink)

  let t-back = smooth(calc.min(1.0, u))
  let t-ret = smooth(calc.max(0.0, u - 1.0))
  let deg = if u <= 1.0 {
    lerp(36.0, 144.0, t-back)
  } else {
    lerp(144.0, 36.0, t-ret)
  }
  let ang = deg * 1deg
  let cth = calc.cos(ang)
  let sth = calc.sin(ang)

  // Smooth forward/backward emphasis weight (1 = forward, 0 = backward).
  let fwd-w = smooth((cth + 0.35) / 0.70)
  let excess-w = smooth((u - 1.45) / 0.55)

  let vx1 = -2.15
  let vx2 = 1.05
  let r-leg = 2.08

  let bx = vx2 + r-leg * cth
  let by = r-leg * sth
  let bbx = vx2 - r-leg * cth
  let bby = -r-leg * sth

  let b-color = mix-color(col-strong, col-teal, fwd-w)

  let g = graph.build({
    graph.node(<v1>, pos: graph.pos(x: vx1, y: 0))
    graph.node(<v2>, pos: graph.pos(x: vx2, y: 0))

    // Incoming e- (from top-left into v1) and e+ (arrow out of v1 for antifermion).
    graph.edge(graph.sink(<v1>), pos: graph.pos(x: -4.10, y: 1.45), kind: "fermion", paint: col-slate)
    graph.edge(graph.source(<v1>), pos: graph.pos(x: -4.10, y: -1.45), kind: "fermion", paint: col-slate)

    // s-channel Z propagator.
    graph.edge(graph.source(<v1>), graph.sink(<v2>), kind: "z", paint: col-gold, thickness: 1.5pt)

    // Outgoing b and bbar.
    graph.edge(graph.source(<v2>), pos: graph.pos(x: bx, y: by), kind: "fermion", paint: b-color, thickness: 1.6pt)
    graph.edge(graph.sink(<v2>), pos: graph.pos(x: bbx, y: bby), kind: "fermion", paint: col-muted, thickness: 1.25pt)
  })

  let overlays(_, _) = {
    // Fixed invisible frame guarantees identical canvas size across every tween frame.
    cetz.rect((-4.75, -3.05), (4.25, 3.25), stroke: none, fill: none)

    // Background hemisphere shading on layer -1.
    cetz.on-layer(-1, {
      let r-hem = 2.28
      // Forward semicircle (cos theta > 0).
      cetz.arc(
        (vx2, -r-hem),
        start: -90deg,
        stop: 90deg,
        radius: r-hem,
        mode: "PIE",
        stroke: none,
        fill: with-alpha(col-teal, 0.05 + 0.13 * fwd-w + 0.05 * excess-w),
      )
      // Backward semicircle (cos theta < 0).
      cetz.arc(
        (vx2, r-hem),
        start: 90deg,
        stop: 270deg,
        radius: r-hem,
        mode: "PIE",
        stroke: none,
        fill: with-alpha(col-strong, 0.04 + 0.13 * (1.0 - fwd-w)),
      )
    })

    // Hemisphere boundary (cos theta = 0).
    cetz.line((vx2, -2.42), (vx2, 2.42), stroke: (paint: col-muted, thickness: 0.85pt, dash: "dashed"))

    // Incoming electron direction reference ray (+x from v2).
    cetz.line(
      (vx2, 0),
      (vx2 + 2.65, 0),
      stroke: (paint: with-alpha(col-slate, 0.72), thickness: 0.85pt, dash: "densely-dotted"),
      mark: (end: ">", fill: with-alpha(col-slate, 0.72), scale: 0.45),
    )
    cetz.content((vx2 + 2.75, -0.36), text(9.2pt, fill: col-slate)[$hat(p)_(e^-)$], anchor: "east")

    // Polar angle arc from +x axis to b quark.
    let r-arc = 0.88
    cetz.arc(
      (vx2 + r-arc, 0),
      start: 0deg,
      stop: ang,
      radius: r-arc,
      stroke: (paint: b-color, thickness: 1.1pt),
    )
    let mid-ang = ang / 2
    cetz.content(
      (vx2 + (r-arc + 0.34) * calc.cos(mid-ang), (r-arc + 0.34) * calc.sin(mid-ang)),
      text(10.5pt, fill: b-color)[$theta$],
    )

    // Particle labels.
    cetz.content((-4.28, 1.50), text(11pt, fill: col-slate)[$e^-$], anchor: "east")
    cetz.content((-4.28, -1.50), text(11pt, fill: col-slate)[$e^+$], anchor: "east")
    cetz.content((lerp(vx1, vx2, 0.5), 0.58), text(11pt, weight: "bold", fill: col-gold)[$Z$])

    let b-off = 0.35
    cetz.content((bx + b-off * cth, by + b-off * sth), text(11.5pt, weight: "bold", fill: b-color)[$b$])
    cetz.content((bbx - b-off * cth, bby - b-off * sth), text(10.5pt, fill: col-muted)[$overline(b)$])

    // Hemisphere footer labels cleanly separated across the dashed boundary.
    cetz.content(
      (vx2 - 0.20, -2.76),
      text(9pt, fill: with-alpha(col-strong, 0.55 + 0.45 * (1.0 - fwd-w)))[backward · $sigma_B$],
      anchor: "east",
    )
    cetz.content(
      (vx2 + 0.20, -2.76),
      text(9pt, fill: with-alpha(col-teal, 0.55 + 0.45 * fwd-w))[forward · $sigma_F$],
      anchor: "west",
    )

    // Top status readout.
    let status-col = if excess-w > 0.5 { col-teal } else { b-color }
    let status-txt = if excess-w > 0.5 {
      [Parity violation: $sigma_F > sigma_B$ ($A_"FB"^(0,b) > 0$)]
    } else if cth >= 0 {
      [Forward hemisphere: $cos theta > 0$ ($sigma_F$)]
    } else {
      [Backward hemisphere: $cos theta < 0$ ($sigma_B$)]
    }
    cetz.content((-0.25, 2.94), text(10.5pt, weight: "bold", fill: status-col, status-txt))
  }

  diagram-card(linnest-draw(
    g,
    unit: 30pt,
    padding: 0.04,
    node-radius: 0.11,
    node-outset: 0,
    node-fill: col-ink,
    node-stroke: none,
    node-label: none,
    source-style: dispatch-edge-style,
    sink-style: dispatch-edge-style,
    draw-after: overlays,
  ))
}

// ============================================================================
// Slide 1 companion: SM 2026 fit vs LEP precision comparison bar
// ============================================================================
#let slide1-comparison-bar(from) = {
  set text(size: 10pt, fill: col-ink)
  cetz-canvas(length: 1pt, {
    let x0 = 0.0
    let w = 318.0
    let v-min = 9.55
    let v-max = 10.55
    let map-x(val) = x0 + (val - v-min) / (v-max - v-min) * w

    // Axis line and ticks.
    cetz.line((x0, 0), (x0 + w, 0), stroke: 0.75pt + col-border)
    for tick in (9.6, 9.8, 10.0, 10.2, 10.4) {
      let tx = map-x(tick)
      cetz.line((tx, -3), (tx, 3), stroke: 0.75pt + col-muted)
      cetz.content((tx, -10.5), text(8.5pt, fill: col-muted)[#tick%])
    }

    // SM 2026 fit: 10.33 +/- 0.03 %
    let sm-x = map-x(10.33)
    let sm-lo = map-x(10.30)
    let sm-hi = map-x(10.36)
    let y-sm = 27.0
    cetz.rect((sm-lo, 2), (sm-hi, 36), fill: with-alpha(col-teal, 0.14), stroke: none)
    cetz.line((sm-lo, y-sm), (sm-hi, y-sm), stroke: 2.4pt + col-teal)
    cetz.circle((sm-x, y-sm), radius: 3.3, fill: col-teal, stroke: none)
    cetz.content((sm-lo - 6, y-sm), text(8.8pt, weight: "bold", fill: col-teal)[SM fit], anchor: "east")

    // LEP combined measurement: 9.92 +/- 0.16 % (revealed on stage 2 via `from(2, ...)`).
    let y-lep = 12.0
    let lep-x = map-x(9.92)
    let lep-lo = map-x(9.76)
    let lep-hi = map-x(10.08)
    let lep-col = from(2, col-strong)
    cetz.line((lep-lo, y-lep), (lep-hi, y-lep), stroke: 2.0pt + lep-col)
    cetz.line((lep-lo, y-lep - 3.5), (lep-lo, y-lep + 3.5), stroke: 1.2pt + lep-col)
    cetz.line((lep-hi, y-lep - 3.5), (lep-hi, y-lep + 3.5), stroke: 1.2pt + lep-col)
    cetz.circle((lep-x, y-lep), radius: 3.3, fill: lep-col, stroke: none)
    cetz.content((lep-lo - 6, y-lep), text(8.8pt, weight: "bold", fill: lep-col)[LEP], anchor: "east")
  })
}

// ============================================================================
// Slide 2: Jet axis vs bottom-flavor flux under gluon radiation
// u in [0, 1]: hard gluon radiates from b; b+g jet axis swings across cos(theta)=0.
// u in [1, 2]: jet cone/axis dissolve; signed B (+1) / Bbar (-1) flavor flux emerges.
// ============================================================================
#let slide2-diagram(u) = {
  set text(size: 11pt, fill: col-ink)

  let t-rad = smooth(calc.min(1.0, u))
  let t-flux = smooth(calc.max(0.0, u - 1.0))

  // Hold the radiative event fixed while changing from the jet axis to flavor weights.
  // Split vertex <emit> sits along the upper b leg.
  let ex = lerp(0.24, -0.26, t-rad)
  let ey = lerp(0.76, 0.72, t-rad)

  // Outgoing b endpoint.
  let bx = lerp(0.68, 1.38, t-rad)
  let by = lerp(2.10, 1.98, t-rad)

  // Outgoing bbar endpoint.
  let bbx = lerp(-0.68, 0.78, t-rad)
  let bby = lerp(-2.10, -2.02, t-rad)

  // Outgoing gluon endpoint (grows smoothly from <emit> as t-rad increases).
  let g-len = if u <= 1.0 { lerp(0.38, 1.0, t-rad) } else { 1.0 }
  let g-dx = -1.90 * g-len
  let g-dy = 0.82 * g-len
  let gx = ex + g-dx
  let gy = ey + g-dy
  let g-alpha = if u <= 1.0 { smooth((t-rad - 0.06) / 0.24) } else { 1.0 - 0.50 * t-flux }

  // Jet axis tip (swings cleanly from forward +0.72 to backward -0.84 across x = 0).
  let jax = lerp(0.72, -0.84, t-rad)
  let jay = lerp(2.22, 2.16, t-rad)
  let jet-alpha = 1.0 - t-flux
  let axis-col = mix-color(col-gold, col-strong, smooth((t-rad - 0.35) / 0.35))

  let g = graph.build({
    graph.node(<v>, pos: graph.pos(x: 0, y: 0))
    graph.node(<emit>, pos: graph.pos(x: ex, y: ey))

    // Incoming Z from the left.
    graph.edge(graph.sink(<v>), pos: graph.pos(x: -2.65, y: 0), kind: "z", paint: col-gold, thickness: 1.5pt)

    // Pre-splitting b* and outgoing b.
    graph.edge(graph.source(<v>), graph.sink(<emit>), kind: "fermion", paint: col-teal, thickness: 1.45pt)
    graph.edge(graph.source(<emit>), pos: graph.pos(x: bx, y: by), kind: "fermion", paint: col-teal, thickness: 1.6pt)

    // Radiated coiled gluon (omitted at t=0 to avoid degenerate zero-length coil).
    if g-alpha > 0.02 {
      graph.edge(
        graph.source(<emit>),
        pos: graph.pos(x: gx, y: gy),
        kind: "gluon",
        paint: with-alpha(col-rust, g-alpha),
        thickness: 1.3pt,
      )
    }

    // Outgoing bbar.
    graph.edge(
      graph.sink(<v>),
      pos: graph.pos(x: bbx, y: bby),
      kind: "fermion",
      paint: mix-color(col-muted, col-slate, t-flux),
      thickness: 1.45pt,
    )
  })

  let overlays(_, _) = {
    // Fixed bounding box for zero drift.
    cetz.rect((-4.25, -3.05), (4.25, 3.25), stroke: none, fill: none)

    // Background hemisphere regions + jet cone on layer -1.
    cetz.on-layer(-1, {
      cetz.rect((-3.75, -2.48), (0, 2.52), fill: with-alpha(col-strong, 0.04), stroke: none)
      cetz.rect((0, -2.48), (3.75, 2.52), fill: with-alpha(col-teal, 0.05), stroke: none)

      // Jet cone around the jet axis (widens as gluon radiates, fades out in flux mode).
      if jet-alpha > 0.02 {
        let j-ang = calc.atan2(jax, jay)
        let spread = lerp(14deg, 36deg, t-rad)
        let r-cone = 2.34
        cetz.arc(
          (r-cone * calc.cos(j-ang - spread), r-cone * calc.sin(j-ang - spread)),
          start: j-ang - spread,
          stop: j-ang + spread,
          radius: r-cone,
          mode: "PIE",
          stroke: (paint: with-alpha(axis-col, 0.45 * jet-alpha), thickness: 0.75pt, dash: "dotted"),
          fill: with-alpha(axis-col, 0.13 * jet-alpha),
        )
      }
    })

    // Hemisphere boundary (cos theta = 0).
    cetz.line((0, -2.48), (0, 2.52), stroke: (paint: col-muted, thickness: 0.9pt, dash: "dashed"))

    // Jet axis ray (swings across x = 0 in step 2, fades in step 3).
    if jet-alpha > 0.02 {
      cetz.line(
        (0, 0),
        (jax, jay),
        stroke: (paint: with-alpha(axis-col, 0.95 * jet-alpha), thickness: 1.5pt, dash: "dashed"),
        mark: (end: ">", fill: with-alpha(axis-col, 0.95 * jet-alpha), scale: 0.55),
      )
      cetz.content(
        (jax + (if jax >= 0 { 0.18 } else { -0.18 }), jay + 0.18),
        text(9.5pt, weight: "bold", fill: with-alpha(axis-col, jet-alpha))[jet axis],
        anchor: if jax >= 0 { "west" } else { "east" },
      )
    }

    // Crossing arc emphasizing boundary flip at step 2.
    let flip-w = smooth((t-rad - 0.55) / 0.45) * (1.0 - t-flux)
    if flip-w > 0.02 {
      let r-flip = 1.65
      cetz.arc(
        (r-flip * calc.cos(68deg), r-flip * calc.sin(68deg)),
        start: 68deg,
        stop: 112deg,
        radius: r-flip,
        stroke: (paint: with-alpha(col-strong, flip-w), thickness: 1.15pt),
        mark: (end: ">", fill: with-alpha(col-strong, flip-w), scale: 0.48),
      )
    }

    // Particle labels.
    cetz.content((-2.85, 0.02), text(11pt, weight: "bold", fill: col-gold)[$Z$], anchor: "east")
    let b-lbl-dx = lerp(0.36, 0.28, smooth(t-rad / 0.45))
    let b-lbl-dy = lerp(-0.26, 0.22, smooth(t-rad / 0.45))
    cetz.content((bx + b-lbl-dx, by + b-lbl-dy), text(11.5pt, weight: "bold", fill: col-teal)[$b$])
    cetz.content(
      (bbx + (if bbx >= 0 { 0.34 } else { -0.34 }), bby - 0.12),
      text(10.8pt, fill: mix-color(col-muted, col-slate, t-flux))[$overline(b)$],
    )
    if g-alpha > 0.08 {
      cetz.content((gx - 0.22, gy + 0.24), text(10.8pt, weight: "bold", fill: with-alpha(col-rust, g-alpha))[$g$])
    }

    // Signed flavor-flux badges (fade in smoothly during u in [1, 2]).
    if t-flux > 0.05 {
      let fa = smooth((t-flux - 0.15) / 0.85)
      // B (+1) badge on forward b-hadron.
      cetz.rect(
        (bx + 0.05, by - 0.72),
        (bx + 1.48, by - 0.14),
        radius: 0.16,
        fill: with-alpha(col-teal, 0.15 * fa),
        stroke: 0.9pt + with-alpha(col-teal, fa),
      )
      cetz.content((bx + 0.76, by - 0.43), text(9.5pt, weight: "bold", fill: with-alpha(col-teal, fa))[$b (+1)$])

      // Bbar (-1) badge on backward bbar-hadron.
      cetz.rect(
        (bbx - 1.75, bby + 0.25),
        (bbx - 0.22, bby + 0.83),
        radius: 0.16,
        fill: with-alpha(col-slate, 0.14 * fa),
        stroke: 0.9pt + with-alpha(col-slate, fa),
      )
      cetz.content((bbx - 0.98, bby + 0.54), text(9.5pt, weight: "bold", fill: with-alpha(col-slate, fa))[$overline(b) (-1)$])

      // Neutral gluon tag cleanly to the left of the gluon endpoint.
      cetz.content((gx - 0.20, gy - 0.26), text(8.8pt, fill: with-alpha(col-muted, fa))[unweighted], anchor: "east")
    }

    // Hemisphere footer labels cleanly separated across x = 0.
    cetz.content((-0.24, -2.76), text(9pt, fill: col-muted)[backward ($cos theta < 0$)], anchor: "east")
    cetz.content((0.24, -2.76), text(9pt, fill: col-muted)[forward ($cos theta > 0$)], anchor: "west")

    // Top status readout.
    let status = if u < 0.45 {
      (col-teal, [Born $Z -> b overline(b)$: jet axis forward])
    } else if u < 1.35 {
      (col-strong, [Gluon radiation: jet axis crosses boundary])
    } else {
      (col-teal, [Flavor flux: signed $b (+1)$, $overline(b) (-1)$ · no axis])
    }
    cetz.content((0, 2.94), text(10.5pt, weight: "bold", fill: status.at(0), status.at(1)))
  }

  let emit-alpha = smooth((t-rad - 0.06) / 0.24)
  diagram-card(linnest-draw(
    g,
    unit: 30pt,
    padding: 0.04,
    node-radius: 0.10,
    node-outset: 0,
    node-fill: col-ink,
    node-stroke: none,
    node-style: n => if n.vid == 1 { (fill: with-alpha(col-ink, emit-alpha), stroke: none) } else { (fill: col-ink, stroke: none) },
    node-label: none,
    source-style: dispatch-edge-style,
    sink-style: dispatch-edge-style,
    draw-after: overlays,
  ))
}

// ============================================================================
// Slide 3: Initial-state photon radiation (ISR) in the bottom-flavor flux
// u in [0, 1]: incoming e- radiates wavy photon gamma; sqrt(s') drops below m_Z;
//              outgoing b bbar boosts acollinearly.
// u in [1, 2]: signed flux tags (+1, -1) & dedicated ISR-to-sin^2(theta_W) highlight.
// ============================================================================
#let slide3-diagram(u) = {
  set text(size: 11pt, fill: col-ink)

  let t-isr = smooth(calc.min(1.0, u))
  let t-ded = smooth(calc.max(0.0, u - 1.0))

  let isr-x = -2.85
  let isr-y = 0.80
  let vx1 = -1.40
  let vx2 = 1.15

  // ISR photon endpoint grows smoothly upward-right from <isr>, well below the top header.
  let p-len = lerp(0.35, 1.0, t-isr)
  let px = isr-x + 1.30 * p-len
  let py = isr-y + 1.38 * p-len
  let p-alpha = smooth((t-isr - 0.05) / 0.25)

  // Forward ISR photon (+x) boosts the b-bbar system toward -x: both b and bbar tilt leftward.
  let th-b = lerp(60.0, 80.0, t-isr) * 1deg
  let th-bb = lerp(-120.0, -138.0, t-isr) * 1deg
  let r-out = 2.08
  let bx = vx2 + r-out * calc.cos(th-b)
  let by = r-out * calc.sin(th-b)
  let bbx = vx2 + r-out * calc.cos(th-bb)
  let bby = r-out * calc.sin(th-bb)

  let g = graph.build({
    graph.node(<isr>, pos: graph.pos(x: isr-x, y: isr-y))
    graph.node(<v1>, pos: graph.pos(x: vx1, y: 0))
    graph.node(<v2>, pos: graph.pos(x: vx2, y: 0))

    // Incoming e- splits at <isr>.
    graph.edge(graph.sink(<isr>), pos: graph.pos(x: -4.15, y: 1.54), kind: "fermion", paint: col-slate)
    graph.edge(graph.source(<isr>), graph.sink(<v1>), kind: "fermion", paint: col-slate)

    // Radiated ISR photon.
    if p-alpha > 0.02 {
      graph.edge(
        graph.source(<isr>),
        pos: graph.pos(x: px, y: py),
        kind: "photon",
        paint: with-alpha(col-rust, p-alpha),
        thickness: 1.45pt,
      )
    }

    // Incoming e+.
    graph.edge(graph.source(<v1>), pos: graph.pos(x: -4.15, y: -1.54), kind: "fermion", paint: col-slate)

    // Propagator Z / Z* at reduced sqrt(s').
    graph.edge(
      graph.source(<v1>),
      graph.sink(<v2>),
      kind: "z",
      paint: mix-color(col-gold, col-rust, 0.55 * t-isr),
      thickness: 1.5pt,
    )

    // Boosted outgoing b and bbar.
    graph.edge(graph.source(<v2>), pos: graph.pos(x: bx, y: by), kind: "fermion", paint: col-teal, thickness: 1.6pt)
    graph.edge(graph.sink(<v2>), pos: graph.pos(x: bbx, y: bby), kind: "fermion", paint: col-slate, thickness: 1.45pt)
  })

  let overlays(_, _) = {
    // Fixed bounding box for zero drift.
    cetz.rect((-4.75, -3.15), (4.25, 3.25), stroke: none, fill: none)

    // Faint hemisphere boundary at v2.
    cetz.line((vx2, -2.10), (vx2, 2.35), stroke: (paint: with-alpha(col-muted, 0.65), thickness: 0.8pt, dash: "dashed"))

    // Ghost unboosted back-to-back axis (60 deg / -120 deg) so the -x recoil boost is immediately visible.
    if t-isr > 0.05 {
      let ga = 0.48 * t-isr
      cetz.line(
        (vx2 - 1.95 * calc.cos(60deg), -1.95 * calc.sin(60deg)),
        (vx2 + 1.95 * calc.cos(60deg), 1.95 * calc.sin(60deg)),
        stroke: (paint: with-alpha(col-muted, ga), thickness: 0.8pt, dash: "dotted"),
      )
    }

    // Labels for incoming/outgoing legs.
    cetz.content((-4.32, 1.56), text(11pt, fill: col-slate)[$e^-$], anchor: "east")
    cetz.content((-4.32, -1.56), text(11pt, fill: col-slate)[$e^+$], anchor: "east")

    if p-alpha > 0.08 {
      cetz.content(
        (px + 0.14, py - 0.05),
        text(10.5pt, weight: "bold", fill: with-alpha(col-rust, p-alpha))[$gamma$ (ISR)],
        anchor: "west",
      )
    }

    // Propagator label shifts cleanly above Z/Z* (away from bbar below).
    let z-mid = lerp(vx1, vx2, 0.5)
    cetz.content(
      (z-mid - 0.05, 0.56),
      text(10.5pt, weight: "bold", fill: mix-color(col-gold, col-rust, 0.55 * t-isr))[
        #if t-isr < 0.45 [$Z$] else [$Z^*$]
      ],
    )
    cetz.content(
      (z-mid - 0.25, -0.56),
      text(9.2pt, fill: mix-color(col-muted, col-rust, t-isr))[
        #if t-isr < 0.45 [$sqrt(s) = m_Z$] else [$sqrt(s') < m_Z$]
      ],
    )

    cetz.content((bx + 0.28, by + 0.14), text(11.5pt, weight: "bold", fill: col-teal)[$b$])
    cetz.content((bbx - 0.30, bby - 0.10), text(10.8pt, fill: col-slate)[$overline(b)$])

    // Signed hadron-flux badges appear in Step 3 in clear open space on the right.
    if t-ded > 0.05 {
      let da = smooth((t-ded - 0.10) / 0.85)
      // B (+1) badge cleanly to the right of forward b leg.
      cetz.rect(
        (vx2 + 0.90, 1.05),
        (vx2 + 2.38, 1.63),
        radius: 0.16,
        fill: with-alpha(col-teal, 0.15 * da),
        stroke: 0.9pt + with-alpha(col-teal, da),
      )
      cetz.content((vx2 + 1.64, 1.34), text(9.5pt, weight: "bold", fill: with-alpha(col-teal, da))[$b (+1)$])

      // Bbar (-1) badge cleanly in open lower-right space, with subtle leader to bbar.
      cetz.rect(
        (vx2 + 0.90, -1.68),
        (vx2 + 2.48, -1.10),
        radius: 0.16,
        fill: with-alpha(col-slate, 0.14 * da),
        stroke: 0.9pt + with-alpha(col-slate, da),
      )
      cetz.content((vx2 + 1.69, -1.39), text(9.5pt, weight: "bold", fill: with-alpha(col-slate, da))[$overline(b) (-1)$])
      cetz.line(
        (bbx + 0.25, bby + 0.10),
        (vx2 + 0.85, -1.39),
        stroke: (paint: with-alpha(col-slate, 0.55 * da), thickness: 0.75pt, dash: "dotted"),
      )
    }

    // Bottom available-energy gauge: shrinks smoothly from m_Z to sqrt(s').
    let gx0 = -4.15
    let gw = 3.70
    let gy = -2.68
    let frac = lerp(1.0, 0.66, t-isr)
    cetz.rect((gx0, gy - 0.18), (gx0 + gw, gy + 0.18), radius: 0.10, fill: with-alpha(col-border, 0.55), stroke: 0.6pt + col-border)
    cetz.rect(
      (gx0, gy - 0.18),
      (gx0 + gw * frac, gy + 0.18),
      radius: 0.10,
      fill: mix-color(col-gold, col-rust, 0.65 * t-isr),
      stroke: none,
    )
    cetz.content(
      (gx0 + gw + 0.22, gy),
      text(9.3pt, fill: mix-color(col-muted, col-rust, t-isr))[
        #if t-isr < 0.45 [$sqrt(s') = m_Z$] else [$s' = s - 2 sqrt(s) E_gamma$]
      ],
      anchor: "west",
    )

    // Top status readout.
    let status = if u < 0.45 {
      (col-slate, [No photon radiation: on-pole $sqrt(s) = m_Z$])
    } else if u < 1.35 {
      (col-rust, [ISR photon lowers $sqrt(s')$ and boosts $b overline(b)$])
    } else {
      (col-teal, [Dedicated $delta_"ISR"$ for signed flux $->$ $Delta sin^2 theta_W^"eff"$])
    }
    cetz.content((-0.25, 2.94), text(10.3pt, weight: "bold", fill: status.at(0), status.at(1)))
  }

  diagram-card(linnest-draw(
    g,
    unit: 30pt,
    padding: 0.04,
    node-radius: 0.10,
    node-outset: 0,
    node-fill: col-ink,
    node-stroke: none,
    node-style: n => if n.vid == 0 { (fill: with-alpha(col-ink, p-alpha), stroke: none) } else { (fill: col-ink, stroke: none) },
    node-label: none,
    source-style: dispatch-edge-style,
    sink-style: dispatch-edge-style,
    draw-after: overlays,
  ))
}
