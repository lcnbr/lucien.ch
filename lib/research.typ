// Publications (fetched from INSPIRE-HEP into build/publications.json by
// `cargo site build`) and talks (maintained here). Shared by /about/, /cv/
// and the CV PDFs (lib/cv.typ).
#import "state.typ": preview
#import "util.typ": parse-date, fmt-date

#let inspire-author-url = "https://inspirehep.net/authors/2972350"
#let orcid-url = "https://orcid.org/0009-0003-5074-7313"
#let self-name = "Lucien Huber"

// Resolve a URL that may be site-relative (starting with "/"): relative on the
// web, absolute https://lucien.ch/... in PDFs.
#let resolve-url(u) = context {
  if u == none { none }
  else if target() != "html" and u.starts-with("/") { "https://lucien.ch" + u }
  else { u }
}

#let smart-link(u, body) = context {
  let href = if target() != "html" and u.starts-with("/") { "https://lucien.ch" + u } else { u }
  link(href, body)
}

#let pick-lang(x, lang) = if type(x) == dictionary and lang in x { x.at(lang) } else { x }

// Publications from build/publications.json (empty in the browser editor
// preview, where build/ is not in the snapshot).
#let publications-data() = {
  if preview {
    (fetched: none, inspire-author: inspire-author-url, orcid: "0009-0003-5074-7313", items: ())
  } else {
    json("/build/publications.json")
  }
}

#let publications() = publications-data().items

// Talks, newest first. Fields that differ by language use (en: ..., fr: ...).
// Optional fields: `url` (event or landing page), `slides` (PDF or HTML deck),
// `post` (companion blog post).
#let talks = (
  (
    date: "2026-12-03",
    title: "KLN for initial states",
    event: "ITP Lunch Seminar",
    location: (en: "University of Bern", fr: "Université de Berne"),
    url: "https://www.itp.unibe.ch/research/detailpages/index_eng.html?id=779",
  ),
  (
    date: "2026-06-10",
    title: "The GammaLoop ecosystem: making loop computations easier with Rust",
    event: "Progress in algorithms and numerical tools for QCD",
    location: "IJCLab, Orsay",
    url: "https://indico.ijclab.in2p3.fr/event/13525/contributions/42399/",
    slides: "https://indico.ijclab.in2p3.fr/event/13525/contributions/42399/attachments/28042/41928/Saclay-1.pdf",
  ),
  (
    date: "2025-11-20",
    title: "Localized renormalization and graph-based tooling",
    event: "Numerical Perturbation Theory",
    location: "ETH Zürich",
    url: "https://indico.cern.ch/event/1607635/contributions/6774210/",
    slides: "https://indico.cern.ch/event/1607635/contributions/6774210/attachments/3177523/5651288/LHnpqft20.11.25.pdf",
  ),
  (
    date: "2025-04-03",
    title: "Multi-partonic interactions and the twist expansion in deep inelastic scattering",
    event: "ITP Lunch Seminar",
    location: (en: "University of Bern", fr: "Université de Berne"),
    url: "https://www.itp.unibe.ch/research/detailpages/index_eng.html?id=690",
  ),
  (
    date: "2025-02-04",
    title: "Spenso: compiled concrete contractions",
    event: "MadGraph5_aMC@NLO meeting 2025",
    location: "CERN",
    url: "https://indico.cern.ch/event/1452599/contributions/6300995/",
    slides: "https://indico.cern.ch/event/1452599/contributions/6300995/attachments/3007946/5302606/spenso_pres.html",
  ),
  (
    date: "2024-05-02",
    title: "Navigating the UV Forest: Leveraging the R-Operation in LU",
    event: "ITP Lunch Seminar",
    location: (en: "University of Bern", fr: "Université de Berne"),
    url: "https://www.itp.unibe.ch/research/detailpages/index_eng.html?id=640",
  ),
)

#let talks-for(lang) = talks.map(t => (
  date: parse-date(t.date),
  iso: t.date,
  title: pick-lang(t.title, lang),
  event: pick-lang(t.event, lang),
  location: pick-lang(t.at("location", default: none), lang),
  url: t.at("url", default: none),
  slides: t.at("slides", default: none),
  post: t.at("post", default: none),
))

#let format-authors-html(authors) = {
  authors.map(a => if a == self-name { html.span(class: "self-author", a) } else { a }).join(", ")
}

#let format-authors-pdf(authors) = {
  authors.map(a => if a == self-name { underline(offset: 1.5pt, stroke: 0.4pt + luma(100), a) } else { a }).join(", ")
}

#let month-year-long(iso) = {
  let d = parse-date(iso)
  if d != none { d.display("[month repr:long] [year]") } else { iso }
}

// Publications list for /about/.
#let publication-list() = {
  let data = publications-data()
  if preview {
    html.p(class: "meta", [Publications from INSPIRE-HEP are listed here on the site.])
  } else if data.items.len() == 0 {
    html.p(class: "meta", [No publications fetched in this build. See #link(inspire-author-url)[INSPIRE-HEP].])
  } else {
    html.ul(class: "list research-list", data.items.map(p => html.li({
      let d = parse-date(p.date)
      html.span(class: "list-meta", {
        if d != none { html.time(datetime: d, d.display("[month repr:long] [year]")) } else { p.year }
        if p.journal != none { [ · #p.journal] }
      })
      [ ]
      html.a(href: p.url, p.title)
      if p.authors.len() > 0 {
        html.p(class: "summary", format-authors-html(p.authors))
      }
      let links = ()
      if p.doi != none { links.push(html.a(class: "quiet", href: "https://doi.org/" + p.doi, "DOI")) }
      if p.arxiv != none { links.push(html.a(class: "quiet", href: "https://arxiv.org/abs/" + p.arxiv, "arXiv:" + p.arxiv)) }
      if p.inspire != none { links.push(html.a(class: "quiet", href: p.inspire, "INSPIRE")) }
      if p.bibtex != none { links.push(html.a(class: "quiet", href: p.bibtex, "BibTeX")) }
      if links.len() > 0 {
        html.p(class: "research-links", links.join([ · ]))
      }
    })).join())
  }
}

// Talks list for /about/.
#let talk-list() = {
  let items = talks-for("en")
  html.ul(class: "list research-list", items.map(t => html.li({
    if t.date != none { html.time(datetime: t.date, fmt-date(t.date)) } else { html.span(class: "list-meta", t.iso) }
    [ ]
    if t.url != none { html.a(href: t.url, t.title) } else { html.span(class: "list-title", t.title) }
    html.p(class: "summary", {
      t.event
      if t.location != none { [, #t.location] }
    })
    let links = ()
    if t.slides != none { links.push(html.a(class: "quiet", href: t.slides, "Slides")) }
    if t.url != none and t.url != t.slides { links.push(html.a(class: "quiet", href: t.url, "Event")) }
    if t.post != none { links.push(html.a(class: "quiet", href: t.post, "Post")) }
    if links.len() > 0 {
      html.p(class: "research-links", links.join([ · ]))
    }
  })).join())
}
