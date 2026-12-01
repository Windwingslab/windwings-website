import { useEffect, useRef, useState } from 'react'
import { Check, Link2, X } from 'lucide-react'
import { ContactButton } from './Buttons'
import { AssetImage } from './AssetImage'
import { localizedText, type Project } from '../data'
import { useI18n } from '../i18n'
import { copyTextToClipboard, useSite } from '../siteContext'

export function ProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const playTrackedRef = useRef<string>('')
  const { locale, t } = useI18n()
  const { trackEvent } = useSite()
  const [copiedLink, setCopiedLink] = useState(false)

  useEffect(() => {
    if (!project) return
    const dialog = ref.current!
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (!dialog.open) dialog.showModal()
    setCopiedLink(false)
    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus({ preventScroll: true })
    }
  }, [project])

  const displayTitle = project ? localizedText(locale, project.title, project.titleEn) : ''
  const displayCategory = project ? localizedText(locale, project.category, project.categoryEn) : ''
  const displayDescription = project ? localizedText(locale, project.description, project.descriptionEn) : ''

  async function handleCopyShareLink() {
    if (!project) return
    const url = new URL(window.location.href)
    url.searchParams.set('work', project.id)
    url.searchParams.set('lang', locale)
    url.hash = ''
    const ok = await copyTextToClipboard(url.toString())
    if (ok) {
      setCopiedLink(true)
      trackEvent('share_copy', project.id)
      window.setTimeout(() => setCopiedLink(false), 2200)
    }
  }

  return (
    <dialog
      ref={ref}
      className="project-dialog"
      aria-labelledby="project-dialog-title"
      aria-describedby="project-dialog-description"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {project && (
        <div className="dialog-content">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="eyebrow font-mono">{displayCategory}</p>
              <h2 id="project-dialog-title">{displayTitle}</h2>
            </div>
            <button type="button" autoFocus className="dialog-close" onClick={onClose} aria-label={t('dialogClose')}>
              <X size={25} />
            </button>
          </div>
          {project.film ? (
            <video
              key={project.id}
              controls
              playsInline
              // WeChat X5 & iOS Safari inline playback compatibility
              {...({ 'webkit-playsinline': 'true', 'x5-playsinline': 'true', 'x5-video-player-type': 'h5' } as Record<string, string>)}
              controlsList="nodownload"
              preload="metadata"
              poster={project.images[1]?.src || project.images[0]?.src}
              src={project.film}
              aria-label={displayTitle}
              onPlay={() => {
                if (playTrackedRef.current !== project.id) {
                  playTrackedRef.current = project.id
                  trackEvent('work_play', project.id)
                }
              }}
            >
              {t('dialogVideoFallback')} <a href={project.film}>{t('dialogOpenVideo')}</a>
            </video>
          ) : (
            <AssetImage
              src={project.images[0].src}
              alt={localizedText(locale, project.images[0].alt, project.images[0].alt_en)}
              className="dialog-placeholder"
            />
          )}
          <p id="project-dialog-description">{displayDescription}</p>
          {project.placeholder && <p className="placeholder-note">{t('dialogPlaceholder')}</p>}
          <div className="dialog-footer-actions">
            <ContactButton
              source="project_dialog"
              sourceWorkId={project.id}
              className="dialog-contact-btn"
            />
            <button type="button" className="copy-pill-btn is-subtle" onClick={handleCopyShareLink}>
              {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
              <span>{copiedLink ? t('shareWorkCopied') : t('shareWorkLink')}</span>
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
