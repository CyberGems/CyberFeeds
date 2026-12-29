import { useState } from 'react'
import { X, FolderPlus } from 'lucide-react'
import { useFeedsStore } from '../store/feeds.store'
import { useUIStore } from '../store/ui.store'
import { useTranslation } from '../hooks/useTranslation'
import { useOverlayDismiss } from '../hooks/useOverlayDismiss'
import { useModalFocus } from '../hooks/useModalFocus'

export default function AddFolderModal(): JSX.Element {
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { addFolder } = useFeedsStore()
  const { closePanel } = useUIStore()
  const { t } = useTranslation()
  const overlayDismiss = useOverlayDismiss(closePanel)
  const modalRef = useModalFocus<HTMLDivElement>()

  const handleAdd = async (): Promise<void> => {
    if (!name.trim()) return
    setLoading(true)
    setError('')
    try {
      await addFolder(name.trim())
      closePanel()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.addFolder.failedMsg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" {...overlayDismiss}>
      <div
        className="modal"
        style={{ maxWidth: 400 }}
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-folder-title"
      >
        <div className="modal-header">
          <FolderPlus size={16} style={{ color: 'var(--accent)' }} />
          <h2 id="add-folder-title">{t.addFolder.title}</h2>
          <button
            className="btn btn-ghost btn-icon"
            onClick={closePanel}
            aria-label={t.common.close}
          >
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label" htmlFor="add-folder-name">
              {t.addFolder.nameLabel}
            </label>
            <input
              id="add-folder-name"
              className="form-input"
              placeholder={t.addFolder.placeholder}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError('')
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              autoFocus
            />
          </div>
          {error && <div className="error-text">{error}</div>}
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={closePanel}>
            {t.sidebar.cancel}
          </button>
          <button
            className="btn btn-primary"
            onClick={handleAdd}
            disabled={loading || !name.trim()}
          >
            {loading ? (
              <div className="spinner" style={{ width: 13, height: 13 }} />
            ) : (
              t.addFolder.createBtn
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
