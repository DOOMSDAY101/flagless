interface SwitchProps {
  on: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  labelOn?: string;
  labelOff?: string;
}

export default function Switch({ on, onChange, disabled, labelOn = 'On', labelOff = 'Off' }: SwitchProps) {
  return (
    <span className="switch">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="switch-track"
        disabled={disabled}
        onClick={() => onChange(!on)}
      />
      <span className="switch-label">{on ? labelOn : labelOff}</span>
    </span>
  );
}
