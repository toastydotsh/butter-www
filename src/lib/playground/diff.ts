// Unified diffs, as `butter diff` prints them: hunks with three lines of
// context. Files here are small, so a plain longest-common-subsequence
// table is fast enough.

const CONTEXT = 3;

type Op = { kind: " " | "-" | "+"; text: string };

function lines(text: string): string[] {
  if (text === "") {
    return [];
  }
  return text.replace(/\n$/, "").split("\n");
}

function edits(before: string[], after: string[]): Op[] {
  const rows = before.length;
  const cols = after.length;
  const common: number[][] = Array.from({ length: rows + 1 }, () => new Array(cols + 1).fill(0));
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      common[i][j] =
        before[i] === after[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < rows || j < cols) {
    if (i < rows && j < cols && before[i] === after[j]) {
      ops.push({ kind: " ", text: before[i] });
      i++;
      j++;
    } else if (j < cols && (i === rows || common[i][j + 1] >= common[i + 1][j])) {
      ops.push({ kind: "+", text: after[j] });
      j++;
    } else {
      ops.push({ kind: "-", text: before[i] });
      i++;
    }
  }
  return ops;
}

/** A hunk header's range: its first line and how many lines it spans. */
function range(start: number, count: number): string {
  if (count === 1) {
    return `${start}`;
  }
  return `${count === 0 ? start - 1 : start},${count}`;
}

/** The diff of one file, from its `before` to its `after` contents. */
export function unifiedDiff(path: string, before: string | undefined, after: string | undefined): string[] {
  const out = [`diff ${path}`];
  if (before === undefined) {
    out.push("new file");
  } else if (after === undefined) {
    out.push("deleted file");
  }
  out.push(before === undefined ? "--- /dev/null" : `--- a/${path}`);
  out.push(after === undefined ? "+++ /dev/null" : `+++ b/${path}`);

  const ops = edits(lines(before ?? ""), lines(after ?? ""));
  const changed = ops.flatMap((op, index) => (op.kind === " " ? [] : [index]));
  let next = 0;
  while (next < changed.length) {
    const start = Math.max(0, changed[next] - CONTEXT);
    let end = changed[next];
    while (next < changed.length && changed[next] - end <= CONTEXT * 2) {
      end = changed[next];
      next++;
    }
    end = Math.min(ops.length - 1, end + CONTEXT);

    const hunk = ops.slice(start, end + 1);
    const oldStart = ops.slice(0, start).filter((op) => op.kind !== "+").length + 1;
    const newStart = ops.slice(0, start).filter((op) => op.kind !== "-").length + 1;
    const oldCount = hunk.filter((op) => op.kind !== "+").length;
    const newCount = hunk.filter((op) => op.kind !== "-").length;
    out.push(`@@ -${range(oldStart, oldCount)} +${range(newStart, newCount)} @@`);
    out.push(...hunk.map((op) => op.kind + op.text));
  }
  return out;
}
