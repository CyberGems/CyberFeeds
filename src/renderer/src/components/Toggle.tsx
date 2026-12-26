interface ToggleProps {
  id?: string
  checked: boolean
  onChange: (checked: boolean) => void
  /** Accessible name, normally the same text shown next to the switch. */
  label: string
  disabled?: boolean
  describedBy?: string
}

/**
 * The suite's on/off switch as a real control: a button with `role="switch"`,
 * an announced state and keyboard support. The `toggle-track` classes keep the
 * existing look in every theme, so this replaces the clickable divs one to one.
 */
export default function Toggle({
  id,
  checked,
  onChange,
  label,
  disabled = false,
  describedBy
}: ToggleProps): React.JSX.Element {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      className={`toggle-track ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-thumb" aria-hidden="true" />
    </button>
  )
}
