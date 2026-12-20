// butter's documentation, read from its GitHub repository and rendered here.

import { Marked, type Tokens } from "marked";

import { cachedText } from "./cache";
import { REPO, REPO_URL } from "./releases";

const RAW = `https://raw.githubusercontent.com/${REPO}/main`;

/** Repository files that have a page on this site. */
const PAGES: Record<string, string> = {
  "README.md": "/commands",
  "docs/design.md": "/manifesto",
};

export interface Heading {
  depth: number;
  text: string;
  id: string;
}

export interface Doc {
  html: string;
  headings: Heading[];
  source: string;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9 -]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * A repository link, from the file at `from`, as a link here: to a page on
 * this site when there is one, and otherwise to the file on GitHub.
 */
function rewrite(href: string, from: string): string {
  if (/^[a-z]+:/i.test(href) || href.startsWith("#")) {
    return href;
  }
  const [path, hash] = href.split("#");
  const base = from.includes("/") ? from.slice(0, from.lastIndexOf("/") + 1) : "";
  const parts: string[] = [];
  for (const part of `${base}${path}`.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  const target = parts.join("/");
  const page = PAGES[target];
  const url = page ?? `${REPO_URL}/blob/main/${target}`;
  return hash ? `${url}#${hash}` : url;
}

function render(markdown: string, from: string): Doc {
  const headings: Heading[] = [];
  const marked = new Marked({
    renderer: {
      heading(this: { parser: { parseInline(tokens: Tokens.Generic[]): string } }, { tokens, depth, text }: Tokens.Heading) {
        const id = slug(text);
        headings.push({ depth, text, id });
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      link(this: { parser: { parseInline(tokens: Tokens.Generic[]): string } }, { href, title, tokens }: Tokens.Link) {
        const titleAttribute = title ? ` title="${title}"` : "";
        return `<a href="${rewrite(href, from)}"${titleAttribute}>${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });
  const html = marked.parse(markdown, { async: false });
  return { html, headings, source: `${REPO_URL}/blob/main/${from}` };
}

/** The lines from the heading `title` up to the next heading of its level or above. */
function section(markdown: string, title: string): string {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => /^#+ /.test(line) && line.replace(/^#+ /, "") === title);
  if (start < 0) {
    return markdown;
  }
  const depth = lines[start].indexOf(" ");
  let inFence = false;
  const end = lines.findIndex((line, index) => {
    if (line.startsWith("```")) inFence = !inFence;
    const match = !inFence && line.match(/^(#+) /);
    return index > start && match && match[1].length <= depth;
  });
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

/** How to use butter: the README's Usage section. */
export async function getUsage(): Promise<Doc> {
  const readme = await cachedText(`${RAW}/README.md`);
  return { ...render(section(readme, "Usage"), "README.md"), source: `${REPO_URL}#usage` };
}

/** The design document. Its title is the page's, so it's left out. */
export async function getDesign(): Promise<Doc> {
  const design = await cachedText(`${RAW}/docs/design.md`);
  return render(design.replace(/^# .*\n/, ""), "docs/design.md");
}
