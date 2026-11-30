#import "@local/cetz-linnest:0.5.1" as cetz: draw

// Arrows represent three-momenta. Their lengths are in the ratio 3:2:5.
#let measurement() = {
  set text(size: 10pt)
  let quark = rgb("#126a64")
  let gluon = rgb("#ad412a")
  let ink = rgb("#242429")
  cetz.canvas(length: 14pt, {
    let vector(start, end, color) = draw.line(start, end, stroke: 1pt + color,
      mark: (end: ">", fill: color))
    let split-angle = 20deg
    let dx = calc.cos(split-angle)
    let dy = calc.sin(split-angle)
    vector((0,0), (3*dx,3*dy), quark)
    vector((0,0), (2*dx,-2*dy), gluon)
    draw.content((1.60,1.04), text(fill: quark)[$p_q$])
    draw.content((1.15,-0.94), text(fill: gluon)[$p_g$])
    draw.content((4.18,0.13), [$arrow.r$])
    draw.content((4.18,0.76), text(9pt)[$theta -> 0$])
    vector((5.40,0), (8.40,0), quark)
    vector((8.40,0), (10.40,0), gluon)
    draw.content((6.9,0.56), text(fill: quark)[30 GeV])
    draw.content((9.4,0.56), text(fill: gluon)[20 GeV])
    vector((5.40,-0.86), (10.40,-0.86), ink)
    draw.content((7.9,-1.43), [50 GeV])
  })
}
