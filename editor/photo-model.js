// Lossless parser and serializer connecting Typst photo/album markup and the
// /edit/ visual Photos storyboard panel. Zero browser dependencies so unit
// tests run directly in Node.

function findMatching(src, start, openChar, closeChar) {
  let i = start;
  let depth = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      i = nl === -1 ? src.length : nl + 1;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      let cDepth = 1;
      i += 2;
      while (i < src.length && cDepth > 0) {
        if (src[i] === "/" && src[i + 1] === "*") { cDepth++; i += 2; }
        else if (src[i] === "*" && src[i + 1] === "/") { cDepth--; i += 2; }
        else i++;
      }
      continue;
    }
    if (ch === '"') {
      i++;
      while (i < src.length) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === '"') { i++; break; }
        i++;
      }
      continue;
    }
    if (ch === "\\" && openChar === "[") {
      i += 2;
      continue;
    }
    if (ch === "`") {
      let ticks = 0;
      while (src[i + ticks] === "`") ticks++;
      const end = src.indexOf("`".repeat(ticks), i + ticks);
      i = end === -1 ? src.length : end + ticks;
      continue;
    }
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  return -1;
}

function skipWsAndComments(src, i) {
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }
    if (src[i] === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      i = nl === -1 ? src.length : nl + 1;
      continue;
    }
    if (src[i] === "/" && src[i + 1] === "*") {
      let cDepth = 1;
      i += 2;
      while (i < src.length && cDepth > 0) {
        if (src[i] === "/" && src[i + 1] === "*") { cDepth++; i += 2; }
        else if (src[i] === "*" && src[i + 1] === "/") { cDepth--; i += 2; }
        else i++;
      }
      continue;
    }
    break;
  }
  return i;
}

function splitTopLevelArgs(inner) {
  const args = [];
  let i = 0;
  let start = 0;
  while (i < inner.length) {
    const ch = inner[i];
    if (ch === "/" && inner[i + 1] === "/") {
      const nl = inner.indexOf("\n", i + 2);
      i = nl === -1 ? inner.length : nl + 1;
      continue;
    }
    if (ch === "/" && inner[i + 1] === "*") {
      let d = 1;
      i += 2;
      while (i < inner.length && d > 0) {
        if (inner[i] === "/" && inner[i + 1] === "*") { d++; i += 2; }
        else if (inner[i] === "*" && inner[i + 1] === "/") { d--; i += 2; }
        else i++;
      }
      continue;
    }
    if (ch === '"') {
      i++;
      while (i < inner.length) {
        if (inner[i] === "\\") { i += 2; continue; }
        if (inner[i] === '"') { i++; break; }
        i++;
      }
      continue;
    }
    if (ch === "[") {
      const end = findMatching(inner, i, "[", "]");
      i = end === -1 ? inner.length : end;
      continue;
    }
    if (ch === "(") {
      const end = findMatching(inner, i, "(", ")");
      i = end === -1 ? inner.length : end;
      continue;
    }
    if (ch === "{") {
      const end = findMatching(inner, i, "{", "}");
      i = end === -1 ? inner.length : end;
      continue;
    }
    if (ch === "$") {
      const end = inner.indexOf("$", i + 1);
      i = end === -1 ? inner.length : end + 1;
      continue;
    }
    if (ch === ",") {
      const raw = inner.slice(start, i);
      const lead = raw.length - raw.trimStart().length;
      const trimmed = raw.trim();
      if (trimmed) args.push({ text: trimmed, from: start + lead, to: start + lead + trimmed.length });
      i++;
      start = i;
      continue;
    }
    i++;
  }
  const raw = inner.slice(start);
  const lead = raw.length - raw.trimStart().length;
  const trimmed = raw.trim();
  if (trimmed) args.push({ text: trimmed, from: start + lead, to: start + lead + trimmed.length });
  return args;
}

function unquoteString(s) {
  const t = s.trim();
  if (t.length < 2 || t[0] !== '"' || t[t.length - 1] !== '"') return null;
  try { return JSON.parse(t); } catch { return t.slice(1, -1); }
}

function unwrapContent(s) {
  const t = s.trim();
  if (t.length >= 2 && t[0] === "[" && t[t.length - 1] === "]") {
    return t.slice(1, -1);
  }
  return unquoteString(t) ?? t;
}

function parseNamedArg(argText) {
  const m = /^([a-zA-Z_][\w-]*)\s*:\s*([\s\S]*)$/.exec(argText);
  if (!m) return null;
  return { name: m[1], value: m[2].trim(), valueOffset: m[0].length - m[2].length };
}

export function formatCaptionContent(text) {
  const s = String(text ?? "");
  return s.replace(/\r\n/g, "\n").trim();
}

function findAlbumHeader(src) {
  const m = /#show:\s*album\.with\(/.exec(src);
  if (!m) return null;
  const argsStart = m.index + m[0].length - 1;
  const end = findMatching(src, argsStart, "(", ")");
  if (end === -1) return null;
  const inner = src.slice(argsStart + 1, end - 1);
  const args = splitTopLevelArgs(inner);
  const header = {
    from: m.index,
    to: end,
    argsStart: argsStart + 1,
    argsEnd: end - 1,
    title: "",
    date: "",
    location: "",
    summary: "",
    cover: "",
    draft: false,
    tagsRaw: null,
    extraArgs: [],
  };
  for (const a of args) {
    const named = parseNamedArg(a.text);
    if (!named) { header.extraArgs.push(a.text); continue; }
    switch (named.name) {
      case "title": header.title = unwrapContent(named.value); break;
      case "date": header.date = unquoteString(named.value) ?? named.value; break;
      case "location": header.location = unquoteString(named.value) ?? named.value; break;
      case "summary": header.summary = unquoteString(named.value) ?? named.value; break;
      case "cover": header.cover = unquoteString(named.value) ?? named.value; break;
      case "draft": header.draft = named.value === "true"; break;
      case "tags": header.tagsRaw = named.value; break;
      default: header.extraArgs.push(a.text);
    }
  }
  return header;
}

function parseTupleOrFile(arg, baseOffset) {
  const t = arg.text.trim();
  const strVal = unquoteString(t);
  if (strVal !== null) {
    return { file: strVal, caption: "", weight: 1, captionSpan: null, argFrom: baseOffset + arg.from, argTo: baseOffset + arg.to, isTuple: false, isDict: false };
  }
  if (t.startsWith("(") && t.endsWith(")")) {
    const innerStart = baseOffset + arg.from + 1;
    const inner = t.slice(1, -1);
    const parts = splitTopLevelArgs(inner);
    if (parts.length >= 1) {
      // Dictionary item: (file: "x.webp", caption: [...], weight: 2)
      const firstNamed = parseNamedArg(parts[0].text);
      if (firstNamed) {
        let file = null, caption = "", weight = 1, captionSpan = null;
        for (const p of parts) {
          const n = parseNamedArg(p.text);
          if (!n) continue;
          if (n.name === "file") file = unquoteString(n.value);
          else if (n.name === "caption") {
            caption = n.value === "none" ? "" : unwrapContent(n.value);
            captionSpan = {
              from: innerStart + p.from + n.valueOffset,
              to: innerStart + p.to,
              kind: n.value.startsWith("[") ? "content" : "string",
            };
          } else if (n.name === "weight") {
            const w = Number(n.value);
            if (Number.isFinite(w) && w > 0) weight = w;
          }
        }
        if (file !== null) {
          return { file, caption, weight, captionSpan, argFrom: baseOffset + arg.from, argTo: baseOffset + arg.to, isTuple: true, isDict: true };
        }
      }
      const file = unquoteString(parts[0].text);
      if (file !== null) {
        if (parts.length >= 2) {
          const capPart = parts[1];
          const rawCap = capPart.text.trim();
          const spanFrom = innerStart + capPart.from;
          const spanTo = innerStart + capPart.to;
          return {
            file,
            caption: unwrapContent(rawCap),
            weight: 1,
            captionSpan: { from: spanFrom, to: spanTo, kind: rawCap.startsWith("[") ? "content" : "string" },
            argFrom: baseOffset + arg.from,
            argTo: baseOffset + arg.to,
            isTuple: true,
            isDict: false,
          };
        }
        return { file, caption: "", weight: 1, captionSpan: null, argFrom: baseOffset + arg.from, argTo: baseOffset + arg.to, isTuple: true, isDict: false };
      }
    }
  }
  return null;
}

function hasControlFlowWrappingPhotos(src) {
  // Flag #for / #let / #if blocks that appear to contain photo calls.
  return /#(?:for|if|let)\b[\s\S]{0,400}\b(?:shot|photo|pair|gallery|collage|automosaic|spread|filmstrip|stagger|contact-sheet|compare)\s*\(/.test(src);
}

export function parsePhotoDocument(src, isAlbum = false) {
  const header = isAlbum ? findAlbumHeader(src) : null;
  const items = [];
  const blocks = [];
  let i = header ? header.to : 0;
  let idCounter = 1;
  let editableLayout = isAlbum && !!header && !hasControlFlowWrappingPhotos(src);

  while (i < src.length) {
    if (src[i] === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      i = nl === -1 ? src.length : nl + 1;
      continue;
    }
    if (src[i] === "/" && src[i + 1] === "*") {
      let d = 1;
      i += 2;
      while (i < src.length && d > 0) {
        if (src[i] === "/" && src[i + 1] === "*") { d++; i += 2; }
        else if (src[i] === "*" && src[i + 1] === "/") { d--; i += 2; }
        else i++;
      }
      continue;
    }
    if (src[i] === '"') {
      i++;
      while (i < src.length) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === '"') { i++; break; }
        i++;
      }
      continue;
    }
    if (src[i] === "`") {
      let ticks = 0;
      while (src[i + ticks] === "`") ticks++;
      const end = src.indexOf("`".repeat(ticks), i + ticks);
      i = end === -1 ? src.length : end + ticks;
      continue;
    }
    if (src[i] === "#") {
      const rest = src.slice(i);
      const callMatch = /^#(shot|photo|pair|gallery|automosaic|filmstrip|stagger|contact-sheet|compare)\(/.exec(rest);
      if (callMatch) {
        const name = callMatch[1];
        const parenStart = i + name.length + 1;
        const parenEnd = findMatching(src, parenStart, "(", ")");
        if (parenEnd === -1) { editableLayout = false; break; }
        let fullEnd = parenEnd;
        const inner = src.slice(parenStart + 1, parenEnd - 1);
        const args = splitTopLevelArgs(inner);

        if (name === "shot" || name === "photo") {
          let trailingCap = null;
          let trailingSpan = null;
          if (src[parenEnd] === "[") {
            const bracketEnd = findMatching(src, parenEnd, "[", "]");
            if (bracketEnd !== -1) {
              fullEnd = bracketEnd;
              trailingCap = src.slice(parenEnd + 1, bracketEnd - 1);
              trailingSpan = { from: parenEnd, to: bracketEnd, kind: "content" };
            }
          }
          const posArgs = [];
          let wide = false;
          let namedCap = null;
          let namedCapSpan = null;
          for (const a of args) {
            const named = parseNamedArg(a.text);
            if (!named) { posArgs.push(a); continue; }
            if (named.name === "wide") wide = named.value === "true";
            if (named.name === "caption") {
              namedCap = named.value === "none" ? "" : unwrapContent(named.value);
              const absFrom = parenStart + 1 + a.from + named.valueOffset;
              const absTo = parenStart + 1 + a.to;
              namedCapSpan = { from: absFrom, to: absTo, kind: named.value.startsWith("[") ? "content" : "string" };
            }
          }
          const file = posArgs.length ? unquoteString(posArgs[0].text) : null;
          if (file !== null) {
            const blockIdx = blocks.length;
            const caption = trailingCap !== null ? trailingCap : (namedCap ?? "");
            const captionSpan = trailingSpan ?? namedCapSpan;
            const item = {
              id: `p${idCounter++}`,
              file,
              caption: caption.trim(),
              layout: wide ? "wide" : "normal",
              from: i,
              to: fullEnd,
              sourceKind: name,
              blockIdx,
              captionSpan,
              parenEnd,
              argsEnd: parenEnd - 1,
            };
            items.push(item);
            blocks.push({ kind: name, from: i, to: fullEnd, itemIndices: [items.length - 1] });
          } else {
            editableLayout = false;
          }
          i = fullEnd;
          continue;
        }

        if (["pair", "gallery", "automosaic", "filmstrip", "stagger", "contact-sheet", "compare"].includes(name)) {
          const posArgs = [];
          let hasCols = false;
          let variant = 1;
          for (const a of args) {
            const named = parseNamedArg(a.text);
            if (!named) posArgs.push(a);
            else if (named.name === "cols" && named.value !== "auto") hasCols = true;
            else if (named.name === "variant") {
              const v = Number(named.value);
              if (Number.isFinite(v) && v >= 1) variant = Math.floor(v);
            }
          }
          const parsedEntries = posArgs.map(a => parseTupleOrFile(a, parenStart + 1)).filter(Boolean);
          const blockIdx = blocks.length;
          const indices = [];
          const mappedLayout = name === "pair" ? "pair"
            : name === "compare" ? "compare"
            : name === "gallery" ? (hasCols ? "grid" : "mosaic")
            : name === "contact-sheet" ? "contact"
            : name;
          if (parsedEntries.length) {
            for (const entry of parsedEntries) {
              const item = {
                id: `p${idCounter++}`,
                file: entry.file,
                caption: entry.caption.trim(),
                weight: entry.weight || 1,
                variant: name === "automosaic" ? variant : 1,
                layout: mappedLayout,
                pairGroup: (name === "pair" || name === "compare") ? blockIdx : null,
                from: i,
                to: parenEnd,
                sourceKind: name,
                blockIdx,
                captionSpan: entry.captionSpan,
                argFrom: entry.argFrom,
                argTo: entry.argTo,
                isTuple: entry.isTuple,
                isDict: entry.isDict,
              };
              indices.push(items.length);
              items.push(item);
            }
          } else if (["gallery", "automosaic", "filmstrip", "stagger", "contact-sheet"].includes(name)) {
            // Bare multi-photo call expands manifest photos automatically.
            editableLayout = false;
          }
          blocks.push({ kind: name, from: i, to: parenEnd, itemIndices: indices });
          i = parenEnd;
          continue;
        }
      }
    }
    i++;
  }

  // Build prose segments anchored to header and photo blocks.
  let prefix = header ? src.slice(0, header.to) : "";
  const bodyStart = header ? header.to : 0;
  let intro = "";
  const attachedProse = new Map(); // afterItemIdx -> string
  let outro = "";
  if (blocks.length === 0) {
    intro = src.slice(bodyStart).trim();
  } else {
    intro = src.slice(bodyStart, blocks[0].from).trim();
    for (let b = 0; b < blocks.length - 1; b++) {
      const gap = src.slice(blocks[b].to, blocks[b + 1].from).trim();
      if (gap) {
        const lastIdx = blocks[b].itemIndices[blocks[b].itemIndices.length - 1];
        if (lastIdx !== undefined) {
          const prev = attachedProse.get(lastIdx);
          attachedProse.set(lastIdx, prev ? prev + "\n\n" + gap : gap);
        }
      }
    }
    outro = src.slice(blocks[blocks.length - 1].to).trim();
  }

  return {
    isAlbum,
    header,
    items,
    blocks,
    prefix,
    intro,
    attachedProse,
    outro,
    editableLayout,
  };
}

export function serializeAlbumHeader(src, headerUpdates) {
  const existing = findAlbumHeader(src);
  if (!existing) return src;
  const h = { ...existing, ...headerUpdates };
  const lines = [];
  lines.push(`  title: [${formatCaptionContent(h.title)}],`);
  if (String(h.date || "").trim()) lines.push(`  date: ${JSON.stringify(String(h.date).trim())},`);
  if (String(h.location || "").trim()) lines.push(`  location: ${JSON.stringify(String(h.location).trim())},`);
  if (String(h.summary || "").trim()) lines.push(`  summary: ${JSON.stringify(String(h.summary).trim())},`);
  if (String(h.cover || "").trim()) lines.push(`  cover: ${JSON.stringify(String(h.cover).trim())},`);
  if (h.tagsRaw !== null && h.tagsRaw !== undefined) lines.push(`  tags: ${h.tagsRaw},`);
  for (const extra of h.extraArgs) lines.push(`  ${extra},`);
  if (h.draft) lines.push(`  draft: true,`);
  const replacement = `#show: album.with(\n${lines.join("\n")}\n)`;
  return src.slice(0, existing.from) + replacement + src.slice(existing.to);
}

function renderItemTuple(item) {
  const cap = formatCaptionContent(item.caption);
  if (!cap) return JSON.stringify(item.file);
  return `(${JSON.stringify(item.file)}, [${cap}])`;
}

function isTwoUp(layout) {
  return layout === "pair" || layout === "compare";
}

function cleanupLonePairs(items) {
  const counts = new Map();
  for (const it of items) {
    if (isTwoUp(it.layout) && it.pairGroup !== null && it.pairGroup !== undefined) {
      counts.set(it.pairGroup, (counts.get(it.pairGroup) || 0) + 1);
    }
  }
  for (const it of items) {
    if (isTwoUp(it.layout) && it.pairGroup !== null && it.pairGroup !== undefined && counts.get(it.pairGroup) < 2) {
      it.layout = "normal";
      it.pairGroup = null;
    }
  }
}

export function applyLayoutChange(items, idx, layout) {
  const next = items.map(it => ({ ...it }));
  const target = next[idx];
  if (!target) return next;

  const usedGroups = new Set(next.map(it => it.pairGroup).filter(g => g !== null && g !== undefined));
  let freshGroup = 1;
  while (usedGroups.has(freshGroup)) freshGroup++;

  if (isTwoUp(layout)) {
    if (target.layout === layout) {
      target.layout = "normal";
      target.pairGroup = null;
      cleanupLonePairs(next);
      return next;
    }
    if (next.length < 2) return next;
    const right = idx + 1 < next.length ? next[idx + 1] : null;
    const left = idx - 1 >= 0 ? next[idx - 1] : null;
    const partner = (right && !isTwoUp(right.layout)) ? right
      : (left && !isTwoUp(left.layout)) ? left
      : right ?? left;
    if (!partner) return next;
    const groupId = (partner.layout === layout && partner.pairGroup !== null && partner.pairGroup !== undefined)
      ? partner.pairGroup
      : freshGroup;
    target.layout = layout;
    target.pairGroup = groupId;
    partner.layout = layout;
    partner.pairGroup = groupId;
    cleanupLonePairs(next);
    return next;
  }

  target.layout = layout;
  target.pairGroup = null;
  if (layout === "automosaic" && !target.variant) target.variant = 1;
  cleanupLonePairs(next);
  return next;
}

export function applyAlbumPreset(items, preset) {
  const mapped = preset === "essay" ? "normal" : preset;
  return items.map(it => ({
    ...it,
    layout: mapped,
    pairGroup: null,
    variant: mapped === "automosaic" ? (it.variant || 1) : 1,
  }));
}

function renderWeightedItem(item) {
  const cap = formatCaptionContent(item.caption);
  const w = Number(item.weight || 1);
  if (w !== 1) {
    const parts = [`file: ${JSON.stringify(item.file)}`];
    if (cap) parts.push(`caption: [${cap}]`);
    parts.push(`weight: ${w}`);
    return `(${parts.join(", ")})`;
  }
  return renderItemTuple(item);
}

function syncAlbumImports(prefix, usedNames) {
  const base = ["album", "shot", "pair", "gallery"];
  const all = [...new Set([...base, ...usedNames])];
  return prefix.replace(/#import\s+["']\/lib\/album\.typ["']\s*:\s*[^\n]+/, `#import "/lib/album.typ": ${all.join(", ")}`);
}

export function serializePhotoItems(parsed, items) {
  const chunks = [];
  const usedImports = new Set();
  if (parsed.intro) chunks.push(parsed.intro);

  let i = 0;
  while (i < items.length) {
    const cur = items[i];
    if (cur.layout === "pair" || cur.layout === "compare") {
      const layout = cur.layout;
      const groupId = cur.pairGroup ?? null;
      const group = [];
      if (groupId !== null) {
        while (i < items.length && items[i].layout === layout && (items[i].pairGroup ?? null) === groupId) {
          group.push(items[i++]);
        }
      } else {
        while (i < items.length && items[i].layout === layout && (items[i].pairGroup ?? null) === null && group.length < 2) {
          group.push(items[i++]);
        }
      }
      if (group.length === 1) {
        const cap = formatCaptionContent(group[0].caption);
        chunks.push(`#shot(${JSON.stringify(group[0].file)})[${cap}]`);
      } else {
        usedImports.add(layout);
        chunks.push(`#${layout}(\n${group.map(it => `  ${renderItemTuple(it)},`).join("\n")}\n)`);
      }
      for (const g of group) {
        const prose = g.proseAfter || "";
        if (prose) chunks.push(prose);
      }
      continue;
    }
    if (cur.layout === "mosaic") {
      const group = [];
      while (i < items.length && items[i].layout === "mosaic") group.push(items[i++]);
      usedImports.add("gallery");
      chunks.push(`#gallery(\n${group.map(it => `  ${renderItemTuple(it)},`).join("\n")}\n)`);
      for (const g of group) {
        const prose = g.proseAfter || "";
        if (prose) chunks.push(prose);
      }
      continue;
    }
    if (cur.layout === "automosaic") {
      const group = [];
      const variant = cur.variant || 1;
      while (i < items.length && items[i].layout === "automosaic") group.push(items[i++]);
      usedImports.add("automosaic");
      const vLine = variant > 1 ? `  variant: ${variant},\n` : "";
      chunks.push(`#automosaic(\n${group.map(it => `  ${renderWeightedItem(it)},`).join("\n")}\n${vLine})`);
      for (const g of group) {
        const prose = g.proseAfter || "";
        if (prose) chunks.push(prose);
      }
      continue;
    }
    if (cur.layout === "grid") {
      const group = [];
      while (i < items.length && items[i].layout === "grid") group.push(items[i++]);
      usedImports.add("gallery");
      const cols = Math.min(3, Math.max(2, group.length));
      chunks.push(`#gallery(\n${group.map(it => `  ${renderItemTuple(it)},`).join("\n")}\n  cols: ${cols},\n)`);
      for (const g of group) {
        const prose = g.proseAfter || "";
        if (prose) chunks.push(prose);
      }
      continue;
    }
    if (cur.layout === "filmstrip" || cur.layout === "stagger" || cur.layout === "contact") {
      const fnName = cur.layout === "contact" ? "contact-sheet" : cur.layout;
      const layout = cur.layout;
      const group = [];
      while (i < items.length && items[i].layout === layout) group.push(items[i++]);
      usedImports.add(fnName);
      chunks.push(`#${fnName}(\n${group.map(it => `  ${renderItemTuple(it)},`).join("\n")}\n)`);
      for (const g of group) {
        const prose = g.proseAfter || "";
        if (prose) chunks.push(prose);
      }
      continue;
    }
    const cap = formatCaptionContent(cur.caption);
    const wideAttr = cur.layout === "wide" ? ", wide: true" : "";
    chunks.push(`#shot(${JSON.stringify(cur.file)}${wideAttr})[${cap}]`);
    if (cur.proseAfter) chunks.push(cur.proseAfter);
    i++;
  }

  if (parsed.outro) chunks.push(parsed.outro);
  const body = chunks.join("\n\n");
  const prefix = parsed.isAlbum ? syncAlbumImports(parsed.prefix, usedImports) : parsed.prefix;
  return prefix + (body ? "\n\n" + body : "") + "\n";
}

// Re-attach preserved interleaved prose to items before reordering/serializing.
export function attachProseToItems(parsed) {
  return parsed.items.map((item, idx) => ({
    ...item,
    proseAfter: parsed.attachedProse.get(idx) || "",
  }));
}

export function patchSingleCaption(src, item, newCaption) {
  const cap = formatCaptionContent(newCaption);
  if (item.sourceKind === "shot") {
    if (item.captionSpan) {
      return src.slice(0, item.captionSpan.from) + `[${cap}]` + src.slice(item.captionSpan.to);
    }
    return src.slice(0, item.parenEnd) + `[${cap}]` + src.slice(item.parenEnd);
  }
  if (item.sourceKind === "photo") {
    if (item.captionSpan) {
      const repl = cap ? `[${cap}]` : "none";
      return src.slice(0, item.captionSpan.from) + repl + src.slice(item.captionSpan.to);
    }
    if (!cap) return src;
    const before = src.slice(0, item.argsEnd).trimEnd();
    const comma = before.endsWith("(") || before.endsWith(",") ? "" : ", ";
    return before + `${comma}caption: [${cap}]` + src.slice(item.argsEnd);
  }
  if (["pair", "gallery", "automosaic", "filmstrip", "stagger", "contact-sheet", "compare"].includes(item.sourceKind)) {
    let repl;
    if (item.sourceKind === "automosaic" && (item.weight || 1) !== 1) {
      const parts = [`file: ${JSON.stringify(item.file)}`];
      if (cap) parts.push(`caption: [${cap}]`);
      parts.push(`weight: ${item.weight}`);
      repl = `(${parts.join(", ")})`;
    } else {
      repl = cap ? `(${JSON.stringify(item.file)}, [${cap}])` : JSON.stringify(item.file);
    }
    return src.slice(0, item.argFrom) + repl + src.slice(item.argTo);
  }
  return src;
}

export function patchSingleWide(src, item, wide) {
  if (item.sourceKind !== "shot" && item.sourceKind !== "photo") return src;
  const callEnd = item.parenEnd;
  const openIdx = src.indexOf("(", item.from);
  if (openIdx === -1 || openIdx >= callEnd) return src;
  const inner = src.slice(openIdx + 1, callEnd - 1);
  const args = splitTopLevelArgs(inner);
  const next = [];
  let sawWide = false;
  for (const a of args) {
    const named = parseNamedArg(a.text);
    if (named && named.name === "wide") {
      sawWide = true;
      if (wide) next.push("wide: true");
    } else {
      next.push(a.text);
    }
  }
  if (wide && !sawWide) next.push("wide: true");
  return src.slice(0, openIdx + 1) + next.join(", ") + src.slice(callEnd - 1);
}

export function removePhotoItem(src, item, parsed) {
  if (item.sourceKind === "shot" || item.sourceKind === "photo") {
    let from = item.from;
    let to = item.to;
    while (from > 0 && src[from - 1] === "\n" && (from - 1 === 0 || src[from - 2] === "\n")) from--;
    if (src[to] === "\n") to++;
    return src.slice(0, from) + src.slice(to);
  }
  const block = parsed.blocks[item.blockIdx];
  if (!block) return src;
  const remaining = block.itemIndices.filter(idx => parsed.items[idx].id !== item.id).map(idx => parsed.items[idx]);
  if (!remaining.length) {
    let from = block.from;
    let to = block.to;
    if (src[to] === "\n") to++;
    return src.slice(0, from) + src.slice(to);
  }
  const repl = `#${block.kind}(\n${remaining.map(it => `  ${renderItemTuple(it)},`).join("\n")}\n)`;
  return src.slice(0, block.from) + repl + src.slice(block.to);
}

export function ensurePhotosImport(src, isAlbum = false) {
  if (isAlbum) return { from: 0, insert: "" };
  if (/^#import\s+["']\/lib\/(?:photos|album)\.typ["']/m.test(src)) {
    return { from: 0, insert: "" };
  }
  const lines = src.split("\n");
  let lastImportEnd = 0;
  let offset = 0;
  for (const line of lines) {
    if (/^#import\b/.test(line.trim())) lastImportEnd = offset + line.length + 1;
    offset += line.length + 1;
  }
  return { from: lastImportEnd, insert: '#import "/lib/photos.typ": photo, gallery\n' };
}

export function insertPhotosSnippet(entries, isAlbum = false) {
  if (!entries.length) return "";
  if (isAlbum) {
    return entries.map(e => {
      const cap = formatCaptionContent(e.caption || "");
      return `#shot(${JSON.stringify(e.file)})[${cap}]`;
    }).join("\n") + "\n";
  }
  if (entries.length === 1) {
    const e = entries[0];
    const cap = formatCaptionContent(e.caption || "");
    return cap
      ? `#photo(${JSON.stringify(e.file)}, caption: [${cap}])`
      : `#photo(${JSON.stringify(e.file)})`;
  }
  return `#gallery(\n${entries.map(e => `  ${renderItemTuple({ file: e.file, caption: e.caption || "" })},`).join("\n")}\n)`;
}

// Find string-literal photo references in source (for inline CodeMirror thumbnails).
export function scanPhotoRefs(src, rangeFrom = 0, rangeTo = src.length) {
  const refs = [];
  const callRe = /#(?:shot|photo|pair|gallery|collage|automosaic|spread|filmstrip|stagger|contact-sheet|compare)\(/g;
  let m;
  while ((m = callRe.exec(src)) !== null) {
    const parenStart = m.index + m[0].length - 1;
    const parenEnd = findMatching(src, parenStart, "(", ")");
    if (parenEnd === -1 || parenEnd < rangeFrom) continue;
    if (m.index > rangeTo) break;
    const inner = src.slice(parenStart + 1, parenEnd - 1);
    const strRe = /"([^"\\]+\.(?:webp|jpe?g|png|gif|avif))"/gi;
    let sm;
    while ((sm = strRe.exec(inner)) !== null) {
      const from = parenStart + 1 + sm.index;
      const to = from + sm[0].length;
      if (to < rangeFrom || from > rangeTo) continue;
      refs.push({ file: sm[1], from, to });
    }
  }
  return refs;
}
