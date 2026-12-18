# Monica — Personal Relationship Manager

Monica is a private, local-first personal CRM designed to help you remember the small, thoughtful details about the people you care about—birthdays, food preferences, pets, gift ideas, conversations, reminders, tasks, debts, and everyday life journal entries.

## First Steps

1. **Open your Personal Vault immediately** — Monica launches locally with sample contacts, upcoming birthdays and reminders, gift ideas, recent calls, and life journal entries so every screen works immediately without requiring an account or server setup.
2. **Explore Contacts & Relationships** — Open **Contacts** to filter by favourites, tags, or relationship group, switch to the interactive **Relationship Graph** to see how people connect, or click **Add person** to record someone new.
3. **Keep rich personal context in each Contact Profile** — Open any person to track their bio and how you met, food preferences and allergies, pets, call and activity logs, recurring reminders, gift ideas (with **Idea**, **Planned**, **Offered**, and **Received** status), notes, tasks, and informal debts.
4. **Write in your Life Journal** — Jot down a quick memory from the **Dashboard** or open **Life Journal** to record dated entries with moods, locations, and linked people.

## Optional AI Relationship & Gift Coach (Nimi Runtime)

Open the **AI Coach** drawer from any contact profile (or the top bar) whenever you want on-demand AI help powered by your connected Nimi PC (`companion` slot):

- **Brainstorm Gift Ideas** — Suggests tailored gifts grounded in the person's food preferences, hobbies, pets, notes, and past gifts, with one-click **Save to Gift List**.
- **Draft Warm Messages** — Composes personalized birthday wishes or catch-up notes referencing your recent shared history, ready to copy or log as outreach.
- **Extract Catch-Up Notes** — Turns a rough voice transcript or catch-up blurb into a structured Call/Activity log and follow-up Reminder, with one-click **Log Activity** and **Save Reminder**.

If Nimi is not connected or the `companion` slot is not configured yet, clicking an AI action opens Nimi Center to guide setup while keeping all your local contacts and notes intact.

## Cross-App Integration

When connected to Nimi Runtime, Monica passively exposes `io.github.nimiplatform.monica.contacts.v1` (`contacts.list_upcoming_reminders`) so other permitted Nimi apps and agents can read upcoming birthdays, reminders, and gift hints from your vault on a read-only basis.

## Data & Privacy

- Monica is for your eyes only: all contacts, reminders, gifts, call logs, notes, tasks, debts, and journal entries are stored locally in browser `localStorage` on this device.
- Use **Settings → Export Vault JSON** at any time to download a complete local backup or restore from a previous JSON export.
- Only the specific contact context or catch-up note you submit inside the **AI Coach** drawer is sent to your configured Nimi Runtime model.

## Limitations

- This standalone desktop and web edition runs entirely client-side without requiring a PHP/Laravel server, database, or email daemon; reminders appear in-app and via Nimi cross-app read queries rather than sending outbound SMTP emails.
- Local storage is scoped per browser profile/origin; export JSON backups before clearing browser site data.

## Help & Upstream Project

- Monica Nimi adaptation & issue tracker: https://github.com/nimiplatform/monica/issues
- Upstream Monica project (AGPL-3.0-or-later): https://github.com/monicahq/monica
- Upstream Monica documentation: https://my.monicahq.com/docs
