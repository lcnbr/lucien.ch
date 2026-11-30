import { typst } from "./vendor/codemirror.js";

const parser = typst().language.parser;
const byPath = new Map();
const separators = new Set(["LeftParen", "RightParen", "Comma", "Space", "LineComment", "BlockComment"]);

// Resolve the literal destination of a garden link. Imported heading and block
// links name the anchor first and the owning page in the page: argument.
export function noteTarget(node, slice) {
  const name = node.firstChild, hash = node.prevSibling;
  if (node.name !== "FuncCall" || name?.name !== "Ident" || hash?.name !== "Hash" ||
      slice(name.from, name.to) !== "n") return null;
  const args = node.getChild("Args");
  if (!args?.getChild("RightParen")) return null;

  let page;
  const positional = [];
  for (let arg = args.firstChild; arg; arg = arg.nextSibling) {
    if (separators.has(arg.name)) continue;
    if (arg.name === "Named") {
      const key = arg.firstChild;
      if (key?.name !== "Ident" || slice(key.from, key.to) !== "page") continue;
      const value = arg.lastChild;
      if (value.name === "Label") page = slice(value.from + 1, value.to - 1);
      else if (value.name !== "None") return null;
    } else {
      if (arg.name === "ContentBlock" && arg.lastChild?.name !== "RightBracket") return null;
      positional.push(arg);
    }
  }
  if (positional.length !== 2 || positional[0].name !== "Label") return null;
  const target = positional[0];
  return page ?? slice(target.from + 1, target.to - 1);
}

// Only parse a source when it could contain the requested literal. Keep just
// the first location per destination, so repeated links produce one backlink.
export function backlinksTo(sources, currentPath, slug) {
  if (!slug) return [];
  const rows = [], label = "<" + slug + ">";
  for (const [path, source] of sources) {
    if (path === currentPath) continue;
    let cached = byPath.get(path);
    if (cached?.source !== source) {
      if (!source.includes(label) || !source.includes("#n(")) continue;
      const first = new Map();
      const slice = (from, to) => source.slice(from, to);
      parser.parse(source).iterate({
        enter(ref) {
          if (ref.name !== "FuncCall") return;
          const node = ref.node;
          const target = noteTarget(node, slice);
          if (target && !first.has(target)) first.set(target, node.prevSibling.from);
        },
      });
      cached = { source, first };
      byPath.set(path, cached);
    }
    const from = cached.first.get(slug);
    if (from !== undefined) rows.push({ path, from });
  }
  return rows;
}
