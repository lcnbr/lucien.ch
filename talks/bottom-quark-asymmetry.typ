#import "@preview/typstage:0.3.0": presentation, themes

#set document(title: "Predicting the bottom-quark forward–backward asymmetry")
#show: presentation.with(
  theme: themes.editorial + (font: "Literata", title-font: "Literata", size: 17pt, title-size: 24pt),
  overflow: "error",
)

#let sources(..refs) = {
  v(1fr)
  text(size: 10pt, fill: rgb("#604a40"), refs.pos().map(r => link(r.at(1), r.at(0))).join([  ·  ]))
}
#let label-text(body) = text(size: 13pt, fill: rgb("#783c33"), weight: "bold", body)

== Predicting the bottom-quark asymmetry

In $e^+ e^- -> Z -> b overline(b)$, “forward” follows the incoming electron.
The $Z$ couples differently to left- and right-handed fermions.

$ A_"FB"^(0,b) = (sigma_F - sigma_B)/(sigma_F + sigma_B) = 3/4 A_e A_b $

#grid(columns: (1fr, 1fr), gutter: 18pt,
  [#label-text[Standard Model · 2026 fit] \ #text(size: 26pt)[$10.33 plus.minus 0.03 %$]],
  [#label-text[LEP · combined measurement] \ #text(size: 26pt)[$9.92 plus.minus 0.16 %$]],
)

The fit predicts the asymmetry with the bottom-asymmetry measurement withheld.

#sources(("Gfitter · Table 2", "https://arxiv.org/html/2607.09861v1#S2.T2"), ("LEP / SLD combination", "https://arxiv.org/abs/hep-ex/0509008"))

== Which direction defines “forward”?

#label-text[Quark or jet axis · NNLO QCD] \
Gluon radiation can move a jet axis across the hemisphere boundary.
Calculations through order $alpha_s^2$ retain the bottom-quark mass and can include jet cuts.

#v(8pt)
#label-text[Bottom-flavor flux · N³LO QCD at leading power] \
Count the directions of hadrons carrying $b$ or $overline(b)$, with opposite signs.
This removes the need for a jet axis. The short-distance flux coefficient is known through $alpha_s^3$.

#sources(("Massive quarks", "https://arxiv.org/abs/1611.07942"), ("Jet cuts", "https://arxiv.org/abs/2301.12632"), ("Flavor-flux calculation", "https://arxiv.org/abs/2609.13366"))

== A calculation that can be tested today

#label-text[Photon radiation in the bottom-flux measurement] \
An incoming electron can radiate a photon before the collision, changing the energy available to make the quark pair. The first DELPHI flux analysis borrowed this correction from the quark-axis asymmetry.

#v(6pt)
*Next step.* Compute the correction for the signed hadron flux with the same beam energy and selection. Propagate the shift to the extracted weak mixing angle.

*Why it matters.* The published QCD scale band omits this transfer uncertainty. A dedicated calculation would quantify it using data already in hand.

#sources(("DELPHI flux analysis · Eqs. 5–6", "https://arxiv.org/html/2611.35105v1#S4"), ("Measurement and event selection", "https://arxiv.org/abs/2611.35115"))
