import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  defaultBranding,
  defaultServices,
  hydrateApiProject,
  projects as staticProjects,
  type ApiProjectDto,
  type Project,
  type PublicBranding,
  type ServiceItem,
} from './data'
import { useI18n } from './i18n'

export type TrackEventType =
  | 'page_view'
  | 'work_open'
  | 'work_play'
  | 'contact_open'
  | 'wechat_copy'
  | 'pdf_download'
  | 'inquiry_submit'
  | 'share_copy'

export interface ContactOpenOptions {
  source?: string
  preselectedService?: string
  sourceWorkId?: string
}

interface SiteContextValue {
  projects: Project[]
  branding: PublicBranding
  services: ServiceItem[]
  turnstileSiteKey: string
  hydrated: boolean
  contactOpen: boolean
  contactOptions: ContactOpenOptions
  openContact: (options?: ContactOpenOptions) => void
  closeContact: () => void
  trackEvent: (eventType: TrackEventType, targetId?: string) => void
}

const SiteContext = createContext<SiteContextValue | null>(null)

export function SiteProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  const [projects, setProjects] = useState<Project[]>(staticProjects)
  const [branding, setBranding] = useState<PublicBranding>(defaultBranding)
  const [services, setServices] = useState<ServiceItem[]>(defaultServices)
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('')
  const [hydrated, setHydrated] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)
  const [contactOptions, setContactOptions] = useState<ContactOpenOptions>({})
  const pageViewSentRef = useRef(false)

  const trackEvent = useCallback(
    (eventType: TrackEventType, targetId = '') => {
      if (typeof window === 'undefined') return
      const payload = JSON.stringify({ eventType, targetId, locale })
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: 'application/json' })
          if (navigator.sendBeacon('/api/events', blob)) return
        }
        void fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {})
      } catch {
        /* non-blocking telemetry */
      }
    },
    [locale],
  )

  useEffect(() => {
    let active = true
    fetch('/api/site')
      .then(res => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            projects?: ApiProjectDto[]
            branding?: Partial<PublicBranding>
            services?: ServiceItem[]
            turnstileSiteKey?: string
          } | null,
        ) => {
          if (!active || !data) return
          if (Array.isArray(data.projects)) {
            setProjects(data.projects.map(hydrateApiProject))
          }
          if (data.branding) {
            setBranding(prev => ({ ...prev, ...data.branding }))
          }
          if (Array.isArray(data.services) && data.services.length > 0) {
            setServices(data.services)
          }
          if (typeof data.turnstileSiteKey === 'string') {
            setTurnstileSiteKey(data.turnstileSiteKey)
          }
          setHydrated(true)
        },
      )
      .catch(() => {
        if (active) setHydrated(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (pageViewSentRef.current) return
    pageViewSentRef.current = true
    trackEvent('page_view')
  }, [trackEvent])

  const openContact = useCallback(
    (options: ContactOpenOptions = {}) => {
      setContactOptions(options)
      setContactOpen(true)
      trackEvent('contact_open', options.source || 'generic')
    },
    [trackEvent],
  )

  const closeContact = useCallback(() => {
    setContactOpen(false)
  }, [])

  const value = useMemo(
    () => ({
      projects,
      branding,
      services,
      turnstileSiteKey,
      hydrated,
      contactOpen,
      contactOptions,
      openContact,
      closeContact,
      trackEvent,
    }),
    [projects, branding, services, turnstileSiteKey, hydrated, contactOpen, contactOptions, openContact, closeContact, trackEvent],
  )

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>
}

export function useSite() {
  const ctx = useContext(SiteContext)
  if (!ctx) throw new Error('useSite must be used within SiteProvider')
  return ctx
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fallback below */
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
