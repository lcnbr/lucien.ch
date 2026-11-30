#import "@preview/lilaq:0.6.0" as lq

// A planar section at k_z = 0. Put the foci -p₁ and p₂ at (-1,1)
// and (1,1); both external energies are then √2 in these units.
#let loci() = {
  let threshold = rgb("#ad412a")
  let collinear = rgb("#126a64")
  let ink = rgb("#242429")
  let guide = 0.55pt + rgb("#9d9d9d")
  let angles = lq.linspace(0, 360, num: 181)
  let xs = angles.map(t => calc.sqrt(2) * calc.cos(t * 1deg))
  let ys = angles.map(t => 1 + calc.sin(t * 1deg))
  set text(size: 11pt)
  lq.diagram(
    width: 285pt, height: 194pt,
    xlim: (-1.9, 1.9), ylim: (-0.34, 2.25),
    xaxis: none, yaxis: none, grid: none,
    lq.line((-1.6, 0), (1.65, 0), stroke: guide),
    lq.line((0, -0.18), (0, 2.12), stroke: guide),
    lq.place(1.7, 0, $k_x$),
    lq.place(0.11, 2.12, $k_y$),
    lq.plot(xs, ys, mark: none, stroke: (paint: threshold, thickness: 1.4pt, dash: "dashed")),
    lq.plot((-1, 0, 1), (1, 0, 1), mark: none, stroke: 1.8pt + collinear),
    lq.plot((-1, 0, 1), (1, 0, 1), stroke: none, mark: "o", mark-size: 5pt, color: ink),
    lq.place(-1, 1.19, $-bold(p)_1$),
    lq.place(1, 1.19, $bold(p)_2$),
    lq.place(0, -0.16, $bold(0)$),
    lq.place(-0.70, 0.46, text(fill: collinear)[$eta_1^-$]),
    lq.place(0.70, 0.46, text(fill: collinear)[$eta_2^-$]),
    lq.place(1.24, 1.81, text(fill: threshold)[$eta_3^+$]),
  )
}
