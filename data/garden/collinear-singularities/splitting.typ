#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, source, sink
#import "@local/cetz-linnest:0.5.1": draw

#let splitting(half-angle) = {
  set text(size: 9pt)
  let end-x = 6
  let end-y = end-x * calc.tan(half-angle)
  let splitting = build(default-edge-data: (particle: "fermion"), {
    node(<vertex>, pos: pos(x: 0, y: 0))
    edge(<parent>, sink(<vertex>), pos: pos(x: -4, y: 0), label: [$q(P)$])
    edge(<quark>, source(<vertex>), pos: pos(x: end-x, y: end-y), label: [$q(p)$])
    edge(<gluon>, source(<vertex>), pos: pos(x: end-x, y: -end-y), label: [$g(k)$], particle: "gluon")
  })

  feynman(splitting, mode: "generic", unit: 12pt,
    draw: (draw-after: (_, bounds) => {
      let radius = if half-angle < 10deg { 3.6 } else { 1.6 }
      let blue = rgb("#1f5fa8")
      draw.arc((0, 0), anchor: "origin", start: -half-angle, stop: half-angle,
        radius: radius, stroke: 0.65pt + blue)
      draw.content((radius + 0.3, 0), text(fill: blue)[$theta$], anchor: "west")
    }),
  )
}
