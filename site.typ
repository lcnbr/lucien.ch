// Bundle entry point: emits every page of lucien.ch.
//
//   cargo site build                  (writes build/manifest.json, then compiles)
//   typst compile --package-path vendor/typst/packages --features html,bundle --format bundle site.typ dist
#import "lib/state.typ": current
#import "lib/indexes.typ": tag-page, not-found-page, all-tags, rss, graph-data

#let manifest = json("build/manifest.json")

// Content pages, each labelled with its slug so #link(<slug>) and #n(<slug>)
// work. They include the home page (<home>), the blog and garden indexes
// (<blog>, <garden>) and the blogroll (<blogroll>), whose lists are generated
// by their templates (lib/indexes.typ).
#for entry in manifest.pages {
  [#document(entry.out, {
    current.update(entry)
    // Counters are global across a bundle; number each page from 1.
    counter(math.equation).update(0)
    counter(figure.where(kind: image)).update(0)
    counter(figure.where(kind: table)).update(0)
    counter(figure.where(kind: raw)).update(0)
    counter(footnote).update(0)
    include entry.path
  }) #label(entry.slug)]
}

// Generated pages: one per tag, plus 404.html (disables Cloudflare Pages SPA
// fallback to /index.html on unknown routes). They have no source file, so
// they are on no page (`current`), and get no Edit link.
#context for tag in all-tags() {
  document("tags/" + tag + "/index.html", { current.update(none); tag-page(tag) })
}
#document("404.html", { current.update(none); not-found-page() })

#context asset("feed.xml", rss())
#context asset("garden/graph.json", json.encode(graph-data(), pretty: false))

// Static files: css, fonts, scripts.
#for a in manifest.assets {
  asset(a.out, read(a.path, encoding: none))
}
#asset("favicon.ico", read("assets/favicon.ico", encoding: none))

// Self-contained browser presentation, authored in Typst.
#document("talks/bottom-quark-asymmetry/index.html", include "talks/heavy-quark-afb/deck.typ")

// Unlisted group-meeting presentation (reachable by URL only; not in nav, feeds, or search).
#asset("talks/group-meeting-2026-12-17/index.html", read("talks/group-meeting-2026-12-17/index.html", encoding: none))

// Minimal centered LULU splash page served at "/" on lulu.ch (functions/_middleware.js).
#asset("lulu/index.html", read("data/lulu/index.html", encoding: none))
