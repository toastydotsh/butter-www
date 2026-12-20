// An in-memory filesystem for the playground. Paths are absolute, with `/`
// between components; `~` stands for the home directory.

export class Vfs {
  private files = new Map<string, string>();
  private dirs = new Set<string>(["/"]);

  constructor(readonly home: string) {
    this.mkdir(home);
  }

  /** `path` relative to `cwd`, with `~`, `.`, and `..` resolved. */
  resolve(cwd: string, path: string): string {
    let full = path;
    if (path === "~" || path.startsWith("~/")) {
      full = this.home + path.slice(1);
    } else if (!path.startsWith("/")) {
      full = `${cwd}/${path}`;
    }
    const parts: string[] = [];
    for (const part of full.split("/")) {
      if (part === "" || part === ".") {
        continue;
      }
      if (part === "..") {
        parts.pop();
      } else {
        parts.push(part);
      }
    }
    return `/${parts.join("/")}`;
  }

  /** `path` as a prompt shows it, with the home directory as `~`. */
  display(path: string): string {
    if (path === this.home) {
      return "~";
    }
    return path.startsWith(`${this.home}/`) ? `~${path.slice(this.home.length)}` : path;
  }

  isDir(path: string): boolean {
    return this.dirs.has(path);
  }

  isFile(path: string): boolean {
    return this.files.has(path);
  }

  read(path: string): string | undefined {
    return this.files.get(path);
  }

  /** Writes a file, making the directories above it. */
  write(path: string, text: string): void {
    this.mkdir(parent(path));
    this.files.set(path, text);
  }

  mkdir(path: string): void {
    let dir = path;
    while (dir !== "/" && !this.dirs.has(dir)) {
      this.dirs.add(dir);
      dir = parent(dir);
    }
  }

  /** Removes a file, or a directory and everything in it. */
  remove(path: string): void {
    this.files.delete(path);
    for (const name of [...this.files.keys()]) {
      if (name.startsWith(`${path}/`)) {
        this.files.delete(name);
      }
    }
    for (const dir of [...this.dirs]) {
      if (dir === path || dir.startsWith(`${path}/`)) {
        this.dirs.delete(dir);
      }
    }
  }

  /** The names in a directory, with `/` after directories, sorted. */
  list(dir: string): string[] {
    const names = new Set<string>();
    const prefix = dir === "/" ? "/" : `${dir}/`;
    for (const path of [...this.files.keys(), ...this.dirs]) {
      if (path.startsWith(prefix) && path !== dir) {
        const rest = path.slice(prefix.length);
        const name = rest.split("/")[0];
        names.add(this.dirs.has(prefix + name) ? `${name}/` : name);
      }
    }
    return [...names].sort();
  }

  /** Every file under `root`, by path relative to it, leaving out `.butter`. */
  tree(root: string): Record<string, string> {
    const tree: Record<string, string> = {};
    for (const [path, text] of this.files) {
      if (path.startsWith(`${root}/`)) {
        const relative = path.slice(root.length + 1);
        if (!relative.startsWith(".butter/")) {
          tree[relative] = text;
        }
      }
    }
    return tree;
  }

  /** Makes the files under `root` exactly `tree`, as a checkout does. */
  checkout(root: string, tree: Record<string, string>): void {
    for (const relative of Object.keys(this.tree(root))) {
      this.files.delete(`${root}/${relative}`);
    }
    for (const dir of [...this.dirs]) {
      if (dir.startsWith(`${root}/`) && !dir.startsWith(`${root}/.butter`)) {
        this.dirs.delete(dir);
      }
    }
    for (const [relative, text] of Object.entries(tree)) {
      this.write(`${root}/${relative}`, text);
    }
  }
}

export function parent(path: string): string {
  const index = path.lastIndexOf("/");
  return index <= 0 ? "/" : path.slice(0, index);
}
