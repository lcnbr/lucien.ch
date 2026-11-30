#import "@preview/lilaq:0.6.0" as lq

// Each real pole coordinate is k⁻/P⁺. Enlarge the same positive
// regulator in all panels; it enters as ε/(2 |k⁺|) for each line.
#let panel(title, z, transverse-squared, deform: false) = {
  let gluon = transverse-squared / (2 * (1 - z))
  let quark = -transverse-squared / (2 * z)
  let offsets = (-0.22 / (1 - z), 0.22 / z)
  let ink = rgb("#41414c")
  let xs = lq.linspace(-1, 1, num: 100)
  set text(size: 10pt)
  lq.diagram(
    width: 131pt, height: 104pt,
    xlim: (-1, 1), ylim: (-1.35, 1.65), xaxis: none, yaxis: none, grid: none,
    lq.place(0, 1.42, title),
    lq.line((-1, 0), (1, 0), stroke: (paint: gray, thickness: 0.6pt, dash: "dotted")),
    lq.line((0, -0.09), (0, 0.09), stroke: 0.6pt + gray),
    // The open contour passes above the gluon pole and below the quark pole.
    // At the pinch it must thread the infinitesimal gap at the origin.
    lq.plot(xs, xs.map(x => if deform { 0.8 * calc.pow(1 - x*x, 3) }
      else if transverse-squared > 0 { 1.6 * x * calc.pow(1 - x*x, 2) }
      else { 0 }), mark: none, stroke: 1pt + ink),
    lq.plot((gluon,), (offsets.first(),), mark: "o", mark-size: 5.5pt, color: rgb("#ab482a")),
    lq.plot((quark,), (offsets.last(),), mark: "d", mark-size: 5.5pt, color: rgb("#087568")),
    lq.place(gluon - (if deform { 0.22 } else { 0 }), offsets.first() - 0.32, [Gluon]),
    lq.place(quark + (if deform { 0.12 } else { 0 }), offsets.last() + (if deform { -0.32 } else { 0.32 }), [Quark]),
    lq.place(-0.99, -0.72, align: left, text(8pt)[$upright("Re")(k^-)/P^+$]),
    lq.place(0, -1.18, if z < 0 { [$z < 0$] } else { [$0 < z < 1$] }),
  )
}

#let dis-poles = context {
  let panels = (
    panel([Separated · $k_T > 0$], 0.5, 0.55),
    panel([Pinch · $k_T -> 0$], 0.5, 0),
    panel([Deformed contour], -0.5, 0.55, deform: true),
  )
  if target() == "html" {
    html.elem("div", attrs: (
      class: "diagram", style: "display:flex;flex-wrap:wrap;gap:1em;justify-content:center",
      role: "img", "aria-label": "In the first panel a gluon pole lies below the contour and a quark pole lies above. In the second they approach zero from opposite sides. For negative z both poles lie below, and the contour bends above them.",
    ), panels.map(p => html.div(html.frame(p))).join())
  } else {
    align(center, grid(columns: 3, gutter: 5pt, ..panels))
  }
}
