// Help centre check: every guide is real, links work, every page has a guide.
// Run with: npm run help:check
import fs from "node:fs";
import { HELP_CATEGORIES, PAGE_GUIDES, guideForPath, loadGuides, renderGuide, searchGuides, guideKey } from "../src/lib/help";
import { navigation } from "../src/lib/nav";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => {
  if (!cond) fails++;
  console.log(cond ? "PASS" : "FAIL", name, cond ? "" : JSON.stringify(detail).slice(0, 600));
};

const all = loadGuides();
const keys = new Set(all.map(guideKey));
const has = (k: string) => keys.has(k);

ok("guides are found in every category", HELP_CATEGORIES.every((c) => all.some((g) => g.category === c.key)), HELP_CATEGORIES.filter((c) => !all.some((g) => g.category === c.key)).map((c) => c.key));
ok("every guide has a title, a summary (20+ chars) and 4+ keywords", all.every((g) => g.title !== g.slug && g.summary.length >= 20 && g.keywords.split(",").filter((k) => k.trim()).length >= 4), all.filter((g) => g.summary.length < 20 || g.keywords.split(",").length < 4).map(guideKey));
const thin = all.filter((g) => g.body.split(/\s+/).length < 80);
ok("no guide is a stub (80+ words)", thin.length === 0, thin.map(guideKey));
const orders = all.filter((g, i) => all.findIndex((x) => x.category === g.category && x.order === g.order) !== i);
ok("order numbers are unique inside a category", orders.length === 0, orders.map(guideKey));

const badLinks: string[] = [];
for (const g of all) {
  for (const m of g.body.matchAll(/\]\(help:([a-z0-9-]+\/[a-z0-9-]+)\)/g)) if (!has(m[1])) badLinks.push(`${guideKey(g)} → ${m[1]}`);
  for (const m of g.body.matchAll(/\]\((\/[^)\s]*)\)/g)) if (!/^\/[a-zA-Z0-9/_-]*$/.test(m[1])) badLinks.push(`${guideKey(g)} → ${m[1]}`);
}
ok("every link between guides points to a guide that exists", badLinks.length === 0, badLinks);

ok("raw HTML and javascript: links are made safe", /&lt;script&gt;/.test(renderGuide("Hi <script>alert(1)</script>").html) && !/<a /.test(renderGuide("[x](javascript:alert(1))").html));
ok("headings get ids, tables and lists render", (() => { const r = renderGuide("## Hello world\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- one\n- two"); return r.toc[0].id === "hello-world" && /<table/.test(r.html) && /<ul><li>one/.test(r.html); })());

ok("the ? icon targets exist", PAGE_GUIDES.every(([, k]) => has(k)), PAGE_GUIDES.filter(([, k]) => !has(k)));
const fallback = "getting-started/welcome";
const sidebar = navigation.flatMap((s) => s.items.flatMap((i) => [i.href, ...(i.children ?? []).map((c) => c.href)]));
ok("every sidebar page has its own guide (not the fallback)", sidebar.filter((h) => h !== "/help" && guideForPath(h) === fallback).length === 0, sidebar.filter((h) => guideForPath(h) === fallback));
const dirs = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dirs(`${d}/${e.name}`) : e.name === "page.tsx" ? [d] : []));
const pages = dirs("src/app/(app)").map((d) => d.replace("src/app/(app)", "").replace(/\[[^\]]+\]/g, "x") || "/").filter((p) => !p.includes("[...") && !p.includes("...slug") && p !== "/forbidden");
ok("every app page opens a real guide", pages.every((p) => has(guideForPath(p))), pages.filter((p) => !has(guideForPath(p))));
const steps = [...fs.readFileSync("src/lib/onboarding.ts", "utf8").matchAll(/guide: "([^"]+)"/g)].map((m) => m[1]);
ok("every checklist step has a guide button target", steps.length === 14 && steps.every(has), steps.filter((s) => !has(s)));
ok("access paths in guides are real pages", all.every((g) => !g.access || pages.some((p) => p === g.access || p.startsWith(g.access + "/"))), all.filter((g) => g.access && !pages.some((p) => p === g.access || p.startsWith(g.access + "/"))).map(guideKey));
ok("the checklist, lock screen and roles are explained", ["getting-started/getting-started-checklist", "account-and-settings/lock-screen", "getting-started/roles-and-access", "help/faq", "help/glossary"].every(has));

const top = (q: string) => searchGuides(q, all)[0]?.guide.slug;
ok("search finds guides by title, keywords and text", top("create invoice") === "create-an-invoice" && top("route rates price") === "route-rates" && top("lock screen") === "lock-screen" && searchGuides("xyzzynothing", all).length === 0, [top("create invoice"), top("route rates price"), top("lock screen")]);

console.log(fails ? `\n${fails} check(s) failed` : "\nAll help checks passed");
process.exit(fails ? 1 : 0);
