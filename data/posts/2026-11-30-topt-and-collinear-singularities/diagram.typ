// Keep vertex rows fixed. The horizontal coordinate alone carries TOPT time.
#let edges = ("AB", "BC", "CD", "AC")
#let rows = (A: 43, B: 89, C: 135, D: 181)
#let label-positions = (
  "AB|CD": ((63, 80), (166, 111), (225, 172), (41, 103)),
  "ABC|D": ((63, 80), (156, 106), (216, 167), (41, 103)),
  "BA|CD": ((63, 60), (106, 128), (225, 172), (170, 100)),
  "BAC|D": ((63, 60), (106, 128), (216, 167), (170, 100)),
  "AB|DC": ((63, 80), (187, 128), (225, 152), (236, 104)),
  "ACB|D": ((106, 82), (144, 106), (187, 174), (28, 100)),
  "BA|DC": ((63, 60), (118, 122), (225, 152), (244, 103)),
  "BCA|D": ((106, 58), (63, 126), (187, 174), (170, 86)),
  "CAB|D": ((144, 80), (106, 104), (148, 174), (28, 86)),
  "CBA|D": ((156, 80), (63, 106), (148, 174), (41, 83)),
)
#let lmb-edges = ("P−k", "P+q−k", "P+q", "k")
#let lmb-label-positions = (
  "AB|CD": ((88, 64), (178, 109), (224, 175), (42, 102)),
  "ABC|D": ((88, 64), (166, 102), (212, 168), (42, 102)),
  "BA|CD": ((61, 57), (105, 130), (224, 175), (171, 99)),
  "BAC|D": ((61, 57), (105, 130), (212, 168), (171, 99)),
  "AB|DC": ((49, 76), (187, 130), (224, 149), (237, 103)),
  "ACB|D": ((113, 56), (140, 99), (187, 176), (29, 99)),
  "BA|DC": ((94, 73), (111, 124), (257, 165), (245, 102)),
  "BCA|D": ((105, 56), (36, 121), (187, 176), (171, 87)),
  "CAB|D": ((125, 73), (105, 102), (172, 155), (29, 87)),
  "CBA|D": ((175, 73), (101, 121), (172, 155), (42, 84)),
)
#let proofs = (
  B: (
    "B",
    "Both quark lines emerge at B",
    "q⁰ − (E₁ + E₂) < 0",
    "|q⁰| < |𝐪| ≤ E₁ + E₂",
    "Both quark lines emerge at B",
    "q⁰ − (|𝐏−𝐤| + |𝐏+𝐪−𝐤|) < 0",
    "|q⁰| < |𝐪| ≤ |𝐏−𝐤| + |𝐏+𝐪−𝐤|",
  ),
  C: (
    "C",
    "All three lines start at C",
    "−(E₂ + E₃ + E₄) < 0",
    "No external line supplies energy at C.",
    "All three lines start at C",
    "−(|𝐏+𝐪−𝐤| + |𝐏+𝐪| + |𝐤|) < 0",
    "No external line supplies energy at C.",
  ),
  ABD: (
    "C",
    "All three lines end at C",
    "−(E₂ + E₃ + E₄) < 0",
    "No external line takes energy away at C.",
    "All three lines end at C",
    "−(|𝐏+𝐪−𝐤| + |𝐏+𝐪| + |𝐤|) < 0",
    "No external line takes energy away at C.",
  ),
  AC: (
    "B",
    "Both quark lines end at B",
    "−q⁰ − (E₁ + E₂) < 0",
    "|q⁰| < |𝐪| ≤ E₁ + E₂",
    "Both quark lines end at B",
    "−q⁰ − (|𝐏−𝐤| + |𝐏+𝐪−𝐤|) < 0",
    "|q⁰| < |𝐪| ≤ |𝐏−𝐤| + |𝐏+𝐪−𝐤|",
  ),
  BC: (
    "A",
    "P and lines 1 and 4 all end at A",
    "−(P⁰ + E₁ + E₄) < 0",
    "All three bring positive energy into A.",
    "P, P−k, and k all end at A",
    "−(P⁰ + |𝐏−𝐤| + |𝐤|) < 0",
    "All three bring positive energy into A.",
  ),
)

// SVG numbers use the ASCII minus; Typst formats negative values with U+2212.
#let n(value) = str(calc.round(value, digits: 2)).replace("−", "-")
#let hypot(x, y) = calc.sqrt(x * x + y * y)
#let coord(point) = point.map(n).join(",")
#let line(a, b, class: none) = html.elem("line", attrs: (
  x1: n(a.first()), y1: n(a.last()), x2: n(b.first()), y2: n(b.last()),
  ..if class != none { (class: class) },
))
#let dot(p, radius, class) = html.elem("circle", attrs: (
  cx: n(p.first()), cy: n(p.last()), r: n(radius), class: class,
))
#let label(x, y, value, class, anchor: "middle") = html.elem("text",
  attrs: (x: n(x), y: n(y), class: class, "text-anchor": anchor), value)
#let mix(a, b, t) = (a.first() + t * (b.first() - a.first()), a.last() + t * (b.last() - a.last()))
#let quark(a, b) = {
  line(a, b, class: "quark")
  let mid = mix(a, b, 0.5)
  let angle = calc.atan2(b.first() - a.first(), b.last() - a.last()).deg()
  html.elem("path", attrs: (d: "M4 0 L-3 2.7 L-3 -2.7 Z", class: "arrow",
    transform: "translate(" + coord(mid) + ") rotate(" + n(angle) + ")"))
}
#let photon(a, b) = {
  let dx = b.first() - a.first()
  let dy = b.last() - a.last()
  let len = hypot(dx, dy)
  let points = range(43).map(i => {
    let t = i / 42
    let wave = 2.1 * calc.sin(t * 3 * 360deg)
    let (x, y) = mix(a, b, t)
    coord((x - dy * wave / len, y + dx * wave / len))
  })
  html.elem("polyline", attrs: (points: points.join(" "), class: "photon"))
}
// Sample the bowed centreline by arc length for evenly spaced gluon turns.
#let gluon(center) = {
  let count = 60
  let positions = range(count + 1).map(i => center(i / count))
  let lengths = (0,)
  for i in range(1, count + 1) {
    let (x, y) = positions.at(i)
    let (px, py) = positions.at(i - 1)
    lengths.push(lengths.last() + hypot(x - px, y - py))
  }
  let total = lengths.last()
  let turns = calc.max(3, int(calc.round(total / 8.5)))
  let index = 1
  let points = ()
  for i in range(13 * turns + 1) {
    let s = total * i / (13 * turns)
    while index < count and lengths.at(index) < s { index += 1 }
    let segment = lengths.at(index) - lengths.at(index - 1)
    let a = positions.at(index - 1)
    let b = positions.at(index)
    let (x, y) = mix(a, b, (s - lengths.at(index - 1)) / segment)
    let dx = (b.first() - a.first()) / segment
    let dy = (b.last() - a.last()) / segment
    let taper = calc.min(1, s / 5, (total - s) / 5)
    let along = 2.7 * taper * calc.sin(i * 360deg / 13)
    let across = 3.2 * taper * calc.cos(i * 360deg / 13)
    points.push(coord((x + along * dx - across * dy, y + along * dy + across * dx)))
  }
  html.elem("polyline", attrs: (points: points.join(" "), class: "gluon"))
}

#let diagram(term, annotate: false) = {
  let order = term.replace("|", "")
  let cut = term.position("|")
  let slot = 244 / 3
  let point(v) = (28 + order.position(v) * slot, rows.at(v))
  let (a, b, c, d) = ("A", "B", "C", "D").map(point)
  let stay-a = calc.abs(b.first() - a.first()) > calc.abs(b.first() - c.first()) or (
    calc.abs(b.first() - a.first()) == calc.abs(b.first() - c.first()) and a.first() < c.first()
  )
  let center(t) = {
    let h = if stay-a { calc.pow(t, 3) } else { 1 - calc.pow(1 - t, 3) }
    (mix(a, c, h).first(), mix(a, c, t).last())
  }
  let physical = if cut == 2 { "f′" } else { "f" }
  let cut-energy-emr = if cut == 2 { "P⁰ + q⁰ = E₂ + E₄" } else { "P⁰ + q⁰ = E₃" }
  let cut-energy-lmb = if cut == 2 { "P⁰ + q⁰ = |𝐏+𝐪−𝐤| + |𝐤|" } else { "P⁰ + q⁰ = |𝐏+𝐪|" }
  let gaps = range(1, 4).filter(i => i != cut)
  let description = "Time order " + order.clusters().join(", ") + ". Cut " + physical + " after " + term.at(cut - 1) + ", " + cut-energy-emr + "."
  if annotate {
    for i in gaps {
      let proof = proofs.at(order.slice(0, i).clusters().sorted().join())
      description += " " + proof.slice(1, 4).join(". ") + "."
    }
  }
  html.elem("svg", attrs: (class: "topt-graph", role: "img", "aria-label": description,
    viewBox: if annotate { "0 -62 300 370" } else { "0 24 300 200" }), {
    let sx(i) = 28 + (i - 0.5) * slot
    if annotate {
      for (index, slice) in gaps.enumerate() {
        let x = sx(slice)
        html.elem("g", attrs: (class: "gap-" + str(index)), {
          html.elem("rect", attrs: (x: n(x - 6), y: "22", width: "12", height: "184", class: "band"))
          line((x, if index == 0 { 0 } else { 22 }), (x, if index == 0 { 206 } else { 234 }), class: "guide")
        })
      }
    } else if order.starts-with("A") {
      html.elem("g", attrs: (class: "initial-cut"), {
        line((sx(1), 24), (sx(1), 204), class: "initial-mark")
        label(sx(1), 218, "i′", "initial-name")
      })
    }
    line((sx(cut), 24), (sx(cut), 204), class: "physical-cut")
    let cut-anchor = if annotate and cut == 3 { "end" } else { "middle" }
    if annotate {
      label(sx(cut), 219, physical + " · " + cut-energy-emr, "cut-label rep-emr", anchor: cut-anchor)
      label(sx(cut), 219, physical + " · " + cut-energy-lmb, "cut-label rep-lmb", anchor: cut-anchor)
    } else {
      label(sx(cut), 219, physical, "cut-label", anchor: cut-anchor)
    }
    quark((4, a.last()), a)
    for edge in edges.slice(0, 3) { quark(point(edge.first()), point(edge.last())) }
    quark(d, (296, d.last()))
    gluon(center)
    let stub = if center(0.5).first() >= b.first() { -27 } else { 27 }
    let q = (b.first() + stub, b.last())
    photon(q, b)
    photon(d, (d.first() + 9, d.last() + 20))
    label(12, a.last() - 10, "P", "edge-label")
    label(289, d.last() - 11, "P", "edge-label")
    label(calc.max(7, q.first()), q.last() - 9, "q", "edge-label")
    label(d.first() + 17, d.last() + 21, "q", "edge-label")
    for (i, p) in label-positions.at(term).enumerate() {
      label(..p, str(i + 1), "edge-label rep-emr")
    }
    for (i, p) in lmb-label-positions.at(term).enumerate() {
      label(..p, lmb-edges.at(i), "edge-label lmb-edge rep-lmb")
    }
    for (v, y) in rows {
      dot(point(v), 7.8, "vtx")
      label(point(v).first(), y + 3.8, v, "vtx-label")
    }
    if annotate {
      for (i, slice) in gaps.enumerate() {
        let proof = proofs.at(order.slice(0, slice).clusters().sorted().join())
        let slice-x = sx(slice)
        html.elem("g", attrs: (class: "gap-" + str(i)), {
          dot(point(proof.first()), 11, "vertex-ring")
          for edge in edges {
            let (start, end) = (point(edge.first()), point(edge.last()))
            let h = (slice-x - start.first()) / (end.first() - start.first())
            if h > 0 and h < 1 {
              let t = if edge != "AC" { h } else if stay-a { calc.pow(h, 1 / 3) } else { 1 - calc.pow(1 - h, 1 / 3) }
              dot((slice-x, mix(start, end, t).last()), 3.4, "crossing")
            }
          }
          let x = if i == 0 { 4 } else { 296 }
          let y = if i == 0 { -46 } else { 252 }
          let rule-y = if i == 0 { 0 } else { 234 }
          let anchor = if i == 0 { "start" } else { "end" }
          line((x, rule-y), (slice-x, rule-y), class: "guide")
          html.elem("g", attrs: (class: "rep-emr"), {
            label(x, y, proof.at(1), "flow", anchor: anchor)
            label(x, y + 18, proof.at(2), "signed-gap", anchor: anchor)
            label(x, y + 34, proof.at(3), "explanation", anchor: anchor)
          })
          html.elem("g", attrs: (class: "rep-lmb"), {
            label(x, y, proof.at(4), "flow", anchor: anchor)
            label(x, y + 18, proof.at(5), "signed-gap signed-gap-lmb", anchor: anchor)
            label(x, y + 34, proof.at(6), "explanation", anchor: anchor)
          })
        })
      }
    }
  })
}
