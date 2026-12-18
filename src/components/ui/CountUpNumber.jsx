import { useEffect, useState } from 'react';

export function CountUpNumber({ value, decimals = 0, suffix = '', formatLocale = true, durationMs = 550 }) {
  const [displayVal, setDisplayVal] = useState(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || value === 0) {
      setDisplayVal(value);
      return;
    }

    let frameId;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayVal(value * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplayVal(value);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, durationMs]);

  const formatted =
    decimals > 0
      ? displayVal.toFixed(decimals)
      : formatLocale
        ? Math.round(displayVal).toLocaleString('en-US')
        : String(Math.round(displayVal));

  return (
    <>
      {formatted}
      {suffix}
    </>
  );
}
