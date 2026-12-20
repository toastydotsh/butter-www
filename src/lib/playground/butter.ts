// A pretend butter for the playground. It keeps commits, workspaces, an
// operation log, and timelines in memory, and prints what the real butter
// prints for the same commands.

import { unifiedDiff } from "./diff";
import { Vfs } from "./vfs";

type Tree = Record<string, string>;

interface Commit {
  change: string;
  id: string;
  parent: string | null;
  description: string;
  tree: Tree;
  time: Date;
}

interface Agent {
  name: string;
  harness: string;
}

interface Workspace {
  name: string;
  root: string;
  change: string;
  agent?: Agent;
}

interface TimelineEvent {
  time: Date;
  actor: string;
  text: string;
}

interface State {
  commits: Record<string, Commit>;
  workspaces: Record<string, Workspace>;
  timelines: Record<string, TimelineEvent[]>;
}

interface Operation {
  id: string;
  description: string;
  time: Date;
  before: string;
}

export interface Output {
  out(line: string): void;
  err(line: string): void;
}

const ROOT = "zzzzzzzz";
const PERSON = { name: "You", email: "you@example.com" };
const WORKSPACES_DIR = "~/.butter/workspaces/app-46720b39";

function randomChars(alphabet: string, length: number): string {
  const values = crypto.getRandomValues(new Uint8Array(length));
  return [...values].map((value) => alphabet[value % alphabet.length]).join("");
}

const newChange = () => randomChars("klmnopqrstuvwxyz", 8);
const newId = () => randomChars("0123456789abcdef", 8);

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function formatTime(time: Date): string {
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}`;
}

function sameTree(a: Tree, b: Tree): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/** The paths that differ between two trees, with A, M, or D. */
function changes(before: Tree, after: Tree): [string, string][] {
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return paths.flatMap((path): [string, string][] => {
    if (!(path in before)) return [["A", path]];
    if (!(path in after)) return [["D", path]];
    return before[path] === after[path] ? [] : [["M", path]];
  });
}

export class Butter {
  private state: State;
  private ops: Operation[] = [];
  /** Operations undone, newest last, for redo. */
  private undone: Operation[] = [];

  constructor(
    private vfs: Vfs,
    private repoRoot: string,
  ) {
    const root: Commit = { change: ROOT, id: "00000000", parent: null, description: "", tree: {}, time: new Date(0) };
    this.state = { commits: { [ROOT]: root }, workspaces: {}, timelines: {} };
    this.seed();
  }

  /** The repository the playground starts with: one commit, and an agent's workspace. */
  private seed(): void {
    const minutes = (ago: number) => new Date(Date.now() - ago * 60_000);
    const start: Tree = {
      "README.md": "# app\n\nA small app, made with butter.\n",
      "src/main.rs": 'fn main() {\n    println!("Hello, butter!");\n}\n',
    };
    const first = this.addCommit({ parent: ROOT, description: "Start the app", tree: start, time: minutes(42) });
    const agentWork = this.addCommit({
      parent: first.change,
      description: "",
      tree: { ...start, "src/parse.rs": "pub fn parse(text: &str) -> Vec<&str> {\n    text.lines().collect()\n}\n" },
      time: minutes(12),
    });
    const mine = this.addCommit({ parent: first.change, description: "", tree: start, time: minutes(12) });

    const parserRoot = this.vfs.resolve("/", WORKSPACES_DIR.replace("~", this.vfs.home) + "/parser");
    this.state.workspaces = {
      default: { name: "default", root: this.repoRoot, change: mine.change },
      parser: {
        name: "parser",
        root: parserRoot,
        change: agentWork.change,
        agent: { name: "claude", harness: "Claude Code" },
      },
    };
    this.state.timelines[agentWork.change] = [
      { time: minutes(14), actor: PERSON.name, text: "prompt: Add a parser for the config file" },
      { time: minutes(13), actor: "claude", text: 'tool: Write {"file_path":"src/parse.rs"}' },
      { time: minutes(13), actor: "claude", text: "edit: A src/parse.rs" },
      { time: minutes(12), actor: "claude", text: 'tool: Bash {"command":"cargo test"}' },
      {
        time: minutes(12),
        actor: "claude",
        text: "reply: Added src/parse.rs, which splits the config into lines. Tests pass.",
      },
    ];
    this.vfs.checkout(this.repoRoot, mine.tree);
    this.vfs.mkdir(`${this.repoRoot}/.butter`);
    this.vfs.checkout(parserRoot, agentWork.tree);
    this.vfs.mkdir(`${parserRoot}/.butter`);
  }

  private addCommit(fields: Omit<Commit, "change" | "id">): Commit {
    const commit: Commit = { change: newChange(), id: newId(), ...fields };
    this.state.commits[commit.change] = commit;
    return commit;
  }

  /** The workspace whose directory holds `cwd`. */
  workspaceAt(cwd: string): Workspace | undefined {
    return Object.values(this.state.workspaces).find(
      (workspace) => cwd === workspace.root || cwd.startsWith(`${workspace.root}/`),
    );
  }

  /** Records what `run` changes as one operation, so undo can reverse it. */
  private record(description: string, change: () => void): void {
    const before = JSON.stringify(this.state);
    change();
    if (JSON.stringify(this.state) !== before) {
      this.ops.push({ id: newId(), description, time: new Date(), before });
      this.undone = [];
    }
  }

  /**
   * Records the files on disk in a workspace's working-copy commit. An
   * agent's edits go in the change's timeline too.
   */
  private snapshot(workspace: Workspace, editor = workspace.agent?.name): void {
    const commit = this.state.commits[workspace.change];
    const tree = this.vfs.tree(workspace.root);
    if (sameTree(commit.tree, tree)) {
      return;
    }
    this.record("snapshot working copy", () => {
      this.state.commits[commit.change] = { ...commit, tree, id: newId(), time: new Date() };
      const edited = changes(commit.tree, tree);
      if (editor && edited.length > 0) {
        this.timeline(commit.change).push({
          time: new Date(),
          actor: editor,
          text: `edit: ${edited.map(([kind, path]) => `${kind} ${path}`).join(", ")}`,
        });
      }
    });
  }

  private timeline(change: string): TimelineEvent[] {
    this.state.timelines[change] ??= [];
    return this.state.timelines[change];
  }

  private label(commit: Commit): string {
    if (commit.change === ROOT) {
      return "root";
    }
    const parent = commit.parent ? this.state.commits[commit.parent] : undefined;
    const empty = parent && sameTree(parent.tree, commit.tree) ? "(empty) " : "";
    return `${empty}${commit.description || "(no description)"}`;
  }

  private line(commit: Commit): string {
    return `${commit.change} ${commit.id} ${this.label(commit)}`;
  }

  /** A revision: `@`, `@-`, a workspace's `name@`, or a change ID prefix. */
  private resolve(workspace: Workspace, revision: string): Commit | undefined {
    const parents = revision.match(/-*$/)?.[0].length ?? 0;
    const base = revision.slice(0, revision.length - parents);
    let commit: Commit | undefined;
    if (base === "@") {
      commit = this.state.commits[workspace.change];
    } else if (base === "root") {
      commit = this.state.commits[ROOT];
    } else if (base.endsWith("@")) {
      const other = this.state.workspaces[base.slice(0, -1)];
      commit = other && this.state.commits[other.change];
    } else if (base.length > 0) {
      const matches = Object.values(this.state.commits).filter(
        (c) => c.change.startsWith(base) || c.id.startsWith(base),
      );
      commit = matches.length === 1 ? matches[0] : undefined;
    }
    for (let i = 0; i < parents && commit; i++) {
      commit = commit.parent ? this.state.commits[commit.parent] : undefined;
    }
    return commit;
  }

  /** Runs `butter ARGS` in `cwd`, and returns its exit status. */
  run(args: string[], cwd: string, io: Output): number {
    const [command = "", ...rest] = args;
    if (command === "" || command === "--help" || command === "-h" || command === "help") {
      this.help(io);
      return 0;
    }
    if (command === "--version" || command === "-V") {
      io.out("butter 0.1.0");
      return 0;
    }
    const workspace = this.workspaceAt(cwd);
    if (!workspace) {
      io.err(`error: no butter repository here; cd ${this.vfs.display(this.repoRoot)} to try one`);
      return 1;
    }
    for (const each of Object.values(this.state.workspaces)) {
      this.snapshot(each);
    }

    const flag = (name: string, short?: string): string | undefined => {
      const index = rest.findIndex((arg) => arg === name || arg === short);
      return index >= 0 ? rest[index + 1] : undefined;
    };
    const positional = rest.filter(
      (arg, index) => !arg.startsWith("-") && !(index > 0 && rest[index - 1].startsWith("-") && rest[index - 1] !== "--diff"),
    );

    switch (command) {
      case "status":
      case "st":
        return this.status(workspace, io);
      case "diff":
        return this.diff(workspace, flag("--revision", "-r") ?? "@", io);
      case "describe":
      case "desc":
        return this.describe(workspace, positional[0] ?? "@", flag("--message", "-m"), io);
      case "new":
        return this.new(workspace, flag("--message", "-m"), io);
      case "log":
        return this.log(workspace, Number(flag("--limit", "-n") ?? Infinity), io);
      case "workspace":
      case "w":
        return this.workspaceCommand(workspace, rest, io);
      case "peek":
        return this.peek(positional[0], rest.includes("--diff"), io);
      case "timeline":
        return this.showTimeline(workspace, flag("--revision", "-r") ?? "@", io);
      case "undo":
        return this.undo(workspace, io);
      case "redo":
        return this.redo(workspace, io);
      case "op":
        return this.opLog(Number(flag("--limit", "-n") ?? Infinity), io);
      default:
        io.err(`error: unrecognized subcommand '${command}'`);
        io.err("");
        io.err("For more information, try 'butter --help'.");
        return 2;
    }
  }

  private help(io: Output): void {
    for (const line of [
      "Version control for people and AI agents working together",
      "",
      "Usage: butter [OPTIONS] <COMMAND>",
      "",
      "Commands this playground knows:",
      "  status     Show the working copy's changes and its parent commits",
      "  diff       Show the changes a commit makes compared with its parent",
      "  describe   Set a commit's description: butter describe -m MESSAGE",
      "  new        Start a new, empty commit on top of the working-copy commit",
      "  log        Show the commit history, newest first",
      "  workspace  Add, list, and find workspaces for agents and tasks",
      "  peek       Show what another workspace is changing, without moving into it",
      "  timeline   Show the prompts, replies, tool calls, and edits behind a change",
      "  undo       Undo the latest operation in this workspace",
      "  redo       Redo the latest undo in this workspace",
      "  op log     Show the operation log",
    ]) {
      io.out(line);
    }
  }

  private status(workspace: Workspace, io: Output): number {
    const commit = this.state.commits[workspace.change];
    const parent = this.state.commits[commit.parent ?? ROOT];
    const changed = changes(parent.tree, commit.tree);
    if (changed.length === 0) {
      io.out("The working copy has no changes.");
    } else {
      io.out("Working copy changes:");
      for (const [kind, path] of changed) {
        io.out(`${kind} ${path}`);
      }
    }
    io.out(`Working copy  (@) : ${this.line(commit)}`);
    io.out(`Parent commit (@-): ${this.line(parent)}`);
    return 0;
  }

  private diff(workspace: Workspace, revision: string, io: Output): number {
    const commit = this.resolve(workspace, revision);
    if (!commit) {
      io.err(`error: revision "${revision}" doesn't match any commit`);
      return 1;
    }
    const parent = this.state.commits[commit.parent ?? ROOT];
    for (const [, path] of changes(parent.tree, commit.tree)) {
      for (const line of unifiedDiff(path, parent.tree[path], commit.tree[path])) {
        io.out(line);
      }
    }
    return 0;
  }

  private describe(workspace: Workspace, revision: string, message: string | undefined, io: Output): number {
    if (message === undefined) {
      io.err("error: there's no editor here; give the description with -m MESSAGE");
      return 1;
    }
    const commit = this.resolve(workspace, revision);
    if (!commit || commit.change === ROOT) {
      io.err(`error: revision "${revision}" doesn't match any commit`);
      return 1;
    }
    let described = commit;
    this.record(`describe commit ${commit.change}`, () => {
      described = { ...commit, description: message, id: newId() };
      this.state.commits[commit.change] = described;
    });
    io.out(`Described ${this.line(described)}`);
    return 0;
  }

  private new(workspace: Workspace, message: string | undefined, io: Output): number {
    const current = this.state.commits[workspace.change];
    let made = current;
    this.record("new empty commit", () => {
      made = this.addCommit({ parent: current.change, description: message ?? "", tree: current.tree, time: new Date() });
      workspace.change = made.change;
    });
    io.out(`Working copy  (@) : ${this.line(made)}`);
    return 0;
  }

  private log(workspace: Workspace, limit: number, io: Output): number {
    const shown = new Set<string>();
    for (const each of Object.values(this.state.workspaces)) {
      let change: string | null = each.change;
      while (change && !shown.has(change)) {
        shown.add(change);
        change = this.state.commits[change].parent;
      }
    }
    const commits = [...shown]
      .map((change) => this.state.commits[change])
      .sort((a, b) => b.time.valueOf() - a.time.valueOf() || (a.change === ROOT ? 1 : -1));
    for (const commit of commits.slice(0, limit)) {
      if (commit.change === ROOT) {
        io.out(`◆  ${commit.change} ${commit.id} root`);
        continue;
      }
      const symbol = commit.change === workspace.change ? "@" : "○";
      io.out(`${symbol}  ${commit.change} ${commit.id} ${PERSON.name} <${PERSON.email}> ${formatTime(commit.time)}`);
      io.out(`│  ${this.label(commit)}`);
    }
    return 0;
  }

  private workspaceCommand(current: Workspace, rest: string[], io: Output): number {
    const [sub, name] = rest;
    if (sub === "list" || sub === undefined) {
      for (const workspace of Object.values(this.state.workspaces)) {
        const mark = workspace === current ? "@" : " ";
        io.out(`${mark} ${workspace.name}: ${this.line(this.state.commits[workspace.change])}`);
        if (workspace.agent) {
          io.out(`    agent: ${workspace.agent.name}, ${workspace.agent.harness}`);
        }
      }
      return 0;
    }
    if (sub === "path") {
      const workspace = this.state.workspaces[name ?? current.name];
      if (!workspace) {
        io.err(`error: there's no workspace named ${name}`);
        return 1;
      }
      io.out(this.vfs.display(workspace.root));
      return 0;
    }
    if (sub === "add") {
      if (!name) {
        io.err("error: give the new workspace a name: butter workspace add NAME");
        return 2;
      }
      if (this.state.workspaces[name]) {
        io.err(`error: workspace ${name} already exists`);
        return 1;
      }
      const agentIndex = rest.indexOf("--agent");
      const harnessIndex = rest.indexOf("--harness");
      const root = this.vfs.resolve("/", `${WORKSPACES_DIR.replace("~", this.vfs.home)}/${name}`);
      this.record(`add workspace ${name}`, () => {
        // Your commit is finished, and both workspaces continue on top of it.
        const base = this.state.commits[current.change];
        const mine = this.addCommit({ parent: base.change, description: "", tree: base.tree, time: new Date() });
        const theirs = this.addCommit({ parent: base.change, description: "", tree: base.tree, time: new Date() });
        current.change = mine.change;
        this.state.workspaces[name] = {
          name,
          root,
          change: theirs.change,
          agent:
            agentIndex >= 0
              ? { name: rest[agentIndex + 1] ?? "agent", harness: harnessIndex >= 0 ? rest[harnessIndex + 1] : "" }
              : undefined,
        };
        this.vfs.checkout(root, base.tree);
        this.vfs.mkdir(`${root}/.butter`);
      });
      io.out(`Added workspace ${name} in ${this.vfs.display(root)}`);
      return 0;
    }
    io.err(`error: unrecognized subcommand '${sub}'`);
    return 2;
  }

  private peek(name: string | undefined, withDiff: boolean, io: Output): number {
    const workspace = name ? this.state.workspaces[name] : undefined;
    if (!workspace) {
      io.err(`error: there's no workspace named ${name ?? "(none given)"}; see butter workspace list`);
      return 1;
    }
    const commit = this.state.commits[workspace.change];
    const parent = this.state.commits[commit.parent ?? ROOT];
    io.out(`Workspace ${workspace.name}: ${this.line(commit)}`);
    if (workspace.agent) {
      io.out(`Agent: ${workspace.agent.name}, ${workspace.agent.harness}`);
    }
    for (const [kind, path] of changes(parent.tree, commit.tree)) {
      if (withDiff) {
        unifiedDiff(path, parent.tree[path], commit.tree[path]).forEach((line) => io.out(line));
      } else {
        io.out(`${kind} ${path}`);
      }
    }
    return 0;
  }

  private showTimeline(workspace: Workspace, revision: string, io: Output): number {
    const commit = this.resolve(workspace, revision);
    if (!commit) {
      io.err(`error: revision "${revision}" doesn't match any commit`);
      return 1;
    }
    io.out(`Change ${this.line(commit)}`);
    const events = this.state.timelines[commit.change] ?? [];
    if (events.length === 0) {
      io.out("No events recorded.");
      return 0;
    }
    const owner = Object.values(this.state.workspaces).find((each) => each.change === commit.change);
    io.out(`Person: ${PERSON.name} <${PERSON.email}>`);
    if (owner?.agent) {
      io.out(`Agent:  ${owner.agent.name}, ${owner.agent.harness}`);
    }
    events.forEach((event, index) => {
      if (event.text.startsWith("prompt:")) {
        io.out("── turn ──");
      }
      io.out(`#${String(index + 1).padEnd(3)} ${formatTime(event.time)}  ${event.actor.padEnd(12)} ${event.text}`);
    });
    return 0;
  }

  private undo(workspace: Workspace, io: Output): number {
    const op = this.ops.pop();
    if (!op) {
      io.err("error: there's nothing to undo in this workspace");
      return 1;
    }
    const after = JSON.stringify(this.state);
    this.restore(op.before);
    this.undone.push({ ...op, before: after });
    io.out(`Undid operation ${op.id}: ${op.description}`);
    this.showWorkingCopy(workspace.name, io);
    return 0;
  }

  private redo(workspace: Workspace, io: Output): number {
    const op = this.undone.pop();
    if (!op) {
      io.err("error: there is no undo to redo in this workspace");
      return 1;
    }
    const before = JSON.stringify(this.state);
    this.restore(op.before);
    this.ops.push({ ...op, before });
    io.out(`Redid operation ${op.id}: ${op.description}`);
    this.showWorkingCopy(workspace.name, io);
    return 0;
  }

  /** The working-copy commit of the workspace named `name`, as it is now. */
  private showWorkingCopy(name: string, io: Output): void {
    const workspace = this.state.workspaces[name];
    if (workspace) {
      io.out(`Working copy  (@) : ${this.line(this.state.commits[workspace.change])}`);
    }
  }

  /** Puts back a saved state, and checks out each workspace's files. */
  private restore(saved: string): void {
    this.state = JSON.parse(saved, (key, value) =>
      key === "time" && typeof value === "string" ? new Date(value) : value,
    );
    for (const workspace of Object.values(this.state.workspaces)) {
      this.vfs.checkout(workspace.root, this.state.commits[workspace.change].tree);
      this.vfs.mkdir(`${workspace.root}/.butter`);
    }
  }

  private opLog(limit: number, io: Output): number {
    const ops = [...this.ops].reverse().slice(0, limit);
    if (ops.length === 0) {
      io.out("No operations yet. Change a file, then run a butter command.");
      return 0;
    }
    ops.forEach((op, index) => {
      io.out(`${index === 0 ? "@" : "○"}  ${op.id} ${PERSON.email}@playground ${formatTime(op.time)}`);
      io.out(`│  ${op.description}`);
    });
    return 0;
  }

  /** A pretend agent working in `cwd`'s workspace: it writes a file for the prompt, and the timeline records it. */
  agent(prompt: string, cwd: string, io: Output): number {
    const workspace = this.workspaceAt(cwd);
    if (!workspace) {
      io.err("claude: run me inside a butter workspace, such as ~/src/app");
      return 1;
    }
    this.snapshot(workspace);
    const slug =
      prompt
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 24) || "task";
    const path = `src/${slug}.rs`;
    const events = this.timeline(workspace.change);
    const actor = workspace.agent?.name ?? "claude";
    events.push({ time: new Date(), actor: PERSON.name, text: `prompt: ${prompt}` });
    io.out(`\x1b[2m● Thinking about "${prompt}"…\x1b[0m`);
    events.push({ time: new Date(), actor, text: `tool: Write {"file_path":"${path}"}` });
    this.vfs.write(`${workspace.root}/${path}`, `// ${prompt}\npub fn ${slug}() {\n    todo!()\n}\n`);
    io.out(`\x1b[2m● Write ${path}\x1b[0m`);
    this.snapshot(workspace, actor);
    const reply = `Started ${path} for "${prompt}". The body is still todo!().`;
    this.timeline(workspace.change).push({ time: new Date(), actor, text: `reply: ${reply}` });
    io.out(reply);
    return 0;
  }
}
