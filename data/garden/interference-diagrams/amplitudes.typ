#import "/lib/gammaloop.typ": feynman, graph
#import graph: build, node, edge, source, sink

// The physical initial/final legs set the two sides of the layout; the
// antiquark and positron arrows point opposite to the physical momentum flow.
#let annihilation(kind) = {
  let on-quark = kind in ("quark", "loop")
  let on-antiquark = kind in ("antiquark", "loop")
  build({
    node(<leptons>)
    node(<current>)
    edge(<electron>, sink(<leptons>), particle: "fermion", label: [$e^-$])
    edge(<positron>, sink(<leptons>), particle: "fermion", orientation: "reversed", label: [$e^+$])
    edge(<photon>, source(<leptons>), sink(<current>), particle: "photon")
    if on-quark {
      node(<qg>)
      edge(<q-internal>, source(<current>), sink(<qg>), particle: "fermion")
    }
    if on-antiquark {
      node(<qbg>)
      edge(<qb-internal>, source(<qbg>), sink(<current>), particle: "fermion")
    }
    edge(<q>, source(if on-quark { <qg> } else { <current> }), particle: "fermion", label: [$q$])
    if kind in ("quark", "antiquark") {
      edge(<g>, source(if on-quark { <qg> } else { <qbg> }), particle: "gluon",
        spring-length: 1.5, label: [$g$])
    } else if kind == "loop" {
      edge(<g>, source(<qg>), sink(<qbg>), particle: "gluon")
    }
    edge(<qb>, source(if on-antiquark { <qbg> } else { <current> }),
      orientation: "reversed", particle: "fermion", label: [$overline(q)$])
  })
}

#let amplitudes() = {
  set text(size: 9pt)
  let panel(kind, title) = stack(dir: ttb, spacing: 3pt,
    align(center, title),
    align(center, feynman(annihilation(kind), unit: 11pt)),
  )
  grid(columns: 2, column-gutter: 14pt, row-gutter: 9pt, align: center + top,
    panel("born", [Born]), panel("loop", [Virtual exchange]),
    panel("quark", [Emission from $q$]), panel("antiquark", [Emission from $overline(q)$]),
  )
}
