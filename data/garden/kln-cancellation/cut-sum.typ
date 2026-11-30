#import "/data/garden/interference-diagrams/cuts.typ": cut-correlator

#let cut-sum() = {
  set text(size: 9pt)
  let panel(cut, state) = stack(dir: ttb, spacing: 4pt,
    align(center, state),
    align(center, cut-correlator((cut,))),
  )
  grid(columns: 2, column-gutter: 16pt, row-gutter: 10pt, align: center + top,
    panel("born-loop", [Born × loop]),
    panel("real-quark", [$q$ emits on the left]),
    panel("real-antiquark", [$overline(q)$ emits on the left]),
    panel("loop-born", [Loop × Born]),
  )
}
