import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { HUMAN_SCORE_THRESHOLD, aiScoreFeedback, scoreAiLikeness } from './articleAiScore';

const fm = '---\ntitle: t\n---\n';

const aiLike =
  fm +
  [
    '## はじめに',
    'この記事では、ゲーミングマウスパッドの選び方について詳しく解説します。',
    'マウスパッドはゲームのパフォーマンスに大きく影響します。素材にはさまざまな種類があります。サイズも重要な要素です。',
    '## 素材',
    '布製は止めやすい特徴があります。ガラス製は滑りやすい特徴があります。ハード製は耐久性に優れています。',
    '布製は価格帯も幅広いです。ガラス製は高価な傾向があります。どちらも魅力的な選択肢です。',
    '## まとめ',
    '総じて、自分に合ったマウスパッドを選ぶことが重要です。いかがでしたか。',
  ].join('\n\n');

const humanLike =
  fm +
  [
    '在宅勤務の合間に、ふとデスクのマウスパッドが気になって調べ始めました。',
    '## 結論から言うと、迷ったら布です',
    '正直、最初はガラス一択だと思っていたんですよね。でも調べてみると、布のほうが合う人がかなり多い。',
    '「え、こんなに違うの…？」と思ったのが、止めやすさの差です。VALORANT で止めて撃つ場面が多いなら、私なら布のコントロール寄りを選びます。',
    '## ガラスが合う人',
    'ローセンシで腕を大きく振る人。これは言い切っていいと思います。',
    'レビューを見ていると、手汗が多い人には合わないという声が多くて、表面の硬さを見ても納得です。私も夏場はアームカバーがほしくなるタイプなので、ちょっと気になります。',
    '## さいごに',
    '今回の学びは、スペック表だけでは決めきれないということ。参考になれば嬉しいです。',
  ].join('\n\n');

describe('scoreAiLikeness', () => {
  test('flags stock phrases, monotone endings and missing voice', () => {
    const s = scoreAiLikeness(aiLike);
    assert.ok(s.score < HUMAN_SCORE_THRESHOLD, `score ${s.score}`);
    const keys = s.items.map((i) => i.key);
    assert.ok(keys.includes('stock'));
    assert.ok(keys.includes('voice'));
    assert.match(aiScoreFeedback(s), /直してください/);
  });

  test('passes text written in the persona voice', () => {
    const s = scoreAiLikeness(humanLike);
    assert.ok(s.score >= HUMAN_SCORE_THRESHOLD, `score ${s.score}: ${JSON.stringify(s.items)}`);
  });

  test('ignores headings, embeds and comments', () => {
    const s = scoreAiLikeness(fm + '## この記事では\n\n::compare[a,b]\n\n<!-- 一次体験: いかがでしたか -->\n');
    assert.equal(s.items.find((i) => i.key === 'stock'), undefined);
  });
});
