The local packages contain the drawing runtime from
[GammaLoop at `cd79757`](https://github.com/alphal00p/gammaloop/tree/cd79757a5285b44dbe29feed37040a731ace795e).

- `linnest/0.1.0` contains the graph, layout, drawing and network modules and
  WebAssembly plugin from `crates/linnest/typst`, the three particle styles
  from its `examples/map-style.typ`, and the curve runtime from
  `crates/kurvst/typst`. The imports resolve within the packaged source tree.
- Its `gammaloop/` directory contains the figure, layout and physics style
  templates from `assets/embedded/drawing/templates`. The local model binding
  uses the templates' built-in particle map. The garden's `lib/gammaloop.typ`
  embeds the V1 renderer with small solid vertices and explicit edge labels.
- `cetz-linnest/0.5.1` is GammaLoop's copy of CeTZ from
  `vendor/typst-packages/preview/cetz/0.5.1`. Linnest and Kurvst import this
  package under a local name because its marker and label placement APIs extend
  the registry version. Its `cetz-core` directory includes the upstream patches
  and build instructions.

The license files accompany the corresponding packages. To use the checkout's
packages in a standalone Typst command, pass `--package-path vendor/typst/packages`.

A figure module can import `feynman` and `graph` from `/lib/gammaloop.typ`.
Pass a native `graph.build(...)` or DOT string to `feynman`. The default
layout measures labels, positions the vertices and routes edges. In amplitude
mode, incoming and outgoing external legs are grouped on opposite sides. Supply
`layouts`, `style`, `draw` or physics `options` to customize an individual
figure. The editor build mirrors the same package into its local registry.
