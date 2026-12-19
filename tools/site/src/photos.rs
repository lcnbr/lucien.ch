//! Photo ingestion and album scaffolding (`cargo site album` / `cargo site photos`).
//!
//! Resizes exported images into web-ready WebP files under
//! `assets/photos/<slug>/`, strips GPS/private EXIF by re-encoding pixels,
//! extracts safe metadata (date taken, camera, lens, exposure, caption), and
//! updates `data/photos/<slug>.json`.

use std::collections::HashSet;
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};

use anyhow::{bail, Context, Result};
use exif::{In, Reader, Tag, Value as ExifValue};
use image::imageops::FilterType;
use image::{DynamicImage, GenericImageView};
use serde::{Deserialize, Serialize};

use crate::util;

const FULL_MAX_EDGE: u32 = 2000;
const FULL_QUALITY: f32 = 82.0;
const THUMB_MAX_EDGE: u32 = 700;
const THUMB_THRESHOLD: u32 = 800;
const THUMB_QUALITY: f32 = 78.0;
const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "tif", "tiff"];

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PhotoManifest {
    pub slug: String,
    pub photos: Vec<PhotoEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhotoEntry {
    pub file: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumb: Option<String>,
    pub w: u32,
    pub h: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub taken: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub camera: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lens: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exposure: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub caption: Option<String>,
}

#[derive(Debug, Default)]
struct ImageMeta {
    orientation: u32,
    taken: Option<String>,
    camera: Option<String>,
    lens: Option<String>,
    exposure: Option<String>,
    caption: Option<String>,
}

#[derive(Debug, Default)]
struct AlbumArgs {
    slug: String,
    paths: Vec<PathBuf>,
    title: Option<String>,
    date: Option<String>,
    location: Option<String>,
    summary: Option<String>,
    public: bool,
}

fn valid_slug(s: &str) -> bool {
    let mut cs = s.chars();
    cs.next().is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && cs.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

fn slugify(input: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for c in input.chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    if out.is_empty() { "photo".into() } else { out }
}

fn title_from_slug(slug: &str) -> String {
    let words: Vec<String> = slug
        .split('-')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut cs = w.chars();
            match cs.next() {
                Some(first) => first.to_uppercase().collect::<String>() + cs.as_str(),
                None => String::new(),
            }
        })
        .collect();
    if words.is_empty() { "Untitled".into() } else { words.join(" ") }
}

fn typst_escape_content(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('[', "\\[")
        .replace(']', "\\]")
        .replace('#', "\\#")
        .replace('$', "\\$")
        .replace('<', "\\<")
        .replace('>', "\\>")
        .replace('@', "\\@")
        .replace('\n', " ")
        .trim()
        .to_string()
}

fn typst_escape_string(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| "\"\"".into())
}

pub fn cmd_album(root: &Path, args: &[String]) -> Result<()> {
    let Some(sub) = args.first().map(String::as_str) else {
        bail!("usage: cargo site album new <slug> [PATH...] [--title TITLE] [--date YYYY-MM-DD] [--location PLACE] [--summary TEXT] [--public]");
    };
    if sub != "new" {
        bail!("unknown album subcommand {sub:?} (expected: new)");
    }
    let parsed = parse_album_args(&args[1..])?;
    if !valid_slug(&parsed.slug) {
        bail!("album slug {:?} must be lowercase letters, digits, and dashes", parsed.slug);
    }
    let album_path = root.join("content/photos").join(format!("{}.typ", parsed.slug));
    if album_path.exists() {
        bail!("{} already exists (use `cargo site photos add {} ...` to add photos)", album_path.display(), parsed.slug);
    }

    let entries = if parsed.paths.is_empty() {
        Vec::new()
    } else {
        ingest_photos(root, &parsed.slug, &parsed.paths, true)?
    };

    let title = parsed.title.clone().unwrap_or_else(|| title_from_slug(&parsed.slug));
    let date = parsed
        .date
        .clone()
        .or_else(|| {
            entries
                .iter()
                .filter_map(|e| e.taken.as_deref())
                .filter_map(|t| t.get(..10))
                .min()
                .map(str::to_string)
        })
        .unwrap_or_else(util::today);
    let cover = entries.first().map(|e| e.file.as_str());

    let mut out = String::new();
    out.push_str("#import \"/lib/album.typ\": album, shot, pair, gallery\n\n");
    out.push_str("#show: album.with(\n");
    out.push_str(&format!("  title: [{}],\n", typst_escape_content(&title)));
    out.push_str(&format!("  date: {},\n", typst_escape_string(&date)));
    if let Some(loc) = parsed.location.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        out.push_str(&format!("  location: {},\n", typst_escape_string(loc)));
    }
    if let Some(sum) = parsed.summary.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        out.push_str(&format!("  summary: {},\n", typst_escape_string(sum)));
    }
    if let Some(c) = cover {
        out.push_str(&format!("  cover: {},\n", typst_escape_string(c)));
    }
    if !parsed.public {
        out.push_str("  draft: true,\n");
    }
    out.push_str(")\n");

    if !entries.is_empty() {
        out.push('\n');
        for e in &entries {
            let cap = e.caption.as_deref().map(typst_escape_content).unwrap_or_default();
            out.push_str(&format!("#shot({})[{}]\n", typst_escape_string(&e.file), cap));
        }
    }

    fs::create_dir_all(album_path.parent().unwrap())?;
    fs::write(&album_path, out).with_context(|| format!("writing {}", album_path.display()))?;
    println!("album: created {} ({} photos)", util::rel(&album_path, root), entries.len());
    Ok(())
}

fn parse_album_args(args: &[String]) -> Result<AlbumArgs> {
    let mut parsed = AlbumArgs::default();
    let mut it = args.iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--title" => parsed.title = Some(it.next().context("--title needs a value")?.clone()),
            _ if a.starts_with("--title=") => parsed.title = Some(a["--title=".len()..].into()),
            "--date" => parsed.date = Some(it.next().context("--date needs a value")?.clone()),
            _ if a.starts_with("--date=") => parsed.date = Some(a["--date=".len()..].into()),
            "--location" => parsed.location = Some(it.next().context("--location needs a value")?.clone()),
            _ if a.starts_with("--location=") => parsed.location = Some(a["--location=".len()..].into()),
            "--summary" => parsed.summary = Some(it.next().context("--summary needs a value")?.clone()),
            _ if a.starts_with("--summary=") => parsed.summary = Some(a["--summary=".len()..].into()),
            "--public" => parsed.public = true,
            _ if a.starts_with('-') => bail!("unknown option {a:?}"),
            val if parsed.slug.is_empty() => parsed.slug = val.to_string(),
            val => parsed.paths.push(PathBuf::from(val)),
        }
    }
    if parsed.slug.is_empty() {
        bail!("album new requires a <slug>");
    }
    Ok(parsed)
}

pub fn cmd_photos(root: &Path, args: &[String]) -> Result<()> {
    let Some(sub) = args.first().map(String::as_str) else {
        bail!("usage: cargo site photos <add|sync> <slug> [PATH...]");
    };
    match sub {
        "add" => {
            let Some(slug) = args.get(1) else { bail!("usage: cargo site photos add <slug> <PATH...>") };
            if !valid_slug(slug) {
                bail!("slug {slug:?} must be lowercase letters, digits, and dashes");
            }
            let paths: Vec<PathBuf> = args[2..].iter().map(PathBuf::from).collect();
            if paths.is_empty() {
                bail!("photos add needs at least one file or directory path");
            }
            let added = ingest_photos(root, slug, &paths, false)?;
            println!("photos: added {} photo(s) to assets/photos/{slug}/", added.len());
            if added.len() == 1 {
                let e = &added[0];
                let cap = e.caption.as_deref().map(typst_escape_content).unwrap_or_default();
                if cap.is_empty() {
                    println!("\n#photo({})", typst_escape_string(&e.file));
                } else {
                    println!("\n#photo({}, caption: [{}])", typst_escape_string(&e.file), cap);
                }
            } else if !added.is_empty() {
                println!("\n#gallery(");
                for e in &added {
                    let cap = e.caption.as_deref().map(typst_escape_content).unwrap_or_default();
                    if cap.is_empty() {
                        println!("  {},", typst_escape_string(&e.file));
                    } else {
                        println!("  ({}, [{}]),", typst_escape_string(&e.file), cap);
                    }
                }
                println!(")");
            }
            Ok(())
        }
        "sync" => {
            let Some(slug) = args.get(1) else { bail!("usage: cargo site photos sync <slug>") };
            if !valid_slug(slug) {
                bail!("slug {slug:?} must be lowercase letters, digits, and dashes");
            }
            sync_photos(root, slug)
        }
        other => bail!("unknown photos subcommand {other:?} (expected: add, sync)"),
    }
}

fn manifest_path(root: &Path, slug: &str) -> PathBuf {
    root.join("data/photos").join(format!("{slug}.json"))
}

fn load_manifest(root: &Path, slug: &str) -> Result<PhotoManifest> {
    let p = manifest_path(root, slug);
    if !p.is_file() {
        return Ok(PhotoManifest { slug: slug.to_string(), photos: Vec::new() });
    }
    let raw = fs::read_to_string(&p).with_context(|| format!("reading {}", p.display()))?;
    let mut m: PhotoManifest = serde_json::from_str(&raw).with_context(|| format!("parsing {}", p.display()))?;
    if m.slug.is_empty() {
        m.slug = slug.to_string();
    }
    Ok(m)
}

fn save_manifest(root: &Path, manifest: &PhotoManifest) -> Result<()> {
    let p = manifest_path(root, &manifest.slug);
    fs::create_dir_all(p.parent().unwrap())?;
    let val = serde_json::to_value(manifest)?;
    util::write_json(&p, &val, 2)
}

fn is_supported_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| IMAGE_EXTS.contains(&e.to_ascii_lowercase().as_str()))
}

fn is_thumb_file(path: &Path) -> bool {
    path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.to_ascii_lowercase().ends_with(".thumb.webp"))
}

fn collect_input_files(paths: &[PathBuf]) -> Result<Vec<PathBuf>> {
    let mut out = Vec::new();
    for p in paths {
        if !p.exists() {
            bail!("path does not exist: {}", p.display());
        }
        if p.is_dir() {
            for f in util::files(p)? {
                if is_supported_image(&f) && !is_thumb_file(&f) {
                    out.push(f);
                }
            }
        } else if is_supported_image(p) {
            out.push(p.clone());
        } else {
            bail!("unsupported image format: {}", p.display());
        }
    }
    out.sort();
    Ok(out)
}

fn unique_stem(base: &str, used: &mut HashSet<String>) -> String {
    if used.insert(base.to_string()) {
        return base.to_string();
    }
    for n in 2.. {
        let candidate = format!("{base}-{n}");
        if used.insert(candidate.clone()) {
            return candidate;
        }
    }
    unreachable!()
}

fn encode_webp(img: &DynamicImage, quality: f32) -> Result<Vec<u8>> {
    let rgba = img.to_rgba8();
    let (w, h) = img.dimensions();
    let encoder = webp::Encoder::from_rgba(rgba.as_raw(), w, h);
    let mem = encoder.encode(quality);
    Ok(mem.to_vec())
}

fn resize_long_edge(img: &DynamicImage, max_edge: u32) -> DynamicImage {
    let (w, h) = img.dimensions();
    let longest = w.max(h);
    if longest <= max_edge {
        return img.clone();
    }
    img.resize(max_edge, max_edge, FilterType::Lanczos3)
}

fn apply_orientation(img: DynamicImage, orientation: u32) -> DynamicImage {
    match orientation {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

fn clean_str(s: &str) -> Option<String> {
    let t = s.trim().trim_matches('\0').trim();
    if t.is_empty() { None } else { Some(t.to_string()) }
}

fn is_generic_caption(s: &str) -> bool {
    let upper = s.trim().to_ascii_uppercase();
    upper.is_empty()
        || upper == "DCIM"
        || upper.ends_with("DIGITAL CAMERA")
        || upper.starts_with("SONY DSC")
        || upper == "EXIF"
        || upper == "DEFAULT"
}

fn format_taken(raw: &str) -> Option<String> {
    let s = raw.trim().trim_matches('"').trim();
    // EXIF format: "YYYY:MM:DD HH:MM:SS"
    if s.len() >= 19 && s.as_bytes().get(4) == Some(&b':') && s.as_bytes().get(7) == Some(&b':') {
        let mut out = s[..19].to_string();
        out.replace_range(4..5, "-");
        out.replace_range(7..8, "-");
        out.replace_range(10..11, "T");
        return Some(out);
    }
    clean_str(s)
}

fn combine_camera(make: Option<String>, model: Option<String>) -> Option<String> {
    match (make, model) {
        (Some(mk), Some(md)) => {
            if md.to_ascii_lowercase().starts_with(&mk.to_ascii_lowercase()) {
                Some(md)
            } else {
                Some(format!("{mk} {md}"))
            }
        }
        (None, Some(md)) => Some(md),
        (Some(mk), None) => Some(mk),
        (None, None) => None,
    }
}

fn format_fnum(v: f64) -> String {
    let rounded = (v * 10.0).round() / 10.0;
    if (rounded - rounded.round()).abs() < 0.01 {
        format!("f/{}", rounded.round() as u32)
    } else {
        format!("f/{rounded:.1}")
    }
}

fn format_focal(v: f64) -> String {
    let rounded = (v * 10.0).round() / 10.0;
    if (rounded - rounded.round()).abs() < 0.01 {
        format!("{}mm", rounded.round() as u32)
    } else {
        format!("{rounded:.1}mm")
    }
}

fn format_exposure(v: f64) -> Option<String> {
    if !v.is_finite() || v <= 0.0 {
        return None;
    }
    if v >= 1.0 {
        let rounded = (v * 10.0).round() / 10.0;
        if (rounded - rounded.round()).abs() < 0.01 {
            Some(format!("{}s", rounded.round() as u32))
        } else {
            Some(format!("{rounded:.1}s"))
        }
    } else {
        let denom = (1.0 / v).round().max(1.0) as u32;
        Some(format!("1/{denom}s"))
    }
}

fn rational_to_f64(field: &exif::Field) -> Option<f64> {
    match &field.value {
        ExifValue::Rational(vs) if !vs.is_empty() && vs[0].denom != 0 => Some(vs[0].to_f64()),
        ExifValue::SRational(vs) if !vs.is_empty() && vs[0].denom != 0 => Some(vs[0].to_f64()),
        _ => None,
    }
}

fn ascii_field(exif_data: &exif::Exif, tag: Tag) -> Option<String> {
    let field = exif_data.get_field(tag, In::PRIMARY)?;
    match &field.value {
        ExifValue::Ascii(items) => {
            let joined: Vec<String> = items.iter().map(|b| String::from_utf8_lossy(b).into_owned()).collect();
            clean_str(&joined.join(" "))
        }
        _ => clean_str(&field.display_value().to_string().trim_matches('"').to_string()),
    }
}

fn extract_xmp_description(bytes: &[u8]) -> Option<String> {
    let start_marker = b"<x:xmpmeta";
    let end_marker = b"</x:xmpmeta>";
    let start = bytes.windows(start_marker.len()).position(|w| w == start_marker)?;
    let rest = &bytes[start..];
    let end = rest.windows(end_marker.len()).position(|w| w == end_marker)? + end_marker.len();
    let xml = std::str::from_utf8(&rest[..end]).ok()?;
    let doc = roxmltree::Document::parse(xml).ok()?;
    for node in doc.descendants() {
        if node.tag_name().name() == "description"
            && node.tag_name().namespace() == Some("http://purl.org/dc/elements/1.1/")
        {
            if let Some(li) = node.descendants().find(|n| n.tag_name().name() == "li") {
                if let Some(text) = li.text().and_then(clean_str) {
                    if !is_generic_caption(&text) {
                        return Some(text);
                    }
                }
            } else if let Some(text) = node.text().and_then(clean_str) {
                if !is_generic_caption(&text) {
                    return Some(text);
                }
            }
        }
    }
    None
}

fn extract_iptc_caption(bytes: &[u8]) -> Option<String> {
    // Parse JPEG segments looking for APP13 (0xFFED) "Photoshop 3.0\0" 8BIM 0x0404.
    if bytes.len() < 4 || bytes[0] != 0xFF || bytes[1] != 0xD8 {
        return None;
    }
    let mut i = 2;
    while i + 4 <= bytes.len() {
        if bytes[i] != 0xFF {
            break;
        }
        let marker = bytes[i + 1];
        if marker == 0xDA || marker == 0xD9 {
            break;
        }
        let seg_len = u16::from_be_bytes([bytes[i + 2], bytes[i + 3]]) as usize;
        if seg_len < 2 || i + 2 + seg_len > bytes.len() {
            break;
        }
        if marker == 0xED {
            let payload = &bytes[i + 4..i + 2 + seg_len];
            if let Some(res) = payload.strip_prefix(b"Photoshop 3.0\0") {
                let mut j = 0;
                while j + 12 <= res.len() {
                    if &res[j..j + 4] != b"8BIM" {
                        break;
                    }
                    let id = u16::from_be_bytes([res[j + 4], res[j + 5]]);
                    let name_len = res[j + 6] as usize;
                    let mut pos = j + 7 + name_len;
                    if (1 + name_len) % 2 != 0 {
                        pos += 1;
                    }
                    if pos + 4 > res.len() {
                        break;
                    }
                    let size = u32::from_be_bytes([res[pos], res[pos + 1], res[pos + 2], res[pos + 3]]) as usize;
                    pos += 4;
                    if pos + size > res.len() {
                        break;
                    }
                    if id == 0x0404 {
                        let iptc = &res[pos..pos + size];
                        let mut k = 0;
                        while k + 5 <= iptc.len() {
                            if iptc[k] != 0x1C {
                                k += 1;
                                continue;
                            }
                            let record = iptc[k + 1];
                            let dataset = iptc[k + 2];
                            let len = u16::from_be_bytes([iptc[k + 3], iptc[k + 4]]) as usize;
                            if len & 0x8000 != 0 || k + 5 + len > iptc.len() {
                                break;
                            }
                            if record == 2 && dataset == 120 {
                                let text = String::from_utf8_lossy(&iptc[k + 5..k + 5 + len]);
                                if let Some(clean) = clean_str(&text) {
                                    if !is_generic_caption(&clean) {
                                        return Some(clean);
                                    }
                                }
                            }
                            k += 5 + len;
                        }
                    }
                    j = pos + size + (size % 2);
                }
            }
        }
        i += 2 + seg_len;
    }
    None
}

fn read_metadata(bytes: &[u8]) -> ImageMeta {
    let mut meta = ImageMeta { orientation: 1, ..Default::default() };
    let mut exif_desc = None;

    if let Ok(exif_data) = Reader::new().read_from_container(&mut Cursor::new(bytes)) {
        if let Some(orient) = exif_data.get_field(Tag::Orientation, In::PRIMARY).and_then(|f| f.value.get_uint(0)) {
            meta.orientation = orient;
        }
        if let Some(dt) = ascii_field(&exif_data, Tag::DateTimeOriginal) {
            meta.taken = format_taken(&dt);
        }
        let make = ascii_field(&exif_data, Tag::Make);
        let model = ascii_field(&exif_data, Tag::Model);
        meta.camera = combine_camera(make, model);
        meta.lens = ascii_field(&exif_data, Tag::LensModel);

        let mut parts = Vec::new();
        if let Some(fl) = exif_data.get_field(Tag::FocalLength, In::PRIMARY).and_then(rational_to_f64) {
            if fl > 0.0 {
                parts.push(format_focal(fl));
            }
        }
        if let Some(ap) = exif_data.get_field(Tag::FNumber, In::PRIMARY).and_then(rational_to_f64) {
            if ap > 0.0 {
                parts.push(format_fnum(ap));
            }
        }
        if let Some(exp) = exif_data.get_field(Tag::ExposureTime, In::PRIMARY).and_then(rational_to_f64) {
            if let Some(s) = format_exposure(exp) {
                parts.push(s);
            }
        }
        if let Some(iso) = exif_data.get_field(Tag::PhotographicSensitivity, In::PRIMARY).and_then(|f| f.value.get_uint(0))
        {
            if iso > 0 {
                parts.push(format!("ISO {iso}"));
            }
        }
        if !parts.is_empty() {
            meta.exposure = Some(parts.join(" · "));
        }
        exif_desc = ascii_field(&exif_data, Tag::ImageDescription).filter(|s| !is_generic_caption(s));
    }

    meta.caption = extract_xmp_description(bytes).or_else(|| extract_iptc_caption(bytes)).or(exif_desc);
    meta
}

fn process_bytes(bytes: &[u8]) -> Result<(ImageMeta, Vec<u8>, u32, u32, Option<Vec<u8>>)> {
    let meta = read_metadata(bytes);
    let img = image::load_from_memory(bytes).context("decoding image")?;
    let upright = apply_orientation(img, meta.orientation);
    let full = resize_long_edge(&upright, FULL_MAX_EDGE);
    let (w, h) = full.dimensions();
    let full_webp = encode_webp(&full, FULL_QUALITY)?;
    let thumb_webp = if w.max(h) > THUMB_THRESHOLD {
        let thumb = resize_long_edge(&full, THUMB_MAX_EDGE);
        Some(encode_webp(&thumb, THUMB_QUALITY)?)
    } else {
        None
    };
    Ok((meta, full_webp, w, h, thumb_webp))
}

fn ingest_photos(root: &Path, slug: &str, paths: &[PathBuf], numbered: bool) -> Result<Vec<PhotoEntry>> {
    let inputs = collect_input_files(paths)?;
    if inputs.is_empty() {
        bail!("no supported image files found");
    }

    let mut manifest = load_manifest(root, slug)?;
    let out_dir = root.join("assets/photos").join(slug);
    fs::create_dir_all(&out_dir)?;

    let mut used_stems: HashSet<String> = manifest
        .photos
        .iter()
        .filter_map(|p| Path::new(&p.file).file_stem().and_then(|s| s.to_str()).map(String::from))
        .collect();
    if let Ok(rd) = fs::read_dir(&out_dir) {
        for e in rd.flatten() {
            if let Some(stem) = e.path().file_stem().and_then(|s| s.to_str()) {
                if !stem.ends_with(".thumb") {
                    used_stems.insert(stem.to_string());
                }
            }
        }
    }

    // Read metadata first so we can sort chronologically before numbering.
    let mut loaded: Vec<(PathBuf, String, Vec<u8>, ImageMeta)> = Vec::with_capacity(inputs.len());
    for src in inputs {
        let bytes = fs::read(&src).with_context(|| format!("reading {}", src.display()))?;
        let meta = read_metadata(&bytes);
        let raw_stem = src.file_stem().and_then(|s| s.to_str()).unwrap_or("photo");
        let name = slugify(raw_stem);
        loaded.push((src, name, bytes, meta));
    }
    loaded.sort_by(|a, b| {
        let ta = a.3.taken.as_deref().unwrap_or("9999-99-99T99:99:99");
        let tb = b.3.taken.as_deref().unwrap_or("9999-99-99T99:99:99");
        ta.cmp(tb).then_with(|| a.0.cmp(&b.0))
    });

    let width = if loaded.len() >= 100 { 3 } else { 2 };
    let mut added = Vec::new();
    for (idx, (src, base_name, bytes, _)) in loaded.into_iter().enumerate() {
        let (meta, full_webp, w, h, thumb_webp) =
            process_bytes(&bytes).with_context(|| format!("processing {}", src.display()))?;
        let candidate = if numbered { format!("{:0width$}-{base_name}", idx + 1) } else { base_name };
        let stem = unique_stem(&candidate, &mut used_stems);
        let file = format!("{stem}.webp");
        fs::write(out_dir.join(&file), &full_webp)?;
        let thumb = if let Some(tb) = thumb_webp {
            let tname = format!("{stem}.thumb.webp");
            fs::write(out_dir.join(&tname), &tb)?;
            Some(tname)
        } else {
            None
        };
        let entry = PhotoEntry {
            file,
            thumb,
            w,
            h,
            taken: meta.taken,
            camera: meta.camera,
            lens: meta.lens,
            exposure: meta.exposure,
            caption: meta.caption,
        };
        manifest.photos.push(entry.clone());
        added.push(entry);
    }

    save_manifest(root, &manifest)?;
    Ok(added)
}

fn sync_photos(root: &Path, slug: &str) -> Result<()> {
    let dir = root.join("assets/photos").join(slug);
    let mut manifest = load_manifest(root, slug)?;

    // Prune manifest entries whose files are no longer on disk.
    let before = manifest.photos.len();
    manifest.photos.retain(|e| dir.join(&e.file).is_file());
    let pruned = before - manifest.photos.len();

    let mut converted = 0usize;
    let mut thumbs_added = 0usize;
    let mut added = 0usize;

    if dir.is_dir() {
        let mut used_stems: HashSet<String> = manifest
            .photos
            .iter()
            .filter_map(|p| Path::new(&p.file).file_stem().and_then(|s| s.to_str()).map(String::from))
            .collect();
        let disk_files = util::files(&dir)?;
        for path in disk_files {
            if !is_supported_image(&path) || is_thumb_file(&path) {
                continue;
            }
            let Some(ext) = path.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()) else {
                continue;
            };
            let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or_default().to_string();

            if ext != "webp" {
                let bytes = fs::read(&path)?;
                let (meta, full_webp, w, h, thumb_webp) =
                    process_bytes(&bytes).with_context(|| format!("converting {}", path.display()))?;
                let base_stem = slugify(path.file_stem().and_then(|s| s.to_str()).unwrap_or("photo"));
                let stem = unique_stem(&base_stem, &mut used_stems);
                let new_file = format!("{stem}.webp");
                fs::write(dir.join(&new_file), &full_webp)?;
                let thumb = if let Some(tb) = thumb_webp {
                    let tname = format!("{stem}.thumb.webp");
                    fs::write(dir.join(&tname), &tb)?;
                    thumbs_added += 1;
                    Some(tname)
                } else {
                    None
                };
                fs::remove_file(&path)?;
                manifest.photos.push(PhotoEntry {
                    file: new_file,
                    thumb,
                    w,
                    h,
                    taken: meta.taken,
                    camera: meta.camera,
                    lens: meta.lens,
                    exposure: meta.exposure,
                    caption: meta.caption,
                });
                converted += 1;
                continue;
            }

            if let Some(entry) = manifest.photos.iter_mut().find(|e| e.file == fname) {
                let bytes = fs::read(&path)?;
                let img = image::load_from_memory(&bytes).with_context(|| format!("reading {}", path.display()))?;
                let (w, h) = img.dimensions();
                entry.w = w;
                entry.h = h;
                if w.max(h) > THUMB_THRESHOLD {
                    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("photo");
                    let tname = entry.thumb.clone().unwrap_or_else(|| format!("{stem}.thumb.webp"));
                    if !dir.join(&tname).is_file() {
                        let thumb = resize_long_edge(&img, THUMB_MAX_EDGE);
                        fs::write(dir.join(&tname), encode_webp(&thumb, THUMB_QUALITY)?)?;
                        thumbs_added += 1;
                    }
                    entry.thumb = Some(tname);
                } else {
                    entry.thumb = None;
                }
            } else {
                let bytes = fs::read(&path)?;
                let meta = read_metadata(&bytes);
                let img = image::load_from_memory(&bytes).with_context(|| format!("reading {}", path.display()))?;
                let (w, h) = img.dimensions();
                let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("photo");
                let thumb = if w.max(h) > THUMB_THRESHOLD {
                    let tname = format!("{stem}.thumb.webp");
                    if !dir.join(&tname).is_file() {
                        let thumb_img = resize_long_edge(&img, THUMB_MAX_EDGE);
                        fs::write(dir.join(&tname), encode_webp(&thumb_img, THUMB_QUALITY)?)?;
                        thumbs_added += 1;
                    }
                    Some(tname)
                } else {
                    None
                };
                manifest.photos.push(PhotoEntry {
                    file: fname,
                    thumb,
                    w,
                    h,
                    taken: meta.taken,
                    camera: meta.camera,
                    lens: meta.lens,
                    exposure: meta.exposure,
                    caption: meta.caption,
                });
                added += 1;
            }
        }
    }

    save_manifest(root, &manifest)?;
    println!(
        "photos sync {slug}: {} total ({added} added, {converted} converted, {thumbs_added} thumbs generated, {pruned} pruned)",
        manifest.photos.len()
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    fn make_png(path: &Path, w: u32, h: u32, color: [u8; 3]) {
        let mut img = RgbImage::new(w, h);
        for p in img.pixels_mut() {
            *p = Rgb(color);
        }
        img.save(path).unwrap();
    }

    #[test]
    fn resizes_and_scaffolds_album() {
        let root = std::env::temp_dir().join(format!("site-photos-cli-test-{}", std::process::id()));
        let src = root.join("src");
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&src).unwrap();
        make_png(&src.join("Morning View.png"), 2600, 1300, [40, 80, 120]);
        make_png(&src.join("small.png"), 500, 400, [200, 100, 50]);

        cmd_album(
            &root,
            &[
                "new".into(),
                "alps-2026".into(),
                src.to_string_lossy().into(),
                "--title".into(),
                "Alps 2026".into(),
                "--location".into(),
                "Valais".into(),
            ],
        )
        .unwrap();

        let album_typ = fs::read_to_string(root.join("content/photos/alps-2026.typ")).unwrap();
        assert!(album_typ.contains("title: [Alps 2026]"));
        assert!(album_typ.contains("location: \"Valais\""));
        assert!(album_typ.contains("draft: true"));
        assert!(album_typ.contains("#shot(\"01-morning-view.webp\")[]"));
        assert!(album_typ.contains("#shot(\"02-small.webp\")[]"));

        let manifest = load_manifest(&root, "alps-2026").unwrap();
        assert_eq!(manifest.photos.len(), 2);
        assert_eq!(manifest.photos[0].w, 2000);
        assert_eq!(manifest.photos[0].h, 1000);
        assert_eq!(manifest.photos[0].thumb.as_deref(), Some("01-morning-view.thumb.webp"));
        assert!(root.join("assets/photos/alps-2026/01-morning-view.webp").is_file());
        assert!(root.join("assets/photos/alps-2026/01-morning-view.thumb.webp").is_file());
        assert_eq!(manifest.photos[1].w, 500);
        assert_eq!(manifest.photos[1].h, 400);
        assert_eq!(manifest.photos[1].thumb, None);

        // photos add + sync (including stray png conversion and pruning deleted file)
        make_png(&src.join("extra.png"), 1200, 800, [10, 150, 80]);
        cmd_photos(&root, &["add".into(), "alps-2026".into(), src.join("extra.png").to_string_lossy().into()]).unwrap();
        assert_eq!(load_manifest(&root, "alps-2026").unwrap().photos.len(), 3);

        fs::remove_file(root.join("assets/photos/alps-2026/02-small.webp")).unwrap();
        make_png(&root.join("assets/photos/alps-2026/stray.png"), 1000, 500, [90, 90, 90]);
        cmd_photos(&root, &["sync".into(), "alps-2026".into()]).unwrap();

        let synced = load_manifest(&root, "alps-2026").unwrap();
        assert_eq!(synced.photos.len(), 3);
        assert!(!synced.photos.iter().any(|p| p.file == "02-small.webp"));
        assert!(synced.photos.iter().any(|p| p.file == "stray.webp"));
        assert!(!root.join("assets/photos/alps-2026/stray.png").exists());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn parses_xmp_and_exif_helpers() {
        assert_eq!(format_taken("2026:10:18 07:42:10").as_deref(), Some("2026-10-18T07:42:10"));
        assert_eq!(combine_camera(Some("FUJIFILM".into()), Some("Fujifilm X-T5".into())).as_deref(), Some("Fujifilm X-T5"));
        assert_eq!(combine_camera(Some("Sony".into()), Some("A7C II".into())).as_deref(), Some("Sony A7C II"));
        assert_eq!(format_exposure(1.0 / 500.0).as_deref(), Some("1/500s"));
        assert_eq!(format_exposure(2.0).as_deref(), Some("2s"));
        assert_eq!(format_exposure(1.5).as_deref(), Some("1.5s"));
        assert_eq!(format_fnum(4.0), "f/4");
        assert_eq!(format_fnum(2.8), "f/2.8");
        let xmp = br#"<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">Ridge at sunrise.</rdf:li></rdf:Alt></dc:description></rdf:Description></rdf:RDF></x:xmpmeta>"#;
        assert_eq!(extract_xmp_description(xmp).as_deref(), Some("Ridge at sunrise."));
    }
}
