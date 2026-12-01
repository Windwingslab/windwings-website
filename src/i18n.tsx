import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Locale = 'en' | 'zh'

const STORAGE_KEY = 'windwings-locale'

const messages = {
  en: {
    skipToContent: 'Skip to main content',
    brandAria: 'windwings home',
    brandSub: '风翮设计实验室',
    navAbout: 'About',
    navServices: 'Services',
    navProjects: 'Projects',
    navContact: 'Contact',
    navAria: 'Main navigation',
    openForCollabs: 'OPEN FOR COLLABS',
    langSwitchAria: 'Switch language',
    langEn: 'EN',
    langZh: '中文',
    heroAria: "Hi, we're windwings",
    heroLine1: "Hi, we're",
    heroLine2: 'windwings',
    heroEyebrow: 'INDEPENDENT VISUAL STUDIO',
    heroDescription: 'a visual studio crafting live stages, films, and brand moments',
    contactCta: "Let's talk",
    portraitAlt: 'windwings studio visual',
    portraitCaption: 'STUDIO PORTRAIT / COMING SOON',
    scrollExplore: 'SCROLL TO EXPLORE',
    heroCoordinate: 'CREATIVE ENERGY.\nMEMORABLE VISUALS.',
    marqueeAria: 'Motion inspiration',
    marqueeLeft: 'IN MOTION, ALWAYS.',
    marqueeRight: 'VISUAL INSPIRATION / SELECTED FRAMES',
    marqueeSoon: 'PREVIEW COMING SOON',
    marqueeTile: 'VISUAL EXPLORATION',
    aboutEyebrow: 'A LITTLE ABOUT THE STUDIO',
    aboutHeading: 'About us',
    aboutBody:
      "We're windwings, a visual design studio bringing ideas to live stages. From concert VJ and opening films to brand visuals, we turn sound, stories, and creative energy into memorable visuals. Made to move you. Made to stay with you.",
    aboutChinese: '风翮设计实验室 · 从舞台到影像，让创意成为难忘的现场。',
    servicesEyebrow: 'WHAT WE CAN DO TOGETHER',
    servicesRange: '01 — 05',
    servicesHeading: 'Services',
    serviceInquireHint: 'Inquire',
    projectsEyebrow: 'SELECTED WORK / SELECTED MOMENTS',
    projectsYears: '2025 — 2026',
    projectsHeading: 'Project',
    projectsAside: 'Some things are better\nseen than explained.',
    liveProject: 'Live Project',
    liveProjectAria: 'Live Project —',
    contactEyebrow: 'HAVE SOMETHING IN MIND?',
    contactHeading1: "Let's make",
    contactHeading2: 'a scene.',
    contactTagline: '下一个现场，一起创造。',
    contactStudio: '风翮设计实验室 / windwings',
    wechat: 'WECHAT',
    copyWechat: 'Copy WeChat ID',
    copiedWechat: 'Copied',
    openQrCta: 'WeChat QR & Brief',
    copyright: '© {year} windwings',
    footerTag: 'VISUALS WITH A LIFE OF THEIR OWN.',
    backToTop: 'BACK TO TOP ↑',
    dialogClose: 'Close project',
    dialogVideoFallback: 'Your browser does not support video.',
    dialogOpenVideo: 'Open project video',
    dialogPlaceholder: 'Case placeholder · formal live stills and film pending',
    shareWorkLink: 'Copy Case Link',
    shareWorkCopied: 'Link Copied',
    // Contact Drawer & Form
    drawerEyebrow: 'START A CONVERSATION',
    drawerTitle: 'Collaborate with windwings',
    drawerSubtitle: 'Copy our WeChat for instant chat, or leave a quick brief—we reply within 24 hours.',
    drawerClose: 'Close contact panel',
    drawerDirectTitle: 'Direct Channels',
    drawerQrHint: 'Scan or long-press in WeChat',
    drawerQrPending: 'WeChat ID ready to copy · QR code uploadable in Admin',
    drawerCopyEmail: 'Copy Email',
    drawerEmailCopied: 'Email Copied',
    drawerFormTitle: 'Project Brief',
    formName: 'Your Name',
    formNamePlaceholder: 'Name or how we should address you',
    formCompany: 'Company / Artist Team (Optional)',
    formCompanyPlaceholder: 'Brand, agency, or production team',
    formChannel: 'Preferred Contact',
    channelWechat: 'WeChat',
    channelEmail: 'Email',
    channelPhone: 'Phone',
    formContactValue: 'Contact Handle / Address',
    formContactPlaceholderWechat: 'Your WeChat ID',
    formContactPlaceholderEmail: 'name@company.com',
    formContactPlaceholderPhone: 'Phone number',
    formProjectTypes: 'Scope of Work',
    formTimeline: 'Target Schedule (Optional)',
    formTimelinePlaceholder: 'e.g. Q2 2026 concert tour / 4 weeks',
    formMessage: 'Project Notes',
    formMessagePlaceholder: 'Share your stage, film, or brand goals so we can prepare relevant references.',
    formSubmit: 'Send Inquiry',
    formSubmitting: 'Sending…',
    formPrivacy: 'Used solely to respond to your inquiry. Kept strictly confidential by windwings.',
    formSuccessTitle: 'Inquiry Received',
    formSuccessBody: 'Thank you. Your brief is saved and we will reach out shortly. For urgent schedules, feel free to copy our WeChat directly.',
    formSendAnother: 'Send another brief',
  },
  zh: {
    skipToContent: '跳至主要内容',
    brandAria: '风翮首页',
    brandSub: '风翮设计实验室',
    navAbout: '关于',
    navServices: '服务',
    navProjects: '作品',
    navContact: '联系',
    navAria: '主导航',
    openForCollabs: '开放合作',
    langSwitchAria: '切换语言',
    langEn: 'EN',
    langZh: '中文',
    heroAria: '你好，我们是风翮',
    heroLine1: '你好，我们是',
    heroLine2: '风翮',
    heroEyebrow: '独立视觉工作室',
    heroDescription: '为现场舞台、影像与品牌时刻打造视觉体验',
    contactCta: '聊聊合作',
    portraitAlt: '风翮工作室视觉形象',
    portraitCaption: '工作室人像 / 即将更新',
    scrollExplore: '向下探索',
    heroCoordinate: '创意能量。\n难忘视觉。',
    marqueeAria: '动态视觉参考',
    marqueeLeft: '始终在动。',
    marqueeRight: '视觉灵感 / 精选画面',
    marqueeSoon: '预览即将上线',
    marqueeTile: '视觉探索',
    aboutEyebrow: '关于工作室',
    aboutHeading: '关于我们',
    aboutBody:
      '我们是风翮，一家把想法带到现场舞台的视觉设计工作室。从演唱会 VJ、开场影像到品牌视觉，我们把声音、故事与创意能量，变成让人记住的画面。为了打动你，也为了留在你心里。',
    aboutChinese: '风翮设计实验室 · 从舞台到影像，让创意成为难忘的现场。',
    servicesEyebrow: '我们可以一起做的事',
    servicesRange: '01 — 05',
    servicesHeading: '服务',
    serviceInquireHint: '咨询此项',
    projectsEyebrow: '精选作品 / 精选瞬间',
    projectsYears: '2025 — 2026',
    projectsHeading: '作品',
    projectsAside: '有些事情，\n看一眼比解释更清楚。',
    liveProject: '查看作品',
    liveProjectAria: '查看作品 —',
    contactEyebrow: '有想法了吗？',
    contactHeading1: '一起做一场',
    contactHeading2: '难忘现场。',
    contactTagline: '下一个现场，一起创造。',
    contactStudio: '风翮设计实验室 / windwings',
    wechat: '微信',
    copyWechat: '复制微信号',
    copiedWechat: '已复制微信号',
    openQrCta: '扫码 / 提需求',
    copyright: '© {year} 风翮 / windwings',
    footerTag: '有生命力的视觉。',
    backToTop: '回到顶部 ↑',
    dialogClose: '关闭项目',
    dialogVideoFallback: '您的浏览器不支持视频。',
    dialogOpenVideo: '打开作品视频',
    dialogPlaceholder: '案例占位 · 正式现场图片与影片待补充',
    shareWorkLink: '复制本作品链接',
    shareWorkCopied: '已复制作品链接',
    // Contact Drawer & Form
    drawerEyebrow: '商务合作 / START A CONVERSATION',
    drawerTitle: '和风翮聊聊下一个现场',
    drawerSubtitle: '可以直接复制微信号 / 长按扫码沟通，或花 30 秒提交项目简述，我们会在 24 小时内回复。',
    drawerClose: '关闭合作窗口',
    drawerDirectTitle: '直联方式',
    drawerQrHint: '微信内长按识别二维码，直接添加',
    drawerQrPending: '可先一键复制微信号添加（二维码支持在后台随时上传）',
    drawerCopyEmail: '复制邮箱',
    drawerEmailCopied: '已复制邮箱',
    drawerFormTitle: '提交合作需求',
    formName: '您的称呼',
    formNamePlaceholder: '怎么称呼您',
    formCompany: '公司 / 艺人团队（选填）',
    formCompanyPlaceholder: '品牌方、演艺公司或制作团队',
    formChannel: '首选联系方式',
    channelWechat: '微信',
    channelEmail: '邮箱',
    channelPhone: '手机',
    formContactValue: '联系账号 / 号码',
    formContactPlaceholderWechat: '请填写您的微信号',
    formContactPlaceholderEmail: 'name@company.com',
    formContactPlaceholderPhone: '请填写您的手机号',
    formProjectTypes: '项目类型（可多选）',
    formTimeline: '预计档期 / 演出时间（选填）',
    formTimelinePlaceholder: '例如：2026 Q2 巡演 / 下月底交付',
    formMessage: '项目需求简述',
    formMessagePlaceholder: '简单聊聊演出规模、影像方向或参考调性，方便我们提前准备针对性案例。',
    formSubmit: '提交合作需求',
    formSubmitting: '正在提交…',
    formPrivacy: '信息仅用于本次合作沟通，风翮承诺严格保密，绝不外泄。',
    formSuccessTitle: '已收到您的合作需求',
    formSuccessBody: '感谢联系！您的需求已妥善记录，我们会尽快与您对接。如档期较紧，也可以直接复制微信号联系我们。',
    formSendAnother: '继续提交新需求',
  },
} as const

export type MessageKey = keyof typeof messages.en

type I18nContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'zh'
  try {
    const params = new URLSearchParams(window.location.search)
    const queryLang = params.get('lang')?.toLowerCase()
    if (queryLang === 'zh' || queryLang === 'en') {
      localStorage.setItem(STORAGE_KEY, queryLang)
      return queryLang
    }
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'zh' || stored === 'en') return stored
    const navLang = (navigator.language || '').toLowerCase()
    if (navLang.startsWith('zh')) return 'zh'
    if (navLang) return 'en'
  } catch {
    /* ignore */
  }
  return 'zh'
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readInitialLocale())

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
      const url = new URL(window.location.href)
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', next)
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
      }
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
    document.title = locale === 'zh' ? '风翮 — windwings' : 'windwings — 风翮'
  }, [locale])

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => {
      let value: string = messages[locale][key] ?? messages.en[key]
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          value = value.replace(`{${k}}`, String(v))
        }
      }
      return value
    },
    [locale],
  )

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within LocaleProvider')
  return ctx
}
