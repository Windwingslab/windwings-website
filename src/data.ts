import references from './reference-assets.json'
import projectsFile from '../content/projects.json'

export const email = 'Jp404685320@gmail.com'
export const wechatId = 'windwingslab'

export const assetUrl = (name: string) => {
  if (!name) return ''
  if (/^https?:\/\//i.test(name) || name.startsWith('data:') || name.startsWith('/media/')) {
    return name
  }
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${name.replace(/^\/+/, '')}`
}

const referenceUrl = (entry: (typeof references)[number]) => (entry.local ? assetUrl(entry.file) : entry.url)
export const marqueeImages = references.filter(entry => entry.url.endsWith('.gif')).map(referenceUrl)
export const decorations = references
  .filter(entry => entry.url.endsWith('.png') && !entry.url.includes('Rectangle'))
  .map(referenceUrl)
export const portrait = referenceUrl(references.find(entry => entry.url.includes('Rectangle'))!)

export interface ServiceItem {
  id: string
  title: string
  label: string
  descriptionZh: string
  descriptionEn: string
  tags: string
}

export const defaultServices: ServiceItem[] = [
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
    descriptionEn: "Setting the atmosphere through 3D, motion graphics, and visual storytelling so the opening beam becomes the audience's first memory.",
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

// Backwards-compatible alias for legacy imports
export const services = defaultServices.map(s => ({ ...s, description: s.descriptionZh }))

export interface PublicBranding {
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
}

export const defaultBranding: PublicBranding = {
  email,
  wechatId,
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
}

export interface ProjectImage {
  src: string
  alt: string
  alt_en?: string
  position?: string
  caption?: string
  caption_en?: string
}

export interface Project {
  id: string
  title: string
  titleEn?: string
  english: string
  category: string
  categoryEn?: string
  description: string
  descriptionEn?: string
  images: [ProjectImage, ProjectImage, ProjectImage]
  film?: string
  placeholder?: boolean
  status?: 'published' | 'draft'
  sortOrder?: number
}

export interface ProjectRecord {
  id: string
  title: string
  titleEn?: string
  english: string
  category: string
  categoryEn?: string
  description: string
  descriptionEn?: string
  images: ProjectImage[]
  film?: string
  placeholder?: boolean
}

export interface ApiProjectDto {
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
  images: ProjectImage[]
}

export interface ProjectsFile {
  projects: ProjectRecord[]
}

export function resolveMedia(path?: string) {
  if (!path) return undefined
  if (/^https?:\/\//i.test(path) || path.startsWith('data:') || path.startsWith('/media/')) return path
  return assetUrl(path)
}

export function hydrateProject(record: ProjectRecord): Project {
  const images = (record.images ?? []).slice(0, 3).map(image => ({
    ...image,
    src: resolveMedia(image.src) || assetUrl('favicon.svg'),
  }))
  while (images.length < 3) {
    images.push({
      src: images[0]?.src ?? assetUrl('favicon.svg'),
      alt: record.title,
    })
  }
  return {
    id: record.id,
    title: record.title,
    titleEn: record.titleEn,
    english: record.english,
    category: record.category,
    categoryEn: record.categoryEn,
    description: record.description,
    descriptionEn: record.descriptionEn,
    placeholder: record.placeholder,
    film: resolveMedia(record.film),
    images: images as [ProjectImage, ProjectImage, ProjectImage],
  }
}

export function hydrateApiProject(dto: ApiProjectDto): Project {
  return hydrateProject({
    id: dto.id,
    title: dto.titleZh,
    titleEn: dto.titleEn,
    english: dto.english,
    category: dto.categoryZh,
    categoryEn: dto.categoryEn,
    description: dto.descriptionZh,
    descriptionEn: dto.descriptionEn,
    placeholder: dto.placeholder,
    film: dto.filmUrl || undefined,
    images: dto.images,
  })
}

export function localizedText(locale: 'en' | 'zh', zh: string, en?: string) {
  if (locale === 'en' && en && en.trim()) return en
  return zh
}

export const projectsContent = projectsFile as ProjectsFile
export const projects: Project[] = projectsContent.projects.map(hydrateProject)
