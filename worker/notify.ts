import type { BrandingSettings, WorkerEnv } from './types'

export interface LeadNotificationPayload {
  id: string
  name: string
  company: string
  contactChannel: string
  contactValue: string
  projectTypes: string[]
  timeline: string
  budget: string
  message: string
  locale: string
  sourceWorkId: string
  origin: string
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function sendResendEmail(env: WorkerEnv, to: string, lead: LeadNotificationPayload): Promise<boolean> {
  if (!env.RESEND_API_KEY || !to) return false
  const from = env.RESEND_FROM_EMAIL || 'windwings Website <onboarding@resend.dev>'
  const subject = `【风翮官网新合作询单】${lead.name}${lead.company ? ` · ${lead.company}` : ''}`
  const typesText = lead.projectTypes.length ? lead.projectTypes.join(' / ') : '未指定'
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; background:#171819; color:#F4F4F2; padding:28px; border-radius:14px;">
      <p style="color:#FF5900; font-size:12px; letter-spacing:0.12em; margin:0 0 8px;">WINDWINGS / 风翮官网新线索</p>
      <h2 style="margin:0 0 20px; font-weight:500;">收到来自 ${escapeHtml(lead.name)} 的合作咨询</h2>
      <table style="width:100%; border-collapse:collapse; font-size:14px; line-height:1.7;">
        <tr><td style="color:#8A8C8E; padding:6px 0; width:110px;">称呼</td><td>${escapeHtml(lead.name)}</td></tr>
        <tr><td style="color:#8A8C8E; padding:6px 0;">公司 / 团队</td><td>${escapeHtml(lead.company || '未填写')}</td></tr>
        <tr><td style="color:#8A8C8E; padding:6px 0;">联系方式</td><td><strong>${escapeHtml(lead.contactChannel.toUpperCase())}</strong>: ${escapeHtml(lead.contactValue)}</td></tr>
        <tr><td style="color:#8A8C8E; padding:6px 0;">项目类型</td><td>${escapeHtml(typesText)}</td></tr>
        <tr><td style="color:#8A8C8E; padding:6px 0;">预计档期</td><td>${escapeHtml(lead.timeline || '未填写')}</td></tr>
        <tr><td style="color:#8A8C8E; padding:6px 0;">来源作品</td><td>${escapeHtml(lead.sourceWorkId || '官网通用入口')}</td></tr>
      </table>
      <div style="margin-top:18px; padding:14px; background:#1D1E1F; border:1px solid rgba(244,244,242,0.13); border-radius:10px; white-space:pre-wrap; line-height:1.7;">${escapeHtml(lead.message)}</div>
      <p style="margin:20px 0 0; font-size:12px; color:#8A8C8E;">登录后台跟进：${escapeHtml(lead.origin)}/admin/</p>
    </div>
  `
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text: `${subject}\n联系方式(${lead.contactChannel}): ${lead.contactValue}\n项目类型: ${typesText}\n档期: ${lead.timeline || '未填写'}\n需求: ${lead.message}\n后台: ${lead.origin}/admin/`,
    }),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    console.error(JSON.stringify({ message: 'resend email failed', status: res.status, detail: errText.slice(0, 300) }))
    return false
  }
  return true
}

async function sendWebhook(webhookUrl: string, lead: LeadNotificationPayload): Promise<boolean> {
  if (!webhookUrl || !/^https:\/\//i.test(webhookUrl)) return false
  const typesText = lead.projectTypes.length ? lead.projectTypes.join(' / ') : '未指定'
  const summary = [
    `【风翮官网新合作询单】`,
    `称呼：${lead.name}${lead.company ? `（${lead.company}）` : ''}`,
    `联系：${lead.contactChannel} · ${lead.contactValue}`,
    `类型：${typesText}`,
    lead.timeline ? `档期：${lead.timeline}` : '',
    `需求：${lead.message}`,
    `后台：${lead.origin}/admin/`,
  ]
    .filter(Boolean)
    .join('\n')

  let payload: unknown
  if (webhookUrl.includes('open.feishu.cn') || webhookUrl.includes('open.larksuite.com')) {
    payload = { msg_type: 'text', content: { text: summary } }
  } else if (webhookUrl.includes('qyapi.weixin.qq.com') || webhookUrl.includes('oapi.dingtalk.com')) {
    payload = { msgtype: 'text', text: { content: summary } }
  } else {
    payload = { event: 'windwings.inquiry.created', text: summary, lead }
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    console.error(JSON.stringify({ message: 'webhook notify failed', status: res.status }))
    return false
  }
  return true
}

export async function dispatchLeadNotifications(
  env: WorkerEnv,
  branding: BrandingSettings,
  lead: LeadNotificationPayload,
): Promise<void> {
  const emailTo = branding.notifyEmailTo || env.NOTIFY_EMAIL_TO || 'Jp404685320@gmail.com'
  const webhookUrl = branding.notifyWebhookUrl || env.NOTIFY_WEBHOOK_URL || ''

  let emailOk = false
  let webhookOk = false

  try {
    if (env.RESEND_API_KEY) {
      emailOk = await sendResendEmail(env, emailTo, lead)
    }
    if (webhookUrl) {
      webhookOk = await sendWebhook(webhookUrl, lead)
    }
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'lead notification error',
        leadId: lead.id,
        error: err instanceof Error ? err.message : String(err),
      }),
    )
  }

  const notifyStatus =
    emailOk && webhookOk
      ? 'emailed+webhook'
      : emailOk
        ? 'emailed'
        : webhookOk
          ? 'webhook_sent'
          : env.RESEND_API_KEY || webhookUrl
            ? 'notify_failed'
            : 'stored_only'

  await env.DB
    .prepare("UPDATE inquiries SET notify_status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
    .bind(notifyStatus, lead.id)
    .run()

  console.log(JSON.stringify({ message: 'lead notification finished', leadId: lead.id, notifyStatus }))
}
