#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink

// One pair of oppositely oriented fermion propagators closes each hard
// polarization loop. Join successive loops with soft gluon propagators.
#let ring(insertions) = {
  let g = build({
    for i in range(2 * insertions) { node(id: i) }
    for i in range(insertions) {
      let a = 2 * i
      let b = a + 1
      let next = calc.rem(b + 1, 2 * insertions)
      edge(source(a), sink(b), particle: "fermion")
      edge(source(b), sink(a), particle: "fermion")
      edge(source(b), sink(next), particle: "gluon")
    }
  })
  feynman(g, mode: "generic", unit: 10pt)
}

#let ring-screening() = {
  set text(size: 10pt)
  grid(columns: 2, align: center + horizon, column-gutter: 16pt, row-gutter: 4pt,
    ring(2), ring(3),
    [Two insertions], [Three insertions],
  )
}
