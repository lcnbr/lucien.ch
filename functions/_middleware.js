// Cloudflare Pages Function: domain routing (lulu.ch splash, lchbr.ch / www
// redirects to lucien.ch) and cross-origin isolation for pages, on request.
//
// The browser editor compiles in a worker only when the page is
// cross-origin isolated (COOP + COEP). Isolation also blocks third-party
// iframes such as the giscus comments, so readers get pages without it.
// assets/edit.js sets the `edit=1` cookie and reloads when the editor is
// docked on a page; while that cookie is set, pages are served isolated.
// /edit/ itself is always isolated through dist/_headers.
// (The drafts site uses its own _worker.js, which replaces this.)
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();

  // lchbr.ch and www.lucien.ch -> permanent redirect to canonical lucien.ch.
  if (host === "lchbr.ch" || host === "www.lchbr.ch" || host === "www.lucien.ch") {
    return Response.redirect(`https://lucien.ch${url.pathname}${url.search}`, 301);
  }

  // lulu.ch -> centered LULU animation splash on "/"; subpaths redirect to lucien.ch.
  if (host === "www.lulu.ch") {
    return Response.redirect(
      url.pathname === "/" || url.pathname === "/index.html"
        ? "https://lulu.ch/"
        : `https://lucien.ch${url.pathname}${url.search}`,
      301,
    );
  }
  if (host === "lulu.ch") {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return env.ASSETS.fetch(new URL("/lulu/", url.origin));
    }
    if (
      url.pathname === "/favicon.ico" ||
      url.pathname.startsWith("/assets/favicon") ||
      url.pathname === "/assets/apple-touch-icon.png"
    ) {
      return next();
    }
    return Response.redirect(`https://lucien.ch${url.pathname}${url.search}`, 301);
  }

  const res = await next();
  const out = new Response(res.body, res);
  // The same URL answers differently with and without the cookie.
  out.headers.append("Vary", "Cookie");
  if (/(?:^|;\s*)edit=1(?:;|$)/.test(request.headers.get("Cookie") || "")) {
    out.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    out.headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  }
  return out;
}
