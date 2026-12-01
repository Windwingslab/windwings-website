-- Seed existing windwings projects and default site settings (idempotent)

INSERT OR IGNORE INTO projects (
  id, sort_order, status, placeholder,
  title_zh, title_en, english,
  category_zh, category_en,
  description_zh, description_en,
  film_url, images_json
) VALUES
(
  'xuliang-special-appearance',
  1,
  'published',
  0,
  '徐良《友情出演》VJ',
  'Xu Liang "Special Appearance" VJ',
  'SPECIAL APPEARANCE',
  '现场视觉 / 舞台 VJ',
  'Live Visual / Stage VJ',
  '粉色立体字、磁带与唱盘交织成复古音乐世界。让歌曲的情绪，延伸到舞台的每一块屏幕。',
  'Pink 3D typography, cassettes, and turntables weave a retro music world—extending the emotion of the song across every screen on stage.',
  'works/xuliang-special-appearance/film.mp4',
  '[{"src":"works/xuliang-special-appearance/live-cover.jpg","alt":"徐良《友情出演》演唱会现场大屏","alt_en":"Xu Liang Special Appearance concert stage screen","position":"center"},{"src":"works/xuliang-special-appearance/cover.jpg","alt":"友情出演粉色三维文字与音乐元素主视觉","alt_en":"Special Appearance pink 3D typography key visual","position":"28% center"},{"src":"works/xuliang-special-appearance/detail-01.jpg","alt":"友情出演影像静帧，粉色音乐窗口、磁带与星眼笑脸元素","alt_en":"Special Appearance film still with retro music window and cassette","position":"center","caption":"影片静帧 · 01:50","caption_en":"Film Still · 01:50"}]'
),
(
  'xuliang-concert',
  2,
  'published',
  1,
  '徐良演唱会',
  'Xu Liang Concert',
  'XULIANG LIVE',
  '现场视觉 · 案例待更新',
  'Live Visual · Case Pending',
  '广州站正式现场素材整理中。当前画面借用《友情出演》案例作版式预览，后续替换为本项目完整记录。',
  'Official Guangzhou live footage is being curated. Current frames borrow from Special Appearance for layout preview and will be replaced with final documentation.',
  '',
  '[{"src":"works/xuliang-concert/live-cover.jpg","alt":"徐良演唱会占位图，借用友情出演现场照片","alt_en":"Xu Liang concert placeholder frame","position":"60% center","caption":"素材待更新 · 借用《友情出演》现场图","caption_en":"Assets pending · borrowed live frame"},{"src":"works/xuliang-concert/cover.jpg","alt":"演唱会占位主视觉，借用友情出演画面","alt_en":"Concert key visual placeholder","position":"15% center"},{"src":"works/xuliang-concert/live-cover.jpg","alt":"演唱会占位细节，借用友情出演现场照片裁切","alt_en":"Concert detail placeholder crop","position":"80% center","caption":"借用图局部 · 非本案例正式素材","caption_en":"Borrowed crop · non-final placeholder"}]'
),
(
  'en-opening',
  3,
  'published',
  0,
  'EN 开场影像',
  'EN Opening Film',
  'INTO THE LIGHT',
  '开场影像 / 现场视觉',
  'Opening Film / Live Visual',
  '以海面、光束与空间尺度展开开场叙事。让流动的光引导视线，让现场从第一秒进入情境。',
  'An opening narrative shaped by dark waters, vertical light beams, and spatial scale—guiding the crowd into the atmosphere from the very first second.',
  'works/en-opening/film.mp4',
  '[{"src":"works/en-opening/cover.jpg","alt":"EN 开场影像，暗色海面与远方垂直光束","alt_en":"EN Opening Film — dark sea horizon and vertical beam"},{"src":"works/en-opening/detail-01.jpg","alt":"EN 开场影像静帧，光束下的人物与镜面倒影","alt_en":"EN Opening Film still — silhouette under beam and reflection","position":"center","caption":"影片静帧 · 00:15","caption_en":"Film Still · 00:15"},{"src":"works/en-opening/detail-02.jpg","alt":"EN 开场影像静帧，紫色空间中的发光弧线与远方光芒","alt_en":"EN Opening Film still — luminous arcs in deep space","position":"center","caption":"影片静帧 · 01:05","caption_en":"Film Still · 01:05"}]'
);

INSERT OR IGNORE INTO site_settings (key, value_json) VALUES
(
  'branding',
  '{"email":"Jp404685320@gmail.com","wechatId":"windwingslab","wechatQrUrl":"","companyPdfUrl":"","companyPdfLabelZh":"下载风翮公司简介与作品集（PDF）","companyPdfLabelEn":"Download windwings Studio Deck (PDF)","heroPortraitUrl":"assets/Rectangle_40443.81459862.png","heroPortraitIsPlaceholder":true,"ogImageUrl":"works/en-opening/cover.jpg","marqueeMode":"reference","aboutDecoVisible":true,"companyLegalZh":"北京风翮文化传媒有限公司 · 北京","companyLegalEn":"Beijing Windwings Cultural Media Co., Ltd. · Beijing","notifyEmailTo":"Jp404685320@gmail.com","notifyWebhookUrl":""}'
),
(
  'services',
  '[{"id":"live-visuals","title":"Live Visuals","label":"现场视觉","descriptionZh":"从舞台概念到屏幕语言，为演唱会与现场演出创造有记忆点的视觉体验。","descriptionEn":"From stage concepts to screen language, crafting memorable visual experiences for concerts and live performances.","tags":"ART DIRECTION / CONCERT VISUALS"},{"id":"stage-vj","title":"Stage VJ","label":"舞台 VJ","descriptionZh":"跟随音乐的节奏、情绪与表演，让动态画面和舞台上的每一刻共同发生。","descriptionEn":"Moving with the rhythm, emotion, and performance so dynamic visuals unfold together with every moment on stage.","tags":"MUSIC-DRIVEN / VISUAL LOOPS"},{"id":"motion-opening","title":"Motion & Opening Films","label":"动态设计与开场影像","descriptionZh":"用三维、动态图形与叙事设计铺陈气氛，让开场的第一束光成为观众的第一段记忆。","descriptionEn":"Setting the atmosphere through 3D, motion graphics, and visual storytelling so the opening beam becomes the audience''s first memory.","tags":"3D MOTION / OPENING SEQUENCES"},{"id":"branding","title":"Branding","label":"品牌视觉","descriptionZh":"将品牌个性转化为鲜明的视觉语言，从主视觉到动态识别，让每一次出现都保持辨识度。","descriptionEn":"Translating brand character into a distinct visual language—from key visuals to motion identity—built to stay recognizable.","tags":"VISUAL IDENTITY / KEY VISUALS"},{"id":"commercial-films","title":"Commercial Films","label":"商业影像","descriptionZh":"为品牌宣传、产品发布与游戏内容制作创意影像，让想法成为可感知、可传播的画面。","descriptionEn":"Producing creative films for brand campaigns, product launches, and game titles—turning ideas into shareable visual stories.","tags":"BRAND FILMS / CAMPAIGNS"}]'
);
