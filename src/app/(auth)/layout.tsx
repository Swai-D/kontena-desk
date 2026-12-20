export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-light min-h-screen flex items-center justify-center p-4">
      <div className="bg-white border border-border-color rounded-md shadow-sm w-full max-w-md sm:p-8 p-5">
        <div className="text-center mb-6">
          <img src="/assets/img/logo.svg" className="h-10 mx-auto mb-4 dark:hidden" alt="Kontena Desk" />
          <img src="/assets/img/logo-white.svg" className="h-10 mx-auto mb-4 hidden dark:block" alt="Kontena Desk" />
        </div>
        {children}
      </div>
    </div>
  );
}
