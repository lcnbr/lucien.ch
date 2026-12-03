// Scholarly-physics theme and layout helpers for the GammaLoop A_FB deck.
// Warm archival paper harmonizes natively with Linnest GammaLoop V1's
// #3d2645 / #6f4d85 particle palette without overriding any particle styles.

#import "@preview/typstage:0.3.0": theme, info

#let pal = (
  paper: rgb("#f8f6f2"),
  ink: rgb("#1e1b24"),
  strong: rgb("#3d2645"),      // GammaLoop V1 ink plum
  fermion: rgb("#6f4d85"),     // GammaLoop V1 fermion violet
  accent: rgb("#b8442a"),      // Forward / parity-odd vermilion
  teal: rgb("#1d6368"),        // Backward / parity-even slate-teal
  gold: rgb("#9e6b1e"),        // Open choice / caution ochre
  muted: rgb("#5c5664"),       // Accessible muted plum-gray (>6:1 on paper)
  surface: rgb("#ffffff"),
  tint: rgb("#f1ede6"),
  border: rgb("#ddd6ca"),
  rule: rgb("#d5cdc0"),
)

#let body-font = ("Literata", "DejaVu Serif")
#let ui-font = ("IBM Plex Sans", "Fira Sans", "DejaVu Sans")
#let mono-font = ("IBM Plex Mono", "Fira Mono", "DejaVu Sans Mono")
#let math-font = ("STIX Two Math", "DejaVu Math TeX Gyre")

#let slide-kickers = (
  [01 · VALIDATED NLO BENCHMARK],
  [02 · 4D LOCAL UNITARITY AT N³LO],
  [03 · SELECTED N³LO TARGETS & STATUS],
)

#let slide-processes = (
  [$e^+ e^- -> gamma^*\/Z -> t overline(t)(+g)$],
  [$e^+ e^- -> gamma^*\/Z -> Q overline(Q) + X$],
  [$e^+ e^- -> gamma^*\/Z -> Q overline(Q) + X$],
)

#let custom-header(t, title, geo, slide) = context {
  let k = geo.scale
  let d = info()
  let idx = calc.max(0, calc.min(slide-kickers.len() - 1, d.slide.number - 1))
  let kicker = slide-kickers.at(idx)
  let proc = slide-processes.at(idx)
  let mx = 30pt * k
  let inner = geo.width - 2 * mx

  place(top + left, dx: mx, dy: 13pt * k, block(width: inner, {
    grid(
      columns: (1fr, auto),
      align: (left + bottom, right + bottom),
      column-gutter: 12pt * k,
      stack(
        dir: ttb,
        spacing: 2.5pt * k,
        text(
          font: ui-font,
          size: 7.8pt * k,
          weight: "semibold",
          tracking: 1.1pt * k,
          fill: pal.accent,
          kicker,
        ),
        text(
          font: body-font,
          size: 19.5pt * k,
          weight: "bold",
          fill: pal.strong,
          title,
        ),
      ),
      text(
        font: ui-font,
        size: 9.8pt * k,
        fill: pal.strong,
        proc,
      ),
    )
    v(5.5pt * k)
    // Hairline rule with vermilion accent segment on left
    box(width: inner, height: 1.2pt * k, {
      place(top + left, rect(width: inner, height: 0.7pt * k, fill: pal.rule, stroke: none))
      place(top + left, rect(width: 44pt * k, height: 1.4pt * k, fill: pal.accent, stroke: none))
    })
  }))
}

#let custom-footer(t, d, geo) = {
  let k = geo.scale
  let mx = 30pt * k
  place(bottom + right, dx: -mx, dy: -9pt * k,
    text(
      font: mono-font,
      size: 8.8pt * k,
      fill: pal.muted,
      features: (tnum: 1),
      [#d.slide.number / #d.slide.total],
    )
  )
}

#let physics-theme = theme(
  paper: pal.paper,
  ink: pal.ink,
  strong: pal.strong,
  accent: pal.accent,
  muted: pal.muted,
  surface: pal.surface,
  border: pal.border,
  font: body-font,
  title-font: body-font,
  math-font: math-font,
  size: 12pt,
  title-size: 19.5pt,
  weight: "bold",
  header: custom-header,
  title-fill: pal.strong,
  band-height: 58pt,
  head-gap: 8pt,
  foot-gap: 18pt,
  footer: custom-footer,
  footer-rule: 0pt,
  progress: "bar",
  box: "label",
)

// Subtle inline monospace code/commit tag
#let commit(id) = text(font: mono-font, size: 0.88em, fill: pal.strong, id)

// Editorial panel box (clean, minimal chrome; optional subtle right-aligned cue)
#let panel(
  body,
  title: none,
  cue: none,
  accent: pal.strong,
  fill: pal.surface,
  inset: (x: 11pt, y: 8pt),
  width: 100%,
) = block(
  width: width,
  fill: fill,
  stroke: (left: 2.2pt + accent, rest: 0.65pt + pal.border),
  radius: (right: 4pt, left: 1.5pt),
  inset: inset,
  {
    if title != none {
      grid(
        columns: (1fr, auto),
        align: (left + horizon, right + horizon),
        text(
          font: ui-font,
          size: 8.8pt,
          weight: "bold",
          tracking: 0.45pt,
          fill: accent,
          upper(title),
        ),
        if cue != none {
          text(font: ui-font, size: 8.0pt, weight: "medium", fill: pal.muted, cue)
        } else { [] },
      )
      v(4.5pt)
    }
    body
  },
)

// Subtle border-only panel for diagrams/formulas without heavy accent bar
#let card(
  body,
  title: none,
  cue: none,
  accent: pal.strong,
  fill: pal.surface,
  inset: (x: 10pt, y: 7pt),
  width: 100%,
) = block(
  width: width,
  fill: fill,
  stroke: 0.65pt + pal.border,
  radius: 4pt,
  inset: inset,
  {
    if title != none {
      grid(
        columns: (1fr, auto),
        align: (left + horizon, right + horizon),
        text(
          font: ui-font,
          size: 8.6pt,
          weight: "bold",
          tracking: 0.45pt,
          fill: accent,
          upper(title),
        ),
        if cue != none {
          text(font: ui-font, size: 7.9pt, weight: "medium", fill: pal.muted, cue)
        } else { [] },
      )
      v(4pt)
    }
    body
  },
)

// Compact citation link
#let cite-link(label, url) = link(url, text(
  font: ui-font,
  size: 8.0pt,
  fill: pal.muted,
  underline(stroke: 0.45pt + pal.border, offset: 1.5pt, label),
))

// Bottom citation strip placed consistently at the foot of each slide
#let cite-bar(..items) = place(
  bottom + left,
  dy: 9pt,
  block(
    width: 90%,
    text(
      font: ui-font,
      size: 8.0pt,
      fill: pal.muted,
      items.pos().join([ #text(fill: pal.muted)[·] ]),
    ),
  ),
)
