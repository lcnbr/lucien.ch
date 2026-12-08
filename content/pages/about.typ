#import "/lib/page.typ": page, site-pages
#import "/lib/research.typ": publication-list, talk-list, inspire-author-url, orcid-url
#import "/lib/thesis.typ": thesis-list

#show: page.with(title: [About], summary: "Who I am, my publications, talks, theses, and what else is on this site.")

#html.p(class: "lede")[I work on theoretical physics, currently on automating high-precision predictions in quantum field theory for my PhD at the University of Bern.]

This site holds a blog, a digital garden of notes and my theses, in full, one
page per chapter, with the typeset PDFs. It is all written in
#link("https://typst.app")[Typst], and the source is on
#link("https://github.com/lcnbr/lucien.ch")[GitHub]. You can also find my
research profile on #link(inspire-author-url)[INSPIRE-HEP] and
#link(orcid-url)[ORCID].

= Publications

#publication-list()

= Talks

#talk-list()

= Theses

#thesis-list()

= Also on this site

#site-pages()
