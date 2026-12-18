export function PanelCard({ children, className = '' }) {
  return (
    <div className={`bg-slatepanel border border-hairline rounded-xl p-5 flex flex-col gap-3 ${className}`}>
      {children}
    </div>
  );
}

export function MetricCard({ label, value, valueColor = 'text-ink', size = 'lg', variant = 'panel' }) {
  const containerClass =
    variant === 'card'
      ? 'p-4 rounded-lg bg-slatecard border border-hairline'
      : 'bg-slatepanel border border-hairline rounded-xl p-4';
  const textSizeClass = size === 'md' ? 'text-headline-md' : 'text-headline-lg';

  return (
    <div className={containerClass}>
      <span className="font-label text-label-sm text-inkmuted">{label}</span>
      <p className={`font-mono ${textSizeClass} ${valueColor} mt-1 tabular-nums`}>{value}</p>
    </div>
  );
}

export function StageHeader({ title, subtitle, badge }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
      <div>
        <h1 className="font-headline text-headline-lg text-ink">{title}</h1>
        {subtitle && <p className="font-body text-body-md text-inkmuted mt-0.5">{subtitle}</p>}
      </div>
      {badge}
    </div>
  );
}
