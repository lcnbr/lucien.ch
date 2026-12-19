// The HTML shell shared by every page: <head>, site header, footer.
#import "config.typ": site
#import "state.typ": current, preview
#import "logo.typ": logo-shape, logo-parts

// Build commit metadata emitted by tools/site into build/manifest.json.
#let build-info = if preview { none } else { json("/build/manifest.json").at("build", default: none) }

// Which header section a path belongs to, and the trail of links above the
// page heading ("About › Thesis" on a thesis chapter). Sections and the pages
// under them are set in config.typ (`nav`, `more`).
#let section-of(path) = if path == none { none } else {
  site.nav.find(n => path.starts-with(n.href) or n.also.any(a => path.starts-with(a)))
}
#let crumbs(path) = {
  let n = section-of(path)
  if n == none { return () }
  let out = if path != n.href { ((label: n.label, href: n.href),) } else { () }
  // Pages between the section and this one, e.g. a thesis above its chapters.
  let parts = path.trim("/").split("/")
  let metas = query(<page-meta>).map(m => m.value)
  for i in range(1, parts.len()) {
    let url = "/" + parts.slice(0, i).join("/") + "/"
    if url == n.href { continue }
    let m = metas.find(m => m.at("url", default: none) == url)
    if m != none { out.push((label: m.title-text, href: url)) }
  }
  out
}

// The logo (lib/logo.typ) as inline SVG in the text colour, in units of u.
// The final dot carries .ci-logo-dot so assets/ci.js can tint it with CI state.
#let logo(class: "logo") = {
  let n(x) = str(calc.round(x, digits: 3))
  let (thick, dot) = (logo-shape.thick, logo-shape.dot)
  let h = calc.max(thick, dot)
  let (parts, len) = logo-parts()
  let last = parts.len() - 1
  let shapes = parts.enumerate().map(((i, (kind, x, w))) => if kind == "dash" {
    html.elem("rect", attrs: (x: n(x), y: n((h - thick) / 2), width: n(w), height: n(thick), rx: n(thick / 2)))
  } else {
    let a = (cx: n(x + w / 2), cy: n(h / 2), r: n(w / 2))
    if i == last { a.insert("class", "ci-logo-dot") }
    html.elem("circle", attrs: a)
  })
  html.elem("svg", attrs: (class: class, viewBox: "0 0 " + n(len) + " " + n(h), "aria-hidden": "true"), shapes.join())
}

// The sections and search, then the logo on the right, linking home. The
// scroll mark (assets/mark.js) takes over from this logo once it has scrolled
// up to the top edge of the window.
#let nav-bar(path) = html.header(class: "site-header", {
  html.nav(aria-label: "Site", {
    let here = section-of(path)
    for n in site.nav {
      if here != none and here.href == n.href {
        html.a(href: n.href, aria-current: if path == n.href { "page" } else { true }, n.label)
      } else { html.a(href: n.href, n.label) }
    }
    html.span(class: "header-tools", {
      // Opens the search overlay (assets/search.js); also Ctrl/⌘ K or "/".
      html.button(class: "search-open", type: "button", aria-label: "Search", {
        html.elem("svg", attrs: (viewBox: "0 0 24 24", "aria-hidden": "true"), html.elem("path", attrs: (d: "M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Zm5.3-2.2L21 21")))
        html.span(class: "search-label", "Search")
        html.elem("kbd", attrs: (class: "search-key"), "⌘K")
      })
      // Light/dark mode toggle (assets/theme.js).
      html.button(class: "theme-toggle", type: "button", aria-label: "Toggle color theme", {
        html.elem("svg", attrs: (class: "icon-moon", viewBox: "0 0 24 24", "aria-hidden": "true"), html.elem("path", attrs: (d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z")))
        html.elem("svg", attrs: (class: "icon-sun", viewBox: "0 0 24 24", "aria-hidden": "true"), {
          html.elem("circle", attrs: (cx: "12", cy: "12", r: "4"))
          html.elem("path", attrs: (d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"))
        })
      })
    })
  })
  if build-info != none and build-info.sha != "" {
    let repo = site.giscus.repo
    let commit-url = "https://github.com/" + repo + "/commit/" + build-info.sha
    html.span(class: "site-brand", {
      html.a(class: "site-title", href: "/", aria-label: site.title, logo())
      html.elem("a", attrs: (
        class: "ci-dot-link",
        href: commit-url,
        target: "_blank",
        rel: "noopener",
        "aria-label": "Build " + build-info.short,
        "data-tip": "Build " + build-info.short,
      ), "")
    })
  } else {
    html.a(class: "site-title", href: "/", aria-label: site.title, logo())
  }
})

// The source file of the page being emitted (its manifest entry, from
// site.typ), as a path from the repository root; none for pages without one.
#let source-of(entry) = if type(entry) == dictionary and "path" in entry { entry.path.trim("/", at: start) }

// `title` is plain text for <title>; `heading` is the visible page heading
// (content, so it may contain math). `kind` becomes a body class.
//
// Every page has the same head: an optional trail of links (`crumbs`, from
// the path), the heading, and an optional `meta` line (date, status, tags…).
// `path` is the page's URL; content pages take it from the manifest.
#let shell(title: none, description: none, heading: none, kind: "page", path: none, meta: none, actions: none, aside: none, body) = {
  set text(lang: site.lang)
  // HTML export drops equation numbers; put them back beside numbered equations.
  show math.equation.where(block: true): it => {
    if target() == "html" and it.numbering != none {
      html.div(class: "equation", {
        it
        html.span(class: "eq-num", context counter(math.equation).display(it.numbering))
      })
    } else { it }
  }
  // Footnotes become Tufte-style sidenotes (styled in assets/style.css): a
  // margin note on wide screens, a tap-to-unfold note on narrow ones. The
  // label/checkbox pair needs no JavaScript. Typst still emits its endnote
  // list; the entries are dropped and the empty list is hidden by CSS.
  show footnote.entry: it => if target() == "html" { none } else { it }
  // Diagrams, plots and #svg-math are drawn by Typst as SVG, with its own
  // fonts: use the page's (fonts/; the build passes --font-path).
  set text(font: ("Literata", "New Computer Modern"))
  show math.equation: set text(font: ("STIX Two Math", "New Computer Modern Math"))
  show footnote: it => {
    if target() != "html" { return it }
    let num = counter(footnote).display(it.numbering)
    let id = "sn-" + str(counter(footnote).get().first())
    html.elem("label", attrs: ("for": id, class: "sidenote-number", aria-label: "Note " + num), html.sup(num))
    html.input(type: "checkbox", id: id, class: "sidenote-toggle")
    html.span(class: "sidenote", role: "note", { html.sup(class: "sidenote-mark", num); [ ]; it.body })
  }
  html.html(lang: site.lang, {
    html.head({
      html.meta(charset: "utf-8")
      html.meta(name: "viewport", content: "width=device-width, initial-scale=1")
      html.title(if title == none or title == "" { site.title } else { title + " · " + site.title })
      if description != none { html.meta(name: "description", content: description) }
      // The body and heading faces, above the fold on every page. Not the
      // math font: it is large and most pages have no equations.
      for f in ("Literata-Regular", "AtkinsonHyperlegible-700") {
        html.elem("link", attrs: (rel: "preload", href: "/assets/fonts/" + f + ".woff2", "as": "font", type: "font/woff2", crossorigin: ""))
      }
      // Apply a saved light/dark choice before first paint to avoid a flash.
      html.script("try{const t=localStorage.getItem(\"theme\");if(t===\"light\"||t===\"dark\")document.documentElement.dataset.theme=t}catch{}")
      let v = if build-info != none and build-info.short != "" { "?v=" + build-info.short } else { "" }
      html.link(rel: "stylesheet", href: "/assets/style.css" + v)
      html.elem("link", attrs: (rel: "icon", href: "/favicon.ico", sizes: "32x32"))
      html.elem("link", attrs: (rel: "icon", type: "image/png", sizes: "32x32", href: "/assets/favicon-32.png", media: "(prefers-color-scheme: light)"))
      html.elem("link", attrs: (rel: "icon", type: "image/png", sizes: "32x32", href: "/assets/favicon-32-dark.png", media: "(prefers-color-scheme: dark)"))
      html.link(rel: "icon", type: "image/svg+xml", href: "/assets/favicon.svg")
      html.elem("link", attrs: (rel: "apple-touch-icon", href: "/assets/apple-touch-icon.png"))
      html.link(rel: "alternate", type: "application/rss+xml", title: site.title, href: "/feed.xml")
      if kind in ("note", "index") { html.script(src: "/assets/graph.js" + v, defer: true, "") }
      html.script(src: "/assets/hover.js" + v, defer: true, "")
      html.script(src: "/assets/lightbox.js" + v, defer: true, "")
      html.script(src: "/assets/search.js" + v, defer: true, "")
      html.script(src: "/assets/theme.js" + v, defer: true, "")
      if build-info != none and build-info.sha != "" { html.script(src: "/assets/ci.js" + v, defer: true, "") }
      html.script(src: "/assets/mark.js" + v, defer: true, "")
      // Every page with a source file can be edited (not the tag pages).
      context if source-of(current.get()) != none { html.script(src: "/assets/edit.js" + v, defer: true, "") }
    })
    html.body(class: kind, context {
      let path = if path != none { path } else {
        let e = current.get()
        if type(e) == dictionary and "url" in e { e.url } else { none }
      }
      nav-bar(path)
      html.main({
        if heading != none {
          html.header(class: "page-head", {
            // `aside` (the CV's photo) floats beside the whole head.
            if aside != none { aside }
            let cs = crumbs(path)
            if cs.len() > 1 {
              html.nav(class: "crumbs", aria-label: "Breadcrumb", cs.map(c => html.a(href: c.href, c.label)).join(html.span(class: "sep", aria-hidden: true, "/")))
            }
            // Some archived notes contain only a title. Include it in search.
            if path != none and path.starts-with("/notes/") {
              html.elem("h1", attrs: ("data-pagefind-body": ""), heading)
            } else { html.h1(heading) }
            // `actions` (buttons such as the CV's language switch) sit at
            // the end of the meta line, and wrap below it on phones.
            if actions != none {
              html.div(class: "meta-row", {
                if meta != none { html.p(class: "meta", meta) }
                html.div(class: "page-actions", actions)
              })
            } else if meta != none { html.p(class: "meta", meta) }
          })
        }
        body
      })
      // The same way round as the header: copyright and links on the left,
      // the logo alone on the right, where the scroll mark (assets/mark.js)
      // ends up, with room beside it for the mark's U-turn.
      html.footer(class: "site-footer", {
        html.span(class: "copyright")[© #site.author]
        html.nav(aria-label: "More", {
          for m in site.more { html.a(href: m.href, m.label) }
          html.a(href: "/feed.xml", "RSS")
          // Link each page to its source in the browser editor.
          let source = source-of(current.get())
          if source != none { html.a(class: "edit-link", href: "/edit/#" + source, "Edit") }
          if build-info != none and build-info.sha != "" {
            let repo = site.giscus.repo
            let commit-url = "https://github.com/" + repo + "/commit/" + build-info.sha
            html.elem("a", attrs: (
              class: "ci-hash",
              href: commit-url,
              target: "_blank",
              rel: "noopener",
              "data-sha": build-info.sha,
              "data-branch": build-info.branch,
              "data-repo": repo,
              title: "Built " + build-info.built,
            ), build-info.short)
          }
        })
        logo()
      })
    })
  })
}
