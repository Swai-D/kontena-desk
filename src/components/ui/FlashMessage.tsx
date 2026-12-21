export function FlashMessage({ ok, error }: { ok?: string; error?: string }) {
  return (
    <>
      {ok ? (
        <p role="status" className="text-sm text-success bg-success-transparent rounded-md px-3 py-2 mb-3">
          {ok}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger bg-danger-transparent rounded-md px-3 py-2 mb-3">
          {error}
        </p>
      ) : null}
    </>
  );
}
