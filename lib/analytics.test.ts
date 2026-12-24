import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTBOUND_CLICK_EVENT,
  classifyOutboundLink,
  findLureSlugNear,
  getLureSlugFromPath,
  getPageType,
  sendOutboundClick,
} from './analytics';

const ORIGIN = 'https://areatrout.jp';

describe('lib/analytics.ts', () => {
  test('外部リンクの種類を判定し、サイト内や http 以外は対象外にする', () => {
    assert.equal(classifyOutboundLink('https://www.amazon.co.jp/s?k=x', ORIGIN), 'amazon');
    assert.equal(classifyOutboundLink('https://amzn.to/abc', ORIGIN), 'amazon');
    assert.equal(classifyOutboundLink('https://search.rakuten.co.jp/search/mall/x/', ORIGIN), 'rakuten');
    assert.equal(classifyOutboundLink('https://item.rakuten.co.jp/shop/item/', ORIGIN), 'rakuten');
    assert.equal(classifyOutboundLink('https://www.forestjp.com/products/x/', ORIGIN), 'official');
    assert.equal(classifyOutboundLink('/lures/forest-miu/', ORIGIN), null);
    assert.equal(classifyOutboundLink(`${ORIGIN}/brands/`, ORIGIN), null);
    assert.equal(classifyOutboundLink('mailto:a@example.com', ORIGIN), null);
    // amazon を名前に含むだけの別サイトは購入リンクにしない
    assert.equal(classifyOutboundLink('https://notamazon.co.jp/', ORIGIN), 'official');
  });

  test('ページの種類と、ルアー詳細の slug を決める', () => {
    assert.equal(getPageType('/'), 'top');
    assert.equal(getPageType('/lures/'), 'lure_list');
    assert.equal(getPageType('/lures/new/'), 'lure_list');
    assert.equal(getPageType('/lures/forest-miu/'), 'lure');
    assert.equal(getPageType('/lures/forest-miu'), 'lure');
    assert.equal(getPageType('/brands/forest/'), 'brand');
    assert.equal(getPageType('/diagnosis/'), 'diagnosis');
    assert.equal(getPageType('/scenarios/morning/'), 'scenario');
    assert.equal(getPageType('/spoons/weights/'), 'spoon_weights');
    assert.equal(getPageType('/glossary/'), 'glossary');
    assert.equal(getPageType('/starter/'), 'starter');
    assert.equal(getPageType('/privacy/'), 'other');
    assert.equal(getLureSlugFromPath('/lures/forest-miu/'), 'forest-miu');
    assert.equal(getLureSlugFromPath('/lures/new/'), null);
    assert.equal(getLureSlugFromPath('/brands/forest/'), null);
  });

  test('計測ツールが無いときは何もしない', () => {
    const params = { link_type: 'amazon' as const, lure_slug: 'x', page_type: 'lure' as const };
    assert.equal(sendOutboundClick(params, undefined), 0);
    assert.equal(sendOutboundClick(params, {}), 0);
  });

  test('gtag・dataLayer・Zaraz に同じ名前とパラメータで送る', () => {
    const params = { link_type: 'rakuten' as const, lure_slug: 'forest-miu', page_type: 'lure_list' as const };
    const gtagCalls: unknown[][] = [];
    const zarazCalls: unknown[][] = [];
    const sent = sendOutboundClick(params, {
      gtag: (...args) => gtagCalls.push(args),
      zaraz: { track: (...args) => zarazCalls.push(args) },
    });
    assert.equal(sent, 2);
    assert.deepEqual(gtagCalls, [['event', OUTBOUND_CLICK_EVENT, params]]);
    assert.deepEqual(zarazCalls, [[OUTBOUND_CLICK_EVENT, params]]);

    const dataLayer: Array<Record<string, unknown>> = [];
    assert.equal(sendOutboundClick(params, { dataLayer }), 1);
    assert.deepEqual(dataLayer, [{ event: OUTBOUND_CLICK_EVENT, ...params }]);
  });

  test('計測ツールが例外を投げても止まらない', () => {
    const params = { link_type: 'official' as const, lure_slug: '', page_type: 'other' as const };
    assert.doesNotThrow(() =>
      sendOutboundClick(params, {
        gtag: () => {
          throw new Error('boom');
        },
      })
    );
  });

  test('一覧のカードの中のリンクなら、同じカードの詳細ページへのリンクから slug を探す', () => {
    const el = (hrefs: string[], parent: unknown = null) => ({
      parentElement: parent,
      querySelectorAll: () => hrefs.map((h) => ({ getAttribute: () => h })),
    });
    const page = el(['/lures/', '/brands/forest/']);
    const card = el(['https://www.amazon.co.jp/s?k=x', '/lures/forest-miu/?from=list'], page);
    const anchor = { parentElement: el(['https://www.amazon.co.jp/s?k=x'], card) };
    assert.equal(findLureSlugNear(anchor as unknown as Element), 'forest-miu');
    const lonely = { parentElement: el(['https://example.com/'], page) };
    assert.equal(findLureSlugNear(lonely as unknown as Element), null);
  });
});
