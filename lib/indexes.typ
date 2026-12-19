// Listing pages and generated files: home, blog index, garden index,
// blogroll, tag pages, RSS, graph data.
//
// The home, blog, garden and blogroll pages are templates for content files
// (content/index.typ, content/posts/index.typ, content/garden/index.typ,
// content/pages/blogroll.typ), so they can be edited in the browser like any
// page: the opening text (`lede`) and anything below it are written there,
// and the lists are generated here. The editor's preview compiles one page,
// so it has no other pages to list; a line says what is listed there on the
// site. Tag pages have no text of their own and are generated in site.typ.
#import "base.typ": shell, source-of
#import "config.typ": site
#import "state.typ": preview
#import "util.typ": parse-date, fmt-date, iso-date
#import "links.typ": all-edges

// All page metadata, needs context.
#let metas() = query(<page-meta>).map(m => m.value)
// Drafts only exist in the private drafts build; there they are listed with a badge.
#let is-draft(m) = m.at("draft", default: false)
#let posts() = metas().filter(m => m.kind == "post").sorted(key: m => m.at("date", default: "")).rev()
#let notes() = metas().filter(m => m.kind == "note").sorted(key: m => m.at("updated", default: "")).rev()
#let albums() = metas().filter(m => m.kind == "album").sorted(key: m => m.at("date", default: "")).rev()

#let draft-badge(m) = if is-draft(m) { html.span(class: "draft-badge", "draft"); [ ] }

#let post-item(m) = html.li({
  let d = parse-date(m.at("date", default: none))
  draft-badge(m)
  if d != none { html.time(datetime: d, fmt-date(d)); [ ] }
  html.a(href: m.url, m.title)
  if m.summary != none { html.p(class: "summary", m.summary) }
})

#let note-item(m) = html.li({
  draft-badge(m)
  html.span(class: "status " + m.status, m.status)
  [ ]
  html.a(href: m.url, m.title)
  if m.summary != none { html.p(class: "summary", m.summary) }
})

#let album-item(m) = html.li({
  let d = parse-date(m.at("date", default: none))
  let loc = m.at("location", default: none)
  let count = m.at("photo-count", default: 0)
  let bits = ()
  if d != none { bits.push(html.time(datetime: d, fmt-date(d))) }
  if loc != none and loc != "" { bits.push(loc) }
  if count > 0 { bits.push([#count #if count == 1 [photo] else [photos]]) }
  draft-badge(m)
  if bits.len() > 0 { html.span(class: "list-meta", bits.join([ · ])) }
  html.a(href: m.url, m.title)
  if m.summary != none { html.p(class: "summary", m.summary) }
})

#let album-card(m) = html.elem("li", attrs: (class: "album-card"), {
  let d = parse-date(m.at("date", default: none))
  let loc = m.at("location", default: none)
  let count = m.at("photo-count", default: 0)
  let cover = m.at("cover", default: none)
  let bits = ()
  if d != none { bits.push(html.time(datetime: d, fmt-date(d))) }
  if loc != none and loc != "" { bits.push(loc) }
  if count > 0 { bits.push([#count #if count == 1 [photo] else [photos]]) }
  html.elem("a", attrs: (href: m.url, class: "album-card-link"), {
    html.div(class: "album-cover", {
      if cover != none {
        let src = if cover.thumb != none { cover.thumb } else { cover.full }
        let attrs = (src: src, alt: m.title-text, loading: "lazy", decoding: "async")
        if cover.w != none { attrs.insert("width", str(cover.w)) }
        if cover.h != none { attrs.insert("height", str(cover.h)) }
        html.elem("img", attrs: attrs)
      }
    })
    html.div(class: "album-card-body", {
      html.h2(class: "album-card-title", { draft-badge(m); m.title })
      if bits.len() > 0 { html.p(class: "album-card-meta", bits.join([ · ])) }
      if m.summary != none and m.summary != "" { html.p(class: "summary", m.summary) }
    })
  })
})

// A labelled section with an optional "see all" link: the same head is used
// for every list on the home page, backlinks, comments and the blogroll.
#let section-head(title, href: none, more: none) = html.div(class: "section-head", {
  html.h2(title)
  if href != none { html.a(href: href, more) }
})

// A list of pages, or in the editor's preview (where there are none) a line
// saying what goes there (hydrated with clickable links by editor.js).
#let listing(items, what, kind: none) = {
  if items.len() > 0 { html.ul(class: "list", items.join()) }
  else if preview {
    let attrs = if kind != none { (class: "meta", "data-preview-list": kind) } else { (class: "meta",) }
    html.elem("p", attrs: attrs, [#what listed here on the site.])
  }
}

// content/index.typ. `lede`, set large, is the home page's heading.
#let home(lede: site.description, body) = context shell(kind: "home", path: "/", {
  html.h1(class: "lede", lede)
  body
  section-head("Recent posts", href: "/blog/", more: "All posts →")
  listing(posts().slice(0, calc.min(5, posts().len())).map(post-item), [The five newest posts are], kind: "home-posts")
  section-head("Recently tended in the garden", href: "/garden/", more: "The garden →")
  listing(notes().slice(0, calc.min(5, notes().len())).map(note-item), [The five notes changed last are], kind: "home-notes")
})

// content/posts/index.typ.
#let blog-index(lede: none, body) = context shell(title: "Blog", heading: [Blog], kind: "index", path: "/blog/", {
  if lede != none { html.p(class: "lede", lede) }
  body
  listing(posts().map(post-item), [All posts, newest first, are], kind: "blog")
})

// content/garden/index.typ.
#let garden-index(lede: none, body) = context shell(title: "Garden", heading: [Garden], kind: "index", path: "/garden/", {
  if lede != none { html.p(class: "lede", lede) }
  body
  html.elem("div", attrs: (class: "garden-graph"))
  listing(notes().map(note-item), [All notes are], kind: "garden")
})

// content/photos/index.typ.
#let photos-index(lede: none, body) = context shell(title: "Photos", heading: [Photos], kind: "index", path: "/photos/", {
  if lede != none { html.p(class: "lede", lede) }
  body
  let items = albums()
  if items.len() > 0 {
    html.elem("ul", attrs: (class: "album-grid"), items.map(album-card).join())
  } else if preview {
    html.elem("p", attrs: (class: "meta", "data-preview-list": "photos"), [Photo albums are listed here on the site.])
  } else {
    html.p(class: "meta", [No photo albums published yet.])
  }
})

#let all-tags() = metas().map(m => m.at("tags", default: ())).flatten().dedup().sorted()

#let tag-page(tag) = context shell(title: "#" + tag, heading: [Tagged #raw("#" + tag)], kind: "index", path: "/tags/" + tag + "/", {
  let ms = metas().filter(m => tag in m.at("tags", default: ()))
  html.ul(class: "list", ms.map(m => if m.kind == "post" { post-item(m) } else if m.kind == "note" { note-item(m) } else if m.kind == "album" { album-item(m) } else { html.li(html.a(href: m.url, m.title)) }).join())
})

#let not-found-page() = shell(title: "Not found", heading: [Page not found], kind: "page", {
  html.p([There is nothing at this address. Try the #html.a(href: "/", "home page"), the #html.a(href: "/blog/", "blog"), or the #html.a(href: "/garden/", "garden").])
})

// content/pages/blogroll.typ. The newest posts of the blogs in blogroll.txt,
// fetched at build time (tools/site/src/blogroll.rs) into
// build/blogroll.json. One line per post: short date, title, blog; grouped
// by month.
#let blogroll-page(lede: none, body) = {
  let data = if preview { (fetched: none, posts: (), blogs: ()) } else { json("/build/blogroll.json") }
  shell(title: "Blogroll", heading: [Blogroll], description: "Recent posts from blogs I read.", kind: "index", path: "/blogroll/",
  meta: if data.fetched != none [Updated daily · last fetched #fmt-date(parse-date(data.fetched))] else [Updated daily],
{
  if lede != none { html.p(class: "lede", lede) }
  body
  if preview {
    html.elem("p", attrs: (class: "meta", "data-preview-list": "blogroll"), [The newest posts of the blogs in blogroll.txt are listed here on the site.])
  } else if data.posts.len() == 0 {
    html.p(class: "meta", [No posts fetched in this build.])
  } else {
    let months = ()
    for p in data.posts {
      let m = parse-date(p.date).display("[month repr:long] [year]")
      if months.len() == 0 or months.last().at(0) != m { months.push((m, ())) }
      months.last().at(1).push(p)
    }
    for (m, ps) in months {
      section-head(m)
      html.ul(class: "list feed", ps.map(p => html.li({
        let d = parse-date(p.date)
        html.time(datetime: d, d.display("[day padding:none] [month repr:short]"))
        html.span({
          html.a(href: p.url, p.title)
          html.span(class: "feed-source", p.blog)
        })
      })).join())
    }
  }
  if data.blogs.len() > 0 {
    section-head("Blogs")
    html.ul(class: "list feed", data.blogs.map(b => html.li({
      html.a(class: "quiet", href: b.feed, "RSS")
      html.a(href: b.url, b.title)
    })).join())
  }
})
}

// --- feeds and data ---------------------------------------------------------

#let xml-escape(s) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

#let rss() = {
  let ps = posts().filter(m => not is-draft(m))
  let items = ps.slice(0, calc.min(20, ps.len())).map(m => {
    let d = parse-date(m.at("date", default: none))
    let url = site.url + m.url
    "<item><title>" + xml-escape(m.title-text) + "</title><link>" + url + "</link><guid>" + url + "</guid>" + if d != none { "<pubDate>" + d.display("[weekday repr:short], [day] [month repr:short] [year] 00:00:00 +0000") + "</pubDate>" } else { "" } + if m.summary != none { "<description>" + xml-escape(m.summary) + "</description>" } else { "" } + "</item>"
  })
  "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<rss version=\"2.0\"><channel><title>" + xml-escape(site.title) + "</title><link>" + site.url + "/</link><description>" + xml-escape(site.description) + "</description>" + items.join() + "</channel></rss>\n"
}

#let graph-data() = {
  let ms = metas().filter(m => m.kind in ("note", "post"))
  let slugs = ms.map(m => m.slug)
  let nodes = ms.map(m => (id: m.slug, title: m.title-text, url: m.url, source: source-of(m), kind: m.kind, status: m.at("status", default: none)))
  let links = all-edges().filter(e => e.from in slugs and e.to in slugs).map(e => (source: e.from, target: e.to))
  import "graph-layout.typ": position-nodes
  (nodes: position-nodes(nodes, links), links: links)
}
