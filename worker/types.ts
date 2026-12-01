export interface OptionalSecretsAndBindings {
  ADMIN_PASSWORD?: string
  ADMIN_PASSWORD_HASH?: string
  RESEND_API_KEY?: string
  RESEND_FROM_EMAIL?: string
  NOTIFY_WEBHOOK_URL?: string
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
  MEDIA?: R2Bucket
}

export type WorkerEnv = Env & OptionalSecretsAndBindings

export interface ProjectImageItem {
  src: string
  alt: string
  alt_en?: string
  position?: string
  caption?: string
  caption_en?: string
}

export interface ProjectDto {
  id: string
  sortOrder: number
  status: 'published' | 'draft'
  placeholder: boolean
  titleZh: string
  titleEn: string
  english: string
  categoryZh: string
  categoryEn: string
  descriptionZh: string
  descriptionEn: string
  filmUrl: string
  images: ProjectImageItem[]
  createdAt?: string
  updatedAt?: string
}

export interface BrandingSettings {
  email: string
  wechatId: string
  wechatQrUrl: string
  companyPdfUrl: string
  companyPdfLabelZh: string
  companyPdfLabelEn: string
  heroPortraitUrl: string
  heroPortraitIsPlaceholder: boolean
  ogImageUrl: string
  marqueeMode: 'reference' | 'works' | 'hidden'
  aboutDecoVisible: boolean
  companyLegalZh: string
  companyLegalEn: string
  notifyEmailTo: string
  notifyWebhookUrl: string
}

export interface PublicBrandingSettings extends Omit<BrandingSettings, 'notifyWebhookUrl' | 'notifyEmailTo'> {}

export interface ServiceItem {
  id: string
  title: string
  label: string
  descriptionZh: string
  descriptionEn: string
  tags: string
}

export interface InquiryRecord {
  id: string
  name: string
  company: string
  contactChannel: 'wechat' | 'email' | 'phone'
  contactValue: string
  projectTypes: string[]
  timeline: string
  budget: string
  message: string
  locale: 'zh' | 'en'
  sourceWorkId: string
  status: 'new' | 'contacted' | 'archived'
  notes: string
  notifyStatus: string
  createdAt: string
  updatedAt: string
}

export const DEFAULT_BRANDING: BrandingSettings = {
  email: 'Jp404685320@gmail.com',
  wechatId: 'windwingslab',
  wechatQrUrl: '',
  companyPdfUrl: '',
  companyPdfLabelZh: '下载风翮公司简介与作品集（PDF）',
  companyPdfLabelEn: 'Download windwings Studio Deck (PDF)',
  heroPortraitUrl: 'assets/Rectangle_40443.81459862.png',
  heroPortraitIsPlaceholder: true,
  ogImageUrl: 'works/en-opening/cover.jpg',
  marqueeMode: 'reference',
  aboutDecoVisible: true,
  companyLegalZh: '北京风翮文化传媒有限公司 · 北京',
  companyLegalEn: 'Beijing Windwings Cultural Media Co., Ltd. · Beijing',
  notifyEmailTo: 'Jp404685320@gmail.com',
  notifyWebhookUrl: '',
}

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: 'live-visuals',
    title: 'Live Visuals',
    label: '现场视觉',
    descriptionZh: '从舞台概念到屏幕语言，为演唱会与现场演出创造有记忆点的视觉体验。',
    descriptionEn: 'From stage concepts to screen language, crafting memorable visual experiences for concerts and live performances.',
    tags: 'ART DIRECTION / CONCERT VISUALS',
  },
  {
    id: 'stage-vj',
    title: 'Stage VJ',
    label: '舞台 VJ',
    descriptionZh: '跟随音乐的节奏、情绪与表演，让动态画面和舞台上的每一刻共同发生。',
    descriptionEn: 'Moving with the rhythm, emotion, and performance so dynamic visuals unfold together with every moment on stage.',
    tags: 'MUSIC-DRIVEN / VISUAL LOOPS',
  },
  {
    id: 'motion-opening',
    title: 'Motion & Opening Films',
    label: '动态设计与开场影像',
    descriptionZh: '用三维、动态图形与叙事设计铺陈气氛，让开场的第一束光成为观众的第一段记忆。',
    descriptionEn: 'Setting the atmosphere through 3D, motion graphics, and visual storytelling so the opening beam becomes the audience\'s first memory.',
    tags: '3D MOTION / OPENING SEQUENCES',
  },
  {
    id: 'branding',
    title: 'Branding',
    label: '品牌视觉',
    descriptionZh: '将品牌个性转化为鲜明的视觉语言，从主视觉到动态识别，让每一次出现都保持辨识度。',
    descriptionEn: 'Translating brand character into a distinct visual language—from key visuals to motion identity—built to stay recognizable.',
    tags: 'VISUAL IDENTITY / KEY VISUALS',
  },
  {
    id: 'commercial-films',
    title: 'Commercial Films',
    label: '商业影像',
    descriptionZh: '为品牌宣传、产品发布与游戏内容制作创意影像，让想法成为可感知、可传播的画面。',
    descriptionEn: 'Producing creative films for brand campaigns, product launches, and game titles—turning ideas into shareable visual stories.',
    tags: 'BRAND FILMS / CAMPAIGNS',
  },
]

export function sanitizePublicBranding(settings: BrandingSettings): PublicBrandingSettings {
  const { notifyWebhookUrl: _w, notifyEmailTo: _e, ...pub } = settings
  return pub
}
