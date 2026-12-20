// The playground's shell: a line editor and a handful of commands, over the
// in-memory filesystem, with butter and a pretend agent installed.

import { Butter, type Output } from "./butter";
import { Vfs } from "./vfs";

const HOME = "/home/you";
const REPO = `${HOME}/src/app`;

const YELLOW = "\x1b[33m";
const RED = "\x1b[31m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

const COMMANDS = ["butter", "btr", "claude", "ls", "cd", "pwd", "cat", "echo", "touch", "mkdir", "rm", "clear", "help"];

/** Splits a command line into words, keeping quoted text together. */
function words(line: string): string[] {
  const found: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const match of line.matchAll(pattern)) {
    found.push(match[1] ?? match[2] ?? match[3]);
  }
  return found;
}

export class Shell {
  private vfs = new Vfs(HOME);
  private butter: Butter;
  private cwd = REPO;
  private line = "";
  private cursor = 0;
  private history: string[] = [];
  private historyIndex = 0;

  constructor(private write: (text: string) => void) {
    this.butter = new Butter(this.vfs, REPO);
  }

  start(): void {
    this.print(`${BOLD}a pretend machine with butter installed.${RESET} Nothing here leaves your browser.`);
    this.print(`try ${YELLOW}butter log${RESET}, ${YELLOW}butter peek parser${RESET}, or ${YELLOW}claude "add a cli"${RESET}. Type ${YELLOW}help${RESET} for more.`);
    this.print("");
    this.prompt();
  }

  private print(text: string): void {
    this.write(`${text}\r\n`);
  }

  private prompt(): void {
    this.write(`${YELLOW}${this.vfs.display(this.cwd)}${RESET} $ `);
  }

  /** Redraws the line being edited, with the cursor in place. */
  private redraw(): void {
    this.write(`\r\x1b[2K${YELLOW}${this.vfs.display(this.cwd)}${RESET} $ ${this.line}`);
    const back = this.line.length - this.cursor;
    if (back > 0) {
      this.write(`\x1b[${back}D`);
    }
  }

  /** Handles what the terminal sends: typed text and control sequences. */
  input(data: string): void {
    if (data.length > 1 && !data.startsWith("\x1b")) {
      // Pasted text: run each complete line.
      for (const char of data.replace(/\r\n/g, "\r")) {
        this.input(char);
      }
      return;
    }
    switch (data) {
      case "\r":
        this.write("\r\n");
        this.submit();
        return;
      case "\x7f":
      case "\b":
        if (this.cursor > 0) {
          this.line = this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor);
          this.cursor--;
          this.redraw();
        }
        return;
      case "\x03":
        this.write("^C\r\n");
        this.line = "";
        this.cursor = 0;
        this.prompt();
        return;
      case "\x0c":
        this.write("\x1b[2J\x1b[H");
        this.redraw();
        return;
      case "\t":
        this.complete();
        return;
      case "\x1b[A":
        this.recall(-1);
        return;
      case "\x1b[B":
        this.recall(1);
        return;
      case "\x1b[C":
        if (this.cursor < this.line.length) {
          this.cursor++;
          this.write(data);
        }
        return;
      case "\x1b[D":
        if (this.cursor > 0) {
          this.cursor--;
          this.write(data);
        }
        return;
      case "\x1b[H":
      case "\x01":
        this.cursor = 0;
        this.redraw();
        return;
      case "\x1b[F":
      case "\x05":
        this.cursor = this.line.length;
        this.redraw();
        return;
    }
    if (data >= " " && !data.startsWith("\x1b")) {
      this.line = this.line.slice(0, this.cursor) + data + this.line.slice(this.cursor);
      this.cursor += data.length;
      this.redraw();
    }
  }

  private recall(step: number): void {
    const index = this.historyIndex + step;
    if (index < 0 || index > this.history.length) {
      return;
    }
    this.historyIndex = index;
    this.line = this.history[index] ?? "";
    this.cursor = this.line.length;
    this.redraw();
  }

  /** Completes the first word as a command, or a later one as a path. */
  private complete(): void {
    const before = this.line.slice(0, this.cursor);
    const start = before.lastIndexOf(" ") + 1;
    const partial = before.slice(start);
    let options: string[];
    if (start === 0) {
      options = COMMANDS.filter((command) => command.startsWith(partial)).map((command) => `${command} `);
    } else {
      const slash = partial.lastIndexOf("/");
      const dirPart = slash >= 0 ? partial.slice(0, slash + 1) : "";
      const namePart = partial.slice(slash + 1);
      const dir = this.vfs.resolve(this.cwd, dirPart || ".");
      options = this.vfs
        .list(dir)
        .filter((name) => name.startsWith(namePart))
        .map((name) => dirPart + name);
    }
    if (options.length === 1) {
      const insert = options[0].slice(partial.length);
      this.line = this.line.slice(0, this.cursor) + insert + this.line.slice(this.cursor);
      this.cursor += insert.length;
      this.redraw();
    } else if (options.length > 1) {
      this.write("\r\n");
      this.print(options.join("  "));
      this.redraw();
    }
  }

  private submit(): void {
    const line = this.line.trim();
    this.line = "";
    this.cursor = 0;
    if (line) {
      this.history.push(line);
    }
    this.historyIndex = this.history.length;
    if (line) {
      this.execute(line);
    }
    this.prompt();
  }

  private execute(line: string): void {
    // `echo text > file` and `>>` write files.
    const redirect = line.match(/^(.*?)\s*(>>?)\s*(\S+)$/);
    let output: string[] | undefined;
    let commandLine = line;
    if (redirect && redirect[1].trim().startsWith("echo")) {
      commandLine = redirect[1];
      output = [];
    }
    const io: Output = {
      out: (text) => (output ? output.push(text) : this.print(text)),
      err: (text) => this.print(`${RED}${text}${RESET}`),
    };
    const [command, ...args] = words(commandLine);
    this.run(command, args, io);
    if (redirect && output) {
      const path = this.vfs.resolve(this.cwd, redirect[3]);
      if (this.vfs.isDir(path)) {
        io.err(`${redirect[3]}: is a directory`);
        return;
      }
      const text = output.map((text) => `${text}\n`).join("");
      this.vfs.write(path, redirect[2] === ">>" ? (this.vfs.read(path) ?? "") + text : text);
    }
  }

  private run(command: string, args: string[], io: Output): void {
    const path = (arg: string) => this.vfs.resolve(this.cwd, arg);
    switch (command) {
      case "butter":
      case "btr":
        this.butter.run(args, this.cwd, io);
        return;
      case "claude": {
        const prompt = args.join(" ");
        if (!prompt) {
          io.err('claude: ask for something, such as claude "add a cli"');
          return;
        }
        this.butter.agent(prompt, this.cwd, io);
        return;
      }
      case "help":
        for (const text of [
          `${BOLD}butter${RESET}      status, diff, describe -m, new, log, workspace, peek, timeline, undo, redo, op log`,
          `${BOLD}claude${RESET}      claude "PROMPT" makes a pretend agent edit files here, and butter records it`,
          `${BOLD}files${RESET}       ls, cd, pwd, cat, echo TEXT > FILE, touch, mkdir, rm, clear`,
          "",
          `The agent's workspace is at ${YELLOW}butter workspace path parser${RESET}; cd there to see its files.`,
        ]) {
          io.out(text);
        }
        return;
      case "ls": {
        const target = path(args.find((arg) => !arg.startsWith("-")) ?? ".");
        if (this.vfs.isFile(target)) {
          io.out(args[0]);
        } else if (this.vfs.isDir(target)) {
          const all = args.includes("-a") || args.includes("-la");
          const names = this.vfs.list(target).filter((name) => all || !name.startsWith("."));
          if (names.length > 0) {
            io.out(names.join("  "));
          }
        } else {
          io.err(`ls: ${args[0]}: No such file or directory`);
        }
        return;
      }
      case "cd": {
        const target = path(args[0] ?? "~");
        if (this.vfs.isDir(target)) {
          this.cwd = target;
        } else {
          io.err(`cd: no such directory: ${args[0]}`);
        }
        return;
      }
      case "pwd":
        io.out(this.cwd);
        return;
      case "cat":
        for (const arg of args) {
          const text = this.vfs.read(path(arg));
          if (text === undefined) {
            io.err(`cat: ${arg}: No such file or directory`);
          } else {
            text.replace(/\n$/, "").split("\n").forEach((textLine) => io.out(textLine));
          }
        }
        return;
      case "echo":
        io.out(args.join(" "));
        return;
      case "touch":
        for (const arg of args) {
          const target = path(arg);
          if (!this.vfs.isFile(target)) {
            this.vfs.write(target, "");
          }
        }
        return;
      case "mkdir":
        args.filter((arg) => !arg.startsWith("-")).forEach((arg) => this.vfs.mkdir(path(arg)));
        return;
      case "rm":
        for (const arg of args.filter((arg) => !arg.startsWith("-"))) {
          const target = path(arg);
          if (this.vfs.isDir(target) && !args.some((flag) => flag.startsWith("-r"))) {
            io.err(`rm: ${arg}: is a directory`);
          } else if (this.vfs.isFile(target) || this.vfs.isDir(target)) {
            this.vfs.remove(target);
          } else {
            io.err(`rm: ${arg}: No such file or directory`);
          }
        }
        return;
      case "clear":
        this.write("\x1b[2J\x1b[H");
        return;
      case "git":
        io.err("git: not here. This machine only has butter.");
        return;
      default:
        io.err(`${command}: command not found. Type help to see what's here.`);
    }
  }
}
