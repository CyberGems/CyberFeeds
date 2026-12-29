import { useState, useId, type KeyboardEvent, type ReactNode } from 'react'
import { Bell } from 'lucide-react'
import Toggle from '../Toggle'
import Tooltip from '../Tooltip'
import { parseNumericInput } from '../../lib/numeric-input'
import type { KeyboardShortcuts } from '@shared/types'
import {
  normalizeKey,
  isValidAccelerator,
  canonicalizeAccelerator,
  BUILTIN_SHORTCUTS
} from '@shared/shortcuts'
import type { useTranslation } from '../../hooks/useTranslation'

export function CardTitle({
  icon: Icon,
  accent,
  children,
  danger,
  badge
}: {
  icon: typeof Bell
  accent: string
  children: React.ReactNode
  danger?: boolean
  badge?: React.ReactNode
}): JSX.Element {
  const color = danger ? 'var(--red)' : accent
  return (
    <h3 className="settings-card-title">
      <span
        className="settings-card-ico"
        aria-hidden="true"
        style={{ ['--card-accent' as string]: color }}
      >
        <Icon size={13} strokeWidth={2.2} />
      </span>
      <span>{children}</span>
      {badge}
    </h3>
  )
}

export function SettingsTabIntro({
  icon: Icon,
  title,
  description,
  accent
}: {
  icon: typeof Bell
  title: string
  description: string
  accent: string
}): JSX.Element {
  return (
    <header
      className="settings-tab-intro"
      data-settings-intro="true"
      style={{ ['--intro-accent' as string]: accent }}
    >
      <span className="settings-tab-intro-icon" aria-hidden="true">
        <Icon size={17} strokeWidth={2.1} />
      </span>
      <div className="settings-tab-intro-copy">
        <h2 className="settings-tab-intro-title">{title}</h2>
        <p className="settings-tab-intro-description">{description}</p>
      </div>
    </header>
  )
}

function findShortcutConflict(
  currentKey: string,
  accelerator: string,
  shortcuts: KeyboardShortcuts
): 'configurable' | 'builtin' | null {
  if (!accelerator) return null
  const cleanAcc = canonicalizeAccelerator(accelerator)
  if (!cleanAcc) return null
  if ([...BUILTIN_SHORTCUTS].some((builtin) => canonicalizeAccelerator(builtin) === cleanAcc)) {
    return 'builtin'
  }
  for (const [key, val] of Object.entries(shortcuts)) {
    const s = val as KeyboardShortcuts[keyof KeyboardShortcuts]
    if (key !== currentKey && s.enabled && canonicalizeAccelerator(s.accelerator) === cleanAcc) {
      return 'configurable'
    }
  }
  return null
}

interface HotkeyRecorderProps {
  actionKey: string
  value: string
  onChange: (newValue: string) => void
  shortcuts: KeyboardShortcuts
  t: ReturnType<typeof useTranslation>['t']
  label: string
}

export function HotkeyRecorder({
  actionKey,
  value,
  onChange,
  shortcuts,
  t,
  label
}: HotkeyRecorderProps): JSX.Element {
  const [recording, setRecording] = useState(false)
  const [tempValue, setTempValue] = useState('')
  const [formatError, setFormatError] = useState(false)
  const errorId = useId()

  const formatDisplay = (val: string): string => {
    if (!val) return t.settings.keyboard.empty
    return val
      .replace(/CommandOrControl/g, 'Ctrl')
      .replace(/CmdOrCtrl/g, 'Ctrl')
      .replace(/Control/g, 'Ctrl')
      .replace(/Meta/g, 'Win')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.preventDefault()
    e.stopPropagation()

    const key = e.key
    if (key === 'Escape') {
      setRecording(false)
      setFormatError(false)
      e.currentTarget.blur()
      return
    }

    if (
      (key === 'Backspace' || key === 'Delete') &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.shiftKey &&
      !e.metaKey
    ) {
      onChange('')
      setRecording(false)
      setFormatError(false)
      e.currentTarget.blur()
      return
    }

    const isModifier = ['Control', 'Shift', 'Alt', 'Meta'].includes(key)
    const parts: string[] = []
    if (e.ctrlKey) parts.push('Ctrl')
    if (e.shiftKey) parts.push('Shift')
    if (e.altKey) parts.push('Alt')
    if (e.metaKey) parts.push('Cmd')

    if (!isModifier) {
      const normalized = normalizeKey(key, e.code)
      const hasModifier = parts.length > 0
      const isFunctionKey = /^F[1-9][0-9]?$/i.test(normalized)
      const isSystemReserved = e.altKey && (normalized === 'F4' || key === 'F4')

      if ((!hasModifier && !isFunctionKey) || isSystemReserved) {
        setFormatError(true)
        setTempValue(parts.length > 0 ? parts.join('+') + ' + ' + normalized : normalized)
        return
      }

      setFormatError(false)
      if (normalized) parts.push(normalized)
      onChange(parts.join('+'))
      setRecording(false)
      e.currentTarget.blur()
    } else {
      setFormatError(false)
      setTempValue(parts.join('+') + ' + …')
    }
  }

  const conflictType = findShortcutConflict(actionKey, value, shortcuts)
  const hasConflict = !!conflictType
  const hasFormatIssue = formatError || (Boolean(value) && !isValidAccelerator(value))

  let inputClass = 'form-input hotkey-input'
  if (recording) inputClass += ' is-recording'
  else if (hasConflict || hasFormatIssue) inputClass += ' has-conflict'
  else if (value) inputClass += ' has-value'
  else inputClass += ' is-empty'

  return (
    <div className="hotkey-field-wrap">
      <Tooltip
        label={value ? formatDisplay(value) : t.settings.keyboard.emptyHint}
        placement="bottom"
      >
        <input
          type="text"
          className={inputClass}
          readOnly
          aria-label={label}
          aria-invalid={hasFormatIssue || Boolean(conflictType) || undefined}
          aria-describedby={hasFormatIssue || conflictType ? errorId : undefined}
          value={recording ? tempValue : formatDisplay(value)}
          onFocus={() => {
            setRecording(true)
            setFormatError(false)
            setTempValue(t.settings.keyboard.recording)
          }}
          onBlur={() => {
            setRecording(false)
            setTempValue('')
          }}
          onKeyDown={handleKeyDown}
          placeholder={t.settings.keyboard.accelerator}
        />
      </Tooltip>
      {hasFormatIssue && (
        <span id={errorId} role="alert" className="hotkey-field-error">
          {t.settings.keyboard.validation.invalidFormat}
        </span>
      )}
      {!hasFormatIssue && conflictType === 'configurable' && (
        <span id={errorId} role="alert" className="hotkey-field-error">
          {t.settings.keyboard.validation.conflict}
        </span>
      )}
      {!hasFormatIssue && conflictType === 'builtin' && (
        <span id={errorId} role="alert" className="hotkey-field-error">
          {t.settings.keyboard.validation.builtinConflict}
        </span>
      )}
    </div>
  )
}

interface ToggleRowProps {
  id?: string
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  labelClassName?: string
  labelSuffix?: ReactNode
  hint?: ReactNode
  trailing?: ReactNode
  disabled?: boolean
  describedBy?: string
  className?: string
}

/**
 * Shared settings switch row: a plain `<div>` wrapper (never a `<label>` around
 * nested buttons) with a real `<label htmlFor>` on the switch so clicking the
 * label text still toggles it. The hint lives in the text column next to the
 * track, so it always aligns with the label without magic pixel margins and is
 * announced through `aria-describedby`.
 */
export function ToggleRow({
  id,
  checked,
  onChange,
  label,
  labelClassName = 'form-label',
  labelSuffix,
  hint,
  trailing,
  disabled = false,
  describedBy,
  className
}: ToggleRowProps): JSX.Element {
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const switchId = id ?? `settings-toggle-${autoId}`
  const hintId = `${switchId}-hint`
  const describedByIds =
    [describedBy, hint ? hintId : undefined].filter(Boolean).join(' ') || undefined

  return (
    <div
      className={`toggle toggle-row${disabled ? ' disabled' : ''}${className ? ` ${className}` : ''}`}
    >
      <Toggle
        id={switchId}
        checked={checked}
        onChange={onChange}
        label={label}
        disabled={disabled}
        describedBy={describedByIds}
      />
      <div className="toggle-row-body">
        <label className={`${labelClassName} toggle-row-label`} htmlFor={switchId}>
          {label}
          {labelSuffix}
        </label>
        {hint && (
          <p id={hintId} className="toggle-row-hint">
            {hint}
          </p>
        )}
      </div>
      {trailing && <div className="toggle-row-trailing">{trailing}</div>}
    </div>
  )
}

interface NumberFieldProps {
  id: string
  label: string
  value: number
  onCommit: (value: number) => void
  errorMessage: string
  min?: number
  max?: number
  step?: number
  integer?: boolean
  unit?: string
  hint?: string
  layout?: 'stack' | 'row'
  compact?: boolean
  className?: string
}

/**
 * Numeric setting input with a local draft while focused. Invalid drafts (empty
 * or out of range) stay visible with `aria-invalid` and an inline alert instead
 * of silently clamping or reverting mid-keystroke; they are only written to
 * settings when valid. Leaving the field restores the last committed value.
 */
export function NumberField({
  id,
  label,
  value,
  onCommit,
  errorMessage,
  min,
  max,
  step,
  integer = false,
  unit,
  hint,
  layout = 'stack',
  compact = false,
  className
}: NumberFieldProps): JSX.Element {
  const [draft, setDraft] = useState(() => String(value))
  const [focused, setFocused] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const errorId = `${id || autoId}-error`

  const input = (
    <input
      id={id}
      className={`form-input${compact ? ' settings-number-compact' : ''}`}
      type="number"
      min={min}
      max={max}
      step={step}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? errorId : undefined}
      value={focused ? draft : String(value)}
      onFocus={() => {
        setDraft(String(value))
        setInvalid(false)
        setFocused(true)
      }}
      onBlur={() => {
        setInvalid(false)
        setFocused(false)
      }}
      onChange={(e) => {
        const raw = e.target.value
        setDraft(raw)
        const parsed = parseNumericInput(raw, { min, max, integer })
        if (parsed === null) {
          setInvalid(true)
          return
        }
        setInvalid(false)
        onCommit(parsed)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
    />
  )
  const error = invalid && (
    <p id={errorId} className="settings-field-error" role="alert">
      {errorMessage}
    </p>
  )

  if (layout === 'row') {
    return (
      <div className={`settings-number-block${className ? ` ${className}` : ''}`}>
        <div className="settings-row-between">
          <label htmlFor={id} className="settings-row-label">
            {label}
          </label>
          <div className="settings-number-inline">
            {input}
            {unit && <span className="form-hint">{unit}</span>}
          </div>
        </div>
        {error}
      </div>
    )
  }

  return (
    <div className={`form-group${className ? ` ${className}` : ''}`}>
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      {unit ? (
        <div className="settings-number-inline">
          {input}
          <span className="form-hint">{unit}</span>
        </div>
      ) : (
        input
      )}
      {error}
      {hint && <p className="settings-card-hint settings-hint-below">{hint}</p>}
    </div>
  )
}
