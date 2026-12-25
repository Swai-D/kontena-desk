import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireUser } from "@/lib/auth/session";
import { canAccess } from "@/lib/auth/permissions";
import { HELP_CATEGORIES, loadGuides, searchGuides } from "@/lib/help";
import { showChecklist } from "@/app/(app)/onboarding-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Help" };

export default async function HelpPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = String((await searchParams).q ?? "").trim().slice(0, 100);
  const visible = loadGuides().filter((g) => !g.access || canAccess(user.role, g.access));
  const hits = q ? searchGuides(q, visible) : [];

  return (
    <>
      <PageHeader title="Help" subtitle="Short guides for every page. Search, or pick a topic." />

      <form action="/help" method="get" role="search" className="bg-white border border-border-color rounded-md p-3 mb-3 flex gap-2">
        <input
          name="q"
          type="search"
          defaultValue={q}
          maxLength={100}
          aria-label="Search the help"
          placeholder="What do you want to do? e.g. create invoice, assign driver, add truck"
          className="flex-1 px-3 py-2 text-sm border border-border-color rounded-md bg-white focus:outline-none focus:ring-0"
        />
        <button type="submit" className="btn-sm bg-primary border-primary text-white inline-flex items-center gap-2">
          <i className="ph-duotone ph-magnifying-glass" /> Search
        </button>
      </form>

      {q ? (
        <section data-testid="help-results">
          <h2 className="text-base text-title font-semibold mb-2">{hits.length ? `Results for “${q}”` : `No guide found for “${q}”`}</h2>
          {hits.length ? (
            <div className="grid gap-2">
              {hits.map(({ guide, snippet }) => (
                <div key={`${guide.category}/${guide.slug}`} className="bg-white border border-border-color rounded-md p-3">
                  <Link href={`/help/${guide.category}/${guide.slug}`} className="text-sm font-semibold text-primary">{guide.title}</Link>
                  <p className="text-xs text-default mb-0 mt-1">{snippet}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-border-color rounded-md p-4 text-xs text-default">Try fewer or different words, or browse all topics.</div>
          )}
          <p className="mt-3 text-xs"><Link href="/help" className="text-primary">← All topics</Link></p>
        </section>
      ) : (
        <>
          <form action={showChecklist} className="mb-3">
            <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-2 hover:bg-gray-100" data-testid="help-show-checklist">
              <i className="ph-duotone ph-rocket-launch" /> Show the getting-started checklist
            </button>
          </form>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {HELP_CATEGORIES.map((c) => {
              const list = visible.filter((g) => g.category === c.key);
              if (!list.length) return null;
              return (
                <section key={c.key} className="bg-white border border-border-color rounded-md p-4" data-testid="help-category">
                  <div className="flex items-center gap-3">
                    <span className="size-9 rounded-md bg-primary-transparent text-primary flex items-center justify-center text-lg shrink-0">
                      <i className={`ph-duotone ph-${c.icon}`} />
                    </span>
                    <div>
                      <h2 className="text-sm text-title font-semibold mb-0">{c.title}</h2>
                      <p className="text-xs text-default mb-0">{c.description}</p>
                    </div>
                  </div>
                  <ul className="kd-help-list">
                    {list.map((g) => (
                      <li key={g.slug}>
                        <Link href={`/help/${g.category}/${g.slug}`}>
                          <span>{g.title}</span>
                          <i className="ph ph-caret-right" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-default">Need more than these guides? Ask your Manager, or read <Link href="/help/help/contact" className="text-primary">Still stuck?</Link></p>
        </>
      )}
    </>
  );
}
