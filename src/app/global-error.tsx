"use client";

// Shown only if the page frame itself fails to load. It must bring its own <html> and <body>.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "#f5f6fa" }}>
        <div role="alert" style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 32, maxWidth: 380, textAlign: "center" }}>
          <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Kontena Desk could not load</h1>
          <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 16px" }}>Try again. If it keeps happening, tell the account owner.</p>
          <button type="button" onClick={reset} style={{ background: "#2563eb", color: "#fff", border: 0, borderRadius: 6, padding: "8px 16px", cursor: "pointer" }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
