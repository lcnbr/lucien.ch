// Figures and interactive widgets for content/posts/logos.typ.

// Format a number with ASCII minus (Typst's str() uses Unicode U+2212 which SVG rejects).
#let fmt(x, digits: 4) = str(calc.round(x, digits: digits)).replace("\u{2212}", "-")

#let svg-keep = (
  "viewBox", "transform", "d", "fill", "fill-rule",
  "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "opacity",
  "id", "href", "x", "y", "overflow",
)

#let render-xml(node, drop-size: false) = {
  if type(node) != dictionary { return none }
  let attrs = (:)
  for (k, v) in node.attrs {
    if k in svg-keep {
      attrs.insert(k, v)
    } else if not drop-size and (k == "width" or k == "height") {
      attrs.insert(k, v)
    }
  }
  html.elem(node.tag, attrs: attrs, node.children.map(c => render-xml(c, drop-size: false)).join())
}

#let inline-svg(path, attrs: (:)) = {
  let root = xml(path).first()
  let merged = (:)
  for (k, v) in root.attrs {
    if k in svg-keep { merged.insert(k, v) }
  }
  for (k, v) in attrs { merged.insert(k, v) }
  html.elem("svg", attrs: merged, root.children.map(c => render-xml(c, drop-size: false)).join())
}

// Extract the single <path> from a cleaned canvas-unit tile SVG for <defs>.
#let svg-tile-path(path) = {
  let root = xml(path).first()
  let p = root.children.find(c => type(c) == dictionary and c.tag == "path")
  render-xml(p, drop-size: false)
}

#let logo-assets() = context {
  if target() != "html" { return none }
  html.elem("style", read("figures.css"))
  html.script(read("logos.js"))
}

// 1. Interactive Wide & Soft trampoline animation for L U L U <-> _ . . _ . .
#let lulu-animation() = context {
  let caption = [The site mark `_ . . _ . .` is the horizontal slices of *L U L U*—the bottom bars of the two `L`s and the top tips of the two `U`s. Click the stage to flip, hover individual letters to bounce them, or drag the slider.]
  if target() != "html" {
    return figure([Interactive animation of *L U L U* transforming into `_ . . _ . .` (available in the HTML version).], caption: caption)
  }
  figure(html.elem("div", attrs: (class: "logo-widget", "data-lulu-widget": ""), {
    html.elem("div", attrs: (class: "logo-stage-wrap", "data-el": "stage-hit", title: "Click to flip, or hover letters to bounce them"), {
      html.elem("svg", attrs: (
        class: "lulu-stage",
        viewBox: "-1.15 -2.2 10.18 4.4",
        role: "img",
        "aria-label": "Animation showing LULU transforming into the dash-dot-dot logo: bottoms of L vault into dashes, tops of U bounce down into dots.",
      ), {
        html.elem("g", attrs: ("data-el": "g-L1"),
          html.elem("g", attrs: ("data-el": "g-L1-inner"), {
            html.elem("path", attrs: ("data-el": "L1-stem", class: "geo-stroke"))
            html.elem("rect", attrs: ("data-el": "L1-dash", class: "geo-fill"))
          })
        )
        html.elem("g", attrs: ("data-el": "g-U1"), {
          html.elem("g", attrs: ("data-el": "g-U1-h1"), {
            html.elem("path", attrs: ("data-el": "U1-left", class: "geo-stroke"))
            html.elem("circle", attrs: ("data-el": "U1-dot1", class: "geo-fill"))
          })
          html.elem("g", attrs: ("data-el": "g-U1-h2"), {
            html.elem("path", attrs: ("data-el": "U1-right", class: "geo-stroke"))
            html.elem("circle", attrs: ("data-el": "U1-dot2", class: "geo-fill"))
          })
        })
        html.elem("g", attrs: ("data-el": "g-L2"),
          html.elem("g", attrs: ("data-el": "g-L2-inner"), {
            html.elem("path", attrs: ("data-el": "L2-stem", class: "geo-stroke"))
            html.elem("rect", attrs: ("data-el": "L2-dash", class: "geo-fill"))
          })
        )
        html.elem("g", attrs: ("data-el": "g-U2"), {
          html.elem("g", attrs: ("data-el": "g-U2-h1"), {
            html.elem("path", attrs: ("data-el": "U2-left", class: "geo-stroke"))
            html.elem("circle", attrs: ("data-el": "U2-dot1", class: "geo-fill"))
          })
          html.elem("g", attrs: ("data-el": "g-U2-h2"), {
            html.elem("path", attrs: ("data-el": "U2-right", class: "geo-stroke"))
            html.elem("circle", attrs: ("data-el": "U2-dot2", class: "geo-fill"))
          })
        })
      })
    })
    html.div(class: "logo-bar", {
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-el": "btn-play", "aria-label": "Pause"), {
        html.elem("svg", attrs: ("data-el": "icon-pause", viewBox: "0 0 16 16"), {
          html.elem("rect", attrs: (x: "3", y: "2.5", width: "3.5", height: "11", rx: "1"))
          html.elem("rect", attrs: (x: "9.5", y: "2.5", width: "3.5", height: "11", rx: "1"))
        })
        html.elem("svg", attrs: ("data-el": "icon-play", viewBox: "0 0 16 16", style: "display:none"),
          html.elem("path", attrs: (d: "M4 2.8a.8.8 0 0 1 1.2-.68l8.4 5.2a.8.8 0 0 1 0 1.36l-8.4 5.2A.8.8 0 0 1 4 13.2V2.8Z"))
        )
        html.elem("span", attrs: ("data-el": "play-label"), [Pause])
      })
      html.elem("span", attrs: (class: "logo-end active", "data-el": "lbl-start"), [LULU])
      html.elem("input", attrs: (class: "logo-scrubber", type: "range", min: "0", max: "1000", value: "0", "data-el": "scrubber", "aria-label": "Animation progress"))
      html.elem("span", attrs: (class: "logo-end", "data-el": "lbl-end"), [\_..\_..])
    })
  }), caption: caption)
}

// 2a. Standalone Local Unitarity (LU) mark
#let lu-mark() = context {
  let caption = [The Local Unitarity (`LU`) mark: `L U` paired with its $180 degree$-rotated copy, cut across all three uprights by a cubic Bézier wave with real transparent gaps.]
  if target() != "html" {
    return figure(image("svg/local-unitarity.svg", width: 3.5cm), caption: caption)
  }
  figure(html.div(class: "logo-widget", {
    html.div(class: "mark-plate mark-lu",
      inline-svg("svg/local-unitarity.svg", attrs: (role: "img", "aria-label": "Local Unitarity ambigram logo"))
    )
  }), caption: caption)
}

// 2b. Interactive Local Unitarity (LU) tiling (exact lulogooutline.typ + outlinetiie.typ geometry)
#let lu-tiling() = context {
  let caption = [Tiling the `LU` outline along $bold(a) = (5.5, -1.5)$ and $bold(b) = (2.25, 3.5)$ (from `lulogooutline.typ` and `outlinetiie.typ`). Curved parallel gaps are cut along each Bézier wave, neighboring waves meet end-to-end, and each top `˥` foot fuses directly into the bottom `L` foot of the copy above.]
  if target() != "html" {
    return figure([Interactive Local Unitarity tiling (available in the HTML version).], caption: caption)
  }
  let n(x) = fmt(x, digits: 3)

  // Exact closed LU outline from lulogooutline.typ (line-width = 0.5) in SVG coords (y_svg = -y_cetz)
  let lu-shape-d = (
    "M -2 2 L -0.5 2 L -0.5 1.5 L -1.5 1.5 L -1.5 -0.875 "
    + "A 0.625 0.625 0 0 1 -0.25 -0.875 "
    + "L -0.25 0.875 "
    + "A 1.125 1.125 0 0 0 2 0.875 "
    + "L 2 -2 L 0.5 -2 L 0.5 -1.5 L 1.5 -1.5 L 1.5 0.875 "
    + "A 0.625 0.625 0 0 1 0.25 0.875 "
    + "L 0.25 -0.875 "
    + "A 1.125 1.125 0 0 0 -2 -0.875 Z"
  )
  // Exact integral cut wave from lulogooutline.typ (pull = 2.2) in SVG coords
  let wave-d = "M -2.75 -0.75 C -2.75 1.45 2.75 -1.45 2.75 0.75"

  let defs = html.elem("defs", {
    html.elem("path", attrs: (id: "lu-outline-s", d: lu-shape-d))
    html.elem("path", attrs: (id: "lu-outline-w", d: wave-d))
    // Curved parallel transparent cut mask (matching boolean difference with widened integ)
    html.elem("mask", attrs: (id: "lu-cut-mask", maskUnits: "userSpaceOnUse", x: "-4", y: "-4", width: "8", height: "8"), {
      html.elem("rect", attrs: (x: "-4", y: "-4", width: "8", height: "8", fill: "white"))
      html.elem("use", attrs: (href: "#lu-outline-w", fill: "none", stroke: "black", "stroke-width": "0.88", "stroke-linecap": "butt"))
    })
    html.elem("g", attrs: (id: "lu-tile"), {
      html.elem("use", attrs: (href: "#lu-outline-s", fill: "currentColor", mask: "url(#lu-cut-mask)"))
      html.elem("use", attrs: (href: "#lu-outline-w", fill: "none", stroke: "currentColor", "stroke-width": "0.50", "stroke-linecap": "round"))
    })
  })

  // Exact outlinetiie.typ Bravais lattice in SVG coords (y_svg = -y_cetz):
  // shiftx = (5.5, +1.5), shifty = (2.25, -3.5)
  let bg-tiles = ()
  for i in range(-6, 7) {
    for j in range(-6, 7) {
      if i == 0 and j == 0 { continue }
      let tx = i * 5.5 + j * 2.25
      let ty = i * 1.5 - j * 3.5
      if tx > -28 and tx < 28 and ty > -18 and ty < 18 {
        bg-tiles.push(html.elem("use", attrs: (href: "#lu-tile", transform: "translate(" + n(tx) + " " + n(ty) + ")", class: "tile-bg")))
      }
    }
  }

  figure(html.elem("div", attrs: (class: "logo-widget", "data-hi": "none", "data-level": "false"), {
    html.div(class: "tiling-frame", {
      html.elem("svg", attrs: (
        viewBox: "-16.5 -8.5 33.0 17.0",
        role: "img",
        "aria-label": "Periodic tiling of the Local Unitarity outline mark with curved parallel wave cuts and continuous ribbons.",
      ), {
        defs
        html.elem("g", attrs: (class: "tiling-rot"), {
          bg-tiles.join()
          html.elem("use", attrs: (href: "#lu-tile", class: "tile-hero"))
        })
      })
    })
    html.div(class: "logo-bar", {
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-set-hi": "one", "aria-pressed": "false"), [Highlight one LU])
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-toggle-level": "", "aria-pressed": "false"), [Level wave])
      html.span(class: "logo-bar-meta", [a = (5.5, −1.5) · b = (2.25, 3.5)])
    })
  }), caption: caption)
}

// 3a. Standalone GammaLoop mark with Mark / Construction toggle
#let gammaloop-mark() = context {
  let caption = [The GammaLoop (`γLOOP`) mark, drawn in Kurvst and CeTZ. Switch to *Construction* to see the individual stroke outlines, the dashed centerlines, and the boolean cut strips subtracted along the over-bar.]
  if target() != "html" {
    return figure(image("svg/gammaloop.svg", width: 8cm), caption: caption)
  }
  figure(html.elem("div", attrs: (class: "logo-widget", "data-view": "mark"), {
    html.div(class: "mark-plate mark-gamma", {
      html.div(class: "view-mark",
        inline-svg("svg/gammaloop.svg", attrs: (role: "img", "aria-label": "GammaLoop logo"))
      )
      html.div(class: "view-construction", {
        html.div(class: "construction-light",
          inline-svg("svg/gammaloop-construction-light.svg", attrs: (role: "img", "aria-label": "GammaLoop boolean construction diagram"))
        )
        html.div(class: "construction-dark",
          inline-svg("svg/gammaloop-construction-dark.svg", attrs: (role: "img", "aria-label": "GammaLoop boolean construction diagram"))
        )
      })
    })
    html.div(class: "logo-bar", {
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-set-view": "mark", "aria-pressed": "true"), [Mark])
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-set-view": "construction", "aria-pressed": "false"), [Construction])
      html.span(class: "logo-bar-meta", [Kurvst + CeTZ boolean cuts])
    })
  }), caption: caption)
}

// 3b. Interactive GammaLoop tiling (cleaned Kurvst tile, zero overlapping strokes)
#let gammaloop-tiling() = context {
  let caption = [Tiling the cleaned Kurvst `γLOOP` tile on the nearly orthogonal lattice $bold(a) = (7.8, -2.78)$, $bold(b) = (3.9, 10.21)$. Each copy drops its first `O` so its $180 degree$-rotated partner's $gamma$ loop fills that slot with the exact same `0.15u` transparent overbar cuts; stepping along $bold(a)$ aligns every `P` stem colinearly with the next `L` stem and joins opposite $gamma$ wings smoothly tip-to-tip.]
  if target() != "html" {
    return figure([Interactive GammaLoop tiling (available in the HTML version).], caption: caption)
  }
  let n(x) = fmt(x, digits: 3)

  // Cleaned Kurvst tile (svg/gammaloop-tile.svg): redundant O1 arches removed,
  // masked to cut the partner overbar strip (y in [2.55, 3.45], 0.15u clearance on both sides)
  // and trim the 0.30u wing overhang cleanly along the normal at (-3.200, 0.112).
  let defs = html.elem("defs", {
    html.elem("mask", attrs: (id: "gl-clean-mask", maskUnits: "userSpaceOnUse", x: "-5", y: "-3", width: "16", height: "9"), {
      html.elem("rect", attrs: (x: "-5", y: "-3", width: "16", height: "9", fill: "white"))
      html.elem("rect", attrs: (x: "-4.5", y: "2.55", width: "4.5", height: "0.90", fill: "black"))
      html.elem("polygon", attrs: (points: "-3.775,1.498 -2.653,-1.285 -4.508,-2.033 -5.630,0.750", fill: "black"))
    })
    html.elem("g", attrs: (id: "gl-kurvst", mask: "url(#gl-clean-mask)"),
      svg-tile-path("svg/gammaloop-tile.svg")
    )
  })

  // Bravais lattice in SVG coords (y down): v1 = (7.8, 2.7756), v2 = (3.9, -10.2104)
  // Twin rotation center (0.7, 1.5) -> 180-deg copy translated by (x + 1.4, y + 3.0)
  let bg-tiles = ()
  for i in range(-6, 7) {
    for j in range(-4, 5) {
      if i == 0 and j == 0 { continue }
      let tx = i * 7.8 + j * 3.9 - 0.7
      let ty = i * 2.7756 - j * 10.2104 - 1.5
      if tx > -34 and tx < 34 and ty > -22 and ty < 22 {
        bg-tiles.push(html.elem("use", attrs: (href: "#gl-kurvst", transform: "translate(" + n(tx) + " " + n(ty) + ")", class: "tile-bg")))
        bg-tiles.push(html.elem("use", attrs: (href: "#gl-kurvst", transform: "translate(" + n(tx + 1.4) + " " + n(ty + 3.0) + ") rotate(180)", class: "tile-bg")))
      }
    }
  }

  figure(html.elem("div", attrs: (class: "logo-widget", "data-hi": "none"), {
    html.div(class: "tiling-frame", {
      html.elem("svg", attrs: (
        viewBox: "-20 -10.5 40 21",
        role: "img",
        "aria-label": "Periodic tiling of interlocked upright and upside-down Kurvst GammaLoop marks with clean boolean overpass cuts.",
      ), {
        defs
        bg-tiles.join()
        // Hero p2 pair at center (-0.7, -1.5)
        html.elem("use", attrs: (href: "#gl-kurvst", transform: "translate(0.7 1.5) rotate(180)", class: "tile-twin"))
        html.elem("use", attrs: (href: "#gl-kurvst", transform: "translate(-0.7 -1.5)", class: "tile-hero"))
      })
    })
    html.div(class: "logo-bar", {
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-set-hi": "one", "aria-pressed": "false"), [Highlight one tile])
      html.elem("button", attrs: (class: "logo-btn", type: "button", "data-set-hi": "pair", "aria-pressed": "false"), [Highlight p2 pair])
      html.span(class: "logo-bar-meta", [a = (7.8, −2.78) · b = (3.9, 10.21)])
    })
  }), caption: caption)
}

// 4. Standalone AlphaLoop mark (newer woven Kurvst artwork)
#let alphaloop-mark() = context {
  let caption = [The woven AlphaLoop (`αLOOP`) mark: the same `LOOP` body and boolean overpass as GammaLoop, with a compact $alpha$ sitting on the baseline whose upper arm flows directly into the bar.]
  if target() != "html" {
    return figure(image("svg/alphaloop.svg", width: 8cm), caption: caption)
  }
  figure(html.div(class: "logo-widget", {
    html.div(class: "mark-plate mark-alpha",
      inline-svg("svg/alphaloop.svg", attrs: (role: "img", "aria-label": "AlphaLoop logo"))
    )
  }), caption: caption)
}

// 5. Standalone GammaBoard mark
#let gammaboard-mark() = context {
  let caption = [The GammaBoard (`γBOARD`) mark: the $gamma$ from GammaLoop rises into a simulated Monte Carlo convergence trace with $plus.minus 1 sigma$ and $plus.minus 2 sigma$ bands above `BOARD`.]
  if target() != "html" {
    return figure(image("svg/gammaboard.svg", width: 9cm), caption: caption)
  }
  figure(html.div(class: "logo-widget", {
    html.div(class: "mark-plate mark-board",
      inline-svg("svg/gammaboard.svg", attrs: (role: "img", "aria-label": "GammaBoard logo"))
    )
  }), caption: caption)
}
