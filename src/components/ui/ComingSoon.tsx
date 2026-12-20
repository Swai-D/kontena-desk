import { PageHeader } from "./PageHeader";

export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="bg-white border border-border-color rounded-md p-8 text-center">
        <div className="size-12 rounded-md bg-primary-transparent flex items-center justify-center mx-auto mb-3">
          <i className="ph-duotone ph-hammer text-primary text-2xl" />
        </div>
        <h2 className="text-lg text-title mb-1">{title} is coming soon</h2>
        <p className="text-xs text-default mb-0">This module is planned for an upcoming release.</p>
      </div>
    </>
  );
}
