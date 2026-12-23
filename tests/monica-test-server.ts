import http from 'node:http';

export interface MonicaTestServerHandle {
  readonly baseUrl: string;
  readonly origin: string;
  readonly token: string;
  readonly close: () => Promise<void>;
}

export async function startMonicaTestServer(options?: {
  readonly token?: string;
}): Promise<MonicaTestServerHandle> {
  const expectedToken = options?.token ?? 'monica-pat-secret-token-2026';

  let nextId = 100;
  const contacts: Record<string, unknown>[] = [
    {
      id: 1,
      first_name: 'Ada',
      last_name: 'Lovelace',
      complete_name: 'Ada Lovelace',
      nickname: 'Ada',
      gender: 'She/Her',
      description: 'Mathematician and computing pioneer',
      is_starred: true,
      is_active: true,
      tags: [{ id: 1, name: 'Mentor' }],
      information: {
        dates: { birthdate: { date: '1815-12-10T00:00:00Z' } },
        career: { job: 'Mathematician', company: 'Analytical Engine Lab' },
        food_preferences: 'Earl Grey tea, Scones',
        contact_fields: [
          { contact_field_type_name: 'Email', content: 'ada.private@example.invalid' },
          { contact_field_type_name: 'Phone', content: '+44-20-5550-1815' },
        ],
      },
      created_at: '2026-01-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
    },
  ];

  const notes: Record<string, unknown>[] = [
    {
      id: 10,
      contact_id: 1,
      body: 'Discussed Babbage notes and mechanical notation.',
      is_favorited: true,
      created_at: '2026-12-01T12:00:00Z',
      updated_at: '2026-12-01T12:00:00Z',
    },
  ];

  const reminders: Record<string, unknown>[] = [
    {
      id: 20,
      contact_id: 1,
      contact: {
        id: 1,
        first_name: 'Ada',
        last_name: 'Lovelace',
        complete_name: 'Ada Lovelace',
        email: 'ada.private@example.invalid',
        phone: '+44-20-5550-1815',
      },
      title: 'Send annual letter to Ada',
      description: 'Private reminder body that should not leak in companion summary',
      initial_date: '2026-12-28',
      next_expected_date: '2026-12-28',
      frequency_type: 'year',
      created_at: '2026-01-01T10:00:00Z',
    },
  ];

  const activities: Record<string, unknown>[] = [
    {
      id: 30,
      summary: 'Tea and analytical proofs',
      description: 'Reviewed Bernoulli sequence diagram.',
      happened_at: '2026-12-15',
      activity_type: { id: 1, name: 'Coffee' },
      attendees: { contacts: [{ id: 1 }] },
      created_at: '2026-12-15T15:00:00Z',
    },
  ];

  const tasks: Record<string, unknown>[] = [
    {
      id: 40,
      contact_id: 1,
      title: 'Mail annotated monograph',
      completed: 0,
      created_at: '2026-12-10T09:00:00Z',
    },
  ];

  const journal: Record<string, unknown>[] = [
    {
      id: 50,
      title: 'Quiet winter study',
      post: 'Reflected on long-term friendships and correspondence.',
      date: '2026-12-20',
      created_at: '2026-12-20T20:00:00Z',
      updated_at: '2026-12-20T20:00:00Z',
    },
  ];

  const gifts: Record<string, unknown>[] = [
    {
      id: 60,
      contact_id: 1,
      name: 'Brass compass divider',
      comment: 'For geometric sketches',
      amount: '45',
      status: 'idea',
      is_for_recipient: true,
      created_at: '2026-12-05T10:00:00Z',
    },
  ];

  const readJson = async (req: http.IncomingMessage): Promise<Record<string, unknown>> => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (chunks.length === 0) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
    } catch {
      return {};
    }
  };

  const respond = (res: http.ServerResponse, status: number, payload?: unknown) => {
    if (status === 204) {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload ?? {}));
  };

  const server = http.createServer((req, res) => {
    void (async () => {
      const auth = req.headers.authorization;
      if (auth !== `Bearer ${expectedToken}`) {
        respond(res, 401, { error: { message: 'Unauthenticated' } });
        return;
      }

      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = url.pathname;
      const method = (req.method ?? 'GET').toUpperCase();

      if (pathname === '/api/me' && method === 'GET') {
        respond(res, 200, {
          data: {
            id: 1,
            first_name: 'Grace',
            last_name: 'Hopper',
            account: { id: 1, name: 'Grace Personal CRM' },
          },
        });
        return;
      }

      if (pathname === '/api/account' || pathname === '/api/auditlogs') {
        respond(res, 200, { data: { sensitive: true } });
        return;
      }

      // Per-account genders and activity types (non-1 IDs matching multi-account Monica servers!)
      const accountGenderIds = new Set([4, 5, 6]);
      const accountActivityTypes = [
        { id: 14, name: 'just hung out' },
        { id: 15, name: 'had coffee together' },
        { id: 16, name: 'phone call' },
      ];
      const accountActivityTypeIds = new Set(accountActivityTypes.map((t) => t.id));

      if (pathname === '/api/genders' && method === 'GET') {
        respond(res, 200, {
          data: [
            { id: 4, name: 'Man', type: 'M' },
            { id: 5, name: 'Woman', type: 'F' },
            { id: 6, name: 'Rather not say', type: 'O' },
          ],
        });
        return;
      }

      if (pathname === '/api/activitytypes' && method === 'GET') {
        respond(res, 200, { data: accountActivityTypes });
        return;
      }

      // /api/contacts
      if (pathname === '/api/contacts' && method === 'GET') {
        const q = (url.searchParams.get('query') ?? '').trim().toLowerCase();
        const filtered = q
          ? contacts.filter((c) =>
              `${String(c.first_name ?? '')} ${String(c.last_name ?? '')}`
                .toLowerCase()
                .includes(q),
            )
          : contacts;
        respond(res, 200, { data: filtered });
        return;
      }
      if (pathname === '/api/contacts' && method === 'POST') {
        const body = await readJson(req);
        if (!accountGenderIds.has(Number(body.gender_id))) {
          respond(res, 404, { error: { message: 'Gender not found for account' } });
          return;
        }
        const created: Record<string, unknown> = {
          id: ++nextId,
          first_name: String(body.first_name ?? ''),
          last_name: body.last_name ? String(body.last_name) : '',
          complete_name: `${String(body.first_name ?? '')} ${String(body.last_name ?? '')}`.trim(),
          nickname: body.nickname ? String(body.nickname) : '',
          description: body.description ? String(body.description) : '',
          is_starred: body.is_starred === true,
          is_active: true,
          tags: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        contacts.push(created);
        respond(res, 201, { data: created });
        return;
      }
      const contactIdMatch = /^\/api\/contacts\/(\d+)$/.exec(pathname);
      if (contactIdMatch) {
        const id = Number(contactIdMatch[1]);
        const idx = contacts.findIndex((c) => Number(c.id) === id);
        if (idx === -1) {
          respond(res, 404, { error: 'Contact not found' });
          return;
        }
        if (method === 'PUT') {
          const body = await readJson(req);
          if (!accountGenderIds.has(Number(body.gender_id))) {
            respond(res, 404, { error: { message: 'Gender not found for account' } });
            return;
          }
          contacts[idx] = {
            ...contacts[idx],
            first_name: body.first_name ?? contacts[idx].first_name,
            last_name: body.last_name ?? contacts[idx].last_name,
            description: body.description ?? contacts[idx].description,
            updated_at: new Date().toISOString(),
          };
          respond(res, 200, { data: contacts[idx] });
          return;
        }
        if (method === 'DELETE') {
          contacts.splice(idx, 1);
          respond(res, 200, { deleted: true, id });
          return;
        }
      }

      // /api/notes
      if (pathname === '/api/notes' && method === 'GET') {
        respond(res, 200, { data: notes });
        return;
      }
      if (pathname === '/api/notes' && method === 'POST') {
        const body = await readJson(req);
        const created = {
          id: ++nextId,
          contact_id: Number(body.contact_id),
          body: String(body.body ?? ''),
          is_favorited: Boolean(body.is_favorited),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        notes.push(created);
        respond(res, 201, { data: created });
        return;
      }
      const noteIdMatch = /^\/api\/notes\/(\d+)$/.exec(pathname);
      if (noteIdMatch && method === 'DELETE') {
        const id = Number(noteIdMatch[1]);
        const idx = notes.findIndex((n) => Number(n.id) === id);
        if (idx !== -1) notes.splice(idx, 1);
        respond(res, 200, { deleted: true, id });
        return;
      }

      // /api/reminders
      if (pathname === '/api/reminders' && method === 'GET') {
        respond(res, 200, { data: reminders });
        return;
      }
      if (pathname === '/api/reminders' && method === 'POST') {
        const body = await readJson(req);
        const created = {
          id: ++nextId,
          contact_id: Number(body.contact_id),
          title: String(body.title ?? ''),
          description: String(body.description ?? ''),
          initial_date: String(body.initial_date ?? '2026-12-30'),
          next_expected_date: String(body.initial_date ?? '2026-12-30'),
          frequency_type: String(body.frequency_type ?? 'one_time'),
          created_at: new Date().toISOString(),
        };
        reminders.push(created);
        respond(res, 201, { data: created });
        return;
      }
      const remIdMatch = /^\/api\/reminders\/(\d+)$/.exec(pathname);
      if (remIdMatch && method === 'DELETE') {
        const id = Number(remIdMatch[1]);
        const idx = reminders.findIndex((r) => Number(r.id) === id);
        if (idx !== -1) reminders.splice(idx, 1);
        respond(res, 200, { deleted: true, id });
        return;
      }

      // /api/activities
      if (pathname === '/api/activities' && method === 'GET') {
        respond(res, 200, { data: activities });
        return;
      }
      if (pathname === '/api/activities' && method === 'POST') {
        const body = await readJson(req);
        const actTypeId = Number(body.activity_type_id);
        if (!accountActivityTypeIds.has(actTypeId)) {
          respond(res, 404, { error: { message: 'The resource has not been found' } });
          return;
        }
        const matchedType = accountActivityTypes.find((t) => t.id === actTypeId) ?? accountActivityTypes[0];
        const attendeeList = Array.isArray(body.contacts) ? body.contacts : [];
        const created = {
          id: ++nextId,
          summary: String(body.summary ?? ''),
          description: String(body.description ?? ''),
          happened_at: String(body.happened_at ?? '2026-12-23'),
          activity_type: matchedType,
          attendees: { contacts: attendeeList.map((cid) => ({ id: Number(cid) })) },
          created_at: new Date().toISOString(),
        };
        activities.push(created);
        respond(res, 201, { data: created });
        return;
      }

      // /api/tasks
      if (pathname === '/api/tasks' && method === 'GET') {
        respond(res, 200, { data: tasks });
        return;
      }
      if (pathname === '/api/tasks' && method === 'POST') {
        const body = await readJson(req);
        const created = {
          id: ++nextId,
          contact_id: Number(body.contact_id),
          title: String(body.title ?? ''),
          completed: Number(body.completed ?? 0),
          created_at: new Date().toISOString(),
        };
        tasks.push(created);
        respond(res, 201, { data: created });
        return;
      }
      const taskIdMatch = /^\/api\/tasks\/(\d+)$/.exec(pathname);
      if (taskIdMatch && method === 'PUT') {
        const id = Number(taskIdMatch[1]);
        const idx = tasks.findIndex((t) => Number(t.id) === id);
        if (idx === -1) {
          respond(res, 404, { error: 'Task not found' });
          return;
        }
        const body = await readJson(req);
        tasks[idx] = {
          ...tasks[idx],
          title: body.title ?? tasks[idx].title,
          completed: body.completed ?? tasks[idx].completed,
        };
        respond(res, 200, { data: tasks[idx] });
        return;
      }

      // /api/journal
      if (pathname === '/api/journal' && method === 'GET') {
        respond(res, 200, { data: journal });
        return;
      }
      if (pathname === '/api/journal' && method === 'POST') {
        const body = await readJson(req);
        const created = {
          id: ++nextId,
          title: String(body.title ?? ''),
          post: String(body.post ?? ''),
          date: '2026-12-23',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        journal.push(created);
        respond(res, 201, { data: created });
        return;
      }

      // /api/gifts & /api/debts
      if (pathname === '/api/gifts' && method === 'GET') {
        respond(res, 200, { data: gifts });
        return;
      }
      if (pathname === '/api/gifts' && method === 'POST') {
        const body = await readJson(req);
        const created = {
          id: ++nextId,
          contact_id: Number(body.contact_id),
          name: String(body.name ?? ''),
          comment: String(body.comment ?? ''),
          amount: body.amount ?? '',
          status: String(body.status ?? 'idea'),
          is_for_recipient: body.is_for_recipient !== false,
          created_at: new Date().toISOString(),
        };
        gifts.push(created);
        respond(res, 201, { data: created });
        return;
      }
      if (pathname === '/api/debts' && method === 'GET') {
        respond(res, 200, { data: [] });
        return;
      }

      respond(res, 404, { error: `Unknown endpoint ${method} ${pathname}` });
    })();
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to start Monica test server');
  }
  const origin = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl: origin,
    origin,
    token: expectedToken,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
