import fs from "node:fs";
import path from "node:path";

/**
 * Help centre: Markdown guides in help/<category>/<slug>.md, each with a small front-matter block
 * (title, summary, keywords, order, access). Read once, searched in memory, and turned into safe HTML
 * (raw HTML in the files is escaped). `access` is a page path: only people who can open that page see the guide.
 */
export const HELP_CATEGORIES: { key: string; title: string; icon: string; description: string }[] = [
  { key: "getting-started", title: "Getting started", icon: "rocket-launch", description: "Sign in, find your way and learn how a job flows" },
  { key: "jobs", title: "Jobs and dispatch", icon: "package", description: "Create jobs, assign trucks and drivers, deliver, track and cancel" },
  { key: "customers-and-prices", title: "Customers and prices", icon: "buildings", description: "Customers, locations and the fixed route prices" },
  { key: "fleet-and-people", title: "Fleet and people", icon: "truck", description: "Trucks, drivers, staff, attendance and maintenance" },
  { key: "money", title: "Money", icon: "money", description: "Invoices, payments, expenses, payroll and cash flow" },
  { key: "stock-and-reports", title: "Stock and reports", icon: "chart-bar", description: "Inventory and the five reports" },
  { key: "account-and-settings", title: "Account and settings", icon: "gear", description: "Your account, users, the activity log and the lock screen" },
  { key: "help", title: "Problems, answers and words", icon: "lifebuoy", description: "Fixes, common questions and a glossary" },
];

export type Guide = { category: string; slug: string; title: string; summary: string; keywords: string; order: number; access: string; body: string };

const DIR = path.join(process.cwd(), "help");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const headingId = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";

function inline(text: string): string {
  let h = esc(text);
  h = h.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t: string, u: string) => {
    if (/^help:[a-z0-9-]+\/[a-z0-9-]+$/.test(u)) return `<a href="/help/${u.slice(5)}">${t}</a>`;
    if (/^\/[a-zA-Z0-9/_-]*$/.test(u)) return `<a href="${u}">${t}</a>`;
    if (/^https:\/\/[^"]+$/.test(u)) return `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
    return t; // anything else (javascript:, data:) is shown as plain text
  });
  return h;
}

/** A small Markdown: ## / ### headings, paragraphs, - and 1. lists, > tips, | tables |, ---. */
export function renderGuide(md: string): { html: string; toc: { id: string; title: string }[] } {
  const L = md.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  const toc: { id: string; title: string }[] = [];
  const listRe = /^\s*([-*]|\d+\.)\s+/;
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    const m = l.match(/^(#{2,3})\s+(.+)$/);
    if (m) {
      const t = m[2].trim();
      if (m[1] === "##") { const id = headingId(t); toc.push({ id, title: t }); out.push(`<h2 id="${id}">${inline(t)}</h2>`); } else out.push(`<h3>${inline(t)}</h3>`);
      i++; continue;
    }
    if (/^---+$/.test(l.trim())) { out.push("<hr>"); i++; continue; }
    if (/^>/.test(l)) {
      const b: string[] = [];
      while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, ""));
      out.push(`<div class="help-tip">${inline(b.join(" "))}</div>`); continue;
    }
    if (/^\|/.test(l) && /^\|[\s:|-]+\|?\s*$/.test(L[i + 1] ?? "")) {
      const row = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
      const head = row(l); i += 2;
      const rows: string[][] = [];
      while (i < L.length && /^\|/.test(L[i])) rows.push(row(L[i++]));
      out.push(`<div class="overflow-x-auto"><table><thead><tr>${head.map((x) => `<th>${inline(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${inline(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (listRe.test(l)) {
      const ord = /^\s*\d+\./.test(l);
      const items: string[] = [];
      while (i < L.length && listRe.test(L[i])) items.push(L[i++].replace(listRe, ""));
      out.push(`<${ord ? "ol" : "ul"}>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</${ord ? "ol" : "ul"}>`); continue;
    }
    const p: string[] = [];
    while (i < L.length && L[i].trim() && !/^(#{2,3}\s|>|\||---+$)/.test(L[i]) && !listRe.test(L[i])) p.push(L[i++]);
    out.push(`<p>${inline(p.join(" "))}</p>`);
  }
  return { html: out.join("\n"), toc };
}

let cache: Guide[] | null = null;
export function loadGuides(): Guide[] {
  if (cache && process.env.NODE_ENV !== "development") return cache;
  const all: Guide[] = [];
  for (const { key } of HELP_CATEGORIES) {
    const dir = path.join(DIR, key);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => /^[a-z0-9-]+\.md$/.test(x))) {
      const raw = fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n");
      const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
      const meta: Record<string, string> = {};
      if (m) for (const ln of m[1].split("\n")) { const k = ln.match(/^(\w+):\s*(.*)$/); if (k) meta[k[1]] = k[2].trim(); }
      all.push({ category: key, slug: f.slice(0, -3), title: meta.title || f.slice(0, -3), summary: meta.summary || "", keywords: meta.keywords || "", order: Number(meta.order) || 99, access: meta.access || "", body: m ? m[2] : raw });
    }
  }
  const rank = (c: string) => HELP_CATEGORIES.findIndex((x) => x.key === c);
  all.sort((a, b) => rank(a.category) - rank(b.category) || a.order - b.order || a.title.localeCompare(b.title));
  return (cache = all);
}

export const guideKey = (g: Pick<Guide, "category" | "slug">) => `${g.category}/${g.slug}`;
export const findGuide = (category: string, slug: string) => loadGuides().find((g) => g.category === category && g.slug === slug) ?? null;

const STOP = new Set("a an the to of in on for and or is are was be do does did how what why where when can i my me we you it its with not no cannot cant dont from at by this that working work works problem issue".split(" "));

export type SearchHit = { guide: Guide; snippet: string; score: number };

export function searchGuides(term: string, visible: Guide[]): SearchHit[] {
  const q0 = String(term ?? "").toLowerCase().slice(0, 100);
  let words = q0.split(/[^a-z0-9.]+/).filter(Boolean);
  const real = words.filter((w) => !STOP.has(w));
  if (real.length) words = real;
  words = words.slice(0, 8);
  if (!words.length) return [];
  const need = Math.ceil(words.length / 2);
  const hits: SearchHit[] = [];
  for (const g of visible) {
    const t = g.title.toLowerCase(), k = g.keywords.toLowerCase(), s = g.summary.toLowerCase(), b = g.body.toLowerCase();
    let score = 0, n = 0;
    for (const ph of k.split(",")) if (ph.trim().length >= 4 && q0.includes(ph.trim())) score += 15;
    for (const w of words) {
      const x = (t.includes(w) ? 10 : 0) + (k.includes(w) ? 6 : 0) + (s.includes(w) ? 3 : 0) + (b.includes(w) ? 1 : 0);
      if (x) { n++; score += x; }
    }
    if (n < need) continue;
    const w0 = words.find((w) => b.includes(w));
    const flat = g.body.replace(/[#*|>`\n]+/g, " ").replace(/\s+/g, " ").trim();
    const pos = w0 ? Math.max(0, flat.toLowerCase().indexOf(w0) - 60) : 0;
    hits.push({ guide: g, score: score + n * 20, snippet: w0 ? (pos > 0 ? "… " : "") + flat.slice(pos, pos + 180) : g.summary });
  }
  return hits.sort((x, y) => y.score - x.score).slice(0, 30);
}

export { PAGE_GUIDES, guideForPath } from "@/lib/help-pages";
