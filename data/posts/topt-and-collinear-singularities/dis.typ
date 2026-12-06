#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, source, sink
#import "@local/cetz-linnest:0.5.1": draw

#let dis-setup() = {
  set text(size: 10pt)
  show link: it => it.body
  let vertices = (<A>, <B>, <C>, <D>)
  let spacing = 5.7
  let graph = build(default-edge-data: (particle: "q"), {
    for (i, v) in vertices.enumerate() {
      node(v, pos: pos(x: i * spacing, y: 0))
    }
    edge(sink(<A>), pos: pos(ref: <A>, dx: -2, dy: 0), label: $P$)
    for (i, route) in ($Q_1 = P - k$, $Q_2 = P + q - k$, $Q_3 = P + q$).enumerate() {
      edge(source(vertices.at(i)), sink(vertices.at(i + 1)), pos: pos(y: 0), label: route)
    }
    edge(source(<D>), pos: pos(ref: <D>, dx: 2, dy: 0), label: $P$)
    edge(source(<A>), sink(<C>), particle: "gluon", pos: pos(y: -2.6), label: $Q_4 = k$)
    edge(sink(<B>), particle: "photon", pos: pos(ref: <B>, dy: 2.5), label: $q$)
    edge(source(<D>), particle: "photon", pos: pos(ref: <D>, dy: 2.5), label: $q$)
  })
  let ink = rgb("#242429")
  let mark-slices(_, bounds) = {
    for (i, name) in ("A", "B", "C", "D").enumerate() {
      draw.content((i * spacing, 0), text(size: 8pt, fill: ink, weight: "bold", name))
    }
    for (i, label) in ([after A], $f'$, $f$).enumerate() {
      let x = (i + if i == 0 { 0.75 } else { 0.83 }) * spacing
      let color = if i == 0 { rgb("#665071") } else { rgb("#147367") }
      draw.line((x, if i < 2 { -3.15 } else { -0.77 }), (x, 0.60),
        stroke: (paint: color, thickness: 0.85pt, dash: if i == 0 { "dotted" } else { "dashed" }))
      draw.content((x, 0.73), text(size: 9pt, fill: color, label), anchor: "south")
    }
    let y = bounds.bottom - 0.72
    draw.line((0, y), (3 * spacing, y), stroke: 0.65pt + ink,
      mark: (end: ">", fill: ink))
    draw.content((3 * spacing + 0.27, y), text(size: 9pt)[time], anchor: "west")
  }
  feynman(graph, unit: 14pt, mode: "generic",
    style: (node-style: (radius: 0.36, fill: white, stroke: 0.65pt + ink)),
    layouts: ((layout-algo: "force", seed: 21, length-scale: 0.45, depth-scale: 0,
      label-layout: "fixed-gap", internal-label-length-scale: 0.6,
      external-label-length-scale: 0.6, label-steps: 100),),
    draw: (draw-after: mark-slices),
  )
}
