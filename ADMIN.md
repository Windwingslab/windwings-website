# 风翮公司官网后台与运维手册（windwings-website）

> 所属主体：北京风翮文化传媒有限公司（风翮设计实验室）
> 品牌规范：中文「风翮」 · 英文「windwings」 · 深色 `#171819` + 橙色 `#FF5900`（与个人产品站完全独立）

---

## 一、登录与使用（免 GitHub PAT）

1. 打开官网后台地址：`<官网域名>/admin/`
2. 使用风翮管理员账号（默认 `windwings`）和专属密码登录。
3. 登录状态保存在浏览器 HttpOnly 安全 Cookie 中（有效期 7 天），可随时点击右上角「退出」。
4. 登录后可以在「品牌素材与设置 → 修改后台管理员密码」随时更换密码（经 PBKDF2-SHA256 加盐加密存入 D1）。

---

## 二、四大核心功能模块

### 1. 概览与数据
- 查看近 7 / 30 / 90 天的**官网访问量、作品点击查看、影片播放、微信号复制、公司 PDF 下载、合作表单提交与待联系线索数**。
- 查看中文 / 英文与微信内置浏览器访问占比、热门作品排行。
- 顶部「**发给甲方前的清场检查单**」会自动核验当前官网是否还存在参考 GIF、临时 Hero 肖像、占位案例或未上传微信二维码，并支持一键跳转处理。

### 2. 作品管理
- 支持**新增、编辑、上下排序、草稿隐藏（`draft`）/ 公开（`published`）、删除**，保存后秒级同步官网。
- 支持**中英双语文案**（英文标题、英文分类、英文简介、英文图注均为选填；留空时英文模式自动回退中文）。
- 每个作品详情支持复制**单作品直达链接**（`/?work=<id>&lang=zh`），发微信给甲方打开即自动弹出该作品影片。
- 图片支持 JPG / PNG / WebP，影片支持 H.264 + AAC MP4（支持 HTTP Range 流式拖拽播放）。

### 3. 品牌素材与转化设置
- **商务物料**：在线修改联系邮箱、微信号、上传**微信二维码**（微信内长按识别）及**公司简介 PDF**（未上传时前台自动隐藏，无死链）。
- **首页视觉与清场开关**：
  - 上传真实 Hero 工作室肖像，关闭临时提示字样；
  - 切换 Marquee 跑马灯为「风翮自有作品静帧」或「隐藏」，彻底告别第三方参考 GIF；
  - 关闭 About 模板装饰小图；
  - 上传微信 / 社媒 OG 分享封面图（推荐 1200×630）。
- **实时线索提醒**：填写飞书或企业微信群机器人 Webhook URL，即可在买好域名配邮箱前也秒收新询单推送。

### 4. 合作线索
- 所有通过官网「聊聊合作」表单提交的甲方需求均持久存入 D1 数据库，附带来源作品、联系方式一键复制、状态流转（待联系 / 跟进中 / 已归档）与跟进备注。

---

## 三、存储模式与升级 Cloudflare R2（可选）

- **默认模式（零月费 / 免绑卡即可用）**：现有内置作品影片与静帧由 Cloudflare Workers Static Assets 边缘直出；后台新上传的图片、二维码、PDF 与影片（单文件 ≤25MB）自动分片写入独立 D1 数据库（`windwings-website-db`），支持 HTTP Range 206 流式播放。
- **升级至 R2 大视频模式（单文件 ≤100MB）**：
  1. 在 Cloudflare Dashboard 开通 R2 存储并创建独立桶 `windwings-website-media`；
  2. 在 `wrangler.jsonc` 增加：
     ```jsonc
     "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "windwings-website-media" }]
     ```
  3. 运行 `npm run cf:types && npm run cf:deploy`，后台自动无缝切换至 R2，无需修改任何业务代码。

---

## 四、邮件提醒与独立域名配置

1. 买好独立域名并接入 Cloudflare DNS 后，在 Workers → `windwings-website` → Domains & Routes 绑定正式域名（自动开启 HTTPS）。
2. 如需启用邮件提醒至 `Jp404685320@gmail.com`，通过 Wrangler Secrets 配置 Resend 密钥与发件人（不要写入代码或 `wrangler.jsonc`）：
   ```bash
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put RESEND_FROM_EMAIL
   ```
3. 如需开启无感防人机校验（Cloudflare Turnstile），同样配置 `TURNSTILE_SITE_KEY` 与 `TURNSTILE_SECRET_KEY`。

---

## 五、常用开发与部署命令

```bash
export PATH="/Users/yinxiangshijie/.local/nodejs/node-v22.23.4-darwin-arm64/bin:$PATH"
npm run cf:migrate:local   # 本地应用 D1 迁移
npm run dev                # 启动本地 Vite + Cloudflare Worker 全栈开发
npm run build              # 同步素材 + TypeScript 全量校验 + 构建 Worker 与前端
npm run check              # 静态检查 + 单元测试
npm run cf:deploy          # 构建并部署至 Cloudflare Workers
```
