#import "@preview/lilaq:0.6.0" as lq

// In a meridional section, take the radial origin at the ellipse centre.
// The ray at angle θ meets the ellipse at r = [(cos θ/a)²+(sin θ/b)²]^(-1/2).
#let radial-root() = {
  set text(size: 10pt)
  let a = 1.75
  let b = 0.85
  let theta = 32deg
  let c = calc.cos(theta)
  let s = calc.sin(theta)
  let r = 1 / calc.sqrt((c/a)*(c/a) + (s/b)*(s/b))
  let angles = lq.linspace(0, 360, num: 121)
  let teal = rgb("#126a64")
  let rust = rgb("#ad412a")
  lq.diagram(width: 216pt, height: auto, aspect-ratio: 1,
    xlim: (-1.98, 2), ylim: (-1.02, 1.08), grid: none, xaxis: none, yaxis: none,
    lq.plot(angles.map(q => a * calc.cos(q * 1deg)), angles.map(q => b * calc.sin(q * 1deg)),
      mark: none, stroke: 1.2pt + teal),
    lq.line((0, 0), (1.9*c, 1.9*s), stroke: 0.85pt + black),
    lq.plot((0,), (0,), mark: "o", mark-size: 4pt, color: black),
    lq.plot((r*c,), (r*s,), mark: "o", mark-size: 5pt, color: rust),
    lq.place(-0.1,-0.16, $bold(s)$),
    lq.place(0.55,0.16, $e^t$),
    lq.place(r*c + 0.30, r*s + 0.03, text(fill: rust)[$t^*$]),
    lq.place(1.70,0.92, $hat(bold(n))$),
    lq.place(-0.88,0.39, text(fill: teal)[$eta < 0$]),
    lq.place(-1.13,0.84, text(fill: teal)[$eta = 0$]),
  )
}
