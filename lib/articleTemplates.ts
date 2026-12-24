/**
 * 記事の流れ（構成）の型。全記事が同じ起承転結にならないよう、記事ごとに「流れ」「書き出し」「締め」を変える。
 * 大きなテンプレートではなく、AI への短い指示。組み合わせは記事案を整えるとき（normalizeTopics）に、
 * 同じ実行の中でなるべく被らないように決める。
 */
import type { ArticleType } from './articleBrief';

export interface StructurePattern {
  id: string;
  name: string;
  fits: readonly ArticleType[];
  flow: string; // 見出しの並べ方
  faq: boolean; // 最後に FAQ を付けるか
}

export const STRUCTURES: readonly StructurePattern[] = [
  {
    id: 'conclusion-first',
    name: '結論ファースト',
    fits: ['versus', 'best-for', 'category', 'brand-guide'],
    flow: '最初の見出しで結論（どれを選ぶか・どう選ぶか）を言い切る → 理由を数えて1つずつ見出しにする → 向かない人・気をつけたい点 → 短い締め。',
    faq: true,
  },
  {
    id: 'worry-to-answer',
    name: '迷いから入る',
    fits: ['versus', 'best-for', 'category'],
    flow: '読者が迷っている場面（「〇〇と〇〇、どっちがいいんだろう…」）から始める → 迷いの原因を分解 → 比べる軸を決める → 軸ごとに比べる → 最後に答え。結論は後半まで取っておく。',
    faq: false,
  },
  {
    id: 'mistakes',
    name: 'よくある失敗と対策',
    fits: ['best-for', 'category', 'versus'],
    flow: '「選ぶときにやりがちな失敗」を3〜5個、見出しにして並べる（①②…）。それぞれに【対策】の箇条書きを付ける。最後に、失敗しない選び方を短くまとめる。',
    faq: true,
  },
  {
    id: 'scenes',
    name: '使う場面別',
    fits: ['best-for', 'category', 'brand-guide'],
    flow: '使う場面（放流直後・日中のスレた時間帯・夕マヅメ、ポンドとストリーム、表層〜ボトムのレンジ、季節など）ごとに見出しを立て、場面ごとに合うルアーと理由を書く。総論は最後に少しだけ。',
    faq: false,
  },
  {
    id: 'qa',
    name: 'Q&A 形式',
    fits: ['versus', 'category', 'best-for', 'brand-guide'],
    flow: '短い導入のあと、本文をすべて「### Q: 〇〇？」の問いと答えで進める（## 見出しは話題のまとまりごとに2〜3個）。読者が実際に聞きそうな順に並べる。別の FAQ は付けない。',
    faq: false,
  },
  {
    id: 'column',
    name: 'コラム（語り）',
    fits: ['category', 'brand-guide', 'best-for'],
    flow: '調べていて気づいたこと・考えたことを、ひとつの話として語る。見出しは少なめ（3〜4個）で、各見出しの中身は長めの段落。データは話の裏付けとして途中で出す。最後に「私ならこうする」で締める。',
    faq: false,
  },
  {
    id: 'spec-then-feel',
    name: '数字から読み解く',
    fits: ['versus', 'brand-guide', 'category'],
    flow: 'まず数字（自重・全長・浮力・潜行レンジ・件数）を並べて見せる → 「この数字だとこう感じやすい」を項目ごとに読み解く → エンジニアらしく、選び方をフローにする（「〇〇なら A、そうでなければ B」）。',
    faq: true,
  },
];

export const OPENINGS: readonly string[] = [
  '近況・身の回りの一言から入り、本題につなぐ（具体的な出来事は作らない）',
  'いきなり結論から入る（「結論から言うと、〜です。」）',
  '読者への問いかけから入る（「〇〇で迷っていませんか？私も〜」）',
  '心の声から入る（「え、こんなに違うの…？」と調べていて思ったこと）',
  '数字の意外さから入る（データで目を引く1文）',
];

export const ENDINGS: readonly string[] = [
  '「〜の参考になれば嬉しいです。」で締める',
  '読者への問いかけで締める（「〇〇派の方、コメントで教えてください。」）',
  '次の記事につなぐ（「〇〇は別の記事でまとめる予定です。」）',
  '「私ならこうする」の一言で短く締める（まとめの見出しは作らない）',
  '学び・反省で締める（「今回の学びはここです。」）',
];

export interface ArticleStyleChoice {
  structure: string; // STRUCTURES の id
  opening: number; // OPENINGS の番号
  ending: number; // ENDINGS の番号
}

export function getStructure(id: string | undefined): StructurePattern {
  return STRUCTURES.find((s) => s.id === id) ?? STRUCTURES[0];
}

/**
 * 同じ実行の中で、流れ・書き出し・締めがなるべく被らないように選ぶ。
 * AI が希望した流れ（preferred）がその記事の種類に合い、まだ使われていなければそれを使う。
 */
export function pickStyles(
  items: { type: ArticleType; preferred?: string }[],
  seed = 0
): ArticleStyleChoice[] {
  const used = new Map<string, number>();
  return items.map((item, i) => {
    const candidates = STRUCTURES.filter((s) => s.fits.includes(item.type));
    const pool = candidates.length ? candidates : [STRUCTURES[0]];
    const leastUsed = Math.min(...pool.map((s) => used.get(s.id) ?? 0));
    const preferred = pool.find((s) => s.id === item.preferred && (used.get(s.id) ?? 0) === leastUsed);
    const fallback = pool.filter((s) => (used.get(s.id) ?? 0) === leastUsed);
    const chosen = preferred ?? fallback[(i + seed) % fallback.length];
    used.set(chosen.id, (used.get(chosen.id) ?? 0) + 1);
    return {
      structure: chosen.id,
      opening: (i + seed) % OPENINGS.length,
      ending: (i * 2 + seed + 1) % ENDINGS.length,
    };
  });
}

export function styleInstruction(choice: ArticleStyleChoice): string {
  const s = getStructure(choice.structure);
  return [
    `# この記事の流れ（「${s.name}」。ほかの記事と同じ起承転結にしないため、必ずこの流れで書く）`,
    `- 流れ: ${s.flow}`,
    `- 書き出し: ${OPENINGS[choice.opening % OPENINGS.length]}`,
    `- 締め: ${ENDINGS[choice.ending % ENDINGS.length]}`,
    s.faq ? '- 最後に faqs を2〜4個付ける' : '- faqs は空の配列にする（この流れでは FAQ を付けない）',
  ].join('\n');
}
