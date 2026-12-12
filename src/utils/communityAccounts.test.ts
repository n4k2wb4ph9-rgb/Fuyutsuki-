import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchActiveAniListUsers } from './communityAccounts';

test('fetchActiveAniListUsers deduplicates active profiles and preserves AniList usernames', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        data: {
          Page: {
            activities: [
              {
                user: {
                  id: 42,
                  name: 'ExactUser',
                  avatar: { large: 'https://img.example/user.jpg' },
                  statistics: { anime: { count: 123, meanScore: 78.4 } },
                },
              },
              {
                user: {
                  id: 42,
                  name: 'ExactUser',
                  avatar: { large: 'https://img.example/user.jpg' },
                  statistics: { anime: { count: 123, meanScore: 78.4 } },
                },
              },
            ],
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  try {
    const users = await fetchActiveAniListUsers(40);
    assert.equal(users.length, 1);
    assert.equal(users[0].name, 'ExactUser');
    assert.equal(users[0].avatarUrl, 'https://img.example/user.jpg');
    assert.equal(users[0].subtitle, '123 anime · ★ 78');
    assert.equal(users[0].profileUrl, '/u/ExactUser');
  } finally {
    globalThis.fetch = previousFetch;
  }
});
