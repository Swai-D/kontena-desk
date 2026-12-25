import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireUser } from "@/lib/auth/session";
import { canAccess } from "@/lib/auth/permissions";
import { HELP_CATEGORIES, findGuide, loadGuides, renderGuide } from "@/lib/help";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  const g = findGuide(category, slug);
  return { title: g ? `${g.title} | Help` : "Help" };
}

export default async function GuidePage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const user = await requireUser();
  const { category, slug } = await params;
  const guide = findGuide(category, slug);
  if (!guide || (guide.access && !canAccess(user.role, guide.access))) notFound();

  const cat = HELP_CATEGORIES.find((c) => c.key === category);
  const siblings = loadGuides().filter((g) => g.category === category && (!g.access || canAccess(user.role, g.access)));
  const i = siblings.findIndex((g) => g.slug === slug);
  const prev = i > 0 ? siblings[i - 1] : null;
  const next = i >= 0 && i < siblings.length - 1 ? siblings[i + 1] : null;
  const { html, toc } = renderGuide(guide.body);

  return (
    <>
      <PageHeader
        title={guide.title}
        subtitle={guide.summary}
        actions={<Link href="/help" className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-2 hover:bg-gray-100"><i className="ph-duotone ph-lifebuoy" /> All topics</Link>}
      />
      <div className="grid gap-3 lg:grid-cols-4">
        <article className="lg:col-span-3 bg-white border border-border-color rounded-md p-4 lg:p-6">
          <nav className="text-xs text-default mb-3"><Link href="/help" className="text-primary">Help</Link> / {cat?.title}</nav>
          <div className="help-doc" data-testid="help-doc" dangerouslySetInnerHTML={{ __html: html }} />
          <div className="flex justify-between gap-2 mt-6 pt-3 border-t border-border-color">
            {prev ? <Link href={`/help/${prev.category}/${prev.slug}`} className="btn-sm bg-white border border-border-color text-gray-900"><i className="ph-duotone ph-arrow-left" /> {prev.title}</Link> : <span />}
            {next ? <Link href={`/help/${next.category}/${next.slug}`} className="btn-sm bg-primary border-primary text-white">{next.title} <i className="ph-duotone ph-arrow-right" /></Link> : null}
          </div>
        </article>
        <aside className="bg-white border border-border-color rounded-md p-4 self-start">
          {toc.length ? (
            <div className="mb-3 pb-3 border-b border-border-color">
              <p className="text-xs font-semibold text-title mb-1">On this page</p>
              <ul className="kd-help-nav">
                {toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.title}</a></li>)}
              </ul>
            </div>
          ) : null}
          <p className="text-xs font-semibold text-title mb-1">{cat?.title}</p>
          <ul className="kd-help-nav">
            {siblings.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/help/${g.category}/${g.slug}`}
                  className={g.slug === slug ? "is-active" : undefined}
                  aria-current={g.slug === slug ? "page" : undefined}
                >
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
