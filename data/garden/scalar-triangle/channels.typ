#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, source, sink

// Legs 1 and 2 enter from the left; legs 3 and 4 leave on the right.
// All panels keep the same exterior order while the interior is laid out
// from its incidence list. A repeated pair denotes two distinct propagators.
#let scalar-panel(name, attachments, lines) = {
  let corners = ((-4.2, 2.2), (-4.2, -2.2), (4.2, 2.2), (4.2, -2.2))
  let g = build({
    for v in lines.flatten().dedup() { node(v) }
    for (a, b) in lines { edge(source(a), sink(b), particle: "scalar") }
    for (i, v) in attachments.enumerate() {
      let (x, y) = corners.at(i)
      edge(if i < 2 { sink(v) } else { source(v) },
        particle: "scalar", pos: pos(x: x, y: y), label: str(i + 1))
    }
  })
  let line = (stroke: 0.85pt + rgb("#242429"))
  stack(dir: ttb, spacing: 2pt,
    align(center, feynman(g, mode: "amplitude", unit: 8pt,
      layouts: ((layout-algo: "force", seed: 21, length-scale: 0.25, depth-scale: 0),),
      options: (map: (scalar: (source: line, sink: line))))),
    align(center, text(9pt, name)),
  )
}

#let channels() = {
  set text(size: 9pt)
  let exchange = ((<a>, <b>),)
  let triangle = ((<a>, <b>), (<b>, <c>), (<c>, <a>), (<c>, <d>))
  let bubble = ((<a>, <b>), (<b>, <c>), (<b>, <c>), (<c>, <d>))
  let box = ((<a>, <b>), (<b>, <c>), (<c>, <d>), (<d>, <a>))
  grid(
    columns: (auto, auto, auto), align: center + horizon,
    column-gutter: 8pt, row-gutter: 9pt,
    scalar-panel([$s = (p_1 + p_2)^2$], (<a>, <a>, <b>, <b>), exchange),
    scalar-panel([$t = (p_1 - p_3)^2$], (<a>, <b>, <a>, <b>), exchange),
    scalar-panel([$u = (p_1 - p_4)^2$], (<a>, <b>, <b>, <a>), exchange),
    scalar-panel([Left vertex], (<a>, <b>, <d>, <d>), triangle),
    scalar-panel([Self-energy], (<a>, <a>, <d>, <d>), bubble),
    scalar-panel([Right vertex], (<d>, <d>, <a>, <b>), triangle),
    scalar-panel([Box · 1243], (<a>, <b>, <d>, <c>), box),
    scalar-panel([Box · 1234], (<a>, <b>, <c>, <d>), box),
    scalar-panel([Box · 1324], (<a>, <c>, <b>, <d>), box),
  )
}
