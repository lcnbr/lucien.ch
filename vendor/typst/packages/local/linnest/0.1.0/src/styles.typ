#let massless = 0.5pt
#let edge-stroke = (paint: black, thickness: massless, cap: "round")

#let fermion-mark = (
  end: (
    symbol: ">",
    fill: black,
    stroke: black + 0.2pt,
    anchor: "center",
    shorten-to: auto,
  ),
  scale: .5,
)

#let fermion = (
  stroke: edge-stroke,
  mark: fermion-mark,
  mark-position: "center-if-dangling",
  mark-orientation: "edge",
)
#let photon = (
  stroke: edge-stroke,
  pattern: "wave",
  pattern-amplitude: 0.10,
  pattern-wavelength: 0.50,
)
#let gluon = (
  stroke: edge-stroke,
  pattern: "coil",
  pattern-amplitude: 0.15,
  pattern-wavelength: 0.45,
  pattern-fit: true,
  pattern-phase: calc.pi / 2,
  pattern-natural-endpoints: true,
  pattern-coil-longitudinal-scale:1.4,
)
