// Photos and galleries for albums, posts, and notes.
//
// Reads metadata from build/manifest.json (`photos`) during site builds, or
// from `--input photos=...` JSON in the /edit/ browser preview.
#import "config.typ": site
#import "state.typ": current, preview
#import "util.typ": plain

#let photo-catalog = if preview {
  json(bytes(sys.inputs.at("photos", default: "{}")))
} else {
  json("/build/manifest.json").at("photos", default: (:))
}

#let photo-slug-state = state("photo-slug", none)

#let here-photo-slug(from: auto) = {
  if from != auto { return from }
  let s = photo-slug-state.get()
  if s != none { return s }
  let here = current.get()
  if type(here) == dictionary and "slug" in here { return here.slug }
  let inp = sys.inputs.at("slug", default: "")
  if inp != "" { inp } else { none }
}

#let is-external-src(name) = (
  name.starts-with("/") or name.starts-with("http://") or name.starts-with("https://")
)

#let format-exif(entry) = {
  if type(entry) != dictionary { return none }
  let exposure = entry.at("exposure", default: none)
  let camera = entry.at("camera", default: none)
  let lens = entry.at("lens", default: none)
  let parts = ()
  if exposure != none and exposure != "" { parts.push(exposure) }
  if camera != none and camera != "" { parts.push(camera) }
  if lens != none and lens != "" {
    let dup = parts.any(p => lens in p)
    if not dup { parts.push(lens) }
  }
  if parts.len() == 0 { none } else { parts.join(" · ") }
}

#let resolve-photo(name, from: auto) = {
  let slug = here-photo-slug(from: from)
  let ext = is-external-src(name)
  let media-url = site.at("media-url", default: "/assets/photos")
  let base = if ext { "" } else if slug != none { media-url + "/" + slug + "/" } else { media-url + "/" }
  let entries = if not ext and slug != none {
    photo-catalog.at(slug, default: (:)).at("photos", default: ())
  } else { () }
  let meta = entries.find(p => type(p) == dictionary and p.at("file", default: none) == name)
  let full = if ext { name } else { base + name }
  let thumb-name = if meta != none { meta.at("thumb", default: none) } else { none }
  let thumb = if thumb-name != none and thumb-name != "" and not ext { base + thumb-name } else { none }
  let w = if meta != none { meta.at("w", default: none) } else { none }
  let h = if meta != none { meta.at("h", default: none) } else { none }
  let default-caption = if meta != none { meta.at("caption", default: none) } else { none }
  (
    file: name,
    full: full,
    thumb: thumb,
    w: w,
    h: h,
    exif-line: format-exif(meta),
    default-caption: default-caption,
  )
}

#let has-content(c) = {
  if c == none or c == [] { return false }
  if type(c) == str { return c.trim() != "" }
  let text = plain(c)
  (text != none and text.trim() != "") or (repr(c) != "[]" and repr(c) != "sequence()")
}

#let img-attrs(info, alt-text, sizes: none) = {
  let attrs = (
    src: if info.thumb != none { info.thumb } else { info.full },
    alt: alt-text,
    loading: "lazy",
    decoding: "async",
  )
  if info.thumb != none and info.w != none {
    attrs.insert("srcset", info.thumb + " 700w, " + info.full + " " + str(info.w) + "w")
    if sizes != none { attrs.insert("sizes", sizes) }
  }
  if info.w != none { attrs.insert("width", str(info.w)) }
  if info.h != none { attrs.insert("height", str(info.h)) }
  attrs
}

#let link-attrs(info, exif: true) = {
  let attrs = (
    class: "photo-link",
    href: info.full,
    "data-lightbox": "page",
  )
  if info.w != none { attrs.insert("data-w", str(info.w)) }
  if info.h != none { attrs.insert("data-h", str(info.h)) }
  if exif and info.exif-line != none { attrs.insert("data-exif", info.exif-line) }
  attrs
}

#let aspect-style(info) = {
  if info.w != none and info.h != none and info.h > 0 {
    let ar = calc.round(info.w / info.h, digits: 4)
    "--ar: " + str(ar)
  } else {
    "--ar: 1.5"
  }
}

#let normalize-item(item) = {
  if type(item) == array {
    let f = item.at(0)
    let cap = if item.len() > 1 { item.at(1) } else { none }
    (file: f, caption: cap)
  } else {
    (file: item, caption: none)
  }
}

// Single photo figure.
#let photo(file, caption: none, alt: auto, wide: false, exif: true, from: auto) = context {
  let info = resolve-photo(file, from: from)
  let cap = if has-content(caption) { caption } else { none }
  let alt-text = if alt != auto { alt } else if cap != none { plain(cap) } else if info.default-caption != none { info.default-caption } else { "" }
  if target() == "html" {
    let fig-attrs = (class: "photo", "data-photo-file": info.file)
    if wide { fig-attrs.insert("data-wide", "") }
    let sizes = if wide { "(max-width: 720px) 100vw, 1000px" } else { "(max-width: 720px) 100vw, 680px" }
    html.elem("figure", attrs: fig-attrs, {
      html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: sizes)))
      if cap != none { html.elem("figcaption", cap) }
    })
  } else {
    figure(image(info.full), caption: cap)
  }
}

// Shorthand for albums: #shot("01.webp")[Caption.] or #shot("01.webp")
#let shot(file, wide: false, alt: auto, exif: true, from: auto, ..body) = {
  let pos = body.pos()
  let cap = if pos.len() > 0 { pos.at(0) } else { none }
  photo(file, caption: cap, alt: alt, wide: wide, exif: exif, from: from)
}

// Side-by-side photo pair (or strip) matched by aspect ratio.
#let pair(..items, caption: none, wide: true, exif: true, from: auto) = context {
  let parsed = items.pos().map(normalize-item)
  if target() == "html" {
    let fig-attrs = (class: "photo-pair",)
    if wide { fig-attrs.insert("data-wide", "") }
    let shared-cap = if has-content(caption) { caption } else { none }
    html.elem("figure", attrs: fig-attrs, {
      html.div(class: "photo-pair-row", parsed.map(it => {
        let info = resolve-photo(it.file, from: from)
        let cap = if has-content(it.caption) { it.caption } else { none }
        let alt-text = if cap != none { plain(cap) } else if shared-cap != none { plain(shared-cap) } else if info.default-caption != none { info.default-caption } else { "" }
        html.elem("div", attrs: (class: "photo-pair-item", style: aspect-style(info), "data-photo-file": info.file), {
          html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: "(max-width: 520px) 100vw, 50vw")))
          if cap != none { html.elem("p", attrs: (class: "photo-subcaption"), cap) }
        })
      }).join())
      if shared-cap != none { html.elem("figcaption", shared-cap) }
    })
  } else {
    let cells = parsed.map(it => image(resolve-photo(it.file, from: from).full))
    figure(grid(columns: calc.max(1, cells.len()), gutter: 0.75em, ..cells), caption: caption)
  }
}

// Justified-row or fixed-column gallery. Calling #gallery() with no items
// renders every photo in data/photos/<slug>.json automatically.
#let gallery(..items, cols: auto, captions: auto, wide: true, exif: true, from: auto) = context {
  let cap-mode = if captions != auto { captions } else if cols != auto { "below" } else { "lightbox" }
  let slug = here-photo-slug(from: from)
  let raw-items = items.pos()
  let parsed = if raw-items.len() == 0 {
    let entries = if slug != none { photo-catalog.at(slug, default: (:)).at("photos", default: ()) } else { () }
    entries.map(e => (file: e.file, caption: e.at("caption", default: none)))
  } else {
    raw-items.map(normalize-item)
  }
  if target() == "html" {
    let layout = if cols == auto { "mosaic" } else { "grid" }
    let attrs = (
      class: "photo-gallery",
      "data-layout": layout,
      "data-captions": cap-mode,
    )
    if wide { attrs.insert("data-wide", "") }
    if cols != auto { attrs.insert("style", "--cols: " + str(cols)) }
    let sizes = if cols != auto {
      "(max-width: 460px) 100vw, (max-width: 700px) 50vw, " + str(calc.round(100 / cols)) + "vw"
    } else {
      "(max-width: 600px) 100vw, 380px"
    }
    html.elem("div", attrs: attrs, parsed.map(it => {
      let info = resolve-photo(it.file, from: from)
      let cap = if has-content(it.caption) { it.caption } else { none }
      let alt-text = if cap != none { plain(cap) } else if info.default-caption != none { info.default-caption } else { "" }
      let tile-attrs = (
        class: "photo-tile",
        style: aspect-style(info),
        "data-photo-file": info.file,
      )
      if cap != none { tile-attrs.insert("data-captioned", "") }
      html.elem("figure", attrs: tile-attrs, {
        html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: sizes)))
        if cap != none { html.elem("figcaption", attrs: (class: "photo-tile-caption"), cap) }
      })
    }).join())
  } else {
    let n = if cols == auto { 3 } else { cols }
    grid(columns: n, gutter: 0.75em, ..parsed.map(it => image(resolve-photo(it.file, from: from).full)))
  }
}

// --- Inventive & editorial layouts (automosaic, collage, spread, filmstrip, stagger, contact-sheet, compare) ---

#let normalize-rich-item(item) = {
  if type(item) == dictionary {
    (
      file: item.file,
      caption: item.at("caption", default: none),
      weight: float(item.at("weight", default: 1)),
    )
  } else if type(item) == array {
    (
      file: item.at(0),
      caption: if item.len() > 1 { item.at(1) } else { none },
      weight: if item.len() > 2 and type(item.at(2)) in (int, float) { float(item.at(2)) } else { 1.0 },
    )
  } else {
    (file: item, caption: none, weight: 1.0)
  }
}

#let is-collage-leaf(x) = {
  if type(x) == str or type(x) == dictionary { return true }
  if type(x) == array {
    if x.len() == 2 and type(x.at(0)) == str and (type(x.at(1)) == content or x.at(1) == none) {
      return true
    }
    if x.len() == 3 and type(x.at(0)) == str and (type(x.at(1)) == content or x.at(1) == none) and type(x.at(2)) in (int, float) {
      return true
    }
  }
  false
}

#let photo-ratio(info) = {
  if info.w != none and info.h != none and info.h > 0 { info.w / info.h } else { 1.5 }
}

#let build-split-tree(node, axis, from) = {
  if is-collage-leaf(node) {
    let it = normalize-rich-item(node)
    let info = resolve-photo(it.file, from: from)
    return (kind: "leaf", item: it, info: info, ar: photo-ratio(info))
  }
  let next-axis = if axis == "h" { "v" } else { "h" }
  let children = node.map(c => build-split-tree(c, next-axis, from))
  if children.len() == 1 { return children.first() }
  let ar = if axis == "h" {
    children.map(c => c.ar).sum()
  } else {
    1.0 / children.map(c => 1.0 / c.ar).sum()
  }
  (kind: "node", axis: axis, children: children, ar: ar)
}

#let render-split-html(tree, exif: true, sizes: "(max-width: 720px) 100vw, 50vw") = {
  if tree.kind == "leaf" {
    let info = tree.info
    let cap = if has-content(tree.item.caption) { tree.item.caption } else { none }
    let alt-text = if cap != none { plain(cap) } else if info.default-caption != none { info.default-caption } else { "" }
    let tile-attrs = (
      class: "photo-tile split-leaf",
      style: "--ar: " + str(calc.round(tree.ar, digits: 4)),
      "data-photo-file": info.file,
    )
    if cap != none { tile-attrs.insert("data-captioned", "") }
    html.elem("figure", attrs: tile-attrs, {
      html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: sizes)))
      if cap != none { html.elem("figcaption", attrs: (class: "photo-tile-caption"), cap) }
    })
  } else {
    let attrs = (
      class: "split-node",
      "data-axis": tree.axis,
      style: "--ar: " + str(calc.round(tree.ar, digits: 4)),
    )
    html.elem("div", attrs: attrs, tree.children.map(c => render-split-html(c, exif: exif, sizes: sizes)).join())
  }
}

#let render-split-pdf(tree) = {
  if tree.kind == "leaf" {
    image(tree.info.full)
  } else if tree.axis == "h" {
    grid(columns: tree.children.map(c => c.ar * 1fr), gutter: 0.45em, ..tree.children.map(render-split-pdf))
  } else {
    stack(spacing: 0.45em, ..tree.children.map(render-split-pdf))
  }
}

// Explicit recursive aspect-ratio slicing tree (inspired by @preview/automosaic).
// Each nested array flips axis: horizontal -> vertical -> horizontal.
#let collage(..items, axis: "horizontal", caption: none, wide: true, exif: true, from: auto) = context {
  let raw = items.pos()
  if raw.len() == 0 { return none }
  let root = if raw.len() == 1 and type(raw.at(0)) == array and not is-collage-leaf(raw.at(0)) {
    raw.at(0)
  } else {
    raw
  }
  let ax = if axis == "vertical" or axis == "v" { "v" } else { "h" }
  let tree = build-split-tree(root, ax, from)
  if target() == "html" {
    let attrs = (
      class: "split-tree",
      style: "--ar: " + str(calc.round(tree.ar, digits: 4)),
    )
    if wide { attrs.insert("data-wide", "") }
    let shared-cap = if has-content(caption) { caption } else { none }
    if shared-cap != none {
      let fig-attrs = (class: "photo-collage",)
      if wide { fig-attrs.insert("data-wide", "") }
      html.elem("figure", attrs: fig-attrs, {
        html.elem("div", attrs: (class: "split-tree", style: "--ar: " + str(calc.round(tree.ar, digits: 4))), render-split-html(tree, exif: exif))
        html.elem("figcaption", shared-cap)
      })
    } else {
      html.elem("div", attrs: attrs, render-split-html(tree, exif: exif))
    }
  } else {
    figure(render-split-pdf(tree), caption: caption)
  }
}

#let split-leaf-areas(tree, w, h) = {
  if tree.kind == "leaf" {
    return ((weight: tree.item.weight, area: w * h),)
  }
  let out = ()
  for c in tree.children {
    if tree.axis == "h" {
      let cw = h * c.ar
      out += split-leaf-areas(c, cw, h)
    } else {
      let ch = w / c.ar
      out += split-leaf-areas(c, w, ch)
    }
  }
  out
}

#let score-split-tree(tree, target-ratio) = {
  let areas = split-leaf-areas(tree, tree.ar, 1.0)
  let total-area = calc.max(0.0001, areas.map(a => a.area).sum())
  let total-w = calc.max(0.0001, areas.map(a => a.weight).sum())
  let area-err = 0.0
  let tiny-pen = 0.0
  for a in areas {
    let actual = a.area / total-area
    let target-share = a.weight / total-w
    let diff = (actual - target-share) / target-share
    area-err += diff * diff
    if actual < 0.08 { tiny-pen += 2.0 }
  }
  let ratio-err = calc.pow((tree.ar - target-ratio) / calc.max(0.2, target-ratio), 2) * 1.4
  area-err + ratio-err + tiny-pen
}

#let enum-split-trees(leaves, axis) = {
  let n = leaves.len()
  if n == 1 { return (leaves.first(),) }
  let next-axis = if axis == "h" { "v" } else { "h" }
  let out = ()
  // Flat row/column option for compact spreads.
  if n <= 4 {
    let ar = if axis == "h" {
      leaves.map(l => l.ar).sum()
    } else {
      1.0 / leaves.map(l => 1.0 / l.ar).sum()
    }
    out.push((kind: "node", axis: axis, children: leaves, ar: ar))
  }
  for cut in range(1, n) {
    let lefts = enum-split-trees(leaves.slice(0, cut), next-axis)
    let rights = enum-split-trees(leaves.slice(cut, n), next-axis)
    for l in lefts {
      for r in rights {
        let ar = if axis == "h" {
          l.ar + r.ar
        } else {
          1.0 / (1.0 / l.ar + 1.0 / r.ar)
        }
        out.push((kind: "node", axis: axis, children: (l, r), ar: ar))
      }
    }
  }
  out
}

#let chunk-spreads(items) = {
  let n = items.len()
  if n <= 5 { return (items,) }
  let chunks = ()
  let i = 0
  while i < n {
    let rem = n - i
    let take = if rem <= 5 {
      rem
    } else if rem == 6 {
      3
    } else if rem == 7 {
      4
    } else if rem == 9 {
      5
    } else {
      4
    }
    chunks.push(items.slice(i, i + take))
    i += take
  }
  chunks
}

// Automatic recursive aspect-ratio slicing solver (inspired by @preview/automosaic).
// Supports per-item weights and `variant: 1, 2, 3...` to cycle top-ranked arrangements.
#let automosaic(..items, variant: 1, target-ratio: 1.5, wide: true, exif: true, from: auto) = context {
  let slug = here-photo-slug(from: from)
  let raw = items.pos()
  let parsed = if raw.len() == 0 {
    let entries = if slug != none { photo-catalog.at(slug, default: (:)).at("photos", default: ()) } else { () }
    entries.map(e => (file: e.file, caption: e.at("caption", default: none), weight: 1.0))
  } else {
    raw.map(normalize-rich-item)
  }
  if parsed.len() == 0 { return none }

  let leaves = parsed.map(it => {
    let info = resolve-photo(it.file, from: from)
    (kind: "leaf", item: it, info: info, ar: photo-ratio(info))
  })
  let spreads = chunk-spreads(leaves)
  let chosen = spreads.enumerate().map(((si, group)) => {
    let candidates = (..enum-split-trees(group, "h"), ..enum-split-trees(group, "v"))
    let scored = candidates.map(t => (tree: t, score: score-split-tree(t, target-ratio)))
      .sorted(key: e => e.score)
    let pick = calc.rem(calc.max(1, variant) - 1, scored.len())
    scored.at(pick).tree
  })

  if target() == "html" {
    let wrap-attrs = (class: "photo-automosaic", "data-variant": str(variant))
    if wide { wrap-attrs.insert("data-wide", "") }
    html.elem("div", attrs: wrap-attrs, chosen.map(tree => {
      let attrs = (
        class: "split-tree",
        style: "--ar: " + str(calc.round(tree.ar, digits: 4)),
      )
      html.elem("div", attrs: attrs, render-split-html(tree, exif: exif))
    }).join())
  } else {
    stack(spacing: 0.75em, ..chosen.map(render-split-pdf))
  }
}

// Editorial magazine spread: hero photo alongside 1-2 stacked detail frames.
#let spread(hero, details: (), caption: none, flip: false, wide: true, exif: true, from: auto) = context {
  let hero-it = normalize-rich-item(hero)
  let hero-info = resolve-photo(hero-it.file, from: from)
  let detail-list = (if type(details) == array { details } else { (details,) }).map(normalize-rich-item)
  if target() == "html" {
    let fig-attrs = (class: "photo-spread",)
    if wide { fig-attrs.insert("data-wide", "") }
    if flip { fig-attrs.insert("data-flip", "") }
    let hero-cap = if has-content(hero-it.caption) { hero-it.caption } else { none }
    let shared-cap = if has-content(caption) { caption } else { none }
    let hero-alt = if hero-cap != none { plain(hero-cap) } else if shared-cap != none { plain(shared-cap) } else if hero-info.default-caption != none { hero-info.default-caption } else { "" }
    html.elem("figure", attrs: fig-attrs, {
      html.div(class: "spread-grid", {
        html.elem("figure", attrs: (class: "photo-tile spread-hero", style: aspect-style(hero-info), "data-photo-file": hero-info.file), {
          html.elem("a", attrs: link-attrs(hero-info, exif: exif), html.elem("img", attrs: img-attrs(hero-info, hero-alt, sizes: "(max-width: 640px) 100vw, 62vw")))
          if hero-cap != none { html.elem("figcaption", attrs: (class: "photo-tile-caption"), hero-cap) }
        })
        html.div(class: "spread-side", {
          detail-list.map(d => {
            let di = resolve-photo(d.file, from: from)
            let dc = if has-content(d.caption) { d.caption } else { none }
            let da = if dc != none { plain(dc) } else if di.default-caption != none { di.default-caption } else { "" }
            html.elem("figure", attrs: (class: "photo-tile spread-detail", style: aspect-style(di), "data-photo-file": di.file), {
              html.elem("a", attrs: link-attrs(di, exif: exif), html.elem("img", attrs: img-attrs(di, da, sizes: "(max-width: 640px) 100vw, 35vw")))
              if dc != none { html.elem("figcaption", attrs: (class: "photo-tile-caption"), dc) }
            })
          }).join()
        })
      })
      if shared-cap != none { html.elem("figcaption", shared-cap) }
    })
  } else {
    let right = stack(spacing: 0.5em, ..detail-list.map(d => image(resolve-photo(d.file, from: from).full)))
    let left = image(hero-info.full)
    let cells = if flip { (right, left) } else { (left, right) }
    figure(grid(columns: (1.55fr, 1fr), gutter: 0.6em, ..cells), caption: caption)
  }
}

#let frame-code(i) = {
  let n = str(i + 1)
  if i + 1 < 10 { "0" + n + "A" } else { n + "A" }
}

// Horizontal 35mm scroll-snap strip.
#let filmstrip(..items, numbers: true, captions: "below", wide: true, exif: true, from: auto) = context {
  let slug = here-photo-slug(from: from)
  let raw = items.pos()
  let parsed = if raw.len() == 0 {
    let entries = if slug != none { photo-catalog.at(slug, default: (:)).at("photos", default: ()) } else { () }
    entries.map(e => (file: e.file, caption: e.at("caption", default: none), weight: 1.0))
  } else {
    raw.map(normalize-rich-item)
  }
  if target() == "html" {
    let attrs = (class: "photo-filmstrip", "data-captions": captions)
    if wide { attrs.insert("data-wide", "") }
    html.elem("div", attrs: attrs, {
      html.div(class: "filmstrip-track", parsed.enumerate().map(((i, it)) => {
        let info = resolve-photo(it.file, from: from)
        let cap = if has-content(it.caption) { it.caption } else { none }
        let alt-text = if cap != none { plain(cap) } else if info.default-caption != none { info.default-caption } else { "" }
        html.elem("figure", attrs: (class: "photo-tile filmstrip-frame", style: aspect-style(info), "data-photo-file": info.file), {
          html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: "(max-width: 600px) 85vw, 520px")))
          if numbers or cap != none {
            html.elem("figcaption", attrs: (class: "filmstrip-meta"), {
              if numbers { html.span(class: "filmstrip-num", frame-code(i)) }
              if cap != none { html.span(class: "filmstrip-cap", cap) }
            })
          }
        })
      }).join())
    })
  } else {
    grid(columns: calc.min(4, calc.max(1, parsed.len())), gutter: 0.45em, ..parsed.map(it => image(resolve-photo(it.file, from: from).full)))
  }
}

// Monograph / photobook asymmetric staggered cadence.
#let stagger(..items, wide: true, exif: true, from: auto) = context {
  let slug = here-photo-slug(from: from)
  let raw = items.pos()
  let parsed = if raw.len() == 0 {
    let entries = if slug != none { photo-catalog.at(slug, default: (:)).at("photos", default: ()) } else { () }
    entries.map(e => (file: e.file, caption: e.at("caption", default: none), weight: 1.0))
  } else {
    raw.map(normalize-rich-item)
  }
  if target() == "html" {
    let attrs = (class: "photo-stagger",)
    if wide { attrs.insert("data-wide", "") }
    html.elem("div", attrs: attrs, parsed.enumerate().map(((i, it)) => {
      let info = resolve-photo(it.file, from: from)
      let cap = if has-content(it.caption) { it.caption } else { none }
      let alt-text = if cap != none { plain(cap) } else if info.default-caption != none { info.default-caption } else { "" }
      let slot = str(calc.rem(i, 6))
      html.elem("figure", attrs: (class: "photo-tile stagger-item", "data-slot": slot, style: aspect-style(info), "data-photo-file": info.file), {
        html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: "(max-width: 640px) 100vw, 720px")))
        if cap != none { html.elem("figcaption", attrs: (class: "photo-tile-caption"), cap) }
      })
    }).join())
  } else {
    stack(spacing: 1em, ..parsed.map(it => figure(image(resolve-photo(it.file, from: from).full), caption: it.caption)))
  }
}

// Numbered darkroom-style film contact sheet (uncropped frames).
#let contact-sheet(..items, cols: 4, numbers: true, wide: true, exif: true, from: auto) = context {
  let slug = here-photo-slug(from: from)
  let raw = items.pos()
  let parsed = if raw.len() == 0 {
    let entries = if slug != none { photo-catalog.at(slug, default: (:)).at("photos", default: ()) } else { () }
    entries.map(e => (file: e.file, caption: e.at("caption", default: none), weight: 1.0))
  } else {
    raw.map(normalize-rich-item)
  }
  if target() == "html" {
    let attrs = (class: "photo-contact", style: "--cols: " + str(cols))
    if wide { attrs.insert("data-wide", "") }
    html.elem("div", attrs: attrs, parsed.enumerate().map(((i, it)) => {
      let info = resolve-photo(it.file, from: from)
      let cap = if has-content(it.caption) { it.caption } else { none }
      let alt-text = if cap != none { plain(cap) } else if info.default-caption != none { info.default-caption } else { "" }
      let num = if i + 1 < 10 { "0" + str(i + 1) } else { str(i + 1) }
      let tile-attrs = (class: "photo-tile contact-tile", "data-photo-file": info.file)
      if cap != none { tile-attrs.insert("data-captioned", "") }
      html.elem("figure", attrs: tile-attrs, {
        html.elem("a", attrs: link-attrs(info, exif: exif), html.elem("img", attrs: img-attrs(info, alt-text, sizes: "(max-width: 560px) 50vw, 240px")))
        if numbers { html.span(class: "contact-num", num) }
        if cap != none { html.elem("figcaption", attrs: (class: "photo-tile-caption"), cap) }
      })
    }).join())
  } else {
    grid(columns: cols, gutter: 0.4em, ..parsed.map(it => image(resolve-photo(it.file, from: from).full)))
  }
}

// Interactive before/after split reveal slider.
#let compare(before, after, before-label: none, after-label: none, caption: none, wide: true, from: auto) = context {
  let b-it = normalize-rich-item(before)
  let a-it = normalize-rich-item(after)
  let b-info = resolve-photo(b-it.file, from: from)
  let a-info = resolve-photo(a-it.file, from: from)
  let b-lbl = if before-label != none { before-label } else if has-content(b-it.caption) { b-it.caption } else { none }
  let a-lbl = if after-label != none { after-label } else if has-content(a-it.caption) { a-it.caption } else { none }
  let shared-cap = if has-content(caption) { caption } else { none }
  if target() == "html" {
    let fig-attrs = (class: "photo-compare", "data-photo-file": b-info.file)
    if wide { fig-attrs.insert("data-wide", "") }
    let ar = str(calc.round(photo-ratio(a-info), digits: 4))
    let b-src = if b-info.full != none { b-info.full } else { b-info.thumb }
    let a-src = if a-info.full != none { a-info.full } else { a-info.thumb }
    html.elem("figure", attrs: fig-attrs, {
      html.elem("div", attrs: (class: "compare-stage", style: "--ar: " + ar + "; --pos: 50%;"), {
        html.elem("img", attrs: (class: "compare-after", src: a-src, alt: if a-lbl != none { plain(a-lbl) } else { "" }, loading: "lazy", decoding: "async"))
        html.elem("img", attrs: (class: "compare-before", src: b-src, alt: if b-lbl != none { plain(b-lbl) } else { "" }, loading: "lazy", decoding: "async"))
        if b-lbl != none { html.span(class: "compare-label compare-label-before", b-lbl) }
        if a-lbl != none { html.span(class: "compare-label compare-label-after", a-lbl) }
        html.div(class: "compare-divider", html.span(class: "compare-handle", aria-hidden: true, "↔"))
        html.elem("input", attrs: (type: "range", class: "compare-range", min: "0", max: "100", value: "50", "aria-label": "Before and after comparison"))
      })
      if shared-cap != none { html.elem("figcaption", shared-cap) }
    })
  } else {
    figure(grid(columns: 2, gutter: 0.5em, image(b-info.full), image(a-info.full)), caption: caption)
  }
}
