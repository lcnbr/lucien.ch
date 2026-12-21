#import "/lib/post.typ": post
#import "/data/posts/logos/figures.typ": (
  logo-assets,
  lulu-animation,
  lu-mark,
  lu-tiling,
  gammaloop-mark,
  gammaloop-tiling,
  alphaloop-mark,
  gammaboard-mark,
)

#show: post.with(
  title: [Logos],
  date: "2026-12-07",
  summary: "Five geometric marks drawn in code—my own site logo, Local Unitarity, GammaLoop, AlphaLoop, and GammaBoard—plus plane tilings for LU and GammaLoop.",
  tags: ("meta", "typst", "geometry"),
  draft: true,
)

#logo-assets()

I've always had quite a fascination with logos. I remember as a kid trying to come up with a sort of signature for my drawings and paintings, having seen that a lot of artists had distinctive signatures. I was also really into architecture at the time, and I think skylines were all the rage. So my first logo was Lulu, my nickname since always, with a skyline (of no real city), and a sun that completed it into a rectangular shape. It actually isn't all that bad if I'm honest, especially for a 13 year old. Of course the sun gives it a very childish aspect, but it is sort of offset by the geometry of it all. 

I had thus gotten the logo bug. It is a very satisfying and challenging artistic problem, because you are trying to communicate something in the most succinct way, without loosing too much in the process. It still needs to be distinctive and memorable, without being too complicated to recognize easily. Mind you, the "need" here is very different for a child and a company!

A small geometric mark is at its best when every stroke carries a single idea and nothing is left over. When you define that mark in code rather than dragging Bézier handles by hand, two nice things happen for free: the exact same geometry can drive an animation, and its symmetries tell you straight away how to tile the plane with it.

Here are five marks I have worked with—my own site logo first, followed by four marks from our Local Unitarity collaboration (`LU`, `γLOOP`, `αLOOP`, and `γBOARD`), with plane tilings for `LU` and `γLOOP`.

= My own mark: ― • • ― • •

The dash-dot-dot-dash-dot-dot strip in the corner of this site is not Morse code. It is the letters *L U L U* reduced to one horizontal slice: the bottom bars of the two `L`s become the dashes, and the top tips of the two `U`s become the pairs of dots.#footnote[In plain Unicode, the single-row strip can be written `―••―••` (`U+2015` _horizontal bar_ and `U+2022` _bullet_), or—stacked into two rows like the favicon—the whole mark fits into just two code points: `=∷` (`U+003D` followed by `U+2237` _proportion_).]

#lulu-animation()

The whole logo is specified once, by four numbers in `lib/logo.typ`: dashes `1.65` units long and `0.40` thick with rounded ends, dots `0.52` across, and `0.50` gaps between pieces (`7.88` units in all).#footnote[The dots are slightly wider than the dash thickness (`0.52` against `0.40`) for optical weight: a circle with the same diameter as a long bar looks timid next to it. In the animation above, the dots swell into that optical weight mid-drop.] From that single tuple, the site draws the inline SVG in the header and footer, stacks it into two rows for the favicon, prints it onto the PDF CV, and turns it into the scroll mark that crawls around the edge of the window as you read.

= Local Unitarity (`LU`)

Local Unitarity puts real and virtual contributions to a scattering cross-section into one shared representation, cutting forward-scattering graphs across the middle into an amplitude and its conjugate. The `LU` mark turns that picture into an ambigram: the letters `L U` sit on the bottom, a $180 degree$-rotated copy sits on top, and a single cubic Bézier wave slices through all three uprights like a unitarity cut.

#lu-mark()

Rather than faking the gaps where the cut crosses the letters by painting a thicker stroke in the background colour, the newer outline version constructs `LU` as a closed filled polygon and subtracts a widened parallel copy of the Bézier wave directly from it. Every gap follows the exact curvature of the wave and stays genuinely transparent on any surface.

What makes `LU` tile so cleanly is the pair of symmetries built into its outline (`line-width = 0.5`). The cut wave runs from $(-2.75, 0.75)$ to $(2.75, -0.75)$ with vertical tangents at both ends—a displacement of $bold(a) = (5.5, -1.5)$—so shifting copies by $bold(a)$ joins every wave smoothly into an unbroken ribbon. Stacking rows along $bold(b) = (2.25, 3.5)$ then fuses each tile's top inverted `˥` foot flush onto the bottom `L` foot of the copy above.#footnote[Rotating the whole lattice by $-arctan(1.5 slash 5.5) approx -15.3 degree$ levels the continuous waves horizontally across the page—try the *Level wave* toggle below.]

#lu-tiling()

= GammaLoop (`γLOOP`)

GammaLoop needed a wordmark that still felt like a knot diagram. One uninterrupted stroke draws the loop of $gamma$, rises into a horizontal over-bar crossing `L`, `O`, and `O`, and curls right into the bowl of `P`. Using Kurvst and CeTZ, each letter centerline is expanded into a filled outline, unioned together, and then cut by boolean-subtracting a widened strip around the overpass.#footnote[Because the overpass is subtracted geometrically rather than masked in white, the exported SVG has real transparent gaps at every crossing.]

#gammaloop-mark()

To tile the plane cleanly with the Kurvst `γLOOP` mark, you pair an upright copy with a $180 degree$-rotated copy centred on the midpoint of `L`'s horizontal foot—dropping each copy's first `O` so the partner's $gamma$ loop takes its place, and cutting the exact same `0.15u` boolean overbar gap where each horizontal bar crosses that loop. Repeating the interlocked $p 2$ pair along $bold(a) = (7.8, -2.78)$ fuses every `P` lower stem colinearly into the next `L` upper stem and joins opposite $gamma$ wings tip-to-tip into smooth unbroken S-curves; stepping rows along the nearly orthogonal vector $bold(b) = (3.9, 10.21)$ packs the diagonal ribbons with even negative space and zero overlapping strokes.

#gammaloop-tiling()

= AlphaLoop (`αLOOP`)

The newer AlphaLoop mark is a direct sibling to `γLOOP`: it reuses the exact same `L`, `O`, `O`, `P`, and boolean overpass, swapping the hanging $gamma$ for a compact $alpha$ sitting right on `LOOP`'s baseline. Its upper arm flows straight into the over-bar while its lower tail stays free.

#alphaloop-mark()

= GammaBoard (`γBOARD`)

GammaBoard is the live monitoring dashboard for GammaLoop integration runs, so its mark plays a joke on `γLOOP`: the same sweeping $gamma$ rises out of its loop, and instead of flattening into a straight over-bar it breaks into a simulated Monte Carlo convergence trace—complete with $plus.minus 1 sigma$ and $plus.minus 2 sigma$ uncertainty bands—settling down over `BOARD`.

#gammaboard-mark()
