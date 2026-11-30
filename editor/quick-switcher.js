// Search the editor's current in-memory file list, including local drafts.
const normalize = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function scoreTerm(term, title, path, group) {
  if (title === term) return 0;
  if (title.startsWith(term)) return 1;
  if (title.includes(term)) return 2;
  if (path.includes(term) || group.includes(term)) return 3;
  // Initials and other abbreviations, e.g. "irs" for "Infrared safety".
  let pos = 0;
  for (const letter of term) {
    pos = title.indexOf(letter, pos);
    if (pos === -1) return Infinity;
    pos++;
  }
  return 4;
}

function section(entry) {
  if (entry.open) return "Open files";
  if (entry.group === "Figures for this page") return entry.group;
  if (entry.dirty) return "Unsaved files";
  return entry.group || "Files";
}

const preferredSections = ["Open files", "Figures for this page", "Unsaved files", "Garden notes", "Other pages"];
function sectionRank(name) {
  const rank = preferredSections.indexOf(name);
  return rank === -1 ? preferredSections.length : rank;
}

export function installQuickSwitcher({ trigger, entries, choose, label = "Open file", shortcut = "o", onShow }) {
  const dialog = document.createElement("dialog");
  dialog.id = trigger.id + "-dialog";
  dialog.className = "quick-switcher";
  dialog.innerHTML = `
    <header>
      <h2></h2>
      <button class="icon" type="button" aria-label="Close">×</button>
    </header>
    <input type="text" role="combobox" aria-autocomplete="list" aria-expanded="true"
           aria-label="Search by title or path" placeholder="Search by title or path…"
           autocomplete="off" spellcheck="false" autofocus>
    <div class="quick-results" role="listbox"></div>
    <p class="quick-empty" role="status" hidden>No matching files</p>
    <footer><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>Enter</kbd> Select <kbd>Esc</kbd> Close</footer>`;
  const heading = dialog.querySelector("h2");
  heading.textContent = label;
  heading.id = dialog.id + "-heading";
  dialog.setAttribute("aria-labelledby", heading.id);
  const input = dialog.querySelector("input");
  const list = dialog.querySelector(".quick-results");
  const empty = dialog.querySelector(".quick-empty");
  list.id = dialog.id + "-results";
  list.setAttribute("aria-label", label);
  input.setAttribute("aria-controls", list.id);
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-controls", dialog.id);
  trigger.setAttribute("aria-keyshortcuts", "Control+" + shortcut.toUpperCase() + " Meta+" + shortcut.toUpperCase());
  document.body.append(dialog);

  let catalog = [], matches = [], active = -1;
  const optionId = index => list.id + "-" + index;
  function select(index, scroll = true) {
    document.getElementById(optionId(active))?.setAttribute("aria-selected", "false");
    active = index;
    const option = document.getElementById(optionId(active));
    if (!option) {
      input.removeAttribute("aria-activedescendant");
      return;
    }
    input.setAttribute("aria-activedescendant", option.id);
    option.setAttribute("aria-selected", "true");
    if (scroll) option.scrollIntoView({ block: "nearest" });
  }

  function render() {
    const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
    const ranked = [];
    for (const entry of catalog) {
      const title = normalize(entry.title), path = normalize(entry.path), group = normalize(entry.group || "");
      const score = terms.reduce((sum, term) => sum + scoreTerm(term, title, path, group), 0);
      if (Number.isFinite(score)) ranked.push({ entry, score, section: section(entry) });
    }
    ranked.sort((a, b) => a.score - b.score || sectionRank(a.section) - sectionRank(b.section)
      || a.section.localeCompare(b.section) || a.entry.title.localeCompare(b.entry.title)
      || a.entry.path.localeCompare(b.entry.path));
    matches = ranked.map(row => row.entry);
    const fragment = document.createDocumentFragment();
    let lastGroup, container = fragment;
    ranked.forEach(({ entry, section }, index) => {
      if (!terms.length && lastGroup !== section) {
        container = document.createElement("div");
        container.setAttribute("role", "group");
        container.setAttribute("aria-label", section);
        const heading = document.createElement("div");
        heading.className = "quick-section";
        heading.setAttribute("aria-hidden", "true");
        heading.textContent = section;
        container.append(heading);
        fragment.append(container);
        lastGroup = section;
      }
      const row = document.createElement("div");
      row.id = optionId(index);
      row.className = "quick-option";
      row.dataset.index = index;
      row.title = entry.path;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", "false");
      const title = document.createElement("span"), path = document.createElement("span");
      title.className = "quick-title";
      title.textContent = entry.title;
      path.className = "quick-path";
      path.textContent = entry.path;
      row.append(title, path);
      if (entry.dirty) {
        const dirty = document.createElement("span");
        dirty.className = "quick-dirty";
        dirty.textContent = "Unsaved";
        row.append(dirty);
      }
      container.append(row);
    });
    list.replaceChildren(fragment);
    list.scrollTop = 0;
    empty.hidden = matches.length > 0;
    select(matches.length ? 0 : -1, false);
  }

  function show() {
    if (dialog.open) {
      input.focus();
      return true;
    }
    if (trigger.disabled || document.body.classList.contains("closed") || document.querySelector("dialog[open]")) return false;
    // A picker can consume its shortcut and report a context-specific error.
    if (onShow?.() === false) return true;
    catalog = entries();
    input.value = "";
    render();
    dialog.showModal();
    input.focus();
    return true;
  }
  function pick(index) {
    const entry = matches[index];
    if (!entry) return;
    dialog.close();
    choose(entry.path);
  }
  trigger.addEventListener("click", show);
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === shortcut && show()) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  input.addEventListener("input", render);
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      pick(active);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (matches.length) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        select((active + step + matches.length) % matches.length);
      }
    }
  });
  list.addEventListener("click", event => {
    const option = event.target.closest('[role="option"]');
    if (option) pick(Number(option.dataset.index));
  });
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  return show;
}
