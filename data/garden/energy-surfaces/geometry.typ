#import "@preview/lilaq:0.6.0" as lq

#let geometry() = {
  set text(size: 10pt)
  let ratios = (1.6, 1.25, 1.05)
  let styles = (
    (paint: rgb("#41414c"), thickness: 1pt),
    (paint: rgb("#466485"), thickness: 1pt, dash: "dashed"),
    (paint: rgb("#ad412a"), thickness: 1.2pt, dash: "dotted"),
  )
  let segment = 2.4pt + rgb("#126a64")
  let angles = lq.linspace(0, 2 * calc.pi, num: 181)

  // Coordinates in units of |Q|, with Q along z. Both foci stay fixed.
  let contours = ratios.zip(styles).map(((r, style)) => {
    let a = r / 2
    let b = calc.sqrt(r*r - 1) / 2
    lq.plot(angles.map(t => 0.5 + a * calc.cos(t)), angles.map(t => b * calc.sin(t)),
      mark: none, stroke: style)
  })
  let plot = lq.diagram(
    width: 185pt, height: auto, aspect-ratio: 1,
    xlim: (-0.45, 1.45), ylim: (-0.73, 0.73), grid: none,
    xlabel: $k_z slash abs(arrow(Q))$, ylabel: $k_x slash abs(arrow(Q))$,
    ..contours,
    lq.line((0, 0), (1, 0), stroke: segment),
    lq.plot((0, 1), (0, 0), mark: "o", mark-size: 4.5pt, color: rgb("#242429"), stroke: none),
  )
  let keys = (ratios + (1,)).zip(styles + (segment,)).map(((r, style)) =>
    box[#box(width: 12pt, baseline: -3pt, line(length: 12pt, stroke: style)) #str(r)])
  stack(dir: ttb, spacing: 8pt,
    align(center, plot),
    grid(columns: (auto,) * 5, column-gutter: 8pt, align: horizon,
      $Q^0 slash abs(arrow(Q))$, ..keys),
  )
}
