// Small Markdown renderer for blog posts: ## / ### headings, paragraphs, - and 1. lists, pipe tables,
// **bold**, *italic*, [links](/path or https://...). Everything else is escaped text, so a post can
// never inject HTML or scripts. Pure, unit-tested.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

function inline(s: string): string {
  let out = esc(s);
  out = out.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]*)\)/g, (_, text, href) => {
    const ext = /^https?:/.test(href);
    return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ""}>${text}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return out;
}

export const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*?([^*]+)\*\*?/g, "$1").trim();

export type Heading = { level: 2 | 3; text: string; id: string };

export function renderMarkdown(md: string): { html: string; headings: Heading[]; faq: { q: string; a: string }[] } {
  const lines = md.replace(/\r/g, "").split("\n");
  const html: string[] = [];
  const headings: Heading[] = [];
  const faq: { q: string; a: string }[] = [];
  let pendingQ: string | null = null;
  const ids = new Set<string>();
  let i = 0;
  const para = (text: string) => {
    html.push(`<p>${inline(text)}</p>`);
    if (pendingQ) { faq.push({ q: pendingQ, a: plain(text) }); pendingQ = null; }
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{2,3})\s+(.+)$/);
    if (h) {
      const level = h[1].length as 2 | 3, text = h[2].trim();
      let id = slugify(plain(text)) || "section";
      while (ids.has(id)) id += "-2";
      ids.add(id);
      headings.push({ level, text: plain(text), id });
      html.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      pendingQ = plain(text).endsWith("?") ? plain(text) : null;
      i++; continue;
    }
    if (/^\|.*\|\s*$/.test(line) && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) body.push(cells(lines[i++]));
      html.push(`<div class="tbl"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${
        body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      pendingQ = null;
      continue;
    }
    if (/^(-|\d+\.)\s+/.test(line)) {
      const ordered = /^\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^(-|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^(-|\d+\.)\s+/, ""));
      html.push(`<${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
      if (pendingQ) { faq.push({ q: pendingQ, a: items.map(plain).join(" ") }); pendingQ = null; }
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|(-|\d+\.)\s|\|)/.test(lines[i])) buf.push(lines[i++].trim());
    para(buf.join(" "));
  }
  return { html: html.join("\n"), headings, faq };
}
