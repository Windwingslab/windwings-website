import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Film,
  FolderKanban,
  Inbox,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { defaultBranding, defaultServices, resolveMedia, type ProjectImage } from '../data'
import { copyTextToClipboard } from '../siteContext'
import {
  adminRequest,
  uploadMediaChunked,
  type AdminAnalytics,
  type AdminBranding,
  type AdminInquiry,
  type AdminSession,
  type ApiProjectDto,
  type ServiceItem,
} from './api'

type TabKey = 'overview' | 'projects' | 'settings' | 'inquiries'

function emptyProject(id = ''): ApiProjectDto {
  return {
    id,
    sortOrder: 0,
    status: 'published',
    placeholder: false,
    titleZh: '',
    titleEn: '',
    english: '',
    categoryZh: '现场视觉 / 舞台 VJ',
    categoryEn: 'Live Visual / Stage VJ',
    descriptionZh: '',
    descriptionEn: '',
    filmUrl: '',
    images: [
      { src: '', alt: '', alt_en: '', position: 'center', caption: '', caption_en: '' },
      { src: '', alt: '', alt_en: '', position: 'center', caption: '', caption_en: '' },
      { src: '', alt: '', alt_en: '', position: 'center', caption: '', caption_en: '' },
    ],
  }
}

function normalizeDraft(project?: ApiProjectDto): ApiProjectDto {
  if (!project) return emptyProject()
  const copy = structuredClone(project)
  while (copy.images.length < 3) {
    copy.images.push({ src: '', alt: '', alt_en: '', position: 'center', caption: '', caption_en: '' })
  }
  return copy
}

function fileExt(file: File, fallback: string): string {
  const raw = file.name.split('.').pop()?.toLowerCase() || ''
  if (['jpg', 'jpeg', 'png', 'webp', 'mp4', 'pdf'].includes(raw)) return raw === 'jpeg' ? 'jpg' : raw
  if (file.type === 'image/png') return 'png'
  if (file.type === 'image/webp') return 'webp'
  if (file.type === 'video/mp4') return 'mp4'
  if (file.type === 'application/pdf') return 'pdf'
  return fallback
}

export default function AdminApp() {
  const [session, setSession] = useState<AdminSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [tab, setTab] = useState<TabKey>('overview')

  // Auth form
  const [username, setUsername] = useState('windwings')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Data state
  const [projects, setProjects] = useState<ApiProjectDto[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [isNewProject, setIsNewProject] = useState(false)
  const [draft, setDraft] = useState<ApiProjectDto>(emptyProject)
  const [branding, setBranding] = useState<AdminBranding>({
    ...defaultBranding,
    notifyEmailTo: defaultBranding.email,
    notifyWebhookUrl: '',
  })
  const [services, setServices] = useState<ServiceItem[]>(defaultServices)
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([])
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'new' | 'contacted' | 'archived'>('all')
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null)
  const [analyticsDays, setAnalyticsDays] = useState(30)

  // Upload progress
  const [uploadState, setUploadState] = useState<{ label: string; percent: number } | null>(null)

  // Password change form
  const [curPwd, setCurPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')

  const notify = useCallback((msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg)
      setStatusMsg('')
    } else {
      setStatusMsg(msg)
      setErrorMsg('')
    }
  }, [])

  const loadAll = useCallback(
    async (days = analyticsDays) => {
      const [sess, projRes, setRes, inqRes, anaRes] = await Promise.all([
        adminRequest<AdminSession>('/api/admin/session'),
        adminRequest<{ projects: ApiProjectDto[] }>('/api/admin/projects'),
        adminRequest<{ branding: AdminBranding; services: ServiceItem[] }>('/api/admin/settings'),
        adminRequest<{ inquiries: AdminInquiry[] }>('/api/admin/inquiries'),
        adminRequest<AdminAnalytics>(`/api/admin/analytics?days=${days}`),
      ])
      setSession(sess)
      setProjects(projRes.projects)
      setBranding(setRes.branding)
      setServices(setRes.services)
      setInquiries(inqRes.inquiries)
      setAnalytics(anaRes)

      if (projRes.projects.length > 0 && !selectedId && !isNewProject) {
        setSelectedId(projRes.projects[0].id)
        setDraft(normalizeDraft(projRes.projects[0]))
      }
    },
    [analyticsDays, isNewProject, selectedId],
  )

  useEffect(() => {
    let active = true
    adminRequest<AdminSession>('/api/admin/session')
      .then(async sess => {
        if (!active) return
        setSession(sess)
        if (sess.authenticated) {
          await loadAll(30)
        }
      })
      .catch(err => {
        if (active) notify(err instanceof Error ? err.message : String(err), true)
      })
      .finally(() => {
        if (active) setCheckingSession(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleLogin(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    notify('正在登录风翮后台…')
    try {
      await adminRequest('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      setPassword('')
      await loadAll(analyticsDays)
      notify('已登录风翮独立官网后台。所有更改实时生效，无需手动推 Git。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    try {
      await adminRequest('/api/admin/logout', { method: 'POST' })
      setSession(prev => (prev ? { ...prev, authenticated: false, username: '' } : null))
      setProjects([])
      setInquiries([])
      setAnalytics(null)
      notify('已安全退出。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  async function handleRefresh() {
    setBusy(true)
    try {
      await loadAll(analyticsDays)
      notify('数据已刷新。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  // ==================== PROJECTS ACTIONS ====================
  function selectProject(p: ApiProjectDto) {
    setIsNewProject(false)
    setSelectedId(p.id)
    setDraft(normalizeDraft(p))
    setErrorMsg('')
  }

  function startCreateProject() {
    setIsNewProject(true)
    setSelectedId('')
    setDraft(emptyProject(`work-${Date.now().toString(36).slice(-4)}`))
    notify('填写新作品信息并上传素材，保存后立即同步到官网。')
  }

  function updateDraftField<K extends keyof ApiProjectDto>(key: K, value: ApiProjectDto[K]) {
    setDraft(prev => ({ ...prev, [key]: value }))
  }

  function updateDraftImage(idx: number, key: keyof ProjectImage, value: string) {
    setDraft(prev => ({
      ...prev,
      images: prev.images.map((img, i) => (i === idx ? { ...img, [key]: value } : img)),
    }))
  }

  async function handleUploadForProject(file: File, slot: 'img0' | 'img1' | 'img2' | 'film') {
    const id = draft.id.trim().toLowerCase()
    if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
      notify('请先填写合法的英文作品 id（小写字母/数字/连字符）再上传素材。', true)
      return
    }
    const ext = fileExt(file, slot === 'film' ? 'mp4' : 'jpg')
    const stamp = Date.now().toString(36)
    const filename =
      slot === 'film'
        ? `film-${stamp}.${ext}`
        : slot === 'img0'
          ? `live-cover-${stamp}.${ext}`
          : slot === 'img1'
            ? `cover-${stamp}.${ext}`
            : `detail-${stamp}.${ext}`
    const key = `works/${id}/${filename}`

    setBusy(true)
    try {
      const uploaded = await uploadMediaChunked(file, key, (percent, label) => {
        setUploadState({ percent, label: `${file.name} · ${label}` })
      })
      if (slot === 'film') {
        updateDraftField('filmUrl', uploaded.url)
      } else {
        const idx = slot === 'img0' ? 0 : slot === 'img1' ? 1 : 2
        updateDraftImage(idx, 'src', uploaded.url)
        // If uploading first image and remaining image slots are empty, gently mirror so saving works with 1 cover
        if (idx === 0) {
          setDraft(prev => ({
            ...prev,
            images: prev.images.map((img, i) => (i === 0 ? { ...img, src: uploaded.url } : img)),
          }))
        }
      }
      notify(`已上传 ${file.name}（${(uploaded.sizeBytes / 1024 / 1024).toFixed(2)} MB），别忘了点「保存作品」。`)
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setUploadState(null)
      setBusy(false)
    }
  }

  async function handleSaveProject(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    notify('正在保存作品…')
    try {
      const cleanImages = draft.images.filter(img => img.src.trim())
      const payload = { ...draft, images: cleanImages }
      if (isNewProject) {
        const res = await adminRequest<{ ok: boolean; project: ApiProjectDto }>('/api/admin/projects', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setProjects(prev => [...prev, res.project])
        setIsNewProject(false)
        setSelectedId(res.project.id)
        setDraft(normalizeDraft(res.project))
        notify(`已新增作品「${res.project.titleZh}」，官网已即时更新。`)
      } else {
        const res = await adminRequest<{ ok: boolean; project: ApiProjectDto }>(
          `/api/admin/projects/${encodeURIComponent(selectedId)}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          },
        )
        setProjects(prev => prev.map(p => (p.id === res.project.id ? res.project : p)))
        setDraft(normalizeDraft(res.project))
        notify(`已更新作品「${res.project.titleZh}」，官网已即时生效。`)
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteProject() {
    if (!selectedId || isNewProject) return
    if (!window.confirm(`确定删除作品「${draft.titleZh || selectedId}」吗？此操作无法撤销。`)) return
    setBusy(true)
    try {
      await adminRequest(`/api/admin/projects/${encodeURIComponent(selectedId)}`, { method: 'DELETE' })
      const remaining = projects.filter(p => p.id !== selectedId)
      setProjects(remaining)
      if (remaining[0]) {
        setSelectedId(remaining[0].id)
        setDraft(normalizeDraft(remaining[0]))
      } else {
        setSelectedId('')
        setDraft(emptyProject())
      }
      notify('作品已删除。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  async function handleMoveProject(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= projects.length || busy) return
    const next = [...projects]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    setProjects(next)
    setBusy(true)
    try {
      const res = await adminRequest<{ ok: boolean; projects: ApiProjectDto[] }>('/api/admin/projects/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: next.map(p => p.id) }),
      })
      setProjects(res.projects)
      notify('作品展示顺序已更新。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  // ==================== SETTINGS ACTIONS ====================
  async function handleUploadSiteAsset(file: File, target: 'hero' | 'qr' | 'pdf' | 'og') {
    const ext = fileExt(file, target === 'pdf' ? 'pdf' : 'jpg')
    const key = `site/${target}-${Date.now().toString(36)}.${ext}`
    setBusy(true)
    try {
      const uploaded = await uploadMediaChunked(file, key, (percent, label) => {
        setUploadState({ percent, label: `${file.name} · ${label}` })
      })
      setBranding(prev => {
        if (target === 'hero') return { ...prev, heroPortraitUrl: uploaded.url, heroPortraitIsPlaceholder: false }
        if (target === 'qr') return { ...prev, wechatQrUrl: uploaded.url }
        if (target === 'pdf') return { ...prev, companyPdfUrl: uploaded.url }
        return { ...prev, ogImageUrl: uploaded.url }
      })
      notify(`已上传 ${file.name}，请点下方「保存品牌与站点设置」使其生效。`)
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setUploadState(null)
      setBusy(false)
    }
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    notify('正在保存品牌与站点设置…')
    try {
      const res = await adminRequest<{ ok: boolean; branding: AdminBranding; services: ServiceItem[] }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ branding, services }),
      })
      setBranding(res.branding)
      setServices(res.services)
      notify('品牌素材与设置已保存并立即生效。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await adminRequest('/api/admin/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd }),
      })
      setCurPwd('')
      setNewPwd('')
      notify('管理员密码已更新（已使用 PBKDF2-SHA256 加密存储）。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  // ==================== INQUIRIES ACTIONS ====================
  async function handleUpdateInquiry(id: string, patch: { status?: AdminInquiry['status']; notes?: string }) {
    setBusy(true)
    try {
      await adminRequest(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      setInquiries(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)))
      notify('线索状态已更新。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteInquiry(id: string) {
    if (!window.confirm('确定删除这条线索吗？')) return
    setBusy(true)
    try {
      await adminRequest(`/api/admin/inquiries/${encodeURIComponent(id)}`, { method: 'DELETE' })
      setInquiries(prev => prev.filter(item => item.id !== id))
      notify('线索已删除。')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusy(false)
    }
  }

  // Go-Live Readiness Gate self-check computed live from real settings & projects
  const goLiveChecks = useMemo(() => {
    const publishedPlaceholders = projects.filter(p => p.status === 'published' && p.placeholder)
    return [
      {
        label: '清理 171MB 第三方参考 GIF（Marquee 切为自有作品或隐藏）',
        done: branding.marqueeMode !== 'reference',
        goTo: 'settings' as TabKey,
      },
      {
        label: '替换 Hero 临时 3D 肖像为风翮真实工作室视觉',
        done: !branding.heroPortraitIsPlaceholder && !branding.heroPortraitUrl.includes('Rectangle_40443'),
        goTo: 'settings' as TabKey,
      },
      {
        label: '关闭 About 模板装饰小图',
        done: !branding.aboutDecoVisible,
        goTo: 'settings' as TabKey,
      },
      {
        label: '处理占位案例（替换正式素材或先设为草稿隐藏）',
        done: publishedPlaceholders.length === 0,
        goTo: 'projects' as TabKey,
      },
      {
        label: '上传真实微信二维码（支持微信内长按识别添加）',
        done: Boolean(branding.wechatQrUrl),
        goTo: 'settings' as TabKey,
      },
      {
        label: '配置新询单实时提醒（邮件 Key 或飞书/企微 Webhook）',
        done: Boolean(session?.hasEmailKey || branding.notifyWebhookUrl || session?.hasWebhook),
        goTo: 'settings' as TabKey,
      },
    ]
  }, [branding, projects, session])

  const filteredInquiries = useMemo(() => {
    if (inquiryFilter === 'all') return inquiries
    return inquiries.filter(i => i.status === inquiryFilter)
  }, [inquiries, inquiryFilter])

  const newInquiryCount = useMemo(() => inquiries.filter(i => i.status === 'new').length, [inquiries])

  if (checkingSession) {
    return (
      <div className="admin-shell admin-center">
        <p className="eyebrow">正在连接风翮官网后台…</p>
      </div>
    )
  }

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div>
          <p className="eyebrow">WINDWINGS / 风翮公司官网 · 独立云端控制台</p>
          <h1>风翮官网管理后台</h1>
        </div>
        <div className="admin-header-actions">
          {session?.authenticated && (
            <span className="storage-pill">
              {session.storage === 'r2' ? 'R2 媒体存储' : 'D1 媒体存储'} · ≤{session.maxUploadMb}MB
            </span>
          )}
          <a href="/" target="_blank" rel="noreferrer" className="btn-ghost">
            <ExternalLink size={14} /> 打开官网
          </a>
          {session?.authenticated && (
            <>
              <button type="button" className="btn-ghost" onClick={handleRefresh} disabled={busy}>
                <RefreshCw size={14} /> 刷新
              </button>
              <button type="button" className="btn-ghost" onClick={handleLogout} disabled={busy}>
                <LogOut size={14} /> 退出 ({session.username})
              </button>
            </>
          )}
        </div>
      </header>

      {!session?.authenticated ? (
        <form className="admin-card admin-login-card" onSubmit={handleLogin}>
          <div className="login-head">
            <ShieldCheck size={22} className="accent-icon" />
            <div>
              <h2>管理员登录（免 GitHub PAT）</h2>
              <p>使用风翮专属账号密码登录。登录后修改作品、上传二维码/PDF 和查看客户询单均秒级生效。</p>
            </div>
          </div>
          <label>
            账号
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              required
              disabled={busy}
            />
          </label>
          <label>
            密码
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="输入风翮后台密码"
              required
              disabled={busy}
            />
          </label>
          <button type="submit" className="btn-primary" disabled={busy || !password}>
            {busy ? '验证中…' : '登录风翮后台'}
          </button>
        </form>
      ) : (
        <>
          <nav className="admin-tabs" aria-label="后台功能区">
            <button type="button" className={tab === 'overview' ? 'is-active' : ''} onClick={() => setTab('overview')}>
              <BarChart3 size={15} /> 概览与数据
            </button>
            <button type="button" className={tab === 'projects' ? 'is-active' : ''} onClick={() => setTab('projects')}>
              <FolderKanban size={15} /> 作品管理 ({projects.length})
            </button>
            <button type="button" className={tab === 'settings' ? 'is-active' : ''} onClick={() => setTab('settings')}>
              <Settings size={15} /> 品牌素材与设置
            </button>
            <button type="button" className={tab === 'inquiries' ? 'is-active' : ''} onClick={() => setTab('inquiries')}>
              <Inbox size={15} /> 合作线索
              {newInquiryCount > 0 && <span className="badge-count">{newInquiryCount}</span>}
            </button>
          </nav>

          {uploadState && (
            <div className="upload-progress-bar">
              <div className="upload-progress-meta">
                <span>{uploadState.label}</span>
                <span>{uploadState.percent}%</span>
              </div>
              <div className="upload-track">
                <div className="upload-fill" style={{ width: `${uploadState.percent}%` }} />
              </div>
            </div>
          )}

          {/* ==================== TAB 1: OVERVIEW & ANALYTICS ==================== */}
          {tab === 'overview' && (
            <div className="admin-stack">
              <section className="admin-card">
                <div className="card-head-row">
                  <div>
                    <h2>商务转化与访问数据</h2>
                    <p>零 Cookie 轻量统计，实时反映甲方看作品、复制微信号与提交合作的转化表现。</p>
                  </div>
                  <div className="seg-group">
                    {[7, 30, 90].map(d => (
                      <button
                        key={d}
                        type="button"
                        className={analyticsDays === d ? 'is-active' : ''}
                        onClick={async () => {
                          setAnalyticsDays(d)
                          const res = await adminRequest<AdminAnalytics>(`/api/admin/analytics?days=${d}`)
                          setAnalytics(res)
                        }}
                      >
                        近 {d} 天
                      </button>
                    ))}
                  </div>
                </div>

                <div className="kpi-grid">
                  <div className="kpi-box">
                    <span>官网访问</span>
                    <strong>{analytics?.totals.pageViews ?? 0}</strong>
                  </div>
                  <div className="kpi-box">
                    <span>作品查看</span>
                    <strong>{analytics?.totals.workOpens ?? 0}</strong>
                  </div>
                  <div className="kpi-box">
                    <span>影片播放</span>
                    <strong>{analytics?.totals.workPlays ?? 0}</strong>
                  </div>
                  <div className="kpi-box">
                    <span>复制微信号</span>
                    <strong>{analytics?.totals.wechatCopies ?? 0}</strong>
                  </div>
                  <div className="kpi-box">
                    <span>PDF 下载</span>
                    <strong>{analytics?.totals.pdfDownloads ?? 0}</strong>
                  </div>
                  <div className="kpi-box is-accent">
                    <span>合作询单（待联系）</span>
                    <strong>
                      {analytics?.totals.inquirySubmits ?? 0}
                      <small> / {analytics?.inquiries.new ?? 0} 待联系</small>
                    </strong>
                  </div>
                </div>

                <div className="overview-two-col">
                  <div className="sub-panel">
                    <h3>热门作品表现</h3>
                    {analytics?.topWorks.length ? (
                      <table className="mini-table">
                        <thead>
                          <tr>
                            <th>作品 ID</th>
                            <th>打开</th>
                            <th>播视频</th>
                            <th>复制链接</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.topWorks.map(w => (
                            <tr key={w.id}>
                              <td><code>{w.id}</code></td>
                              <td>{w.opens}</td>
                              <td>{w.plays}</td>
                              <td>{w.shares}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="muted-empty">暂无作品点击记录，去前台点开一个案例即可看到实时统计。</p>
                    )}
                  </div>

                  <div className="sub-panel">
                    <h3>语种与微信来源</h3>
                    {analytics?.localeBreakdown.length ? (
                      <table className="mini-table">
                        <thead>
                          <tr>
                            <th>语言</th>
                            <th>访问次数</th>
                            <th>微信内置打开</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.localeBreakdown.map(row => (
                            <tr key={row.locale}>
                              <td>{row.locale === 'zh' ? '中文 (zh)' : '英文 (en)'}</td>
                              <td>{row.views}</td>
                              <td>{row.wechat_views}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="muted-empty">暂无访问语种记录。</p>
                    )}
                  </div>
                </div>
              </section>

              <section className="admin-card">
                <div className="card-head-row">
                  <div>
                    <h2>发给甲方前的「清场检查单」</h2>
                    <p>
                      当前完成 {goLiveChecks.filter(c => c.done).length} / {goLiveChecks.length} 项。跑通预览后、正式外发客户前逐项点绿即可。
                    </p>
                  </div>
                </div>
                <ul className="checklist">
                  {goLiveChecks.map(item => (
                    <li key={item.label} className={item.done ? 'is-done' : ''}>
                      <span className="check-dot">{item.done ? <Check size={13} /> : '·'}</span>
                      <span>{item.label}</span>
                      {!item.done && (
                        <button type="button" className="btn-link" onClick={() => setTab(item.goTo)}>
                          去处理 →
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}

          {/* ==================== TAB 2: PROJECTS MANAGER ==================== */}
          {tab === 'projects' && (
            <div className="admin-layout">
              <aside className="admin-card admin-list">
                <div className="admin-list-head">
                  <h2>作品列表</h2>
                  <button type="button" className="btn-primary btn-sm" onClick={startCreateProject} disabled={busy}>
                    <Plus size={14} /> 新增
                  </button>
                </div>
                <ul>
                  {projects.map((p, idx) => (
                    <li key={p.id} className={`project-list-item ${!isNewProject && p.id === selectedId ? 'is-active' : ''}`}>
                      <button type="button" className="project-select-btn" onClick={() => selectProject(p)} disabled={busy}>
                        <div className="project-list-top">
                          <strong>{p.titleZh}</strong>
                          <span className={`pill ${p.status === 'draft' ? 'pill-draft' : p.placeholder ? 'pill-warn' : 'pill-live'}`}>
                            {p.status === 'draft' ? '草稿' : p.placeholder ? '占位' : '公开'}
                          </span>
                        </div>
                        <span className="project-id-sub">{p.id}</span>
                      </button>
                      <div className="reorder-btns">
                        <button
                          type="button"
                          title="上移"
                          disabled={busy || idx === 0}
                          onClick={() => handleMoveProject(idx, -1)}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          title="下移"
                          disabled={busy || idx === projects.length - 1}
                          onClick={() => handleMoveProject(idx, 1)}
                        >
                          <ArrowDown size={13} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </aside>

              <form className="admin-card admin-editor" onSubmit={handleSaveProject}>
                <div className="card-head-row">
                  <h2>{isNewProject ? '新增作品' : `编辑作品：${draft.titleZh || draft.id}`}</h2>
                  {!isNewProject && selectedId && (
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={async () => {
                          const shareUrl = `${window.location.origin}/?work=${encodeURIComponent(selectedId)}&lang=zh`
                          await copyTextToClipboard(shareUrl)
                          notify(`已复制作品直达链接：${shareUrl}`)
                        }}
                      >
                        <Link2 size={13} /> 复制直达链接
                      </button>
                      <button type="button" className="btn-danger btn-sm" onClick={handleDeleteProject} disabled={busy}>
                        <Trash2 size={13} /> 删除
                      </button>
                    </div>
                  )}
                </div>

                <fieldset disabled={busy}>
                  <div className="admin-grid">
                    <label>
                      作品 ID（URL 标识）
                      <input
                        value={draft.id}
                        onChange={e => updateDraftField('id', e.target.value)}
                        readOnly={!isNewProject}
                        required
                        placeholder="例如 concert-2026"
                      />
                    </label>
                    <label>
                      可见状态
                      <select
                        value={draft.status}
                        onChange={e => updateDraftField('status', e.target.value === 'draft' ? 'draft' : 'published')}
                      >
                        <option value="published">公开展示（published）</option>
                        <option value="draft">草稿隐藏（draft — 前台不可见）</option>
                      </select>
                    </label>
                  </div>

                  <label className="admin-check">
                    <input
                      type="checkbox"
                      checked={draft.placeholder}
                      onChange={e => updateDraftField('placeholder', e.target.checked)}
                    />
                    <span>标记为「占位案例」（详情弹窗显示素材待补充提示）</span>
                  </label>

                  <h3>中英双语文案（英文留空时自动回退中文）</h3>
                  <div className="admin-grid">
                    <label>
                      中文标题 *
                      <input value={draft.titleZh} onChange={e => updateDraftField('titleZh', e.target.value)} required />
                    </label>
                    <label>
                      英文标题（选填）
                      <input value={draft.titleEn} onChange={e => updateDraftField('titleEn', e.target.value)} placeholder="English title" />
                    </label>
                    <label>
                      英文展示眉标 *
                      <input value={draft.english} onChange={e => updateDraftField('english', e.target.value)} required placeholder="INTO THE LIGHT" />
                    </label>
                    <label>
                      中文分类 *
                      <input value={draft.categoryZh} onChange={e => updateDraftField('categoryZh', e.target.value)} required />
                    </label>
                    <label>
                      英文分类（选填）
                      <input value={draft.categoryEn} onChange={e => updateDraftField('categoryEn', e.target.value)} placeholder="Live Visual / Stage VJ" />
                    </label>
                  </div>

                  <div className="admin-grid">
                    <label>
                      中文简介 *
                      <textarea rows={4} value={draft.descriptionZh} onChange={e => updateDraftField('descriptionZh', e.target.value)} required />
                    </label>
                    <label>
                      英文简介（选填）
                      <textarea rows={4} value={draft.descriptionEn} onChange={e => updateDraftField('descriptionEn', e.target.value)} placeholder="English description (optional)" />
                    </label>
                  </div>

                  <h3>三张画面与直传（JPG / PNG / WebP）</h3>
                  <div className="media-slot-list">
                    {draft.images.slice(0, 3).map((img, idx) => {
                      const preview = resolveMedia(img.src)
                      const slotName = idx === 0 ? 'img0' : idx === 1 ? 'img1' : 'img2'
                      return (
                        <div className="media-slot-card" key={idx}>
                          <div className="media-thumb">
                            {preview ? <img src={preview} alt={img.alt || `图 ${idx + 1}`} /> : <span>图 {idx + 1}</span>}
                          </div>
                          <div className="media-slot-fields">
                            <div className="media-slot-bar">
                              <strong>{idx === 0 ? '图 1 · 主视觉 / 现场大图' : idx === 1 ? '图 2 · 封面 / 影片 Poster' : '图 3 · 影片静帧 / 细节'}</strong>
                              <label className="upload-chip">
                                <Upload size={13} /> 上传图片
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={e => {
                                    const f = e.target.files?.[0]
                                    e.target.value = ''
                                    if (f) void handleUploadForProject(f, slotName)
                                  }}
                                />
                              </label>
                            </div>
                            <input
                              value={img.src}
                              onChange={e => updateDraftImage(idx, 'src', e.target.value)}
                              placeholder="图片路径（上传后自动填充）"
                            />
                            <div className="admin-grid">
                              <input
                                value={img.alt}
                                onChange={e => updateDraftImage(idx, 'alt', e.target.value)}
                                placeholder="中文画面描述 (alt)"
                              />
                              <input
                                value={img.position || ''}
                                onChange={e => updateDraftImage(idx, 'position', e.target.value)}
                                placeholder="焦点裁切（如 center / 28% center）"
                              />
                              <input
                                value={img.caption || ''}
                                onChange={e => updateDraftImage(idx, 'caption', e.target.value)}
                                placeholder="中文图注（选填）"
                              />
                              <input
                                value={img.caption_en || ''}
                                onChange={e => updateDraftImage(idx, 'caption_en', e.target.value)}
                                placeholder="英文图注（选填）"
                              />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <h3>作品影片（H.264 + AAC MP4，支持流式拖拽播放）</h3>
                  <div className="film-upload-row">
                    <input
                      value={draft.filmUrl}
                      onChange={e => updateDraftField('filmUrl', e.target.value)}
                      placeholder="影片路径（如 /media/works/.../film.mp4 或 works/.../film.mp4，留空则不显示视频）"
                    />
                    <label className="upload-chip">
                      <Film size={13} /> 上传 MP4
                      <input
                        type="file"
                        accept="video/mp4"
                        onChange={e => {
                          const f = e.target.files?.[0]
                          e.target.value = ''
                          if (f) void handleUploadForProject(f, 'film')
                        }}
                      />
                    </label>
                  </div>
                  {draft.filmUrl && (
                    <video className="admin-video-preview" controls playsInline preload="metadata" src={resolveMedia(draft.filmUrl)} />
                  )}

                  <div className="admin-actions">
                    <button type="submit" className="btn-primary" disabled={busy}>
                      {busy ? '保存中…' : '保存作品并即时生效'}
                    </button>
                  </div>
                </fieldset>
              </form>
            </div>
          )}

          {/* ==================== TAB 3: BRANDING & SETTINGS ==================== */}
          {tab === 'settings' && (
            <div className="admin-stack">
              <form className="admin-card" onSubmit={handleSaveSettings}>
                <h2>品牌素材、商务转化物料与清场开关</h2>
                <p>所有修改保存后秒级同步至风翮官网，无需改动代码或重新部署。</p>

                <fieldset disabled={busy}>
                  <h3>1. 商务直联物料（微信二维码 & 公司简介 PDF）</h3>
                  <div className="admin-grid">
                    <label>
                      对外联系邮箱
                      <input
                        value={branding.email}
                        onChange={e => setBranding(prev => ({ ...prev, email: e.target.value }))}
                        required
                      />
                    </label>
                    <label>
                      微信号（前台支持一键复制）
                      <input
                        value={branding.wechatId}
                        onChange={e => setBranding(prev => ({ ...prev, wechatId: e.target.value }))}
                        required
                      />
                    </label>
                  </div>

                  <div className="asset-upload-grid">
                    <div className="asset-upload-box">
                      <div className="media-slot-bar">
                        <strong>微信二维码图片</strong>
                        <label className="upload-chip">
                          <Upload size={13} /> 上传二维码
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={e => {
                              const f = e.target.files?.[0]
                              e.target.value = ''
                              if (f) void handleUploadSiteAsset(f, 'qr')
                            }}
                          />
                        </label>
                      </div>
                      {branding.wechatQrUrl && (
                        <img src={resolveMedia(branding.wechatQrUrl)} alt="微信二维码预览" className="asset-qr-preview" />
                      )}
                      <input
                        value={branding.wechatQrUrl}
                        onChange={e => setBranding(prev => ({ ...prev, wechatQrUrl: e.target.value }))}
                        placeholder="留空时前台仅显示微信号一键复制"
                      />
                    </div>

                    <div className="asset-upload-box">
                      <div className="media-slot-bar">
                        <strong>公司简介 / 作品集 PDF</strong>
                        <label className="upload-chip">
                          <Upload size={13} /> 上传 PDF
                          <input
                            type="file"
                            accept="application/pdf"
                            onChange={e => {
                              const f = e.target.files?.[0]
                              e.target.value = ''
                              if (f) void handleUploadSiteAsset(f, 'pdf')
                            }}
                          />
                        </label>
                      </div>
                      <input
                        value={branding.companyPdfUrl}
                        onChange={e => setBranding(prev => ({ ...prev, companyPdfUrl: e.target.value }))}
                        placeholder="留空时前台自动隐藏 PDF 入口，无坏链"
                      />
                      <input
                        value={branding.companyPdfLabelZh}
                        onChange={e => setBranding(prev => ({ ...prev, companyPdfLabelZh: e.target.value }))}
                        placeholder="中文按钮文案"
                      />
                      <input
                        value={branding.companyPdfLabelEn}
                        onChange={e => setBranding(prev => ({ ...prev, companyPdfLabelEn: e.target.value }))}
                        placeholder="英文按钮文案"
                      />
                    </div>
                  </div>

                  <h3>2. 首页视觉与发给甲方前「一键清场」开关</h3>
                  <div className="asset-upload-grid">
                    <div className="asset-upload-box">
                      <div className="media-slot-bar">
                        <strong>Hero 工作室肖像</strong>
                        <label className="upload-chip">
                          <Upload size={13} /> 上传真实肖像
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={e => {
                              const f = e.target.files?.[0]
                              e.target.value = ''
                              if (f) void handleUploadSiteAsset(f, 'hero')
                            }}
                          />
                        </label>
                      </div>
                      {branding.heroPortraitUrl && (
                        <img src={resolveMedia(branding.heroPortraitUrl)} alt="Hero 肖像预览" className="asset-hero-preview" />
                      )}
                      <input
                        value={branding.heroPortraitUrl}
                        onChange={e => setBranding(prev => ({ ...prev, heroPortraitUrl: e.target.value }))}
                      />
                      <label className="admin-check">
                        <input
                          type="checkbox"
                          checked={branding.heroPortraitIsPlaceholder}
                          onChange={e => setBranding(prev => ({ ...prev, heroPortraitIsPlaceholder: e.target.checked }))}
                        />
                        <span>显示「STUDIO PORTRAIT / COMING SOON」临时提示</span>
                      </label>
                    </div>

                    <div className="asset-upload-box">
                      <div className="media-slot-bar">
                        <strong>微信 / 社媒分享卡片封面（OG Image）</strong>
                        <label className="upload-chip">
                          <Upload size={13} /> 上传封面
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={e => {
                              const f = e.target.files?.[0]
                              e.target.value = ''
                              if (f) void handleUploadSiteAsset(f, 'og')
                            }}
                          />
                        </label>
                      </div>
                      {branding.ogImageUrl && (
                        <img src={resolveMedia(branding.ogImageUrl)} alt="OG 封面预览" className="asset-hero-preview" />
                      )}
                      <input
                        value={branding.ogImageUrl}
                        onChange={e => setBranding(prev => ({ ...prev, ogImageUrl: e.target.value }))}
                        placeholder="推荐 1200×630 横版作品图"
                      />
                    </div>
                  </div>

                  <div className="admin-grid">
                    <label>
                      Marquee 动态跑马灯模式
                      <select
                        value={branding.marqueeMode}
                        onChange={e =>
                          setBranding(prev => ({
                            ...prev,
                            marqueeMode: e.target.value as AdminBranding['marqueeMode'],
                          }))
                        }
                      >
                        <option value="reference">参考 GIF 跑马灯（当前预览版式参考）</option>
                        <option value="works">风翮自有作品静帧跑马灯（正式上线推荐，零第三方图）</option>
                        <option value="hidden">隐藏跑马灯（最克制极速）</option>
                      </select>
                    </label>
                    <label className="admin-check" style={{ alignSelf: 'end', paddingBottom: '10px' }}>
                      <input
                        type="checkbox"
                        checked={branding.aboutDecoVisible}
                        onChange={e => setBranding(prev => ({ ...prev, aboutDecoVisible: e.target.checked }))}
                      />
                      <span>显示 About 区域 4 张模板装饰小图（正式发甲方前建议取消勾选）</span>
                    </label>
                  </div>

                  <h3>3. 页脚公司主体与新询单通知</h3>
                  <div className="admin-grid">
                    <label>
                      页脚主体（中文）
                      <input
                        value={branding.companyLegalZh}
                        onChange={e => setBranding(prev => ({ ...prev, companyLegalZh: e.target.value }))}
                      />
                    </label>
                    <label>
                      页脚主体（英文）
                      <input
                        value={branding.companyLegalEn}
                        onChange={e => setBranding(prev => ({ ...prev, companyLegalEn: e.target.value }))}
                      />
                    </label>
                    <label>
                      线索邮件提醒收件箱
                      <input
                        value={branding.notifyEmailTo}
                        onChange={e => setBranding(prev => ({ ...prev, notifyEmailTo: e.target.value }))}
                      />
                    </label>
                    <label>
                      飞书 / 企业微信群机器人 Webhook（选填，立即可用）
                      <input
                        value={branding.notifyWebhookUrl}
                        onChange={e => setBranding(prev => ({ ...prev, notifyWebhookUrl: e.target.value }))}
                        placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
                      />
                    </label>
                  </div>

                  <div className="admin-actions">
                    <button type="submit" className="btn-primary" disabled={busy}>
                      {busy ? '保存中…' : '保存品牌与站点设置'}
                    </button>
                  </div>
                </fieldset>
              </form>

              <form className="admin-card" onSubmit={handleChangePassword}>
                <h2>修改后台管理员密码</h2>
                <p>支持随时更换登录密码，新密码经 PBKDF2-SHA256 加盐哈希后存入 D1。</p>
                <div className="admin-grid">
                  <label>
                    当前密码
                    <input type="password" value={curPwd} onChange={e => setCurPwd(e.target.value)} required />
                  </label>
                  <label>
                    新密码（至少 8 位）
                    <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} minLength={8} required />
                  </label>
                </div>
                <button type="submit" className="btn-ghost" disabled={busy}>
                  更新密码
                </button>
              </form>
            </div>
          )}

          {/* ==================== TAB 4: INQUIRIES CRM ==================== */}
          {tab === 'inquiries' && (
            <section className="admin-card">
              <div className="card-head-row">
                <div>
                  <h2>合作线索（{inquiries.length}）</h2>
                  <p>所有通过官网「聊聊合作」表单提交的甲方需求都会持久留存，绝不漏单。</p>
                </div>
                <div className="seg-group">
                  {(['all', 'new', 'contacted', 'archived'] as const).map(st => (
                    <button
                      key={st}
                      type="button"
                      className={inquiryFilter === st ? 'is-active' : ''}
                      onClick={() => setInquiryFilter(st)}
                    >
                      {st === 'all' ? '全部' : st === 'new' ? '待联系' : st === 'contacted' ? '跟进中' : '已归档'}
                    </button>
                  ))}
                </div>
              </div>

              {filteredInquiries.length === 0 ? (
                <p className="muted-empty">当前筛选条件下暂无合作线索。</p>
              ) : (
                <div className="inquiry-cards">
                  {filteredInquiries.map(item => (
                    <article key={item.id} className="inquiry-item">
                      <div className="inquiry-item-head">
                        <div>
                          <strong>
                            {item.name}
                            {item.company ? ` · ${item.company}` : ''}
                          </strong>
                          <span className="inquiry-meta">
                            {new Date(item.createdAt).toLocaleString('zh-CN')} · {item.locale.toUpperCase()}
                            {item.sourceWorkId ? ` · 来源作品: ${item.sourceWorkId}` : ''}
                            {' · '}通知: {item.notifyStatus}
                          </span>
                        </div>
                        <div className="inline-actions">
                          <select
                            aria-label="线索状态"
                            value={item.status}
                            onChange={e => handleUpdateInquiry(item.id, { status: e.target.value as AdminInquiry['status'] })}
                          >
                            <option value="new">待联系</option>
                            <option value="contacted">跟进中</option>
                            <option value="archived">已归档</option>
                          </select>
                          <button type="button" className="btn-danger btn-sm" onClick={() => handleDeleteInquiry(item.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="inquiry-contact-bar">
                        <span className="pill pill-live">{item.contactChannel.toUpperCase()}</span>
                        <code>{item.contactValue}</code>
                        <button
                          type="button"
                          className="btn-link"
                          onClick={async () => {
                            await copyTextToClipboard(item.contactValue)
                            notify(`已复制联系方式：${item.contactValue}`)
                          }}
                        >
                          <Copy size={12} /> 复制
                        </button>
                        {item.timeline && <span className="inquiry-meta">档期：{item.timeline}</span>}
                      </div>

                      {item.projectTypes.length > 0 && (
                        <div className="inquiry-tags">
                          {item.projectTypes.map(tag => (
                            <span key={tag} className="pill">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="inquiry-body">{item.message}</p>

                      <div className="inquiry-notes-row">
                        <input
                          defaultValue={item.notes}
                          placeholder="写一条跟进备注（失焦自动保存）…"
                          onBlur={e => {
                            if (e.target.value !== item.notes) {
                              void handleUpdateInquiry(item.id, { notes: e.target.value })
                            }
                          }}
                        />
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {(statusMsg || errorMsg) && (
        <div className={`admin-toast ${errorMsg ? 'is-error' : ''}`} role={errorMsg ? 'alert' : 'status'}>
          {errorMsg || statusMsg}
        </div>
      )}
    </div>
  )
}
