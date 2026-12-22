/** Area chart of delivered trips per day, drawn on the server. */
export function TripChart({ days }: { days: { date: Date; trips: number }[] }) {
  const top = Math.max(2, ...days.map((d) => d.trips));
  const x = (i: number) => 26 + (i / (days.length - 1)) * 366;
  const y = (v: number) => 130 - (v / top) * 118;
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.trips).toFixed(1)}`).join(" ");
  const label = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  const ticks = [0, 7, 14, 21, days.length - 1];
  const total = days.reduce((s, d) => s + d.trips, 0);
  return (
    <svg viewBox="0 0 400 154" className="trip-chart" role="img" aria-label={`${total} trips delivered in the last ${days.length} days`}>
      {Array.from({ length: top + 1 }, (_, v) => v).filter((v) => top <= 4 || v % Math.ceil(top / 4) === 0).map((v) => (
        <g key={v}>
          <line x1="26" x2="392" y1={y(v)} y2={y(v)} className="grid-line" />
          <text x="10" y={y(v) + 3} textAnchor="middle">{v}</text>
        </g>
      ))}
      <path d={`${line} L392 130 L26 130 Z`} fill="var(--color-primary)" opacity=".09" />
      <path d={line} fill="none" stroke="var(--color-primary)" strokeWidth="1.8" strokeLinejoin="round" />
      {days.map((d, i) =>
        d.trips ? (
          <circle key={i} cx={x(i)} cy={y(d.trips)} r="3" className="dot">
            <title>{`${label.format(d.date)}: ${d.trips} trip${d.trips === 1 ? "" : "s"}`}</title>
          </circle>
        ) : null,
      )}
      {ticks.map((i) => (
        <text key={i} x={x(i)} y="148" textAnchor={i === days.length - 1 ? "end" : "middle"}>{label.format(days[i].date)}</text>
      ))}
    </svg>
  );
}
