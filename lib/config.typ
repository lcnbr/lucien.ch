// Site-wide settings.
#let site = (
  title: "Lucien",
  url: "https://lucien.ch",
  description: "Notes on physics, photography and other things.",
  author: "Lucien",
  lang: "en",
  // Base URL where photo assets are served (assets/photos/<slug>/<file>).
  // Swap to a CDN/R2 URL later without changing any album or post.
  media-url: "/assets/photos",
  // Comments on posts and garden notes (lib/comments.typ). Needs Discussions
  // enabled on the repo and the giscus app installed; ids from giscus.app.
  giscus: (
    repo: "lcnbr/lucien.ch",
    repo-id: "R_kgDOV-Hg-Q",
    category: "Announcements",
    category-id: "DIC_kwDOV-Hg-c4DMHZj",
  ),
  // Header: four sections plus search. `also` lists the pages that live
  // under a section, so its link is marked current there too: the theses
  // (/research/<thesis>/) are listed on the About page.
  nav: (
    (label: "Blog", href: "/blog/", also: ("/tags/",)),
    (label: "Garden", href: "/garden/", also: ("/notes/",)),
    (label: "Photos", href: "/photos/", also: ()),
    (label: "About", href: "/about/", also: ("/cv/", "/blogroll/", "/research/")),
  ),
  // Pages under About: listed on the About page and in the footer.
  // (Pages further down, like a thesis's chapters, get their trail from the
  // path, see `crumbs` in base.typ.)
  more: (
    (label: "CV", href: "/cv/", summary: "Education and work, in English and French, with PDFs."),
    (label: "Blogroll", href: "/blogroll/", summary: "Recent posts from blogs I read, updated daily."),
  ),
)
