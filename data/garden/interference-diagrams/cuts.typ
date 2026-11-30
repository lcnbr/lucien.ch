#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink
#import "@local/cetz-linnest:0.5.1": draw

#let correlator = build({
  node(<start>)
  node(<quark>)
  node(<antiquark>)
  node(<end>)
  edge(<current-in>, sink(<start>), particle: "photon")
  edge(<current-out>, source(<end>), particle: "photon")
  edge(<ul>, source(<start>), sink(<quark>), particle: "fermion")
  edge(<ur>, source(<quark>), sink(<end>), particle: "fermion")
  edge(<lr>, source(<end>), sink(<antiquark>), particle: "fermion")
  edge(<ll>, source(<antiquark>), sink(<start>), particle: "fermion")
  edge(<gluon>, source(<quark>), sink(<antiquark>), particle: "gluon")
})

// The lines crossing each partition are listed from the upper quark to the
// lower antiquark. Their positions come from the solved graph.
#let cut-edges = (
  born-loop: (<ul>, <ll>),
  real-quark: (<ur>, <gluon>, <ll>),
  real-antiquark: (<ul>, <gluon>, <lr>),
  loop-born: (<ur>, <lr>),
)

#let cut-correlator(cuts, unit: 10pt, labels: false) = {
  let rust = rgb("#ad412a")
  let overlay(g, bounds) = {
    let edges = graph.edges(g)
    let nodes = graph.nodes(g)
    let vertex(name) = nodes.find(n => n.name == name).pos
    let line(name) = edges.find(e => e.name == name).pos
    let extend(p, other, reach) = {
      let (dx, dy) = (p.x - other.x, p.y - other.y)
      let length = calc.sqrt(dx * dx + dy * dy)
      (p.x + dx / length * reach, p.y + dy / length * reach)
    }
    for cut in cuts {
      let points = cut-edges.at(cut).map(line)
      if cut == "loop-born" {
        // Both guides cross the upper outgoing line. Place the virtual cut
        // nearer the outgoing current so their intersections remain distinct.
        points = points.map(p => (x: (p.x + vertex(<end>).x) / 2, y: p.y))
      }
      let reach = if labels { 0.55 } else { 1.3 }
      let path = (
        extend(points.first(), points.at(1), reach),
        ..points.map(p => (p.x, p.y)),
        extend(points.last(), points.at(-2), reach),
      )
      draw.line(..path, stroke: (paint: rust, thickness: 0.9pt, dash: "dashed"))
      if labels {
        let state = if cut == "real-quark" { $q thin overline(q) thin g$ } else { $q thin overline(q)$ }
        draw.content((path.last().first(), bounds.bottom - 0.5), text(fill: rust, state))
      }
    }
    if labels {
      let top = vertex(<quark>)
      let bottom = vertex(<antiquark>)
      let gluon = line(<gluon>)
      draw.content((top.x, top.y + 0.5), $q$)
      draw.content((bottom.x, bottom.y - 0.5), $overline(q)$)
      draw.content((gluon.x + 0.47, gluon.y - 0.42), $g$)
      for current in (<current-in>, <current-out>) {
        let p = line(current)
        draw.content((p.x, p.y + 0.5), $gamma^*$)
      }
    }
  }
  feynman(correlator, unit: unit, draw: (draw-after: overlay))
}

#let cut-pair() = {
  set text(size: 10pt)
  cut-correlator(("real-quark", "loop-born"), unit: 20pt, labels: true)
}
