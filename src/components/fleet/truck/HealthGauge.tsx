export function HealthGauge({ score, rating }: { score: number; rating: string }) {
  const color = score >= 75 ? "var(--color-success)" : score >= 50 ? "var(--color-warning)" : "var(--color-danger)";
  const arc = "M20 110 A90 90 0 0 1 200 110";
  return (
    <svg viewBox="0 0 220 122" className="health-gauge" role="img" aria-label={`Health score ${score} out of 100, ${rating}`}>
      <path d={arc} fill="none" stroke="var(--color-light)" strokeWidth="14" strokeLinecap="round" />
      {score > 0 ? (
        <path d={arc} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" pathLength={100} strokeDasharray={`${score} 200`} />
      ) : null}
      <text x="110" y="92" textAnchor="middle" className="score">
        {score}
        <tspan className="of">/100</tspan>
      </text>
      <text x="110" y="112" textAnchor="middle" style={{ fill: color }} className="rating">{rating}</text>
    </svg>
  );
}
