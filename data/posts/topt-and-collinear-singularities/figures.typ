#import "diagram.typ": diagram, proofs

#let groups = (
  ("Adjacent cuts in ABCD", ("AB|CD", "ABC|D")),
  ("Adjacent cuts in BACD", ("BA|CD", "BAC|D")),
  ("Two further terms with the incoming pole", ("AB|DC", "ACB|D")),
  ("Four regular terms", ("BA|DC", "BCA|D", "CAB|D", "CBA|D")),
)
#let energies = (
  emr: (e1: $E_1$, e2: $E_2$, e3: $E_3$, e4: $E_4$),
  lmb: (
    e1: $abs(bold(P) - bold(k))$,
    e2: $abs(bold(P) + bold(q) - bold(k))$,
    e3: $abs(bold(P) + bold(q))$,
    e4: $abs(bold(k))$,
  ),
)
#let gaps-for(rep) = {
  let (e1, e2, e3, e4) = energies.at(rep)
  (
    A: $P^0 - #e1 - #e4$, B: $q^0 - #e1 - #e2$, C: $-#e2 - #e3 - #e4$,
    AB: $P^0 + q^0 - #e2 - #e4$, AC: $P^0 - #e1 - #e2 - #e3$,
    BC: $q^0 - #e1 - #e3 - #e4$, ABC: $P^0 + q^0 - #e3$, ABD: $-#e2 - #e3 - #e4$,
  )
}
#let integrated-gaps-for(rep) = {
  let (e1, e2, e3, e4) = energies.at(rep)
  (
    real: (B: $#e4 - P^0 - #e1$),
    virtual: (B: $#e3 - P^0 - #e1 - #e2$, BC: $-P^0 - #e1 - #e4$),
  )
}
#let outgoing-for(rep) = {
  let (e2, e3, e4) = energies.at(rep)
  $#e2 + #e4 - #e3$
}
#let slices(term, integrated: false, rep: "emr") = {
  let cut = term.position("|")
  let order = term.replace("|", "")
  let gaps = gaps-for(rep)
  let integrated-gaps = integrated-gaps-for(rep)
  let outgoing = outgoing-for(rep)
  let factors = ()
  for i in range(1, 4) {
    let prefix = order.slice(0, i).clusters().sorted().join()
    let pole = if i < cut { $+i 0$ } else { $-i 0$ }
    if i == cut {
      if not integrated { factors.push(("cut-factor", $2 pi delta(#gaps.at(prefix))$)) }
    } else {
      let is-outgoing = (cut == 2 and prefix == "ABC") or (cut == 3 and prefix == "AB")
      let color = if is-outgoing { "out-factor" } else if prefix == "A" { "in-factor" } else { "" }
      let gap = gaps.at(prefix)
      if integrated {
        let mode = if cut == 2 { "real" } else { "virtual" }
        gap = integrated-gaps.at(mode).at(prefix, default: gap)
      }
      let factor = if integrated and is-outgoing {
        if cut == 2 { $+1 / (#outgoing - i 0)$ } else { $-1 / (#outgoing - i 0)$ }
      } else { $1 / (#gap #pole)$ }
      factors.push((color, factor))
    }
  }
  factors
}
#let order-label(term) = term.replace("|", " | ")
#let cut-label(term) = if term.position("|") == 2 { "real f′" } else { "virtual f" }
#let setting(title, name, value, attr, checked: false, type: "radio") = html.elem("label", {
  html.elem("input", attrs: (type: type, name: name, value: value, ..attr, ..if checked { (checked: "") }))
  [ #title]
})
#let rep-switch(name) = html.span(class: "topt-rep-switch", role: "radiogroup", aria-label: "Momentum notation", {
  html.elem("label", attrs: (title: "Edge-momentum representation (edges 1–4, energies E₁…E₄)"), {
    html.elem("input", attrs: (type: "radio", name: name, value: "emr", "data-rep": "emr", checked: ""))
    html.span([EMR])
  })
  html.elem("label", attrs: (title: "Loop-momentum basis (explicit P, q, and loop momentum k)"), {
    html.elem("input", attrs: (type: "radio", name: name, value: "lmb", "data-rep": "lmb"))
    html.span([LMB])
  })
})
#let rep(emr, lmb) = context {
  if target() != "html" { return emr }
  html.span(class: "topt-prose rep-emr", emr)
  html.span(class: "topt-prose rep-lmb", lmb)
}
#let rep-block(emr, lmb) = context {
  if target() != "html" { return emr }
  html.div(class: "topt-prose rep-emr", emr)
  html.div(class: "topt-prose rep-lmb", lmb)
}
#let rep-in-widget(emr, lmb) = {
  html.span(class: "rep-emr", emr)
  html.span(class: "rep-lmb", lmb)
}
#let css() = html.elem("style", read("figures.css"))
#let sync-script = "(() => { const sync = (rep) => { document.querySelectorAll('input[data-rep]').forEach((el) => { el.checked = el.dataset.rep === rep; }); }; document.addEventListener('change', (e) => { const rep = e.target && e.target.dataset && e.target.dataset.rep; if (rep) sync(rep); }); })();"
#let rep-bar() = context {
  if target() != "html" { return none }
  css()
  html.div(class: "topt-rep-bar", role: "region", aria-label: "Momentum notation", {
    html.span(class: "topt-rep-label", [Notation])
    rep-switch("topt-rep-top")
    html.span(class: "topt-rep-note topt-prose rep-emr", [Edge-momentum representation: edges $1$–$4$ and energies $E_1 dots E_4$.])
    html.span(class: "topt-rep-note topt-prose rep-lmb", [Loop-momentum basis: explicit momenta in $P$, $q$, and loop momentum $k$.])
  })
  html.script(sync-script)
}
#let ordering(term) = html.div(class: "topt-term", {
  html.div(class: "topt-term-title", order-label(term) + " · " + cut-label(term))
  diagram(term)
  for rep-name in ("emr", "lmb") {
    for integrated in (false, true) {
      let mode = if integrated { "on-cut" } else { "fixed" }
      html.div(class: "topt-factors " + mode + " rep-" + rep-name, {
        for (i, (color, factor)) in slices(term, integrated: integrated, rep: rep-name).enumerate() {
          html.div(class: "topt-factor " + color, {
            html.span(class: "product-sign", if i > 0 { $times$ })
            factor
          })
        }
      })
    }
  }
})
#let cut-orderings() = context {
  let caption = [The ten cut terms of the four-vertex DIS graph. Read time from left to right. Under each drawing, the product contains the energy denominators and cut delta functions. The line normalization, spatial measure, and spin and colour numerators are suppressed.]
  if target() != "html" {
    return figure(table(columns: 2, table.header([Time order], [TOPT factors at fixed $q^0$]),
      ..groups.map(group => group.last()).flatten().map(term => (
        order-label(term), slices(term).map(it => it.last()).join($times$),
      )).flatten()), caption: caption)
  }
  figure(html.div(class: "topt-widget topt-gallery", {
    html.div(class: "topt-controls-row", {
      html.elem("fieldset", attrs: (class: "topt-controls"), {
        html.elem("legend", [Energy prescription])
        setting([After $integral (dif q^0)/(2 pi)$], "topt-energy", "integrated", (:), checked: true)
        setting([Fixed $q^0$], "topt-energy", "fixed", ("data-fixed": ""))
      })
      html.elem("fieldset", attrs: (class: "topt-controls topt-controls-rep"), {
        html.elem("legend", [Notation])
        rep-switch("topt-rep-gallery")
      })
    })
    html.div(class: "topt-legend", {
      html.span(class: "cut-factor", [Dashed line · physical cut])
      html.span(class: "out-factor", rep-in-widget([Outgoing gap · lines 2, 4], [Outgoing gap · $P + q - k$, $k$]))
      html.span(class: "in-factor", rep-in-widget([Incoming gap · lines 1, 4], [Incoming gap · $P - k$, $k$]))
    })
    html.div(class: "topt-hint on-cut rep-emr", [Each delta has performed the energy integral. The real cut sets $q^0=E_2+E_4-P^0$ and the virtual cut sets $q^0=E_3-P^0$.])
    html.div(class: "topt-hint on-cut rep-lmb", [Each delta has performed the energy integral. The real cut sets $q^0=abs(bold(P)+bold(q)-bold(k))+abs(bold(k))-P^0$ and the virtual cut sets $q^0=abs(bold(P)+bold(q))-P^0$.])
    html.div(class: "topt-hint fixed", [The selected slice supplies $2 pi delta$. The uncut slices to its left have $+i 0$ and those to its right have $-i 0$.])
    html.div(class: "topt-initial-control",
      setting(
        rep-in-widget([Mark the alternative initial cut $i'$ through lines 1 and 4], [Mark the alternative initial cut $i'$ through $P - k$ and $k$]),
        "topt-initial", "show", ("data-initial": ""), type: "checkbox",
      ),
    )
    for (i, (title, terms)) in groups.enumerate() {
      html.elem("details", attrs: (class: "topt-group", ..if i == 0 { (open: "") }), {
        html.elem("summary", title)
        html.div(class: "topt-grid", terms.map(ordering).join())
      })
    }
  }), caption: caption)
}
#let regular-vertices() = context {
  let terms = groups.last().last()
  let caption = [The two shaded slices are the uncut TOPT denominators. Their dots mark crossed internal lines. Coloured rings identify the vertices that fix the signs of the two gaps. The dashed line is the physical cut.]
  if target() != "html" {
    return figure(table(columns: 2, table.header([Time order], [Gaps on the cut]),
      ..terms.map(term => {
        let cut = term.position("|")
        let order = term.replace("|", "")
        let values = range(1, 4).filter(i => i != cut).map(i => proofs.at(order.slice(0, i).clusters().sorted().join()).at(2))
        (order-label(term), values.join(linebreak()))
      }).flatten()), caption: caption)
  }
  figure(html.div(class: "topt-widget topt-regular", {
    html.div(class: "topt-controls-row", {
      html.elem("fieldset", attrs: (class: "topt-controls"), {
        html.elem("legend", [Vertex ordering])
        for (i, term) in terms.enumerate() {
          setting(order-label(term), "topt-regular-order", str(i), ("data-show-order": str(i)), checked: i == 0)
        }
      })
      html.elem("fieldset", attrs: (class: "topt-controls topt-controls-rep"), {
        html.elem("legend", [Notation])
        rep-switch("topt-rep-regular")
      })
    })
    for (i, term) in terms.enumerate() {
      html.elem("div", attrs: (class: "topt-proof", "data-order": str(i)), {
        html.div(class: "topt-term-title", order-label(term) + " · " + cut-label(term))
        diagram(term, annotate: true)
      })
    }
  }), caption: caption)
}
