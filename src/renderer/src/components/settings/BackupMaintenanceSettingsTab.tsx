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
import { CardTitle, NumberField, ToggleRow } from './shared'
import { TAB_META } from './meta'
import { useUIStore } from '../../store/ui.store'
import { DEFAULT_SETTINGS } from '../../types'
import { intlLocale } from '@shared/languages'
import { plural, pluralFamily } from '@shared/plural'
import type { AutoBackupFrequency, CleanupScope } from '../../types'
import type { SettingsTabContext } from './types'
import { useFeedsStore } from '../../store/feeds.store'
import { useArticlesStore } from '../../store/articles.store'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function BackupMaintenanceSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const {
    actionFile,
    autoBackupsList,
    cleanupError,
    cleanupStatus,
    confirm,
    feeds,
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

  const formatBackupTime = (timestamp: number | null | undefined): string => {
    if (!timestamp) return t.settings.autoBackup.status.never
    return new Date(timestamp).toLocaleString(intlLocale(local.language), {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const autoBackup = local.autoBackup || DEFAULT_SETTINGS.autoBackup

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={ShieldCheck} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.autoBackup.title}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.autoBackup.explanation}</p>

        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(autoBackup.enabled)}
          onChange={(next) => {
            update({ autoBackup: { ...autoBackup, enabled: next } })
          }}
          label={t.settings.autoBackup.enabled}
          labelClassName="settings-row-label"
        />

        {autoBackup.enabled && (
          <div className="settings-stack-12">
            <div className="form-group settings-mb-0">
              <label className="form-label" htmlFor="settings-backup-frequency">
                {t.settings.autoBackup.frequency}
              </label>
              <select
                id="settings-backup-frequency"
                className="form-select"
                value={autoBackup.frequency}
                onChange={(e) => {
                  update({
                    autoBackup: { ...autoBackup, frequency: e.target.value as AutoBackupFrequency }
                  })
                }}
              >
                <option value="onStartup">{t.settings.autoBackup.frequencies.onStartup}</option>
                <option value="daily">{t.settings.autoBackup.frequencies.daily}</option>
                <option value="weekly">{t.settings.autoBackup.frequencies.weekly}</option>
                <option value="monthly">{t.settings.autoBackup.frequencies.monthly}</option>
              </select>
            </div>

            <NumberField
              id="settings-max-backups"
              className="settings-mb-0"
              min={1}
              max={50}
              integer
              label={t.settings.autoBackup.maxBackups}
              value={autoBackup.maxBackups}
              errorMessage={t.settings.invalidNumber}
              hint={t.settings.autoBackup.maxBackupsHint}
              onCommit={(value) =>
                update({ autoBackup: { ...autoBackup, maxBackups: value } }, 300)
              }
            />

            <div className="form-group settings-mb-0">
              <label className="form-label" htmlFor="settings-backup-location">
                {t.settings.autoBackup.backupLocation}
              </label>
              <div className="settings-location-row">
                <input
                  id="settings-backup-location"
                  className="form-input settings-location-input"
                  type="text"
                  readOnly
                  value={autoBackup.customPath || t.settings.autoBackup.defaultLocation}
                />
              </div>
              <div className="settings-btn-wrap">
                <button
                  type="button"
                  className="btn btn-secondary btn-font-12"
                  onClick={handlePickBackupFolder}
                >
                  <FolderOpen size={13} />
                  {t.settings.autoBackup.browseFolder}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-font-12"
                  onClick={handleOpenBackupFolder}
                >
                  <HardDrive size={13} />
                  {t.settings.autoBackup.openFolder}
                </button>
                {!!autoBackup.customPath && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-font-12"
                    onClick={handleResetBackupFolder}
                  >
                    <RotateCcw size={13} />
                    {t.settings.autoBackup.resetLocation}
                  </button>
                )}
              </div>
            </div>

            <div className="settings-backup-status">
              <div className="settings-backup-status-copy">
                <span className="settings-backup-status-time">
                  {t.settings.autoBackup.status.lastBackup.replace(
                    '{time}',
                    formatBackupTime(autoBackup.lastBackupTime)
                  )}
                </span>
                {autoBackupsList.length > 0 && (
                  <span className="form-hint">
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
                className="btn btn-secondary btn-font-12"
                onClick={handleRunAutoBackup}
                disabled={runningAutoBackup}
              >
                {runningAutoBackup ? (
                  <div className="spinner settings-spinner-13" />
                ) : (
                  <Save size={13} />
                )}
                {runningAutoBackup
                  ? t.settings.autoBackup.runningBackup
                  : t.settings.autoBackup.runNowBtn}
              </button>
            </div>

            {/* Available Automatic Backups List */}
            <div className="settings-mt-8">
              <div className="form-label settings-backups-label">
                <History size={13} />
                {t.settings.autoBackup.recentBackups}
              </div>

              {loadingAutoBackups ? (
                <div className="settings-center-pad">
                  <div className="spinner settings-spinner-16" />
                </div>
              ) : autoBackupsList.length === 0 ? (
                <p className="settings-card-hint settings-mb-0 settings-hint-italic">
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
                          className="btn btn-secondary settings-btn-item"
                          onClick={() => handleRestoreAutoBackup(item)}
                          disabled={actionFile === item.filePath}
                        >
                          {actionFile === item.filePath ? (
                            <div className="spinner settings-spinner-11" />
                          ) : (
                            <Download size={12} />
                          )}
                          {t.settings.autoBackup.restoreBtn}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary settings-btn-item-danger"
                          onClick={() => handleDeleteAutoBackup(item)}
                          disabled={actionFile === item.filePath}
                          aria-label={t.settings.autoBackup.deleteBtn}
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
        <div className="settings-btn-row">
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
            {importing ? <div className="spinner settings-spinner-13" /> : <Download size={14} />}
            {t.settings.backup.importBtn}
          </button>
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={FolderOpen} accent={TAB_META.backupMaintenance.accent}>
          {t.settings.backupData.feedListsSection}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.backupData.opmlExplanation}</p>
        <div className="settings-btn-wrap">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleImportOpml}
            disabled={opmlImporting}
          >
            {opmlImporting ? (
              <div className="spinner settings-spinner-13" />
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

        <div className="form-group settings-mt-14">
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

        <NumberField
          id="settings-cleanup-days"
          min={1}
          integer
          label={t.settings.maintenance.deleteOlder}
          value={local.cleanupReadDays}
          errorMessage={t.settings.invalidNumber}
          onCommit={(value) => update({ cleanupReadDays: value }, 300)}
        />

        <div className="settings-stack-12 settings-cleanup-toggles">
          <ToggleRow
            checked={Boolean(local.autoCleanup)}
            onChange={(next) => update({ autoCleanup: next })}
            label={t.settings.maintenance.autoClean}
          />
          <ToggleRow
            checked={local.cleanupShowBanner !== false}
            onChange={(next) => update({ cleanupShowBanner: next })}
            label={t.settings.maintenance.showBanner}
          />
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

        <div className="settings-btn-row settings-mt-4">
          <button
            type="button"
            className="btn btn-danger btn-font-12 settings-btn-inline"
            disabled={isCleaning}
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
          <div role="alert" className="settings-cleanup-banner settings-cleanup-banner--error">
            <span>{cleanupError}</span>
            <button
              type="button"
              onClick={() => setCleanupError(null)}
              aria-label={t.common.close}
              className="settings-banner-close"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {cleanupStatus && (
          <div className="settings-cleanup-banner settings-cleanup-banner--success">
            <div className="settings-banner-copy">
              <CheckCircle size={16} className="settings-banner-icon" aria-hidden="true" />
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
              aria-label={t.common.close}
              className="settings-banner-close"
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
          className="btn btn-secondary settings-btn-block-12 settings-mb-14"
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
          className="btn btn-secondary settings-btn-block-12"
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
        <div className="settings-stack-14">
          <div className="settings-danger-row">
            <div className="settings-danger-copy">
              <div className="settings-row-label">{t.settings.backupData.resetSettingsTitle}</div>
              <p className="settings-card-hint settings-hint-below">
                {t.settings.backupData.resetSettingsExplanation}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-font-12"
              onClick={handleResetSettings}
            >
              <RotateCcw size={14} />
              {t.settings.backupData.resetSettingsButton}
            </button>
          </div>

          <div className="settings-danger-row settings-divider-top">
            <div className="settings-danger-copy">
              <div className="settings-row-label">{t.settings.backupData.deleteFeedsTitle}</div>
              <p className="settings-card-hint settings-hint-below">
                {t.settings.backupData.deleteFeedsExplanation}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-font-12"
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
