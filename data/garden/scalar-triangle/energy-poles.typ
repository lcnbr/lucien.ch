#import "@preview/lilaq:0.6.0" as lq

// (k⁰,k_z) slice at k_perp=0; external vectors (p⁰,p_z) are
// p₁=(-0.2,1.1), p₂=(0.5,1.65). All coordinates are in one energy unit.
#let energy-poles() = {
  set text(size: 10pt)
  let ink = rgb("#242429")
  let channels = (
    (z: 0, t: 0, paint: ink, dash: "solid", label: $k$),
    (z: -1.1, t: 0.2, paint: rgb("#126a64"), dash: "dashed", label: $k+p_1$),
    (z: 1.65, t: 0.5, paint: rgb("#ad412a"), dash: "dotted", label: $k-p_2$),
  )
  let legend = channels.map(c => box[#box(width: 13pt, baseline: -3pt,
    line(length: 13pt, stroke: (paint: c.paint, thickness: 1.2pt, dash: c.dash))) #c.label])
  let shells = lq.diagram(width: 222pt, height: 120pt,
    xlim: (-2.4, 2.7), ylim: (-2.15, 2.4), xlabel: $k_z$, ylabel: $k^0$, grid: none,
    ..channels.map(c => (-1,1).map(sign => {
      let zs = (-2.4, c.z, 2.7)
      lq.plot(zs, zs.map(z => c.t + sign * calc.abs(z - c.z)), mark: none,
        stroke: (paint: c.paint, thickness: 1.05pt, dash: c.dash))
    })).flatten(),
    lq.line((0.9, -2.15), (0.9, 2.4), stroke: 0.45pt + gray),
  )
  let angles = lq.linspace(0, -180, num: 151)
  let pole-plane = lq.diagram(width: 222pt, height: 88pt,
    xlim: (-3.0,3.0), ylim: (-1.05,0.82), xaxis: none, yaxis: none, grid: none,
    lq.line((-2.64,0),(2.64,0), stroke: 0.9pt + ink),
    lq.plot(angles.map(a => 2.64 * calc.cos(a * 1deg)), angles.map(a => 0.86 * calc.sin(a * 1deg)),
      mark: none, stroke: 0.9pt + ink),
    lq.place(0, -0.85, text(fill: ink)[$arrow.l$]),
    lq.place(2.15,0.20, $upright("Re") k^0$),
    ..channels.map(c => {
      let energy = calc.abs(0.9 - c.z)
      (
        lq.plot((c.t - energy,), (0.20,), mark: "x", mark-size: 5pt, color: c.paint),
        lq.plot((c.t + energy,), (-0.20,), mark: "o", mark-size: 4pt, color: c.paint),
      )
    }).flatten(),
  )
  stack(dir: ttb, spacing: 6pt, align(center, shells),
    align(center, grid(columns: 3, column-gutter: 14pt, ..legend)),
    align(center, text(9pt)[Energy poles at the marked $k_z$]),
    align(center, pole-plane))
}
