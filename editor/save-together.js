// Publish one tree and advance the branch once. Blobs and commits created
// before that last request are invisible to the site build.
export async function commitTogether(git, branch, changes) {
  const ref = "heads/" + branch.split("/").map(encodeURIComponent).join("/");
  const { object: head } = await git("/ref/" + ref);
  const parent = await git("/commits/" + head.sha);
  const tree = await git("/trees/" + parent.tree.sha + "?recursive=1");
  if (tree.truncated) throw new Error("GitHub returned an incomplete file list.");
  const tracked = new Map(tree.tree.map(entry => [entry.path, entry]));
  const blobs = new Map();
  const entries = [];
  for (const { path, text, base } of changes) {
    const previous = tracked.get(path);
    if (previous && !["100644", "100755"].includes(previous.mode)) {
      throw new Error(`${path} is no longer a regular file.`);
    }
    const blob = await git("/blobs", "POST", { content: text, encoding: "utf-8" });
    blobs.set(path, blob.sha);
    // A retry after a lost response may find the requested text already there.
    if (previous?.sha === blob.sha) continue;
    if ((previous?.sha ?? null) !== base) throw new Error(`${path} changed on GitHub.`);
    entries.push({ path, mode: previous?.mode ?? "100644", type: "blob", sha: blob.sha });
  }
  if (!entries.length) return { commit: head.sha, blobs };
  const next = await git("/trees", "POST", { base_tree: parent.tree.sha, tree: entries });
  const commit = await git("/commits", "POST", {
    message: "Edit " + changes.map(change => change.path.split("/").pop()).join(", "),
    parents: [head.sha], tree: next.sha,
  });
  await git("/refs/" + ref, "PATCH", { sha: commit.sha, force: false });
  return { commit: commit.sha, blobs };
}
