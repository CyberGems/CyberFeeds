import { useState, useId, type KeyboardEvent } from 'react'
import { Bell } from 'lucide-react'
import Tooltip from '../Tooltip'
import type { KeyboardShortcuts } from '@shared/types'
import { normalizeKey, isValidAccelerator, BUILTIN_SHORTCUTS } from '@shared/shortcuts'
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
    <header className="settings-tab-intro" style={{ ['--intro-accent' as string]: accent }}>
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
  const cleanAcc = accelerator.trim().toLowerCase()
  if (BUILTIN_SHORTCUTS.has(cleanAcc)) {
    return 'builtin'
  }
  for (const [key, val] of Object.entries(shortcuts)) {
    const s = val as KeyboardShortcuts[keyof KeyboardShortcuts]
    if (key !== currentKey && s.enabled && s.accelerator.trim().toLowerCase() === cleanAcc) {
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
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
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
        <span
          id={errorId}
          role="alert"
          style={{
            fontSize: 11.5,
            color: 'var(--orange)',
            marginTop: 4,
            textAlign: 'left',
            display: 'block'
          }}
        >
          {t.settings.keyboard.validation.invalidFormat}
        </span>
      )}
      {!hasFormatIssue && conflictType === 'configurable' && (
        <span
          id={errorId}
          role="alert"
          style={{
            fontSize: 11.5,
            color: 'var(--orange)',
            marginTop: 4,
            textAlign: 'left',
            display: 'block'
          }}
        >
          {t.settings.keyboard.validation.conflict}
        </span>
      )}
      {!hasFormatIssue && conflictType === 'builtin' && (
        <span
          id={errorId}
          role="alert"
          style={{
            fontSize: 11.5,
            color: 'var(--orange)',
            marginTop: 4,
            textAlign: 'left',
            display: 'block'
          }}
        >
          {t.settings.keyboard.validation.builtinConflict}
        </span>
      )}
    </div>
  )
}
