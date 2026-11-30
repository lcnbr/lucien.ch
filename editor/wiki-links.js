import {
  EditorView, LSPPlugin, Prec, autocompletion, insertBracket, isolateHistory, pickedCompletion,
  serverCompletionSource, syntaxTree, typstCompletionSource,
} from "./vendor/codemirror.js";

const proseNodes = new Set(["Text", "Markup", "Strong", "Emph", "Heading", "ListItem", "EnumItem", "TermItem", "Typst"]);

function wikiQuery(state, pos) {
  if (state.selection.ranges.length !== 1 || !state.selection.main.empty) return null;
  const line = state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const match = /\[\[([^\[\]|]*)(?:\|([^\[\]]*))?$/.exec(before);
  if (!match) return null;
  const from = line.from + match.index;
  const tree = syntaxTree(state);
  const bracket = tree.resolveInner(from, 1);
  if (bracket.name !== "Text") return null;
  for (let node = bracket.parent; node; node = node.parent) {
    if (!proseNodes.has(node.name)) return null;
  }
  // The same source can contain imports, metadata and many code examples.
  // Only offer note links in prose following the page's template.
  let inBody = false;
  for (let node = tree.topNode.firstChild; node && node.to <= from; node = node.nextSibling) {
    // An unfinished string after a binding/import can recover as a
    // zero-width error and then (potentially multiline) ordinary markup.
    if (node.name === "Error" && node.from === node.to) {
      let next = node.nextSibling;
      if (next?.name === "Space") next = next.nextSibling;
      if (next?.name === "SmartQuote" && state.sliceDoc(next.from, next.to) === '"') return null;
    }
    if (node.name !== "ShowRule") continue;
    const func = node.getChild("FuncCall")?.getChild("FieldAccess");
    if (func && ["note.with", "page.with"].includes(state.sliceDoc(func.from, func.to))) inBody = true;
  }
  return inBody ? { from, title: match[1].trim(), alias: match[2]?.trim() } : null;
}

function searchText(text) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[-_\s]+/g, " ").trim();
}

export function wikiLinks({ notes, createNote, importChange, literalMarkup }) {
  function insertLink(view, query, end, note, option) {
    const { state } = view;
    const { from } = query;
    const text = "#n(<" + note.slug + ">)[" + literalMarkup(query.alias || note.title) + "]";
    const changes = state.changes([importChange(state, from) ?? [], { from, to: end, insert: text }]);
    const annotations = [isolateHistory.of("full")];
    if (option) annotations.push(pickedCompletion.of(option));
    view.dispatch({
      changes,
      selection: { anchor: changes.mapPos(end, 1) },
      userEvent: "input.complete",
      annotations,
      scrollIntoView: true,
    });
  }

  function apply(view, option, from, to) {
    const query = wikiQuery(view.state, to);
    if (!query || query.from !== from) return;
    const note = option.note ?? createNote(query.title);
    if (!note) return;
    // Consume only closers inserted by CodeMirror. insertBracket steps over
    // a tracked pair and gives us its new state without changing the editor.
    let state = view.state, end = to;
    while (end < to + 2 && state.selection.main.head === end && state.sliceDoc(end, end + 1) === "]") {
      const next = insertBracket(state, "]");
      if (!next) break;
      state = next.state;
      end++;
    }
    insertLink(view, query, end, note, option);
  }

  // Typing the closing brackets explicitly accepts an exact, unique target.
  // Run before CodeMirror's bracket handler, which may step over a paired ].
  const closeLink = EditorView.inputHandler.of((view, from, to, text) => {
    const { state } = view;
    if (text !== "]" || from !== to || state.readOnly || view.composing ||
        state.selection.main.head !== from || from < 1 || state.sliceDoc(from - 1, from) !== "]") return false;
    const query = wikiQuery(state, from - 1);
    if (!query?.title) return false;
    const key = query.title.toLowerCase();
    const exact = [...notes()].filter(note => note.title.toLowerCase() === key || note.slug.toLowerCase() === key);
    if (exact.length !== 1) return false;
    const end = insertBracket(state, "]") ? from + 1 : from;
    insertLink(view, query, end, exact[0]);
    return true;
  });

  function suggestions(context) {
    const query = wikiQuery(context.state, context.pos);
    if (!query) return null;
    const key = searchText(query.title), words = key.split(" ");
    const options = [];
    for (const note of notes()) {
      const title = searchText(note.title), slug = searchText(note.slug);
      const searchable = title + " " + slug;
      if (words.every(word => searchable.includes(word))) {
        const rank = title === key || slug === key ? 0 : title.startsWith(key) || slug.startsWith(key) ? 1 : 2;
        options.push({ label: note.title, detail: note.slug, type: "reference", note, rank, apply });
      }
    }
    options.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label) || a.detail.localeCompare(b.detail));
    if (query.title && createNote && options[0]?.rank !== 0) {
      options.push({ label: "Create garden note “" + query.title + "”", type: "reference", apply });
    }
    return { from: query.from, options, filter: false, update: (_result, _from, _to, next) => suggestions(next) };
  }

  const completion = autocompletion({ override: [context => {
    const links = suggestions(context);
    if (links) return links;
    return context.view && LSPPlugin.get(context.view) ? serverCompletionSource(context) : typstCompletionSource(context);
  }] });
  return [Prec.high(closeLink), completion];
}
