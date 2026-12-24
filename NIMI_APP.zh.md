# Monica — 个人关系管理伴侣（Personal CRM）

Monica for Nimi 是连接你自己的真实 Monica 服务器（自托管实例或 MonicaHQ）的原生桌面伴侣应用，通过 Monica 官方 REST API（`/api/contacts`、`/api/notes`、`/api/reminders`、`/api/activities`、`/api/tasks`、`/api/journal`）实时管理个人关系记录。

## 快速开始

1. **连接你的 Monica 服务器** — 启动时默认保持未连接状态（不预置任何虚构或示例联系人）。输入你的 Monica 服务器地址以及在 Monica 网页端 **Settings → API → Create New Token** 生成的 Personal Access Token（Bearer 令牌）。
2. **验证并同步** — 点击 **Test Connection** 验证服务器与令牌有效性（`/api/me` 或 `/api/contacts`），随后点击 **Connect Monica Server** 将真实联系人、笔记、提醒、活动、任务、礼物与日记加载至内存工作区。
3. **实时管理个人关系** — 浏览与搜索真实联系人，新建或更新联系人档案、记录笔记、互动活动、待办任务、周期提醒与生活日记，所有变更直接同步至你的 Monica 服务器。

## 按需启用 AI 关系与送礼教练（Nimi Runtime）

按需打开 **AI Coach** 抽屉（使用 `companion` 槽位）：

- **礼物灵感推荐** — 结合联系人的喜好、笔记与历史礼物生成建议，支持一键保存至 Monica 服务器。
- **起草个人问候** — 生成自然贴心的生日祝福或联系消息，审阅后可记录为互动日志。
- **提取聚会/通话纪要** — 将零散速记整理为结构化的活动日志与后续提醒并写入服务器。

## 数据处理、隐私与安全

- **凭据加密存储**：Bearer API 令牌通过操作系统密钥链（`Electron safeStorage`）加密保存在应用自有存储目录（`monica-companion/connection.json`）；若系统加密不可用，则仅保存在当前会话内存中。
- **严格零明文 PII 本地缓存**：联系人、笔记、提醒、活动、任务与日记仅在已连接会话的内存中保存，**绝不**以明文写入 `localStorage` 或本地磁盘。本地仅保存非 PII 的外观主题偏好。
- **撤销/退出即时清空**：断开服务器、退出 Nimi 登录、撤销授权或切换账号时，立即中止进行中的请求并清空内存中的全部个人关系数据。
- **受限主进程代理**：所有 Monica API 请求均经过 Electron 主进程受限代理，实施源站白名单、SSRF/重定向防护、屏蔽管理类接口（`/api/account`、`/api/users`、`/api/settings`、`/api/auditlogs`），并要求对所有 `DELETE` 操作显式确认。
- **AI 提示词 PII 最小化**：向 Nimi AI 发送上下文时自动排除联系人的邮箱、手机号与详细住址。

## 跨应用集成

同时连接 Nimi Runtime 与 Monica 服务器时，主进程会注册只读集成 `io.github.nimiplatform.monica.contacts.v1`（`contacts.list_upcoming_reminders`），仅提供隐私最小化的近期提醒（标题、到期日、剩余天数与姓名，不包含邮箱、电话或私密笔记）。未连接服务器时采用 fail-closed 拒绝响应（`MONICA_NOT_CONNECTED`）。

## 已知限制

- 需要可访问且开启 REST API 个人访问令牌的 Monica 服务器；本伴侣应用不包含离线本地数据库或示例联系人库。

## 帮助与上游项目

- Monica Nimi 伴侣问题反馈：[Nimi Issues](https://github.com/nimiplatform/nimi/issues)
- 上游 Monica 开源项目（AGPL-3.0-or-later）：https://github.com/monicahq/monica
- 上游 Monica API 文档：https://www.monicahq.com/api
