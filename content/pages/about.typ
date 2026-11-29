#import "/lib/page.typ": page, site-pages
#import "/lib/thesis.typ": thesis-list

#show: page.with(title: [About], summary: "Who I am, my research, and what else is on this site.")

#html.p(class: "lede")[I work on theoretical physics, currently on automating high-precision predictions in quantum field theory for my PhD at the University of Bern.]

This site holds a blog, a digital garden of notes and my theses, in full, one
page per chapter, with the typeset PDFs. It is all written in
#link("https://typst.app")[Typst], and the source is on
#link("https://github.com/lcnbr/lucien.ch")[GitHub].

= Research

#thesis-list()

= Also on this site

#site-pages()
