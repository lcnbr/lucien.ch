// Garden links and backlinks.
//
// Write `#n(<berry-phase>)[Berry phase]` to link to another page by its slug,
// or `#n(<eq-berry>)[...]` to link to an equation, figure or section on one.
// The link is checked at compile time (a typo is an error), and it records an
// edge so the target page can list this page under "Linked from".
#import "state.typ": current, preview

// Look up targets by slug for the entire archive of links.
#let link-routes() = {
  let manifest = json("/build/manifest.json")
  (
    hidden: manifest.at("hidden", default: ()).map(s => (s, true)).to-dict(),
    pages: manifest.pages.map(p => (p.slug, true)).to-dict(),
  )
}

#let n(target, page: none, body) = {
  let hidden = if preview { () } else { link-routes().hidden }
  if preview {
    // Single-page preview: other pages are not part of the compile. The
    // editor points "#<target>" at the right page (and anchor) afterwards.
    link("#" + str(target), body)
  } else if str(target) in hidden or (page != none and str(page) in hidden) {
    // A draft (or a label on one) left out of this (public) build: keep the words, drop the link
    // and the edge, so nothing points at it.
    html.span(class: "draft-link", body)
  } else {
    // The edge metadata sits inside the link body: placed after the link it
    // would make HTML export insert a stray space before punctuation.
    // Imported Obsidian section and block links also know the containing page.
    let destination = str(if page == none { target } else { page })
    let to-page = destination in link-routes().pages
    link(target, body + context {
      let here = current.get()
      if here != none and to-page {
        [#metadata((from: here.slug, to: destination)) <edge>]
        // Each page queries its incoming links directly. The graph uses all edges.
        [#metadata(here.slug) #label("incoming:" + destination)]
      }
    })
  }
}

// All edges as (from, to) pairs, deduplicated. Needs context.
#let all-edges() = query(<edge>).map(e => e.value).dedup()

// Pages that link to `slug`, as page-meta values. Needs context.
#let backlinks-of(slug) = {
  let sources = query(label("incoming:" + slug)).map(e => e.value).filter(s => s != slug).dedup()
  if sources.len() == 0 { return () }
  let metas = query(<page-meta>).map(m => m.value)
  sources.map(s => metas.find(m => m.slug == s)).filter(m => m != none)
}

#let backlinks(slug) = if not preview {
  context {
    let bl = backlinks-of(slug)
    if bl.len() > 0 {
      html.aside(class: "backlinks", {
        html.h2("Linked from")
        html.ul(bl.map(m => html.li(html.a(href: m.url, m.title))).join())
      })
    }
  }
}
