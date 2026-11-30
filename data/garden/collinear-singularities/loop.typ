#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, source, sink
#import "@local/cetz-linnest:0.5.1": draw

#let self-energy-loop() = {
  set text(size: 12pt)
  let insertion = build(default-edge-data: (particle: "fermion"), {
    node(<emit>, pos: pos(x: -2.6, y: 0))
    node(<absorb>, pos: pos(x: 2.6, y: 0))
    edge(<incoming>, sink(<emit>), pos: pos(x: -5.3, y: 0), label: [$P$])
    edge(<quark>, source(<emit>), sink(<absorb>), pos: pos(x: 0, y: 0),
      label: [$p = P - k$], label-pos: (0, -0.8))
    edge(<gluon>, source(<emit>), sink(<absorb>), pos: pos(x: 0, y: 2.2),
      label: [$k$], label-pos: (0, 3.0), particle: "gluon")
    edge(<outgoing>, source(<absorb>), pos: pos(x: 5.3, y: 0), label: [$P$])
  })

  feynman(insertion, mode: "generic", unit: 16pt,
    draw: (draw-after: (_, bounds) => {
      let blue = rgb("#466485")
      // A time slice between emission and absorption meets the quark and gluon.
      draw.line((-1.55, -0.45), (-1.55, 2.35),
        stroke: (paint: blue, thickness: 0.8pt, dash: "dashed"))
    }),
  )
}
