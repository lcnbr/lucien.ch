//! Fetch publications from INSPIRE-HEP and write build/publications.json.
//!
//! Used by /about/, /cv/ and the CV PDFs (lib/research.typ).
//!
//! If INSPIRE-HEP times out, errors or returns unexpected JSON, the previous
//! build/publications.json is kept (or an empty file is written) with a
//! warning, so a remote outage never breaks the build.

use std::fs;
use std::io::Read;
use std::path::Path;
use std::sync::LazyLock;
use std::time::Duration;

use anyhow::{bail, Context, Result};
use chrono::Utc;
use regex::{Captures, Regex};
use serde_json::{json, Value};

use crate::util;

pub const AUTHOR_BAI: &str = "L.Huber.1";
pub const INSPIRE_AUTHOR_URL: &str = "https://inspirehep.net/authors/2972350";
pub const ORCID_ID: &str = "0009-0003-5074-7313";
const API_URL: &str = "https://inspirehep.net/api/literature?q=a+L.Huber.1&size=100&sort=mostrecent";
const TIMEOUT: Duration = Duration::from_secs(15);
const MAX_BYTES: u64 = 10 << 20;
const USER_AGENT: &str = "lucien.ch-publications/1.0 (+https://lucien.ch/about/)";

static OVERLINE_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\\(?:overline|bar)\s*\{([^{}]+)\}").unwrap());
static TEXT_CMD_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\\(?:mathrm|text|textrm|operatorname|mathbf|mathit)\s*\{([^{}]+)\}").unwrap());
static MATHCAL_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\\mathcal\s*\{([A-Za-z])\}").unwrap());
static SUP_BRACED_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\^\{([0-9+\-*]+)\}").unwrap());
static SUP_SINGLE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\^([0-9+\-*])").unwrap());
static SUB_BRACED_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"_\{([0-9+\-]+)\}").unwrap());
static SUB_SINGLE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"_([0-9+\-])").unwrap());
static MATH_SPAN_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\$([^$]+)\$").unwrap());

struct Publication {
    id: String,
    title: String,
    authors: Vec<String>,
    date: String,
    year: String,
    arxiv: Option<String>,
    arxiv_category: Option<String>,
    journal: Option<String>,
    doi: Option<String>,
    inspire: String,
    bibtex: String,
    url: String,
}

fn empty_json() -> Value {
    json!({
        "fetched": null,
        "author-bai": AUTHOR_BAI,
        "inspire-author": INSPIRE_AUTHOR_URL,
        "orcid": ORCID_ID,
        "items": [],
    })
}

fn sup_char(c: char) -> Option<char> {
    match c {
        '0' => Some('⁰'),
        '1' => Some('¹'),
        '2' => Some('²'),
        '3' => Some('³'),
        '4' => Some('⁴'),
        '5' => Some('⁵'),
        '6' => Some('⁶'),
        '7' => Some('⁷'),
        '8' => Some('⁸'),
        '9' => Some('⁹'),
        '+' => Some('⁺'),
        '-' => Some('⁻'),
        '*' => Some('∗'),
        _ => None,
    }
}

fn sub_char(c: char) -> Option<char> {
    match c {
        '0' => Some('₀'),
        '1' => Some('₁'),
        '2' => Some('₂'),
        '3' => Some('₃'),
        '4' => Some('₄'),
        '5' => Some('₅'),
        '6' => Some('₆'),
        '7' => Some('₇'),
        '8' => Some('₈'),
        '9' => Some('₉'),
        '+' => Some('₊'),
        '-' => Some('₋'),
        _ => None,
    }
}

fn convert_math(expr: &str) -> String {
    let mut s = expr.trim().to_string();
    s = OVERLINE_RE
        .replace_all(&s, |caps: &Captures| {
            let inner = caps[1].trim();
            inner.chars().map(|c| format!("{c}\u{0304}")).collect::<String>()
        })
        .into_owned();
    s = TEXT_CMD_RE.replace_all(&s, "$1").into_owned();
    s = MATHCAL_RE
        .replace_all(&s, |caps: &Captures| match &caps[1] {
            "O" => "𝒪".to_string(),
            "L" => "ℒ".to_string(),
            "M" => "ℳ".to_string(),
            other => other.to_string(),
        })
        .into_owned();

    // Longer commands first so prefixes don't collide.
    const SYMBOLS: &[(&str, &str)] = &[
        ("\\leftrightarrow", "↔"),
        ("\\rightarrow", "→"),
        ("\\leftarrow", "←"),
        ("\\varepsilon", "ε"),
        ("\\vartheta", "θ"),
        ("\\varphi", "φ"),
        ("\\approx", "≈"),
        ("\\Lambda", "Λ"),
        ("\\lambda", "λ"),
        ("\\epsilon", "ε"),
        ("\\Gamma", "Γ"),
        ("\\gamma", "γ"),
        ("\\Delta", "Δ"),
        ("\\delta", "δ"),
        ("\\Theta", "Θ"),
        ("\\theta", "θ"),
        ("\\Sigma", "Σ"),
        ("\\sigma", "σ"),
        ("\\Omega", "Ω"),
        ("\\omega", "ω"),
        ("\\alpha", "α"),
        ("\\kappa", "κ"),
        ("\\infty", "∞"),
        ("\\times", "×"),
        ("\\cdot", "·"),
        ("\\beta", "β"),
        ("\\zeta", "ζ"),
        ("\\Phi", "Φ"),
        ("\\phi", "φ"),
        ("\\Psi", "Ψ"),
        ("\\psi", "ψ"),
        ("\\chi", "χ"),
        ("\\rho", "ρ"),
        ("\\tau", "τ"),
        ("\\eta", "η"),
        ("\\ell", "ℓ"),
        ("\\leq", "≤"),
        ("\\geq", "≥"),
        ("\\neq", "≠"),
        ("\\sim", "∼"),
        ("\\Pi", "Π"),
        ("\\pi", "π"),
        ("\\mu", "μ"),
        ("\\nu", "ν"),
        ("\\xi", "ξ"),
        ("\\to", "→"),
        ("\\pm", "±"),
        ("\\mp", "∓"),
        ("\\le", "≤"),
        ("\\ge", "≥"),
        ("\\ne", "≠"),
        ("\\,", " "),
        ("\\;", " "),
        ("\\:", " "),
        ("\\ ", " "),
    ];
    for (cmd, rep) in SYMBOLS {
        s = s.replace(cmd, rep);
    }

    s = SUP_BRACED_RE
        .replace_all(&s, |caps: &Captures| caps[1].chars().filter_map(sup_char).collect::<String>())
        .into_owned();
    s = SUP_SINGLE_RE
        .replace_all(&s, |caps: &Captures| caps[1].chars().filter_map(sup_char).collect::<String>())
        .into_owned();
    s = SUB_BRACED_RE
        .replace_all(&s, |caps: &Captures| caps[1].chars().filter_map(sub_char).collect::<String>())
        .into_owned();
    s = SUB_SINGLE_RE
        .replace_all(&s, |caps: &Captures| caps[1].chars().filter_map(sub_char).collect::<String>())
        .into_owned();

    s = s.replace(['{', '}'], "");
    // Put clean spacing around arrows inside math spans, e.g. `γγ→QQ̄` -> `γγ → QQ̄`.
    for arrow in ["→", "←", "↔"] {
        s = s.replace(arrow, &format!(" {arrow} "));
    }
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Normalize an INSPIRE-HEP title, turning inline LaTeX math into clean Unicode.
pub fn clean_title(raw: &str) -> String {
    let replaced = MATH_SPAN_RE.replace_all(raw, |caps: &Captures| convert_math(&caps[1]));
    replaced.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn format_author(a: &Value) -> Option<String> {
    let first = a.get("first_name").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty());
    let last = a.get("last_name").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty());
    if let (Some(f), Some(l)) = (first, last) {
        return Some(format!("{f} {l}"));
    }
    let full = a.get("full_name").and_then(Value::as_str)?.trim();
    if full.is_empty() {
        return None;
    }
    if let Some((l, f)) = full.split_once(',') {
        let (l, f) = (l.trim(), f.trim());
        if !f.is_empty() && !l.is_empty() {
            return Some(format!("{f} {l}"));
        }
    }
    Some(full.to_string())
}

fn format_journal(infos: &[Value]) -> Option<String> {
    for info in infos {
        if let Some(title) = info.get("journal_title").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty())
        {
            let mut parts = vec![title.to_string()];
            if let Some(vol) = info.get("journal_volume").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty())
            {
                parts.push(vol.to_string());
            }
            if let Some(year) = info.get("year").and_then(Value::as_i64) {
                parts.push(format!("({year})"));
            }
            let page = info
                .get("artid")
                .or_else(|| info.get("page_start"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty());
            if let Some(p) = page {
                parts.push(p.to_string());
            }
            return Some(parts.join(" "));
        }
        if let Some(free) =
            info.get("pubinfo_freetext").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty())
        {
            return Some(free.to_string());
        }
    }
    None
}

fn parse_hit(hit: &Value) -> Option<Publication> {
    let id = hit.get("id").and_then(|v| v.as_str().map(String::from).or_else(|| v.as_i64().map(|n| n.to_string())))?;
    let meta = hit.get("metadata")?;

    let raw_title = meta
        .get("titles")
        .and_then(Value::as_array)
        .and_then(|ts| ts.iter().find_map(|t| t.get("title").and_then(Value::as_str)))
        .map(str::trim)
        .filter(|s| !s.is_empty())?;
    let title = clean_title(raw_title);

    let authors = meta
        .get("authors")
        .and_then(Value::as_array)
        .map(|list| list.iter().filter_map(format_author).collect::<Vec<_>>())
        .unwrap_or_default();

    let date = meta
        .get("earliest_date")
        .or_else(|| meta.get("preprint_date"))
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
        .to_string();
    let year = date.get(..4).unwrap_or("").to_string();

    let first_arxiv = meta.get("arxiv_eprints").and_then(Value::as_array).and_then(|a| a.first());
    let arxiv = first_arxiv
        .and_then(|e| e.get("value"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);
    let arxiv_category = first_arxiv
        .and_then(|e| e.get("categories"))
        .and_then(Value::as_array)
        .and_then(|c| c.first())
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let journal = meta.get("publication_info").and_then(Value::as_array).and_then(|infos| format_journal(infos));
    let doi = meta
        .get("dois")
        .and_then(Value::as_array)
        .and_then(|ds| ds.iter().find_map(|d| d.get("value").and_then(Value::as_str)))
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let inspire = format!("https://inspirehep.net/literature/{id}");
    let bibtex = format!("https://inspirehep.net/api/literature/{id}?format=bibtex");
    let url = if let Some(ref d) = doi {
        format!("https://doi.org/{d}")
    } else if let Some(ref ax) = arxiv {
        format!("https://arxiv.org/abs/{ax}")
    } else {
        inspire.clone()
    };

    Some(Publication { id, title, authors, date, year, arxiv, arxiv_category, journal, doi, inspire, bibtex, url })
}

fn parse_response(data: &[u8]) -> Result<Vec<Publication>> {
    let v: Value = serde_json::from_slice(data).context("parsing INSPIRE-HEP JSON")?;
    let hits = v
        .pointer("/hits/hits")
        .and_then(Value::as_array)
        .context("INSPIRE-HEP response missing hits.hits")?;
    let mut items: Vec<Publication> = hits.iter().filter_map(parse_hit).collect();
    items.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| b.id.cmp(&a.id)));
    Ok(items)
}

fn fetch() -> Result<Vec<Publication>> {
    let agent = ureq::AgentBuilder::new().timeout(TIMEOUT).user_agent(USER_AGENT).build();
    let res = agent.get(API_URL).set("Accept", "application/json").call().context("querying INSPIRE-HEP")?;
    let mut data = Vec::new();
    res.into_reader().take(MAX_BYTES + 1).read_to_end(&mut data)?;
    if data.len() as u64 > MAX_BYTES {
        bail!("INSPIRE-HEP response too large");
    }
    parse_response(&data)
}

fn item_json(p: &Publication) -> Value {
    json!({
        "id": p.id,
        "title": p.title,
        "authors": p.authors,
        "date": p.date,
        "year": p.year,
        "arxiv": p.arxiv,
        "arxiv-category": p.arxiv_category,
        "journal": p.journal,
        "doi": p.doi,
        "inspire": p.inspire,
        "bibtex": p.bibtex,
        "url": p.url,
    })
}

/// Write build/publications.json. Offline (or on fetch failure), keep the
/// previous file if one exists, otherwise write an empty scaffold.
pub fn write(root: &Path, offline: bool) -> Result<()> {
    let out = root.join("build/publications.json");
    fs::create_dir_all(out.parent().unwrap())?;
    if offline {
        if !out.exists() {
            util::write_json(&out, &empty_json(), 1)?;
        }
        println!("publications: offline, not querying INSPIRE-HEP");
        return Ok(());
    }
    match fetch() {
        Ok(items) => {
            let result = json!({
                "fetched": Utc::now().format("%Y-%m-%d").to_string(),
                "author-bai": AUTHOR_BAI,
                "inspire-author": INSPIRE_AUTHOR_URL,
                "orcid": ORCID_ID,
                "items": items.iter().map(item_json).collect::<Vec<_>>(),
            });
            util::write_json(&out, &result, 2)?;
            println!("publications: {} papers from INSPIRE-HEP ({AUTHOR_BAI})", items.len());
            Ok(())
        }
        Err(e) => {
            eprintln!("publications: warning: INSPIRE-HEP fetch failed ({e:#}); keeping existing data");
            if !out.exists() {
                util::write_json(&out, &empty_json(), 1)?;
            }
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_latex_math_in_titles() {
        assert_eq!(
            clean_title(
                "NNLO QCD corrections to γγ → $ Q\\overline{Q} $ from Local Unitarity combined with Coulomb resummation and NLO EW effects"
            ),
            "NNLO QCD corrections to γγ → QQ\u{0304} from Local Unitarity combined with Coulomb resummation and NLO EW effects"
        );
        assert_eq!(
            clean_title("NNLO QCD corrections to $γγ\\rightarrow Q\\bar{Q}$ at $\\mathcal{O}(\\alpha_s^3)$"),
            "NNLO QCD corrections to γγ → QQ\u{0304} at 𝒪(α_s³)"
        );
        assert_eq!(clean_title("Plain title with no math"), "Plain title with no math");
    }

    #[test]
    fn parses_inspire_response() {
        let sample = br#"{
            "hits": {
                "hits": [
                    {
                        "id": "2970544",
                        "metadata": {
                            "titles": [{"title": "NNLO QCD corrections to $\\gamma\\gamma \\to Q\\overline{Q}$"}],
                            "authors": [
                                {"first_name": "Zeno", "last_name": "Capatti", "full_name": "Capatti, Zeno"},
                                {"full_name": "Huber, Lucien"}
                            ],
                            "earliest_date": "2025-09-16",
                            "arxiv_eprints": [{"value": "2509.13439", "categories": ["hep-ph"]}],
                            "publication_info": [{"journal_title": "JHEP", "journal_volume": "03", "year": 2026, "artid": "068"}],
                            "dois": [{"value": "10.1007/JHEP03(2026)068"}]
                        }
                    },
                    {
                        "id": "3226961",
                        "metadata": {
                            "titles": [{"title": "The KLN theorem meets collinear factorisation"}],
                            "authors": [{"first_name": "Zeno", "last_name": "Capatti"}, {"first_name": "Lucien", "last_name": "Huber"}],
                            "earliest_date": "2026-11-09",
                            "arxiv_eprints": [{"value": "2611.13184", "categories": ["hep-ph", "hep-th"]}]
                        }
                    }
                ]
            }
        }"#;
        let items = parse_response(sample).unwrap();
        assert_eq!(items.len(), 2);
        // Sorted newest first.
        assert_eq!(items[0].id, "3226961");
        assert_eq!(items[0].url, "https://arxiv.org/abs/2611.13184");
        assert_eq!(items[0].journal, None);
        assert_eq!(items[1].id, "2970544");
        assert_eq!(items[1].title, "NNLO QCD corrections to γγ → QQ\u{0304}");
        assert_eq!(items[1].authors, vec!["Zeno Capatti", "Lucien Huber"]);
        assert_eq!(items[1].journal.as_deref(), Some("JHEP 03 (2026) 068"));
        assert_eq!(items[1].url, "https://doi.org/10.1007/JHEP03(2026)068");
    }
}
