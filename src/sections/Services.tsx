import { ArrowUpRight } from 'lucide-react'
import { FadeIn } from '../components/FadeIn'
import { localizedText } from '../data'
import { useI18n } from '../i18n'
import { useSite } from '../siteContext'

export function Services() {
  const { locale, t } = useI18n()
  const { services, openContact } = useSite()
  return (
    <section id="services" className="services relative">
      <div className="section-shell">
        <FadeIn className="section-topline">
          <span className="eyebrow">{t('servicesEyebrow')}</span>
          <span className="eyebrow font-mono">01 — {String(services.length).padStart(2, '0')}</span>
        </FadeIn>
        <FadeIn>
          <h2 className="section-heading">{t('servicesHeading')}</h2>
        </FadeIn>
        <div className="service-list">
          {services.map((service, index) => {
            const primaryName = locale === 'zh' ? service.label : service.title
            const secondaryName = locale === 'zh' ? service.title : service.label
            const description = localizedText(locale, service.descriptionZh, service.descriptionEn)
            return (
              <FadeIn key={service.id || service.title} delay={index * 0.08}>
                <button
                  type="button"
                  className="service-row service-row-button"
                  onClick={() => openContact({ source: `service:${service.id}`, preselectedService: service.label })}
                  aria-label={`${t('serviceInquireHint')} — ${primaryName}`}
                >
                  <span className="service-number font-mono">{String(index + 1).padStart(2, '0')}</span>
                  <div className="service-name">
                    <h3>{primaryName}</h3>
                    <p>{secondaryName}</p>
                  </div>
                  <div className="service-description">
                    <p>{description}</p>
                    <span className="eyebrow font-mono">{service.tags}</span>
                  </div>
                  <span className="service-arrow-wrap" aria-hidden="true">
                    <ArrowUpRight className="service-arrow" size={30} strokeWidth={1.1} />
                  </span>
                </button>
              </FadeIn>
            )
          })}
        </div>
      </div>
    </section>
  )
}
