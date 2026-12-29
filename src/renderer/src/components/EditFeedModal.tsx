import { useState } from 'react'
import { X, Edit2 } from 'lucide-react'
import { useFeedsStore } from '../store/feeds.store'
import { useUIStore } from '../store/ui.store'
import { useTranslation } from '../hooks/useTranslation'
import { useOverlayDismiss } from '../hooks/useOverlayDismiss'
import { useModalFocus } from '../hooks/useModalFocus'

export default function EditFeedModal(): JSX.Element | null {
  const { feeds, folders, updateFeed } = useFeedsStore()
  const { closePanel, editFeedId } = useUIStore()
  const { t } = useTranslation()
  const overlayDismiss = useOverlayDismiss(closePanel)
  const modalRef = useModalFocus<HTMLDivElement>()

  const feed = feeds.find((f) => f.id === editFeedId)

  // The panel mounts this component when it opens, so the feed being edited is
  // already known: the initial values are read once at mount.
  const [title, setTitle] = useState(feed?.title ?? '')
  const [url, setUrl] = useState(feed?.url ?? '')
  const [folderId, setFolderId] = useState(feed?.folderId ?? '')
  const [loading, setLoading] = useState(false)

  if (!feed) return null

  const handleSave = async (): Promise<void> => {
    if (!title.trim() || !url.trim()) return
    setLoading(true)
    await updateFeed(feed.id, { title: title.trim(), url: url.trim(), folderId: folderId || '' })
    setLoading(false)
    closePanel()
  }

  return (
    <div className="modal-overlay" {...overlayDismiss}>
      <div
        className="modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-feed-title"
      >
        <div className="modal-header">
          <Edit2 size={16} style={{ color: 'var(--accent)' }} />
          <h2 id="edit-feed-title">{t.editFeed.title}</h2>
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
            <label className="form-label" htmlFor="edit-feed-title-input">
              {t.editFeed.titleLabel}
            </label>
            <input
              id="edit-feed-title-input"
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-feed-url-input">
              {t.editFeed.urlLabel}
            </label>
            <input
              id="edit-feed-url-input"
              className="form-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-feed-folder">
              {t.editFeed.folderLabel}
            </label>
            <select
              id="edit-feed-folder"
              className="form-select"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
            >
              <option value="">{t.addFeed.noFolder}</option>
              {[...folders]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={closePanel}>
            {t.sidebar.cancel}
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSave}
            disabled={loading || !title.trim()}
          >
            {loading ? (
              <div className="spinner" style={{ width: 13, height: 13 }} />
            ) : (
              t.editFeed.saveBtn
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
