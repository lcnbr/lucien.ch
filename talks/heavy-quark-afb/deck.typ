// Three-slide browser presentation:
// Massive-Top NLO Benchmark & Prospective N³LO QCD Targets with GammaLoop
// Compiled with:
//   typst compile --root . --package-path vendor/typst/packages --font-path fonts --features html talks/heavy-quark-afb/deck.typ <out.html>

#import "@preview/typstage:0.3.0": *
#import "theme.typ": pal, ui-font, mono-font, math-font, physics-theme, commit, panel, card, cite-link, cite-bar
#import "diagrams.typ": (
  born-ttbar-graph,
  top-afb-schematic,
  cut-2p-graph,
  cut-3p-graph,
  cut-4p-graph,
  cut-5p-graph,
  lu-cancellation-bar,
  secondary-flavor-graph,
  roadmap-status-map,
)

#set document(title: "Predicting the heavy-quark forward–backward asymmetry")
#show: presentation.with(
  title: none,
  theme: physics-theme,
  transition: "fade",
  transition-duration: 320,
  margin: (left: 30pt, right: 30pt, top: 20pt, bottom: 20pt),
  overflow: "error",
  drift: "error",
  pages: sys.inputs.at("pages", default: "slide"),
  style: it => {
    set par(leading: 0.54em, spacing: 0.6em)
    show math.equation: set text(font: math-font)
    it
  },
)

// ===========================================================================
// SLIDE 1: VALIDATED MASSIVE-TOP NLO BENCHMARK
// ===========================================================================
== Massive-Top Forward–Backward Benchmark at NLO

#side-by-side(
  split: (1.18fr, 1fr),
  gutter: 16pt,
  align: top,
  // LEFT COLUMN: Genuine GammaLoop Born graph + animated geometric schematic
  stack(
    dir: ttb,
    spacing: 9pt,
    card(
      title: [Born Process & Bare-Top Angle],
      inset: (x: 10pt, y: 6.5pt),
      align(center, born-ttbar-graph(unit: 11.4pt)),
    ),
    card(
      title: [Signed Direction, Correlated Covariance & Soft Damping],
      cue: [Press → / ← to step],
      inset: (x: 8pt, y: 6.5pt),
      align(center, scene(
        "top-afb",
        top-afb-schematic,
        stops: (0.0, 1.0, 2.0),
        tween: 8,
        start: 1,
        width: 396pt,
        height: 164pt,
      )),
    ),
  ),

  // RIGHT COLUMN: Synchronized benchmark narrative (large, concise, zero badge clutter)
  stack(
    dir: ttb,
    spacing: 9pt,
    panel(
      title: [Delivered Massive-Top NLO Benchmark],
      accent: pal.strong,
      inset: (x: 11pt, y: 8pt),
      {
        align(center, text(size: 11.6pt)[
          $ A_"FB"^t = frac(N, D) = frac(F - B, F + B), quad "F:" thin cos theta_t > 0 "along" arrow(p)_(e^-) $
        ])
        v(4pt)
        text(size: 10.2pt, fill: pal.ink)[
          $e^+ e^- -> gamma^*\/Z -> t overline(t)(+g)$ at $sqrt(s) = 360$–$700$ GeV, on-shell $m_t = 173$ GeV, bare outgoing top relative to incoming $e^-$.
        ]
      },
    ),

    scene-layer("top-afb", 2, panel(
      title: [LO / NLO Validation & Correlated Ratio],
      accent: pal.accent,
      inset: (x: 11pt, y: 8pt),
      text(size: 10.2pt, fill: pal.ink)[
        GammaLoop LO and NLO validated against *Max Hofer (Tables 1–2)* and *MadGraph5\_aMC\@NLO (MG5)* (project snapshot #commit("07f3579969bd")). Shared-event sampling of $N = F - B$ and $D = F + B$ captures the ratio covariance.
      ],
    )),

    scene-layer("top-afb", 3, panel(
      title: [NLO Implementation Ingredients],
      accent: pal.teal,
      fill: pal.teal.lighten(94%),
      inset: (x: 11pt, y: 8pt),
      text(size: 10.2pt, fill: pal.ink)[
        One-loop *BMHV* axial current combined with *soft-pinch damping* restores finite Monte Carlo variance across the full benchmark energy range.
      ],
    )),
  ),
)

#cite-bar(
  text(fill: pal.muted)[Max Hofer (Tables 1–2)],
  cite-link("MadGraph5_aMC@NLO: arXiv:1405.0301", "https://arxiv.org/abs/1405.0301"),
  text(fill: pal.muted)[Project snapshot: #commit("07f3579969bd")],
)


// ===========================================================================
// SLIDE 2: 4D LOCAL UNITARITY AT O(alpha_s^3) (2- TO 5-PARTON CUTS)
// ===========================================================================
== 4D Local Unitarity for 2–5 Parton Cuts at $cal(O)(alpha_s^3)$

// Top master formula banner with strictly consistent coefficients
#card(
  inset: (x: 12pt, y: 7pt),
  fill: pal.surface,
  grid(
    columns: (1.42fr, auto, 1.08fr),
    align: (center + horizon, center + horizon, center + horizon),
    column-gutter: 12pt,
    text(size: 11.2pt)[
      $ N^((3)) = integral d arrow(k) sum_(G) sum_(n=2)^5 sum_(c in cal(C)_n (G)) cal(I)_(G,c)^"odd" (arrow(k)) thin cal(J)_"FB" ({p_i}_c) $
    ],
    rect(width: 0.7pt, height: 26pt, fill: pal.border, stroke: none),
    text(size: 10.8pt)[
      $ A_"FB" = frac(N^((0)) + N^((1)) + N^((2)) + N^((3)), D^((0)) + D^((1)) + D^((2)) + D^((3))), quad N^((k)), D^((k)) ~ cal(O)(alpha_s^k) $
    ],
  ),
)

#v(5pt)

// Four-channel genuine GammaLoop V1 cut matrix (revealed step-by-step)
#let cut-card(step, title, mult-cue, channels, loops-note, diagram) = anim(
  at: step,
  enter: "fade-up",
  card(
    title: title,
    cue: text(font: mono-font, size: 7.7pt, fill: pal.accent, mult-cue),
    inset: (x: 7pt, y: 6pt),
    stack(
      dir: ttb,
      spacing: 4pt,
      align(center, box(height: 84pt, align(center + horizon, diagram))),
      line(length: 100%, stroke: 0.5pt + pal.border),
      text(font: ui-font, size: 8.6pt, weight: "semibold", fill: pal.strong, channels),
      text(font: ui-font, size: 8.0pt, fill: pal.muted, loops-note),
    ),
  ),
)

#grid(
  columns: (1fr, 1fr, 1fr, 1fr),
  column-gutter: 9pt,
  cut-card(1, [2-Parton], [VVV · V×VV], [$Q overline(Q)$], [3 virtual loops across cut], cut-2p-graph(unit: 8.9pt)),
  cut-card(2, [3-Parton], [RVV · RV×RV], [$Q overline(Q) g$], [2 virtual loops + 1 real], cut-3p-graph(unit: 8.7pt)),
  cut-card(3, [4-Parton], [RRV], [$Q overline(Q) g g, med Q overline(Q) q' overline(q)'$], [1 virtual loop + 2 real], cut-4p-graph(unit: 8.8pt)),
  cut-card(4, [5-Parton], [RRR], [$Q overline(Q) g g g, med Q overline(Q) q' overline(q)' g$], [Tree × tree · 3 real], cut-5p-graph(unit: 8.3pt)),
)

#v(5pt)

// Animated 4D Local Unitarity shared-momentum cancellation bar synced to steps 1..4
#card(
  inset: (x: 8pt, y: 5pt),
  fill: pal.surface,
  align(center, build(lu-cancellation-bar, at: (1, 2, 3, 4))),
)

#v(5pt)

// Bottom synthesis row unlocked at step 4
#anim(
  at: 4,
  enter: "fade-up",
  grid(
    columns: (1fr, 1fr),
    column-gutter: 12pt,
    panel(
      accent: pal.strong,
      fill: pal.tint,
      inset: (x: 10pt, y: 7pt),
      text(size: 9.7pt, fill: pal.ink)[
        *Shared 4D LU core:* Four-loop forward graphs sum all $n = 2..5$ cuts in shared loop momenta $arrow(k)$ before MC ($D^((k))$ via $cal(J)_"FB" -> 1$)—common machinery for both massive $t overline(t)$ and $b overline(b)$.
      ],
    ),
    panel(
      accent: pal.teal,
      fill: pal.teal.lighten(94%),
      inset: (x: 10pt, y: 7pt),
      text(size: 9.7pt, fill: pal.ink)[
        *Threshold subtraction:* Observable-sectored threshold subtraction is already wired on a separate branch (project snapshot #commit("134345ead1d9")), distinct from NLO soft-pinch damping.
      ],
    ),
  ),
)

#cite-bar(
  cite-link("Local Unitarity: arXiv:2010.01068", "https://arxiv.org/abs/2010.01068"),
  cite-link("arXiv:2203.11038", "https://arxiv.org/abs/2203.11038"),
  text(fill: pal.muted)[Project snapshot: #commit("134345ead1d9")],
)


// ===========================================================================
// SLIDE 3: TWO SELECTED MASSIVE N³LO TARGETS, STATUS & ANCHORS
// ===========================================================================
== Selected Massive N³LO Targets, Status & Anchors

// Top animated Perturbative Status Map (stages 1, 2, 3)
#card(
  title: [Validated NLO, Reachable NNLO Benchmarks & Selected Prospective N³LO Targets],
  inset: (x: 8pt, y: 5.5pt),
  align(center, build(roadmap-status-map, at: (1, 2, 3))),
)

#v(6pt)

// Bottom two-column grid: Two Selected Targets (Step 2) + Pipeline Status & Anchors (Step 3)
#grid(
  columns: (1.16fr, 1fr),
  column-gutter: 12pt,
  align: top,
  anim(
    at: 2,
    enter: "fade-up",
    panel(
      title: [Two Selected Prospective Massive Targets],
      accent: pal.accent,
      inset: (x: 10pt, y: 7pt),
      grid(
        columns: (1.26fr, 0.92fr),
        column-gutter: 8pt,
        align: (top, horizon),
        stack(
          dir: ttb,
          spacing: 5.5pt,
          text(size: 9.4pt, fill: pal.ink)[
            *1. Massive $t overline(t)$ quark-axis (OS):* extends the validated NLO benchmark; e.g. $400$–$500$ GeV $< 4 m_t$ stays single-$t overline(t)$.
          ],
          text(size: 9.4pt, fill: pal.ink)[
            *2. Massive $b overline(b)$ at $m_Z$ (OS · quark & oriented thrust):* compares both axes; multi-$b$ and thrust-sign prescriptions remain open.
          ],
          text(size: 9.4pt, fill: pal.ink)[
            *Shared vs. distinct:* both use on-shell quark masses and share massive 4D LU + higher-loop OS/mixed counterterms; $b overline(b)$ adds $g^* -> b overline(b)$ and $m_b << m_Z$.
          ],
        ),
        stack(
          dir: ttb,
          spacing: 3pt,
          align(center, secondary-flavor-graph(unit: 8.0pt)),
          align(center, text(font: ui-font, size: 7.6pt, weight: "semibold", fill: pal.gold)[$g^* -> b overline(b)$ open at $m_Z$\ (absent for $t overline(t) < 4 m_t$)]),
        ),
      ),
    ),
  ),

  anim(
    at: 3,
    enter: "fade-up",
    panel(
      title: [Pipeline Status, Remaining Work & Anchors],
      accent: pal.teal,
      inset: (x: 10pt, y: 7pt),
      stack(
        dir: ttb,
        spacing: 5.5pt,
        text(size: 9.4pt, fill: pal.ink)[
          *In flight (snapshot #commit("25a6fa244330")):* open-line non-singlet NDR 1L–3L _(not yet shipped)_.
        ],
        text(size: 9.4pt, fill: pal.ink)[
          *Remaining:* closed chiral-singlet UV, shared multiloop OS / mixed OS–$overline("MS")$ UV counterterms, and four-loop scaling.
        ],
        text(size: 9.4pt, fill: pal.ink)[
          *Validation anchors:* validated NLO $t overline(t)$, reachable massive NNLO benchmarks (quark & thrust axes), inclusive N³LO rate ($cal(J)_"FB" -> 1$), and N³LO LP signed $b$-flux for matching definitions.
        ],
      ),
    ),
  ),
)

#cite-bar(
  cite-link("NNLO massive: arXiv:1611.07942", "https://arxiv.org/abs/1611.07942"),
  cite-link("arXiv:2301.12632", "https://arxiv.org/abs/2301.12632"),
  cite-link("N³LO incl.: PRL 132, 101901", "https://doi.org/10.1103/PhysRevLett.132.101901"),
  cite-link("N³LO LP b-flux: arXiv:2609.13366", "https://arxiv.org/abs/2609.13366"),
  text(fill: pal.muted)[Project snapshot: #commit("25a6fa244330")],
)
