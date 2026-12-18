export function ProgressBar({ label, value, pct, textClass = 'text-ink', barClass = 'bg-tealcore', heightClass = 'h-1.5', labelClass = 'text-inkmuted' }) {
  return (
    <div>
      <div className="flex justify-between font-mono text-mono-sm tabular-nums">
        <span className={labelClass}>{label}</span>
        <span className={textClass}>{value}</span>
      </div>
      <div className={`w-full ${heightClass} rounded-full bg-slatecard mt-1 overflow-hidden`}>
        <div className={`h-full ${barClass}`} style={{ width: pct }} />
      </div>
    </div>
  );
}
