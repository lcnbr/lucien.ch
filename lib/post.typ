// Template for blog posts: content/posts/slug.typ
//
//   #import "/lib/post.typ": post
//   #show: post.with(
//     title: [Gauge fixing without tears],
//     date: "2026-12-06",
//     summary: "One sentence for the index and the feed.",
//     tags: ("qft",),
//     draft: true,   // optional: only on the private drafts site
//   )
#import "base.typ": shell
#import "state.typ": current, check-draft, draft-banner
#import "util.typ": plain, parse-date, fmt-date, iso-date
#import "links.typ": backlinks
#import "comments.typ": comments

#let post(title: none, date: none, summary: none, tags: (), draft: false, body) = context {
  check-draft(draft)
  let here = current.get()
  let d = parse-date(date)
  if d == none and here != none { d = parse-date(here.at("created", default: none)) }
  [#metadata((
    ..if here != none { here } else { (:) },
    kind: "post",
    title: title,
    title-text: plain(title),
    date: if d != none { iso-date(d) } else { "" },
    summary: summary,
    tags: tags,
    draft: draft,
  )) <page-meta>]
  let meta = {
    if d != none { html.time(datetime: d, fmt-date(d)) }
    if d != none and tags.len() > 0 [ · ]
    tags.map(t => html.a(class: "tag", href: "/tags/" + t + "/", "#" + t)).join([ ])
  }
  shell(title: plain(title), description: summary, heading: title, kind: "post", meta: meta, {
    draft-banner(draft)
    html.elem("article", attrs: ("data-pagefind-body": ""), body)
    if here != none { backlinks(here.slug) }
    comments(draft: draft)
  })
}
