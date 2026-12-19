// Publish one tree and advance the branch once. Blobs and commits created
// before that last request are invisible to the site build.
//
// Each change entry may be:
//   - { path, text, base }          UTF-8 text file
//   - { path, base64, base }        binary file (base64-encoded)
//   - { path, remove: true, base }  delete an existing file from the tree
export async function commitTogether(git, branch, changes, { onProgress, concurrency = 4 } = {}) {
  const ref = "heads/" + branch.split("/").map(encodeURIComponent).join("/");
  const { object: head } = await git("/ref/" + ref);
  const parent = await git("/commits/" + head.sha);
  const tree = await git("/trees/" + parent.tree.sha + "?recursive=1");
  if (tree.truncated) throw new Error("GitHub returned an incomplete file list.");
  const tracked = new Map(tree.tree.map(entry => [entry.path, entry]));
  const blobs = new Map();
  const deleted = new Set();
  const entries = [];

  const total = changes.length;
  let done = 0;
  let nextIdx = 0;

  async function processChange(change) {
    const { path, base } = change;
    const previous = tracked.get(path);
    if (previous && !["100644", "100755"].includes(previous.mode)) {
      throw new Error(`${path} is no longer a regular file.`);
    }
    if (change.remove) {
      if (previous) {
        if (base !== undefined && base !== null && previous.sha !== base) {
          throw new Error(`${path} changed on GitHub.`);
        }
        entries.push({ path, mode: previous.mode, type: "blob", sha: null });
        deleted.add(path);
      }
      done++;
      onProgress?.(done, total, path);
      return;
    }
    const payload = change.base64 !== undefined
      ? { content: change.base64, encoding: "base64" }
      : { content: change.text, encoding: "utf-8" };
    const blob = await git("/blobs", "POST", payload);
    blobs.set(path, blob.sha);
    // A retry after a lost response may find the requested bytes already there.
    if (previous?.sha !== blob.sha) {
      if ((previous?.sha ?? null) !== (base ?? null)) throw new Error(`${path} changed on GitHub.`);
      entries.push({ path, mode: previous?.mode ?? "100644", type: "blob", sha: blob.sha });
    }
    done++;
    onProgress?.(done, total, path);
  }

  const workers = Array.from({ length: Math.min(Math.max(1, concurrency), total) }, async () => {
    while (nextIdx < total) {
      const idx = nextIdx++;
      await processChange(changes[idx]);
    }
  });
  await Promise.all(workers);

  if (!entries.length) return { commit: head.sha, blobs, deleted };
  const next = await git("/trees", "POST", { base_tree: parent.tree.sha, tree: entries });
  const textChanges = changes.filter(c => !c.remove && c.base64 === undefined);
  const photoCount = changes.filter(c => !c.remove && c.base64 !== undefined).length;
  const delCount = deleted.size;
  let message;
  if (photoCount || delCount) {
    const parts = [];
    if (textChanges.length) parts.push(textChanges.map(c => c.path.split("/").pop()).slice(0, 2).join(", "));
    if (photoCount) parts.push(`${photoCount} photo blob${photoCount === 1 ? "" : "s"}`);
    if (delCount) parts.push(`remove ${delCount}`);
    message = "Update " + parts.join(", ");
  } else {
    message = "Edit " + changes.map(change => change.path.split("/").pop()).join(", ");
  }
  const commit = await git("/commits", "POST", {
    message,
    parents: [head.sha], tree: next.sha,
  });
  await git("/refs/" + ref, "PATCH", { sha: commit.sha, force: false });
  return { commit: commit.sha, blobs, deleted };
}
