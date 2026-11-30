#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink

#let triangle(contracted: false) = {
  set text(size: 10pt)
  let pair = 1pt + rgb("#126a64")
  let hard = 1.8pt + rgb("#ad412a")
  let ink = 0.9pt + rgb("#242429")

  // Contraction identifies the endpoints of the hard quark. Its incident
  // photon and quark attach to the merged vertex with their momenta intact.
  let hit = if contracted { <merge> } else { <hit> }
  let g = build({
    node(<emit>)
    node(<merge>)
    if not contracted {
      node(<hit>)
      edge(source(<hit>), sink(<merge>), particle: "fermion", label: $P+q-k$, style: (stroke: hard))
    }
    edge(sink(<emit>), pos: graph.pos(x: -5.2, y: 0), particle: "fermion", label: $P$, style: (stroke: ink))
    edge(source(<emit>), sink(hit), particle: "fermion", label: $P-k$, style: (stroke: pair))
    edge(source(<emit>), sink(<merge>), particle: "gluon", label: $k$, style: (stroke: pair))
    edge(sink(hit), pos: graph.pos(x: if contracted { 1.5 } else { 0 }, y: 4), particle: "photon", label: $q$, style: (stroke: ink))
    edge(source(<merge>), pos: graph.pos(x: 5.2, y: 0), particle: "fermion", label: $P+q$, style: (stroke: ink))
  })
  feynman(g, mode: "amplitude", unit: 12pt,
    layouts: ((layout-algo: "force", seed: 21, length-scale: 0.32, depth-scale: 0),))
}

#let reduction = grid(columns: 2, gutter: 12pt, align: center + horizon,
  triangle(), triangle(contracted: true),
)
