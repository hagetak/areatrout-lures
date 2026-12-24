/**
 * 記事の「AI っぽさ」を点数にする（0〜100。高いほど人が書いた文章に近い）。
 * AI を呼ばずに決定的に計算するので、生成ループの合否判定・PR 本文・コメント修正の返信で毎回使える。
 *
 * 見ていること（減点方式）:
 *  - AI がよく使う定型句（「〜と言えるでしょう」「いかがでしたか」「この記事では〜を解説します」など）
 *  - 文の長さが揃いすぎている（ばらつきが小さい）
 *  - 同じ文末（〜です。〜です。〜です。）が続く・偏る
 *  - 書き手の声（私・正直・私なら・〜なんですよね・心の声「」など）が少ない
 *  - 箇条書きばかり
 *  - 「〜かもしれません」「〜と考えられます」などのぼかしが多すぎる
 *
 * 合格の目安は HUMAN_SCORE_THRESHOLD（既定 70）。オーナーの手書き記事はおおむね 80 以上になる。
 */
export const HUMAN_SCORE_THRESHOLD = 70;

export interface AiScoreItem {
  key: string;
  label: string;
  penalty: number;
  detail: string;
  tip: string;
}

export interface AiScore {
  score: number;
  items: AiScoreItem[];
  stats: { chars: number; sentences: number; voicePer1000: number; lengthCv: number };
}

const STOCK_PHRASES = [
  'と言えるでしょう',
  '過言ではありません',
  'いかがでしたか',
  'いかがでしょうか',
  '総じて',
  '圧倒的',
  '究極の',
  '革命的',
  '至高の',
  '新次元',
  '劇的に',
  '至難の業',
  'を実現します',
  'を提供します',
  'という魅力があります',
  'を解説します',
  'をご紹介します',
  'この記事では',
  '本記事では',
  'について詳しく',
  'ことが重要です',
  '必見です',
  'してみてはいかが',
  '魅力的な選択肢',
  'バランスの取れた',
  '幅広いニーズ',
];

const VOICE_MARKERS: RegExp[] = [
  /私/g,
  /正直/g,
  /私なら/g,
  /なんですよね/g,
  /んですよね/g,
  /と思います/g,
  /と思いました/g,
  /調べてみ/g,
  /見ていると/g,
  /ちょっと/g,
  /かなり/g,
  /本当に/g,
  /個人的/g,
  /[…]{1,2}/g,
  /「[^」]{2,40}[？?！!…]」/g, // 心の声
  /気がします/g,
  /だと見ています/g,
  /すると吉/g,
];

const HEDGES = [/かもしれません/g, /と考えられます/g, /と言われています/g, /可能性があります/g, /場合があります/g];

const count = (text: string, r: RegExp) => (text.match(r) ?? []).length;

/** 本文だけを取り出す（見出し・埋め込み・コメント・空行を除く） */
function proseLines(markdown: string): { prose: string[]; listLines: number; contentLines: number } {
  const body = markdown.replace(/\r\n?/g, '\n').replace(/^\uFEFF?---\n[\s\S]*?\n---\n/, '');
  const prose: string[] = [];
  let listLines = 0;
  let contentLines = 0;
  for (const raw of body.split('\n')) {
    const t = raw.trim();
    if (!t || /^#{1,6}\s/.test(t) || t.startsWith('<!--') || t.startsWith('::')) continue;
    contentLines++;
    if (/^-\s/.test(t)) {
      listLines++;
      prose.push(t.replace(/^-\s+/, ''));
      continue;
    }
    prose.push(t.replace(/^[AQ][:：]\s*/, ''));
  }
  return { prose, listLines, contentLines };
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[。！？!?])/)
    .map((s) => s.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim())
    .filter((s) => s.length >= 4);
}

function endingOf(sentence: string): string {
  const s = sentence.replace(/[。！？!?」）)]+$/, '');
  return s.slice(-2);
}

export function scoreAiLikeness(markdown: string): AiScore {
  const { prose, listLines, contentLines } = proseLines(markdown);
  const text = prose.join('\n');
  const chars = text.replace(/\s/g, '').length || 1;
  const sentences = splitSentences(prose.filter((l) => /[。！？!?]$/.test(l) || l.length > 30).join(''));
  const items: AiScoreItem[] = [];
  const add = (item: AiScoreItem) => {
    if (item.penalty > 0) items.push({ ...item, penalty: Math.round(item.penalty) });
  };

  // 1. 定型句
  const stock = STOCK_PHRASES.filter((p) => text.includes(p));
  add({
    key: 'stock',
    label: 'AI の定型句',
    penalty: Math.min(30, stock.length * 6),
    detail: stock.map((p) => `「${p}」`).join('・'),
    tip: `定型句をやめて、書き手の言い方にする: ${stock.map((p) => `「${p}」`).join('・')}`,
  });

  // 2. 文の長さのばらつき
  const lens = sentences.map((s) => s.length);
  const mean = lens.reduce((a, b) => a + b, 0) / (lens.length || 1);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / (lens.length || 1));
  const cv = mean ? sd / mean : 0;
  if (lens.length >= 8) {
    add({
      key: 'uniform',
      label: '文の長さが揃いすぎ',
      penalty: cv < 0.45 ? Math.min(15, (0.45 - cv) * 60) : 0,
      detail: `ばらつき ${cv.toFixed(2)}（0.45 以上が目安）`,
      tip: '短い一言（「正直なめてました。」など）と、長めの説明を混ぜて、文の長さに強弱をつける',
    });
  }

  // 3. 文末の単調さ
  const endings = sentences.map(endingOf);
  let run = 1;
  let maxRun = 1;
  for (let i = 1; i < endings.length; i++) {
    run = endings[i] === endings[i - 1] ? run + 1 : 1;
    maxRun = Math.max(maxRun, run);
  }
  const freq = new Map<string, number>();
  for (const e of endings) freq.set(e, (freq.get(e) ?? 0) + 1);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
  const topRatio = top && endings.length ? top[1] / endings.length : 0;
  add({
    key: 'endings',
    label: '文末が単調',
    penalty: Math.min(15, Math.max(0, maxRun - 2) * 3 + (topRatio > 0.45 ? (topRatio - 0.45) * 40 : 0)),
    detail: `同じ文末が最大 ${maxRun} 回連続、最多の文末「${top?.[0] ?? ''}」が ${(topRatio * 100).toFixed(0)}%`,
    tip: '「〜です」「〜ます」ばかりにせず、「〜なんですよね」「〜と思います」「〜でした」「体言止め」などを混ぜる',
  });

  // 4. 書き手の声
  const voice = VOICE_MARKERS.reduce((n, r) => n + count(text, r), 0);
  const voicePer1000 = (voice / chars) * 1000;
  add({
    key: 'voice',
    label: '書き手の声が少ない',
    penalty: voicePer1000 < 8 ? Math.min(30, (8 - voicePer1000) * 4) : 0,
    detail: `1,000 字あたり ${voicePer1000.toFixed(1)}（8 以上が目安）`,
    tip: '見立て（「私なら〜」「正直〜」「〜だと見ています」）、心の声（「え、こんなに違うの…？」）、調べた体（「調べてみると〜」）を各見出しに入れる',
  });

  // 5. 箇条書きの多さ
  const listRatio = contentLines ? listLines / contentLines : 0;
  add({
    key: 'list',
    label: '箇条書きが多い',
    penalty: listRatio > 0.4 ? Math.min(10, (listRatio - 0.4) * 40) : 0,
    detail: `本文の行の ${(listRatio * 100).toFixed(0)}% が箇条書き`,
    tip: '箇条書きは「理由を数える」場面だけにして、残りは自分の言葉の段落にする',
  });

  // 6. ぼかしの多さ
  const hedges = HEDGES.reduce((n, r) => n + count(text, r), 0);
  const hedgePer1000 = (hedges / chars) * 1000;
  add({
    key: 'hedge',
    label: 'ぼかしが多い',
    penalty: hedgePer1000 > 3 ? Math.min(10, (hedgePer1000 - 3) * 4) : 0,
    detail: `1,000 字あたり ${hedgePer1000.toFixed(1)}（3 以下が目安）`,
    tip: 'データから言えることは言い切る（「〜かもしれません」を減らし、「私なら〜にします」と書く）',
  });

  const score = Math.max(0, 100 - items.reduce((n, i) => n + i.penalty, 0));
  return { score, items, stats: { chars, sentences: sentences.length, voicePer1000, lengthCv: cv } };
}

/** 書き直しの指示（プロンプトに渡す） */
export function aiScoreFeedback(s: AiScore): string {
  if (!s.items.length) return '';
  return [
    `AI っぽさの点数が ${s.score} 点でした（${HUMAN_SCORE_THRESHOLD} 点以上が合格）。次を直してください:`,
    ...s.items.sort((a, b) => b.penalty - a.penalty).map((i) => `- ${i.label}（-${i.penalty}、${i.detail}）: ${i.tip}`),
  ].join('\n');
}

/** PR 本文・返信用の1行 */
export function aiScoreLine(s: AiScore): string {
  const worst = [...s.items].sort((a, b) => b.penalty - a.penalty).slice(0, 3);
  return `${s.score} 点${s.score >= HUMAN_SCORE_THRESHOLD ? '（合格）' : '（基準未達）'}${
    worst.length ? `。減点: ${worst.map((i) => `${i.label} -${i.penalty}`).join('、')}` : ''
  }`;
}
