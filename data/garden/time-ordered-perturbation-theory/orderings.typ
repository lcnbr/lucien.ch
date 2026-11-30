#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, start, source, sink
#import "@local/cetz-linnest:0.5.1": draw

#let triangle = build({
  for i in range(3) {
    node(id: i, label: text(9pt, str(i + 1)))
    edge(source(i), sink(calc.rem(i + 1, 3)))
  }
})

#let ordering(times) = {
  let ranked = graph.map(triangle, node: v => {
    let rank = times.position(number => number == v.node + 1)
    (pos: pos(x: 2 * (rank - 1), y: start(if rank == 1 { 2 } else { 0 })),)
  })
  feynman(ranked, mode: "generic", unit: 14pt,
    layouts: ((layout-algo: "force", seed: 21, length-scale: 0.22, depth-scale: 0),),
    style: (node-style: (radius: 0.39, fill: white, stroke: 0.65pt + rgb("#242429"))),
    draw: (draw-after: (_, bounds) => {
      for x in (-1, 1) {
        draw.line((x, bounds.bottom - 0.13), (x, bounds.top + 0.13),
          stroke: (paint: rgb("#466485"), thickness: 0.65pt, dash: "dashed"))
      }
    }),
  )
}

#let orderings() = stack(dir: ttb, spacing: 8pt,
  grid(columns: (auto, auto, auto), column-gutter: 12pt, row-gutter: 7pt,
    ..((2, 1, 3), (1, 2, 3), (1, 3, 2), (3, 1, 2), (3, 2, 1), (2, 3, 1)).map(ordering),
  ),
  align(center, text(10pt, fill: rgb("#466485"))[Increasing vertex time $arrow.r$]),
)
