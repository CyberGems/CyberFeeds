import { Ban, Plus, Star, X } from 'lucide-react'
import { CardTitle } from './shared'
import { TAB_META } from './meta'
import type { SettingsTabContext } from './types'

export function FiltersSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const {
    handleAddMuteKeyword,
    handleAddPriorityKeyword,
    handleMuteActionChange,
    handleRemoveMuteKeyword,
    handleRemovePriorityKeyword,
    local,
    muteKeywordError,
    newMuteInput,
    newPriorityInput,
    priorityKeywordError,
    setMuteKeywordError,
    setNewMuteInput,
    setNewPriorityInput,
    setPriorityKeywordError,
    t
  } = ctx

  return (
    <>
      {/* Priority Topics Card */}
      <div className="settings-card">
        <CardTitle icon={Star} accent={TAB_META.filters.accent}>
          {t.settings.filters.priorityTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.filters.priorityDesc}</p>

        <form onSubmit={handleAddPriorityKeyword} className="settings-form-row">
          <input
            type="text"
            className="form-input settings-flex-1"
            placeholder={t.settings.filters.priorityPlaceholder}
            value={newPriorityInput}
            aria-label={t.settings.filters.priorityPlaceholder}
            aria-invalid={priorityKeywordError || undefined}
            aria-describedby={priorityKeywordError ? 'settings-priority-keyword-error' : undefined}
            onChange={(e) => {
              setNewPriorityInput(e.target.value)
              setPriorityKeywordError(false)
            }}
          />
          <button
            type="submit"
            className="btn btn-primary btn-padded-x"
            disabled={!newPriorityInput.trim()}
          >
            <Plus size={14} />
            <span>{t.settings.filters.addKeyword}</span>
          </button>
        </form>
        {priorityKeywordError && (
          <p
            id="settings-priority-keyword-error"
            className="settings-field-error settings-field-error-block"
            role="alert"
          >
            {t.settings.filters.duplicateKeyword}
          </p>
        )}

        <div className="settings-keyword-chips-container">
          {(local.filters?.priorityKeywords ?? []).length === 0 ? (
            <span className="form-hint settings-hint-italic">{t.settings.filters.noKeywords}</span>
          ) : (
            (local.filters?.priorityKeywords ?? []).map((kw) => (
              <span key={kw} className="settings-keyword-chip priority">
                <Star size={11} fill="var(--star)" color="var(--star)" />
                <span>{kw}</span>
                <button
                  type="button"
                  className="settings-keyword-delete"
                  onClick={() => handleRemovePriorityKeyword(kw)}
                  aria-label={t.settings.filters.removeKeyword.replace('{keyword}', kw)}
                >
                  <X size={12} />
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      {/* Noise & Mute Rules Card */}
      <div className="settings-card">
        <CardTitle icon={Ban} accent={TAB_META.filters.accent}>
          {t.settings.filters.muteTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.filters.muteDesc}</p>

        <div className="settings-select-row">
          <label className="form-label" htmlFor="settings-mute-action">
            {t.settings.filters.muteAction}
          </label>
          <select
            id="settings-mute-action"
            className="form-select settings-select-mute"
            value={local.filters?.muteAction ?? 'hide'}
            onChange={(e) => handleMuteActionChange(e.target.value as 'hide' | 'autoRead')}
          >
            <option value="hide">{t.settings.filters.muteActionHide}</option>
            <option value="autoRead">{t.settings.filters.muteActionAutoRead}</option>
          </select>
        </div>

        <form onSubmit={handleAddMuteKeyword} className="settings-form-row">
          <input
            type="text"
            className="form-input settings-flex-1"
            placeholder={t.settings.filters.mutePlaceholder}
            value={newMuteInput}
            aria-label={t.settings.filters.mutePlaceholder}
            aria-invalid={muteKeywordError || undefined}
            aria-describedby={muteKeywordError ? 'settings-mute-keyword-error' : undefined}
            onChange={(e) => {
              setNewMuteInput(e.target.value)
              setMuteKeywordError(false)
            }}
          />
          <button
            type="submit"
            className="btn btn-secondary btn-padded-x"
            disabled={!newMuteInput.trim()}
          >
            <Plus size={14} />
            <span>{t.settings.filters.addKeyword}</span>
          </button>
        </form>
        {muteKeywordError && (
          <p
            id="settings-mute-keyword-error"
            className="settings-field-error settings-field-error-block"
            role="alert"
          >
            {t.settings.filters.duplicateKeyword}
          </p>
        )}

        <div className="settings-keyword-chips-container">
          {(local.filters?.muteKeywords ?? []).length === 0 ? (
            <span className="form-hint settings-hint-italic">{t.settings.filters.noKeywords}</span>
          ) : (
            (local.filters?.muteKeywords ?? []).map((kw) => (
              <span key={kw} className="settings-keyword-chip mute">
                <span>{kw}</span>
                <button
                  type="button"
                  className="settings-keyword-delete"
                  onClick={() => handleRemoveMuteKeyword(kw)}
                  aria-label={t.settings.filters.removeKeyword.replace('{keyword}', kw)}
                >
                  <X size={12} />
                </button>
              </span>
            ))
          )}
        </div>
      </div>
    </>
  )
}
