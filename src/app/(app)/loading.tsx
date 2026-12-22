export default function Loading() {
  return (
    <div role="status" aria-label="Loading">
      <div className="skeleton mb-4" style={{ height: 28, width: "14rem" }} />
      <div className="bg-white border border-border-color rounded-md p-4 space-y-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton" style={{ height: 36 }} />
        ))}
      </div>
    </div>
  );
}
