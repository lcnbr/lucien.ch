// Client-side photo ingestion (EXIF/XMP/IPTC extraction, resize/WebP encode,
// Safari fallback guard) and IndexedDB staging for unsaved photo blobs.

const FULL_MAX_EDGE = 2000;
const FULL_QUALITY = 0.82;
const THUMB_MAX_EDGE = 700;
const THUMB_THRESHOLD = 800;
const THUMB_QUALITY = 0.78;

const asciiDecoder = new TextDecoder("ascii");
const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

export function slugifyFilename(name) {
  const stem = String(name || "photo").replace(/\.[^.]+$/, "");
  const out = stem
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return out || "photo";
}

export function uniqueFilename(baseStem, existingNames, ext = ".webp") {
  const lower = new Set([...existingNames].map(n => n.toLowerCase()));
  const first = `${baseStem}${ext}`;
  if (!lower.has(first.toLowerCase())) {
    existingNames.add(first);
    return first;
  }
  for (let i = 2; ; i++) {
    const candidate = `${baseStem}-${i}${ext}`;
    if (!lower.has(candidate.toLowerCase())) {
      existingNames.add(candidate);
      return candidate;
    }
  }
}

export function bytesToBase64(bytes) {
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(out);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function cleanText(raw) {
  if (!raw) return null;
  const t = String(raw).replace(/\0/g, "").trim();
  return t || null;
}

function isGenericCaption(s) {
  if (!s) return true;
  const u = s.trim().toUpperCase();
  return !u || u === "DCIM" || u.endsWith("DIGITAL CAMERA") || u.startsWith("SONY DSC") || u === "EXIF" || u === "DEFAULT";
}

function formatTaken(raw) {
  const s = cleanText(raw);
  if (!s) return null;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}`;
  return s;
}

function combineCamera(make, model) {
  if (make && model) {
    if (model.toLowerCase().startsWith(make.toLowerCase())) return model;
    return `${make} ${model}`;
  }
  return model || make || null;
}

function formatFocal(v) {
  const r = Math.round(v * 10) / 10;
  return Math.abs(r - Math.round(r)) < 0.01 ? `${Math.round(r)}mm` : `${r.toFixed(1)}mm`;
}

function formatFnum(v) {
  const r = Math.round(v * 10) / 10;
  return Math.abs(r - Math.round(r)) < 0.01 ? `f/${Math.round(r)}` : `f/${r.toFixed(1)}`;
}

function formatExposure(v) {
  if (!Number.isFinite(v) || v <= 0) return null;
  if (v >= 1) {
    const r = Math.round(v * 10) / 10;
    return Math.abs(r - Math.round(r)) < 0.01 ? `${Math.round(r)}s` : `${r.toFixed(1)}s`;
  }
  return `1/${Math.max(1, Math.round(1 / v))}s`;
}

function readTiffValue(view, tiffStart, little, entryOffset) {
  const type = view.getUint16(entryOffset + 2, little);
  const count = view.getUint32(entryOffset + 4, little);
  const valueOffset = entryOffset + 8;
  const typeSize = type === 1 || type === 2 || type === 7 ? 1
    : type === 3 ? 2
    : type === 4 || type === 9 ? 4
    : type === 5 || type === 10 ? 8
    : 0;
  if (!typeSize || !count) return null;
  const total = typeSize * count;
  const dataOffset = total <= 4 ? valueOffset : tiffStart + view.getUint32(valueOffset, little);
  if (dataOffset < 0 || dataOffset + total > view.byteLength) return null;

  if (type === 2) {
    return cleanText(utf8Decoder.decode(new Uint8Array(view.buffer, view.byteOffset + dataOffset, count)));
  }
  if (type === 3) {
    return view.getUint16(dataOffset, little);
  }
  if (type === 4) {
    return view.getUint32(dataOffset, little);
  }
  if (type === 5) {
    const num = view.getUint32(dataOffset, little);
    const den = view.getUint32(dataOffset + 4, little);
    return den ? num / den : null;
  }
  if (type === 10) {
    const num = view.getInt32(dataOffset, little);
    const den = view.getInt32(dataOffset + 4, little);
    return den ? num / den : null;
  }
  return null;
}

function readIfd(view, tiffStart, little, ifdOffset) {
  const out = new Map();
  const abs = tiffStart + ifdOffset;
  if (abs + 2 > view.byteLength) return out;
  const count = view.getUint16(abs, little);
  for (let i = 0; i < count; i++) {
    const entry = abs + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, little);
    out.set(tag, readTiffValue(view, tiffStart, little, entry));
  }
  return out;
}

function extractXmpCaption(bytes) {
  const text = utf8Decoder.decode(bytes);
  const m = /<dc:description\b[^>]*>([\s\S]*?)<\/dc:description>/i.exec(text);
  if (!m) return null;
  const li = /<rdf:li\b[^>]*>([\s\S]*?)<\/rdf:li>/i.exec(m[1]);
  const raw = (li ? li[1] : m[1]).replace(/<[^>]+>/g, "");
  const decoded = raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
  const clean = cleanText(decoded);
  return isGenericCaption(clean) ? null : clean;
}

function extractIptcCaption(bytes) {
  const sig = "Photoshop 3.0\0";
  if (bytes.length < sig.length) return null;
  const text = asciiDecoder.decode(bytes.subarray(0, sig.length));
  if (text !== sig) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = sig.length;
  while (pos + 12 <= bytes.length) {
    if (asciiDecoder.decode(bytes.subarray(pos, pos + 4)) !== "8BIM") break;
    const id = view.getUint16(pos + 4, false);
    const nameLen = bytes[pos + 6];
    let dataPos = pos + 7 + nameLen;
    if ((1 + nameLen) % 2 !== 0) dataPos += 1;
    if (dataPos + 4 > bytes.length) break;
    const size = view.getUint32(dataPos, false);
    dataPos += 4;
    if (dataPos + size > bytes.length) break;
    if (id === 0x0404) {
      let k = dataPos;
      const end = dataPos + size;
      while (k + 5 <= end) {
        if (bytes[k] !== 0x1c) { k++; continue; }
        const rec = bytes[k + 1];
        const ds = bytes[k + 2];
        const len = view.getUint16(k + 3, false);
        if ((len & 0x8000) || k + 5 + len > end) break;
        if (rec === 2 && ds === 120) {
          const clean = cleanText(utf8Decoder.decode(bytes.subarray(k + 5, k + 5 + len)));
          if (!isGenericCaption(clean)) return clean;
        }
        k += 5 + len;
      }
    }
    pos = dataPos + size + (size % 2);
  }
  return null;
}

// Pure-JS JPEG metadata reader: safe date taken, camera, lens, exposure, caption.
// GPS tags are intentionally ignored.
export function readPhotoMetadata(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const meta = { taken: null, camera: null, lens: null, exposure: null, caption: null };
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return meta;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let xmpCaption = null;
  let iptcCaption = null;
  let exifCaption = null;

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const len = view.getUint16(offset + 2, false);
    if (len < 2 || offset + 2 + len > bytes.length) break;
    const payload = bytes.subarray(offset + 4, offset + 2 + len);

    if (marker === 0xe1 && payload.length > 6 && asciiDecoder.decode(payload.subarray(0, 6)) === "Exif\0\0") {
      const tiffStart = offset + 10;
      if (tiffStart + 8 <= bytes.length) {
        const endian = asciiDecoder.decode(bytes.subarray(tiffStart, tiffStart + 2));
        if (endian === "II" || endian === "MM") {
          const little = endian === "II";
          const ifd0Offset = view.getUint32(tiffStart + 4, little);
          const ifd0 = readIfd(view, tiffStart, little, ifd0Offset);
          const make = ifd0.get(0x010f) ?? null;
          const model = ifd0.get(0x0110) ?? null;
          meta.camera = combineCamera(make, model);
          const desc = ifd0.get(0x010e);
          if (desc && !isGenericCaption(desc)) exifCaption = desc;

          const exifPtr = ifd0.get(0x8769);
          if (typeof exifPtr === "number" && exifPtr > 0) {
            const exifIfd = readIfd(view, tiffStart, little, exifPtr);
            const dt = exifIfd.get(0x9003) || ifd0.get(0x0132);
            if (dt) meta.taken = formatTaken(dt);
            meta.lens = exifIfd.get(0xa434) ?? null;
            const parts = [];
            const fl = exifIfd.get(0x920a);
            if (typeof fl === "number" && fl > 0) parts.push(formatFocal(fl));
            const ap = exifIfd.get(0x829d);
            if (typeof ap === "number" && ap > 0) parts.push(formatFnum(ap));
            const exp = exifIfd.get(0x829a);
            if (typeof exp === "number" && exp > 0) {
              const s = formatExposure(exp);
              if (s) parts.push(s);
            }
            const iso = exifIfd.get(0x8827) ?? exifIfd.get(0x8830);
            if (typeof iso === "number" && iso > 0) parts.push(`ISO ${iso}`);
            if (parts.length) meta.exposure = parts.join(" · ");
          }
        }
      }
    } else if (marker === 0xe1 && payload.length > 29 && asciiDecoder.decode(payload.subarray(0, 29)) === "http://ns.adobe.com/xap/1.0/\0") {
      xmpCaption = xmpCaption || extractXmpCaption(payload.subarray(29));
    } else if (marker === 0xed) {
      iptcCaption = iptcCaption || extractIptcCaption(payload);
    }

    offset += 2 + len;
  }

  meta.caption = xmpCaption || iptcCaption || exifCaption || null;
  return meta;
}

async function encodeCanvas(canvas, quality) {
  const toBlob = async (type, q) => {
    if (typeof canvas.convertToBlob === "function") {
      return canvas.convertToBlob({ type, quality: q });
    }
    return new Promise((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error("Could not encode image.")), type, q);
    });
  };
  let blob = await toBlob("image/webp", quality);
  let ext = ".webp";
  // Safari may silently fall back to image/png when asked for WebP encoding.
  if (blob.type !== "image/webp") {
    blob = await toBlob("image/jpeg", quality);
    ext = ".jpg";
  }
  return { blob, ext };
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function drawScaled(bitmap, maxEdge) {
  const srcW = bitmap.width, srcH = bitmap.height;
  const longest = Math.max(srcW, srcH);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  return { canvas, w, h };
}

export async function processPhotoFile(file, existingNames, { prefix = "" } = {}) {
  const buf = await file.arrayBuffer();
  const meta = readPhotoMetadata(buf);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
  try {
    const full = drawScaled(bitmap, FULL_MAX_EDGE);
    const fullEnc = await encodeCanvas(full.canvas, FULL_QUALITY);
    const ext = fullEnc.ext;
    const baseStem = prefix + slugifyFilename(file.name);
    const filename = uniqueFilename(baseStem, existingNames, ext);
    const fullBytes = new Uint8Array(await fullEnc.blob.arrayBuffer());
    const fullBase64 = bytesToBase64(fullBytes);
    const fullUrl = URL.createObjectURL(fullEnc.blob);

    let thumbName = null, thumbBlob = null, thumbBase64 = null, thumbUrl = null;
    if (Math.max(full.w, full.h) > THUMB_THRESHOLD) {
      const thumb = drawScaled(bitmap, THUMB_MAX_EDGE);
      const thumbEnc = await encodeCanvas(thumb.canvas, THUMB_QUALITY);
      const stem = filename.slice(0, -ext.length);
      thumbName = `${stem}.thumb${thumbEnc.ext}`;
      thumbBlob = thumbEnc.blob;
      thumbBase64 = bytesToBase64(new Uint8Array(await thumbEnc.blob.arrayBuffer()));
      thumbUrl = URL.createObjectURL(thumbEnc.blob);
    }

    return {
      file: filename,
      thumb: thumbName,
      w: full.w,
      h: full.h,
      taken: meta.taken,
      camera: meta.camera,
      lens: meta.lens,
      exposure: meta.exposure,
      caption: meta.caption,
      mime: fullEnc.blob.type,
      fullBlob: fullEnc.blob,
      thumbBlob,
      fullBase64,
      thumbBase64,
      fullUrl,
      thumbUrl,
    };
  } finally {
    bitmap.close?.();
  }
}

// ---- IndexedDB staging for unsaved photo blobs -------------------------------
const DB_NAME = "lucien-edit-media";
const DB_VERSION = 1;
const STORE = "staged";

export function openMediaDb() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise(resolve => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: "key" });
        os.createIndex("branch", "branch", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

const mediaKey = (branch, path) => `${branch}::${path}`;

export async function saveStagedMedia(branch, path, entry) {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise(resolve => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({
      key: mediaKey(branch, path),
      branch,
      path,
      pubUrl: entry.pubUrl || `/${path}`,
      mime: entry.mime || entry.blob?.type || "image/webp",
      blob: entry.blob || null,
      remove: !!entry.remove,
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

export async function loadStagedBranch(branch) {
  const db = await openMediaDb();
  if (!db) return [];
  return new Promise(resolve => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).index("branch").getAll(branch);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => resolve([]);
  });
}

export async function deleteStagedMedia(branch, path) {
  const db = await openMediaDb();
  if (!db) return;
  await new Promise(resolve => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(mediaKey(branch, path));
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function clearStagedBranch(branch) {
  const db = await openMediaDb();
  if (!db) return;
  const rows = await loadStagedBranch(branch);
  if (!rows.length) return;
  await new Promise(resolve => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const r of rows) store.delete(r.key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
