import {
  AlertTriangle,
  CheckCircle,
  Download,
  FolderOpen,
  HardDrive,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Upload,
  Wrench,
  X
} from 'lucide-react'
import Toggle from '../Toggle'
import { CardTitle } from './shared'
import { TAB_META } from './meta'
import { useUIStore } from '../../store/ui.store'
import { DEFAULT_SETTINGS } from '../../types'
import { plural, pluralFamily } from '@shared/plural'
import type { AutoBackupFrequency, CleanupScope } from '../../types'
import type { SettingsTabContext } from './types'
import { useFeedsStore } from '../../store/feeds.store'
import { useArticlesStore } from '../../store/articles.store'

export function BackupMaintenanceSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const {
    actionFile,
    autoBackupsList,
    cleanupError,
    cleanupStatus,
    confirm,
    feeds,
    formatBackupTime,
    formatFileSize,
    handleDeleteAllFeeds,
    handleDeleteAutoBackup,
    handleExportBackup,
    handleExportOpml,
    handleImportBackup,
    handleImportOpml,
    handleOpenBackupFolder,
    handlePickBackupFolder,
    handleResetBackupFolder,
    handleResetSettings,
    handleRestoreAutoBackup,
    handleRunAutoBackup,
    importing,
    isCleaning,
    language,
    loadingAutoBackups,
    local,
    maintenanceCardRef,
    openPanel,
    opmlImporting,
    runningAutoBackup,
    setCleanupError,
    setCleanupStatus,
    t,
    update,
    setIsCleaning
  } = ctx

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={ShieldCheck} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.autoBackup.title}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.autoBackup.explanation}</p>

        <label className="toggle" style={{ marginBottom: 14 }}>
          <Toggle
            checked={Boolean((local.autoBackup || DEFAULT_SETTINGS.autoBackup).enabled)}
            onChange={(next) => {
              const cur = local.autoBackup || DEFAULT_SETTINGS.autoBackup
              update({ autoBackup: { ...cur, enabled: next } })
            }}
            label={t.settings.autoBackup.enabled}
          />
          <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
            {t.settings.autoBackup.enabled}
          </span>
        </label>

        {(local.autoBackup || DEFAULT_SETTINGS.autoBackup).enabled && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="settings-backup-frequency">
                {t.settings.autoBackup.frequency}
              </label>
              <select
                id="settings-backup-frequency"
                className="form-select"
                value={(local.autoBackup || DEFAULT_SETTINGS.autoBackup).frequency}
                onChange={(e) => {
                  const cur = local.autoBackup || DEFAULT_SETTINGS.autoBackup
                  update({
                    autoBackup: { ...cur, frequency: e.target.value as AutoBackupFrequency }
                  })
                }}
              >
                <option value="onStartup">{t.settings.autoBackup.frequencies.onStartup}</option>
                <option value="daily">{t.settings.autoBackup.frequencies.daily}</option>
                <option value="weekly">{t.settings.autoBackup.frequencies.weekly}</option>
                <option value="monthly">{t.settings.autoBackup.frequencies.monthly}</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">{t.settings.autoBackup.maxBackups}</label>
              <input
                className="form-input"
                type="number"
                min={1}
                max={50}
                value={(local.autoBackup || DEFAULT_SETTINGS.autoBackup).maxBackups}
                onChange={(e) => {
                  const cur = local.autoBackup || DEFAULT_SETTINGS.autoBackup
                  update(
                    {
                      autoBackup: {
                        ...cur,
                        maxBackups: Math.max(1, Number(e.target.value) || 3)
                      }
                    },
                    300
                  )
                }}
              />
              <span
                style={{
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  marginTop: 3,
                  display: 'block'
                }}
              >
                {t.settings.autoBackup.maxBackupsHint}
              </span>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">{t.settings.autoBackup.backupLocation}</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <input
                  className="form-input"
                  type="text"
                  readOnly
                  value={
                    (local.autoBackup || DEFAULT_SETTINGS.autoBackup).customPath ||
                    t.settings.autoBackup.defaultLocation
                  }
                  style={{ flex: 1, opacity: 0.85, cursor: 'default' }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 12 }}
                  onClick={handlePickBackupFolder}
                >
                  <FolderOpen size={13} />
                  {t.settings.autoBackup.browseFolder}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 12 }}
                  onClick={handleOpenBackupFolder}
                >
                  <HardDrive size={13} />
                  {t.settings.autoBackup.openFolder}
                </button>
                {!!(local.autoBackup || DEFAULT_SETTINGS.autoBackup).customPath && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: 12 }}
                    onClick={handleResetBackupFolder}
                  >
                    <RotateCcw size={13} />
                    {t.settings.autoBackup.resetLocation}
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-1)',
                border: '1px solid var(--border-muted)',
                borderRadius: 'var(--radius)',
                padding: '10px 12px',
                marginTop: 4
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {t.settings.autoBackup.status.lastBackup.replace(
                    '{time}',
                    formatBackupTime(
                      (local.autoBackup || DEFAULT_SETTINGS.autoBackup).lastBackupTime
                    )
                  )}
                </span>
                {autoBackupsList.length > 0 && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {plural(
                      pluralFamily(t.settings.autoBackup.status, 'backupCount'),
                      autoBackupsList.length,
                      language
                    ).replace(
                      '{size}',
                      formatFileSize(autoBackupsList.reduce((acc, f) => acc + f.sizeBytes, 0))
                    )}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 12 }}
                onClick={handleRunAutoBackup}
                disabled={runningAutoBackup}
              >
                {runningAutoBackup ? (
                  <div className="spinner" style={{ width: 13, height: 13 }} />
                ) : (
                  <Save size={13} />
                )}
                {runningAutoBackup
                  ? t.settings.autoBackup.runningBackup
                  : t.settings.autoBackup.runNowBtn}
              </button>
            </div>

            {/* Available Automatic Backups List */}
            <div style={{ marginTop: 8 }}>
              <label
                className="form-label"
                style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}
              >
                <History size={13} />
                {t.settings.autoBackup.recentBackups}
              </label>

              {loadingAutoBackups ? (
                <div style={{ padding: '12px 0', textAlign: 'center' }}>
                  <div className="spinner" style={{ width: 16, height: 16, margin: '0 auto' }} />
                </div>
              ) : autoBackupsList.length === 0 ? (
                <p className="settings-card-hint" style={{ margin: 0, fontStyle: 'italic' }}>
                  {t.settings.autoBackup.status.noBackups}
                </p>
              ) : (
                <div className="auto-backups-list">
                  {autoBackupsList.map((item) => (
                    <div key={item.filePath} className="auto-backup-item">
                      <div className="auto-backup-info">
                        <div className="auto-backup-filename" title={item.filename}>
                          {item.filename}
                        </div>
                        <div className="auto-backup-meta">
                          <span>{formatBackupTime(item.timestamp)}</span>
                          <span className="auto-backup-badge">
                            {formatFileSize(item.sizeBytes)}
                          </span>
                        </div>
                      </div>
                      <div className="auto-backup-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: 11, padding: '4px 8px', height: 26 }}
                          onClick={() => handleRestoreAutoBackup(item)}
                          disabled={actionFile === item.filePath}
                        >
                          {actionFile === item.filePath ? (
                            <div className="spinner" style={{ width: 11, height: 11 }} />
                          ) : (
                            <Download size={12} />
                          )}
                          {t.settings.autoBackup.restoreBtn}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{
                            fontSize: 11,
                            padding: '4px 6px',
                            height: 26,
                            color: 'var(--red)'
                          }}
                          onClick={() => handleDeleteAutoBackup(item)}
                          disabled={actionFile === item.filePath}
                          title={t.settings.autoBackup.deleteBtn}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="settings-card">
        <CardTitle icon={Save} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.backupData.backupsSection}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.backup.explanation}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={handleExportBackup}>
            <Upload size={14} />
            {t.settings.backup.exportBtn}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleImportBackup}
            disabled={importing}
          >
            {importing ? (
              <div className="spinner" style={{ width: 13, height: 13 }} />
            ) : (
              <Download size={14} />
            )}
            {t.settings.backup.importBtn}
          </button>
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={FolderOpen} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.backupData.feedListsSection}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.backupData.opmlExplanation}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleImportOpml}
            disabled={opmlImporting}
          >
            {opmlImporting ? (
              <div className="spinner" style={{ width: 13, height: 13 }} />
            ) : (
              <Download size={14} />
            )}
            {t.settings.backupData.importOpml}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExportOpml}>
            <Upload size={14} />
            {t.settings.backupData.exportOpml}
          </button>
        </div>
      </div>

      <div className="settings-card" ref={maintenanceCardRef}>
        <CardTitle icon={Wrench} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.maintenance.title}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.maintenance.explanation}</p>
        <p className="settings-card-hint">{t.settings.maintenance.trashRetention}</p>

        <div className="form-group" style={{ marginTop: 14 }}>
          <label className="form-label" htmlFor="settings-cleanup-scope">
            {t.settings.maintenance.scopeLabel}
          </label>
          <select
            id="settings-cleanup-scope"
            className="form-select"
            value={local.cleanupScope ?? 'all'}
            onChange={(e) => update({ cleanupScope: e.target.value as CleanupScope })}
          >
            <option value="all">{t.settings.maintenance.scopeAll}</option>
            <option value="read">{t.settings.maintenance.scopeRead}</option>
            <option value="unread">{t.settings.maintenance.scopeUnread}</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">{t.settings.maintenance.deleteOlder}</label>
          <input
            className="form-input"
            type="number"
            min={1}
            value={local.cleanupReadDays}
            onChange={(e) => update({ cleanupReadDays: Math.max(1, Number(e.target.value)) }, 300)}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            margin: '14px 0 16px 0'
          }}
        >
          <label
            className="toggle"
            style={{
              margin: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <Toggle
              checked={Boolean(local.autoCleanup)}
              onChange={(next) => update({ autoCleanup: next })}
              label={t.settings.maintenance.autoClean}
            />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {t.settings.maintenance.autoClean}
            </span>
          </label>

          <label
            className="toggle"
            style={{
              margin: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <Toggle
              checked={local.cleanupShowBanner !== false}
              onChange={(next) => update({ cleanupShowBanner: next })}
              label={t.settings.maintenance.showBanner}
            />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {t.settings.maintenance.showBanner}
            </span>
          </label>
        </div>

        {local.autoCleanup &&
          (local.cleanupScope ?? 'all') !== 'read' &&
          local.cleanupReadDays <= 7 && (
            <div className="settings-cleanup-warning" role="note">
              <AlertTriangle
                size={15}
                className="settings-cleanup-warning-icon"
                aria-hidden="true"
              />
              <span>{t.settings.maintenance.aggressiveCleanupWarning}</span>
            </div>
          )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
          <button
            type="button"
            className="btn btn-danger"
            disabled={isCleaning}
            style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={async () => {
              const confirmed = await confirm({
                title: t.settings.maintenance.runCleanBtn,
                message: t.settings.maintenance.cleanConfirmMsg,
                confirmText: t.settings.maintenance.runCleanBtn,
                cancelText: t.sidebar.cancel,
                variant: 'danger'
              })
              if (!confirmed) return
              setCleanupError(null)
              setIsCleaning(true)
              try {
                const res = await window.api.cleanup(
                  local.cleanupReadDays,
                  local.cleanupScope ?? 'all'
                )
                if (res?.ok) {
                  setCleanupStatus({
                    deletedArticles: res.deletedArticles,
                    purgedTrash: res.purgedTrash
                  })
                  await Promise.all([
                    useFeedsStore.getState().loadAll(),
                    useArticlesStore.getState().refresh()
                  ])
                  if (local.cleanupShowBanner !== false) {
                    useUIStore.getState().setCleanupNotice({
                      deletedArticles: res.deletedArticles,
                      purgedTrash: res.purgedTrash,
                      manual: true
                    })
                  }
                }
              } catch (err) {
                console.error('Failed to cleanup database:', err)
                setCleanupError(t.settings.maintenance.cleanFailed)
              } finally {
                setIsCleaning(false)
              }
            }}
          >
            {isCleaning && <RefreshCw size={13} className="spin" />}
            {isCleaning ? t.settings.maintenance.runningClean : t.settings.maintenance.runCleanBtn}
          </button>
        </div>

        {cleanupError && (
          <div
            role="alert"
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 'var(--radius)',
              background: 'color-mix(in srgb, var(--red) 12%, transparent)',
              border: '1px solid color-mix(in srgb, var(--red) 35%, transparent)',
              color: 'var(--text-primary)',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10
            }}
          >
            <span>{cleanupError}</span>
            <button
              type="button"
              onClick={() => setCleanupError(null)}
              aria-label={t.common.close}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: 4,
                display: 'inline-flex',
                alignItems: 'center'
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        {cleanupStatus && (
          <div
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 'var(--radius)',
              background: 'rgba(63, 185, 80, 0.12)',
              border: '1px solid rgba(63, 185, 80, 0.3)',
              color: 'var(--text-primary)',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle size={16} style={{ color: 'var(--green)', flexShrink: 0 }} />
              <span>
                {cleanupStatus.deletedArticles > 0 && cleanupStatus.purgedTrash > 0
                  ? plural(
                      pluralFamily(t.settings.maintenance, 'cleanSuccess'),
                      cleanupStatus.deletedArticles,
                      language,
                      cleanupStatus.deletedArticles.toLocaleString()
                    ).replace('{trash}', cleanupStatus.purgedTrash.toLocaleString())
                  : cleanupStatus.deletedArticles > 0
                    ? plural(
                        pluralFamily(t.settings.maintenance, 'cleanSuccessNoTrash'),
                        cleanupStatus.deletedArticles,
                        language,
                        cleanupStatus.deletedArticles.toLocaleString()
                      )
                    : t.settings.maintenance.cleanNoArticles}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCleanupStatus(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: 4,
                display: 'inline-flex',
                alignItems: 'center'
              }}
              title={t.common.close}
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="settings-card">
        <CardTitle icon={FolderOpen} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.backupData.storageSection}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.backupData.storageExplanation}</p>
        <button
          type="button"
          className="btn btn-secondary"
          style={{
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14
          }}
          onClick={() => window.api.openDataFolder()}
        >
          <FolderOpen size={14} />
          {t.settings.backupData.openDataFolder}
        </button>
      </div>

      <div className="settings-card">
        <CardTitle icon={Stethoscope} accent={TAB_META.backupMaintenance.accent}>
          {t.sidebar.feedsDoctor}
        </CardTitle>
        <p className="settings-card-hint">{t.doctor.explanation}</p>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}
          onClick={() => openPanel('doctor')}
        >
          <Stethoscope size={14} />
          {t.sidebar.feedsDoctor}
        </button>
      </div>

      <div className="settings-card settings-card-danger">
        <CardTitle icon={Trash2} accent={TAB_META.backupMaintenance.accent} danger>
          {t.settings.backupData.dangerSection}
        </CardTitle>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap'
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                {t.settings.backupData.resetSettingsTitle}
              </div>
              <p className="settings-card-hint" style={{ margin: '4px 0 0' }}>
                {t.settings.backupData.resetSettingsExplanation}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-danger"
              style={{ fontSize: 12 }}
              onClick={handleResetSettings}
            >
              <RotateCcw size={14} />
              {t.settings.backupData.resetSettingsButton}
            </button>
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-muted)',
              paddingTop: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap'
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                {t.settings.backupData.deleteFeedsTitle}
              </div>
              <p className="settings-card-hint" style={{ margin: '4px 0 0' }}>
                {t.settings.backupData.deleteFeedsExplanation}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-danger"
              style={{ fontSize: 12 }}
              onClick={handleDeleteAllFeeds}
              disabled={feeds.length === 0}
            >
              <Trash2 size={14} />
              {t.settings.backupData.deleteFeedsButton}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
