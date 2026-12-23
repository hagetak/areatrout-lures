import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanCanonicalUrl,
  isGroundingRedirectUrl,
  resolveGroundingRedirectUrl,
  resolveReferenceSourcesList,
} from './resolve_grounding_urls';

describe('isGroundingRedirectUrl', () => {
  test('Vertex AI Grounding リダイレクト URL を判定する', () => {
    assert.equal(
      isGroundingRedirectUrl('https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc123'),
      true
    );
    assert.equal(isGroundingRedirectUrl('https://www.smith.jp/product/trout/dcontact/'), false);
    assert.equal(isGroundingRedirectUrl(undefined), false);
    assert.equal(isGroundingRedirectUrl(''), false);
  });
});

describe('cleanCanonicalUrl', () => {
  test('トラッキングパラメーターを除去し、業務パラメーターは残す', () => {
    assert.equal(
      cleanCanonicalUrl(
        'https://example.com/lure?id=42&utm_source=google&utm_medium=cpc&gclid=xyz&fbclid=123&srsltid=abc'
      ),
      'https://example.com/lure?id=42'
    );
  });

  test('Google /url?q=... ラッパーを展開して正規化する', () => {
    assert.equal(
      cleanCanonicalUrl(
        'https://www.google.com/url?q=https%3A%2F%2Fwww.smith.jp%2Flure%3Futm_campaign%3Dspring&sa=U'
      ),
      'https://www.smith.jp/lure'
    );
  });

  test('非 http(s) や不正 URL はトリムのみ行い安全に返す', () => {
    assert.equal(cleanCanonicalUrl('  mailto:test@example.com  '), 'mailto:test@example.com');
    assert.equal(cleanCanonicalUrl('  not a url  '), 'not a url');
  });
});

describe('resolveGroundingRedirectUrl / resolveReferenceSourcesList', () => {
  test('通常 URL は fetch せずに正規化して返し、非 http URL は undefined', async () => {
    assert.equal(
      await resolveGroundingRedirectUrl('https://www.smith.jp/?utm_source=test'),
      'https://www.smith.jp/'
    );
    assert.equal(await resolveGroundingRedirectUrl('ftp://example.com/file'), undefined);
  });

  test('リダイレクト解決・HEAD 失敗時の GET フォールバック・重複排除と上限適用', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method || 'GET';

      if (url.endsWith('/hop1')) {
        // HEAD は 405 でリダイレクトなし → GET でリダイレクトを返す
        if (method === 'HEAD') {
          return new Response(null, { status: 405 });
        }
        return new Response(null, {
          status: 302,
          headers: { location: 'https://www.smith.jp/dcontact?utm_source=gemini' },
        });
      }

      if (url.endsWith('/broken')) {
        return new Response(null, { status: 404 });
      }

      return new Response(null, { status: 404 });
    }) as typeof fetch;

    try {
      const resolved = await resolveGroundingRedirectUrl(
        'https://vertexaisearch.cloud.google.com/grounding-api-redirect/hop1'
      );
      assert.equal(resolved, 'https://www.smith.jp/dcontact');

      const list = await resolveReferenceSourcesList(
        [
          {
            title: '  SMITH 公式  ',
            url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/hop1',
          },
          {
            title: '重複 URL',
            url: 'https://www.smith.jp/dcontact?fbclid=dup',
          },
          {
            title: '解決不能',
            url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/broken',
          },
          {
            title: 'DUO 公式',
            url: 'https://www.duo-inc.co.jp/product/trout/ryuki/',
          },
          {
            title: '上限超過',
            url: 'https://www.jackson.jp/lure/meteora/',
          },
        ],
        2
      );

      assert.deepEqual(list, [
        { title: 'SMITH 公式', url: 'https://www.smith.jp/dcontact' },
        { title: 'DUO 公式', url: 'https://www.duo-inc.co.jp/product/trout/ryuki/' },
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
