#import "@preview/lilaq:0.6.0" as lq

#let coalescence() = {
  set text(size: 9.5pt)
  let ink = rgb("#242429")
  let rust = rgb("#ad412a")
  let blue = rgb("#466485")
  let teal = rgb("#126a64")
  let f(u) = u * u
  let xs = lq.linspace(0.75, 2.10, num: 65)
  let line-from(slope, u) = 1 + slope * (u - 1)
  // Each secant passes through (1, 1) and (v, v²), so its slope is v+1.
  let secant(v, style) = lq.line((1, 1), (2.08, line-from(v + 1, 2.08)), stroke: style)
  let sample(u) = lq.plot((u,), (f(u),), mark: "o", mark-size: 4.5pt, color: ink)
  lq.diagram(
    width: 290pt, height: 171pt,
    xlim: (0.72, 2.13), ylim: (0.35, 4.65),
    xlabel: $u = E/E_0$, ylabel: $F(u)$, grid: none,
    lq.plot(xs, xs.map(f), stroke: 1.35pt + ink, mark: none),
    secant(2, (paint: rust, thickness: 1pt, dash: "dashed")),
    secant(1.4, (paint: blue, thickness: 1pt, dash: "dash-dotted")),
    lq.line((0.76, line-from(2, 0.76)), (2.08, line-from(2, 2.08)), stroke: 1pt + teal),
    sample(1), sample(1.4), sample(2),
    lq.place(0.79, 4.29, align: left, text(fill: ink)[$F(u) = u^2$]),
    lq.place(0.79, 3.81, align: left, text(fill: rust)[Secant to $u=2$ · slope $3$]),
    lq.place(0.79, 3.38, align: left, text(fill: blue)[Secant to $u=1.4$ · slope $2.4$]),
    lq.place(0.79, 2.95, align: left, text(fill: teal)[Tangent at $u=1$ · slope $2$]),
  )
}
