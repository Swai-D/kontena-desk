import type { Metadata } from "next";
import Script from "next/script";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: { default: "Kontena Desk", template: "%s | Kontena Desk" },
  description: "Operations management for a container haulage business.",
  icons: { icon: "/assets/img/logo-small.svg" },
};

// Runs before first paint so there is no light/dark flash.
const themeScript = `(function(){try{var t=localStorage.getItem("data-theme")||"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/assets/libs/@phosphor-icons/web/duotone/style.css" />
        <link rel="stylesheet" href="/assets/libs/@phosphor-icons/web/regular/style.css" />
        <link rel="stylesheet" href="/assets/libs/@phosphor-icons/web/fill/style.css" />
        <link rel="stylesheet" href="/assets/libs/lucide-static/font/lucide.css" />
        <link rel="stylesheet" href="/assets/css/style.css" />
      </head>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
