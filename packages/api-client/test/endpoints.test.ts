import assert from 'node:assert/strict';
import test from 'node:test';
import type { TemplateStructure } from '@master-sheet/contracts';
import {
  buildQueryString,
  createApiClient,
  DEFAULT_TEMPLATES_SCOPE,
  withQuery,
  type FetchLike,
  type FetchRequestInitLike,
  type TokenProvider,
} from '../src';

interface RecordedRequest {
  url: string;
  method: string;
  body: string | undefined;
  headers: Record<string, string> | undefined;
}

function createRecordingClient(initialToken: string | null = 'access-1') {
  const requests: RecordedRequest[] = [];
  const tokenProvider: TokenProvider = {
    platform: 'web',
    credentials: 'include',
    getAccessToken: () => initialToken,
    setSession: () => undefined,
    clearSession: () => undefined,
    refresh: async () => false,
  };

  const fetchImpl: FetchLike = async (
    url: string,
    init?: FetchRequestInitLike,
  ) => {
    requests.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body,
      headers: init?.headers,
    });
    const status = init?.method === 'DELETE' ? 204 : 200;
    return {
      ok: true,
      status,
      statusText: status === 204 ? 'No Content' : 'OK',
      async text() {
        return status === 204 ? '' : JSON.stringify({ ok: true });
      },
    };
  };

  const client = createApiClient({
    baseUrl: 'http://localhost:3000',
    tokenProvider,
    fetchImpl,
  });

  return { client, requests };
}

test('buildQueryString and withQuery encode filters and omit empty values', () => {
  assert.equal(
    buildQueryString({
      tags: ['dnd', 'fantasy'],
      isPublic: true,
      search: '',
      system: undefined,
      scope: null,
      page: 2,
      limit: 12,
    }),
    'tags=dnd%2Cfantasy&isPublic=true&page=2&limit=12',
  );

  assert.equal(
    withQuery('/templates', { tags: [], search: undefined }),
    '/templates',
  );
  assert.equal(
    withQuery('/templates?extra=1', { scope: 'public' }),
    '/templates?extra=1&scope=public',
  );
});

test('templates.list defaults scope to public, page to 1, limit to 12, and supports all filters', async () => {
  assert.equal(DEFAULT_TEMPLATES_SCOPE, 'public');
  const { client, requests } = createRecordingClient();

  await client.templates.list();
  assert.equal(
    requests[0].url,
    'http://localhost:3000/templates?scope=public&page=1&limit=12',
  );
  assert.equal(requests[0].method, 'GET');

  await client.templates.list({
    tags: ['dnd', 'homebrew'],
    isPublic: false,
    search: 'dragon',
    system: 'dnd5e',
    scope: 'mine',
    page: 3,
    limit: 25,
  });

  assert.equal(
    requests[1].url,
    'http://localhost:3000/templates?tags=dnd%2Chomebrew&isPublic=false&search=dragon&system=dnd5e&scope=mine&page=3&limit=25',
  );

  await client.templates.list({ isPublic: false });
  assert.equal(
    requests[2].url,
    'http://localhost:3000/templates?isPublic=false&page=1&limit=12',
  );
});

test('templates catalog covers detail, create, update, fork, and remove', async () => {
  const { client, requests } = createRecordingClient();
  const structure: TemplateStructure = {
    system: 'dnd5e',
    version: 1,
    tabs: [],
  };

  await client.templates.detail('tpl-1');
  await client.templates.create({
    name: 'Hero',
    structure,
    tags: ['dnd'],
  });
  await client.templates.update('tpl-1', { name: 'Hero v2' });
  await client.templates.fork('tpl-1');
  await client.templates.remove('tpl-1');

  assert.deepEqual(
    requests.map((entry) => `${entry.method} ${entry.url}`),
    [
      'GET http://localhost:3000/templates/tpl-1',
      'POST http://localhost:3000/templates',
      'PATCH http://localhost:3000/templates/tpl-1',
      'POST http://localhost:3000/templates/tpl-1/fork',
      'DELETE http://localhost:3000/templates/tpl-1',
    ],
  );
});

test('auth catalog covers login, register, refresh, logout, resendVerification, verifyEmail, and me', async () => {
  const { client, requests } = createRecordingClient('bearer-token');

  await client.auth.login({ email: 'a@b.com', password: 'pw' });
  await client.auth.register({
    name: 'Hero',
    email: 'a@b.com',
    password: 'pw',
  });
  await client.auth.refresh({ refreshToken: 'rt-1' });
  await client.auth.logout({ refreshToken: 'rt-1' });
  await client.auth.resendVerification({ email: 'a@b.com' });
  await client.auth.verifyEmail({ token: 'vt-1' });
  await client.auth.me();

  assert.deepEqual(
    requests.map((entry) => `${entry.method} ${entry.url}`),
    [
      'POST http://localhost:3000/auth/login',
      'POST http://localhost:3000/auth/register',
      'POST http://localhost:3000/auth/refresh',
      'POST http://localhost:3000/auth/logout',
      'POST http://localhost:3000/auth/resend-verification',
      'POST http://localhost:3000/auth/verify-email',
      'GET http://localhost:3000/auth/me',
    ],
  );

  // Public auth endpoints skip Bearer attachment; /auth/me attaches Bearer.
  for (let i = 0; i < 6; i += 1) {
    assert.equal(requests[i].headers?.Authorization, undefined);
  }
  assert.equal(requests[6].headers?.Authorization, 'Bearer bearer-token');
});

test('sheets catalog covers list, detail, create, update, and remove', async () => {
  const { client, requests } = createRecordingClient();
  const tplId = '00000000-0000-4000-8000-000000000010';

  await client.sheets.list();
  await client.sheets.list({
    search: 'aragorn',
    templateId: tplId,
    page: 2,
    limit: 10,
  });
  await client.sheets.detail('sheet-1');
  await client.sheets.create({
    templateId: tplId,
    character: 'Aragorn',
    data: { str: 16 },
  });
  await client.sheets.update('sheet-1', { data: { hp: 35 } });
  await client.sheets.remove('sheet-1');

  assert.deepEqual(
    requests.map((entry) => `${entry.method} ${entry.url}`),
    [
      'GET http://localhost:3000/sheets?page=1&limit=20',
      `GET http://localhost:3000/sheets?search=aragorn&templateId=${tplId}&page=2&limit=10`,
      'GET http://localhost:3000/sheets/sheet-1',
      'POST http://localhost:3000/sheets',
      'PATCH http://localhost:3000/sheets/sheet-1',
      'DELETE http://localhost:3000/sheets/sheet-1',
    ],
  );
});

test('tags catalog and tagMode filters encode scope, search, tags, and tagMode', async () => {
  const { client, requests } = createRecordingClient();

  await client.tags.list({ scope: 'sheet', search: 'cam' });
  await client.tags.list({ scope: 'template' });
  await client.templates.list({
    tags: ['dnd', 'homebrew'],
    tagMode: 'and',
  });
  await client.sheets.list({
    tags: ['campaign', 'active'],
    tagMode: 'and',
  });

  assert.deepEqual(
    requests.map((entry) => `${entry.method} ${entry.url}`),
    [
      'GET http://localhost:3000/tags?scope=sheet&search=cam',
      'GET http://localhost:3000/tags?scope=template',
      'GET http://localhost:3000/templates?tags=dnd%2Chomebrew&tagMode=and&scope=public&page=1&limit=12',
      'GET http://localhost:3000/sheets?tags=campaign%2Cactive&tagMode=and&page=1&limit=20',
    ],
  );
});
