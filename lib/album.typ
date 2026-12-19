// Template for photo albums: content/photos/slug.typ
//
//   #import "/lib/album.typ": album, shot, pair, gallery
//   #show: album.with(
//     title: [Valais in Autumn],
//     date: "2026-10-18",
//     location: "Val d'Anniviers",
//     cover: "03-ridge.webp",
//     draft: true,
//   )
#import "base.typ": shell
#import "state.typ": current, check-draft, draft-banner
#import "util.typ": plain, parse-date, fmt-date, iso-date
#import "links.typ": backlinks
#import "comments.typ": comments
#import "photos.typ": photo, shot, pair, gallery, collage, automosaic, spread, filmstrip, stagger, contact-sheet, compare, photo-catalog, photo-slug-state, resolve-photo

#let album(title: none, date: none, location: none, summary: none, cover: none, tags: (), draft: false, body) = context {
  check-draft(draft)
  let here = current.get()
  let slug = if here != none {
    here.slug
  } else {
    let inp = sys.inputs.at("slug", default: "")
    if inp != "" { inp } else { none }
  }
  let d = parse-date(date)
  if d == none and here != none { d = parse-date(here.at("created", default: none)) }
  let manifest-photos = if slug != none {
    photo-catalog.at(slug, default: (:)).at("photos", default: ())
  } else { () }
  let cover-file = if cover != none and cover != "" {
    cover
  } else if manifest-photos.len() > 0 {
    manifest-photos.first().at("file", default: none)
  } else { none }
  let cover-info = if cover-file != none { resolve-photo(cover-file, from: slug) } else { none }
  let count = manifest-photos.len()

  [#metadata((
    ..if here != none { here } else { (:) },
    kind: "album",
    title: title,
    title-text: plain(title),
    date: if d != none { iso-date(d) } else { "" },
    location: location,
    summary: summary,
    cover: cover-info,
    photo-count: count,
    tags: tags,
    draft: draft,
  )) <page-meta>]

  let meta-bits = ()
  if d != none { meta-bits.push(html.time(datetime: d, fmt-date(d))) }
  if location != none and location != "" { meta-bits.push(location) }
  if count > 0 { meta-bits.push([#count #if count == 1 [photo] else [photos]]) }
  let meta = {
    if meta-bits.len() > 0 { meta-bits.join([ · ]) }
    if meta-bits.len() > 0 and tags.len() > 0 [ · ]
    tags.map(t => html.a(class: "tag", href: "/tags/" + t + "/", "#" + t)).join([ ])
  }

  shell(title: plain(title), description: summary, heading: title, kind: "album", meta: meta, {
    photo-slug-state.update(slug)
    draft-banner(draft)
    html.elem("article", attrs: ("data-pagefind-body": ""), body)
    if here != none { backlinks(here.slug) }
    comments(draft: draft)
    photo-slug-state.update(none)
  })
}
