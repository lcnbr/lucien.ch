#import "@preview/typstage:0.3.0": presentation, themes, scene, build, anim
#import "bottom-quark-asymmetry-diagrams.typ": (
  slide1-diagram,
  slide1-comparison-bar,
  slide2-diagram,
  slide3-diagram,
  col-strong,
  col-teal,
  col-muted,
  col-border,
  col-surface,
)

#set document(title: "Predicting the bottom-quark forward–backward asymmetry")
#show: presentation.with(
  theme: themes.editorial + (font: "Literata", title-font: "Literata", size: 15.5pt, title-size: 24pt),
  transition: "fade",
  transition-duration: 320,
  overflow: "error",
  drift: "error",
)

#let sources(..refs) = {
  v(1fr)
  text(size: 10pt, fill: rgb("#604a40"), refs.pos().map(r => link(r.at(1), r.at(0))).join([  ·  ]))
}
#let label-text(body, fill: col-strong) = text(size: 12.5pt, fill: fill, weight: "bold", body)
#let note-box(accent: col-strong, body) = block(
  width: 100%,
  fill: col-surface,
  stroke: (left: 2.4pt + accent, rest: 0.6pt + col-border),
  radius: (right: 4pt),
  inset: (x: 10pt, y: 6.5pt),
  body,
)

== Predicting the bottom-quark asymmetry

#grid(
  columns: (1.02fr, 1fr),
  gutter: 22pt,
  align: top,
  [
    In $e^+ e^- -> Z -> b overline(b)$, “forward” follows the incoming electron.
    The $Z$ couples differently to left- and right-handed fermions.

    #v(2pt)
    $ A_"FB"^(0,b) = (sigma_F - sigma_B)/(sigma_F + sigma_B) = 3/4 A_e A_b $
    #v(2pt)

    #grid(
      columns: (1fr, 1fr),
      gutter: 14pt,
      anim(at: 2, enter: "fade-up")[
        #label-text(fill: col-teal)[Standard Model · 2026 fit] \
        #text(size: 22pt, weight: "bold", fill: col-teal)[$10.33 plus.minus 0.03 %$]
      ],
      anim(at: 3, enter: "fade-up")[
        #label-text(fill: col-strong)[LEP · combined] \
        #text(size: 22pt, weight: "bold", fill: col-strong)[$9.92 plus.minus 0.16 %$]
      ],
    )

    #v(6pt)
    #build(from => slide1-comparison-bar(from), at: (2, 3))

    #v(2pt)
    #anim(at: 3, enter: "fade-up")[
      #text(size: 13.5pt, fill: col-muted)[
        The fit predicts the asymmetry with the bottom-asymmetry measurement withheld.
      ]
    ]
  ],
  [
    #scene(
      "s1",
      u => slide1-diagram(u),
      stops: (0.0, 1.0, 2.0),
      tween: 5,
      start: 1,
      duration: 680,
      width: 100%,
      height: 292pt,
    )
  ],
)

#sources(
  ("Gfitter · Table 2", "https://arxiv.org/html/2607.09861v1#S2.T2"),
  ("LEP / SLD combination", "https://arxiv.org/abs/hep-ex/0509008"),
)

== Which direction defines “forward”?

#grid(
  columns: (1.02fr, 1fr),
  gutter: 22pt,
  align: top,
  [
    #note-box(accent: col-strong)[
      #label-text[Quark or jet axis · NNLO QCD] \
      Gluon radiation can move a jet axis across the hemisphere boundary.
      #anim(at: 2, enter: "fade-up")[
        #v(3pt)
        Calculations through order $alpha_s^2$ retain the bottom-quark mass and can include jet cuts.
      ]
    ]

    #v(10pt)
    #anim(at: 3, enter: "fade-up")[
      #note-box(accent: col-teal)[
        #label-text(fill: col-teal)[Bottom-flavor flux · N³LO QCD at leading power] \
        Count the directions of hadrons carrying $b$ or $overline(b)$, with opposite signs.
        This removes the need for a jet axis. The short-distance flux coefficient is known through $alpha_s^3$.
      ]
    ]
  ],
  [
    #scene(
      "s2",
      u => slide2-diagram(u),
      stops: (0.0, 1.0, 2.0),
      tween: 5,
      start: 1,
      duration: 720,
      width: 100%,
      height: 292pt,
    )
  ],
)

#sources(
  ("Massive quarks", "https://arxiv.org/abs/1611.07942"),
  ("Jet cuts", "https://arxiv.org/abs/2301.12632"),
  ("Flavor-flux calculation", "https://arxiv.org/abs/2609.13366"),
)

== A calculation that can be tested today

#grid(
  columns: (1.02fr, 1fr),
  gutter: 22pt,
  align: top,
  [
    #label-text[Photon radiation in the bottom-flux measurement] \
    An incoming electron can radiate a photon before the collision, changing the energy available to make the quark pair.
    The first DELPHI flux analysis borrowed this correction from the quark-axis asymmetry.

    #v(5pt)
    #anim(at: 2, enter: "fade-up")[
      #note-box(accent: col-teal)[
        *Next step.* Compute the correction for the signed hadron flux with the same beam energy and selection.
        Propagate the shift to the extracted weak mixing angle.
      ]
    ]

    #v(5pt)
    #anim(at: 3, enter: "fade-up")[
      #note-box(accent: col-strong)[
        *Why it matters.* The published QCD scale band omits this transfer uncertainty.
        A dedicated calculation would quantify it using data already in hand.
      ]
    ]
  ],
  [
    #scene(
      "s3",
      u => slide3-diagram(u),
      stops: (0.0, 1.0, 2.0),
      tween: 5,
      start: 1,
      duration: 720,
      width: 100%,
      height: 292pt,
    )
  ],
)

#sources(
  ("DELPHI flux analysis · Eqs. 5–6", "https://arxiv.org/html/2611.35105v1#S4"),
  ("Measurement and event selection", "https://arxiv.org/abs/2611.35115"),
)
