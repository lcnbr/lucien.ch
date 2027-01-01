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

I had thus gotten the logo bug. 
It is a very satisfying and challenging artistic problem, because you are trying to communicate something in the most succinct way, without loosing too much in the process. 
It still needs to be distinctive and memorable, without being too complicated to recognize easily. 
Mind you, the "need" here is very different for a child and a company!

So whenever I have the opportunity to design a logo, I try to take it. Of course that starts with my own logo.


= ― • • ― • •

The dash-dot-dot-dash-dot-dot strip in the corner of this site is not Morse code. It is the letters *L U L U* reduced to one horizontal slice: the bottom bars of the two `L`s become the dashes, and the top tips of the two `U`s become the pairs of dots.

#lulu-animation()

Arguably this is almost too minimal, but I like the fact that it invites questioning from the viewer. The animation immediately answers its origin, and the simplicity makes it possible to use it in multiple ways, like this site's scrollbar or stacked as a favicon. Also the dimensions are not really very important, so it can be reproduced in unicode#footnote[In plain Unicode, the single-row strip can be written `―••―••` (`U+2015` _horizontal bar_ and `U+2022` _bullet_), or—stacked into two rows like the favicon—the whole mark fits into just two code points: `=∷` (`U+003D` followed by `U+2237` _proportion_).] making it extremely portable. Also it can essentially be drawn in any svg editor/ software. As I am a fan of typst, I of course went for that to draw it and iterate on the dimensions. The logo is so simple that normal typst primitives are enough, but I also wanted to learn cetz, so I used it here.

= Local Unitarity (`LU`)


I'm a PhD student working at the university of Bern, and the workhorse method that underpins my research is Local Unitarity (developed by my supervisor). 
Local Unitarity puts real and virtual contributions to a scattering cross-section into one shared representation, cutting forward-scattering graphs into an amplitude and its conjugate. 

So of course I wanted to make a logo, that would sort of represent this method and our collaboration. Since it involves cutting graphs, and it enables direct monte-carlo integration, I knew it needed to have the integral symbol, some sort of cutting visual, and naturally include the initials of Local Unitarity (LU). I landed on an ambigram, cut by an integral sign
#footnote[it is not lost on me that it also spells out my nickname LULU, but I assure you it was not intentional!].


#lu-mark()

I then showed this to my colleages, and one of them came back with a brilliant idea, what if we tiled the plane with it? The original logo was of course not designed with this in mind so the tiling wasn't perfect, so I went back with the tiling constraint to the single logo. This essentially forced the design in (classic form following function), and landed on a very cohesive and _tilable_ logo!

The way this logo is drawn also forced me to understand how actual logo design is made. I always start by drawing out my ideas on normal pencil and paper, and only really go to typst once I am mostly happy with the idea. I don't have that much experience with digital design so to simplify my life, I used stroked simple paths (since the logo is simple enough). However I very quickly hit two problems:

1. Joining strokes is finicky, either you let them overlap (with round endcaps), or you are left with 0 width spaces that can be visible depending on the svg viewer you use.
2. To get the integral sign to look like it cuts through well, I need to fake it with a background colored stroke, since there is no other way to get the stroke to end in a way that follow the integral sign's curve

Both of these were signs I was using a setup that was a bit too primitive for what I wanted to create. The key observation was that instead of using a stroked path, which can be interpreted differently based on the viewer and cannot express the cutting with the integral, I should be using zero width paths that are closed and filled. This give me full control over the "stroke" width, allows for joining (using cetz boolean ops) and lets me correctly implement the cutting.

It wasn't as smooth sailing as I make it out to be. This is mainly because the typst ecosystem is not necessarily fully mature, nor is it really designed for such in depth svg work. But we live in the agentic era, so I could make the perfect toolkit myself! Eventually this lead to the kurvst library, whose most usefull function for this project was to enable offsetting curves. This combined with boolean operations make this logo quite easy to realize! Having it in typst also means that tiling is essentially two for loops away!

#lu-tiling()

What makes `LU` tile so cleanly is the pair of symmetries built into its outline (`line-width = 0.5`). The cut wave runs from $(-2.75, 0.75)$ to $(2.75, -0.75)$ with vertical tangents at both ends—a displacement of $bold(a) = (5.5, -1.5)$—so shifting copies by $bold(a)$ joins every wave smoothly into an unbroken ribbon. Stacking rows along $bold(b) = (2.25, 3.5)$ then fuses each tile's top inverted `˥` foot flush onto the bottom `L` foot of the copy above.#footnote[Rotating the whole lattice by $-arctan(1.5 slash 5.5) approx -15.3 degree$ levels the continuous waves horizontally across the page—try the *Level wave* toggle below.] 

Also since I now expres it as an outline, I can get the outline version of the logo and the tiling, so I could cut it out with a laser cutter!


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
