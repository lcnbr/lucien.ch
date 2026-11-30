#import "@preview/lilaq:0.6.0" as lq

// Set k_y = 0 and project (k_z, k_x, k^0) obliquely onto the page.
#let mass-shells() = {
  set text(size: 10pt)
  let energy = 3.2
  let separation = 1.4
  let transverse = calc.sqrt(energy * energy - separation * separation) / 2
  let origin = (0, 0)
  let probe = (separation, energy)
  let ring(theta) = {
    let z = (separation + energy * calc.cos(theta)) / 2
    let x = transverse * calc.sin(theta)
    let t = (energy + separation * calc.cos(theta)) / 2
    (z + 0.2 * x, t - 0.45 * x)
  }
  let curve = lq.linspace(0, 360, num: 121).map(t => ring(t * 1deg))
  let rays = range(0, 360, step: 45).map(t => ring(t * 1deg))
  let upper = rgb("#53667a")
  let lower = rgb("#926148")
  let seam = rgb("#126a64")

  lq.diagram(width: 195pt, height: 148pt, xlim: (-1.6, 3.0), ylim: (-0.38, 3.58),
    grid: none, xaxis: none, yaxis: none,
    ..rays.map(p => lq.line(origin, p, stroke: 0.7pt + lower)),
    ..rays.map(p => lq.line(probe, p, stroke: 0.7pt + upper)),
    lq.plot(curve.map(p => p.first()), curve.map(p => p.last()), mark: none, stroke: 2pt + seam),
    lq.plot((0, separation), (0, energy), mark: "o", mark-size: 4pt, stroke: none, color: rgb("#242429")),
    lq.place(-0.28, -0.10, $0$), lq.place(separation + 0.26, energy + 0.02, $Q$),
  )
}
