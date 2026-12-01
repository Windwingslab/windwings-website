import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Copy, Download, Mail, MessageSquare, QrCode, Send, X } from 'lucide-react'
import { resolveMedia } from '../data'
import { useI18n } from '../i18n'
import { copyTextToClipboard, useSite } from '../siteContext'

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: { sitekey: string; theme?: string; callback: (token: string) => void; 'expired-callback'?: () => void }) => string
      remove?: (id: string) => void
    }
  }
}

export function ContactDrawer() {
  const { locale, t } = useI18n()
  const { branding, services, turnstileSiteKey, contactOpen, contactOptions, closeContact, trackEvent } = useSite()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const turnstileRef = useRef<HTMLDivElement>(null)
  const turnstileWidgetId = useRef<string | null>(null)

  const [copiedWechat, setCopiedWechat] = useState(false)
  const [copiedEmail, setCopiedEmail] = useState(false)
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [contactChannel, setContactChannel] = useState<'wechat' | 'email' | 'phone'>('wechat')
  const [contactValue, setContactValue] = useState('')
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [timeline, setTimeline] = useState('')
  const [message, setMessage] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submittedId, setSubmittedId] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (contactOpen) {
      const previousFocus = document.activeElement as HTMLElement | null
      const previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      if (!dialog.open) dialog.showModal()
      if (contactOptions.preselectedService) {
        setSelectedTypes([contactOptions.preselectedService])
      }
      return () => {
        if (dialog.open) dialog.close()
        document.body.style.overflow = previousOverflow
        previousFocus?.focus({ preventScroll: true })
      }
    }
  }, [contactOpen, contactOptions.preselectedService])

  useEffect(() => {
    if (!contactOpen || !turnstileSiteKey || !turnstileRef.current) return
    let cancelled = false

    const mountWidget = () => {
      if (cancelled || !window.turnstile || !turnstileRef.current) return
      turnstileRef.current.innerHTML = ''
      turnstileWidgetId.current = window.turnstile.render(turnstileRef.current, {
        sitekey: turnstileSiteKey,
        theme: 'dark',
        callback: token => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
      })
    }

    if (window.turnstile) {
      mountWidget()
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>('script[data-turnstile]')
      if (existingScript) {
        existingScript.addEventListener('load', mountWidget, { once: true })
      } else {
        const script = document.createElement('script')
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        script.defer = true
        script.dataset.turnstile = 'true'
        script.addEventListener('load', mountWidget, { once: true })
        document.head.appendChild(script)
      }
    }

    return () => {
      cancelled = true
      if (turnstileWidgetId.current && window.turnstile?.remove) {
        window.turnstile.remove(turnstileWidgetId.current)
        turnstileWidgetId.current = null
      }
    }
  }, [contactOpen, turnstileSiteKey])

  const wechatQrSrc = resolveMedia(branding.wechatQrUrl)
  const pdfHref = resolveMedia(branding.companyPdfUrl)
  const pdfLabel = locale === 'en' ? branding.companyPdfLabelEn || branding.companyPdfLabelZh : branding.companyPdfLabelZh

  async function handleCopyWechat() {
    const ok = await copyTextToClipboard(branding.wechatId)
    if (ok) {
      setCopiedWechat(true)
      trackEvent('wechat_copy', 'drawer')
      window.setTimeout(() => setCopiedWechat(false), 2400)
    }
  }

  async function handleCopyEmail() {
    const ok = await copyTextToClipboard(branding.email)
    if (ok) {
      setCopiedEmail(true)
      window.setTimeout(() => setCopiedEmail(false), 2400)
    }
  }

  function toggleType(label: string) {
    setSelectedTypes(prev => (prev.includes(label) ? prev.filter(item => item !== label) : [...prev, label]))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          company,
          contactChannel,
          contactValue,
          projectTypes: selectedTypes,
          timeline,
          message,
          locale,
          sourceWorkId: contactOptions.sourceWorkId || '',
          website: honeypot,
          turnstileToken,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || (locale === 'en' ? 'Submission failed. Please try again.' : '提交失败，请检查输入后重试。'))
      }
      setSubmittedId(data.id || 'ok')
      setName('')
      setCompany('')
      setContactValue('')
      setTimeline('')
      setMessage('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  const channelPlaceholder =
    contactChannel === 'email'
      ? t('formContactPlaceholderEmail')
      : contactChannel === 'phone'
        ? t('formContactPlaceholderPhone')
        : t('formContactPlaceholderWechat')

  return (
    <dialog
      ref={dialogRef}
      className="contact-drawer"
      aria-labelledby="contact-drawer-title"
      onCancel={event => {
        event.preventDefault()
        closeContact()
      }}
      onClick={event => {
        if (event.target === event.currentTarget) closeContact()
      }}
    >
      {contactOpen && (
        <div className="contact-drawer-inner">
          <div className="contact-drawer-head">
            <div>
              <p className="eyebrow font-mono">{t('drawerEyebrow')}</p>
              <h2 id="contact-drawer-title">{t('drawerTitle')}</h2>
              <p className="contact-drawer-sub">{t('drawerSubtitle')}</p>
            </div>
            <button type="button" className="dialog-close" onClick={closeContact} aria-label={t('drawerClose')}>
              <X size={22} />
            </button>
          </div>

          <div className="contact-drawer-grid">
            {/* Left column: Direct Channels (WeChat Copy + QR + Email + Company PDF) */}
            <aside className="contact-direct-panel">
              <h3 className="eyebrow font-mono">{t('drawerDirectTitle')}</h3>

              <div className="direct-card">
                <div className="direct-card-top">
                  <span className="eyebrow font-mono">
                    <MessageSquare size={12} aria-hidden="true" /> {t('wechat')}
                  </span>
                  <strong>{branding.wechatId}</strong>
                </div>
                <button type="button" className="copy-pill-btn" onClick={handleCopyWechat}>
                  {copiedWechat ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedWechat ? t('copiedWechat') : t('copyWechat')}</span>
                </button>

                {wechatQrSrc ? (
                  <figure className="qr-figure">
                    <img src={wechatQrSrc} alt="windwings WeChat QR Code" className="qr-image" />
                    <figcaption>{t('drawerQrHint')}</figcaption>
                  </figure>
                ) : (
                  <div className="qr-placeholder">
                    <QrCode size={22} aria-hidden="true" />
                    <span>{t('drawerQrPending')}</span>
                  </div>
                )}
              </div>

              <div className="direct-card">
                <div className="direct-card-top">
                  <span className="eyebrow font-mono">
                    <Mail size={12} aria-hidden="true" /> EMAIL
                  </span>
                  <a href={`mailto:${branding.email}`} className="direct-email-link">
                    {branding.email}
                  </a>
                </div>
                <button type="button" className="copy-pill-btn is-subtle" onClick={handleCopyEmail}>
                  {copiedEmail ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedEmail ? t('drawerEmailCopied') : t('drawerCopyEmail')}</span>
                </button>
              </div>

              {pdfHref && (
                <a
                  href={pdfHref}
                  target="_blank"
                  rel="noreferrer"
                  className="pdf-download-card"
                  onClick={() => trackEvent('pdf_download', 'drawer')}
                >
                  <Download size={18} aria-hidden="true" />
                  <span>{pdfLabel}</span>
                </a>
              )}
            </aside>

            {/* Right column: Cooperation Inquiry Form */}
            <div className="contact-form-panel">
              <h3 className="eyebrow font-mono">{t('drawerFormTitle')}</h3>

              {submittedId ? (
                <div className="inquiry-success">
                  <div className="inquiry-success-badge">
                    <Check size={22} />
                  </div>
                  <h4>{t('formSuccessTitle')}</h4>
                  <p>{t('formSuccessBody')}</p>
                  <div className="inquiry-success-actions">
                    <button type="button" className="copy-pill-btn" onClick={handleCopyWechat}>
                      {copiedWechat ? <Check size={15} /> : <Copy size={15} />}
                      <span>{copiedWechat ? t('copiedWechat') : `${t('copyWechat')} · ${branding.wechatId}`}</span>
                    </button>
                    <button type="button" className="copy-pill-btn is-subtle" onClick={() => setSubmittedId('')}>
                      {t('formSendAnother')}
                    </button>
                  </div>
                </div>
              ) : (
                <form className="inquiry-form" onSubmit={handleSubmit}>
                  {/* Invisible anti-spam honeypot */}
                  <input
                    type="text"
                    name="website"
                    value={honeypot}
                    onChange={e => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="sr-only"
                  />

                  <div className="form-group">
                    <span className="form-label">{t('formProjectTypes')}</span>
                    <div className="type-chips">
                      {services.map(service => {
                        const chipLabel = locale === 'en' ? service.title : service.label
                        const active = selectedTypes.includes(service.label) || selectedTypes.includes(service.title)
                        return (
                          <button
                            key={service.id}
                            type="button"
                            className={`type-chip ${active ? 'is-selected' : ''}`}
                            aria-pressed={active}
                            onClick={() => toggleType(service.label)}
                          >
                            {chipLabel}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="form-row-2">
                    <label className="form-group">
                      <span className="form-label">{t('formName')} *</span>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder={t('formNamePlaceholder')}
                      />
                    </label>
                    <label className="form-group">
                      <span className="form-label">{t('formCompany')}</span>
                      <input
                        type="text"
                        maxLength={120}
                        value={company}
                        onChange={e => setCompany(e.target.value)}
                        placeholder={t('formCompanyPlaceholder')}
                      />
                    </label>
                  </div>

                  <div className="form-group">
                    <span className="form-label">{t('formChannel')} *</span>
                    <div className="channel-row">
                      <div className="channel-toggle" role="group" aria-label={t('formChannel')}>
                        {(['wechat', 'email', 'phone'] as const).map(ch => (
                          <button
                            key={ch}
                            type="button"
                            className={contactChannel === ch ? 'is-active' : ''}
                            onClick={() => setContactChannel(ch)}
                          >
                            {ch === 'wechat' ? t('channelWechat') : ch === 'email' ? t('channelEmail') : t('channelPhone')}
                          </button>
                        ))}
                      </div>
                      <input
                        type={contactChannel === 'email' ? 'email' : 'text'}
                        required
                        maxLength={120}
                        value={contactValue}
                        onChange={e => setContactValue(e.target.value)}
                        placeholder={channelPlaceholder}
                        aria-label={t('formContactValue')}
                      />
                    </div>
                  </div>

                  <label className="form-group">
                    <span className="form-label">{t('formTimeline')}</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={timeline}
                      onChange={e => setTimeline(e.target.value)}
                      placeholder={t('formTimelinePlaceholder')}
                    />
                  </label>

                  <label className="form-group">
                    <span className="form-label">{t('formMessage')} *</span>
                    <textarea
                      required
                      rows={3}
                      maxLength={2000}
                      value={message}
                      onChange={e => setMessage(e.target.value)}
                      placeholder={t('formMessagePlaceholder')}
                    />
                  </label>

                  {turnstileSiteKey && <div ref={turnstileRef} className="turnstile-slot" />}

                  {error && (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  )}

                  <div className="form-footer">
                    <button type="submit" className="contact-button inquiry-submit-btn" disabled={submitting}>
                      <span>{submitting ? t('formSubmitting') : t('formSubmit')}</span>
                      <Send size={17} aria-hidden="true" />
                    </button>
                    <p className="form-privacy">{t('formPrivacy')}</p>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
