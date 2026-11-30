#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink, pos
#import "@local/cetz-linnest:0.5.1": draw

#let threshold-cut(count) = {
  let g = build({
    node(<l>, label: $L$, pos: pos(x: -2.7))
    node(<r>, label: $R$, pos: pos(x: 2.7))
    for _ in range(count) { edge(source(<l>), sink(<r>), particle: "scalar") }
    for y in (-1.6, 1.6) {
      edge(sink(<l>), particle: "scalar", pos: pos(x: -5, y: y))
      edge(source(<r>), particle: "scalar", pos: pos(x: 5, y: y))
    }
  })
  let cut(_, bounds) = draw.line((0, bounds.bottom - 0.3), (0, bounds.top + 0.3),
    stroke: (paint: rgb("#ad412a"), thickness: 0.8pt, dash: "dashed"))
  let plain = (stroke: 0.85pt + rgb("#242429"))
  feynman(g, mode: "amplitude", unit: 10pt,
    style: (node-style: (radius: 0.75, fill: white, stroke: 0.85pt + rgb("#242429"))),
    options: (map: (scalar: (source: plain, sink: plain))),
    draw: (draw-after: cut))
}

#let thresholds() = {
  set text(size: 10pt)
  grid(columns: 2, align: center + horizon, column-gutter: 15pt, row-gutter: 5pt,
    threshold-cut(2), threshold-cut(3),
    [$sqrt(s_"th") = m_1 + m_2$], [$sqrt(s_"th") = m_1 + m_2 + m_3$],
  )
}
