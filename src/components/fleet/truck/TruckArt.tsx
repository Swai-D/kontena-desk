/** Generic side view of a container truck. Decorative: trucks have no photos yet. */
export function TruckArt() {
  const ribs = Array.from({ length: 13 }, (_, i) => 98 + i * 14);
  return (
    <svg viewBox="0 0 290 150" aria-hidden="true" className="truck-art">
      <ellipse cx="146" cy="133" rx="138" ry="7" fill="var(--color-title)" opacity=".08" />
      {/* container */}
      <rect x="88" y="22" width="192" height="82" rx="3" fill="var(--color-orange)" />
      {ribs.map((x) => (
        <rect key={x} x={x} y="30" width="5" height="66" rx="2" fill="#000" opacity=".13" />
      ))}
      <rect x="88" y="22" width="192" height="6" rx="2" fill="#000" opacity=".18" />
      {/* chassis */}
      <rect x="24" y="104" width="256" height="9" rx="2" fill="#374151" />
      {/* cab */}
      <path d="M12 108V74l12-32q3-7 11-7h35q8 0 8 8v65z" fill="var(--color-primary)" />
      <path d="M22 72l10-27q1-3 4-3h24v30z" fill="#dbeafe" />
      <path d="M64 42h8v30h-8z" fill="#dbeafe" />
      <rect x="62" y="80" width="11" height="3" rx="1.5" fill="#fff" opacity=".7" />
      <rect x="10" y="96" width="14" height="14" rx="3" fill="#1f2937" />
      <rect x="12" y="84" width="7" height="7" rx="2" fill="#fde68a" />
      {[46, 108, 222, 254].map((x) => (
        <g key={x}>
          <circle cx={x} cy="115" r="17" fill="#1f2937" />
          <circle cx={x} cy="115" r="8" fill="#d1d5db" />
          <circle cx={x} cy="115" r="2.5" fill="#4b5563" />
        </g>
      ))}
    </svg>
  );
}
