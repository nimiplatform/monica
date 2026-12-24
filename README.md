> **Independent Nimi adaptation** of [monicahq/monica](https://github.com/monicahq/monica)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# Monica — Personal CRM (Nimi Edition)

Local-first Personal Relationship Manager adapted from [monicahq/monica](https://github.com/monicahq/monica) (baseline commit `041576a`, licensed under AGPL-3.0-or-later) as a standalone `managed-web` + `web` Nimi App.

## What's Preserved & Adapted

- **Warm Personal CRM UX**: Dashboard (upcoming birthdays & reminders, recent calls & activities, quick life journal, favourites & recently viewed), Contacts Directory (favourites, tags, search, interactive Relationship Graph), Contact Detail Profile (about/preferences/food/pets, Call & Activity Logs, Reminders, Gift Ideas & status, Notes, Tasks & Debts), Reminders Hub, and Life Journal.
- **Local-First Persistence**: Browser `localStorage` storage with JSON backup export/import and zero server/PHP/Laravel runtime requirement.
- **On-Demand Nimi AI (`companion` slot)**: Slide-over **AI Relationship & Gift Coach** drawer for grounded gift brainstorming (1-click Save to Gift List), warm birthday/catch-up message drafting, and structured catch-up log & reminder extraction (1-click Log Activity / Save Reminder).
- **Cross-App Read Integration (`integration.provide`)**: Passively registers `io.github.nimiplatform.monica.contacts.v1` (`contacts.list_upcoming_reminders`).

## Developer Commands

```bash
pnpm install
pnpm run sync
pnpm run test:app
pnpm run typecheck
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```

## License

Upstream Monica is Copyright © 2016–2026 Monica Team and contributors, licensed under [AGPL-3.0-or-later](LICENSE.md).
