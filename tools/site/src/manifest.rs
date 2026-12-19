//! build/manifest.json: every page to build (slug, section, source path,
//! output path, URL, git dates), the drafts left out, and the assets.
//! site.typ reads it to make one document per page.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::LazyLock;

use anyhow::{bail, Result};
use regex::Regex;
use serde_json::{json, Value};

use crate::util;

static TEMPLATE_CALL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A#show:\s*(?:post|note|page|album)\.with\(").unwrap());
static DRAFT_ARG: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"draft\s*:\s*true").unwrap());
static LABEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"<([A-Za-z_][\w:.-]*)>").unwrap());

pub struct Page {
    pub slug: String,
    pub section: &'static str,
    pub path: String,
    pub out: String,
    pub url: String,
    pub created: String,
    pub updated: String,
    pub draft: bool,
}

pub struct BuildInfo {
    pub sha: String,
    pub short: String,
    pub branch: String,
    pub built: String,
}

pub struct Manifest {
    pub pages: Vec<Page>,
    /// Slugs of the drafts left out of this build, and the labels they define
    /// (equations, figures, sections), so links into them can be dropped too.
    pub hidden: Vec<String>,
    pub assets: Vec<(String, String)>,
    /// Photo files under assets/photos/ (and draft-assets/photos/ in --drafts),
    /// copied directly into dist/ by Rust instead of being read by Typst.
    pub photo_assets: Vec<(PathBuf, String)>,
    /// Photo metadata manifests from data/photos/<slug>.json, keyed by slug.
    pub photos: serde_json::Map<String, Value>,
    pub build: BuildInfo,
}

fn word(c: char) -> bool {
    c.is_alphanumeric() || c == '_'
}

/// True if the file's `#show: post/note/page.with(...)` call says `draft: true`.
///
/// Not a Typst parser, but it knows enough Typst to read that call: comments
/// and raw text before it are skipped, and in its arguments only `draft:` at
/// the top level counts, not one in a string, a comment, `[content]`, math or
/// a nested group. The templates also check at compile time and stop the
/// public build if a draft slipped through, so a miss here fails loudly
/// instead of leaking.
pub fn is_draft(text: &str) -> bool {
    let Some(start) = template_call(text) else { return false };
    let mut args = Vec::new();
    group_end(text.as_bytes(), start, Mode::Code, b')', Some(&mut args));
    let args = String::from_utf8_lossy(&args);
    DRAFT_ARG.find_iter(&args).any(|d| {
        let before = args[..d.start()].chars().next_back();
        let after = args[d.end()..].chars().next();
        !before.is_some_and(|c| word(c) || c == '-') && !after.is_some_and(|c| word(c) || c == '-')
    })
}

/// Where the arguments of the first template call outside comments and raw
/// text start (just after its `(`).
fn template_call(text: &str) -> Option<usize> {
    let b = text.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if let Some(end) = skip(b, i, Mode::Markup) {
            i = end;
            continue;
        }
        if b[i] == b'#' {
            if let Some(m) = TEMPLATE_CALL.find(&text[i..]) {
                return Some(i + m.end());
            }
        }
        i += 1;
    }
    None
}

#[derive(Clone, Copy, PartialEq)]
enum Mode {
    Code,
    Markup,
    Math,
}

/// Index of the first `pat` in `b` at or after `from`.
fn find(b: &[u8], from: usize, pat: &[u8]) -> Option<usize> {
    b.get(from..)?.windows(pat.len()).position(|w| w == pat).map(|p| from + p)
}

/// If a comment, string, raw text or escape starts at `i`, the index just
/// past it. Delimiters are ASCII, so byte indices are always char boundaries.
fn skip(b: &[u8], i: usize, mode: Mode) -> Option<usize> {
    let rest = &b[i..];
    // In markup, the `//` of a URL like https://example.org isn't a comment.
    let url = mode == Mode::Markup && (b[..i].ends_with(b"http:") || b[..i].ends_with(b"https:"));
    if rest.starts_with(b"//") && !url {
        return Some(find(b, i, b"\n").unwrap_or(b.len()));
    }
    if rest.starts_with(b"/*") {
        // Block comments nest.
        let (mut depth, mut j) = (0, i);
        while j < b.len() {
            if b[j..].starts_with(b"/*") {
                depth += 1;
                j += 2;
            } else if b[j..].starts_with(b"*/") {
                depth -= 1;
                j += 2;
                if depth == 0 {
                    return Some(j);
                }
            } else {
                j += 1;
            }
        }
        return Some(b.len());
    }
    match (rest[0], mode) {
        (b'\\', Mode::Markup | Mode::Math) => Some((i + 2).min(b.len())),
        (b'"', Mode::Code | Mode::Math) => {
            let mut j = i + 1;
            while j < b.len() && b[j] != b'"' {
                j += if b[j] == b'\\' { 2 } else { 1 };
            }
            Some((j + 1).min(b.len()))
        }
        (b'`', Mode::Code | Mode::Markup) => {
            // `x`, or ```lang ...``` closed by as many backticks as opened it.
            let n = rest.iter().take_while(|&&c| c == b'`').count();
            if n == 2 {
                return Some(i + 2);
            }
            Some(find(b, i + n, &rest[..n]).map_or(b.len(), |j| j + n))
        }
        _ => None,
    }
}

/// Scan from `i` in `mode` to the `close` byte that ends this group, and
/// return the index just past it (or the end of the text). Comments, strings,
/// raw text and nested groups are skipped: `[...]` as markup, `$...$` as math,
/// `(...)` and `{...}` as code; in markup and math, parentheses are just text.
/// With `out`, what is directly in this group is copied there, with a space
/// for each skipped part.
fn group_end(b: &[u8], mut i: usize, mode: Mode, close: u8, mut out: Option<&mut Vec<u8>>) -> usize {
    while i < b.len() {
        let end = if let Some(end) = skip(b, i, mode) {
            end
        } else if b[i] == close {
            return i + 1;
        } else {
            match (b[i], mode) {
                (b'[', Mode::Code | Mode::Markup) => group_end(b, i + 1, Mode::Markup, b']', None),
                (b'$', Mode::Code | Mode::Markup) => group_end(b, i + 1, Mode::Math, b'$', None),
                (b'(', Mode::Code) => group_end(b, i + 1, Mode::Code, b')', None),
                (b'{', Mode::Code) => group_end(b, i + 1, Mode::Code, b'}', None),
                (c, _) => {
                    if let Some(o) = out.as_deref_mut() {
                        o.push(c);
                    }
                    i += 1;
                    continue;
                }
            }
        };
        if let Some(o) = out.as_deref_mut() {
            o.push(b' ');
        }
        i = end;
    }
    b.len()
}

/// Labels a file defines: `<label>`, but not the `<label>` in `#link(<label>)`.
fn labels(text: &str) -> impl Iterator<Item = &str> {
    LABEL.captures_iter(text).filter_map(move |c| {
        let start = c.get(0).unwrap().start();
        match text[..start].chars().next_back() {
            Some(p) if p == '(' || word(p) => None,
            _ => Some(c.get(1).unwrap().as_str()),
        }
    })
}

fn git_output(root: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git").args(args).current_dir(root).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8(out.stdout).ok()?.trim().to_string();
    if s.is_empty() { None } else { Some(s) }
}

impl BuildInfo {
    fn collect(root: &Path, built: String) -> Self {
        let sha = std::env::var("GITHUB_SHA")
            .ok()
            .filter(|s| !s.is_empty())
            .or_else(|| git_output(root, &["rev-parse", "HEAD"]))
            .unwrap_or_default();
        let short = sha.chars().take(7).collect();
        let branch = ["DEPLOY_BRANCH", "GITHUB_HEAD_REF", "GITHUB_REF_NAME"]
            .into_iter()
            .find_map(|k| std::env::var(k).ok().filter(|s| !s.is_empty()))
            .or_else(|| git_output(root, &["rev-parse", "--abbrev-ref", "HEAD"]).filter(|s| s != "HEAD"))
            .unwrap_or_else(|| "main".into());
        Self { sha, short, branch, built }
    }
}

/// First and last commit dates (YYYY-MM-DD) of a file, if it is tracked.
fn git_dates(root: &Path, path: &Path) -> Option<(String, String)> {
    let out = Command::new("git")
        .args(["log", "--follow", "--format=%cs", "--"])
        .arg(util::rel(path, root))
        .current_dir(root)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8(out.stdout).ok()?;
    let dates: Vec<&str> = text.split_whitespace().collect();
    Some((dates.last()?.to_string(), dates.first()?.to_string()))
}

fn valid_slug(s: &str) -> bool {
    let mut cs = s.chars();
    cs.next().is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && cs.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Slug and URL base of a page under content/research/: index.typ is
/// /research/; a thesis is a folder, <thesis>/index.typ is /research/<thesis>/
/// (slug "<thesis>"), and a chapter <thesis>/<stem>.typ is
/// /research/<thesis>/<stem>/ (slug "<thesis>-<stem>"). See lib/thesis.typ.
fn research_place(rel: &Path) -> (String, String) {
    let stem = rel.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let parts: Vec<_> = rel.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    if parts.len() == 1 {
        return if stem == "index" {
            ("research".into(), "research".into())
        } else {
            (stem.clone(), format!("research/{stem}"))
        };
    }
    let thesis = &parts[0];
    if stem == "index" {
        (thesis.clone(), format!("research/{thesis}"))
    } else {
        (format!("{thesis}-{stem}"), format!("research/{thesis}/{stem}"))
    }
}

/// Slug and URL base (no slashes; empty for the home page) of a content file,
/// from its section and its path in that section's folder. content/index.typ
/// is the home page (slug "home"), and index.typ in posts/ and garden/ is the
/// blog's or the garden's front page (slug "blog", "garden"); their lists are
/// generated (lib/indexes.typ).
fn place(section: &str, rel: &Path) -> Result<(String, String)> {
    let stem = rel.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    Ok(match (section, stem.as_str()) {
        ("home", _) => ("home".into(), String::new()),
        ("posts", "index") => ("blog".into(), "blog".into()),
        ("garden", "index") => ("garden".into(), "garden".into()),
        ("photos", "index") => ("photos".into(), "photos".into()),
        ("notes", _) if rel == Path::new("index.typ") => ("notes".into(), "notes".into()),
        ("notes", _) => {
            let vault = rel.parent().and_then(Path::to_str).unwrap_or_default();
            if !valid_slug(vault) || !valid_slug(&stem) {
                bail!("expected content/notes/<vault>/<slug>.typ, got {}", rel.display());
            }
            (format!("notes-{vault}-{stem}"), format!("notes/{vault}/{stem}"))
        }
        ("posts", _) => (stem.clone(), format!("blog/{stem}")),
        ("garden", _) => (stem.clone(), format!("garden/{stem}")),
        ("photos", _) => (stem.clone(), format!("photos/{stem}")),
        ("pages", _) => (stem.clone(), stem),
        _ => research_place(rel),
    })
}

impl Manifest {
    pub fn collect(root: &Path, include_drafts: bool) -> Result<Self> {
        let content = root.join("content");
        let today = util::today();
        let mut pages = Vec::new();
        let mut hidden: Vec<String> = Vec::new();
        let mut draft_slugs: HashSet<String> = HashSet::new();
        let mut seen: HashMap<String, PathBuf> = HashMap::new();

        // The home page, then each section's files.
        let mut sources: Vec<(&'static str, PathBuf, PathBuf)> = Vec::new();
        if content.join("index.typ").is_file() {
            sources.push(("home", content.clone(), content.join("index.typ")));
        }
        for section in ["posts", "garden", "pages", "research", "notes", "photos"] {
            let dir = content.join(section);
            let files: Vec<PathBuf> = if matches!(section, "research" | "notes") {
                util::files(&dir)?
            } else {
                let mut v: Vec<PathBuf> = match fs::read_dir(&dir) {
                    Ok(rd) => rd.filter_map(|e| e.ok().map(|e| e.path())).filter(|p| p.is_file()).collect(),
                    Err(_) => Vec::new(),
                };
                v.sort();
                v
            };
            sources.extend(
                files
                    .into_iter()
                    .filter(|p| p.extension().is_some_and(|e| e == "typ"))
                    .map(|p| (section, dir.clone(), p)),
            );
        }
        for (section, dir, path) in sources {
            let (slug, base) = place(section, path.strip_prefix(&dir)?)?;
            if !valid_slug(&slug) {
                bail!("{}: slug '{slug}' must be lowercase letters, digits and dashes", path.display());
            }
            if let Some(other) = seen.get(&slug) {
                bail!("slug '{slug}' used by both {} and {}", other.display(), path.display());
            }
            seen.insert(slug.clone(), path.clone());

            let text = fs::read_to_string(&path)?;
            let draft = is_draft(&text);
            if draft && !include_drafts {
                draft_slugs.insert(slug.clone());
                for l in std::iter::once(slug.as_str()).chain(labels(&text)) {
                    if !hidden.iter().any(|h| h == l) {
                        hidden.push(l.to_string());
                    }
                }
                continue;
            }
            let (created, updated) = git_dates(root, &path).unzip();
            let (out, url) = if base.is_empty() {
                ("index.html".to_string(), "/".to_string())
            } else {
                (format!("{base}/index.html"), format!("/{base}/"))
            };
            pages.push(Page {
                path: format!("/{}", util::rel(&path, root)),
                out,
                url,
                created: created.unwrap_or_else(|| today.clone()),
                updated: updated.unwrap_or_else(|| today.clone()),
                slug,
                section,
                draft,
            });
        }

        let mut assets: Vec<(String, String)> = Vec::new();
        let mut photo_assets: Vec<(PathBuf, String)> = Vec::new();
        let mut seen_photos: HashSet<String> = HashSet::new();
        let assets_root = root.join("assets");
        let photos_root = assets_root.join("photos");
        for p in util::files(&assets_root)? {
            let r = util::rel(&p, root);
            if p.starts_with(&photos_root) {
                let inner = p.strip_prefix(&photos_root)?;
                let slug = inner.components().next().and_then(|c| c.as_os_str().to_str());
                if !include_drafts && slug.is_some_and(|s| draft_slugs.contains(s)) {
                    continue;
                }
                seen_photos.insert(r.clone());
                photo_assets.push((p, r));
            } else {
                assets.push((format!("/{r}"), r));
            }
        }
        if include_drafts {
            let private = root.join("draft-assets");
            let private_photos = private.join("photos");
            for file in util::files(&private)? {
                let out = format!("assets/{}", util::rel(&file, &private));
                if file.starts_with(&private_photos) {
                    if root.join(&out).exists() || seen_photos.contains(&out) {
                        bail!("{} and {} both publish to /{out}", file.display(), root.join(&out).display());
                    }
                    seen_photos.insert(out.clone());
                    photo_assets.push((file, out));
                } else {
                    if root.join(&out).exists() {
                        bail!("{} and {} both publish to /{out}", file.display(), root.join(&out).display());
                    }
                    assets.push((format!("/{}/{}", "draft-assets", util::rel(&file, &private)), out));
                }
            }
        }
        let mut photos = serde_json::Map::new();
        let photo_meta_dir = root.join("data/photos");
        if photo_meta_dir.is_dir() {
            for p in util::files(&photo_meta_dir)? {
                if p.extension().is_none_or(|e| e != "json") {
                    continue;
                }
                let Some(slug) = p.file_stem().and_then(|s| s.to_str()) else { continue };
                if !include_drafts && draft_slugs.contains(slug) {
                    continue;
                }
                let raw = fs::read_to_string(&p)?;
                let value: Value = serde_json::from_str(&raw)?;
                photos.insert(slug.to_string(), value);
            }
        }
        let build = BuildInfo::collect(root, today);
        Ok(Self { pages, hidden, assets, photo_assets, photos, build })
    }

    pub fn to_json(&self) -> Value {
        json!({
            "pages": self.pages.iter().map(|p| json!({
                "slug": p.slug,
                "section": p.section,
                "path": p.path,
                "out": p.out,
                "url": p.url,
                "created": p.created,
                "updated": p.updated,
                "draft": p.draft,
            })).collect::<Vec<_>>(),
            "hidden": self.hidden,
            "assets": self.assets.iter().map(|(path, out)| json!({"path": path, "out": out})).collect::<Vec<_>>(),
            "photos": self.photos,
            "build": {
                "sha": self.build.sha,
                "short": self.build.short,
                "branch": self.build.branch,
                "built": self.build.built,
            },
        })
    }
}

/// Repo-relative paths of the draft content files.
pub fn draft_paths(root: &Path) -> Result<Vec<String>> {
    let mut out = Vec::new();
    for p in util::files(&root.join("content"))? {
        if p.extension().is_some_and(|e| e == "typ") && is_draft(&fs::read_to_string(&p)?) {
            out.push(util::rel(&p, root));
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drafts() {
        assert!(is_draft("#show: post.with(title: [A], draft: true)\nbody"));
        assert!(is_draft("#show: note.with(\n  title: [A (b)],\n  draft : true,\n)"));
        assert!(!is_draft("#show: post.with(title: [A], draft: false)"));
        assert!(!is_draft("#show: post.with(title: [A], my-draft: true)"));
        assert!(!is_draft("#show: post.with(title: [A])\ndraft: true"));
        assert!(!is_draft("no template call, draft: true"));
        // Parentheses in content, strings and math don't end the call.
        assert!(is_draft("#show: post.with(title: [Smile :)], draft: true)"));
        assert!(is_draft("#show: post.with(summary: \")\", draft: true)"));
        assert!(is_draft("#show: post.with(summary: \"a \\\" ) b\", draft: true)"));
        assert!(is_draft("#show: post.with(title: [On $[0, 1)$ and \\]], draft: true)"));
        assert!(is_draft("#show: post.with(title: [See https://example.org (x], draft: true)"));
        assert!(is_draft("#show: post.with(title: [`)` and ```typ #f())```], draft: true)"));
        assert!(is_draft("#show: post.with(tags: (\"a\", (1, 2)), extra: {(1)}, draft: /* yes */ true)"));
        // Only the call's own argument counts.
        assert!(!is_draft("#show: post.with(title: [A], summary: \"draft: true\")"));
        assert!(!is_draft("#show: post.with(title: [A, draft: true])"));
        assert!(!is_draft("#show: post.with(title: [A],\n  // draft: true,\n)"));
        assert!(!is_draft("#show: post.with(title: [A], /* draft: true */)"));
        assert!(!is_draft("#show: post.with(meta: (draft: true))"));
        // A call in a comment or raw text isn't the template call.
        assert!(!is_draft("// #show: post.with(draft: true)\n#show: post.with(title: [A])"));
        assert!(!is_draft("/* /* nested */ #show: post.with(draft: true) */\n#show: post.with(title: [A])"));
        assert!(!is_draft("```\n#show: post.with(draft: true)\n```\n#show: post.with(title: [A])"));
        assert!(!is_draft("\\#show: post.with(draft: true)\n#show: post.with(title: [A])"));
        assert!(is_draft("// #show: post.with(title: [A])\n#show: post.with(title: [B], draft: true)"));
        assert!(!is_draft("// only a comment: #show: post.with(draft: true)"));
        // Unclosed call: the rest of the file counts as its arguments.
        assert!(is_draft("#show: post.with(title: [A], draft: true"));
        assert!(is_draft("#show: album.with(title: [Alps], draft: true)"));
        assert!(!is_draft("#show: album.with(title: [Alps])"));
    }

    #[test]
    fn draft_album_isolates_photos_and_manifest() {
        let root = std::env::temp_dir().join(format!("site-photo-manifest-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("content/photos")).unwrap();
        fs::create_dir_all(root.join("assets/photos/secret-trip")).unwrap();
        fs::create_dir_all(root.join("assets/photos/public-trip")).unwrap();
        fs::create_dir_all(root.join("data/photos")).unwrap();
        fs::write(root.join("content/photos/secret-trip.typ"), "#show: album.with(title: [Secret], draft: true)\n").unwrap();
        fs::write(root.join("content/photos/public-trip.typ"), "#show: album.with(title: [Public])\n").unwrap();
        fs::write(root.join("assets/photos/secret-trip/01.webp"), b"secret").unwrap();
        fs::write(root.join("assets/photos/public-trip/01.webp"), b"public").unwrap();
        fs::write(root.join("data/photos/secret-trip.json"), r#"{"slug":"secret-trip","photos":[]}"#).unwrap();
        fs::write(root.join("data/photos/public-trip.json"), r#"{"slug":"public-trip","photos":[]}"#).unwrap();

        let pub_m = Manifest::collect(&root, false).unwrap();
        assert!(pub_m.assets.is_empty());
        assert_eq!(pub_m.photo_assets.len(), 1);
        assert_eq!(pub_m.photo_assets[0].1, "assets/photos/public-trip/01.webp");
        assert!(pub_m.photos.contains_key("public-trip"));
        assert!(!pub_m.photos.contains_key("secret-trip"));

        let draft_m = Manifest::collect(&root, true).unwrap();
        assert_eq!(draft_m.photo_assets.len(), 2);
        assert!(draft_m.photos.contains_key("public-trip"));
        assert!(draft_m.photos.contains_key("secret-trip"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn label_defs() {
        let t = "= Head <sec-a>\n$ x $ <eq:b.1>\nsee #link(<sec-a>)[here] and a<not>";
        assert_eq!(labels(t).collect::<Vec<_>>(), ["sec-a", "eq:b.1"]);
    }

    #[test]
    fn research() {
        assert_eq!(research_place(Path::new("index.typ")), ("research".into(), "research".into()));
        assert_eq!(research_place(Path::new("msc/index.typ")), ("msc".into(), "research/msc".into()));
        assert_eq!(research_place(Path::new("msc/intro.typ")), ("msc-intro".into(), "research/msc/intro".into()));
    }

    #[test]
    fn places() {
        let at = |section, rel| place(section, Path::new(rel)).unwrap();
        assert_eq!(at("home", "index.typ"), ("home".into(), "".into()));
        assert_eq!(at("posts", "index.typ"), ("blog".into(), "blog".into()));
        assert_eq!(at("posts", "math.typ"), ("math".into(), "blog/math".into()));
        assert_eq!(at("garden", "index.typ"), ("garden".into(), "garden".into()));
        assert_eq!(at("garden", "berry-phase.typ"), ("berry-phase".into(), "garden/berry-phase".into()));
        assert_eq!(at("photos", "index.typ"), ("photos".into(), "photos".into()));
        assert_eq!(at("photos", "alps-2026.typ"), ("alps-2026".into(), "photos/alps-2026".into()));
        assert_eq!(at("notes", "index.typ"), ("notes".into(), "notes".into()));
        assert_eq!(
            at("notes", "physvault/index.typ"),
            ("notes-physvault-index".into(), "notes/physvault/index".into())
        );
        assert!(place("notes", Path::new("physvault/folder/note.typ")).is_err());
        assert_eq!(at("pages", "blogroll.typ"), ("blogroll".into(), "blogroll".into()));
        assert_eq!(at("research", "msc/intro.typ"), ("msc-intro".into(), "research/msc/intro".into()));
    }
}
