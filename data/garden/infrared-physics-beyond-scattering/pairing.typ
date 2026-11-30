#import "@preview/lilaq:0.6.0" as lq

#let pairing() = {
  set text(size: 10pt)
  let samples = lq.linspace(-2.4, 2.4, num: 181)
  let gap = rgb("#126a64")
  let normal = rgb("#646475")
  lq.diagram(width: 236pt, height: 135pt,
    xlim: (-2.6, 2.6), ylim: (-0.07, 2.87),
    xlabel: $xi_bold(k) slash abs(Delta)$,
    ylabel: $E_bold(k) slash abs(Delta)$, grid: none,
    lq.plot(samples, samples.map(calc.abs), mark: none, stroke: (paint: normal, thickness: 1pt, dash: "dashed")),
    lq.plot(samples, samples.map(x => calc.sqrt(1 + x*x)), mark: none, stroke: 1.5pt + gap),
    lq.line((0, 0), (0, 1), stroke: (paint: gap, thickness: 0.7pt, dash: "dotted")),
    lq.plot((0,), (1,), mark: "o", mark-size: 4pt, color: gap),
    lq.place(-0.09, 0.56, align: right, text(fill: gap)[gap]),
    lq.place(0, 1.27, text(fill: gap)[paired]),
    lq.place(1.78, 1.38, text(fill: normal)[normal]),
  )
}
