#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink
#import "@local/cetz-linnest:0.5.1": draw

// Spinless charged particles with a photon carrying momentum into line 1.
// The same external states dress the direct and crossed two-exchange graphs.
#let exchange(kind) = {
  let tree = kind == "tree"
  let out1 = if tree { <first> } else { <first-out> }
  let out2 = if tree { <second> } else { <second-out> }
  build({
    node(<first>)
    node(<second>)
    edge(sink(<first>), label: if tree { $p_1$ })
    edge(sink(<second>), label: if tree { $p_2$ })
    edge(source(out1), label: if tree { $p_1+q$ })
    edge(source(out2), label: if tree { $p_2-q$ })
    if tree {
      edge(source(<second>), sink(<first>), particle: "photon", label: $q$)
    } else {
      node(out1)
      node(out2)
      edge(<matter-1>, source(<first>), sink(out1))
      edge(<matter-2>, source(<second>), sink(out2))
      let targets = if kind == "crossed" { (out1,<first>) } else { (<first>,out1) }
      for (from,to) in (<second>,out2).zip(targets) {
        edge(source(from), sink(to), particle: "photon")
      }
    }
  })
}

#let impulse() = {
  set text(size: 9pt)
  let cut(g, _) = {
    let (a, b) = (<matter-1>, <matter-2>).map(id => graph.edges(g).find(e => e.name == id).pos)
    let along(t) = (a.x + t * (b.x - a.x), a.y + t * (b.y - a.y))
    draw.line(along(-0.35), along(1.35),
      stroke: (paint: rgb("#ad412a"), thickness: 0.9pt, dash: "dashed"))
  }
  let panel(kind, title) = stack(dir: ttb, spacing: 3pt, align(center, title),
    align(center, feynman(exchange(kind), unit: 6pt,
      draw: if kind == "cut" { (draw-after: cut) } else { (:) })))
  grid(columns: 2, column-gutter: 15pt, row-gutter: 9pt, align: center + horizon,
    panel("tree", [One exchange]), panel("cut", [Cut box]),
    panel("direct", [Direct box]), panel("crossed", [Crossed box]),
  )
}
