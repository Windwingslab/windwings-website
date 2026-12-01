import { ArrowUpRight } from 'lucide-react'
import { useI18n } from '../i18n'
import { useSite } from '../siteContext'

export function ContactButton({
  className = '',
  source = 'cta',
  preselectedService,
  sourceWorkId,
}: {
  className?: string
  source?: string
  preselectedService?: string
  sourceWorkId?: string
}) {
  const { t } = useI18n()
  const { openContact } = useSite()
  return (
    <button
      type="button"
      onClick={() => openContact({ source, preselectedService, sourceWorkId })}
      className={`contact-button group ${className}`}
    >
      <span>{t('contactCta')}</span>
      <ArrowUpRight
        size={21}
        aria-hidden="true"
        className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
      />
    </button>
  )
}

export function LiveProjectButton({ onClick, title }: { onClick: () => void; title: string }) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      onClick={onClick}
      className="live-project-button group"
      aria-label={`${t('liveProjectAria')} ${title}`}
    >
      {t('liveProject')}
      <ArrowUpRight
        size={20}
        aria-hidden="true"
        className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
      />
    </button>
  )
}
