// Lay out each connected group separately so isolated pages cannot pull the
// linked notes together when the browser fits the graph to its viewport.
#let group-layout(ids, pairs) = {
  if ids.len() == 1 {
    return (width: 1, height: 1, points: ((id: ids.first(), x: 0.5, y: 0.5),))
  }

  import "/lib/linnest.typ": graph, layout
  let g = graph.build({
    for id in ids { graph.node(label(id)) }
    for (a, b) in pairs { graph.edge(graph.source(label(a)), graph.sink(label(b))) }
  })
  let placed = graph.nodes(layout(g,
    solver: (algorithm: "force", seed: 2, steps: 40, epochs: 6),
    labels: (steps: 0),
  ))
  let xs = placed.map(n => n.pos.x)
  let ys = placed.map(n => -n.pos.y)
  if calc.max(..ys) - calc.min(..ys) > calc.max(..xs) - calc.min(..xs) {
    (xs, ys) = (ys, xs)
  }
  let left = calc.min(..xs)
  let top = calc.min(..ys)
  let width = calc.max(..xs) - left
  let height = calc.max(..ys) - top
  // Give each group space in proportion to its note count. The inset also
  // keeps two groups apart when either happens to be a single row or column.
  let scale = calc.sqrt(ids.len() / (calc.max(1, width) * calc.max(1, height, width / 3)))
  let points = placed.enumerate().map(((i, n)) => (
    id: str(n.name), x: (xs.at(i) - left) * scale + 0.5, y: (ys.at(i) - top) * scale + 0.5,
  ))
  (width: width * scale + 1, height: height * scale + 1, points: points)
}

#let position-nodes(nodes, links) = {
  if nodes.len() == 0 { return () }
  let ids = nodes.map(n => n.id).sorted()
  // Link direction matters to readers. For the layout, a reciprocal link
  // describes the same spring, and a self-link adds no distance constraint.
  let pairs = links.filter(l => l.source != l.target)
    .map(l => (l.source, l.target).sorted()).dedup().sorted()
  let neighbours = ids.map(id => (id, ())).to-dict()
  for (a, b) in pairs {
    neighbours.at(a).push(b)
    neighbours.at(b).push(a)
  }

  let seen = (:)
  let groups = ()
  for id in ids {
    if id in seen { continue }
    let group = (id,)
    seen.insert(id, true)
    let i = 0
    while i < group.len() {
      for other in neighbours.at(group.at(i)) {
        if other not in seen {
          seen.insert(other, true)
          group.push(other)
        }
      }
      i += 1
    }
    groups.push(group-layout(group, pairs.filter(p => p.first() in group)))
  }

  let row-width = calc.sqrt(1.8 * groups.map(g => g.width * g.height).sum())
  let x = 0
  let y = 0
  let row-height = 0
  let positions = (:)
  for g in groups.sorted(key: g => -g.height) {
    if x > 0 and x + g.width / 2 > row-width {
      x = 0
      y += row-height
      row-height = 0
    }
    for p in g.points {
      positions.insert(p.id, (x: calc.round(x + p.x, digits: 4), y: calc.round(y + p.y, digits: 4)))
    }
    x += g.width
    row-height = calc.max(row-height, g.height)
  }
  nodes.map(n => n + positions.at(n.id))
}
