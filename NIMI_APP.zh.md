# Monica — 个人关系管家（Personal CRM）

Monica 是一款私密、本地优先的个人关系管理应用，帮助你细致记住重要亲友的点滴信息——生日与纪念日、饮食偏好与过敏忌口、宠物、礼物灵感、通话与聚会记录、待办与小额往来以及私人生活日记。

## 快速开始

1. **开箱即用，无需服务器或登录** — 首次打开即内置示例联系人、临近生日提醒、礼物清单、近期互动与生活日记，所有界面均可离线使用。
2. **管理联系人与关系图谱** — 在 **Contacts** 中按星标、标签或分组筛选联系人，切换到交互式 **Relationship Graph** 查看人际连结，或点击 **Add person** 新建联系人。
3. **记录完整的个人档案** — 点开任意联系人即可维护简介与相识经过、饮食偏好与过敏、宠物、通话与活动日志、周期提醒、礼物清单（支持 **Idea / Planned / Offered / Received** 状态）、笔记、任务与往来账目。
4. **随时记录生活日记** — 在 **Dashboard** 快速记录今日点滴，或在 **Life Journal** 中按时间线浏览并关联相关亲友。

## 按需启用 AI 关系与送礼教练（Nimi Runtime）

在任意联系人详情页或顶栏按需打开 **AI Coach** 抽屉（使用 `companion` 槽位）：

- **礼物灵感推荐** — 结合联系人的喜好、宠物、笔记与历史礼物生成贴心建议，支持一键 **Save to Gift List**。
- **起草暖心问候** — 基于你们的近期互动与即将到来的生日/节日，生成自然真诚的祝福或联系消息。
- **提取聚会/通话纪要** — 将一段零散的语音转写或速记整理为结构化的通话/活动记录与后续提醒，一键 **Log Activity** 或 **Save Reminder**。

如果尚未连接 Nimi 或尚未配置模型，触发 AI 操作时会自动打开 Nimi Center 引导配置，不会清空你的本地联系人与笔记。

## 跨应用集成

连接 Nimi Runtime 后，Monica 会在后台被动注册只读集成 `io.github.nimiplatform.monica.contacts.v1`（`contacts.list_upcoming_reminders`），允许经授权的 Nimi 应用读取近期生日、提醒与礼物提示。

## 数据与隐私

- 所有联系人、提醒、礼物、互动日志、任务、账目与日记均保存在当前设备的浏览器 `localStorage` 中，不上传至任何第三方服务器。
- 可随时在 **Settings → Export Vault JSON** 导出完整 JSON 备份或从备份文件恢复。
- 仅当你主动在 **AI Coach** 中点击生成时，当前所选联系人的上下文或输入的速记才会发送至你配置的 Nimi Runtime 模型。

## 已知限制

- 本独立桌面与网页版完全在客户端本地运行，无需部署 PHP/Laravel 服务器或数据库；提醒在应用内及 Nimi 跨应用只读查询中展示，不发送外部 SMTP 邮件。
- 本地数据跟随浏览器配置目录存储，清理站点数据前请先导出 JSON 备份。

## 帮助与上游项目

- Monica Nimi 适配与问题反馈：https://github.com/nimiplatform/monica/issues
- 上游 Monica 开源项目（AGPL-3.0-or-later）：https://github.com/monicahq/monica
- 上游 Monica 产品文档：https://my.monicahq.com/docs
