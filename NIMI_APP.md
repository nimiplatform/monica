# Monica — Personal CRM Companion

Monica for Nimi is a native desktop companion for your real Monica Personal CRM server (self-hosted Monica or MonicaHQ) using the official Monica REST API (`/api/contacts`, `/api/notes`, `/api/reminders`, `/api/activities`, `/api/tasks`, `/api/journal`).

## First Steps

1. **Connect Your Monica Server** — On launch, Monica starts honestly disconnected (with zero synthetic or demo contacts). Enter your Monica server URL (for example `https://app.monicahq.com` or your self-hosted URL) and a Personal Access Token created in Monica under **Settings → API → Create New Token**.
2. **Test & Connect** — Click **Test Connection** to verify your server and Bearer token against `/api/me` (or `/api/contacts`), then click **Connect Monica Server** to sync your real contacts, notes, reminders, activities, tasks, gifts, and journal entries into memory.
3. **Manage Real Relationships** — Browse and search contacts, add or update contacts, record notes, activities, tasks, reminders, gift ideas, and life journal entries directly against your connected Monica server.

## Optional AI Relationship & Gift Coach (Nimi Runtime)

Open the **AI Coach** drawer whenever you want on-demand AI assistance powered by your configured Nimi Runtime (`companion` slot):

- **Brainstorm Gift Ideas** — Generates gift ideas grounded in relationship notes, preferences, and past gifts, with one-click saving to your Monica server.
- **Draft Personal Messages** — Drafts warm birthday wishes or catch-up messages you can review and log as outreach.
- **Extract Catch-Up Notes** — Converts rough meeting notes into structured Monica activity logs and reminders.

## Data Handling, Privacy & Security

- **Encrypted Credential Storage**: Your Monica Personal Access Token (Bearer token) is encrypted using OS keychain protection (`Electron safeStorage`) under app-owned OS storage (`monica-companion/connection.json`), or kept in session memory only if OS encryption is unavailable.
- **Zero Plaintext PII Cache**: Contacts, notes, reminders, activities, tasks, and journal entries are held strictly in application memory while connected and are **never** written in plaintext to `localStorage` or disk. Only your non-PII appearance theme (`auto` / `light` / `dark`) is stored locally.
- **Immediate Fail-Closed Wipe**: Disconnecting your server, signing out of Nimi, revoking Nimi authorization, or switching Nimi accounts immediately stops in-flight operations and wipes all in-memory CRM PII.
- **Scoped Main-Process Proxy**: All Monica API calls flow through a scoped Electron main-process proxy with origin allowlisting, SSRF/redirect hardening, blocked administrative endpoints (`/api/account`, `/api/users`, `/api/settings`, `/api/auditlogs`), and explicit confirmation required before any `DELETE` request.
- **AI Prompt PII Minimization**: Contact emails, phone numbers, and street addresses are excluded from AI Coach prompts.

## Cross-App Integration

When connected to both Nimi Runtime and your Monica server, the main-process companion registers `io.github.nimiplatform.monica.contacts.v1` (`contacts.list_upcoming_reminders`) to expose privacy-minimized upcoming reminders (title, due date, days until, and contact name only — never emails, phones, or private notes). When disconnected, the provider fails closed (`MONICA_NOT_CONNECTED`).

## Limitations

- Requires a reachable Monica server with Personal Access Token API access enabled; this companion does not include an offline local database or synthetic demo vault.
- Server-specific fields not exposed by your Monica server's REST API version (such as custom pet metadata or relationship graph edges) remain session-only unless synced via upstream endpoints.

## Help & Upstream Project

- Monica Nimi companion issues: [Nimi Issues](https://github.com/nimiplatform/nimi/issues)
- Upstream Monica project (AGPL-3.0-or-later): https://github.com/monicahq/monica
- Upstream Monica API documentation: https://www.monicahq.com/api
