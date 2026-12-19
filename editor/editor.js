// lucien.ch browser editor.
//
// Loads the site's Typst sources from GitHub, compiles the open page to HTML
// in the browser with typst-wasm (same Typst version and templates as the real
// build), shows it beside the source, and commits changes back to GitHub with
// a fine-grained token kept in this browser.
import {
  Decoration, EditorView, EditorState, ViewPlugin, syntaxTree, basicSetup, keymap, indentWithTab, typst, typstTags,
  HighlightStyle, syntaxHighlighting, tags as t, setDiagnostics, lintGutter, Compartment, Prec, acceptCompletion,
  LSPClient, LSPPlugin, Workspace, serverCompletion, hoverTooltips, signatureHelp,
  jumpToDefinition, jumpToDefinitionKeymap,
} from "./vendor/codemirror.js";
import { createTypstCompiler } from "typst-wasm";
import { createWebWorker } from "typst-wasm/worker/browser";
import { wikiLinks } from "./wiki-links.js";
import { backlinksTo, noteTarget } from "./note-backlinks.js";
import { installQuickSwitcher } from "./quick-switcher.js";
import { fixMathML } from "./mathml-fix.js";
import { commitTogether } from "./save-together.js";
import { bytesToBase64, deleteStagedMedia, loadStagedBranch, processPhotoFile, saveStagedMedia } from "./photo-ingest.js";
import { ensurePhotosImport, insertPhotosSnippet, parsePhotoDocument, scanPhotoRefs } from "./photo-model.js?v=6";
import { createPhotoPanel } from "./photo-panel.js?v=6";

const REPO = { owner: "lcnbr", repo: "lucien.ch" };
const SOURCE_DIRS = ["content/", "lib/", "data/"];
const TEXT_EXT = /\.(typ|csv|json|toml|ya?ml|bib|txt|md|svg|xml|js)$/i;
const VENDOR = new URL("./vendor/", import.meta.url);
const SITE_ROOT = new URL("../", import.meta.url);
const OFFICIAL_PACKAGES = "https://packages.typst.org";
let BUILD = { branch: "main" };
const store = {
  get token() { try { return localStorage.getItem("edit.token") || ""; } catch { return ""; } },
  set token(v) { try { v ? localStorage.setItem("edit.token", v) : localStorage.removeItem("edit.token"); } catch {} },
  // Default: the branch this site was built from (edit/build.json).
  get branch() { try { return localStorage.getItem("edit.branch") || BUILD.branch; } catch { return BUILD.branch; } },
  set branch(v) { try { !v || v === BUILD.branch ? localStorage.removeItem("edit.branch") : localStorage.setItem("edit.branch", v); } catch {} },
};

// Keep a working copy even when browser storage is unavailable. The old editor
// used unscoped paths; adopt those drafts on the branch selected at upgrade.
const drafts = new Map();
const draftBases = new Map();
let branch, draftPrefix;
const baseKey = path => "edit.draftBases/" + encodeURIComponent(branch) + "/" + path;
function readDrafts() {
  draftPrefix = "edit.drafts/" + encodeURIComponent(branch) + "/";
  try {
    const keys = Object.keys(localStorage);
    for (const k of keys.filter(k => k.startsWith(draftPrefix))) {
      const path = k.slice(draftPrefix.length);
      drafts.set(path, localStorage.getItem(k));
      const base = localStorage.getItem(baseKey(path));
      if (base !== null) {
        try {
          const saved = JSON.parse(base);
          if (saved && typeof saved === "object") draftBases.set(path, saved);
        } catch { /* Keep the draft readable even if its base is missing. */ }
      }
    }
    for (const k of keys.filter(k => k.startsWith("edit.draft:"))) {
      const path = k.slice("edit.draft:".length);
      if (drafts.has(path)) continue;
      const text = localStorage.getItem(k);
      drafts.set(path, text);
      localStorage.setItem(draftPrefix + path, text);
      localStorage.removeItem(k);
    }
  } catch {}
}
function rememberDraft(path, text, newBase) {
  const setBase = newBase !== undefined || !draftBases.has(path);
  if (text === undefined) {
    drafts.delete(path); draftBases.delete(path);
  } else {
    drafts.set(path, text);
    if (setBase) {
      const f = files.get(path);
      // The offline snapshot contains the original text in lieu of a blob SHA.
      draftBases.set(path, newBase ?? (f.sha === undefined ? { text: f.saved } : { sha: f.sha }));
    }
  }
  try {
    if (text === undefined) {
      localStorage.removeItem(draftPrefix + path); localStorage.removeItem(baseKey(path));
    } else {
      if (setBase) localStorage.setItem(baseKey(path), JSON.stringify(draftBases.get(path)));
      localStorage.setItem(draftPrefix + path, text);
    }
    return true;
  } catch { return false; }
}

const $ = id => document.getElementById(id);
// Embedded mode (#!path): the editor runs in a panel docked on the page itself
// (see assets/edit.js) and sends each compiled page to it instead of showing it.
const EMBED = location.hash.startsWith("#!");
const HASH = EMBED ? "#!" : "#";
const hashPath = () => decodeURIComponent(location.hash.slice(HASH.length));
const toHost = msg => { try { window.parent.postMessage({ source: "lucien-edit", ...msg }, "*"); } catch {} };
if (EMBED) document.body.classList.add("embed");
const ui = {
  save: $("save"), status: $("status"), view: $("view"),
  preview: $("preview"), diagnostics: $("diagnostics"),
};

// path -> { sha, text?, bytes?, loaded, saved (text as on GitHub) }
const files = new Map();
const openFiles = new Set();
const changedSources = new Set();
// Unsaved binary photo blobs (and removals) keyed by repo path "assets/photos/<slug>/<file>".
const stagedMedia = new Map();
// Live blob: URLs kept after Save so previews don't 404 while CI rebuilds.
const sessionBlobUrls = new Map();
let editorMode = "source";
let photoPanel = null;
let openSeq = 0;
const savingPaths = new Set();
let compiled = false; // has the preview shown a compile yet?
let ready = false;    // compiler started and every loaded source handed to it
let compilerError = null;
let current = null, compiler = null, view = null, compileTimer = 0, compileSeq = 0;

function setStatus(text, kind = "") { ui.status.textContent = text; ui.status.className = "status " + kind; }

// Startup steps: shown in the status line, timed in the console, and flagged
// when one takes unusually long, so a stall says where it is.
let stage = "", stageT0 = 0, stageNote = "";
function step(label, note = "") {
  const now = performance.now();
  if (stage) console.info(`[edit] ${stage}: ${Math.round(now - stageT0)} ms`);
  const wasShowing = stage && ui.status.textContent.startsWith(stage);
  stage = label; stageT0 = now; stageNote = note;
  if (label) setStatus(label + (note ? " " + note : "") + "…", "busy");
  else if (wasShowing) setStatus(compiled ? "Ready" : "Waiting for the page…", compiled ? "" : "busy");
}
setInterval(() => {
  if (!stage) return;
  const s = Math.round((performance.now() - stageT0) / 1000);
  if (s >= 15) setStatus(`${stage}${stageNote ? " " + stageNote : ""}… still waiting after ${s} s (details in the browser console)`, "busy");
}, 1000);
const backendName = () => (typeof SharedArrayBuffer !== "undefined" && self.crossOriginIsolated) ? "worker" : (typeof WebAssembly.Suspending === "function" ? "JSPI" : "none");

// ---- GitHub ------------------------------------------------------------------
// On the private drafts site, _worker.js proxies /api/gh/… behind Cloudflare
// Access using a Cloudflare Pages GITHUB_TOKEN secret, so no PAT is needed in
// the browser. On the public site, requests go straight to api.github.com with
// the browser's localStorage token.
let serverAuth = false;
const hasAuth = () => serverAuth || !!store.token;
async function detectServerAuth() {
  try {
    const r = await fetch(new URL("api/gh/status", SITE_ROOT), { headers: { "X-Lucien-Edit": "1" } });
    if (!r.ok || !/json/i.test(r.headers.get("content-type") || "")) return false;
    const j = await r.json();
    return !!(j && j.ok && j.configured);
  } catch { return false; }
}

async function gh(path, opts = {}) {
  const headers = { Accept: "application/vnd.github+json", ...(opts.headers || {}) };
  let url;
  if (serverAuth && !store.token) {
    headers["X-Lucien-Edit"] = "1";
    url = new URL("api/gh" + path, SITE_ROOT).href;
  } else {
    if (store.token) headers.Authorization = "Bearer " + store.token;
    url = "https://api.github.com" + path;
  }
  const r = await fetch(url, { ...opts, headers });
  if (!r.ok) {
    let msg = r.status + " " + r.statusText;
    try { msg = (await r.json()).message || msg; } catch {}
    const e = new Error(msg); e.status = r.status; throw e;
  }
  return r;
}
const repoPath = p => `/repos/${REPO.owner}/${REPO.repo}${p}`;

async function loadTree() {
  const r = await gh(repoPath(`/git/trees/${encodeURIComponent(branch)}?recursive=1`));
  const tree = (await r.json()).tree.filter(e => e.type === "blob" && SOURCE_DIRS.some(d => e.path.startsWith(d)));
  if (!tree.some(e => e.path.startsWith("content/") && e.path.endsWith(".typ")))
    throw new Error(`branch "${branch}" has no pages in content/ yet`);
  for (const e of tree) files.set(e.path, { sha: e.sha, loaded: false });
}

// A built preview can contain a local page and imports that aren't on its
// GitHub branch yet. Open these together from the same build snapshot.
let snapshot = null;
let cachedSnapshot = null;
async function fetchSnapshot() {
  if (cachedSnapshot) return cachedSnapshot;
  const r = await fetch(new URL("./snapshot.json", import.meta.url));
  if (!r.ok) throw new Error("no snapshot");
  cachedSnapshot = await r.json();
  return cachedSnapshot;
}
async function loadSnapshot(wanted = null) {
  const built = await fetchSnapshot();
  if (wanted && !Object.hasOwn(built.files, wanted)) return false;
  snapshot = built;
  files.clear();
  for (const [path, v] of Object.entries(snapshot.files)) {
    const f = { loaded: true };
    if (typeof v === "string") { f.text = v; f.saved = v; }
    else f.bytes = Uint8Array.from(atob(v.base64), c => c.charCodeAt(0));
    files.set(path, f);
  }
  return true;
}

async function loadFile(path) {
  const f = files.get(path);
  if (!f || f.loaded) return f;
  if (f.loading) return f.loading;
  f.loading = fetchFile(path, f);
  try { return await f.loading; } finally { delete f.loading; }
}
async function fetchFile(path, f) {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  let r;
  if (!hasAuth()) {
    // Public unauthenticated reads use raw.githubusercontent.com so loading
    // lib/ and data/ doesn't exhaust GitHub's 60 req/hr API rate limit.
    const raw = await fetch(`https://raw.githubusercontent.com/${REPO.owner}/${REPO.repo}/${encodeURIComponent(branch)}/${encoded}`).catch(() => null);
    if (raw && raw.ok) r = raw;
  }
  if (!r) {
    r = await gh(repoPath(`/contents/${encoded}?ref=${encodeURIComponent(branch)}`),
      { headers: { Accept: "application/vnd.github.raw" } });
  }
  if (TEXT_EXT.test(path)) { f.text = await r.text(); f.saved = f.text; }
  else f.bytes = new Uint8Array(await r.arrayBuffer());
  f.loaded = true;
  if (compiler) await pushToCompiler(path);
  return f;
}

function b64(text) {
  const bytes = new TextEncoder().encode(text);
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function gitRequest(path, method = "GET", body) {
  const options = { method };
  if (body) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  return (await gh(repoPath("/git" + path), options)).json();
}

async function saveOne({ path, text, base }) {
  const body = { message: "Edit " + path, content: b64(text), branch };
  if (base) body.sha = base;
  const r = await gh(repoPath("/contents/" + path.split("/").map(encodeURIComponent).join("/")),
    { method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const j = await r.json();
  return { commit: j.commit.sha, blobs: new Map([[path, j.content.sha]]) };
}

async function deleteOne(path, base) {
  const r = await gh(repoPath("/contents/" + path.split("/").map(encodeURIComponent).join("/")), {
    method: "DELETE",
    body: JSON.stringify({ message: "Delete " + path, sha: base, branch }),
    headers: { "Content-Type": "application/json" },
  });
  return (await r.json()).commit.sha;
}

function photoManifestPath(slug) {
  return `data/photos/${slug}.json`;
}
function getPhotoManifest(slug) {
  if (!slug) return { slug: "", photos: [] };
  const p = photoManifestPath(slug);
  const raw = drafts.get(p) ?? files.get(p)?.text;
  if (!raw) return { slug, photos: [] };
  try {
    const parsed = JSON.parse(raw);
    return { slug: parsed.slug || slug, photos: Array.isArray(parsed.photos) ? parsed.photos : [] };
  } catch {
    return { slug, photos: [] };
  }
}
function setPhotoManifest(slug, manifest) {
  const p = photoManifestPath(slug);
  if (!files.has(p)) files.set(p, { sha: null, text: "", saved: "", loaded: true });
  const text = JSON.stringify({ slug, photos: manifest.photos }, null, 2) + "\n";
  rememberDraft(p, text);
  changedSources.add(p);
}
function buildPhotoCatalogJson() {
  const out = {};
  const seen = new Set();
  for (const p of files.keys()) {
    if (p.startsWith("data/photos/") && p.endsWith(".json")) seen.add(p);
  }
  for (const p of drafts.keys()) {
    if (p.startsWith("data/photos/") && p.endsWith(".json")) seen.add(p);
  }
  for (const p of seen) {
    const slug = p.slice("data/photos/".length, -".json".length);
    const raw = drafts.get(p) ?? files.get(p)?.text;
    if (!raw) continue;
    try { out[slug] = JSON.parse(raw); } catch {}
  }
  return JSON.stringify(out);
}
function pubUrlForPhoto(slug, file) {
  if (!file) return "";
  if (file.startsWith("/") || /^https?:\/\//.test(file)) return file;
  return `/assets/photos/${slug}/${file}`;
}
function previewUrlForPhoto(slug, file, preferThumb = true) {
  if (!file) return "";
  if (file.startsWith("/") || /^https?:\/\//.test(file)) return file;
  const manifest = getPhotoManifest(slug);
  const meta = manifest.photos.find(p => p.file === file);
  const chosen = preferThumb && meta?.thumb ? meta.thumb : file;
  const pubUrl = pubUrlForPhoto(slug, chosen);
  const staged = stagedMedia.get(pubUrl.slice(1));
  if (staged?.blobUrl) return staged.blobUrl;
  if (sessionBlobUrls.has(pubUrl)) return sessionBlobUrls.get(pubUrl);
  return siteHref(pubUrl);
}
function stagedPathsForPage(pagePath) {
  const slug = slugOf(pagePath);
  if (!slug) return [];
  const out = [];
  const mp = photoManifestPath(slug);
  if (drafts.has(mp) && files.has(mp)) out.push(mp);
  const prefix = `assets/photos/${slug}/`;
  for (const path of stagedMedia.keys()) {
    if (path.startsWith(prefix)) out.push(path);
  }
  return out;
}
function hasPendingChangesFor(pagePath) {
  return !!pagePath && (drafts.has(pagePath) || stagedPathsForPage(pagePath).length > 0);
}

function save() {
  if (!current) return;
  const extra = isPage(current) ? stagedPathsForPage(current) : [];
  const paths = [];
  if (drafts.has(current)) paths.push(current);
  for (const p of extra) if (!paths.includes(p)) paths.push(p);
  if (paths.length) return saveFiles(paths);
}

async function saveFiles(paths) {
  if (savingPaths.size || !paths.length) return;
  if (snapshot) { setStatus("Editing the built-in copy. Your edits stay in this browser.", "dirty"); return; }
  if (!hasAuth()) { openSettings(); return; }
  const changes = [];
  for (const path of paths) {
    if (stagedMedia.has(path)) {
      const m = stagedMedia.get(path);
      const base = files.get(path)?.sha ?? null;
      if (m.remove) {
        changes.push({ path, remove: true, base });
      } else {
        const base64 = m.base64 ?? bytesToBase64(new Uint8Array(await m.blob.arrayBuffer()));
        changes.push({ path, base64, base });
      }
    } else if (drafts.has(path) && files.has(path)) {
      changes.push({ path, text: drafts.get(path), original: draftBases.get(path) });
    }
  }
  if (!changes.length) return;
  paths.forEach(path => savingPaths.add(path));
  refreshDirty();
  let message, kind = "";
  try {
    for (const change of changes) {
      if (change.base64 !== undefined || change.remove) continue;
      const f = await loadFile(change.path);
      if (change.original && "text" in change.original && change.original.text !== f.saved) {
        throw new Error(change.path + " changed since the built-in copy.");
      }
      change.base = change.original && "sha" in change.original ? change.original.sha : f.sha ?? null;
    }
    const isMediaCommit = changes.some(c => c.base64 !== undefined || c.remove);
    const { commit, blobs, deleted } = (!isMediaCommit && changes.length === 1)
      ? await saveOne(changes[0])
      : await commitTogether(gitRequest, branch, changes, {
          onProgress(done, total, p) {
            if (isMediaCommit) setStatus(`Uploading ${done}/${total}: ${p.split("/").pop()}…`, "busy");
          },
        });
    for (const change of changes) {
      const { path } = change;
      if (change.remove) {
        if (deleted?.has(path) || files.has(path)) files.delete(path);
        const pub = stagedMedia.get(path)?.pubUrl || `/${path}`;
        sessionBlobUrls.delete(pub);
        stagedMedia.delete(path);
        await deleteStagedMedia(branch, path);
        continue;
      }
      if (change.base64 !== undefined) {
        const m = stagedMedia.get(path);
        if (m?.blobUrl) sessionBlobUrls.set(m.pubUrl, m.blobUrl);
        files.set(path, { sha: blobs.get(path), loaded: false });
        stagedMedia.delete(path);
        await deleteStagedMedia(branch, path);
        continue;
      }
      const f = files.get(path);
      const latest = drafts.get(path) ?? f.saved;
      f.sha = blobs.get(path); f.saved = f.text = change.text;
      rememberDraft(path, latest === change.text ? undefined : latest, { sha: f.sha });
    }
    const what = changes.length === 1 ? changes[0].path.split("/").pop() : `${changes.length} files`;
    message = "Saved " + what + " · commit " + commit.slice(0, 7);
    if (EMBED) toHost({ type: "committed", sha: commit });
  } catch (e) {
    message = "Couldn’t save " + (paths.length === 1 ? paths[0] : "files together") + ": " + e.message;
    kind = "error";
  }
  savingPaths.clear();
  renderOpenFiles(); refreshDirty();
  if (kind || paths.length > 1 || (paths.includes(current) && !hasPendingChangesFor(current))) setStatus(message, kind);
}

// ---- compiler ----------------------------------------------------------------
// Hosts with file-size or file-type limits get the same bytes in another
// wrapper: <file>.gz (gzip) or <file>.json ({"base64": …}, maybe of the .gz).
async function fetchWrapped(url, init) {
  let r = await fetch(url, init);
  if (r.ok) return r;
  for (const alt of [url + ".gz", url + ".gz.json", url + ".json"]) {
    const a = await fetch(alt, init).catch(() => null);
    if (!a || !a.ok) continue;
    let bytes = alt.endsWith(".json")
      ? Uint8Array.from(atob((await a.json()).base64), c => c.charCodeAt(0))
      : new Uint8Array(await a.arrayBuffer());
    // Un-gzip unless the file is itself a gzip archive (.tar.gz) or the host already did.
    if (alt.includes(".gz") && !/\.tar\.gz$/.test(url) && bytes[0] === 0x1f && bytes[1] === 0x8b)
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    return new Response(bytes, { status: 200 });
  }
  return r;
}

async function loadWasm(url, onBytes) {
  let r = await fetchWrapped(url);
  if (!r.ok) throw new Error(`can't load ${url}: ${r.status}`);
  if (onBytes && r.body) {
    let n = 0;
    const counted = r.body.pipeThrough(new TransformStream({ transform(chunk, c) { n += chunk.byteLength; onBytes(n); c.enqueue(chunk); } }));
    r = new Response(counted, { headers: { "content-type": r.headers.get("content-type") || "" } });
  }
  if (/wasm/.test(r.headers.get("content-type") || "")) return WebAssembly.compileStreaming(r);
  return WebAssembly.compile(await r.arrayBuffer());
}
async function startCompiler() {
  step("Downloading the Typst compiler");
  console.info(`[edit] backend: ${backendName()}, cross-origin isolated: ${self.crossOriginIsolated}`);
  const progress = n => { if (stage.startsWith("Downloading")) { stageNote = `(${(n / 1e6).toFixed(1)} MB)`; if (performance.now() - stageT0 < 15000) setStatus(`${stage} ${stageNote}…`, "busy"); } };
  const core = name => loadWasm(new URL(`typst-wasm/engine/${name}`, VENDOR).href, name === "engine.core.wasm" ? progress : null)
    .then(m => { if (name === "engine.core.wasm") step("Starting the Typst compiler", `(${backendName()})`); return m; });
  const ourPackages = new URL("packages", VENDOR).href;
  compiler = await createTypstCompiler({
    // Worker backend when the page is cross-origin isolated (see _headers), JSPI otherwise.
    backend: "auto",
    worker: () => createWebWorker(new URL("typst-wasm/worker/web-worker.js", VENDOR)),
    coreModules: { "engine.core.wasm": core("engine.core.wasm"), "engine.core2.wasm": core("engine.core2.wasm"), "engine.core3.wasm": core("engine.core3.wasm") },
    packageBaseUrl: ourPackages,
    // Packages the site uses are mirrored next to the editor at build time;
    // anything else comes from the official registry.
    fetch: async (url, init) => {
      if (!String(url).startsWith(ourPackages)) return fetch(url, init);
      const r = await fetchWrapped(String(url), init);
      if (r.ok) return r;
      return fetch(String(url).replace(ourPackages, OFFICIAL_PACKAGES), init);
    },
  });
  step("Loading fonts");
  // Typst's defaults, then the site's fonts from fonts/ (lib/base.typ uses them for diagrams).
  const fonts = ["NewCM10-Regular.otf", "NewCM10-Italic.otf", "NewCM10-Bold.otf", "NewCM10-BoldItalic.otf", "NewCMMath-Regular.otf", "DejaVuSansMono.ttf",
    "Literata-Regular.ttf", "Literata-Italic.ttf", "Literata-Bold.ttf", "Literata-BoldItalic.ttf", "STIXTwoMath-Regular.otf"];
  await compiler.addFonts(...fonts.map(f => fetch(new URL("fonts/" + f, VENDOR)).then(r => r.arrayBuffer()).then(b => new Uint8Array(b))));
  for (const path of files.keys()) if (files.get(path).loaded) await pushToCompiler(path);
  step("");
}

// ---- labels on other pages ---------------------------------------------------
// The preview compiles one page, so labels defined on other pages (equations,
// figures, page slugs) don't exist and #link(<x>) / @x to them fail. Hidden
// placeholders for those labels let the page compile; references to them read
// "Equation ?" since the number lives on the other page.
const otherPages = new Map(); // source from the built copy until a file is loaded
async function loadLabelIndex() {
  try {
    const j = snapshot || await fetchSnapshot();
    for (const [p, v] of Object.entries(j.files)) if (isPage(p) && files.has(p) && typeof v === "string") otherPages.set(p, v);
  } catch {}
}
function* pageSources() {
  for (const [path, f] of files) {
    if (isPage(path)) yield [path, drafts.get(path) ?? f.text ?? otherPages.get(path) ?? ""];
  }
}
const LABEL = /<([\p{L}\p{N}_:.-]+)>/gu;
// Labels a source defines: `<x>` not used as an argument, i.e. not after "(" or ",".
function* labelDefinitions(text) {
  for (const m of text.matchAll(LABEL)) {
    const before = text.slice(Math.max(0, m.index - 400), m.index).trimEnd();
    const c = before.slice(-1);
    if (c === "(" || c === "," || /\bpage:\s*$/.test(before)) continue;
    yield [m[1], c === "$" ? "Equation" : /#figure\(/.test(before) && (c === ")" || c === "]") ? "Figure" : "Section", m.index];
  }
}
function labelsDefined(text) {
  return new Map(labelDefinitions(text));
}
function slugOf(path) {
  return place(path)?.slug ?? null;
}
// Where labels defined on other pages live: slug -> page URL, label ->
// page URL#label. Used to point preview links at the real pages.
function externalTargets(path) {
  const out = new Map();
  for (const [p, src] of pageSources()) {
    if (p === path) continue;
    const slug = slugOf(p), url = urlFor(p);
    if (slug) out.set(slug, { href: url, path: p });
    for (const l of labelsDefined(src).keys()) if (!out.has(l)) out.set(l, { href: url + "#" + encodeURIComponent(l), path: p, anchor: l });
  }
  return out;
}
const NAV_SECTIONS = [
  { href: "/blog/", also: ["/tags/"] },
  { href: "/garden/", also: ["/notes/"] },
  { href: "/photos/", also: [] },
  { href: "/about/", also: ["/cv/", "/blogroll/", "/research/"] },
];
function syncNavCurrent(doc, url) {
  if (!url) return;
  const section = NAV_SECTIONS.find(s => url.startsWith(s.href) || s.also.some(a => url.startsWith(a)));
  for (const a of doc.querySelectorAll(".site-header nav a[href]")) {
    const href = a.getAttribute("href") || "";
    const match = section && (href === section.href || href.endsWith(section.href));
    if (match) a.setAttribute("aria-current", url === section.href ? "page" : "true");
    else a.removeAttribute("aria-current");
  }
}

// Cache fetched published pages so listing pages (/, /blog/, /garden/, /notes/,
// /blogroll/) and generated pages (/tags/…) stay browsable while editing.
const publishedPages = new Map();
function fetchPublishedPage(url) {
  if (!publishedPages.has(url)) {
    publishedPages.set(url, fetch(siteHref(url)).then(async r => {
      if (!r.ok || !/html/i.test(r.headers.get("content-type") || "")) return null;
      return new DOMParser().parseFromString(await r.text(), "text/html");
    }).catch(() => null));
  }
  return publishedPages.get(url);
}

function buildFallbackList(doc, filterFn, limit = Infinity) {
  const ul = doc.createElement("ul");
  ul.className = "list";
  const paths = [...files.keys()].filter(filterFn)
    .sort((a, b) => noteName(a).localeCompare(noteName(b)) || a.localeCompare(b))
    .slice(0, limit);
  for (const p of paths) {
    const li = doc.createElement("li");
    if (files.get(p)?.sha === null) {
      const badge = doc.createElement("span");
      badge.className = "draft-badge"; badge.textContent = "draft";
      li.append(badge, " ");
    }
    const a = doc.createElement("a");
    a.href = urlFor(p);
    a.dataset.editPath = p;
    a.textContent = noteName(p);
    li.append(a);
    ul.append(li);
  }
  return ul;
}

function prependLocalDrafts(doc, ul, filterFn) {
  const existing = new Set([...ul.querySelectorAll("a[href]")].map(a => normalizeSiteUrl(a.getAttribute("href"))?.url).filter(Boolean));
  const localDrafts = [...files.entries()]
    .filter(([p, f]) => f.sha === null && filterFn(p) && !existing.has(urlFor(p)))
    .map(([p]) => p);
  for (const p of localDrafts.reverse()) {
    const li = doc.createElement("li");
    const badge = doc.createElement("span");
    badge.className = "draft-badge"; badge.textContent = "draft";
    const a = doc.createElement("a");
    a.href = urlFor(p);
    a.dataset.editPath = p;
    a.textContent = noteName(p);
    li.append(badge, " ", a);
    ul.prepend(li);
  }
}

function listingKind(el, path, index) {
  if (el.dataset.previewList) return el.dataset.previewList;
  if (path === "content/index.typ") return index === 0 ? "home-posts" : "home-notes";
  if (path === "content/posts/index.typ") return "blog";
  if (path === "content/garden/index.typ") return "garden";
  if (path === "content/photos/index.typ") return "photos";
  if (path === "content/notes/index.typ") return "notes";
  if (path === "content/pages/blogroll.typ") return "blogroll";
  return null;
}

async function hydrateListing(doc, path) {
  const marked = [...doc.querySelectorAll("[data-preview-list]")];
  const placeholders = marked.length ? marked
    : [...doc.querySelectorAll("main p.meta")].filter(p => /listed here on the site\.|lists notes here by vault/.test(p.textContent));
  if (!placeholders.length) return false;
  const pub = await fetchPublishedPage(urlFor(path));
  const pubLists = pub ? [...pub.querySelectorAll("main ul.list")] : [];
  let changed = false;
  placeholders.forEach((el, i) => {
    const kind = listingKind(el, path, i);
    if (!kind) return;
    if (kind === "home-posts" || kind === "home-notes" || kind === "blog" || kind === "garden") {
      const filterFn = kind === "home-posts" || kind === "blog" ? isBlogPost : isGardenNote;
      const src = pubLists[kind === "home-notes" ? 1 : 0];
      const ul = src ? doc.importNode(src, true) : buildFallbackList(doc, filterFn, kind.startsWith("home-") ? 5 : Infinity);
      if (src) prependLocalDrafts(doc, ul, filterFn);
      if (ul.children.length) { el.replaceWith(ul); changed = true; }
    } else if (kind === "photos") {
      const grid = pub?.querySelector("main ul.album-grid");
      if (grid) {
        const ul = doc.importNode(grid, true);
        prependLocalDrafts(doc, ul, isPhotoAlbum);
        el.replaceWith(ul);
        changed = true;
      } else {
        const ul = buildFallbackList(doc, isPhotoAlbum);
        if (ul.children.length) { el.replaceWith(ul); changed = true; }
      }
    } else if (kind === "notes") {
      const items = pub ? [...pub.querySelectorAll("main article > .section-head, main article > details.archive-folder")] : [];
      if (items.length) {
        el.replaceWith(...items.map(n => doc.importNode(n, true)));
        changed = true;
      } else {
        const ul = buildFallbackList(doc, isArchivedNote);
        if (ul.children.length) { el.replaceWith(ul); changed = true; }
      }
    } else if (kind === "blogroll" && pub) {
      const items = [...pub.querySelectorAll("main > .section-head, main > ul.list.feed")];
      if (items.length) {
        el.replaceWith(...items.map(n => doc.importNode(n, true)));
        changed = true;
      }
    }
  });
  return changed;
}

// In the single-page preview, links to other pages (and to labels on them)
// come out as "#label", pointing at a hidden stand-in. Send them to the page.
// A target on no published page (a draft) becomes plain words, as on the site.
async function preparePreview(html, path, text) {
  const own = labelsDefined(text), ext = externalTargets(path);
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (isGardenNote(path)) {
    const title = doc.querySelector("main h1")?.textContent.trim();
    if (title && title !== noteName(path)) {
      files.get(path).compiledTitle = title;
      renderOpenFiles();
    }
  }
  for (const a of doc.querySelectorAll('a[href^="#"]')) {
    const l = decodeURIComponent(a.getAttribute("href").slice(1));
    if (!l || own.has(l) || doc.getElementById(l) && !doc.getElementById(l).closest("[hidden]")) continue;
    if (ext.has(l)) {
      const target = ext.get(l);
      a.setAttribute("href", target.href);
      a.dataset.editPath = target.path;
      if (target.anchor) a.dataset.editAnchor = target.anchor;
    }
    else { const s = doc.createElement("span"); s.className = "draft-link"; s.append(...a.childNodes); a.replaceWith(s); }
  }
  syncNavCurrent(doc, urlFor(path));
  await hydrateListing(doc, path);
  rewriteStagedPhotoUrls(doc);
  return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
}
function rewriteStagedPhotoUrls(doc) {
  const lookup = url => {
    const repoPath = url.replace(/^\//, "");
    const staged = stagedMedia.get(repoPath);
    if (staged?.blobUrl) return staged.blobUrl;
    if (sessionBlobUrls.has(url)) return sessionBlobUrls.get(url);
    return null;
  };
  for (const img of doc.querySelectorAll("img[src]")) {
    const src = img.getAttribute("src");
    if (src?.startsWith("/assets/photos/")) {
      const mapped = lookup(src);
      if (mapped) img.setAttribute("src", mapped);
    }
    const srcset = img.getAttribute("srcset");
    if (srcset) {
      const next = srcset.split(",").map(part => {
        const t = part.trim();
        const sp = t.indexOf(" ");
        const u = sp === -1 ? t : t.slice(0, sp);
        const desc = sp === -1 ? "" : t.slice(sp);
        if (u.startsWith("/assets/photos/")) {
          const mapped = lookup(u);
          if (mapped) return mapped + desc;
        }
        return t;
      }).join(", ");
      img.setAttribute("srcset", next);
    }
  }
  for (const a of doc.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (href?.startsWith("/assets/photos/")) {
      const mapped = lookup(href);
      if (mapped) a.setAttribute("href", mapped);
    }
  }
}
function withLabelStubs(path, text) {
  const own = labelsDefined(text);
  const used = new Set([...text.matchAll(LABEL)].map(m => m[1]));
  for (const m of text.matchAll(/@([\p{L}\p{N}_:.-]+)/gu)) used.add(m[1].replace(/[.:]+$/, ""));
  const elsewhere = new Map();
  for (const [p, src] of pageSources()) {
    if (p === path) continue;
    const slug = slugOf(p); if (slug) elsewhere.set(slug, "Page");
    for (const [l, kind] of labelsDefined(src)) elsewhere.set(l, kind);
  }
  const stubs = [...used].filter(l => !own.has(l) && elsewhere.has(l));
  if (!stubs.length) return text;
  return text + "\n#html.div(hidden: true)[" + stubs.map(l =>
    `#figure(kind: "preview-stub", supplement: [${elsewhere.get(l)}], numbering: _ => "?", []) <${l}>`).join(" ") + "]\n";
}

async function pushToCompiler(path) {
  const f = files.get(path);
  if (f.text !== undefined) {
    const source = drafts.get(path) ?? f.text;
    await compiler.addSource(path, path === current && isPage(path) ? withLabelStubs(path, source) : source);
  }
  else if (f.bytes) await compiler.addFile(path, f.bytes);
}

function scheduleCompile(delay = 250) {
  const seq = ++compileSeq;
  clearTimeout(compileTimer); compileTimer = setTimeout(() => compile(seq), delay);
}

async function compile(seq) {
  if (!ready || !current) return;
  const t0 = performance.now();
  if (!compiled) step("Compiling the page");
  // Editing a template or library file (say, after jumping to a definition)
  // keeps previewing the last page.
  const path = current, main = isPage(path) ? path : pageMain;
  if (!main) return;
  const text = view.state.doc.toString();
  const mainText = main === path ? text : (drafts.get(main) ?? files.get(main).text);
  let result;
  try {
    // A switch can beat the debounce for a figure or template edit.
    for (const dependency of changedSources) {
      await pushToCompiler(dependency);
      if (seq !== compileSeq) return;
      changedSources.delete(dependency);
    }
    await compiler.addSource(main, withLabelStubs(main, mainText));
    if (seq !== compileSeq) return;
    const inputs = { preview: "true", slug: slugOf(main) || "", photos: buildPhotoCatalogJson() };
    result = await compiler.compile({ format: "html", main, inputs });
  } catch (e) {
    if (seq !== compileSeq) return;
    if (!compiled) step("");
    showDiagnostics(e.diagnostics || [{ severity: "error", message: e.message }]); setStatus("The page has errors (see below)", "error");
    return;
  }
  if (seq !== compileSeq) return;
  showDiagnostics(result.diagnostics);
  if (!compiled) step("");
  const previewHtml = await preparePreview(fixMathML(result.output), main, mainText);
  if (seq !== compileSeq) return;
  browsingUrl = null;
  showPreview(previewHtml, main); compiled = true;
  if (!drafts.has(current) && !savingPaths.size) setStatus(`Compiled in ${Math.round(performance.now() - t0)} ms`);
}

let previewPath = null, previewUrl = null, previewJump = null, previewFromHistory = false, browsingUrl = null;
function wirePreviewNavigation(doc, win) {
  doc.addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey) return;
    const photoEl = e.target.closest("[data-photo-file]");
    if (photoEl && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      focusPhoto(photoEl.dataset.photoFile);
      return;
    }
    if (e.shiftKey || e.altKey) return;
    const link = e.target.closest("a[href]");
    if (!link || link.hasAttribute("download")) return;
    if (link.dataset.editPath) {
      e.preventDefault();
      openReference(link.dataset.editPath, link.dataset.editAnchor || "");
      return;
    }
    const rawHref = link.getAttribute("href") || "";
    if (rawHref.startsWith("#")) return;
    const target = link.getAttribute("target");
    if (target && target !== "_self") return;
    if (openUrl(link.href)) e.preventDefault();
  });
  win.addEventListener("lucien:navigate", e => {
    if (e.detail?.url && openUrl(e.detail.url)) e.preventDefault();
  });
}

function showPreview(html, path, { url = path ? urlFor(path) : null, anchor: explicitAnchor = null, fromHistory = previewFromHistory, browseOnly = false } = {}) {
  const nextUrl = url ?? (path ? urlFor(path) : null);
  const changedPage = previewUrl !== null && previewUrl !== nextUrl;
  const anchor = explicitAnchor || (previewJump?.path === path ? previewJump.anchor : null);
  previewPath = path;
  previewUrl = nextUrl;
  previewJump = null;
  previewFromHistory = false;
  if (EMBED) {
    toHost({
      type: "preview", html, path, url: nextUrl, changedPage, anchor, fromHistory, browseOnly,
      localDraft: !!(path && files.get(path)?.sha === null),
    });
    return;
  }
  let y = 0;
  try { y = ui.preview.contentWindow.scrollY; } catch {} // a page the browser won't let us read
  ui.preview.onload = () => {
    try {
      const doc = ui.preview.contentDocument, win = ui.preview.contentWindow;
      const destination = anchor && doc.getElementById(anchor);
      if (destination) destination.scrollIntoView();
      else win.scrollTo(0, changedPage ? 0 : y);
      wirePreviewNavigation(doc, win);
    } catch {}
  };
  // Site-absolute paths (/assets/style.css, /blog/…) resolve from the site root,
  // which is the editor's parent directory, wherever the site is served from.
  const root = SITE_ROOT.href;
  ui.preview.srcdoc = html
    .replace(/<html\b/i, '<html data-edit-preview=""')
    .replace("<head>", '<head><base target="_blank">')
    .replace(/(\/assets\/style\.css)(\?[^"]*)?"/, `$1?v=6"`)
    .replace(/(\/assets\/lightbox\.js)(\?[^"]*)?"/, `$1?v=6"`)
    .replace(/(\s(?:href|src))="\/(?!\/)/g, `$1="${root}`);
}

function showDiagnostics(list) {
  list = list.filter(d => !/html export is under active development/.test(d.message));
  if (view && current) {
    const doc = view.state.doc, marks = [];
    for (const d of list) {
      if (d.file !== current || !d.line || d.line > doc.lines) continue;
      const line = doc.line(d.line), from = Math.min(line.from + Math.max((d.column || 1) - 1, 0), line.to);
      const word = /^[\p{L}\p{N}_.-]+/u.exec(doc.sliceString(from, line.to));
      marks.push({ from, to: Math.max(from + (word ? word[0].length : 1), from), severity: d.severity === "warning" ? "warning" : "error",
        message: d.message + (d.hints && d.hints.length ? "\nhint: " + d.hints.join("\nhint: ") : "") });
    }
    view.dispatch(setDiagnostics(view.state, marks.map(m => ({ ...m, to: Math.min(m.to, doc.length) }))));
  }
  ui.diagnostics.replaceChildren(...list.map(d => {
    const li = document.createElement("li");
    li.className = d.severity;
    const where = document.createElement("span");
    where.className = "where";
    where.textContent = d.file ? `${d.file}${d.line ? ":" + d.line : ""}${d.column ? ":" + d.column : ""}` : d.severity;
    li.append(where, d.message + (d.hints && d.hints.length ? "\nhint: " + d.hints.join("\nhint: ") : ""));
    if (d.file === current && d.line) li.addEventListener("click", () => {
      const line = view.state.doc.line(Math.min(d.line, view.state.doc.lines));
      const pos = Math.min(line.from + (d.column ? d.column - 1 : 0), line.to);
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: true }); view.focus();
    });
    return li;
  }));
}

// ---- language server (tinymist) ---------------------------------------------
// Tinymist runs in lsp-worker.js. It gives completion with docs, hover info,
// signature help and go-to-definition (F12 or Ctrl/⌘-click); errors still come
// from the real compiler. It loads after the preview is up and is optional:
// without it the editor works as before.
const LSP_ROOT = "file:///site/";
const lspSlot = new Compartment();
let lsp = null;

class SiteWorkspace extends Workspace {
  files = [];
  versions = Object.create(null);
  nextVersion(uri) { return this.versions[uri] = (this.versions[uri] ?? -1) + 1; }
  syncFiles() {
    const out = [];
    for (const file of this.files) {
      const plugin = LSPPlugin.get(file.view);
      if (!plugin) continue;
      const changes = plugin.unsyncedChanges;
      if (changes.empty) continue;
      out.push({ changes, file, prevDoc: file.doc });
      file.doc = file.view.state.doc; file.version = this.nextVersion(file.uri);
      plugin.clear();
    }
    return out;
  }
  openFile(uri, languageId, view) {
    this.files = this.files.filter(f => f.uri !== uri);
    const file = { uri, languageId, version: this.nextVersion(uri), doc: view.state.doc, view, getView() { return this.view; } };
    this.files.push(file);
    this.client.didOpen(file);
  }
  closeFile(uri) {
    if (!this.getFile(uri)) return;
    this.files = this.files.filter(f => f.uri !== uri);
    this.client.didClose(uri);
  }
  // Go-to-definition into another site file opens it in the editor.
  async displayFile(uri) {
    if (!uri.startsWith(LSP_ROOT)) return null;
    const path = decodeURIComponent(uri.slice(LSP_ROOT.length));
    if (!files.has(path)) return null;
    if (path !== current) await open(path);
    return current === path ? view : null;
  }
}

function lspExtensions() {
  if (!lsp || !current) return [];
  const extensions = [lsp.plugin(LSP_ROOT + current, "typst")];
  if (!isNote(current)) extensions.push(serverCompletion({ override: true }));
  return extensions;
}

async function startLanguageServer() {
  const lspStatus = $("lsp");
  const show = (text, kind = "") => { if (lspStatus) { lspStatus.textContent = text; lspStatus.className = "lsp " + kind; } };
  let pkgs = [];
  try { const r = await fetch(new URL("packages/index.json", VENDOR)); if (r.ok) pkgs = await r.json(); } catch {}
  const wasm = new URL("tinymist/tinymist_bg.wasm.gz", VENDOR).href;
  // Only when the build shipped tinymist (a missing file can come back as the
  // site's index page, so check the type).
  const probe = await fetch(new URL("tinymist/tinymist.js", VENDOR), { method: "HEAD" }).catch(() => null);
  if (!probe || !probe.ok || !/javascript/.test(probe.headers.get("content-type") || "")) { show(""); return; }
  show("tinymist…", "busy");
  const t0 = performance.now();
  const worker = new Worker(new URL("./lsp-worker.js", import.meta.url), { type: "module" });
  const handlers = new Set();
  const started = new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }) => {
      if (data.rpc !== undefined) for (const h of handlers) h(data.rpc);
      else if (data.status === "ready") resolve(data);
      else if (data.status === "error") reject(new Error(data.error));
    });
    worker.addEventListener("error", e => reject(new Error(e.message || "worker failed")));
  });
  const sources = new Map(otherPages);
  for (const [path, f] of files) if ((f.text !== undefined || drafts.has(path)) && /\.(typ|toml|csv|json|bib|ya?ml|txt)$/.test(path)) sources.set(path, drafts.get(path) ?? f.text);
  worker.postMessage({ setup: {
    files: [...sources].map(([path, text]) => ({ path, text })),
    packages: pkgs.map(p => new URL("packages/" + p, VENDOR).href),
    wasm,
  } });
  lsp = new LSPClient({
    rootUri: LSP_ROOT,
    workspace: c => new SiteWorkspace(c),
    timeout: 10000,
    extensions: [
      hoverTooltips(), signatureHelp(),
      keymap.of(jumpToDefinitionKeymap),
    ],
  }).connect({
    send: m => worker.postMessage({ rpc: m }),
    subscribe: h => handlers.add(h),
    unsubscribe: h => handlers.delete(h),
  });
  try {
    await Promise.all([lsp.initializing, started]);
  } catch (e) {
    console.warn("[edit] tinymist unavailable:", e);
    lsp = null; show("tinymist off", "off"); worker.terminate();
    return;
  }
  console.info(`[edit] tinymist ${Math.round(performance.now() - t0)} ms`);
  show("tinymist", "on");
  if (view && current) view.dispatch({ effects: lspSlot.reconfigure(lspExtensions()) });
}

// ---- editor ------------------------------------------------------------------
const editorTheme = EditorView.theme({
  "&": { height: "100%", fontSize: "13.5px", backgroundColor: "var(--panel)", color: "var(--fg)" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "1.7" },
  ".cm-content": { padding: "14px 0 40vh", caretColor: "var(--accent)" },
  ".cm-line": { padding: "0 20px 0 8px" },
  ".cm-gutters": { backgroundColor: "var(--panel)", color: "var(--ed-gutter)", border: "none", paddingLeft: "6px" },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "28px", fontVariantNumeric: "tabular-nums" },
  ".cm-activeLine": { backgroundColor: "var(--ed-active)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--fg)" },
  "&.cm-focused": { outline: "none" },
  ".cm-cursor, .cm-dropCursor": { borderLeft: "2px solid var(--accent)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: "var(--ed-sel) !important" },
  ".cm-matchingBracket": { backgroundColor: "var(--ed-sel)", outline: "none" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--ed-active)", border: "none", color: "var(--muted)", padding: "0 6px", borderRadius: "4px" },
  ".cm-tooltip": { backgroundColor: "var(--panel)", color: "var(--fg)", border: "1px solid var(--rule)", borderRadius: "8px", boxShadow: "0 10px 30px rgb(0 0 0 / 0.15)", overflow: "hidden" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "var(--mono)", maxHeight: "16em" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "3px 10px" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--accent)", color: "var(--accent-fg)" },
  ".cm-completionDetail": { color: "var(--muted)", fontStyle: "normal", marginLeft: "1em" },
  ".cm-panels": { backgroundColor: "var(--bar)", color: "var(--fg)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--rule)" },
  ".cm-searchMatch": { backgroundColor: "rgb(255 200 0 / 0.25)" },
  ".cm-diagnostic": { fontFamily: "system-ui, sans-serif", padding: "6px 10px", whiteSpace: "pre-wrap" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--error)", textUnderlineOffset: "3px" },
  ".cm-lintRange-warning": { backgroundImage: "none", textDecoration: "underline wavy var(--warning)", textUnderlineOffset: "3px" },
});
const typstColours = syntaxHighlighting(HighlightStyle.define([
  { tag: t.comment, color: "var(--hl-comment)", fontStyle: "italic" },
  { tag: [t.keyword, t.bool, t.null, t.atom], color: "var(--hl-keyword)" },
  { tag: t.function(t.variableName), color: "var(--hl-func)" },
  { tag: t.string, color: "var(--hl-string)" },
  { tag: t.number, color: "var(--hl-number)" },
  { tag: [typstTags.mathDelimiter, t.escape, t.labelName], color: "var(--hl-math)" },
  { tag: [typstTags.interpolated, t.propertyName], color: "var(--hl-interp)" },
  { tag: typstTags.listMarker, color: "var(--hl-keyword)", fontWeight: "600" },
  { tag: [t.operator, t.punctuation, t.paren], color: "var(--hl-op)" },
  { tag: t.heading, fontWeight: "700", color: "var(--fg)" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.link, color: "var(--accent)", textDecoration: "underline" },
  { tag: t.monospace, color: "var(--muted)" },
  { tag: t.invalid, color: "var(--error)" },
]));

function refreshDirty() {
  const dirty = hasPendingChangesFor(current);
  ui.save.disabled = !dirty || !!savingPaths.size;
  $("delete").hidden = !isDeletable(current);
  $("delete").disabled = !isDeletable(current) || !!savingPaths.size;
  const totalDirty = drafts.size + stagedMedia.size;
  $("save-together").hidden = totalDirty < 2;
  $("save-together").disabled = !!savingPaths.size;
  if (savingPaths.has(current)) setStatus("Saving…", "busy");
  else if (compilerError) setStatus(compilerError, "error");
  else if (dirty) setStatus(snapshot ? "Edited · preview only, kept in this browser" : hasAuth() ? "Unsaved changes" : "Unsaved changes · add a GitHub token to save", "dirty");
  else setStatus("Ready");
}

// A site path as a link from here; adds index.html where the host needs it
// (i.e. when this page itself was opened as …/index.html).
function siteHref(p) {
  const u = new URL(p.replace(/^\//, ""), SITE_ROOT);
  if (/\/index\.html$/.test(location.pathname) && u.pathname.endsWith("/")) u.pathname += "index.html";
  return u.href;
}

const NON_PAGE_EXT = /\.(pdf|xml|json|zip|png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|woff2?|ttf|otf|wasm|gz|tar|txt|bib|csv)$/i;
function normalizeSiteUrl(raw) {
  if (!raw) return null;
  let u;
  try { u = new URL(raw, SITE_ROOT); } catch { return null; }
  if (u.origin !== SITE_ROOT.origin) return null;
  const base = SITE_ROOT.pathname.replace(/\/?$/, "/");
  if (!u.pathname.startsWith(base)) return null;
  let rel = "/" + u.pathname.slice(base.length);
  rel = rel.replace(/\/index\.html$/i, "/");
  if (rel !== "/" && !rel.endsWith("/") && !/\.[^/]+$/.test(rel)) rel += "/";
  return { url: rel, anchor: u.hash ? decodeURIComponent(u.hash.slice(1)) : "", raw: u };
}

function editLinkTarget(raw) {
  const info = normalizeSiteUrl(raw);
  if (!info || info.url !== "/edit/" || !info.raw.hash) return null;
  const path = decodeURIComponent(info.raw.hash.replace(/^#!?/, ""));
  return files.has(path) ? { path, anchor: "" } : null;
}

function pathForUrl(raw) {
  const info = normalizeSiteUrl(raw);
  if (!info) return null;
  const { url, anchor } = info;
  if (url === "/edit/" || url.startsWith("/edit/") || url.startsWith("/assets/") ||
      url.startsWith("/pagefind/") || url.startsWith("/talks/") || NON_PAGE_EXT.test(url)) return null;
  for (const path of files.keys()) {
    if (isPage(path) && place(path)?.url === url) return { path, url, anchor };
  }
  return { path: null, url, anchor };
}

// Slug and URL of a content file, as the site build names them
// (tools/site/src/manifest.rs). content/index.typ is the home page, and
// index.typ in posts/ and garden/ the blog's and the garden's front pages.
// Research: index.typ is /research/, a thesis is a folder whose index.typ is
// /research/<thesis>/ (slug "<thesis>"), and its chapter <stem>.typ is
// /research/<thesis>/<stem>/ (slug "<thesis>-<stem>").
function place(path) {
  let m;
  if (path === "content/index.typ") return { slug: "home", url: "/" };
  if (path === "content/posts/index.typ") return { slug: "blog", url: "/blog/" };
  if (path === "content/garden/index.typ") return { slug: "garden", url: "/garden/" };
  if (path === "content/photos/index.typ") return { slug: "photos", url: "/photos/" };
  if (path === "content/notes/index.typ") return { slug: "notes", url: "/notes/" };
  if ((m = path.match(/^content\/notes\/([^/]+)\/([^/]+)\.typ$/))) return { slug: `notes-${m[1]}-${m[2]}`, url: `/notes/${m[1]}/${m[2]}/` };
  if ((m = path.match(/^content\/posts\/([^/]+)\.typ$/))) return { slug: m[1], url: `/blog/${m[1]}/` };
  if ((m = path.match(/^content\/garden\/([^/]+)\.typ$/))) return { slug: m[1], url: `/garden/${m[1]}/` };
  if ((m = path.match(/^content\/photos\/([^/]+)\.typ$/))) return { slug: m[1], url: `/photos/${m[1]}/` };
  if ((m = path.match(/^content\/pages\/([^/]+)\.typ$/))) return { slug: m[1], url: `/${m[1]}/` };
  if (path === "content/research/index.typ") return { slug: "research", url: "/research/" };
  if ((m = path.match(/^content\/research\/([^/]+)\.typ$/))) return { slug: m[1], url: `/research/${m[1]}/` };
  if ((m = path.match(/^content\/research\/([^/]+)\/index\.typ$/))) return { slug: m[1], url: `/research/${m[1]}/` };
  if ((m = path.match(/^content\/research\/([^/]+)\/([^/]+)\.typ$/))) return { slug: `${m[1]}-${m[2]}`, url: `/research/${m[1]}/${m[2]}/` };
  return null;
}
function urlFor(path) {
  return place(path)?.url ?? "/";
}

const isPage = p => p.startsWith("content/") && p.endsWith(".typ");
const isBlogPost = path => /^content\/posts\/(?!index\.typ$)[^/]+\.typ$/.test(path);
const isGardenNote = path => /^content\/garden\/(?!index\.typ$)[^/]+\.typ$/.test(path);
const isPhotoAlbum = path => /^content\/photos\/(?!index\.typ$)[^/]+\.typ$/.test(path);
const isArchivedNote = path => /^content\/notes\/[^/]+\/[^/]+\.typ$/.test(path);
const isStandalonePage = path => /^content\/pages\/[^/]+\.typ$/.test(path);
const isNote = path => isGardenNote(path) || isArchivedNote(path);
const canHavePhotos = path => !!path && (isPhotoAlbum(path) || isBlogPost(path) || isNote(path));
const isDeletable = path => !!path && (isBlogPost(path) || isGardenNote(path) || isPhotoAlbum(path) || isArchivedNote(path) || isStandalonePage(path));

function noteName(path) {
  const compiledTitle = files.get(path)?.compiledTitle;
  if (compiledTitle) return compiledTitle;
  const source = drafts.get(path) ?? files.get(path)?.text ?? otherPages.get(path) ?? "";
  const title = /#show:\s*[\w-]+\.with\(\s*title:\s*(?:\[([^\[\]#$\n]+)\]|("(?:[^"\\\n]|\\.)*"))/.exec(source);
  if (title?.[1]?.trim()) return title[1].trim();
  if (title?.[2]) {
    try { return JSON.parse(title[2]) || path.split("/").pop(); } catch {}
  }
  const words = (slugOf(path) ?? path.split("/").pop()).replace(/-/g, " ");
  return words[0].toUpperCase() + words.slice(1);
}
let pageMain = null; // the page the preview shows

// Mark native note links without replacing any source characters.
function sourceLinkMarks(view) {
  const marks = [], slice = (from, to) => view.state.sliceDoc(from, to);
  syntaxTree(view.state).iterate({ ...view.viewport, enter(ref) {
    if (ref.name !== "FuncCall") return;
    const node = ref.node, target = noteTarget(node, slice);
    if (!target) return;
    const label = node.getChild("Args").getChild("Label");
    marks.push(Decoration.mark({ class: "cm-note-link", attributes: {
      "data-note-target": target, "data-note-label": slice(label.from + 1, label.to - 1),
      title: "Ctrl/⌘-click to follow link",
    } }).range(node.prevSibling.from, node.to));
  } });
  return Decoration.set(marks, true);
}

const sourceLinks = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = sourceLinkMarks(view); }
  update(update) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state))
      this.decorations = sourceLinkMarks(update.view);
  }
}, { decorations: plugin => plugin.decorations });

// Inline thumbnail chips beside #shot/#photo/#pair/#gallery filenames in Source mode.
function photoRefMarks(view) {
  const slug = slugOf(current);
  if (!slug) return Decoration.none;
  const text = view.state.doc.toString();
  const refs = scanPhotoRefs(text, view.viewport.from, view.viewport.to);
  const marks = [];
  for (const r of refs) {
    const url = previewUrlForPhoto(slug, r.file, true);
    if (!url) continue;
    marks.push(Decoration.mark({
      class: "cm-photo-ref",
      attributes: {
        style: `--photo-thumb: url("${url.replace(/"/g, "%22")}")`,
        "data-photo-file": r.file,
      },
    }).range(r.from, r.to));
  }
  return Decoration.set(marks, true);
}
const photoRefsPlugin = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = photoRefMarks(view); }
  update(update) {
    if (update.docChanged || update.viewportChanged)
      this.decorations = photoRefMarks(update.view);
  }
}, { decorations: plugin => plugin.decorations });

// Browser spellcheck on Typst prose, excluding math, code, labels and paths.
const NO_SPELL_NODES = new Set([
  "Equation", "Raw", "Link", "Label", "Ref", "ModuleImport", "ModuleInclude", "Ident", "Escape",
]);
const PATH_LIKE_STR = /^(\/|https?:|\.\.?\/)|^[a-z0-9_./-]+\.[a-z0-9]{1,5}$/i;
const noSpellMark = Decoration.mark({ attributes: { spellcheck: "false" } });
function noSpellMarks(view) {
  const marks = [], slice = (from, to) => view.state.sliceDoc(from, to);
  const { from: vFrom, to: vTo } = view.viewport;
  syntaxTree(view.state).iterate({
    from: vFrom, to: vTo,
    enter(ref) {
      if (NO_SPELL_NODES.has(ref.name)) {
        const a = Math.max(ref.from, vFrom), b = Math.min(ref.to, vTo);
        if (a < b) marks.push(noSpellMark.range(a, b));
        return false;
      }
      if (ref.name === "Str" && ref.to - ref.from >= 2) {
        const inner = slice(ref.from + 1, ref.to - 1);
        if (PATH_LIKE_STR.test(inner)) {
          const a = Math.max(ref.from, vFrom), b = Math.min(ref.to, vTo);
          if (a < b) marks.push(noSpellMark.range(a, b));
          return false;
        }
      }
    },
  });
  return Decoration.set(marks, true);
}
const proseSpellcheck = [
  EditorView.contentAttributes.of({ spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" }),
  ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = noSpellMarks(view); }
    update(update) {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state))
        this.decorations = noSpellMarks(update.view);
    }
  }, { decorations: plugin => plugin.decorations }),
];

async function open(path, { fromHistory = false } = {}) {
  if (!files.has(path)) return;
  const seq = ++openSeq;
  if (path === current) {
    if (browsingUrl !== null) {
      browsingUrl = null;
      previewFromHistory = fromHistory;
      if (pageMain) ui.view.href = siteHref(urlFor(pageMain));
      if (!EMBED && !fromHistory) history.pushState({ path }, "", HASH + path);
      scheduleCompile(0);
    }
    refreshDirty();
    return;
  }
  setStatus("Opening…", "busy");
  let main = isPage(path) ? path : pageMain;
  try {
    await loadFile(path);
    if (path.startsWith("data/") && path.endsWith(".typ")) {
      const owner = path.slice(0, path.lastIndexOf("/")).replace(/^data\//, "content/") + ".typ";
      if (files.has(owner)) { await loadFile(owner); main = owner; }
    }
  } catch (e) {
    if (seq === openSeq) { setStatus(`Couldn’t open ${path}: ${e.message}`, "error"); }
    return;
  }
  if (seq !== openSeq) return;
  if (current && files.has(current)) {
    const previous = files.get(current);
    previous.state = view.state;
    previous.scrollTop = view.scrollDOM.scrollTop;
    previous.lsp = lspSlot.get(view.state)?.length ? lsp : null;
  }
  const f = files.get(path);
  const hadCurrent = current !== null;
  current = path; pageMain = main; openFiles.add(path); browsingUrl = null;
  previewFromHistory = fromHistory;
  if (drafts.has(path) && drafts.get(path) === f.saved) rememberDraft(path, undefined);
  const doc = drafts.get(path) ?? f.text;
  const state = f.state ?? EditorState.create({ doc, extensions: extensions() });
  view.setState(state);
  if (f.state && f.lsp !== lsp) view.dispatch({ effects: lspSlot.reconfigure(lspExtensions()) });
  view.scrollDOM.scrollTop = f.scrollTop || 0;
  renderBacklinks();
  ui.diagnostics.replaceChildren();
  if (!canHavePhotos(path) && editorMode === "photos") editorMode = "source";
  renderPhotoTools();
  renderOpenFiles();
  if (pageMain) ui.view.href = siteHref(urlFor(pageMain));
  if (!EMBED && !compiled && pageMain && files.get(pageMain).sha !== null) {
    ui.preview.onload = () => {
      try { wirePreviewNavigation(ui.preview.contentDocument, ui.preview.contentWindow); } catch {}
    };
    ui.preview.src = siteHref(urlFor(pageMain));
  }
  if (EMBED) {
    if (hashPath() !== path) history.replaceState(null, "", HASH + path);
  } else if (!fromHistory && hadCurrent && (hashPath() !== path || history.state?.browseUrl)) {
    history.pushState({ path }, "", HASH + path);
  } else if (hashPath() !== path || !history.state?.path) {
    history.replaceState({ path }, "", HASH + path);
  }
  refreshDirty();
  scheduleCompile(0);
}

async function openReference(path, anchor = "", { fromHistory = false } = {}) {
  if (current !== path || browsingUrl !== null) await open(path, { fromHistory });
  if (current !== path) return;
  if (anchor) {
    for (const [label, , pos] of labelDefinitions(view.state.doc.toString())) {
      if (label !== anchor) continue;
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
      break;
    }
    previewJump = { path, anchor };
    scheduleCompile(0);
  }
  view.focus();
}

async function browsePage(url, anchor = "", { fromHistory = false } = {}) {
  const seq = ++compileSeq;
  clearTimeout(compileTimer);
  setStatus("Opening " + url + "…", "busy");
  const pub = await fetchPublishedPage(url);
  if (seq !== compileSeq) return;
  if (!pub || !pub.querySelector("main")) {
    setStatus("No editable source for " + url, "error");
    return;
  }
  const clone = pub.cloneNode(true);
  syncNavCurrent(clone, url);
  clone.querySelectorAll(".comments").forEach(el => el.remove());
  browsingUrl = url;
  ui.view.href = siteHref(url);
  if (!EMBED && !fromHistory) history.pushState({ browseUrl: url, path: current }, "", HASH + (current || ""));
  showPreview("<!DOCTYPE html>\n" + clone.documentElement.outerHTML, null, { url, anchor, fromHistory, browseOnly: true });
  setStatus("Viewing " + url + " · pick a page to edit");
}

function openUrl(raw, { anchor = "", fromHistory = false } = {}) {
  const editTarget = editLinkTarget(raw);
  if (editTarget) {
    openReference(editTarget.path, anchor || editTarget.anchor, { fromHistory });
    return true;
  }
  const target = pathForUrl(raw);
  if (!target) return false;
  const hash = anchor || target.anchor;
  if (target.path) openReference(target.path, hash, { fromHistory });
  else browsePage(target.url, hash, { fromHistory });
  return true;
}

function extensions() {
  return [
    Prec.highest(keymap.of([{ key: "Tab", run: acceptCompletion }])),
    basicSetup, typst(), isPage(current) ? [sourceLinks, proseSpellcheck] : [], canHavePhotos(current) ? photoRefsPlugin : [], isNote(current) ? noteCompletion : [], editorTheme, typstColours, lintGutter(), lspSlot.of(lspExtensions()),
    // Ctrl/⌘-click jumps to a definition (with tinymist running).
    EditorView.domEventHandlers({
      mousedown(e, v) {
        if (!(e.metaKey || e.ctrlKey) || e.button !== 0) return false;
        const link = e.target.closest("[data-note-target]");
        if (link) {
          const target = link.dataset.noteTarget, label = link.dataset.noteLabel;
          let path = [...files.keys()].find(p => isPage(p) && slugOf(p) === target);
          if (!path) {
            for (const [p, source] of pageSources()) {
              if (source.includes("<" + target + ">") && labelsDefined(source).has(target)) { path = p; break; }
            }
          }
          e.preventDefault();
          if (path) openReference(path, label === slugOf(path) ? null : label);
          else setStatus("Couldn’t find the link target <" + target + "> in the available sources.", "error");
          return true;
        }
        if (!lsp) return false;
        const pos = v.posAtCoords({ x: e.clientX, y: e.clientY });
        if (pos == null) return false;
        v.dispatch({ selection: { anchor: pos } });
        jumpToDefinition(v);
        e.preventDefault();
        return true;
      },
    }),
    keymap.of([indentWithTab, { key: "Mod-s", preventDefault: true, run: () => { save(); return true; } }]),
    EditorView.lineWrapping,
    EditorView.updateListener.of(u => {
      if (u.selectionSet || u.docChanged) updateExtractButton(u.state);
      if (!u.docChanged) return;
      for (const { linkedFrom } of files.values()) {
        if (linkedFrom?.path === current) linkedFrom.pos = u.changes.mapPos(linkedFrom.pos, 1);
      }
      const text = u.state.doc.toString(), wasDirty = drafts.has(current);
      if (!isPage(current)) changedSources.add(current);
      rememberDraft(current, text === files.get(current).saved ? undefined : text);
      if (drafts.has(current) !== wasDirty) { renderOpenFiles(); }
      renderPhotoCount();
      refreshDirty(); scheduleCompile();
    }),
  ];
}

function renderBacklinks() {
  const panel = $("backlinks");
  panel.hidden = !current || !isPage(current);
  if (panel.hidden || !panel.open) return;
  const slug = slugOf(current), list = $("backlink-list");
  const entries = backlinksTo(pageSources(), current, slug).map(({ path }) => ({ path, title: noteName(path) }));
  entries.sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
  list.replaceChildren();
  for (const { path, title } of entries) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = title;
    button.title = path;
    button.onclick = async () => {
      await open(path);
      if (current !== path) return;
      // The live GitHub source can be newer than the built-in index.
      const [hit] = backlinksTo([[path, view.state.doc.toString()]], null, slug);
      if (hit) view.dispatch({ selection: { anchor: hit.from }, scrollIntoView: true });
      view.focus();
    };
    list.append(button);
  }
  if (!entries.length) list.textContent = "No incoming links in the available sources.";
}
$("backlinks").addEventListener("toggle", renderBacklinks);

function fileEntries() {
  const folder = pageMain?.replace(/^content\//, "data/").replace(/\.typ$/, "/");
  return [...files.keys()].filter(path => TEXT_EXT.test(path)).map(path => {
    let group = path.startsWith("lib/") ? "Library" : "Data";
    if (isArchivedNote(path)) group = "Archived notes";
    else if (isBlogPost(path)) group = "Blog posts";
    else if (isPhotoAlbum(path)) group = "Photo albums";
    else if (isPage(path)) group = isGardenNote(path) ? "Garden notes" : "Other pages";
    else if (folder && path.startsWith(folder) && path.endsWith(".typ")) group = "Figures for this page";
    return { path, group, title: isPage(path) ? noteName(path) : path.split("/").pop(),
      open: openFiles.has(path), dirty: drafts.has(path) };
  });
}

function renderOpenFiles() {
  const name = current && (isPage(current) ? noteName(current) : current.split("/").pop());
  $("file-name").textContent = name || "Open file…";
  $("quick-open").setAttribute("aria-label", "Open file" + (name ? ", current file " + name : ""));
  updateExtractButton(view.state);
  $("note-tools").hidden = !isNote(current);
  $("insert-note").disabled = !isNote(current);
  $("split-note").hidden = !isGardenNote(current);
  const origin = files.get(current)?.linkedFrom;
  const back = $("return-note");
  back.hidden = !origin;
  if (origin) {
    back.textContent = "← " + noteName(origin.path);
    back.title = "Return to the passage in " + noteName(origin.path);
  }
  const bar = $("open-files");
  bar.hidden = openFiles.size < 2;
  bar.replaceChildren();
  for (const path of openFiles) {
    const item = document.createElement("span"), active = path === current;
    item.className = "open-file" + (active ? " active" : "");
    const pick = document.createElement("button");
    pick.type = "button"; pick.title = path;
    const name = (isNote(path) || isPhotoAlbum(path)) ? noteName(path) : path.split("/").pop();
    pick.textContent = (hasPendingChangesFor(path) ? "● " : "") + name;
    pick.setAttribute("aria-label", name + (hasPendingChangesFor(path) ? ", unsaved" : ""));
    if (active) pick.setAttribute("aria-current", "true");
    pick.onclick = async () => { await open(path); if (current === path) view.focus(); };
    const close = document.createElement("button");
    close.type = "button"; close.textContent = "×"; close.title = "Close " + path;
    close.setAttribute("aria-label", close.title);
    close.onclick = async () => {
      if (active) {
        const next = [...openFiles].filter(p => p !== path).pop();
        if (!next) return;
        await open(next);
        if (current !== next) return;
      }
      openFiles.delete(path);
      renderOpenFiles(); view.focus();
    };
    item.append(pick, close); bar.append(item);
    if (active && !bar.hidden) item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

// ---- dialogs -----------------------------------------------------------------
$("return-note").addEventListener("click", async () => {
  const origin = files.get(current)?.linkedFrom;
  if (!origin) return;
  await open(origin.path);
  if (current !== origin.path) return;
  view.dispatch({ selection: { anchor: origin.pos }, scrollIntoView: true });
  view.focus();
});

const saveGroupDialog = $("save-group-dialog");
function originalNote(path) {
  let origin = files.get(path)?.linkedFrom;
  while (origin) {
    path = origin.path;
    origin = files.get(path)?.linkedFrom;
  }
  return path;
}
$("save-together").addEventListener("click", () => {
  const rows = [];
  const root = originalNote(current);
  const allPaths = new Set([...drafts.keys(), ...stagedMedia.keys()]);
  for (const path of allPaths) {
    if (!files.has(path) && !stagedMedia.has(path)) continue;
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox"; checkbox.value = path;
    checkbox.checked = stagedMedia.has(path) ? true : originalNote(path) === root;
    label.title = path;
    const display = stagedMedia.has(path)
      ? (stagedMedia.get(path).remove ? `Delete ${path}` : path)
      : (isGardenNote(path) || isPhotoAlbum(path) ? noteName(path) : path);
    label.append(checkbox, display);
    rows.push(label);
  }
  $("save-choices").replaceChildren(...rows);
  $("save-branch").textContent = branch;
  $("commit-group").disabled = chosenFiles().length < 2;
  saveGroupDialog.returnValue = "";
  saveGroupDialog.showModal();
});
const chosenFiles = () => [...$("save-choices").querySelectorAll("input:checked")].map(box => box.value);
$("save-choices").addEventListener("change", () => { $("commit-group").disabled = chosenFiles().length < 2; });
saveGroupDialog.addEventListener("close", () => {
  const paths = chosenFiles();
  if (saveGroupDialog.returnValue === "save" && paths.length >= 2) saveFiles(paths);
});

function openSettings() {
  const fullRepo = `${REPO.owner}/${REPO.repo}`;
  $("repo-name").textContent = fullRepo;
  $("repo-name-server").textContent = fullRepo;
  const managed = serverAuth && !store.token;
  $("settings-note-server").hidden = !managed;
  $("settings-note-token").hidden = managed;
  $("token-field").hidden = managed;
  $("forget-token").hidden = !store.token;
  $("token").value = store.token; $("branch").value = branch || store.branch;
  $("settings-dialog").returnValue = "";
  $("settings-dialog").showModal();
}
$("settings-dialog").addEventListener("close", async () => {
  const v = $("settings-dialog").returnValue;
  if (v === "forget") { store.token = ""; setStatus("Token removed from this browser"); }
  if (v !== "ok") return;
  const branchChanged = ($("branch").value.trim() || BUILD.branch) !== branch;
  const hadToken = !!store.token;
  if (!$("token-field").hidden) store.token = $("token").value.trim();
  store.branch = $("branch").value.trim() || BUILD.branch;
  if (branchChanged || (snapshot && !hadToken && store.token)) location.reload(); else refreshDirty();
});

const TEMPLATES = {
  note: (t, { imports = [], draft = false } = {}) => {
    const prelude = new Set(['#import "/lib/note.typ": note', '#import "/lib/links.typ": n', ...imports]);
    return [...prelude].join("\n") + `\n\n#show: note.with(\n  title: [${t}],\n  summary: "",\n  status: "seedling",\n  tags: (),\n${draft ? "  draft: true,\n" : ""})\n\n`;
  },
  post: (t, date) => `#import "/lib/post.typ": post\n#import "/lib/links.typ": n\n#import "/lib/figures.typ": diagram-frame\n\n#show: post.with(\n  title: [${t}],\n  date: "${date}",\n  summary: "",\n  tags: (),\n)\n\n`,
  album: (t, date) => `#import "/lib/album.typ": album, shot, pair, gallery\n\n#show: album.with(\n  title: [${t}],\n  date: "${date}",\n  draft: true,\n)\n\n`,
  page: (t) => `#import "/lib/page.typ": page\n\n#show: page.with(title: [${t}])\n\n`,
};
function slugify(title) {
  return title.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
$("new").addEventListener("click", () => { $("new-title").value = ""; $("new-slug").value = ""; $("new-dialog").returnValue = ""; $("new-dialog").showModal(); });
$("new-cancel").addEventListener("click", () => $("new-dialog").close("cancel"));
$("new-title").addEventListener("input", () => {
  $("new-slug").value = slugify($("new-title").value);
});
$("new-dialog").addEventListener("close", async () => {
  if ($("new-dialog").returnValue !== "ok") return;
  const kind = $("new-kind").value, slug = $("new-slug").value, title = $("new-title").value.replace(/[\[\]]/g, "");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) { setStatus("Slug must be lowercase letters, digits and dashes", "error"); return; }
  const today = new Date().toISOString().slice(0, 10);
  const path = kind === "post" ? `content/posts/${slug}.typ`
    : kind === "note" ? `content/garden/${slug}.typ`
    : kind === "album" ? `content/photos/${slug}.typ`
    : `content/pages/${slug}.typ`;
  if (files.has(path)) { open(path); return; }
  files.set(path, { sha: null, text: "", saved: "", loaded: true });
  rememberDraft(path, (kind === "post" || kind === "album") ? TEMPLATES[kind](title, today) : TEMPLATES[kind](title));
  await open(path);
  if (current !== path) return;
  if (kind === "album") {
    setEditorMode("photos");
  } else {
    view.dispatch({ selection: { anchor: view.state.doc.length } }); view.focus();
  }
});

const deleteDialog = $("delete-dialog");
let pendingDelete = null;
function openDeleteDialog() {
  if (savingPaths.size || !isDeletable(current)) return;
  const path = current, f = files.get(path);
  if (!f) return;
  const localOnly = f.sha === null;
  if (!localOnly && snapshot) {
    setStatus("Editing the built-in copy. Open the live site with a GitHub token to delete files.", "dirty");
    return;
  }
  if (!localOnly && !hasAuth()) { openSettings(); return; }
  pendingDelete = path;
  const title = noteName(path);
  $("delete-summary").textContent = localOnly
    ? `Discard unsaved draft “${title}” (${path})?`
    : `Delete “${title}” (${path}) from branch ${branch} on GitHub?`;
  $("confirm-delete").textContent = localOnly ? "Discard draft" : "Delete";
  const slug = slugOf(path);
  const refs = slug ? backlinksTo(pageSources(), path, slug).map(({ path: p }) => ({ path: p, title: noteName(p) })) : [];
  refs.sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
  $("delete-warning").hidden = refs.length === 0;
  $("delete-backlinks").replaceChildren(...refs.map(({ path: refPath, title: refTitle }) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.textContent = refTitle; btn.title = refPath;
    btn.onclick = async () => {
      pendingDelete = null;
      deleteDialog.close("cancel");
      await open(refPath);
      if (current !== refPath) return;
      const [hit] = backlinksTo([[refPath, view.state.doc.toString()]], null, slug);
      if (hit) view.dispatch({ selection: { anchor: hit.from }, scrollIntoView: true });
      view.focus();
    };
    return btn;
  }));
  deleteDialog.returnValue = "";
  deleteDialog.showModal();
}

async function removeDeletedFile(path) {
  rememberDraft(path, undefined);
  files.delete(path);
  openFiles.delete(path);
  changedSources.delete(path);
  otherPages.delete(path);
  for (const entry of files.values()) if (entry.linkedFrom?.path === path) delete entry.linkedFrom;
  try { lsp?.workspace?.closeFile(LSP_ROOT + path); } catch {}
  const fallbackIndex = isBlogPost(path) ? "content/posts/index.typ"
    : isGardenNote(path) ? "content/garden/index.typ"
    : isPhotoAlbum(path) ? "content/photos/index.typ"
    : isArchivedNote(path) ? "content/notes/index.typ"
    : "content/index.typ";
  const next = [...openFiles].pop()
    ?? (files.has(fallbackIndex) ? fallbackIndex : null)
    ?? [...files.keys()].filter(isPage).sort()[0];
  current = null;
  if (pageMain === path) pageMain = null;
  if (next) {
    await open(next);
  } else {
    renderOpenFiles();
    refreshDirty();
  }
}

$("delete").addEventListener("click", openDeleteDialog);
deleteDialog.addEventListener("close", async () => {
  const path = pendingDelete;
  pendingDelete = null;
  if (deleteDialog.returnValue !== "delete" || !path || current !== path || savingPaths.size) return;
  const f = files.get(path);
  if (!f) return;
  const name = path.split("/").pop();
  if (f.sha === null) {
    await removeDeletedFile(path);
    setStatus("Discarded draft " + name);
    return;
  }
  savingPaths.add(path);
  refreshDirty();
  setStatus("Deleting…", "busy");
  let message, kind = "";
  try {
    await loadFile(path);
    const base = draftBases.get(path)?.sha ?? f.sha;
    if (!base) throw new Error("missing GitHub blob SHA for " + path);
    const commit = await deleteOne(path, base);
    savingPaths.clear();
    await removeDeletedFile(path);
    message = "Deleted " + name + " · commit " + commit.slice(0, 7);
    if (EMBED) toHost({ type: "committed", sha: commit });
  } catch (e) {
    savingPaths.clear();
    refreshDirty();
    message = "Couldn’t delete " + path + ": " + e.message;
    kind = "error";
  }
  setStatus(message, kind);
});

// An extraction moves Typst source verbatim. Inspect the actual syntax tree so
// imports in comments and draft settings inside titles cannot affect the move.
const splitParser = typst().language.parser;
let extraction = null;

function updateExtractButton(state) {
  const { ranges, main } = state.selection;
  $("split-note").disabled = !isGardenNote(current) || ranges.length !== 1 || main.empty;
}

function importsNoteLink(node, source) {
  const path = node.getChild("Str");
  if (node.name !== "ModuleImport" || !path || source(path) !== '"/lib/links.typ"') return false;
  const named = node.getChild("ImportItems")?.getChildren("ImportItemPath") ?? [];
  return !!node.getChild("Star") || named.some(item => source(item) === "n");
}

const linkImport = '#import "/lib/links.typ": n\n';
const noteCompletion = wikiLinks({
  notes: () => [...files.keys()].filter(isNote).map(path => ({ slug: slugOf(path), title: noteName(path) })),
  literalMarkup,
  importChange(state, pos = state.selection.main.head) {
    const source = node => state.sliceDoc(node.from, node.to);
    for (let node = splitParser.parse(state.doc.toString()).topNode.firstChild; node && node.to <= pos; node = node.nextSibling)
      if (importsNoteLink(node, source)) return null;
    return { from: 0, insert: linkImport };
  },
  createNote(title) {
    const slug = slugify(title), path = "content/garden/" + slug + ".typ";
    if (!slug || slug === "index" || [...pageSources()].some(([p, text]) => slugOf(p) === slug || labelsDefined(text).has(slug))) {
      setStatus("That title needs a different slug. Use New page to choose one.", "error");
      return null;
    }
    files.set(path, { sha: null, text: "", saved: "", loaded: true });
    if (!rememberDraft(path, TEMPLATES.note(literalMarkup(title), { draft: true }))) {
      rememberDraft(path, undefined);
      files.delete(path);
      setStatus("This browser couldn’t store the new note.", "error");
      return null;
    }
    files.get(path).linkedFrom = { path: current, pos: view.state.selection.main.head };
    openFiles.add(path);
    renderOpenFiles();
    return { slug, title };
  },
});

function passageContext(doc, start, end, templateName = "note.with") {
  const tree = splitParser.parse(doc.toString());
  const source = node => doc.sliceString(node.from, node.to);
  // Both boundaries must belong to the same markup container. Use each
  // boundary's inner side so selecting exactly the text of a list item works.
  const containers = (pos, side) => {
    const result = [];
    for (let n = tree.resolve(pos, side); n; n = n.parent) {
      if (["Typst", "Markup"].includes(n.name)) result.push(n);
      if (!["Text", "Space"].includes(n.name) && (side > 0 ? n.from : n.to) !== pos) break;
    }
    return result;
  };
  const left = containers(start, 1), right = containers(end, -1);
  if (!left.some(a => right.some(b => a.from === b.from && a.to === b.to && a.name === b.name)) ||
      tree.resolve(start, -1).name === "Hash" || tree.resolve(end, -1).name === "Hash") return null;

  const imports = [];
  let hasLink = false, template = null, bibliography = "";
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    if (node.name === "FuncCall" && node.firstChild?.name === "Ident" && source(node.firstChild) === "bibliography" &&
        (node.to <= start || node.from >= end)) bibliography = "#" + source(node);
    if (node.to > start) continue;
    if (node.name === "ModuleImport" && node.getChild("Str")) {
      imports.push("#" + source(node));
      if (importsNoteLink(node, source)) hasLink = true;
    }
    if (node.name === "ShowRule") {
      const call = node.getChild("FuncCall"), func = call?.getChild("FieldAccess");
      if (func && source(func) === templateName) template = call.getChild("Args");
    }
  }
  if (!template) return null;
  const draftArg = template.getChildren("Named").find(n => source(n.getChild("Ident")) === "draft");
  // A computed or spread draft setting may resolve to true.
  const draft = !!template.getChild("Spread") || (!!draftArg && source(draftArg.lastChild) !== "false");
  let cites = false;
  if (bibliography) tree.iterate({ from: start, to: end, enter(n) {
    if (n.name === "Ref" || (n.name === "FuncCall" && source(n.node.firstChild) === "cite")) cites = true;
  } });
  return { imports, hasLink, draft, bibliography: cites ? bibliography : "" };
}

function literalMarkup(title) {
  return /^[\p{L}\p{N} ,().?!:-]+$/u.test(title) ? title : "#text(" + JSON.stringify(title) + ")";
}

let linkSelection;
installQuickSwitcher({
  trigger: $("insert-note"), label: "Link to a note", shortcut: "k",
  entries: () => fileEntries().filter(entry => isNote(entry.path)),
  onShow() {
    const { doc, selection } = view.state;
    const { from, to } = selection.main;
    const context = selection.ranges.length === 1 && passageContext(doc, from, to, isArchivedNote(current) ? "page.with" : "note.with");
    if (!context) {
      setStatus("Place the cursor in the note body or select the words to link.", "error");
      view.focus();
      return false;
    }
    linkSelection = { path: current, doc, from, to, hasLink: context.hasLink };
  },
  choose(path) {
    const { doc, from, to, hasLink } = linkSelection;
    if (linkSelection.path !== current || view.state.doc !== doc) {
      setStatus("The note changed. Select the link location again.", "error");
      return;
    }
    const body = doc.sliceString(from, to) || literalMarkup(noteName(path));
    const link = "#n(<" + slugOf(path) + ">)[" + body + "]";
    const prefix = hasLink ? "" : linkImport;
    const changes = prefix ? [{ from: 0, insert: prefix }] : [];
    changes.push({ from, to, insert: link });
    view.dispatch({ changes, selection: { anchor: prefix.length + from + link.length }, userEvent: "input.link" });
    view.focus();
  },
});

$("split-note").addEventListener("click", () => {
  const { doc, selection } = view.state, { from, to } = selection.main;
  if (!isGardenNote(current) || selection.ranges.length !== 1 || from === to) return;
  const passage = doc.sliceString(from, to);
  const body = passage.trim();
  const start = from + passage.length - passage.trimStart().length;
  const end = start + body.length;
  const context = body && passageContext(doc, start, end);
  if (!context) {
    setStatus("Select prose or a complete Typst expression in the body of this note.", "error");
    view.focus();
    return;
  }
  extraction = { path: current, doc, passage, start, end, context };
  $("split-excerpt").textContent = body;
  const heading = /^=+\s+(.+)$/m.exec(body.split("\n")[0]);
  $("split-title").value = heading ? heading[1] : "";
  $("split-title").setCustomValidity("");
  $("split-slug").value = slugify($("split-title").value);
  $("split-slug").setCustomValidity("");
  $("split-dialog").returnValue = "";
  $("split-dialog").showModal();
  $("split-title").focus();
  $("split-title").select();
});

$("split-title").addEventListener("input", () => {
  $("split-title").setCustomValidity("");
  $("split-slug").value = slugify($("split-title").value);
  $("split-slug").setCustomValidity("");
});
$("split-slug").addEventListener("input", () => $("split-slug").setCustomValidity(""));
$("split-cancel").addEventListener("click", () => $("split-dialog").close("cancel"));
$("split-dialog").querySelector("form").addEventListener("submit", e => {
  if (e.submitter?.value !== "ok") return;
  const slug = $("split-slug").value;
  const exists = slug === "index" || [...pageSources()].some(([path, text]) => slugOf(path) === slug || labelsDefined(text).has(slug));
  if (exists) $("split-slug").setCustomValidity("That slug already belongs to a page or label. Choose another.");
  if (!$("split-title").value.trim()) $("split-title").setCustomValidity("Give the new note a title.");
  if (!e.target.reportValidity()) e.preventDefault();
});
$("split-dialog").addEventListener("close", async () => {
  if ($("split-dialog").open) return; // A previous close event can arrive after reopening.
  const picked = extraction;
  extraction = null;
  if (!picked || $("split-dialog").returnValue !== "ok") { view.focus(); return; }
  if (current !== picked.path || view.state.doc !== picked.doc) {
    setStatus("The source changed. Select the passage again.", "error");
    return;
  }
  const slug = $("split-slug").value, title = $("split-title").value.trim();
  const path = "content/garden/" + slug + ".typ";
  if (files.has(path)) { setStatus("A note already uses this slug.", "error"); return; }
  // Treat the title as literal text, including Typst punctuation.
  const markup = literalMarkup(title);
  const { passage, start, end, context } = picked;
  const prelude = TEMPLATES.note(markup, context);
  files.set(path, { sha: null, text: "", saved: "", loaded: true });
  const note = prelude + passage + (passage.endsWith("\n") ? "" : "\n");
  const stored = rememberDraft(path, note + (context.bibliography ? "\n" + context.bibliography + "\n" : ""));
  if (!stored) {
    // A shorter parent might fit in storage even when the child didn't.
    // Keep the passage where it is until its new home can be recovered.
    rememberDraft(path, undefined);
    files.delete(path);
    setStatus("This browser couldn’t store the new note. The passage is still in the original.", "error");
    view.focus();
    return;
  }
  const link = "#n(<" + slug + ">)[" + markup + "]";
  const prefix = context.hasLink ? "" : linkImport;
  const changes = prefix ? [{ from: 0, insert: prefix }] : [];
  changes.push({ from: start, to: end, insert: link });
  const pos = prefix.length + start;
  view.dispatch({ changes, selection: { anchor: pos, head: pos + link.length }, userEvent: "input.extract" });
  files.get(path).linkedFrom = { path: picked.path, pos };
  await open(path);
  if (current === path) {
    view.dispatch({ selection: { anchor: prelude.length + passage.length }, scrollIntoView: true });
    view.focus();
  }
});

// ---- panel -------------------------------------------------------------------
const PANEL_KEY = "edit.panelWidth";
function setPanel(open) {
  if (EMBED) { if (!open) toHost({ type: "close" }); return; }
  document.body.classList.toggle("closed", !open);
  if (open && view) requestAnimationFrame(() => view.focus());
}
$("close").addEventListener("click", () => setPanel(false));
$("reopen").addEventListener("click", () => setPanel(true));
document.addEventListener("keydown", e => {
  if (e.defaultPrevented) return;
  if (e.key === "Escape" && !document.querySelector("dialog[open]") && !document.querySelector(".cm-tooltip-autocomplete, .cm-search")) setPanel(false);
  if ((e.key === "e" || e.key === "E") && (e.metaKey || e.ctrlKey) && e.shiftKey) { e.preventDefault(); setPanel(document.body.classList.contains("closed")); }
});
try { const w = localStorage.getItem(PANEL_KEY); if (w) document.documentElement.style.setProperty("--panel-w", w); } catch {}
{
  const handle = $("resizer");
  const widthAt = x => Math.round(Math.min(Math.max(window.innerWidth - x, 340), window.innerWidth - 240)) + "px";
  const apply = w => { document.documentElement.style.setProperty("--panel-w", w); try { localStorage.setItem(PANEL_KEY, w); } catch {} };
  handle.addEventListener("pointerdown", e => {
    handle.setPointerCapture(e.pointerId); document.body.classList.add("resizing");
    const move = ev => apply(widthAt(ev.clientX));
    const up = () => { document.body.classList.remove("resizing"); handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); };
    handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up);
  });
  handle.addEventListener("keydown", e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const w = $("panel").getBoundingClientRect().width + (e.key === "ArrowLeft" ? 40 : -40);
    apply(widthAt(window.innerWidth - w)); e.preventDefault();
  });
}

// ---- start -------------------------------------------------------------------
$("settings").addEventListener("click", openSettings);
ui.save.addEventListener("click", save);
installQuickSwitcher({
  trigger: $("quick-open"), entries: fileEntries,
  choose: async path => { await open(path); if (current === path) view.focus(); },
});
window.addEventListener("hashchange", () => {
  if (history.state?.browseUrl) return;
  const p = hashPath();
  if (p && (p !== current || browsingUrl !== null)) open(p, { fromHistory: true });
});
if (!EMBED) window.addEventListener("popstate", e => {
  if (e.state?.browseUrl) { browsePage(e.state.browseUrl, "", { fromHistory: true }); return; }
  const p = e.state?.path || hashPath();
  if (p && (p !== current || browsingUrl !== null)) open(p, { fromHistory: true });
});
window.addEventListener("beforeunload", e => { if (drafts.size || stagedMedia.size) e.preventDefault(); });
if (EMBED) window.addEventListener("message", e => {
  if (e.source !== window.parent || e.origin !== location.origin) return;
  const d = e.data || {};
  if (d.type === "open-source" && d.path) openReference(d.path, d.anchor || "", { fromHistory: !!d.fromHistory });
  else if (d.type === "open-url" && d.url) openUrl(d.url, { anchor: d.anchor || "", fromHistory: !!d.fromHistory });
  else if (d.type === "focus-photo" && d.file) focusPhoto(d.file);
});

// ---- Photos storyboard, upload, drop, paste & hover preview ------------------
function setEditorMode(mode) {
  if (mode === "photos" && !canHavePhotos(current)) mode = "source";
  editorMode = mode;
  renderPhotoTools();
  if (mode === "photos") photoPanel?.render();
  else view?.focus();
}
function renderPhotoCount() {
  const countEl = $("photo-count");
  if (!countEl) return;
  if (!canHavePhotos(current) || !view) { countEl.textContent = ""; return; }
  const n = photoPanel ? photoPanel.getCount() : parsePhotoDocument(view.state.doc.toString(), isPhotoAlbum(current)).items.length;
  countEl.textContent = n ? String(n) : "";
}
function renderPhotoTools() {
  const show = canHavePhotos(current);
  $("photo-tools").hidden = !show;
  const inPhotos = show && editorMode === "photos";
  $("editor").hidden = inPhotos;
  $("photo-panel").hidden = !inPhotos;
  $("mode-source").setAttribute("aria-selected", String(!inPhotos));
  $("mode-photos").setAttribute("aria-selected", String(inPhotos));
  renderPhotoCount();
  if (inPhotos) photoPanel?.render();
}
function jumpToPhotoSource(file) {
  setEditorMode("source");
  const text = view.state.doc.toString();
  const refs = scanPhotoRefs(text);
  const hit = refs.find(r => r.file === file);
  if (hit) {
    view.dispatch({ selection: { anchor: hit.from, head: hit.to }, scrollIntoView: true });
    view.focus();
  }
}
function focusPhoto(file) {
  if (!canHavePhotos(current)) return;
  if (editorMode === "photos") {
    photoPanel?.focusPhotoCard(file);
  } else {
    jumpToPhotoSource(file);
  }
}
function applyTextChange(nextText, { reRenderPanel = false } = {}) {
  const doc = view.state.doc.toString();
  if (nextText === doc) return;
  view.dispatch({ changes: { from: 0, to: doc.length, insert: nextText }, userEvent: "input.photo" });
  if (reRenderPanel && editorMode === "photos") photoPanel?.render();
}
async function handlePhotoFiles(fileList) {
  if (!canHavePhotos(current)) {
    setStatus("Open a blog post, garden note, or photo album to add photos.", "error");
    return;
  }
  const images = [...fileList].filter(f => f && f.type.startsWith("image/"));
  if (!images.length) return;
  const slug = slugOf(current);
  const isAlbum = isPhotoAlbum(current);
  const manifest = getPhotoManifest(slug);
  const existingNames = new Set(manifest.photos.map(p => p.file));
  for (const k of stagedMedia.keys()) {
    const pfx = `assets/photos/${slug}/`;
    if (k.startsWith(pfx) && !stagedMedia.get(k)?.remove) existingNames.add(k.slice(pfx.length));
  }
  const processed = [];
  const startCount = manifest.photos.length;
  for (let i = 0; i < images.length; i++) {
    setStatus(`Resizing photo ${i + 1}/${images.length}…`, "busy");
    try {
      const p = await processPhotoFile(images[i], existingNames, {
        prefix: isAlbum && images.length > 1 ? `${String(startCount + i + 1).padStart(2, "0")}-` : "",
      });
      processed.push(p);
    } catch (e) {
      setStatus(`Couldn’t process ${images[i].name}: ${e.message}`, "error");
    }
  }
  if (!processed.length) return;
  processed.sort((a, b) => (a.taken || "9999").localeCompare(b.taken || "9999") || a.file.localeCompare(b.file));

  const newEntries = [];
  for (const p of processed) {
    const fullPath = `assets/photos/${slug}/${p.file}`;
    const fullPub = `/${fullPath}`;
    stagedMedia.set(fullPath, { path: fullPath, blob: p.fullBlob, base64: p.fullBase64, blobUrl: p.fullUrl, pubUrl: fullPub, mime: p.mime });
    sessionBlobUrls.set(fullPub, p.fullUrl);
    await saveStagedMedia(branch, fullPath, { blob: p.fullBlob, pubUrl: fullPub, mime: p.mime });

    if (p.thumb && p.thumbBlob) {
      const thumbPath = `assets/photos/${slug}/${p.thumb}`;
      const thumbPub = `/${thumbPath}`;
      stagedMedia.set(thumbPath, { path: thumbPath, blob: p.thumbBlob, base64: p.thumbBase64, blobUrl: p.thumbUrl, pubUrl: thumbPub, mime: p.thumbBlob.type });
      sessionBlobUrls.set(thumbPub, p.thumbUrl);
      await saveStagedMedia(branch, thumbPath, { blob: p.thumbBlob, pubUrl: thumbPub, mime: p.thumbBlob.type });
    }

    const entry = { file: p.file, w: p.w, h: p.h };
    if (p.thumb) entry.thumb = p.thumb;
    if (p.taken) entry.taken = p.taken;
    if (p.camera) entry.camera = p.camera;
    if (p.lens) entry.lens = p.lens;
    if (p.exposure) entry.exposure = p.exposure;
    if (p.caption) entry.caption = p.caption;
    manifest.photos.push(entry);
    newEntries.push(entry);
  }
  setPhotoManifest(slug, manifest);

  const src = view.state.doc.toString();
  const imp = ensurePhotosImport(src, isAlbum);
  const snippet = insertPhotosSnippet(newEntries, isAlbum);
  if (editorMode === "photos" || isAlbum) {
    const prefix = imp.insert ? src.slice(0, imp.from) + imp.insert + src.slice(imp.from) : src;
    const sep = prefix.endsWith("\n\n") ? "" : prefix.endsWith("\n") ? "\n" : "\n\n";
    applyTextChange(prefix + sep + snippet, { reRenderPanel: true });
  } else {
    const { from, to } = view.state.selection.main;
    const changes = imp.insert ? [{ from: imp.from, insert: imp.insert }] : [];
    changes.push({ from, to, insert: snippet });
    view.dispatch({ changes, userEvent: "input.photo" });
  }
  refreshDirty();
  scheduleCompile(0);
  setStatus(`Added ${newEntries.length} photo${newEntries.length === 1 ? "" : "s"} (unsaved)`, "dirty");
}

function initPhotoUI() {
  photoPanel = createPhotoPanel($("photo-panel"), {
    getSource: () => view.state.doc.toString(),
    isAlbum: () => isPhotoAlbum(current),
    getManifestPhotos: () => getPhotoManifest(slugOf(current)).photos,
    getThumbUrl: file => previewUrlForPhoto(slugOf(current), file, true),
    updateSource: applyTextChange,
    onJumpToSource: jumpToPhotoSource,
    onPickPhotos: () => $("photo-picker").click(),
    onInsertExisting(meta) {
      const isAlbum = isPhotoAlbum(current);
      const src = view.state.doc.toString();
      const imp = ensurePhotosImport(src, isAlbum);
      const prefix = imp.insert ? src.slice(0, imp.from) + imp.insert + src.slice(imp.from) : src;
      const sep = prefix.endsWith("\n\n") ? "" : prefix.endsWith("\n") ? "\n" : "\n\n";
      applyTextChange(prefix + sep + insertPhotosSnippet([meta], isAlbum), { reRenderPanel: true });
    },
    async onDeletePhotoFile(file) {
      const slug = slugOf(current);
      const manifest = getPhotoManifest(slug);
      const entry = manifest.photos.find(p => p.file === file);
      if (!entry) return;
      manifest.photos = manifest.photos.filter(p => p.file !== file);
      setPhotoManifest(slug, manifest);
      for (const name of [entry.file, entry.thumb].filter(Boolean)) {
        const repoPath = `assets/photos/${slug}/${name}`;
        const pubUrl = `/${repoPath}`;
        if (stagedMedia.get(repoPath)?.blob) {
          // Brand-new unsaved photo: drop it locally without touching GitHub.
          stagedMedia.delete(repoPath);
          await deleteStagedMedia(branch, repoPath);
        } else {
          // Already on GitHub (or possibly on GitHub): queue tree deletion.
          stagedMedia.set(repoPath, { path: repoPath, pubUrl, remove: true });
          await saveStagedMedia(branch, repoPath, { pubUrl, remove: true });
        }
        sessionBlobUrls.delete(pubUrl);
      }
      photoPanel?.render();
      refreshDirty();
    },
  });

  $("mode-source").addEventListener("click", () => setEditorMode("source"));
  $("mode-photos").addEventListener("click", () => setEditorMode("photos"));
  $("add-photos").addEventListener("click", () => $("photo-picker").click());
  $("photo-picker").addEventListener("change", e => {
    const picked = e.target.files;
    if (picked?.length) handlePhotoFiles(picked);
    e.target.value = "";
  });

  // Panel-wide file drag & drop (ignores internal card drags).
  const panel = $("panel");
  const overlay = $("drop-overlay");
  let dragDepth = 0;
  const isFileDrag = e => [...(e.dataTransfer?.types || [])].includes("Files") && ![...(e.dataTransfer?.types || [])].includes("text/x-lucien-photo-idx");
  panel.addEventListener("dragenter", e => {
    if (!isFileDrag(e) || !canHavePhotos(current)) return;
    e.preventDefault();
    dragDepth++;
    overlay.hidden = false;
  });
  panel.addEventListener("dragover", e => {
    if (!isFileDrag(e) || !canHavePhotos(current)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });
  panel.addEventListener("dragleave", e => {
    if (!isFileDrag(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) overlay.hidden = true;
  });
  panel.addEventListener("drop", e => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth = 0;
    overlay.hidden = true;
    if (e.dataTransfer?.files?.length) handlePhotoFiles(e.dataTransfer.files);
  });

  // Paste image files directly into the editor.
  panel.addEventListener("paste", e => {
    const imgs = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith("image/"));
    if (!imgs.length || !canHavePhotos(current)) return;
    e.preventDefault();
    handlePhotoFiles(imgs);
  });

  // Hover preview over inline .cm-photo-ref chips in Source mode.
  let hoverBox = null;
  $("editor").addEventListener("mouseover", e => {
    const chip = e.target.closest(".cm-photo-ref");
    if (!chip) return;
    const file = chip.dataset.photoFile;
    const slug = slugOf(current);
    const url = previewUrlForPhoto(slug, file, true);
    if (!url) return;
    if (!hoverBox) {
      hoverBox = document.createElement("div");
      hoverBox.className = "photo-hover-preview";
      document.body.append(hoverBox);
    }
    const img = document.createElement("img");
    img.src = url; img.alt = file;
    const cap = document.createElement("span");
    cap.textContent = file;
    hoverBox.replaceChildren(img, cap);
    const rect = chip.getBoundingClientRect();
    hoverBox.style.left = Math.min(rect.left, window.innerWidth - 252) + "px";
    hoverBox.style.top = (rect.top > 220 ? rect.top - 205 : rect.bottom + 8) + "px";
    hoverBox.hidden = false;
  });
  $("editor").addEventListener("mouseout", e => {
    if (hoverBox && e.target.closest(".cm-photo-ref") && !e.relatedTarget?.closest?.(".cm-photo-ref")) {
      hoverBox.hidden = true;
    }
  });
}

(async () => {
  view = new EditorView({ parent: $("editor"), state: EditorState.create({ doc: "", extensions: [basicSetup, editorTheme] }) });
  // Download and start the compiler while the sources load.
  const compilerReady = startCompiler().then(() => true, e => {
    step(""); console.error("[edit] compiler failed to start", e);
    const insecureHttp = location.protocol === "http:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    let hint = "";
    if (backendName() === "none") {
      hint = insecureHttp
        ? " (live preview requires HTTPS for SharedArrayBuffer, or Chrome/Edge with JSPI / localhost)"
        : " (this browser lacks the features it needs; try a recent Chrome, Edge or Firefox)";
    }
    compilerError = "Typst compiler failed to start: " + e.message + hint;
    setStatus(compilerError, "error");
    return false;
  });
  const [buildMeta, proxyAuth] = await Promise.all([
    fetch(new URL("./build.json", import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null),
    detectServerAuth(),
  ]);
  if (buildMeta) BUILD = { ...BUILD, ...buildMeta };
  serverAuth = proxyAuth;
  branch = store.branch;
  readDrafts();
  initPhotoUI();
  for (const row of await loadStagedBranch(branch)) {
    if (row.remove) {
      stagedMedia.set(row.path, { path: row.path, pubUrl: row.pubUrl, remove: true });
    } else if (row.blob) {
      const blobUrl = URL.createObjectURL(row.blob);
      stagedMedia.set(row.path, { path: row.path, blob: row.blob, blobUrl, pubUrl: row.pubUrl, mime: row.mime });
      sessionBlobUrls.set(row.pubUrl, blobUrl);
    }
  }
  const wanted = hashPath();
  let fallbackReason = "";
  try {
    if (!stage) setStatus("Reading the repository…", "busy");
    await loadTree();
    if (branch === BUILD.branch) {
      try {
        if (wanted && !files.has(wanted)) {
          if (await loadSnapshot(wanted)) fallbackReason = "page is only in this build";
        } else {
          const built = await fetchSnapshot();
          const missingTemplate = Object.keys(built.files).some(p => p.startsWith("lib/") && !files.has(p));
          if (missingTemplate) {
            await loadSnapshot();
            fallbackReason = "templates are only in this build";
          }
        }
      } catch (e) { console.warn("[edit] couldn't check the built-in copy:", e); }
    }
    // Templates and data are small and needed by every page; load them up front.
    if (!snapshot) {
      await Promise.all([...files.keys()].filter(p => p.startsWith("lib/") || p.startsWith("data/")).map(loadFile));
    }
  } catch (e) {
    files.clear();
    fallbackReason = "GitHub: " + e.message;
    console.warn("[edit] can't use GitHub, using the built-in copy:", e);
    try { await loadSnapshot(); }
    catch {
      setStatus(e.status === 404 || e.status === 401 ? "Can't read the repository: add a GitHub token (⚙)" : "Can't reach GitHub: " + e.message, "error");
      if (e.status === 404 || e.status === 401) openSettings();
      return;
    }
  }
  for (const path of drafts.keys()) {
    if (!files.has(path) && isPage(path)) files.set(path, { sha: null, loaded: true, saved: "", text: "" });
    if (files.has(path)) openFiles.add(path);
  }
  const pages = [...files.keys()].filter(isPage).sort();
  const first = files.has(wanted) && TEXT_EXT.test(wanted) ? wanted : pages.find(isGardenNote) ?? pages[0];
  if (!first) { step(""); setStatus(`No pages to edit on branch "${branch}" (change it under ⚙)`, "error"); return; }
  await open(first, { fromHistory: true });
  $("quick-open").disabled = false; $("new").disabled = false;
  if (wanted && wanted !== first) console.warn(`[edit] ${wanted} isn't on branch ${branch}; opened ${first}`);
  await loadLabelIndex();
  renderBacklinks();
  if (!(await compilerReady)) return;
  for (const path of files.keys()) if (files.get(path).loaded) await pushToCompiler(path);
  ready = true;
  scheduleCompile(0);
  // The language server is extra: start it once the preview is on its way.
  setTimeout(() => startLanguageServer().catch(e => console.warn("[edit] tinymist:", e)), 500);
  if (snapshot) setTimeout(() => {
    if (!ui.status.classList.contains("error"))
      setStatus(`Built-in copy from ${snapshot.built} (${fallbackReason}) · edits stay in this browser`);
  }, 1500);
})();
