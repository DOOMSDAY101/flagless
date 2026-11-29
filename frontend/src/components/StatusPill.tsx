interface StatusPillProps {
  on: boolean;
  label: string;
  wait?: boolean;
}

// A tiny on/off switch plus a label. "on" = live or connected.
export default function StatusPill({ on, label, wait = false }: StatusPillProps) {
  return (
    <span className={`pill${on ? ' on' : ''}${wait ? ' wait' : ''}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}
