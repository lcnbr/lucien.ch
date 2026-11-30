#import "@local/linnest:0.1.0": graph, gammaloop

// Embed GammaLoop's V1 template in an existing page or HTML frame.
// The standalone figure entry point additionally sets the page size.
#let feynman(g, mode: "auto", unit: 8pt, layouts: ((:),), style: (:), draw: (:), options: (:)) = context {
  gammaloop.render-layout((
    options: (show-particle: false) + options + (mode: mode),
    layouts: layouts,
    style: (node-label: none, node-style: (radius: 0.12, fill: rgb("#242429"), stroke: none)) + style,
    draw: (unit: unit, title: none, padding: 0.15) + draw,
  ), input: g)
}
