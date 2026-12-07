export function LayoutProgress({
  done,
  total,
  label = "Typesetting pages",
}: {
  done: number;
  total: number;
  label?: string;
}) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="pt-layout-progress" role="status">
      <div className="pt-skeleton-page" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} style={{ width: `${index % 4 === 3 ? 62 : 92 - (index % 3) * 6}%` }} />
        ))}
      </div>
      <p>
        {label}… <span className="pt-muted">{percent}%</span>
      </p>
      <div className="pt-meter">
        <span style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
    </div>
  );
}
