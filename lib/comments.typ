// Comments via giscus (https://giscus.app): each page gets a GitHub
// Discussion in the repo, created on the first comment. Readers sign in with
// GitHub; replies and moderation happen on github.com.
#import "config.typ": site
#import "state.typ": preview, drafts

// Off for drafts, on the whole private drafts site, in the editor preview,
// and until the repo and category ids are set, so no discussion is opened
// for a page that is not public yet.
#let comments(draft: false) = {
  let g = site.at("giscus", default: none)
  if draft or drafts or preview or g == none or g.repo-id == "" or g.category-id == "" { return }
  html.elem("section", attrs: (class: "comments", aria-label: "Comments"), {
    html.h2("Comments")
    // Settings for giscus' client.js; the inline script below copies them
    // onto the real <script> tag and adds the theme.
    html.elem("div", attrs: (
      class: "giscus-config",
      hidden: "",
      data-repo: g.repo,
      data-repo-id: g.repo-id,
      data-category: g.category,
      data-category-id: g.category-id,
      // One discussion per page, matched exactly on the URL path.
      data-mapping: "pathname",
      data-strict: "1",
      data-reactions-enabled: "1",
      data-emit-metadata: "0",
      data-input-position: "bottom",
      data-lang: site.lang,
      data-loading: "lazy",
    ))
    // The theme (assets/giscus*.css) must be an absolute URL, and it comes
    // from whichever host serves this page, so branch previews use their
    // own copy. Matches the active theme (manual override or OS setting).
    // Skip embedding giscus while cross-origin isolation (COEP) is active for
    // the docked editor, since COEP blocks giscus.app into a blank white box.
    html.script(
      "{const c=document.currentScript.previousElementSibling;"
      + "if(self.crossOriginIsolated){"
      + "const p=document.createElement(\"p\");p.className=\"meta\";"
      + "p.textContent=\"Comments are hidden while editing. \";"
      + "const a=document.createElement(\"a\");a.href=location.href;a.textContent=\"Reload\";"
      + "a.onclick=e=>{e.preventDefault();document.cookie=\"edit=; max-age=0; path=/; SameSite=Lax\";location.reload()};"
      + "p.append(a,\" after closing the editor to show them.\");c.after(p)"
      + "}else{"
      + "const s=document.createElement(\"script\"),t=document.documentElement.dataset.theme;"
      + "for(const a of c.attributes)if(a.name.startsWith(\"data-\"))s.setAttribute(a.name,a.value);"
      + "s.dataset.theme=new URL(t===\"light\"?\"/assets/giscus-light.css\":t===\"dark\"?\"/assets/giscus-dark.css\":\"/assets/giscus.css\",location.href).href;"
      + "s.src=\"https://giscus.app/client.js\";s.crossOrigin=\"anonymous\";s.async=true;c.after(s)}}"
    )
  })
}
