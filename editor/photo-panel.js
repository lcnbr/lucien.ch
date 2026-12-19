// Visual Photos storyboard / contact-sheet panel for /edit/.
// Reads from and writes directly back to the Typst source via photo-model.js.
import {
  applyAlbumPreset,
  applyLayoutChange,
  attachProseToItems,
  parsePhotoDocument,
  patchSingleCaption,
  patchSingleWide,
  removePhotoItem,
  serializeAlbumHeader,
  serializePhotoItems,
} from "./photo-model.js?v=6";

function autoGrow(ta) {
  ta.style.height = "auto";
  ta.style.height = Math.max(ta.scrollHeight, 34) + "px";
}

function formatExifLine(meta) {
  if (!meta) return "";
  const parts = [];
  if (meta.exposure) parts.push(meta.exposure);
  if (meta.camera) parts.push(meta.camera);
  if (meta.lens && !parts.some(p => p.includes(meta.lens))) parts.push(meta.lens);
  return parts.join(" · ");
}

export function createPhotoPanel(container, callbacks) {
  let dragIndex = null;
  let lastParsed = null;

  function applySource(nextText, opts = {}) {
    callbacks.updateSource(nextText, opts);
  }

  function commitOrder(items) {
    const parsed = parsePhotoDocument(callbacks.getSource(), callbacks.isAlbum());
    if (!parsed.editableLayout) return;
    const next = serializePhotoItems(parsed, items);
    applySource(next, { reRenderPanel: true });
  }

  function moveItem(fromIdx, toIdx) {
    const parsed = parsePhotoDocument(callbacks.getSource(), callbacks.isAlbum());
    if (!parsed.editableLayout) return;
    const items = attachProseToItems(parsed);
    if (fromIdx < 0 || fromIdx >= items.length || toIdx < 0 || toIdx >= items.length || fromIdx === toIdx) return;
    const [moved] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, moved);
    const next = serializePhotoItems(parsed, items);
    applySource(next, { reRenderPanel: true });
  }

  function setItemLayout(idx, layout) {
    const parsed = parsePhotoDocument(callbacks.getSource(), callbacks.isAlbum());
    if (!parsed.editableLayout) return;
    const items = applyLayoutChange(attachProseToItems(parsed), idx, layout);
    const next = serializePhotoItems(parsed, items);
    applySource(next, { reRenderPanel: true });
  }

  function renderHeader(header) {
    const wrap = document.createElement("section");
    wrap.className = "pp-header";

    const makeField = (labelText, key, type = "text", placeholder = "") => {
      const label = document.createElement("label");
      label.className = "pp-field";
      const span = document.createElement("span");
      span.textContent = labelText;
      const input = document.createElement("input");
      input.type = type;
      input.value = header[key] || "";
      input.placeholder = placeholder;
      input.addEventListener("input", () => {
        const src = callbacks.getSource();
        const next = serializeAlbumHeader(src, { [key]: input.value });
        if (next !== src) applySource(next, { reRenderPanel: false });
      });
      label.append(span, input);
      return label;
    };

    const row1 = document.createElement("div");
    row1.className = "pp-row";
    row1.append(makeField("Title", "title", "text", "Album title"));

    const row2 = document.createElement("div");
    row2.className = "pp-row pp-row-2";
    row2.append(
      makeField("Date", "date", "date"),
      makeField("Location", "location", "text", "e.g. Valais"),
    );

    const row3 = document.createElement("div");
    row3.className = "pp-row pp-row-summary";
    row3.append(makeField("Summary", "summary", "text", "One line for the index"));

    const draftLabel = document.createElement("label");
    draftLabel.className = "pp-draft-toggle";
    const draftBox = document.createElement("input");
    draftBox.type = "checkbox";
    draftBox.checked = !!header.draft;
    draftBox.addEventListener("change", () => {
      const src = callbacks.getSource();
      const next = serializeAlbumHeader(src, { draft: draftBox.checked });
      if (next !== src) applySource(next, { reRenderPanel: false });
    });
    draftLabel.append(draftBox, " Draft");
    row3.append(draftLabel);

    wrap.append(row1, row2, row3);
    return wrap;
  }

  function renderCard(item, idx, total, parsed, metaMap, isAlbum) {
    const meta = metaMap.get(item.file) || null;
    const card = document.createElement("article");
    card.className = "pp-card";
    card.dataset.file = item.file;
    card.dataset.index = String(idx);
    const isCover = isAlbum && parsed.header && (parsed.header.cover === item.file || (!parsed.header.cover && idx === 0));
    if (isCover) card.classList.add("is-cover");
    if (item.layout === "pair" || item.layout === "compare") {
      card.classList.add("is-paired");
      if (item.layout === "compare") card.classList.add("is-compare");
      const prevSame = idx > 0 && parsed.items[idx - 1].layout === item.layout && parsed.items[idx - 1].pairGroup === item.pairGroup;
      const nextSame = idx + 1 < total && parsed.items[idx + 1].layout === item.layout && parsed.items[idx + 1].pairGroup === item.pairGroup;
      if (nextSame && !prevSame) card.classList.add("is-pair-start");
      if (prevSame) card.classList.add("is-pair-cont");
    } else if (item.layout === "grid") {
      card.classList.add("is-grid");
    } else if (item.layout === "mosaic") {
      card.classList.add("is-mosaic");
    } else if (item.layout === "automosaic") {
      card.classList.add("is-automosaic");
    } else if (item.layout === "filmstrip") {
      card.classList.add("is-filmstrip");
    } else if (item.layout === "stagger") {
      card.classList.add("is-stagger");
    } else if (item.layout === "contact") {
      card.classList.add("is-contact");
    }

    if (parsed.editableLayout) {
      card.draggable = true;
      card.addEventListener("dragstart", e => {
        if (e.target.closest("textarea, input, button")) { e.preventDefault(); return; }
        dragIndex = idx;
        card.classList.add("is-dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/x-lucien-photo-idx", String(idx));
      });
      card.addEventListener("dragend", () => {
        dragIndex = null;
        card.classList.remove("is-dragging");
        container.querySelectorAll(".pp-card.is-drop-before, .pp-card.is-drop-after").forEach(el => {
          el.classList.remove("is-drop-before", "is-drop-after");
        });
      });
      card.addEventListener("dragover", e => {
        if (dragIndex === null || dragIndex === idx) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const rect = card.getBoundingClientRect();
        const before = e.clientY < rect.top + rect.height / 2;
        card.classList.toggle("is-drop-before", before);
        card.classList.toggle("is-drop-after", !before);
      });
      card.addEventListener("dragleave", () => {
        card.classList.remove("is-drop-before", "is-drop-after");
      });
      card.addEventListener("drop", e => {
        if (dragIndex === null) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = card.getBoundingClientRect();
        const before = e.clientY < rect.top + rect.height / 2;
        const from = dragIndex;
        let to = before ? idx : idx + 1;
        if (from < to) to -= 1;
        dragIndex = null;
        card.classList.remove("is-drop-before", "is-drop-after");
        if (from !== to) moveItem(from, to);
      });
    }

    // Thumbnail + info row
    const top = document.createElement("div");
    top.className = "pp-card-top";

    const thumbUrl = callbacks.getThumbUrl(item.file);
    const thumbBox = document.createElement("div");
    thumbBox.className = "pp-thumb";
    if (thumbUrl) {
      const img = document.createElement("img");
      img.src = thumbUrl;
      img.alt = item.file;
      img.loading = "lazy";
      img.decoding = "async";
      thumbBox.append(img);
    } else {
      thumbBox.textContent = "No preview";
    }
    thumbBox.addEventListener("click", () => callbacks.onJumpToSource(item.file));

    const info = document.createElement("div");
    info.className = "pp-info";

    const nameRow = document.createElement("div");
    nameRow.className = "pp-name-row";
    const fileLabel = document.createElement("span");
    fileLabel.className = "pp-filename";
    fileLabel.textContent = item.file;
    fileLabel.title = item.file;
    nameRow.append(fileLabel);

    if (parsed.editableLayout) {
      const moveBtns = document.createElement("span");
      moveBtns.className = "pp-move";
      const upBtn = document.createElement("button");
      upBtn.type = "button"; upBtn.className = "pp-mini"; upBtn.textContent = "↑"; upBtn.title = "Move up (Alt+↑)";
      upBtn.disabled = idx === 0;
      upBtn.addEventListener("click", () => moveItem(idx, idx - 1));
      const downBtn = document.createElement("button");
      downBtn.type = "button"; downBtn.className = "pp-mini"; downBtn.textContent = "↓"; downBtn.title = "Move down (Alt+↓)";
      downBtn.disabled = idx === total - 1;
      downBtn.addEventListener("click", () => moveItem(idx, idx + 1));
      moveBtns.append(upBtn, downBtn);
      nameRow.append(moveBtns);
    }

    const metaLine = document.createElement("div");
    metaLine.className = "pp-meta";
    const bits = [];
    if (meta?.w && meta?.h) bits.push(`${meta.w}×${meta.h}`);
    const exif = formatExifLine(meta);
    if (exif) bits.push(exif);
    metaLine.textContent = bits.join(" · ");

    const ta = document.createElement("textarea");
    ta.className = "pp-caption";
    ta.rows = 1;
    ta.placeholder = "Add a caption (Tab for next)…";
    ta.value = item.caption || "";
    ta.dataset.captionIdx = String(idx);
    ta.addEventListener("input", () => {
      autoGrow(ta);
      const liveParsed = parsePhotoDocument(callbacks.getSource(), isAlbum);
      const liveItem = liveParsed.items[idx];
      if (!liveItem || liveItem.file !== item.file) return;
      const next = patchSingleCaption(callbacks.getSource(), liveItem, ta.value);
      applySource(next, { reRenderPanel: false });
    });
    ta.addEventListener("keydown", e => {
      if (e.key === "Tab" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const boxes = [...container.querySelectorAll("textarea.pp-caption")];
        const pos = boxes.indexOf(ta);
        const nextBox = boxes[pos + (e.shiftKey ? -1 : 1)];
        if (nextBox) {
          e.preventDefault();
          nextBox.focus();
          nextBox.scrollIntoView({ block: "nearest" });
        }
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && parsed.editableLayout) {
        e.preventDefault();
        const targetIdx = idx + (e.key === "ArrowUp" ? -1 : 1);
        if (targetIdx >= 0 && targetIdx < total) {
          moveItem(idx, targetIdx);
          requestAnimationFrame(() => {
            container.querySelector(`textarea.pp-caption[data-caption-idx="${targetIdx}"]`)?.focus();
          });
        }
      }
    });

    info.append(nameRow, metaLine, ta);
    top.append(thumbBox, info);

    // Controls strip
    const controls = document.createElement("div");
    controls.className = "pp-controls";

    if (isAlbum && parsed.editableLayout) {
      for (const [val, label] of [["normal", "Normal"], ["wide", "Wide"], ["pair", "Pair"]]) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "pp-chip" + (item.layout === val ? " is-active" : "");
        chip.textContent = label;
        if (val === "pair" && total < 2) {
          chip.disabled = true;
          chip.title = "Need at least 2 photos to pair";
        }
        chip.addEventListener("click", () => setItemLayout(idx, val));
        controls.append(chip);
      }
      const sel = document.createElement("select");
      sel.className = "pp-layout-select";
      sel.title = "Layout style";
      for (const [val, label] of [
        ["normal", "Normal"],
        ["wide", "Wide"],
        ["pair", "Pair"],
        ["mosaic", "Mosaic"],
        ["automosaic", "Automosaic"],
        ["grid", "Grid"],
        ["stagger", "Stagger"],
        ["filmstrip", "Filmstrip"],
        ["contact", "Contact sheet"],
        ["compare", "Before / After"],
      ]) {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = label;
        if (val === "compare" && total < 2) opt.disabled = true;
        if (item.layout === val) opt.selected = true;
        sel.append(opt);
      }
      sel.addEventListener("change", () => setItemLayout(idx, sel.value));
      controls.append(sel);
      if (item.layout === "automosaic") {
        const wBtn = document.createElement("button");
        wBtn.type = "button";
        const featured = (item.weight || 1) >= 2;
        wBtn.className = "pp-chip" + (featured ? " is-active" : "");
        wBtn.textContent = "2×";
        wBtn.title = "Give this photo extra area in Automosaic";
        wBtn.addEventListener("click", () => {
          const liveParsed = parsePhotoDocument(callbacks.getSource(), callbacks.isAlbum());
          if (!liveParsed.editableLayout) return;
          const items = attachProseToItems(liveParsed);
          if (!items[idx]) return;
          items[idx].weight = (items[idx].weight || 1) >= 2 ? 1 : 2;
          applySource(serializePhotoItems(liveParsed, items), { reRenderPanel: true });
        });
        controls.append(wBtn);
      }
      const coverBtn = document.createElement("button");
      coverBtn.type = "button";
      coverBtn.className = "pp-chip" + (isCover ? " is-cover" : "");
      coverBtn.textContent = isCover ? "★ Cover" : "☆ Cover";
      coverBtn.title = "Use as album cover on /photos/";
      coverBtn.addEventListener("click", () => {
        const next = serializeAlbumHeader(callbacks.getSource(), { cover: item.file });
        applySource(next, { reRenderPanel: true });
      });
      controls.append(coverBtn);
    } else {
      if (item.sourceKind === "shot" || item.sourceKind === "photo") {
        const wideBtn = document.createElement("button");
        wideBtn.type = "button";
        wideBtn.className = "pp-chip" + (item.layout === "wide" ? " is-active" : "");
        wideBtn.textContent = "Wide";
        wideBtn.addEventListener("click", () => {
          const liveParsed = parsePhotoDocument(callbacks.getSource(), isAlbum);
          const liveItem = liveParsed.items[idx];
          if (!liveItem) return;
          applySource(patchSingleWide(callbacks.getSource(), liveItem, liveItem.layout !== "wide"), { reRenderPanel: true });
        });
        controls.append(wideBtn);
      }
      const srcBtn = document.createElement("button");
      srcBtn.type = "button";
      srcBtn.className = "pp-chip";
      srcBtn.textContent = "Source";
      srcBtn.addEventListener("click", () => callbacks.onJumpToSource(item.file));
      controls.append(srcBtn);
    }

    const spacer = document.createElement("span");
    spacer.className = "pp-spacer";
    controls.append(spacer);

    const rmBtn = document.createElement("button");
    rmBtn.type = "button";
    rmBtn.className = "pp-chip pp-danger";
    rmBtn.textContent = "Remove";
    rmBtn.title = "Remove from page (keeps the image file under Unused below)";
    rmBtn.addEventListener("click", () => {
      const liveParsed = parsePhotoDocument(callbacks.getSource(), isAlbum);
      const liveItem = liveParsed.items[idx];
      if (!liveItem) return;
      if (liveParsed.editableLayout) {
        const items = attachProseToItems(liveParsed);
        const [removed] = items.splice(idx, 1);
        if (removed?.proseAfter) {
          if (idx > 0) items[idx - 1].proseAfter = [items[idx - 1].proseAfter, removed.proseAfter].filter(Boolean).join("\n\n");
          else liveParsed.intro = [liveParsed.intro, removed.proseAfter].filter(Boolean).join("\n\n");
        }
        applySource(serializePhotoItems(liveParsed, items), { reRenderPanel: true });
      } else {
        applySource(removePhotoItem(callbacks.getSource(), liveItem, liveParsed), { reRenderPanel: true });
      }
    });
    controls.append(rmBtn);

    card.append(top, controls);
    requestAnimationFrame(() => autoGrow(ta));
    return card;
  }

  function renderDropzone(empty) {
    const zone = document.createElement("button");
    zone.type = "button";
    zone.className = "pp-dropzone" + (empty ? " is-empty" : "");
    zone.innerHTML = empty
      ? "<strong>Drop 10–30 photos here</strong><span>or click to pick files from your computer or phone</span>"
      : "<strong>+ Drop more photos here</strong><span>or click to add files</span>";
    zone.addEventListener("click", () => callbacks.onPickPhotos());
    return zone;
  }

  function renderUnused(unused) {
    const sec = document.createElement("section");
    sec.className = "pp-unused";
    const h = document.createElement("h3");
    h.textContent = `Unused in this folder (${unused.length})`;
    sec.append(h);
    const list = document.createElement("div");
    list.className = "pp-unused-list";
    for (const meta of unused) {
      const row = document.createElement("div");
      row.className = "pp-unused-row";
      const thumbUrl = callbacks.getThumbUrl(meta.file);
      if (thumbUrl) {
        const img = document.createElement("img");
        img.src = thumbUrl; img.alt = meta.file; img.loading = "lazy";
        row.append(img);
      }
      const name = document.createElement("span");
      name.className = "pp-unused-name";
      name.textContent = meta.file;
      const addBtn = document.createElement("button");
      addBtn.type = "button"; addBtn.className = "pp-chip"; addBtn.textContent = "Add";
      addBtn.addEventListener("click", () => callbacks.onInsertExisting(meta));
      const delBtn = document.createElement("button");
      delBtn.type = "button"; delBtn.className = "pp-chip pp-danger"; delBtn.textContent = "Delete file";
      delBtn.addEventListener("click", () => callbacks.onDeletePhotoFile(meta.file));
      row.append(name, addBtn, delBtn);
      list.append(row);
    }
    sec.append(list);
    return sec;
  }

  function render() {
    const src = callbacks.getSource();
    const isAlbum = callbacks.isAlbum();
    const parsed = parsePhotoDocument(src, isAlbum);
    lastParsed = parsed;

    const manifestPhotos = callbacks.getManifestPhotos();
    const metaMap = new Map(manifestPhotos.map(p => [p.file, p]));
    const referenced = new Set(parsed.items.map(it => it.file));
    const unused = manifestPhotos.filter(p => !referenced.has(p.file));

    const scrollTop = container.scrollTop;
    const frag = document.createDocumentFragment();

    if (isAlbum && parsed.header) {
      frag.append(renderHeader(parsed.header));
    }

    if (isAlbum && parsed.editableLayout && parsed.items.length) {
      const presetBar = document.createElement("div");
      presetBar.className = "pp-presets";
      const label = document.createElement("span");
      label.className = "pp-presets-label";
      label.textContent = "All:";
      presetBar.append(label);
      const activeSet = new Set(parsed.items.map(it => it.layout));
      for (const [key, text] of [
        ["essay", "Essay"],
        ["mosaic", "Mosaic"],
        ["automosaic", "Automosaic"],
        ["stagger", "Stagger"],
        ["filmstrip", "Filmstrip"],
        ["contact", "Contact"],
      ]) {
        const btn = document.createElement("button");
        btn.type = "button";
        const expected = key === "essay" ? "normal" : key;
        btn.className = "pp-chip" + (activeSet.size === 1 && activeSet.has(expected) ? " is-active" : "");
        btn.textContent = text;
        btn.addEventListener("click", () => {
          const liveParsed = parsePhotoDocument(callbacks.getSource(), true);
          if (!liveParsed.editableLayout) return;
          const items = applyAlbumPreset(attachProseToItems(liveParsed), key);
          applySource(serializePhotoItems(liveParsed, items), { reRenderPanel: true });
        });
        presetBar.append(btn);
      }
      if (activeSet.has("automosaic")) {
        const varBtn = document.createElement("button");
        varBtn.type = "button";
        const curV = parsed.items.find(it => it.layout === "automosaic")?.variant || 1;
        varBtn.className = "pp-chip is-variant";
        varBtn.textContent = `↻ Variant ${curV}`;
        varBtn.title = "Cycle Automosaic layout arrangement";
        varBtn.addEventListener("click", () => {
          const liveParsed = parsePhotoDocument(callbacks.getSource(), true);
          if (!liveParsed.editableLayout) return;
          const items = attachProseToItems(liveParsed);
          const nextV = ((items.find(it => it.layout === "automosaic")?.variant || 1) % 4) + 1;
          for (const it of items) {
            if (it.layout === "automosaic") it.variant = nextV;
          }
          applySource(serializePhotoItems(liveParsed, items), { reRenderPanel: true });
        });
        presetBar.append(varBtn);
      }
      frag.append(presetBar);
    }

    if (isAlbum && !parsed.editableLayout && parsed.header) {
      const note = document.createElement("p");
      note.className = "pp-note";
      note.textContent = "Custom Typst layout detected — captions can still be edited here; switch to Source to reorder.";
      frag.append(note);
    }

    if (parsed.items.length) {
      const list = document.createElement("div");
      list.className = "pp-list";
      parsed.items.forEach((item, idx) => {
        list.append(renderCard(item, idx, parsed.items.length, parsed, metaMap, isAlbum));
      });
      frag.append(list);
    }

    frag.append(renderDropzone(parsed.items.length === 0));

    if (unused.length) {
      frag.append(renderUnused(unused));
    }

    container.replaceChildren(frag);
    container.scrollTop = scrollTop;
  }

  function focusPhotoCard(file) {
    const card = [...container.querySelectorAll(".pp-card")].find(el => el.dataset.file === file);
    if (!card) return false;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.remove("is-flash");
    void card.offsetWidth;
    card.classList.add("is-flash");
    const ta = card.querySelector("textarea.pp-caption");
    if (ta) ta.focus({ preventScroll: true });
    return true;
  }

  return { render, focusPhotoCard, getCount: () => lastParsed?.items.length ?? parsePhotoDocument(callbacks.getSource(), callbacks.isAlbum()).items.length };
}
