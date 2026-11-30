#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, source, sink
#import "@local/cetz-linnest:0.5.1": draw

// A single chronological ordering supplies all three intermediate states.
#let vertices = (<emit>, <hit>, <absorb>, <hit-right>)
#let spacing = 4.4
#let gluon-depth = -2.3
#let forward = build(default-edge-data: (particle: "q"), {
  for (rank, vertex) in vertices.enumerate() {
    node(vertex, pos: pos(x: rank * spacing, y: 0))
  }
  edge(sink(<emit>), pos: pos(ref: <emit>, dx: -2.1, dy: 0), label: [$P$])
  edge(source(<hit-right>), pos: pos(ref: <hit-right>, dx: 2.1, dy: 0), label: [$P$])
  for (i, momentum) in ($P-k$, $P+q-k$, $P+q$).enumerate() {
    edge(source(vertices.at(i)), sink(vertices.at(i + 1)), pos: pos(y: 0), label: momentum)
  }
  edge(source(<emit>), sink(<absorb>), particle: "gluon",
    pos: pos(y: gluon-depth), label: [$k$])
  edge(sink(<hit>), particle: "photon", pos: pos(ref: <hit>, dy: 2.5), label: [$q$])
  edge(source(<hit-right>), particle: "photon", pos: pos(ref: <hit-right>, dy: 2.5), label: [$q$])
})

#let dis-cut(stage) = {
  assert(stage in ("uncut", "time", "real", "virtual"), message: "Unknown DIS cut stage")
  set text(size: 10pt)
  show link: it => it.body
  let time = stage == "time"
  let guide = if time { rgb("#466485") } else { rgb("#ad412a") }
  let slices = (time: (0, 1, 2), real: (1,), virtual: (2,), uncut: ()).at(stage)
  let guides(_, bounds) = {
    for i in slices {
      // The slice sits just before the next vertex, clear of the edge label.
      let x = (i + 0.87) * spacing
      let bottom = if i < 2 { gluon-depth - 0.45 } else { -0.62 }
      draw.line((x, bottom), (x, 1.70),
        stroke: (paint: guide, thickness: if time { 0.75pt } else { 1.1pt },
          dash: if time { "dotted" } else { "dashed" }))
      let label = if time { $Delta_(#(i + 1))$ } else if i == 1 { [$f'$ ($Delta_2$)] } else { [$f$ ($Delta_3$)] }
      draw.content((x, 2.08), text(9pt, fill: guide, label),
        anchor: if i == 1 { "center" } else { "east" })
    }
    if time {
      let y = bounds.bottom - 0.65
      draw.line((0, y), (3 * spacing, y), stroke: 0.75pt + guide, mark: (end: ">", fill: guide))
      draw.content((3 * spacing + 0.28, y), text(9pt, fill: guide)[time], anchor: "west")
    }
  }
  feynman(forward, unit: 15pt, mode: "generic",
    layouts: ((layout-algo: "force", seed: 21, length-scale: 0.45, depth-scale: 0,
      label-layout: "fixed-gap", internal-label-length-scale: 0.45,
      external-label-length-scale: 0.45, label-steps: 100),),
    draw: (draw-after: guides),
  )
}
