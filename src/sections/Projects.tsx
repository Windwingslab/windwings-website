import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { ArrowUpRight, Asterisk, Check, Copy, Download, QrCode } from 'lucide-react'
import { FadeIn } from '../components/FadeIn'
import { ContactButton, LiveProjectButton } from '../components/Buttons'
import { AssetImage } from '../components/AssetImage'
import { ProjectDialog } from '../components/ProjectDialog'
import { localizedText, resolveMedia, type Project } from '../data'
import { useI18n } from '../i18n'
import { copyTextToClipboard, useSite } from '../siteContext'

function ProjectCard({
  project,
  index,
  total,
  progress,
  onOpen,
}: {
  project: Project
  index: number
  total: number
  progress: MotionValue<number>
  onOpen: () => void
}) {
  const { locale } = useI18n()
  const reducedMotion = useReducedMotion()
  const count = Math.max(1, total)
  const targetScale = 1 - (count - index) * 0.05
  const scale = useTransform(progress, [index * (1 / count), 1], [1, targetScale])
  const title = localizedText(locale, project.title, project.titleEn)
  const category = localizedText(locale, project.category, project.categoryEn)
  const description = localizedText(locale, project.description, project.descriptionEn)

  return (
    <div className="project-card-container" style={{ top: `calc(5vh + ${index * 24}px)` }}>
      <motion.article
        className="project-card"
        style={{ scale: reducedMotion ? 1 : scale, transformOrigin: 'top center' }}
      >
        <div className="project-card-heading">
          <div className="project-title">
            <span className="project-index font-mono">{String(index + 1).padStart(2, '0')}</span>
            <div>
              <p className="eyebrow font-mono">{project.english}</p>
              <h3>{title}</h3>
            </div>
          </div>
          <div className="project-card-action">
            <span>{category}</span>
            <LiveProjectButton title={title} onClick={onOpen} />
          </div>
        </div>
        <div className="project-images">
          {project.images.map((image, imageIndex) => {
            const alt = localizedText(locale, image.alt, image.alt_en)
            const caption = image.caption ? localizedText(locale, image.caption, image.caption_en) : ''
            return (
              <figure key={imageIndex} className={`project-image project-image-${imageIndex + 1}`}>
                <AssetImage
                  src={image.src}
                  alt={alt}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: image.position }}
                />
                {caption && <figcaption>{caption}</figcaption>}
              </figure>
            )
          })}
        </div>
        <div className="project-caption">
          <p>{description}</p>
          <span className="eyebrow font-mono">WINDWINGS / {String(index + 1).padStart(2, '0')}</span>
        </div>
      </motion.article>
    </div>
  )
}

export function Projects() {
  const { locale, t } = useI18n()
  const { projects, branding, contactOpen, openContact, trackEvent } = useSite()
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const [activeProject, setActiveProject] = useState<Project | null>(null)
  const [copiedWechat, setCopiedWechat] = useState(false)
  const deepLinkAppliedRef = useRef(false)
  const year = new Date().getFullYear()

  const syncWorkUrl = useCallback((projectId: string | null) => {
    try {
      const url = new URL(window.location.href)
      if (projectId) url.searchParams.set('work', projectId)
      else url.searchParams.delete('work')
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    } catch {
      /* ignore */
    }
  }, [])

  const openProject = useCallback(
    (project: Project) => {
      setActiveProject(project)
      syncWorkUrl(project.id)
      trackEvent('work_open', project.id)
    },
    [syncWorkUrl, trackEvent],
  )

  const closeProject = useCallback(() => {
    setActiveProject(null)
    syncWorkUrl(null)
  }, [syncWorkUrl])

  // Close project dialog cleanly when Contact Drawer opens so iOS Safari never stacks two modals
  useEffect(() => {
    if (contactOpen && activeProject) {
      setActiveProject(null)
    }
  }, [contactOpen, activeProject])

  // Open ?work=<id> deep-link automatically
  useEffect(() => {
    if (deepLinkAppliedRef.current || projects.length === 0) return
    const params = new URLSearchParams(window.location.search)
    const workId = params.get('work')
    if (!workId) return
    const found = projects.find(p => p.id === workId)
    if (found) {
      deepLinkAppliedRef.current = true
      setActiveProject(found)
      trackEvent('work_open', found.id)
    }
  }, [projects, trackEvent])

  async function handleCopyWechat() {
    const ok = await copyTextToClipboard(branding.wechatId)
    if (ok) {
      setCopiedWechat(true)
      trackEvent('wechat_copy', 'footer')
      window.setTimeout(() => setCopiedWechat(false), 2400)
    }
  }

  const pdfHref = resolveMedia(branding.companyPdfUrl)
  const pdfLabel = locale === 'en' ? branding.companyPdfLabelEn || branding.companyPdfLabelZh : branding.companyPdfLabelZh
  const legalText = locale === 'en' ? branding.companyLegalEn || branding.companyLegalZh : branding.companyLegalZh

  return (
    <section id="projects" className="projects relative z-10">
      <div className="section-shell">
        <FadeIn className="section-topline">
          <span className="eyebrow">{t('projectsEyebrow')}</span>
          <span className="eyebrow font-mono">{t('projectsYears')}</span>
        </FadeIn>
        <FadeIn className="project-heading">
          <h2 className="section-heading">
            {t('projectsHeading')}
            <span className="project-count font-mono">({String(projects.length).padStart(2, '0')})</span>
          </h2>
          <p>
            {t('projectsAside')
              .split('\n')
              .map((line, i, arr) => (
                <span key={i}>
                  {line}
                  {i < arr.length - 1 && <br />}
                </span>
              ))}
          </p>
        </FadeIn>
        <div ref={ref} className="project-stack">
          {projects.map((project, index) => (
            <ProjectCard
              key={project.id}
              project={project}
              index={index}
              total={projects.length}
              progress={scrollYProgress}
              onOpen={() => openProject(project)}
            />
          ))}
        </div>
        <footer id="contact" className="contact-section">
          <FadeIn>
            <span className="eyebrow">{t('contactEyebrow')}</span>
            <h2>
              {t('contactHeading1')}
              <br />
              <span className="contact-accent">{t('contactHeading2')}</span>
              <Asterisk className="contact-asterisk" strokeWidth={1} aria-hidden="true" />
            </h2>
          </FadeIn>
          <div className="contact-details">
            <p>
              {t('contactTagline')}
              <br />
              <span>{t('contactStudio')}</span>
            </p>
            <ContactButton source="footer" />
          </div>
          <div className="contact-links">
            <a href={`mailto:${branding.email}`}>
              {branding.email}
              <ArrowUpRight size={20} aria-hidden="true" />
            </a>
            <div className="footer-wechat-group">
              <p>
                {t('wechat')} <span>{branding.wechatId}</span>
              </p>
              <button type="button" className="footer-pill-action" onClick={handleCopyWechat}>
                {copiedWechat ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedWechat ? t('copiedWechat') : t('copyWechat')}</span>
              </button>
              <button
                type="button"
                className="footer-pill-action"
                onClick={() => openContact({ source: 'footer_qr' })}
              >
                <QrCode size={14} />
                <span>{t('openQrCta')}</span>
              </button>
              {pdfHref && (
                <a
                  href={pdfHref}
                  target="_blank"
                  rel="noreferrer"
                  className="footer-pill-action is-accent"
                  onClick={() => trackEvent('pdf_download', 'footer')}
                >
                  <Download size={14} />
                  <span>{pdfLabel}</span>
                </a>
              )}
            </div>
          </div>
          <div className="footer-bottom">
            <span>{t('copyright', { year })}</span>
            <span>{legalText}</span>
            <a href="#home">{t('backToTop')}</a>
          </div>
        </footer>
      </div>
      <ProjectDialog project={activeProject} onClose={closeProject} />
    </section>
  )
}
