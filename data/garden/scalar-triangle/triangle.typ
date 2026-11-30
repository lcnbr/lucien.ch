#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, sink, source

#let triangle-graph() = {
  set text(size: 10pt)
  let g = build({
    for i in range(3) { node(id: i, label: text(8.5pt, str(i + 1))) }
    for (i, momentum) in ($p_1$, $p_2$, $p_3 = -p_1 - p_2$).enumerate() {
      edge(sink(i), particle: "scalar", label: momentum)
    }
    for (from, to, momentum) in (
      (0, 2, $q_1 = k + p_1$),
      (1, 0, $q_2 = k$),
      (2, 1, $q_3 = k - p_2$),
    ) {
      edge(source(from), sink(to), particle: "scalar", label: momentum)
    }
  })
  // Arrows mark the momentum routing of the scalar propagators.
  let ink = rgb("#242429")
  let arrowed = (stroke: 0.9pt + ink, mark: (end: ">", scale: 0.85), mark-position: "center")
  feynman(g, mode: "generic", unit: 15pt,
    style: (node-style: (radius: 0.5, fill: white, stroke: 0.6pt + ink)),
    options: (map: (scalar: (source: arrowed, sink: arrowed))),
  )
}
