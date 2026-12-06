// Template for garden notes: content/garden/slug.typ
//
//   #import "/lib/note.typ": note
//   #show: note.with(title: [Berry phase], status: "budding", tags: ("geometry",))
//
// status: "seedling" (rough), "budding" (taking shape), "evergreen" (stable).
// draft: true keeps the note off the public site (only on the drafts site).
#import "base.typ": shell
#import "state.typ": current, check-draft, draft-banner
#import "util.typ": plain, parse-date, fmt-date, iso-date
#import "links.typ": backlinks
#import "comments.typ": comments

#let note(title: none, summary: none, status: "seedling", planted: none, tended: none, tags: (), draft: false, body) = context {
  check-draft(draft)
  let here = current.get()
  let p = parse-date(planted)
  if p == none and here != none { p = parse-date(here.at("created", default: none)) }
  let t = parse-date(tended)
  if t == none and here != none { t = parse-date(here.at("updated", default: none)) }
  [#metadata((
    ..if here != none { here } else { (:) },
    kind: "note",
    title: title,
    title-text: plain(title),
    summary: summary,
    status: status,
    created: if p != none { iso-date(p) } else { "" },
    updated: if t != none { iso-date(t) } else { "" },
    tags: tags,
    draft: draft,
  )) <page-meta>]
  let meta = {
    html.span(class: "status " + status, status)
    if p != none [ · planted #fmt-date(p)]
    if t != none and t != p [ · tended #fmt-date(t)]
    if tags.len() > 0 [ · ]
    tags.map(tag => html.a(class: "tag", href: "/tags/" + tag + "/", "#" + tag)).join([ ])
  }
  shell(title: plain(title), description: summary, heading: title, kind: "note", meta: meta, {
    draft-banner(draft)
    html.elem("article", attrs: ("data-pagefind-body": ""), body)
    if here != none {
      backlinks(here.slug)
      html.elem("div", attrs: (class: "local-graph", data-slug: here.slug))
    }
    comments(draft: draft)
  })
}
