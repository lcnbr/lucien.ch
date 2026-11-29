#import "/lib/indexes.typ": blog-index

// The blog's front page, /blog/. Every post is listed below the text,
// newest first.
#show: blog-index.with(lede: [Longer pieces, newest first.])
