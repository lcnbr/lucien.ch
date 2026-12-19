import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {
  applyAlbumPreset,
  applyLayoutChange,
  attachProseToItems,
  ensurePhotosImport,
  insertPhotosSnippet,
  parsePhotoDocument,
  patchSingleCaption,
  patchSingleWide,
  removePhotoItem,
  scanPhotoRefs,
  serializeAlbumHeader,
  serializePhotoItems,
} from "../photo-model.js";
import { commitTogether } from "../save-together.js";
import { slugifyFilename, uniqueFilename, readPhotoMetadata } from "../photo-ingest.js";

test("parsePhotoDocument parses album header, shots, pairs, galleries, and prose", () => {
  const src = `#import "/lib/album.typ": album, shot, pair, gallery

#show: album.with(
  title: [Valais in Autumn],
  date: "2026-10-18",
  location: "Val d'Anniviers",
  cover: "01-ridge.webp",
  draft: true,
)

Opening paragraph.

#shot("01-ridge.webp")[Early light [above] the ridge.]

Middle note.

#pair(
  ("02-west.webp", [West face.]),
  "03-east.webp",
)

#gallery(
  ("04-camp.webp", [Camp at dusk.]),
  "05-stars.webp",
)

Closing thoughts.
`;
  const parsed = parsePhotoDocument(src, true);
  assert.equal(parsed.editableLayout, true);
  assert.equal(parsed.header.title, "Valais in Autumn");
  assert.equal(parsed.header.date, "2026-10-18");
  assert.equal(parsed.header.location, "Val d'Anniviers");
  assert.equal(parsed.header.cover, "01-ridge.webp");
  assert.equal(parsed.header.draft, true);
  assert.equal(parsed.items.length, 5);
  assert.deepEqual(
    parsed.items.map(i => [i.file, i.layout, i.caption]),
    [
      ["01-ridge.webp", "normal", "Early light [above] the ridge."],
      ["02-west.webp", "pair", "West face."],
      ["03-east.webp", "pair", ""],
      ["04-camp.webp", "mosaic", "Camp at dusk."],
      ["05-stars.webp", "mosaic", ""],
    ],
  );
  assert.equal(parsed.intro, "Opening paragraph.");
  assert.equal(parsed.attachedProse.get(0), "Middle note.");
  assert.equal(parsed.outro, "Closing thoughts.");

  const reordered = attachProseToItems(parsed);
  reordered[0].layout = "wide";
  const out = serializePhotoItems(parsed, reordered);
  assert.match(out, /#shot\("01-ridge\.webp", wide: true\)\[Early light \[above\] the ridge\.\]/);
  assert.match(out, /Middle note\./);
  assert.match(out, /#pair\(\n  \("02-west\.webp", \[West face\.\]\),\n  "03-east\.webp",\n\)/);
  assert.match(out, /#gallery\(\n  \("04-camp\.webp", \[Camp at dusk\.\]\),\n  "05-stars\.webp",\n\)/);
  assert.match(out, /Closing thoughts\./);
});

test("parsePhotoDocument distinguishes Mosaic (no cols) from Grid (cols: N)", () => {
  const src = `#import "/lib/album.typ": album, shot, pair, gallery

#show: album.with(
  title: [Mosaic vs Grid],
  date: "2026-10-18",
  draft: true,
)

#gallery(
  "m1.webp",
  "m2.webp",
)

#gallery(
  "g1.webp",
  "g2.webp",
  "g3.webp",
  cols: 3,
)
`;
  const parsed = parsePhotoDocument(src, true);
  assert.deepEqual(
    parsed.items.map(i => [i.file, i.layout]),
    [
      ["m1.webp", "mosaic"],
      ["m2.webp", "mosaic"],
      ["g1.webp", "grid"],
      ["g2.webp", "grid"],
      ["g3.webp", "grid"],
    ],
  );
  const serialized = serializePhotoItems(parsed, attachProseToItems(parsed));
  assert.match(serialized, /#gallery\(\n  "m1\.webp",\n  "m2\.webp",\n\)/);
  assert.match(serialized, /#gallery\(\n  "g1\.webp",\n  "g2\.webp",\n  "g3\.webp",\n  cols: 3,\n\)/);
});

test("computeMosaic packs mixed ratios without overlap or cropping", () => {
  const code = fs.readFileSync(new URL("../../assets/lightbox.js", import.meta.url), "utf8");
  const windowStub = {};
  const documentStub = {
    readyState: "loading",
    documentElement: { hasAttribute: () => false, classList: { contains: () => false } },
    addEventListener: () => {},
    querySelectorAll: () => [],
  };
  vm.runInNewContext(code, { window: windowStub, document: documentStub, location: { origin: "https://lucien.ch", hash: "" }, URL });
  const mosaic = windowStub.__lucienMosaic;
  assert.equal(typeof mosaic, "function");

  const photos = [
    { width: 2000, height: 1333 },
    { width: 1333, height: 2000 },
    { width: 2000, height: 1500 },
    { width: 1200, height: 1600 },
    { width: 2000, height: 1000 },
    { width: 1600, height: 1200 },
    { width: 1500, height: 2000 },
  ];

  for (const containerW of [360, 640, 960]) {
    const plan = mosaic(photos, containerW);
    assert.equal(plan.boxes.length, photos.length);
    assert.ok(plan.height > 0);
    // Preserve every photo's natural aspect ratio (zero crop) and stay inside width.
    for (let i = 0; i < photos.length; i++) {
      const b = plan.boxes[i];
      const expectedRatio = photos[i].width / photos[i].height;
      const gotRatio = b.width / b.height;
      assert.ok(Math.abs(gotRatio - expectedRatio) < 1e-6, `ratio mismatch for ${i} at w=${containerW}`);
      assert.ok(b.left >= -1e-6 && b.left + b.width <= containerW + 1e-3, `out of horizontal bounds for ${i} at w=${containerW}`);
      assert.ok(b.top >= -1e-6 && b.top + b.height <= plan.height + 1e-3, `out of vertical bounds for ${i} at w=${containerW}`);
    }
    // Check zero overlap between any pair of boxes.
    for (let i = 0; i < plan.boxes.length; i++) {
      for (let j = i + 1; j < plan.boxes.length; j++) {
        const a = plan.boxes[i], b = plan.boxes[j];
        const overlapX = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
        assert.ok(overlapX <= 1e-4 || overlapY <= 1e-4, `overlap between ${i} and ${j} at w=${containerW}`);
      }
    }
  }
});

test("applyLayoutChange pairs with partner, unpairs cleanly, keeps separate pairs, and emits grid cols", () => {
  const src = `#import "/lib/album.typ": album, shot, pair, gallery

#show: album.with(
  title: [Pairs and Grid],
  date: "2026-10-18",
  draft: true,
)

#shot("a.webp")[A]
#shot("b.webp")[B]
#shot("c.webp")[C]
#shot("d.webp")[D]
#shot("e.webp")[E]
`;
  const p0 = parsePhotoDocument(src, true);
  // Clicking Pair on first photo pairs it with the second.
  const paired1 = applyLayoutChange(attachProseToItems(p0), 0, "pair");
  assert.deepEqual(paired1.map(i => i.layout), ["pair", "pair", "normal", "normal", "normal"]);
  const out1 = serializePhotoItems(p0, paired1);
  assert.match(out1, /#pair\(\n  \("a\.webp", \[A\]\),\n  \("b\.webp", \[B\]\),\n\)/);

  // Clicking Pair on the third photo creates a SEPARATE second #pair block.
  const p1 = parsePhotoDocument(out1, true);
  const paired2 = applyLayoutChange(attachProseToItems(p1), 2, "pair");
  assert.notEqual(paired2[0].pairGroup, paired2[2].pairGroup);
  const out2 = serializePhotoItems(p1, paired2);
  assert.equal((out2.match(/#pair\(/g) || []).length, 2);

  // Clicking Pair on an already-paired card unpairs both it and its lone partner.
  const p2 = parsePhotoDocument(out2, true);
  const unpaired = applyLayoutChange(attachProseToItems(p2), 0, "pair");
  assert.deepEqual(unpaired.map(i => i.layout), ["normal", "normal", "pair", "pair", "normal"]);

  // Clicking Pair on the last photo pairs it with the previous unpaired photo.
  const p3 = parsePhotoDocument(src, true);
  const pairedLast = applyLayoutChange(attachProseToItems(p3), 4, "pair");
  assert.deepEqual(pairedLast.map(i => i.layout), ["normal", "normal", "normal", "pair", "pair"]);

  // 3+ consecutive Grid photos emit cols: 3.
  let gridItems = attachProseToItems(p3);
  gridItems = applyLayoutChange(gridItems, 0, "grid");
  gridItems = applyLayoutChange(gridItems, 1, "grid");
  gridItems = applyLayoutChange(gridItems, 2, "grid");
  const outGrid = serializePhotoItems(p3, gridItems);
  assert.match(outGrid, /#gallery\(\n  \("a\.webp", \[A\]\),\n  \("b\.webp", \[B\]\),\n  \("c\.webp", \[C\]\),\n  cols: 3,\n\)/);
});

test("inventive layouts parse, preserve weights/variants, auto-sync imports, and apply presets", () => {
  const src = `#import "/lib/album.typ": album, shot, pair, gallery

#show: album.with(
  title: [Editorial],
  date: "2026-10-18",
  draft: true,
)

#automosaic(
  (file: "a.webp", caption: [Hero.], weight: 2),
  "b.webp",
  "c.webp",
  variant: 2,
)

#filmstrip(
  "d.webp",
  ("e.webp", [Frame E.]),
)

#stagger(
  "f.webp",
)

#contact-sheet(
  "g.webp",
  "h.webp",
)

#compare(
  ("raw.webp", [Before]),
  ("graded.webp", [After]),
)
`;
  const parsed = parsePhotoDocument(src, true);
  assert.equal(parsed.items.length, 10);
  assert.deepEqual(
    parsed.items.map(i => [i.file, i.layout, i.weight, i.variant]),
    [
      ["a.webp", "automosaic", 2, 2],
      ["b.webp", "automosaic", 1, 2],
      ["c.webp", "automosaic", 1, 2],
      ["d.webp", "filmstrip", 1, 1],
      ["e.webp", "filmstrip", 1, 1],
      ["f.webp", "stagger", 1, 1],
      ["g.webp", "contact", 1, 1],
      ["h.webp", "contact", 1, 1],
      ["raw.webp", "compare", 1, 1],
      ["graded.webp", "compare", 1, 1],
    ],
  );
  const patched = serializePhotoItems(parsed, attachProseToItems(parsed));
  assert.match(patched, /^#import "\/lib\/album\.typ": .*automosaic.*filmstrip.*stagger.*contact-sheet.*compare/m);
  assert.match(patched, /\(file: "a\.webp", caption: \[Hero\.\], weight: 2\)/);
  assert.match(patched, /variant: 2,/);
  assert.match(patched, /#compare\(\n  \("raw\.webp", \[Before\]\),\n  \("graded\.webp", \[After\]\),\n\)/);

  // Preset converts all photos while preserving caption and weight.
  const presetItems = applyAlbumPreset(attachProseToItems(parsed), "automosaic");
  assert.ok(presetItems.every(i => i.layout === "automosaic"));
  assert.equal(presetItems[0].caption, "Hero.");
  assert.equal(presetItems[0].weight, 2);

  // scanPhotoRefs matches every layout call.
  const refs = scanPhotoRefs(src);
  assert.equal(refs.length, 10);

  // Exact affine split-tree solver preserves aspect ratios and uniform gaps.
  const code = fs.readFileSync(new URL("../../assets/lightbox.js", import.meta.url), "utf8");
  const windowStub = {};
  const documentStub = {
    readyState: "loading",
    documentElement: { hasAttribute: () => false, classList: { contains: () => false } },
    addEventListener: () => {},
    querySelectorAll: () => [],
  };
  vm.runInNewContext(code, { window: windowStub, document: documentStub, location: { origin: "https://lucien.ch", hash: "" }, URL });
  const spec = {
    axis: "h",
    children: [
      { width: 2000, height: 1500 },
      {
        axis: "v",
        children: [
          { width: 2000, height: 1333 },
          {
            axis: "h",
            children: [
              { width: 1200, height: 1600 },
              { width: 1600, height: 1200 },
            ],
          },
        ],
      },
    ],
  };
  const layout = windowStub.__lucienSplitLayout(spec, 900, 8);
  const expected = [2000 / 1500, 2000 / 1333, 1200 / 1600, 1600 / 1200];
  assert.equal(layout.boxes.length, 4);
  for (let i = 0; i < 4; i++) {
    const b = layout.boxes[i];
    assert.ok(Math.abs(b.width / b.height - expected[i]) < 1e-6, `split ratio mismatch for ${i}`);
  }
  // Outer edge flush to width=900 and height=layout.height.
  const rightEdge = Math.max(...layout.boxes.map(b => b.left + b.width));
  const bottomEdge = Math.max(...layout.boxes.map(b => b.top + b.height));
  assert.ok(Math.abs(rightEdge - 900) < 1e-6);
  assert.ok(Math.abs(bottomEdge - layout.height) < 1e-6);
});

test("header serialization, caption patching, wide toggle, removal, imports, and ref scanning", () => {
  const src = `#import "/lib/album.typ": album, shot

#show: album.with(
  title: [Old],
  date: "2026-01-01",
  draft: true,
)

#shot("a.webp")[First.]
#shot("b.webp")[Second.]
`;
  const hUpdated = serializeAlbumHeader(src, { title: "New Title", location: "Bern", draft: false });
  assert.match(hUpdated, /title: \[New Title\]/);
  assert.match(hUpdated, /location: "Bern"/);
  assert.doesNotMatch(hUpdated, /draft: true/);

  const parsed = parsePhotoDocument(src, true);
  const patchedCap = patchSingleCaption(src, parsed.items[0], "Updated caption.");
  assert.match(patchedCap, /#shot\("a\.webp"\)\[Updated caption\.\]/);
  assert.match(patchedCap, /#shot\("b\.webp"\)\[Second\.\]/);

  const patchedWide = patchSingleWide(src, parsed.items[0], true);
  assert.match(patchedWide, /#shot\("a\.webp", wide: true\)\[First\.\]/);

  const removed = removePhotoItem(src, parsed.items[0], parsed);
  assert.doesNotMatch(removed, /a\.webp/);
  assert.match(removed, /b\.webp/);

  const post = `#import "/lib/post.typ": post\n\nBody.\n`;
  assert.equal(ensurePhotosImport(post, false).insert, '#import "/lib/photos.typ": photo, gallery\n');
  assert.equal(insertPhotosSnippet([{ file: "x.webp", caption: "Hi" }], false), '#photo("x.webp", caption: [Hi])');
  assert.equal(insertPhotosSnippet([{ file: "x.webp" }], true), '#shot("x.webp")[]\n');

  const refs = scanPhotoRefs(src);
  assert.deepEqual(refs.map(r => r.file), ["a.webp", "b.webp"]);
});

test("commitTogether handles text, base64 blobs, deletions, and progress callbacks", async () => {
  const treeEntries = [
    { path: "a.typ", mode: "100644", sha: "sha-a" },
    { path: "assets/photos/trip/old.webp", mode: "100644", sha: "sha-old" },
  ];
  const calls = [];
  const fakeGit = async (path, method = "GET", body) => {
    calls.push({ path, method, body });
    if (path.startsWith("/ref/")) return { object: { sha: "head-1" } };
    if (path === "/commits/head-1") return { tree: { sha: "tree-1" } };
    if (path.startsWith("/trees/tree-1")) return { truncated: false, tree: treeEntries };
    if (path === "/blobs") return { sha: "blob-" + body.encoding + "-" + calls.length };
    if (path === "/trees") return { sha: "tree-2" };
    if (path === "/commits") return { sha: "commit-2" };
    if (path.startsWith("/refs/")) return {};
    throw new Error("unexpected " + path);
  };
  const progress = [];
  const res = await commitTogether(
    fakeGit,
    "main",
    [
      { path: "a.typ", text: "updated", base: "sha-a" },
      { path: "assets/photos/trip/new.webp", base64: "AAAA", base: null },
      { path: "assets/photos/trip/old.webp", remove: true, base: null },
      { path: "assets/photos/trip/absent.webp", remove: true, base: null },
    ],
    { onProgress: (done, total) => progress.push([done, total]), concurrency: 2 },
  );
  assert.equal(res.commit, "commit-2");
  assert.equal(res.deleted.has("assets/photos/trip/old.webp"), true);
  assert.equal(res.deleted.has("assets/photos/trip/absent.webp"), false);
  assert.equal(progress.length, 4);
  const treePost = calls.find(c => c.path === "/trees" && c.method === "POST");
  const delEntry = treePost.body.tree.find(e => e.path === "assets/photos/trip/old.webp");
  assert.equal(delEntry.sha, null);
  const binBlob = calls.find(c => c.path === "/blobs" && c.body.encoding === "base64");
  assert.equal(binBlob.body.content, "AAAA");
});

test("photo-ingest filename helpers and JPEG metadata fallback", () => {
  assert.equal(slugifyFilename("Été Valais_01.JPG"), "ete-valais-01");
  const used = new Set(["ridge.webp"]);
  assert.equal(uniqueFilename("ridge", used, ".webp"), "ridge-2.webp");
  assert.equal(uniqueFilename("ridge", used, ".webp"), "ridge-3.webp");
  // Non-JPEG input returns empty metadata cleanly.
  const empty = readPhotoMetadata(new Uint8Array([1, 2, 3, 4]).buffer);
  assert.equal(empty.taken, null);
  assert.equal(empty.caption, null);

  // Minimal JPEG with XMP description packet.
  const xmpPayload = new TextEncoder().encode(
    'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><dc:description><rdf:Alt><rdf:li>Dawn peak.</rdf:li></rdf:Alt></dc:description></x:xmpmeta>',
  );
  const len = xmpPayload.length + 2;
  const jpeg = new Uint8Array(2 + 4 + xmpPayload.length + 2);
  jpeg.set([0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 0xff, len & 0xff], 0);
  jpeg.set(xmpPayload, 6);
  jpeg.set([0xff, 0xd9], 6 + xmpPayload.length);
  const meta = readPhotoMetadata(jpeg.buffer);
  assert.equal(meta.caption, "Dawn peak.");
});
