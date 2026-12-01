import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'
import { AssetImage } from '../components/AssetImage'
import { marqueeImages } from '../data'
import { useI18n } from '../i18n'
import { useSite } from '../siteContext'

function MarqueeTile({
  src,
  index,
  reducedMotion,
  soonLabel,
  tileLabel,
}: {
  src: string
  index: number
  reducedMotion: boolean
  soonLabel: string
  tileLabel: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '200px' })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="marquee-tile h-[270px] w-[420px] shrink-0 overflow-hidden rounded-2xl">
      {visible && !reducedMotion && !src.includes('hero-celestia') ? (
        <AssetImage src={src} alt="" width={420} height={270} decoding="async" className="h-full w-full object-cover" />
      ) : (
        <div className="asset-fallback h-full w-full">
          <span>{src.includes('hero-celestia') ? soonLabel : `${tileLabel} ${String(index + 1).padStart(2, '0')}`}</span>
        </div>
      )}
    </div>
  )
}

export function Marquee() {
  const { t } = useI18n()
  const { branding, projects } = useSite()
  const ref = useRef<HTMLElement>(null)
  const scroll = useMotionValue(0)
  const reducedMotion = useReducedMotion()
  const firstX = useTransform(scroll, [0, 1800], [-900, 0], { clamp: false })
  const secondX = useTransform(scroll, [0, 1800], [-150, -1050], { clamp: false })

  const items = useMemo(() => {
    if (branding.marqueeMode === 'hidden') return []
    if (branding.marqueeMode === 'works') {
      const stills = projects
        .filter(p => !p.placeholder)
        .flatMap(p => p.images.map(img => img.src))
        .filter(Boolean)
      const unique = Array.from(new Set(stills))
      if (!unique.length) return []
      // Repeat lightly so two rows scroll smoothly without downloading external GIFs
      const filled: string[] = []
      while (filled.length < 16) filled.push(...unique)
      return filled.slice(0, 16)
    }
    return marqueeImages
  }, [branding.marqueeMode, projects])

  useEffect(() => {
    if (reducedMotion || branding.marqueeMode === 'hidden') return
    let frame = 0
    const update = () => {
      frame = 0
      if (ref.current) scroll.set(window.innerHeight - ref.current.getBoundingClientRect().top)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [scroll, reducedMotion, branding.marqueeMode])

  if (branding.marqueeMode === 'hidden' || items.length === 0) return null

  const splitAt = Math.ceil(items.length / 2)

  return (
    <section id="marquee" ref={ref} className="marquee overflow-hidden" aria-label={t('marqueeAria')}>
      <div className="marquee-label eyebrow">
        <span>{t('marqueeLeft')}</span>
        <span>{t('marqueeRight')}</span>
      </div>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <motion.div className="flex w-max gap-3" style={{ x: reducedMotion ? -500 : firstX }}>
          {items.slice(0, splitAt).map((src, index) => (
            <MarqueeTile
              key={`r1-${index}-${src}`}
              src={src}
              index={index}
              reducedMotion={!!reducedMotion}
              soonLabel={t('marqueeSoon')}
              tileLabel={t('marqueeTile')}
            />
          ))}
        </motion.div>
        <motion.div className="flex w-max gap-3" style={{ x: reducedMotion ? -150 : secondX }}>
          {items.slice(splitAt).map((src, index) => (
            <MarqueeTile
              key={`r2-${index}-${src}`}
              src={src}
              index={index + splitAt}
              reducedMotion={!!reducedMotion}
              soonLabel={t('marqueeSoon')}
              tileLabel={t('marqueeTile')}
            />
          ))}
        </motion.div>
      </div>
    </section>
  )
}
