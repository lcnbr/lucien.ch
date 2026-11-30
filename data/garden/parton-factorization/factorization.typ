#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink

// Two orderings of the tree amplitude for γ* q -> q g. The momentum labels
// refer to the strict collinear limits with the incoming parton p = ξP.
#let splitting(before: true) = {
  let first = if before { <split> } else { <hard> }
  let last = if before { <hard> } else { <split> }
  build({
    // Display the two orders on the same beam axis. The template places
    // the external particles and routes all five propagators.
    node(first, pos: graph.pos(x: -3, y: graph.group("quark-line")))
    node(last, pos: graph.pos(x: 3, y: graph.group("quark-line")))
    edge(<probe>, sink(<hard>), particle: "photon", label: [$gamma^*$])
    edge(<parent>, sink(first), particle: "fermion", label: [$p$])
    edge(<internal>, source(first), sink(last), particle: "fermion")
    edge(<q>, source(last), particle: "fermion", label: [quark])
    edge(<g>, source(<split>), particle: "gluon", label: [gluon])
  })
}

#let factorization() = {
  set text(size: 9pt)
  let panel(before) = feynman(splitting(before: before), unit: 6.8pt,
    layouts: ((layout-algo: "force"),))
  grid(columns: 2, column-gutter: 13pt, row-gutter: 4pt, align: center + horizon,
    [Beam-collinear radiation], [Final-state splitting],
    panel(true), panel(false),
    [Hard vertex receives $z p$.], [Hard vertex receives $p$.],
  )
}
