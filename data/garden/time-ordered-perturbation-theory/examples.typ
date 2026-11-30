#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, pos, source, sink
#import "@local/cetz-linnest:0.5.1": draw

#let line = (stroke: 0.85pt + rgb("#242429"))
#let scalar-options = (map: (scalar: (source: line, sink: line)))
#let layout-pass = ((layout-algo: "force", seed: 21, length-scale: 0.25, depth-scale: 0),)

// The two-point graph in IMG_5437. External momentum enters at vertex 1
// and leaves at 4. In the ordered panels we draw only internal lines so
// the number of intersections with a guide is the intermediate multiplicity.
#let internal = ((1, 2), (1, 3), (2, 3), (2, 4), (3, 4))
#let ordered(times) = {
  let x(v) = 2.5 * times.position(i => i == v) - 3.75
  let g = build({
    for v in range(1, 5) { node(id: v - 1, pos: pos(x: x(v)), label: text(8pt, str(v))) }
    for (a, b) in internal {
      edge(source(a - 1), sink(b - 1), particle: "scalar",
        pos: pos(x: (x(a) + x(b)) / 2))
    }
  })
  let slice-style = (thickness: 0.7pt, dash: "dashed", paint: rgb("#466485"))
  feynman(g, mode: "generic", layouts: layout-pass, unit: 10pt,
    options: scalar-options, style: (node-style: (radius: 0.55, fill: white, stroke: 0.65pt + rgb("#242429"))),
    draw: (draw-after: (_, bounds) => {
      for (i, at-x) in (-2.5, 0, 2.5).enumerate() {
        let left = times.slice(0, i+1)
        let count = internal.filter(pair =>
          (pair.first() in left) != (pair.last() in left)).len()
        draw.line((at-x, bounds.bottom - 0.2), (at-x, bounds.top + 0.2), stroke: slice-style)
        draw.content((at-x, bounds.bottom - 0.65), text(8.5pt, fill: slice-style.paint, str(count)))
      }
    }),
  )
}

#let two-loop-panel() = {
  let g = build({
    let top = (<a>, <b>, <c>)
    let bottom = (<d>, <e>, <f>)
    for v in top + bottom { node(v) }
    for row in (top, bottom) {
      for (a, b) in row.zip(row.slice(1)) {
        edge(source(a), sink(b), particle: "scalar")
      }
    }
    for (a, b) in top.zip(bottom) { edge(source(a), sink(b), particle: "scalar") }
    for (row, y) in ((top, 2.2), (bottom, -2.2)) {
      edge(sink(row.first()), pos: pos(x: -5.5, y: y), particle: "scalar")
      edge(source(row.last()), pos: pos(x: 5.5, y: y), particle: "scalar")
    }
  })
  feynman(g, mode: "amplitude", layouts: layout-pass, unit: 9pt, options: scalar-options)
}

#let examples() = {
  set text(size: 10pt)
  stack(dir: ttb, spacing: 8pt,
    grid(columns: (auto, auto), column-gutter: 15pt, row-gutter: 4pt, align: center + horizon,
      block(ordered((1, 2, 3, 4))), block(ordered((4, 1, 3, 2))),
      [$t_1 < t_2 < t_3 < t_4$], [$t_4 < t_1 < t_3 < t_2$]),
    align(center, two-loop-panel()),
    align(center, [Six vertices, $6! = 720$ time orderings]),
  )
}
