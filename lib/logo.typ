// The logo, dash dot dot dash dot dot. Its shape in units of u (the CSS
// --logo-u, 10.5px on the site): dashes 1.65 long and 0.4 thick with round
// ends, dots 0.52 across, 0.5 between them. 7.88 long in all.
//
// The site draws it as inline SVG (`logo` in base.typ), the PDF CV with boxes
// (`pdf-logo` in cv.typ), assets/mark.js as dashes along a path, and
// assets/favicon.svg stacks it in two rows. The CSS (--logo-dash and so on in
// assets/style.css) and the favicon carry the same numbers.
#let logo-shape = (dash: 1.65, thick: 0.4, dot: 0.52, gap: 0.5)

// Where each part sits along the logo: (kind, start, length), and the total.
#let logo-parts() = {
  let (dash, dot, gap) = (logo-shape.dash, logo-shape.dot, logo-shape.gap)
  let x = 0
  let parts = ()
  for kind in ("dash", "dot", "dot", "dash", "dot", "dot") {
    let w = if kind == "dash" { dash } else { dot }
    parts.push((kind, x, w))
    x += w + gap
  }
  (parts, x - gap)
}
