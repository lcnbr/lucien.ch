#import "@preview/lilaq:0.6.0" as lq
#import "@preview/tiptoe:0.4.0" as tiptoe

#let deformations() = {
  set text(size: 10pt)
  let ink = rgb("#242429")
  let axis = 0.6pt + rgb("#74747b")
  let safe = 1.25pt + rgb("#126a64")
  let large = (paint: rgb("#ad412a"), thickness: 1.15pt, dash: "dashed")

  // z_λ(x) = x − i λ h(x). At x = bₓ the second pole lies on z₁.
  let a = 2
  let radius = 1.6
  let bump(x) = calc.pow(calc.max(0, 1 - calc.pow((x - a) / radius, 2)), 3)
  let bx = a + 0.5
  let by = -bump(bx)
  let xs = lq.linspace(a - radius, a + radius, num: 161)
  let contour(lambda, style) = lq.plot(xs, xs.map(x => -lambda * bump(x)),
    mark: none, stroke: style)

  let plot = lq.diagram(
    width: 265pt, height: 135pt, xlim: (-0.12, 4.2), ylim: (-1.63, 0.58),
    grid: none, xaxis: none, yaxis: none,
    lq.line((0, -1.55), (0, 0.47), stroke: axis, tip: tiptoe.stealth),
    lq.line((0, 0), (4.15, 0), stroke: axis, tip: tiptoe.stealth),
    lq.place(0.11, 0.46, align: left, $upright("Im") z$),
    lq.place(4.12, 0.17, align: right, $upright("Re") z$),
    contour(0.5, safe), contour(1.5, large),
    // The ordinate of this pole is enlarged to make its side of the axis visible.
    lq.plot((a,), (0.10,), mark: "x", mark-size: 6.5pt, color: ink),
    lq.place(a, 0.34, $a + i 0$),
    lq.line((bx, 0.5 * by), (bx, by + 0.08), stroke: 0.6pt + ink, tip: tiptoe.stealth),
    lq.plot((bx,), (by,), mark: "x", mark-size: 6.5pt, color: ink),
    lq.place(bx - 0.11, by, align: right, [$b$ at $lambda=1$]),
  )
  let key(style, body) = box[
    #box(width: 16pt, baseline: -3pt, line(length: 16pt, stroke: style))
    #body
  ]
  stack(dir: ttb, spacing: 6pt,
    plot,
    align(center, grid(columns: (auto, auto), column-gutter: 16pt,
      key(safe, [$lambda = 0.5$ · admissible]),
      key(large, [$lambda = 1.5$ · crosses $b$ en route]),
    )),
  )
}
