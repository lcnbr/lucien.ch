#import "figures.typ": rep-switch

#let preset-btn(label, attrs) = html.elem("button", attrs: (type: "button", class: "topt-preset", ..attrs), label)

#let k0-pinch() = context {
  let caption = [Poles of the gluon and incoming-quark propagators in the complex $k^0 / P^0$ plane (with $plus.minus i 0$ magnified vertically). For $0 < k_parallel < P^0$, sliding $k_perp -> 0$ drives two opposite-side poles into a pinch at $k^0 = k_parallel$; outside that interval, the colliding poles sit on the same side of the real axis and the contour bends around them.]
  if target() != "html" {
    return figure([Interactive complex $k^0$ pole diagram (available in the HTML version).], caption: caption)
  }
  figure(html.elem("div", attrs: (class: "topt-widget topt-pinch", "data-pinch": "k0"), {
    html.div(class: "topt-controls-row", {
      html.div(class: "topt-presets", role: "group", aria-label: "Presets", {
        preset-btn([Separated], ("data-kp": "0.45", "data-kt": "0.26"))
        preset-btn([Collinear pinch], ("data-kp": "0.45", "data-kt": "0.00"))
        preset-btn([Same-side (no pinch)], ("data-kp": "1.20", "data-kt": "0.00"))
      })
      html.elem("fieldset", attrs: (class: "topt-controls topt-controls-rep"), {
        html.elem("legend", [Notation])
        rep-switch("topt-rep-k0")
      })
    })
    html.div(class: "topt-sliders", {
      html.elem("label", attrs: (class: "topt-slider"), {
        html.span(class: "topt-slider-name", [Transverse $k_perp / P^0$])
        html.elem("input", attrs: (type: "range", min: "0", max: "0.50", step: "0.01", value: "0.22", "data-k0-kt": ""))
        html.elem("output", attrs: ("data-k0-kt-out": ""), [0.22])
      })
      html.elem("label", attrs: (class: "topt-slider"), {
        html.span(class: "topt-slider-name", [Longitudinal $k_parallel / P^0$])
        html.elem("input", attrs: (type: "range", min: "-0.30", max: "1.30", step: "0.02", value: "0.45", "data-k0-kp": ""))
        html.elem("output", attrs: ("data-k0-kp-out": ""), [0.45])
      })
    })
    html.elem("svg", attrs: (
      class: "topt-pinch-svg",
      viewBox: "0 0 600 226",
      role: "img",
      "aria-label": "Complex k0 plane showing gluon and quark propagator poles and the real integration contour.",
      "data-k0-svg": "",
    ), "")
    html.elem("div", attrs: (class: "topt-pinch-status", "aria-live": "polite", "data-k0-status": ""), "")
  }), caption: caption)
}

#let kt-pinch() = context {
  let caption = [Left: the energy surface where a two-particle TOPT gap vanishes in the $(k_parallel, k_perp)$ plane, with outward gradient arrows $nabla_(bold(k))(E_2 + E_4) = hat(bold(Q))_4 - hat(bold(Q))_2$. Right: the corresponding poles of $1 / (E_"in" - E_2 - E_4 + i 0)$ in the complex $k_perp$ plane and a deformed contour. Sliding $E_"in" / E_3 -> 1$ collapses the smooth threshold ellipse onto the collinear segment and traps the contour at $k_perp = 0$.]
  if target() != "html" {
    return figure([Interactive spatial energy surface and complex $k_\perp$ pinch diagram (available in the HTML version).], caption: caption)
  }
  figure(html.elem("div", attrs: (class: "topt-widget topt-pinch", "data-pinch": "kt"), {
    html.div(class: "topt-controls-row", {
      html.div(class: "topt-presets", role: "group", aria-label: "Presets", {
        preset-btn([Threshold ($s > 0$, deformable)], ("data-ein": "1.25", "data-kp": "0.50"))
        preset-btn([Collinear ($s = 0$, pinched)], ("data-ein": "1.00", "data-kp": "0.50"))
      })
      html.elem("fieldset", attrs: (class: "topt-controls topt-controls-rep"), {
        html.elem("legend", [Notation])
        rep-switch("topt-rep-kt")
      })
    })
    html.div(class: "topt-sliders", {
      html.elem("label", attrs: (class: "topt-slider"), {
        html.span(class: "topt-slider-name", {
          html.span(class: "rep-emr", [Supplied energy $E_"in" / E_3$])
          html.span(class: "rep-lmb", [Supplied energy $E_"in" / abs(bold(P) + bold(q))$])
        })
        html.elem("input", attrs: (type: "range", min: "1.00", max: "1.40", step: "0.01", value: "1.22", "data-kt-ein": ""))
        html.elem("output", attrs: ("data-kt-ein-out": ""), [1.22])
      })
      html.elem("label", attrs: (class: "topt-slider"), {
        html.span(class: "topt-slider-name", {
          html.span(class: "rep-emr", [Slice $k_parallel / E_3$])
          html.span(class: "rep-lmb", [Slice $k_parallel / abs(bold(P) + bold(q))$])
        })
        html.elem("input", attrs: (type: "range", min: "0.15", max: "0.85", step: "0.01", value: "0.50", "data-kt-kp": ""))
        html.elem("output", attrs: ("data-kt-kp-out": ""), [0.50])
      })
    })
    html.div(class: "topt-pinch-pair", {
      html.div(class: "topt-pinch-pane", {
        html.div(class: "topt-pinch-head", [Spatial $(k_parallel, k_perp)$ slice])
        html.elem("svg", attrs: (
          class: "topt-pinch-svg",
          viewBox: "0 0 300 228",
          role: "img",
          "aria-label": "Spatial momentum slice showing the two-particle energy ellipse collapsing to a collinear segment.",
          "data-kt-space": "",
        ), "")
      })
      html.div(class: "topt-pinch-pane", {
        html.div(class: "topt-pinch-head", [Complex $k_perp$ plane])
        html.elem("svg", attrs: (
          class: "topt-pinch-svg",
          viewBox: "0 0 300 228",
          role: "img",
          "aria-label": "Complex transverse momentum plane showing two poles and a deformed contour.",
          "data-kt-complex": "",
        ), "")
      })
    })
    html.elem("div", attrs: (class: "topt-pinch-status", "aria-live": "polite", "data-kt-status": ""), "")
    html.script(read("pinch.js"))
  }), caption: caption)
}
