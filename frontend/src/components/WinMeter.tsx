import type { Verdict } from '@/lib/types';

interface WinMeterProps {
  probability?: number;
  verdict: Verdict;
}

// A toggle track whose knob leans toward the version that is winning.
export default function WinMeter({ probability = 0.5, verdict }: WinMeterProps) {
  const collecting = verdict === 'collecting';
  const p = collecting ? 0.5 : Math.min(0.96, Math.max(0.04, probability));
  return (
    <div className="meter" role="img" aria-label={`${Math.round(probability * 100)}% likely that the new version is better`}>
      <div className="meter-track">
        <div className="meter-a" />
        <div className="meter-b" />
        <div className={`meter-knob${collecting ? ' idle' : ''}`} style={{ left: `${p * 100}%` }} />
      </div>
      <div className="meter-labels">
        <span>Original</span>
        <span>New version</span>
      </div>
    </div>
  );
}
