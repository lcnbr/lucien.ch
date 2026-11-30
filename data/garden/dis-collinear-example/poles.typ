#import "@preview/lilaq:0.6.0" as lq

// P is null along the third axis, with k³ = P⁰/2.
// The two positive-energy poles have real parts |k| and P⁰ − |P − k|.
#let transverse-steps = range(11).map(i => {
  let ratio = i / 20
  let gluon = calc.sqrt(0.25 + ratio * ratio)
  (ratio: ratio, gluon: gluon, quark: 1 - gluon, gap: calc.round(2 * gluon - 1, digits: 4))
})

#let pole-plot(step) = {
  let (gluon, quark) = (step.gluon, step.quark)
  let guide = 0.7pt + rgb("#888888")
  let teal = rgb("#087568")
  let rust = rgb("#ab482a")
  set text(size: 12pt)
  lq.diagram(
    width: 300pt, height: 138pt,
    xlim: (0.15, 0.85), ylim: (-2.25, 1.8),
    xaxis: none, yaxis: none, grid: none,
    lq.line((0.15, 0), (0.85, 0), stroke: guide),
    lq.line((quark, 0), (quark, 0.75), stroke: guide),
    lq.line((gluon, 0), (gluon, -0.75), stroke: guide),
    lq.line((quark, 0), (gluon, 0), stroke: 2.5pt + rgb("#41414c")),
    ..(0.25, 0.5, 0.75).map(x => lq.line((x, -0.08), (x, 0.08), stroke: guide)),
    ..(0.25, 0.5, 0.75).map(x => lq.place(x, -1.98, text(10pt, str(x)))),
    lq.plot((quark,), (0.75,), mark: "d", mark-size: 7pt, color: teal),
    lq.plot((gluon,), (-0.75,), mark: "o", mark-size: 7pt, color: rust),
    lq.place(quark, 1.25, text(fill: teal)[Quark · $+i 0$]),
    lq.place(gluon, -1.25, text(fill: rust)[Gluon · $-i 0$]),
    lq.place(0.847, 0.26, align: right, text(10pt)[$upright("Re")(k^0)/P^0$]),
  )
}

#let pole-explorer = context {
  let initial = 8
  if target() != "html" { return pole-plot(transverse-steps.at(initial)) }
  html.elem("div", attrs: (id: "collinear-poles"), {
    html.elem("label", attrs: ("for": "pole-momentum"), [Transverse momentum $k_T/P^0$ ])
    html.elem("output", attrs: (id: "pole-value", style: "margin-inline-start:0.5em"), [0.40])
    html.elem("input", attrs: (type: "range", id: "pole-momentum", min: "0", max: "10",
      value: str(initial), "aria-valuetext": "0.40", style: "width:100%"))
    for (i, step) in transverse-steps.enumerate() {
      let description = if i == 0 {
        "Both poles reach k⁰ = P⁰/2. The quark pole approaches from above the contour and the gluon pole from below."
      } else {
        "The quark pole lies above the real axis to the left of P⁰/2. The gluon pole lies below the real axis to its right. Their horizontal separation is " + str(step.gap) + " times P⁰."
      }
      html.elem("div", attrs: ("data-gap": str(step.gap), "data-ratio": str(step.ratio), ..if i != initial { (hidden: "") }), {
        html.elem("div", attrs: (class: "diagram", style: "margin:0;padding:0",
          role: "img", "aria-label": description), html.frame(pole-plot(step)))
      })
    }
    html.elem("output", attrs: (id: "pole-gap", "aria-live": "polite"), [Real-axis separation · #transverse-steps.at(initial).gap $P^0$])
    html.script(read("poles.js"))
  })
}
