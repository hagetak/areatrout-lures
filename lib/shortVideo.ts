import { createHash } from 'node:crypto';

/**
 * ショート動画生成（scripts/short-video/）の純粋なロジック。
 * Issue 本文の読み取り・コメント履歴の解釈・作るか相談するかの判定・図解カードと素材の検証・
 * 字幕のバランス分割・SSML 変換・時間配分を扱う。
 * ネットワークや ffmpeg には触れないので、ここはユニットテストで確かめる（lib/shortVideo.test.ts）。
 */

/** slide: Veo を使わない（安い） / veo: Veo を上限本数まで混ぜる（ハイブリッド） */
export type VideoMode = 'slide' | 'veo';

/** `/video` コマンド。review: 台本を見て判断 / go: 相談せずに作る / as-is: 書いた台本をそのまま使う */
export type VideoCommand = 'review' | 'go' | 'as-is';

/** 役割固定の効果音（assets/se/*.mp3） */
export const SE_TYPES = ['impact', 'whoosh', 'click', 'decide'] as const;
export type SeType = (typeof SE_TYPES)[number];

/** エリアトラウトルアー図鑑向け データ図解カードテンプレート（HTML/SVG を Playwright で描画。静止または CSS アニメーション） */
export const CARD_TEMPLATES = ['vs-depth', 'range-fit', 'data-stat', 'summary-table'] as const;
export type CardTemplate = (typeof CARD_TEMPLATES)[number];

/** 図解カードで扱う浮力タイプ */
export const CARD_BUOYANCIES = ['floating', 'suspending', 'slow-sinking', 'sinking', 'heavy-sinking'] as const;
export type CardBuoyancy = (typeof CARD_BUOYANCIES)[number];

/** 図解カードで描くルアーの形 */
export const CARD_SHAPES = ['spoon', 'crank', 'minnow', 'vibration'] as const;
export type CardShape = (typeof CARD_SHAPES)[number];

/** 魚の活性（range-fit カード用。放流直後・高活性 / 通常 / スレ・低活性） */
export const CARD_ACTIVITIES = ['high', 'normal', 'low'] as const;
export type CardActivity = (typeof CARD_ACTIVITIES)[number];

/**
 * 1. vs-depth（ポンドの水中断面で2つのルアーの浮力・泳層・沈下を対比するアニメーション図）
 * F / SP / SS / S / HS の泳層・沈下軌道・スペックを並べて見せる（例: 1.0g vs 2.4g のスプーン、F vs SS のクランク）。
 */
export interface VsDepthCard {
  template: 'vs-depth';
  /** カード見出し（例: 同じクランクでも F と SS で泳層が違う） */
  title?: string;
  leftLabel: string;
  /** 左側のルアーの形（既定 minnow） */
  leftShape?: CardShape;
  leftSub?: string;
  leftBuoyancy: CardBuoyancy;
  /** 左側のスペック短表記（例: 30mm / 2.5g、1.6g） */
  leftSpec?: string;
  /** 左側の泳層・潜行深度表記（例: 表層〜0.5m） */
  leftDepth?: string;
  /** 左側のルアー画像（/images/lures/... など） */
  leftImage?: string;
  rightLabel: string;
  /** 右側のルアーの形（既定 minnow） */
  rightShape?: CardShape;
  rightSub?: string;
  rightBuoyancy: CardBuoyancy;
  /** 右側のスペック短表記（例: 30mm / 2.8g、2.4g） */
  rightSpec?: string;
  /** 右側の泳層・潜行深度表記（例: 中層〜ボトム） */
  rightDepth?: string;
  /** 右側のルアー画像（/images/lures/... など） */
  rightImage?: string;
  /** どちらを強調するか（既定 both） */
  highlight?: 'both' | 'left' | 'right';
}

/**
 * 2. range-fit（ポンドの水深と魚の活性に対して、ルアーの泳層（潜行深度）が合うかを可視化する断面図）
 */
export interface RangeFitCard {
  template: 'range-fit';
  /** カード見出し（例: 水深1.5mのポンド × 2.4gスプーン） */
  title?: string;
  /** 釣り場・ポイントのラベル（例: 水深1.5mのポンド / ストリームエリアの流れ込み / 足元のかけ上がり） */
  fieldLabel: string;
  /** 想定水深（cm。例: 80 / 150 / 250） */
  waterDepthCm: number;
  /** 魚の活性（high: 放流直後・高活性 / normal: 通常 / low: スレ・低活性） */
  activity: CardActivity;
  /** ルアー名・タイプ名（例: 2.4g スプーン / クランク 30SS） */
  lureLabel: string;
  /** ルアーの形（既定はカテゴリに合わせて AI が選ぶ。省略時 spoon） */
  shape?: CardShape;
  /** 全長 mm（スプーンなどで非公表なら省略） */
  lengthMm?: number;
  /** 自重 g（例: 1.6） */
  weightG: number;
  /** 浮力タイプ（スプーン・メタルバイブは sinking） */
  buoyancy: CardBuoyancy;
  /** 泳層の浅側 cm（例: 30） */
  depthMinCm: number;
  /** 泳層の深側 cm（例: 90） */
  depthMaxCm: number;
  /** 下部の補足メモ */
  note?: string;
}

/** 3. data-stat（実測集計データのアニメーション棒グラフ） */
export interface DataStatCard {
  template: 'data-stat';
  /** カード見出し（例: 掲載スプーンのウエイト分布） */
  title: string;
  /** 大きく見せる主役数値（例: 22% / 46本） */
  bigNumber: string;
  /** 主役数値の補足ラベル */
  bigLabel: string;
  /** 横棒グラフ（2〜4本） */
  bars: { label: string; value: number; display: string; accent?: boolean }[];
  /** 出典・集計日など */
  footnote?: string;
}

/** 4. summary-table（保存用：条件別の早見表） */
export interface SummaryTableCard {
  template: 'summary-table';
  /** カード見出し（例: 保存用：時間帯別スプーンのウエイト早見表） */
  title: string;
  /** 条件別の早見表（2〜4行） */
  rows: { condition: string; pick: string; note?: string }[];
  /** サイト内検索フレーズ（例: エリアトラウトルアー図鑑 スプーン 1.0g） */
  searchHint?: string;
}

export type CardSpec = VsDepthCard | RangeFitCard | DataStatCard | SummaryTableCard;

/** シーン（ビート）の映像の素材 */
export type SceneSource =
  /** サイトのページをスマホ表示で撮影し、スクロールして見せる */
  | { kind: 'page'; path: string }
  /** 人が用意した画像・動画（Issue に添付したもの、サイト内の画像、または Cloud Storage のバケット内） */
  | { kind: 'media'; url: string }
  /** Veo で生成する映像（prompt: 英語の指示。description: 素材ライブラリに残す日本語の説明） */
  | { kind: 'veo'; prompt: string; description?: string }
  /** データ図解カード（水中VS断面図・ポンドの泳層適合図・実測集計グラフ・保存用早見表） */
  | { kind: 'card'; card: CardSpec };

export interface VideoScene {
  source: SceneSource;
  /** このビートで読み上げる文（字幕にもなる） */
  line: string;
  /** 画面に出す短い要約テロップ（全角15文字以内。図解カード時は省略） */
  telop?: string;
  /** page のとき、画面の上のほうに出す見出し・要素の文字（例: 「基本スペック」「サイズ・ウエイト展開」）。px より確実 */
  focus?: string;
  /** page のとき、撮影前にスクロールする量（CSS px）。focus があれば、その位置からの追加の移動量 */
  scrollY?: number;
  /** page のとき、映像をゆっくり下にパンするか（既定 true。false なら静止で見せる） */
  pan?: boolean;
  /** 映像（動画・Veo・画像）の上に重ねる画像（ルアー画像・添付画像）。背景を使い回し、中身だけ変えるため */
  overlay?: string;
  /** このビートの冒頭で鳴らす効果音（1動画あたり最大6回まで） */
  se?: SeType;
  /** このビートの直前に挟む無音ブレイク（秒。中盤の条件反転直前に 0.25〜0.30 秒入れると効果的） */
  pauseBefore?: number;
}

// ---------------------------------------------------------------------------
// 尺と構成のルール（YouTube Shorts / TikTok / Instagram Reels 共通で 20〜26 秒に収める）

/** ビート（カット）数の目安（6ビート基準・5〜8ビートでテンポよく判定を進める） */
export const SCENE_COUNT = 6;
export const SCENE_RANGE: [number, number] = [5, 8];

/**
 * 構成の型（5パターン。エリアトラウトルアー図鑑向けに特化）。
 * すべて「フック→根拠/比較→中盤の条件反転（無音ブレイク）→判定＋保存資産→二択/検索」の流れ。
 * 人が台本の「### 構成」で指定してもよい（旧名「比較」「お悩み解決」「1製品深掘り」「目的別おすすめ」も互換で受ける）。
 */
export const VIDEO_FORMATS = [
  {
    id: 'compare',
    label: '二択判定',
    aliases: ['比較', 'versus'],
    when: '「スプーン vs クランク」「1.0g vs 1.6g」「クランクの F vs SS」「派手色 vs 地味色」など2択で迷うアングラーが、20秒で今の状況に合う方を判定できるようにする',
    roles: [
      'フック（0〜2秒）: 未解決の二択・対比を即提示（挨拶なし）',
      '基準・片側の強み: まず一方の自重・浮力・泳ぎの特徴と向く状況（活性・泳層）',
      'もう一方の特徴: 対比軸での明確な違い（沈下速度・泳層・アピールの強さ）',
      '中盤の条件反転（無音ブレイク）: 「でも放流直後／スレた午後なら逆」と状況で結論をひっくり返す',
      '判定・保存まとめ: 活性・時間帯別の早見表で結論をひと目で整理',
      '二択の問いかけ + 検索導線: 3秒で答えられる二択または「〈サイト名〉」での具体的な絞り込み検索で締める',
    ],
  },
  {
    id: 'trouble',
    label: '症状→処方',
    aliases: ['お悩み解決'],
    when: '「放流後しばらくして急に釣れなくなった」「追うけど食わない」「ボトムでバイトが出ない」「アタリはあるのに乗らない」など管理釣り場の悩みから原因と対策を特定する',
    roles: [
      'フック（0〜2秒）: 具体的な現場の失敗・悩みを突き刺す（「それ、腕より先にウエイトを見て」）',
      '原因の特定: なぜ起きるかを自重・泳層・アピールの強さ・カラーなど構造化データで2択に絞る',
      'セルフチェック: アングラーが今の活性・泳層・巻き速度を当てはめる基準',
      '中盤の条件反転（無音ブレイク）: 「ただし〇〇な場合は逆効果」と例外・落とし穴を示す',
      '処方・保存まとめ: 症状→選ぶべきルアー種別・ウエイト・カラー系統の早見表',
      '問いかけ + 検索導線: 自分の定番を聞く二択または「〈サイト名〉」での絞り込み方法で締める',
    ],
  },
  {
    id: 'data',
    label: 'データ分布',
    aliases: [],
    when: '掲載ルアーの実測集計データ（種別・ウエイト・フック仕様・カラー系統）から「実は少数派」「条件で絞るとここまで減る」という意外な数字を軸に選び方を示す',
    roles: [
      'フック（0〜2秒）: 実データから算出した意外な割合・本数（「掲載◯◯本中、△△はたった◯本」）',
      '全体像: 種別・ウエイト帯・浮力・カラー系統などの分布で見える定番ゾーン',
      '絞り込み①: 1つ目の条件で候補がどう絞られるか',
      '中盤の条件反転（無音ブレイク）: 「でも〇〇を優先すると候補が一気に変わる」',
      '結論・保存まとめ: 条件別の狙い目スペック表',
      '問いかけ + 検索導線: 「〈サイト名〉」で自分の条件を絞る検索フレーズで締める',
    ],
  },
  {
    id: 'field',
    label: '泳層・ウエイト判定',
    aliases: ['レンジ判定', '泳層判定', 'ウエイト判定', '河川規模', 'sizing', '実寸・サイズ判定'],
    when: 'ポンドの水深と魚がいる泳層（表層・中層・ボトム）に対して、スプーンのウエイトやクランクの潜行深度・浮力が合うかを断面図と数値で判定する',
    roles: [
      'フック（0〜2秒）: 泳層に対する失敗回避の問い（「中層の魚に2.4g、速すぎ？」）',
      '泳層の確認: 自重・浮力・潜行深度と水深・魚のいる層の関係を具体的に見せる',
      '活性別の目安: 放流直後・通常・スレた時間帯で必要なウエイト・巻き速度',
      '中盤の条件反転（無音ブレイク）: 「ただしカウントダウンやロッド角度で逆転する」',
      '泳層別目安表（保存用）: 表層／中層／ボトム別の推奨ウエイト・種別・浮力表',
      '問いかけ + 検索導線: よく行く釣り場の水深や定番ウエイトを聞く問いや「〈サイト名〉」の条件絞り込みで締める',
    ],
  },
  {
    id: 'caution',
    label: '買う前の注意',
    aliases: ['1製品深掘り', 'deep-dive', '目的別おすすめ', 'pick'],
    when: '定番・注目ルアーの「買う前に知っておくべき注意点・向く状況／向かない状況（活性・泳層・フック仕様）」を構造化データから正直に伝える',
    roles: [
      'フック（0〜2秒）: ルアー名＋買う前に知るべき注意点・評判とのギャップ',
      'スペックの核: 種別・ウエイト展開・浮力・標準フック・カラー展開の実データ',
      '向くアングラー・状況: どんな活性・泳層・巻き方（デッドスロー／リフト&フォール）に刺さるか',
      '中盤の条件反転（無音ブレイク）: 「逆に〇〇な状況や使い方は注意」と弱点・落とし穴',
      '代替・条件別まとめ: 合う場面／合わない場面の早見表',
      '問いかけ + 検索導線: よく使うウエイト・カラーを聞く二択や「〈サイト名〉」での比較導線で締める',
    ],
  },
] as const;
export type VideoFormatId = (typeof VIDEO_FORMATS)[number]['id'];
export const DEFAULT_FORMAT: VideoFormatId = 'compare';

/** 構成の id・表示名・旧名（「比較」「1製品深掘り」など）から、構成を探す */
export function findFormat(text: string | undefined): (typeof VIDEO_FORMATS)[number] | undefined {
  const t = text?.trim().toLowerCase();
  if (!t) return undefined;
  return (
    VIDEO_FORMATS.find((f) => f.id === t || f.label === t || f.aliases.some((a) => a.toLowerCase() === t)) ??
    VIDEO_FORMATS.find((f) => t.includes(f.label.toLowerCase()) || f.aliases.some((a) => t.includes(a.toLowerCase())) || t.includes(f.id))
  );
}

export const formatOf = (id: string | undefined) => findFormat(id) ?? VIDEO_FORMATS[0];

/** 二択判定型のビートの役割 */
export const SCENE_ROLES = VIDEO_FORMATS[0].roles;
/** ナレーションの合計文字数（Cloud TTS 1.15 倍速＋間で約 20〜25 秒） */
export const TOTAL_CHARS: [number, number] = [95, 140];
/** 1ビートのナレーションの文字数（短文でテンポよく切る。6ビート時は平均18〜22文字） */
export const SCENE_CHARS: [number, number] = [8, 28];
/** テロップの最大文字数（スマホで1行に収まる） */
export const TELOP_MAX = 15;

/** 台本が尺・構成のルールを満たしているかを調べ、満たしていない点を返す（空なら OK） */
export function checkPlanLength(plan: Pick<ShortVideoPlan, 'scenes'>, closingText?: string): string[] {
  const issues: string[] = [];
  const last = plan.scenes[plan.scenes.length - 1]?.line ?? '';
  if (closingText && !last.replace(/\s/g, '').includes(closingText.replace(/\s/g, ''))) {
    issues.push(`ビート${plan.scenes.length}のナレーションが締めの一文「${closingText}」で終わっていない`);
  }
  if (plan.scenes.length < SCENE_RANGE[0] || plan.scenes.length > SCENE_RANGE[1]) {
    issues.push(`ビート数が ${plan.scenes.length}（${SCENE_RANGE[0]}〜${SCENE_RANGE[1]} にする）`);
  }
  const total = plan.scenes.reduce((a, s) => a + [...s.line.trim()].length, 0);
  if (total < TOTAL_CHARS[0] || total > TOTAL_CHARS[1]) {
    issues.push(`ナレーションの合計が ${total} 文字（${TOTAL_CHARS[0]}〜${TOTAL_CHARS[1]} 文字にする）`);
  }
  plan.scenes.forEach((s, i) => {
    const n = [...s.line.trim()].length;
    if (n < SCENE_CHARS[0] || n > SCENE_CHARS[1]) {
      issues.push(`ビート${i + 1}のナレーションが ${n} 文字（${SCENE_CHARS[0]}〜${SCENE_CHARS[1]} 文字にする）`);
    }
    const t = [...(s.telop ?? '')].length;
    if (t > TELOP_MAX) issues.push(`ビート${i + 1}のテロップが ${t} 文字（${TELOP_MAX} 文字以内にする）`);
  });
  return issues;
}

/** サイト画面（page）が最低1ビート含まれているか */
export function hasSitePage(plan: Pick<ShortVideoPlan, 'scenes'>): boolean {
  return plan.scenes.some((s) => s.source.kind === 'page');
}

/** サイト画面が1ビートも含まれていない場合の必須修正メッセージ（含まれていれば空） */
export function sitePageIssues(plan: Pick<ShortVideoPlan, 'scenes'>): string[] {
  return hasSitePage(plan)
    ? []
    : ['サイト画面（page）が1ビートも含まれていない（メインはサイトのため、最低1ビートはサイト画面—できれば締めのセリフとともにトップ / の比較・絞り込み UI—を自然な位置に入れる）'];
}

// ---------------------------------------------------------------------------
// 生成前ゲート（読み辞書・素材ルール・数値の出典・画面とナレーションの一致）

/** 1. 読み辞書：難読語が、読み辞書にも台本の読み指定にもないまま使われていないか */
export function checkDifficultWordReadings(
  plan: Pick<ShortVideoPlan, 'scenes'>,
  readings?: [string | RegExp, string][] | GlossaryTerm[]
): string[] {
  const issues: string[] = [];
  plan.scenes.forEach((s, i) => {
    const unread = unreadDifficultWords(s.line, readings);
    if (unread.length > 0) {
      issues.push(
        `ビート${i + 1}: 難読語「${unread.join('、')}」の読みが読み辞書にない（用語集に足すか、台本の readings で読みを指定する）`
      );
    }
  });
  return issues;
}

/** 2. 素材：製品画像だけを使い、ロゴ・パッケージの画像を単独で使っていないか */
export function checkAssetUsage(plan: Pick<ShortVideoPlan, 'scenes'>): string[] {
  const issues: string[] = [];
  plan.scenes.forEach((s, i) => {
    const n = i + 1;
    if (s.source.kind === 'media' && isForbiddenSoloAsset(s.source.url)) {
      issues.push(`ビート${n}: 素材にロゴかパッケージの画像が単独で使われている（「${s.source.url}」）。素材はルアーの製品画像だけにする`);
    }
    if (s.overlay && isForbiddenSoloAsset(s.overlay)) {
      issues.push(`ビート${n}: 重ねる画像にロゴかパッケージの画像が使われている（「${s.overlay}」）。製品画像だけにする`);
    }
    if (s.source.kind === 'card' && s.source.card.template === 'vs-depth') {
      const card = s.source.card;
      if (isForbiddenSoloAsset(card.leftImage)) issues.push(`ビート${n}: vs-depth カードの左の画像がロゴかパッケージ（「${card.leftImage}」）`);
      if (isForbiddenSoloAsset(card.rightImage)) issues.push(`ビート${n}: vs-depth カードの右の画像がロゴかパッケージ（「${card.rightImage}」）`);
    }
  });
  return issues;
}

/** 別々に数えた数（モデル数と重さ・カラーの展開数など）を足したり混ぜたりしている表現 */
const NUMBER_CONFUSION_RE =
  /(?:合算|モデル数.*(?:バリエーション|カラー|ウエイト).*合計|全\s*\d+\s*(?:件|本|モデル)の(?:バリエーション|カラー|展開)|(?:バリエーション|カラー展開|ウエイト展開)\s*\d+\s*(?:本|モデル))/;

/** 3. 数値：別のカウントを混ぜていないか、data-stat カードに出典（何を数えたか）があるか */
export function checkDataStatNumberFields(plan: Pick<ShortVideoPlan, 'scenes'>): string[] {
  const issues: string[] = [];
  plan.scenes.forEach((s, i) => {
    const n = i + 1;
    if (NUMBER_CONFUSION_RE.test(`${s.line} ${s.telop ?? ''}`)) {
      issues.push(`ビート${n}: 別々に数えた数を足すか混ぜている（モデル数と展開数などは混ぜない。何を数えた数かを書く）`);
    }
    if (s.source.kind === 'card' && s.source.card.template === 'data-stat') {
      const footnote = s.source.card.footnote?.trim();
      if (!footnote || !/(?:出典|集計|データ|掲載|モデル|本数|比率|図鑑)/.test(footnote)) {
        issues.push(`ビート${n}: data-stat カードに出典がない（footnote に、何を数えた数かを書く）`);
      }
    }
  });
  return issues;
}

/** 4. 画面とナレーション：図解カードの話題とナレーションが合っているか */
export function checkVisualNarrationMatch(plan: Pick<ShortVideoPlan, 'scenes'>): string[] {
  const issues: string[] = [];
  plan.scenes.forEach((s, i) => {
    if (s.source.kind !== 'card') return;
    const n = i + 1;
    const card = s.source.card;
    const line = s.line;
    if (card.template === 'vs-depth') {
      const re = /(?:浮力|レンジ|層|深|沈|シンキング|フローティング|サスペンド|潜|水深|泳|底|ボトム|表層|中層|フォール)/;
      if (!re.test(line) && !re.test(card.title ?? '')) {
        issues.push(`ビート${n}: vs-depth カードなのに、ナレーションが浮力・泳層・沈み方に触れていない`);
      }
    } else if (card.template === 'range-fit') {
      const re = /(?:泳層|レンジ|表層|中層|ボトム|底|水深|巻き|速度|スロー|活性|重さ|自重|g|グラム|mm|ミリ)/i;
      if (!re.test(line) && !re.test(card.title ?? '')) {
        issues.push(`ビート${n}: range-fit カードなのに、ナレーションが泳層・重さ・巻き方に触れていない`);
      }
    }
  });
  return issues;
}

export interface PreGenerationGateOptions {
  readings?: [string | RegExp, string][] | GlossaryTerm[];
}

/** 動画にする前の必須ゲート（読み辞書・素材・数値・画面とナレーション）。指摘を文字列で返す */
export function checkPreGenerationGates(plan: Pick<ShortVideoPlan, 'scenes'>, opts?: PreGenerationGateOptions): string[] {
  return [
    ...checkDifficultWordReadings(plan, opts?.readings),
    ...checkAssetUsage(plan),
    ...checkDataStatNumberFields(plan),
    ...checkVisualNarrationMatch(plan),
  ];
}

/**
 * 最後のビートがサイトページのとき、トップ（比較・絞り込みの画面）を見せる。
 * AI がほかのページにしていたら ctaPage に差し替える（図解カード・Veo・素材のビートはそのまま）。as-is では使わない
 */
export function routeCtaScene(plan: ShortVideoPlan, ctaPage: { path: string; focus?: string }): { plan: ShortVideoPlan; note?: string } {
  const last = plan.scenes[plan.scenes.length - 1];
  if (!last || last.source.kind !== 'page' || last.source.path === ctaPage.path) return { plan };
  const from = last.source.path;
  const scenes = [...plan.scenes.slice(0, -1), { ...last, source: { kind: 'page' as const, path: ctaPage.path }, focus: ctaPage.focus, scrollY: undefined }];
  return { plan: { ...plan, scenes }, note: `締めのビートは ${from} ではなく、サイトのトップ（${ctaPage.path}）を見せるようにしました` };
}

/**
 * スクロール量が書かれていないページのビートに、既定のスクロール量を入れる。
 * 直前と同じページなら +350px（先頭に戻らず続きを見せる）、違うページなら 0。pan: false なら 0 固定。
 */
export function fillScrollOffsets<T extends Pick<VideoScene, 'source' | 'scrollY' | 'focus' | 'pan'>>(scenes: T[], step = 350): T[] {
  const out: T[] = [];
  scenes.forEach((s, i) => {
    if (s.source.kind !== 'page' || typeof s.scrollY === 'number' || s.focus) {
      out.push(s);
      return;
    }
    if (s.pan === false) {
      out.push({ ...s, scrollY: 0 });
      return;
    }
    const prev = out[i - 1];
    const same = prev && prev.source.kind === 'page' && s.source.kind === 'page' && prev.source.path === s.source.path;
    out.push({ ...s, scrollY: same ? (prev.scrollY ?? 0) + step : 0 });
  });
  return out;
}

/** 締めの一文の選択肢（scripts/short-video/config.ts の SITE.closings） */
export interface Closing {
  id: string;
  text: string;
  /** どんな動画に合うか（AI が選ぶときの手がかり） */
  when: string;
}

export interface ShortVideoPlan {
  title: string;
  /** 選んだ締めの一文（Closing の id）。任意 */
  closing?: string;
  /** 冒頭で目を引く一文（画面上部に常時表示） */
  hook: string;
  scenes: VideoScene[];
  caption: string;
  hashtags: string[];
  /** YouTube Shorts のタイトル（全角40文字以内） */
  youtubeTitle?: string;
  /** BGM（添付またはバケット内の音声・動画の URL、またはプリセットのファイル名） */
  bgm?: string;
  /** この動画だけの読み（Issue・コメントで指定されたもの。例: HI BURST → ハイバースト） */
  readings?: GlossaryTerm[];
  /** 構成の型（VIDEO_FORMATS）。なければ compare */
  format?: VideoFormatId;
  /** 固定コメント・締めで視聴者に聞く3秒二択（例: 朝イチはスプーン派？クランク派？） */
  commentPrompt?: string;
  /** サイト内での具体的な絞り込み検索フレーズ（例: エリアトラウトルアー図鑑 スプーン 1.0g） */
  searchPhrase?: string;
}

/** Issue 本文に人が書いた台本（書かれていない項目は undefined） */
export interface UserScript {
  /** 「### 構成」に書かれた型 */
  format?: VideoFormatId;
  hook?: string;
  scenes?: Partial<VideoScene>[];
  bgm?: string;
}

export interface ParsedVideoIssue {
  /** 「動画の狙い」 */
  goal: string;
  script: UserScript;
  /** 「この台本のまま作る」にチェックが入っている */
  asIs: boolean;
  /** チェックで指定された締めの一文（Closing の id） */
  closing?: string;
}

export interface ScriptReview {
  /** go: このままで良い / improved: 方向性はそのままに直した / discuss: 直しても伸びにくいので相談したい */
  verdict: 'go' | 'improved' | 'discuss';
  /** 見込める伸び（1〜5）。AI が直した後の台本に対する評価 */
  score: number;
  reasons: string[];
  changes: string[];
  problems: string[];
  proposals: string[];
  plan: ShortVideoPlan;
  /** 台本を書く前に AI が考えた切り口の案（選んだものに chosen） */
  angles?: ScriptAngle[];
}

/** 切り口の案。人が「2つ目の切り口で」と選び直せるように、コメントに出す */
export interface ScriptAngle {
  /** つかみの型（二択判定・症状→処方・データ分布・泳層・ウエイト判定・買う前の注意 など） */
  type: string;
  /** 最初の一言 */
  hook: string;
  /** なぜ手が止まるか・何で裏付けるか */
  why: string;
  chosen?: boolean;
}

/** 切り口の案の一覧（コメント用）。選んだものに ✅ */
export function anglesSection(angles: ScriptAngle[] | undefined): string[] {
  if (!angles?.length) return [];
  return [
    '### 切り口の案（AI）',
    ...angles.map((a, i) => `${i + 1}. ${a.chosen ? '✅ ' : ''}**${a.type}**: 「${a.hook}」 … ${a.why}`),
    '',
    'ほかの案で作り直すなら「2つ目の切り口で」のようにコメントし、最後の行に `/video`',
    '',
  ];
}

/** discuss でも、これ以上の評価なら相談せずに作る（指摘のハードルを上げすぎないため） */
export const DISCUSS_MAX_SCORE = 2;

export const narrationOf = (plan: Pick<ShortVideoPlan, 'scenes'>) => plan.scenes.map((s) => s.line.trim()).join('');

// ---------------------------------------------------------------------------
// コマンド

/**
 * Issue コメントから `/video` コマンドを読む。コマンドだけの行を探し、複数あれば最後の行を使う
 * （指示を書いてから最後に `/video go` と書く使い方を想定）。コマンドがなければ undefined
 */
export function parseVideoCommand(commentBody: string): VideoCommand | undefined {
  let found: VideoCommand | undefined;
  for (const raw of commentBody.split(/\r?\n/)) {
    const m = /^\/video(?:\s+(\S+))?$/.exec(raw.trim().toLowerCase());
    if (!m) continue;
    const arg = m[1];
    const cmd: VideoCommand | undefined = !arg ? 'review' : arg === 'go' ? 'go' : arg === 'as-is' || arg === 'asis' ? 'as-is' : undefined;
    if (cmd) found = cmd;
  }
  return found;
}

// ---------------------------------------------------------------------------
// 素材

/** 添付ファイルの URL（Issue にドラッグ&ドロップしたもの） */
const ATTACHMENT_URL = /https:\/\/(?:github\.com\/user-attachments\/(?:assets|files)\/|(?:private-)?user-images\.githubusercontent\.com\/)[^\s)"'<>|]+/g;

/** Issue 本文・コメントに貼られた添付ファイルの URL をすべて拾う */
export function findAttachmentUrls(text: string): string[] {
  return [...new Set(text.match(ATTACHMENT_URL) ?? [])];
}

// サイト固有（移植するときは書き換える）
/** サイトの URL（ページの指定に URL を貼られたとき、パスに直す） */
const SITE_URL = /^https?:\/\/(?:www\.)?areatrout\.jp/i;
/** サイト内の画像（public/images/ のルアー画像・ブランドロゴ） */
const SITE_IMAGE = /^\/images\/(?:lures|brands)\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i;
/** サイト内の生成ビジュアル素材（public/art/ のエリア背景・汎用背景・アイコン） */
const SITE_ART = /^\/art\/(?:site|common|icon)\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i;

/** リポジトリ内ビジュアル素材（data/video-assets.json）のメタ情報 */
export interface VideoAssetMeta {
  /** public/ からのサイト内パス（例: /art/common/area-vertical-9x16.webp） */
  path: string;
  /** 素材の短いタイトル */
  title: string;
  /** カテゴリ（texture-bg / underwater-bg / icon など） */
  category?: string;
  /** アスペクト比（例: 9:16, 4:5, 16:9, 4:3） */
  aspect?: string;
  /** 動画での描画モード。fullbleed: 縦9:16全面表示（overlay 可）、float: ぼかし背景＋中央角丸浮かせ */
  renderMode?: 'fullbleed' | 'float';
  /** 上にルアー画像（overlayImage）を重ねて見栄えが良いか */
  supportsOverlay?: boolean;
  /** AI 生成素材か */
  aiGenerated?: boolean;
  /** AI に伝える見た目の説明 */
  description: string;
  /** 検索・判断用のタグ */
  tags?: string[];
  /** 向いている場面 */
  bestFor?: string[];
  /** 避けるべき場面 */
  avoidFor?: string[];
}

/** AI プロンプト向けにリポジトリ内ビジュアル素材の一覧を整形する */
export function describeVideoAssets(assets: VideoAssetMeta[]): string {
  if (assets.length === 0) return '（なし）';
  return assets
    .map((a) => {
      const mode = a.renderMode === 'fullbleed' ? '全面背景' : '中央カード表示';
      const ov = a.supportsOverlay ? '・上にルアー画像 overlayImage 可' : '';
      const header = `- ${a.path}｜${a.title}（${a.aspect ?? '任意'} / ${mode}${ov}）`;
      const desc = `  内容: ${a.description}`;
      const best = a.bestFor?.length ? `  向く場面: ${a.bestFor.join(' / ')}` : '';
      const avoid = a.avoidFor?.length ? `  避ける場面: ${a.avoidFor.join(' / ')}` : '';
      return [header, desc, best, avoid].filter(Boolean).join('\n');
    })
    .join('\n');
}

/** 使ってよい素材の URL か（添付ファイル、サイト内の画像・アート素材、指定のバケット内のいずれか） */
/** ブランドのロゴやパッケージの画像（素材として単独で使わない） */
const FORBIDDEN_SOLO_ASSET_RE = /\/images\/brands\/|(?:\b|_|-)(?:logo|package|pkg|box-art|packaging)(?:\b|_|-|\.)/i;

/** 単独の素材として使ってはいけない画像（ブランドのロゴ・パッケージ）か */
export function isForbiddenSoloAsset(url: string | undefined): boolean {
  if (!url) return false;
  return FORBIDDEN_SOLO_ASSET_RE.test(url.trim().toLowerCase());
}

export function isAllowedMediaUrl(url: string, bucket?: string): boolean {
  if (new RegExp(`^${ATTACHMENT_URL.source}$`).test(url)) return true;
  if ((SITE_IMAGE.test(url) || SITE_ART.test(url)) && !url.includes('..')) return true;
  return Boolean(bucket) && url.startsWith(`gs://${bucket}/`) && !url.includes('..');
}

/** 浮力タイプを正規化する（英語・略号・日本語の表記ゆれを吸収） */
function normalizeCardBuoyancy(v: unknown): CardBuoyancy {
  const s = typeof v === 'string' ? v.trim().toLowerCase().slice(0, 32) : '';
  if ((CARD_BUOYANCIES as readonly string[]).includes(s)) return s as CardBuoyancy;
  if (/heavy|hs|ヘビー|急潜行/.test(s)) return 'heavy-sinking';
  if (/slow|^ss$|スローシンキング|スロー/.test(s)) return 'slow-sinking';
  if (/suspend|sp|サスペンド|サスペンディング|ステイ|漂/.test(s)) return 'suspending';
  if (/float|^f$|フローティング|浮|表層|バルサ/.test(s)) return 'floating';
  return 'sinking';
}

/** 魚の活性を正規化する（放流直後・高活性 / 通常 / スレ・低活性） */
function normalizeActivity(v: unknown): CardActivity {
  const s = typeof v === 'string' ? v.trim().toLowerCase().slice(0, 24) : '';
  if ((CARD_ACTIVITIES as readonly string[]).includes(s)) return s as CardActivity;
  if (/high|放流|高活性|朝イチ|活性高/.test(s)) return 'high';
  if (/low|スレ|低活性|渋|タフ|午後/.test(s)) return 'low';
  return 'normal';
}

/** ルアーの形を正規化する（不明なら undefined） */
function normalizeShape(v: unknown): CardShape | undefined {
  const s = typeof v === 'string' ? v.trim().toLowerCase().slice(0, 24) : '';
  if ((CARD_SHAPES as readonly string[]).includes(s)) return s as CardShape;
  if (/spoon|スプーン/.test(s)) return 'spoon';
  if (/crank|クランク|シャッド/.test(s)) return 'crank';
  if (/vib|バイブ/.test(s)) return 'vibration';
  if (/minnow|ミノー/.test(s)) return 'minnow';
  return undefined;
}

/** カードテンプレートの入力値を検証・正規化する（不正なら undefined） */
export function sanitizeCardSpec(
  raw: unknown,
  opts?: Pick<SanitizeOptions, 'bucket' | 'allowUrl'>
): CardSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const optStr = (v: unknown, max: number) => str(v, max) || undefined;
  const numInt = (v: unknown, min: number, max: number, def?: number) => {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const numDec = (v: unknown, min: number, max: number, def?: number) => {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
  };
  const allowImg = (v: unknown): string | undefined => {
    const s = str(v, 300);
    if (!s || isForbiddenSoloAsset(s)) return undefined;
    return isAllowedMediaUrl(s, opts?.bucket) || opts?.allowUrl?.(s) ? s : undefined;
  };

  if (r.template === 'vs-depth') {
    const leftLabel = str(r.leftLabel, 24);
    const rightLabel = str(r.rightLabel, 24);
    if (!leftLabel || !rightLabel) return undefined;
    const hl = str(r.highlight, 10).toLowerCase();
    const highlight: VsDepthCard['highlight'] = hl === 'left' || hl === 'right' || hl === 'both' ? hl : undefined;
    const leftImage = allowImg(r.leftImage);
    const rightImage = allowImg(r.rightImage);
    const title = optStr(r.title, 36);
    const leftSub = optStr(r.leftSub, 24);
    const rightSub = optStr(r.rightSub, 24);
    const leftSpec = optStr(r.leftSpec, 24);
    const rightSpec = optStr(r.rightSpec, 24);
    const leftDepth = optStr(r.leftDepth, 20);
    const rightDepth = optStr(r.rightDepth, 20);
    const leftShape = normalizeShape(r.leftShape);
    const rightShape = normalizeShape(r.rightShape);
    return {
      template: 'vs-depth',
      ...(title ? { title } : {}),
      leftLabel,
      ...(leftShape ? { leftShape } : {}),
      ...(leftSub ? { leftSub } : {}),
      leftBuoyancy: normalizeCardBuoyancy(r.leftBuoyancy),
      ...(leftSpec ? { leftSpec } : {}),
      ...(leftDepth ? { leftDepth } : {}),
      ...(leftImage ? { leftImage } : {}),
      rightLabel,
      ...(rightShape ? { rightShape } : {}),
      ...(rightSub ? { rightSub } : {}),
      rightBuoyancy: normalizeCardBuoyancy(r.rightBuoyancy),
      ...(rightSpec ? { rightSpec } : {}),
      ...(rightDepth ? { rightDepth } : {}),
      ...(rightImage ? { rightImage } : {}),
      ...(highlight ? { highlight } : {}),
    };
  }

  // 旧テンプレート名 stream-fit（渓流版）も受ける
  if (r.template === 'range-fit' || r.template === 'stream-fit') {
    const fieldLabel = str(r.fieldLabel ?? r.streamLabel, 28);
    const lureLabel = str(r.lureLabel, 28);
    const waterDepthCm = numInt(r.waterDepthCm, 20, 400);
    const lengthMm = numInt(r.lengthMm, 10, 150);
    const weightG = numDec(r.weightG, 0.1, 30);
    const rawMin = numInt(r.depthMinCm, 0, 380);
    const rawMax = numInt(r.depthMaxCm, 5, 400);
    if (!fieldLabel || !lureLabel || !waterDepthCm || !weightG || rawMin === undefined || rawMax === undefined) {
      return undefined;
    }
    const depthMinCm = Math.min(rawMin, rawMax);
    const depthMaxCm = Math.max(rawMax, depthMinCm + 10);
    const title = optStr(r.title, 36);
    const note = optStr(r.note, 48);
    const shape = normalizeShape(r.shape);
    return {
      template: 'range-fit',
      ...(title ? { title } : {}),
      fieldLabel,
      waterDepthCm,
      activity: normalizeActivity(r.activity),
      lureLabel,
      ...(shape ? { shape } : {}),
      ...(lengthMm ? { lengthMm } : {}),
      weightG,
      buoyancy: normalizeCardBuoyancy(r.buoyancy),
      depthMinCm,
      depthMaxCm,
      ...(note ? { note } : {}),
    };
  }

  if (r.template === 'data-stat') {
    const title = str(r.title, 36);
    const bigNumber = str(r.bigNumber, 24);
    const bigLabel = str(r.bigLabel, 40);
    const rawBars = Array.isArray(r.bars) ? r.bars : [];
    const bars = rawBars
      .slice(0, 4)
      .map((b) => {
        if (!b || typeof b !== 'object') return undefined;
        const bo = b as Record<string, unknown>;
        const label = str(bo.label, 24);
        const display = str(bo.display, 24);
        const value = typeof bo.value === 'number' ? bo.value : Number(bo.value);
        if (!label || !display || !Number.isFinite(value) || value < 0) return undefined;
        return { label, value: Math.round(value * 100) / 100, display, ...(bo.accent ? { accent: true } : {}) };
      })
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
    if (!title || !bigNumber || !bigLabel || bars.length < 2) return undefined;
    const footnote = optStr(r.footnote, 48);
    return { template: 'data-stat', title, bigNumber, bigLabel, bars, ...(footnote ? { footnote } : {}) };
  }

  if (r.template === 'summary-table') {
    const title = str(r.title, 36);
    const rawRows = Array.isArray(r.rows) ? r.rows : [];
    const rows = rawRows
      .slice(0, 4)
      .map((row) => {
        if (!row || typeof row !== 'object') return undefined;
        const ro = row as Record<string, unknown>;
        const condition = str(ro.condition, 28);
        const pick = str(ro.pick, 28);
        if (!condition || !pick) return undefined;
        const note = optStr(ro.note, 32);
        return { condition, pick, ...(note ? { note } : {}) };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    if (!title || rows.length < 2) return undefined;
    const searchHint = optStr(r.searchHint, 48);
    return { template: 'summary-table', title, rows, ...(searchHint ? { searchHint } : {}) };
  }

  return undefined;
}

/** AI 出力の cardTemplate + cardDataJson（文字列）から CardSpec を組み立てて検証する */
export function parseCardDataJson(
  template: string | undefined,
  rawJson: string | undefined,
  opts?: { bucket?: string }
): CardSpec | undefined {
  if (!rawJson?.trim()) return undefined;
  let cleaned = rawJson
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  let prefixTemplate: string | undefined;
  const prefixMatch = cleaned.match(/^card:(vs-depth|range-fit|stream-fit|data-stat|summary-table)\s+(\{[\s\S]*\})$/i);
  if (prefixMatch) {
    prefixTemplate = prefixMatch[1].toLowerCase();
    cleaned = prefixMatch[2];
  }
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const merged = { ...(parsed as Record<string, unknown>) };
    const tmpl = template?.trim().toLowerCase();
    if (tmpl && tmpl !== 'none') merged.template = tmpl;
    else if (prefixTemplate) merged.template = prefixTemplate;
    else if (typeof merged.template !== 'string' || !merged.template.trim()) {
      // cardTemplate を省略した場合でも、固有キーからテンプレートを安全に推定する
      if ('leftLabel' in merged && 'rightLabel' in merged) merged.template = 'vs-depth';
      else if ('waterDepthCm' in merged && 'lureLabel' in merged) merged.template = 'range-fit';
      else if ('bars' in merged && 'bigNumber' in merged) merged.template = 'data-stat';
      else if ('rows' in merged) merged.template = 'summary-table';
    }
    return sanitizeCardSpec(merged, opts);
  } catch {
    return undefined;
  }
}

/** 台本の「素材」欄を読む。空なら undefined（AI に任せる） */
export function parseSourceCell(cell: string): SceneSource | undefined {
  const t = cell.trim();
  if (!t || t === '-' || t === '（AI に任せる）') return undefined;
  const cardMatch = /^card\s*[:：]\s*([a-z-]+)\s+(\{[\s\S]+\})$/i.exec(t);
  if (cardMatch) {
    try {
      const parsed = JSON.parse(cardMatch[2]) as Record<string, unknown>;
      const card = sanitizeCardSpec({ template: cardMatch[1].toLowerCase(), ...parsed });
      if (card) return { kind: 'card', card };
    } catch {
      return undefined;
    }
  }
  const veo = /^veo\s*[:：]\s*(.+)$/i.exec(t);
  if (veo) return { kind: 'veo', prompt: veo[1].trim() };
  const md = /!?\[[^\]]*\]\(([^)\s]+)\)/.exec(t)?.[1];
  const img = /<img[^>]+src=["']([^"']+)["']/i.exec(t)?.[1];
  const url = md ?? img ?? (/^(?:https?|gs):\/\/\S+$/.test(t) ? t : undefined);
  if (url && !SITE_URL.test(url)) return { kind: 'media', url };
  if (/^\/(?:images|art)\//.test(t)) return { kind: 'media', url: t };
  return { kind: 'page', path: normalizePath(url ?? t) };
}

export function sourceToCell(s: SceneSource): string {
  if (s.kind === 'page') return s.path;
  if (s.kind === 'media') return s.url;
  if (s.kind === 'card') {
    const { template, ...rest } = s.card;
    return `card:${template} ${JSON.stringify(rest)}`;
  }
  return `veo: ${s.prompt}`;
}

/** 素材の画像 URL を取り出す（Markdown の画像・img タグ・素の URL・サイト内パス） */
function mediaUrlIn(cell: string): string | undefined {
  const t = cell.trim();
  return /!?\[[^\]]*\]\(([^)\s]+)\)/.exec(t)?.[1] ?? /<img[^>]+src=["']([^"']+)["']/i.exec(t)?.[1] ?? (/^(?:https?|gs):\/\/\S+$|^\/(?:images|art)\/\S+$/.test(t) ? t : undefined);
}

/** 「素材」欄を読む。「背景 + 重ねる画像」の形なら overlay も返す */
export function parseVisualCell(cell: string): { source?: SceneSource; overlay?: string } {
  if (/^card\s*[:：]/i.test(cell.trim())) return { source: parseSourceCell(cell) };
  const parts = cell.split(/\s\+\s/);
  if (parts.length >= 2) {
    const overlay = mediaUrlIn(parts[parts.length - 1]);
    if (overlay) return { source: parseSourceCell(parts.slice(0, -1).join(' + ')), overlay };
  }
  return { source: parseSourceCell(cell) };
}

export function visualToCell(s: Pick<VideoScene, 'source' | 'overlay'>): string {
  return s.overlay ? `${sourceToCell(s.source)} + ${s.overlay}` : sourceToCell(s.source);
}

/** 「見せる場所」欄を読む。数字なら px、文字なら見出し（「基本スペック」など）、「見出し + 200」なら両方。「固定」「静止」を付けるとスクロールしない */
export function parsePlaceCell(cell: string): { focus?: string; scrollY?: number; pan?: boolean } {
  let t = cell.trim();
  if (!t) return {};
  let pan: boolean | undefined;
  const fixed = /\s*[（(]?\s*(?:固定|静止|スクロールなし)\s*[)）]?\s*$/;
  if (fixed.test(t)) {
    pan = false;
    t = t.replace(fixed, '').trim();
  }
  const extra = pan === false ? { pan: false as const } : {};
  if (!t) return extra;
  const px = /^(\d+)\s*(?:px)?$/i.exec(t);
  if (px) return { scrollY: Number.parseInt(px[1], 10), ...extra };
  const both = /^(.+?)\s*\+\s*(\d+)\s*(?:px)?$/i.exec(t);
  if (both) return { focus: both[1].trim(), scrollY: Number.parseInt(both[2], 10), ...extra };
  return { focus: t, ...extra };
}

export function placeToCell(s: Pick<VideoScene, 'source' | 'focus' | 'scrollY' | 'pan'>): string {
  if (s.source.kind !== 'page') return '';
  let base = '';
  if (s.focus) base = typeof s.scrollY === 'number' && s.scrollY > 0 ? `${s.focus} + ${s.scrollY}` : s.focus;
  else if (typeof s.scrollY === 'number') base = String(s.scrollY);
  if (s.pan === false) return base ? `${base}（固定）` : '固定';
  return base;
}

// ---------------------------------------------------------------------------
// BGM

export interface BgmPreset {
  /** assets/bgm/ のファイル名 */
  file: string;
  title: string;
  artist: string;
  /** 雰囲気・向いている動画（AI が選ぶときの手がかり） */
  mood: string;
}

export type BgmChoice = { kind: 'preset'; preset: BgmPreset } | { kind: 'url'; url: string };

const looseName = (s: string) => s.toLowerCase().normalize('NFKC').replace(/\.mp3$/, '').replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, '');

/**
 * BGM の指定を読む。プリセットのファイル名・曲名（表記ゆれは許す）、添付ファイル・バケットの URL のどれか。
 * 「なし」「none」は BGM なし（null）。読めなければ undefined（AI に任せる）
 */
export function resolveBgmChoice(raw: string | undefined, presets: BgmPreset[]): BgmChoice | null | undefined {
  const t = raw?.trim();
  if (!t) return undefined;
  if (/^(なし|無し|none|no)$/i.test(t)) return null;
  const url = findAttachmentUrls(t)[0] ?? /gs:\/\/\S+/.exec(t)?.[0];
  if (url) return { kind: 'url', url };
  const key = looseName(t.replace(/^.*\//, ''));
  const preset = presets.find((p) => looseName(p.file) === key || looseName(p.title) === key);
  return preset ? { kind: 'preset', preset } : undefined;
}

export const bgmCredit = (p: BgmPreset) => `${p.title} / ${p.artist}`;

// ---------------------------------------------------------------------------
// Issue 本文

const AS_IS_CHECKBOX = /^\s*[-*]\s*\[[xX]\]\s*この台本のまま作る/m;

/** `## 見出し` 単位に分ける（見出し名 → 本文） */
function splitSections(body: string, level: '##' | '###'): Map<string, string> {
  const sections = new Map<string, string>();
  const re = new RegExp(`^${level}\\s+(.+?)\\s*$`, 'gm');
  const heads = [...body.matchAll(re)];
  heads.forEach((h, i) => {
    const start = (h.index ?? 0) + h[0].length;
    const end = i + 1 < heads.length ? heads[i + 1].index : body.length;
    sections.set(h[1].trim(), body.slice(start, end).trim());
  });
  return sections;
}

function findSection(sections: Map<string, string>, keyword: string): string | undefined {
  for (const [name, text] of sections) if (name.includes(keyword)) return text;
  return undefined;
}

/** テンプレートの説明文（HTML コメント）を除き、空なら undefined */
function clean(text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  const t = text.replace(/<!--[\s\S]*?-->/g, '').trim();
  return t.length > 0 ? t : undefined;
}

/** Markdown の表を行ごとのセルに分ける（見出し行・区切り行は除く） */
function tableRows(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().startsWith('|'));
  return lines
    .slice(1)
    .filter((l) => !/^\s*\|[\s:|-]+\|?\s*$/.test(l))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
}

/** チェックの入った「締め」の行から、締めの一文を選ぶ（行に一文そのものか id が書いてある） */
export function parseClosingChoice(body: string, closings: Pick<Closing, 'id' | 'text'>[]): string | undefined {
  const checked = [...body.replace(/<!--[\s\S]*?-->/g, '').matchAll(/^\s*[-*]\s*\[[xX]\]\s*(締め.*)$/gm)].map((m) => m[1]);
  for (const line of checked) {
    const found = closings.find((c) => line.includes(c.text) || new RegExp(`\\b${c.id}\\b`).test(line));
    if (found) return found.id;
  }
  return undefined;
}

export function parseVideoIssue(title: string, rawBody: string, closings: Pick<Closing, 'id' | 'text'>[] = []): ParsedVideoIssue {
  const body = stripVideoStatus(rawBody);
  const top = splitSections(body, '##');
  const goal = clean(findSection(top, '狙い')) ?? clean(body.split(/^##\s/m)[0]) ?? title;
  const sub = splitSections(findSection(top, '台本') ?? '', '###');

  const rows = tableRows(clean(findSection(sub, 'シーン')) ?? '')
    .map(([visual = '', line = '', telop = '', place = '']) => {
      const { source, overlay } = parseVisualCell(visual);
      const { focus, scrollY, pan } = parsePlaceCell(place);
      return { source, overlay, line: line || undefined, telop: telop || undefined, focus, scrollY, ...(pan === false ? { pan: false } : {}) };
    })
    .filter((r) => r.source || r.line || r.telop);

  // BGM: 「### BGM」欄、または本文のどこかの「BGM: 〇〇」の行（ファイル名・曲名・添付・バケットの URL・「なし」）
  const bgmText = clean(findSection(sub, 'BGM'))?.split(/\r?\n/)[0].replace(/^BGM\s*[:：]\s*/i, '').trim();
  const bgmLine = /^\s*BGM\s*[:：]\s*(.+?)\s*$/im.exec(body.replace(/<!--[\s\S]*?-->/g, ''))?.[1];
  const script: UserScript = {
    format: findFormat(clean(findSection(sub, '構成'))?.split(/\r?\n/)[0])?.id,
    hook: clean(findSection(sub, 'フック'))?.split(/\r?\n/)[0].trim(),
    scenes: rows.length > 0 ? rows : undefined,
    bgm: bgmText || bgmLine || undefined,
  };
  return { goal, script, asIs: AS_IS_CHECKBOX.test(body), closing: parseClosingChoice(body, closings) };
}

export function hasUserScript(s: UserScript): boolean {
  return Boolean(s.format || s.hook || s.scenes?.length || s.bgm);
}

// ---------------------------------------------------------------------------
// パスと素材の検証

/** `/lures/x` → `/lures/x/`（サイトは trailingSlash） */
export function normalizePath(p: string): string {
  let t = p.trim().replace(/^`|`$/g, '');
  t = t.replace(SITE_URL, '');
  if (!t.startsWith('/')) t = `/${t}`;
  t = t.replace(/[?#].*$/, '');
  return t.endsWith('/') ? t : `${t}/`;
}

export interface SanitizeOptions {
  validPaths: Set<string>;
  /** 使える Veo の本数（slide モードは 0） */
  maxVeo: number;
  bucket?: string;
  /** 動作確認用に、追加で許可する素材の URL */
  allowUrl?: (url: string) => boolean;
}

/**
 * 実在しないページ・許可していない素材・上限を超えた Veo を、トップページに差し替える。
 * 差し替えた理由は notes に入れて、Issue のコメントで知らせる。
 */
export function sanitizeScenes(scenes: VideoScene[], opts: SanitizeOptions): { scenes: VideoScene[]; notes: string[] } {
  const notes: string[] = [];
  let veoUsed = 0;
  const fixed = scenes
    .filter((s) => s.line?.trim())
    .slice(0, 8)
    .map((s, i): VideoScene => {
      const n = i + 1;
      const fallback = (why: string): VideoScene => {
        notes.push(`ビート${n}: ${why}ため、トップページに差し替えました`);
        return { ...s, source: { kind: 'page', path: '/' } };
      };
      const src = s.source;
      if (src.kind === 'page') {
        const p = normalizePath(src.path);
        return opts.validPaths.has(p) ? { ...s, source: { kind: 'page', path: p } } : fallback(`ページ ${src.path} が見つからない`);
      }
      if (src.kind === 'media') {
        if (isForbiddenSoloAsset(src.url)) return fallback('素材にロゴかパッケージの画像が単独で指定されていた');
        return isAllowedMediaUrl(src.url, opts.bucket) || opts.allowUrl?.(src.url) ? s : fallback('素材の URL が Issue の添付ファイル・指定バケットのどちらでもない');
      }
      if (src.kind === 'card') {
        const card = sanitizeCardSpec(src.card, opts);
        return card ? { ...s, source: { kind: 'card', card } } : fallback('図解カードの指定が不完全だった');
      }
      if (veoUsed >= opts.maxVeo) {
        return fallback(opts.maxVeo === 0 ? 'Veo は video-veo ラベルのときだけ使える' : `Veo の上限（${opts.maxVeo}本）を超えた`);
      }
      veoUsed++;
      return s;
    })
    .map((s, i) => {
      let overlay = s.overlay?.trim() || undefined;
      if (
        overlay &&
        (s.source.kind === 'page' ||
          s.source.kind === 'card' ||
          isForbiddenSoloAsset(overlay) ||
          !(isAllowedMediaUrl(overlay, opts.bucket) || opts.allowUrl?.(overlay)))
      ) {
        notes.push(`ビート${i + 1}: 重ねる画像 ${overlay} は使えないため、外しました`);
        overlay = undefined;
      }
      const { se: rawSe, pauseBefore: rawPause, pan: rawPan, ...rest } = s;
      const se = rawSe && (SE_TYPES as readonly string[]).includes(rawSe) ? rawSe : undefined;
      const pauseBefore =
        typeof rawPause === 'number' && Number.isFinite(rawPause) && rawPause >= 0.15
          ? Math.min(0.4, Math.round(rawPause * 100) / 100)
          : undefined;
      return {
        ...rest,
        line: s.line.trim(),
        telop: s.telop?.trim() || undefined,
        focus: s.source.kind === 'page' ? s.focus?.trim().slice(0, 40) || undefined : undefined,
        overlay,
        scrollY: typeof s.scrollY === 'number' && Number.isFinite(s.scrollY) ? Math.min(20000, Math.max(0, Math.round(s.scrollY))) : undefined,
        ...(s.source.kind === 'page' && rawPan === false ? { pan: false } : {}),
        ...(se ? { se } : {}),
        ...(pauseBefore ? { pauseBefore } : {}),
      };
    });
  return { scenes: fixed, notes };
}

// ---------------------------------------------------------------------------
// 判定

export interface Decision {
  render: boolean;
  /** 人が書いた部分を AI が変えていないか（as-is のとき true） */
  keptAsIs: boolean;
  why: string;
}

export function decide(review: ScriptReview, command: VideoCommand, asIs: boolean): Decision {
  if (asIs || command === 'as-is') {
    return { render: true, keptAsIs: true, why: '「この台本のまま作る」指定のため、書かれた台本を変えずに作成' };
  }
  if (command === 'go') {
    return { render: true, keptAsIs: false, why: '`/video go` 指定のため、相談せずに作成' };
  }
  if (review.verdict === 'discuss' && review.score <= DISCUSS_MAX_SCORE) {
    return { render: false, keptAsIs: false, why: '直しても伸びが見込みにくいため、作る前に相談' };
  }
  return {
    render: true,
    keptAsIs: false,
    why: review.verdict === 'go' ? '台本はこのままで良いと判断して作成' : '方向性はそのままに台本を調整して作成',
  };
}

/** as-is のとき、人が書いた項目で AI の案を上書きする（書かれていない項目だけ AI の案を使う） */
export function applyUserScript(plan: ShortVideoPlan, script: UserScript): ShortVideoPlan {
  const scenes = script.scenes
    ? script.scenes.map((row, i): VideoScene => {
        const ai = plan.scenes[i];
        const pan = row.pan ?? (row.source ? undefined : ai?.pan);
        return {
          source: row.source ?? ai?.source ?? { kind: 'page', path: '/' },
          line: row.line ?? ai?.line ?? '',
          telop: row.telop ?? (row.line ? undefined : ai?.telop),
          scrollY: row.scrollY ?? (row.source ? undefined : ai?.scrollY),
          focus: row.focus ?? (row.source ? undefined : ai?.focus),
          overlay: row.overlay ?? (row.source ? undefined : ai?.overlay),
          ...(pan === false ? { pan: false } : {}),
        };
      })
    : plan.scenes;
  return { ...plan, format: script.format ?? plan.format, hook: script.hook ?? plan.hook, scenes, bgm: script.bgm ?? plan.bgm };
}

// ---------------------------------------------------------------------------
// 画面のテキスト

/** 全角は1、半角は0.5として幅を数える */
export function displayWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += /[\u0000-ÿ｡-ﾟ]/.test(ch) ? 0.5 : 1;
  return w;
}

const NO_LINE_START = /^[、。，．・：；？！ー）」』】〕〉》％!?,.)\]}]/;

/**
 * テキストを指定の幅（全角文字数）で折り返す。句読点や空白の後で切れるときはそこで切り、
 * 英数字のつづり途中での分割や行頭句読点を避ける。最大行数を超える分は末尾を「…」にする。
 */
export function wrapTelop(text: string, maxWidth: number, maxLines = 3): string[] {
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  const lines: string[] = [];
  let line = '';
  let lastBreak = -1;
  let latinStart = -1;
  for (const ch of chars) {
    const isLatin = /[A-Za-z0-9]/.test(ch);
    const inLatin = latinStart > 0 && (isLatin || (/[.\-]/.test(ch) && /[A-Za-z0-9]$/.test(line)));
    if (displayWidth(line + ch) > maxWidth) {
      let cut = line.length;
      if (inLatin) cut = latinStart;
      else if (lastBreak > 0 && displayWidth(line.slice(0, lastBreak)) >= maxWidth * 0.5) cut = lastBreak;
      if (NO_LINE_START.test(ch) && cut === line.length) cut = Math.max(1, line.length - 1);
      lines.push(line.slice(0, cut).trim());
      line = line.slice(cut).trimStart();
      lastBreak = -1;
      latinStart = /[A-Za-z0-9]/.test(line[0] ?? '') ? 0 : -1;
    }
    if (isLatin && line && !/[A-Za-z0-9.\-]$/.test(line)) {
      latinStart = line.length;
      lastBreak = line.length;
    } else if (!isLatin && !/[.\-]/.test(ch)) {
      latinStart = -1;
    }
    line += ch;
    if (/[、。，．！？!?\s・]/.test(ch)) lastBreak = line.length;
  }
  if (line.trim()) lines.push(line.trim());
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    const last = [...kept[maxLines - 1]];
    while (last.length > 0 && displayWidth(last.join('') + '…') > maxWidth) last.pop();
    kept[maxLines - 1] = `${last.join('')}…`;
    return kept;
  }
  return lines;
}

const BREAK_AFTER = /[、。，．！？!?\s・」』）】]$/;
const PARTICLE_END = /(?:から|まで|なら|けど|ので|[はがをにでともへのや])$/;
const HIRA_END = /[\u3041-\u3096ー]$/;
const HIRA_START = /^[\u3041-\u3096ー]/;
const WORD_START = /^[\u4e00-\u9fff\u30a1-\u30f6A-Za-z0-9「『（【]/;

/**
 * 2行に収まるテキストを、句読点・助詞・文節の区切りでバランスよく2行に分ける。
 * 元の文字を1文字も落とさず、各行が maxWidth 以内・行頭禁則・英単語非分割を守る。
 */
export function balanceTwoLines(text: string, maxWidth: number): string[] {
  const raw = wrapTelop(text, maxWidth, 99);
  if (raw.length !== 2) return raw;
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  let best: string[] | undefined;
  let bestScore = Infinity;
  for (let i = 1; i < chars.length; i++) {
    const a = chars.slice(0, i).join('').trim();
    const b = chars.slice(i).join('').trim();
    if (!a || !b) continue;
    const wa = displayWidth(a);
    const wb = displayWidth(b);
    if (wa > maxWidth || wb > maxWidth) continue;
    if (NO_LINE_START.test(b)) continue;
    if (/[A-Za-z0-9.\-]$/.test(a) && /^[A-Za-z0-9]/.test(b)) continue;
    let score = Math.abs(wa - wb);
    if (BREAK_AFTER.test(a)) score -= 8.0;
    else if (PARTICLE_END.test(a) && WORD_START.test(b)) score -= 5.0;
    else if (PARTICLE_END.test(a)) score -= 3.5;
    else if (HIRA_END.test(a) && WORD_START.test(b)) score -= 1.5;
    else if (HIRA_END.test(a) && HIRA_START.test(b)) score += 2.0;
    if (wb <= 3) score += 6.0;
    if (wa <= 3) score += 4.0;
    if (wa >= wb) score -= 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best ?? raw;
}

/**
 * 読み上げ文を字幕の単位に分ける。句読点で区切った句を、2行（maxWidth × 2）に収まる範囲でまとめる。
 * 1つの句が長すぎる場合は、孤立チャンクが出ないようにバランスよく折り返す。
 */
export function splitCaptions(line: string, maxWidth = 15): string[][] {
  const phrases = line.match(/[^、。！？!?]+[、。！？!?]*/g)?.map((p) => p.trim()).filter(Boolean) ?? [];
  const chunks: string[][] = [];
  let current = '';
  const flush = () => {
    if (!current) return;
    const lines = wrapTelop(current, maxWidth, 99);
    if (lines.length === 2) {
      chunks.push(balanceTwoLines(current, maxWidth));
    } else if (lines.length === 3) {
      // 読点のない1文が2行分をわずかに超えた場合、末尾に「です。」だけ残る孤立チャンクを避けて中央の文節で2分割する
      const halves = balanceTwoLines(current, Math.max(maxWidth, Math.ceil(displayWidth(current) * 0.6)));
      for (const h of halves) {
        const wrapped = wrapTelop(h, maxWidth, 99);
        chunks.push(wrapped.length === 2 ? balanceTwoLines(h, maxWidth) : wrapped);
      }
    } else {
      for (let i = 0; i < lines.length; i += 2) {
        const pair = lines.slice(i, i + 2);
        chunks.push(pair.length === 2 ? balanceTwoLines(pair.join(''), maxWidth) : pair);
      }
    }
    current = '';
  };
  for (const p of phrases) {
    const joined = current + p;
    const sentenceEnd = /[。！？!?]$/.test(current);
    const crossSentence = sentenceEnd && (displayWidth(current) > maxWidth || displayWidth(p) > maxWidth);
    if (current && (crossSentence || wrapTelop(joined, maxWidth, 99).length > 2)) flush();
    current += p;
  }
  flush();
  return chunks;
}

/** 区間 [start, end] を、各テキストの文字数に比例して分ける */
export function splitSpan(texts: string[], start: number, end: number): [number, number][] {
  const weights = texts.map((t) => Math.max(1, displayWidth(t)));
  const sum = weights.reduce((a, b) => a + b, 0);
  let t = start;
  return weights.map((w, i) => {
    const s = t;
    t = i === weights.length - 1 ? end : t + ((end - start) * w) / sum;
    return [round2(s), round2(t)];
  });
}

const round2 = (x: number) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------
// 品質（台本の採点・完成した動画の検査）

/**
 * 台本の採点基準（合計 100 点）。書いた AI とは別の「批評家」役の AI が採点する。
 * 一般的なマーケティングの型より、「見た人が得をするか」「事実が正しいか」「映像と言葉が合っているか」を重く見る
 */
export const SCRIPT_RUBRIC = [
  { key: 'hook', label: 'つかみ（最初の2秒）', max: 20, guide: '具体的な数字・意外な結論・未解決の問いで手が止まるか。挨拶や前置きがないか。フック文・ビート1の映像・ナレーションが同じことを言っているか' },
  { key: 'payoff', label: '1メッセージと回収', max: 15, guide: '伝えることが1つに絞れているか。ビート1で立てた問いや約束を、中盤の条件反転を挟んで最後まで回収しているか' },
  { key: 'facts', label: '具体性と正確さ', max: 20, guide: '全長・自重・浮力・素材・重心・潜行レンジ・集計数値が【集計データ】【サイトのデータ】と一致しているか。データにない断定（価格・釣果・プロ使用率・最強・絶対・神）がないか' },
  { key: 'pacing', label: 'テンポ', max: 10, guide: '1ビート1つの情報か。言い換えの繰り返し・つなぎ言葉（さて、ちなみに、実は〜なんです）で間延びしていないか' },
  { key: 'speech', label: '話し言葉・読み上げやすさ', max: 10, guide: '自然な口語か（広告文・書き言葉でないか）。音声合成が読み間違えやすい記号・英字の羅列・長すぎる一文がないか' },
  { key: 'visual', label: '映像と内容の一致・変化', max: 15, guide: '各ビートの映像（図解カード・ページ・画像）が、そのとき話している内容をそのまま見せているか。同じ見た目が続いて単調になっていないか。ビート1に動きがあるか' },
  { key: 'text', label: 'テロップ・字幕の設計', max: 10, guide: 'テロップが字幕（読み上げ）や上部フックの繰り返しではなく、要点・数字・対比ラベルを補っているか。15文字以内で、ひと目で読めるか（図解カードビートは空欄が正しい仕様）' },
] as const;
export type ScriptRubricKey = (typeof SCRIPT_RUBRIC)[number]['key'];

/** 完成した動画の検査基準（合計 100 点）。Gemini が動画そのものを見て採点する */
export const VIDEO_RUBRIC = [
  { key: 'opening', label: '最初の2秒', max: 20, guide: '音を消しても、最初の2秒で何の動画か・なぜ見るべきかが分かるか' },
  { key: 'readability', label: '文字の読みやすさ', max: 20, guide: 'フック・字幕・テロップ・図解カードの文字が小さすぎず、背景に埋もれず、重なっていないか。画面の下35%と右端（アプリのボタン）に文字がないか' },
  { key: 'sync', label: '同期', max: 15, guide: '字幕・テロップ・映像の切り替えが、読み上げの内容とずれていないか' },
  { key: 'visual', label: '映像の質と変化', max: 20, guide: '映っているものが話の内容と合っているか。ぼやけ・空白・何を見せたいか分からない画面・単調さがないか' },
  { key: 'audio', label: '音声', max: 15, guide: '読み間違い・不自然な間・聞き取りにくさがないか。BGM があれば声を邪魔していないか' },
  { key: 'overall', label: '投稿したいか', max: 10, guide: 'このまま YouTube Shorts・TikTok・Reels に投稿して恥ずかしくないか' },
] as const;
export type VideoRubricKey = (typeof VIDEO_RUBRIC)[number]['key'];

/** 合格点。台本は書き直し、動画は作り直しの目安になる */
export const SCRIPT_PASS = 80;
export const VIDEO_PASS = 75;

export interface ScriptCritique {
  scores: Record<ScriptRubricKey, number>;
  total: number;
  /** データと合わない・裏付けのない記述（1つでもあれば不合格） */
  factIssues: string[];
  /** 必ず直すべき点（1つでもあれば不合格） */
  mustFix: string[];
  /** 良くするための提案 */
  suggestions: string[];
}

export interface VideoIssue {
  severity: 'high' | 'medium' | 'low';
  /** 何秒あたりか（分かれば） */
  at?: string;
  detail: string;
  /** どう直すか（台本・素材・見せる場所の変更で直せるか） */
  fix: string;
}

export interface VideoQa {
  scores: Record<VideoRubricKey, number>;
  total: number;
  issues: VideoIssue[];
  summary: string;
}

function normalizeScores<K extends string>(rubric: readonly { key: K; max: number }[], raw: Partial<Record<K, number>> | undefined) {
  const scores = {} as Record<K, number>;
  for (const r of rubric) {
    const v = Number(raw?.[r.key] ?? 0);
    scores[r.key] = Math.min(r.max, Math.max(0, Number.isFinite(v) ? Math.round(v) : 0));
  }
  const total = Object.values<number>(scores).reduce((a, b) => a + b, 0);
  return { scores, total };
}

export function normalizeCritique(raw: Partial<Omit<ScriptCritique, 'total'>> | undefined): ScriptCritique {
  const { scores, total } = normalizeScores(SCRIPT_RUBRIC, raw?.scores);
  const list = (x: unknown) => (Array.isArray(x) ? x.map(String).map((v) => v.trim()).filter(Boolean) : []);
  return { scores, total, factIssues: list(raw?.factIssues), mustFix: list(raw?.mustFix), suggestions: list(raw?.suggestions) };
}

export function normalizeQa(raw: Partial<Omit<VideoQa, 'total'>> | undefined): VideoQa {
  const { scores, total } = normalizeScores(VIDEO_RUBRIC, raw?.scores);
  const issues = (Array.isArray(raw?.issues) ? raw.issues : [])
    .filter((i): i is VideoIssue => Boolean(i && i.detail))
    .map((i) => ({ ...i, severity: (['high', 'medium', 'low'] as const).includes(i.severity) ? i.severity : 'medium' }));
  return { scores, total, issues, summary: String(raw?.summary ?? '') };
}

/** 台本が合格か（点数・事実・必須の修正・尺のルールのすべて） */
export function critiquePassed(c: ScriptCritique, lengthIssues: string[]): boolean {
  return c.total >= SCRIPT_PASS && c.factIssues.length === 0 && c.mustFix.length === 0 && lengthIssues.length === 0;
}

/** 完成した動画が合格か（点数と、重大な問題がないこと） */
export function qaPassed(q: VideoQa): boolean {
  return q.total >= VIDEO_PASS && !q.issues.some((i) => i.severity === 'high');
}

const VISIBILITY_ISSUE_RE = /視認性|見づら|見にく|読みにく|読みづら|読めない|文字被り|文字が被|重なっ|重なり|被って|潰れ|小さすぎ|ごちゃ|見切れ|判読/i;

/** QA 指摘や所見に視認性・見づらさ系の問題が含まれるか */
export function hasVisibilityIssue(q: VideoQa): boolean {
  return q.issues.some((i) => VISIBILITY_ISSUE_RE.test(`${i.detail} ${i.fix}`)) || VISIBILITY_ISSUE_RE.test(q.summary);
}

/**
 * 動画 QA 結果から作り直し要否と、見づらい page ビートを card へ切り替えるべきかを判定する。
 * - 重大な問題（high）があるとき、または
 * - 不合格（VIDEO_PASS 未満）かつサイト画面（page）を含み、視認性・映像評価が低い（readability/visual < 14 または視認性指摘あり）とき
 */
export function shouldRebuildForQa(
  q: VideoQa,
  plan: Pick<ShortVideoPlan, 'scenes'>
): { rebuild: boolean; escalateToCard: boolean; reason?: string } {
  if (qaPassed(q)) return { rebuild: false, escalateToCard: false };
  const severe = q.issues.some((i) => i.severity === 'high');
  const hasPage = hasSitePage(plan);
  const visMentioned = hasVisibilityIssue(q);
  if (severe) {
    const escalateToCard = hasPage && (q.scores.readability < 16 || q.scores.visual < 16 || visMentioned);
    return {
      rebuild: true,
      escalateToCard,
      reason: escalateToCard ? '重大な問題あり（視認性改善のため card 切替を推奨）' : '重大な問題あり',
    };
  }
  const lowVisibilityScore = q.scores.readability < 14 || q.scores.visual < 14;
  if (hasPage && (lowVisibilityScore || visMentioned)) {
    return {
      rebuild: true,
      escalateToCard: true,
      reason: '合格点未満かつサイト画面の視認性・映像評価が低いため、見づらいビートを card に切り替えて再生成',
    };
  }
  return { rebuild: false, escalateToCard: false };
}

/** 視認性・点数不足で作り直すときに台本 AI へ渡す card 切替指示 */
export function cardEscalationFeedback(q: VideoQa, plan: Pick<ShortVideoPlan, 'scenes'>): string | undefined {
  if (!shouldRebuildForQa(q, plan).escalateToCard) return undefined;
  return [
    '【card への切替指示】サイト画面（page）の視認性・文字被り・情報過多で減点されています。',
    '指摘された page ビートは focus やスクロール位置の微調整だけで粘らず、枚数上限を気にせず積極的に図解カード（card）へ置き換えてください。',
    'ただしメインはサイトなので、最低 1 ビートはサイト画面（できれば締めのセリフとともにトップ / の比較・絞り込み UI）を全体構成に合う形で残してください。',
  ].join('\n');
}

/** 複数ラウンドの検査結果を比べ、a が b より良い動画なら true（合格 > 重大問題が少ない > 点数が高い） */
export function isBetterQa(a: VideoQa, b: VideoQa): boolean {
  const pa = qaPassed(a);
  const pb = qaPassed(b);
  if (pa !== pb) return pa;
  const ha = a.issues.filter((i) => i.severity === 'high').length;
  const hb = b.issues.filter((i) => i.severity === 'high').length;
  if (ha !== hb) return ha < hb;
  return a.total > b.total;
}

/** 100 点満点を 5 段階に（相談するかどうかの判定に使う） */
export const scoreToFive = (total: number) => Math.min(5, Math.max(1, Math.round(total / 20)));

/** 批評家の指摘を、書き直しの指示にまとめる */
export function critiqueToFeedback(c: ScriptCritique, lengthIssues: string[]): string {
  const weak = SCRIPT_RUBRIC.filter((r) => c.scores[r.key] < r.max * 0.8).map((r) => `${r.label}（${c.scores[r.key]}/${r.max}）: ${r.guide}`);
  return [
    `前回の台本の採点: ${c.total}/100（合格は ${SCRIPT_PASS} 点以上・事実の誤りなし）`,
    ...section('事実の誤り・裏付けのない記述（必ず直す）', c.factIssues),
    ...section('必ず直す点', [...c.mustFix, ...lengthIssues]),
    ...section('点の低い項目', weak),
    ...section('提案', c.suggestions),
  ].join('\n');
}

/** 動画の検査結果を、作り直しの指示にまとめる */
export function qaToFeedback(q: VideoQa): string {
  return [
    `完成した動画の検査: ${q.total}/100（合格は ${VIDEO_PASS} 点以上・重大な問題なし）`,
    q.summary,
    ...section('問題点（重大なものから）', sortIssues(q.issues).map((i) => `[${i.severity}]${i.at ? ` ${i.at}` : ''} ${i.detail} → ${i.fix}`)),
  ].join('\n');
}

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;
const sortIssues = (issues: VideoIssue[]) => [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
const section = (title: string, items: string[]) => (items.length > 0 ? [`## ${title}`, ...items.map((i) => `- ${i}`)] : []);

// ---------------------------------------------------------------------------
// 読み上げ

/** 用語（字幕での表記・読み上げの読み・AI に伝える意味） */
export interface GlossaryTerm {
  term: string;
  reading: string;
  note?: string;
}

const READING_LINE = /^\s*(?:[-*]\s*)?読み(?:方)?\s*[:：]\s*(.+?)\s*$/;
const READING_PAIR = /^(.+?)\s*(?:=|＝|->|→|⇒)\s*(.+)$/;

/**
 * Issue 本文・コメントの「読み: D-CONTACT=ディーコンタクト、HS=ヘビーシンキング」の行から読みを取り出す。
 * 区切りは「、」「,」。= の代わりに → や -> でもよい
 */
export function parseReadings(texts: string[]): GlossaryTerm[] {
  const out: GlossaryTerm[] = [];
  for (const text of texts) {
    for (const line of text.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
      const m = READING_LINE.exec(line);
      if (!m) continue;
      for (const pair of m[1].split(/[、,，]/)) {
        const p = READING_PAIR.exec(pair.trim());
        const term = p?.[1].replace(/^[`「『]|[`」』]$/g, '').trim();
        const reading = p?.[2].replace(/^[`「『]|[`」』]$/g, '').trim();
        if (term && reading && term.length <= 40 && reading.length <= 40) out.push({ term, reading });
      }
    }
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 読みの置き換え表を作る。同じ語は後に渡したもの（Issue の指定など）を優先し、長い語から置き換える。
 * 英数字で始まる・終わる語は、英単語の途中では置き換えない。大文字・小文字は区別しない
 */
export function buildReadings(terms: GlossaryTerm[]): [RegExp, string][] {
  const byTerm = new Map<string, GlossaryTerm>();
  for (const t of terms) if (t.term.trim() && t.reading.trim()) byTerm.set(t.term.trim().toLowerCase(), t);
  return [...byTerm.values()]
    .sort((a, b) => b.term.length - a.term.length)
    .map((t) => {
      const term = t.term.trim();
      const pre = /^[A-Za-z0-9]/.test(term) ? '(?<![A-Za-z0-9])' : '';
      const post = /[A-Za-z0-9]$/.test(term) ? '(?![A-Za-z0-9])' : '';
      return [new RegExp(`${pre}${escapeRe(term)}${post}`, 'gi'), t.reading.trim()];
    });
}

/** 読みに直したあとも英字のまま残る語（読みが未登録で、音声合成がつづりで読むおそれがある） */
export function unreadWords(text: string, readings: [string | RegExp, string][] = []): string[] {
  const words = toSpeech(text, readings).match(/[A-Za-z][A-Za-z0-9.\-]*/g) ?? [];
  return [...new Set(words.map((w) => w.replace(/[.\-]+$/, '')).filter((w) => (w.match(/[A-Za-z]/g) ?? []).length >= 2))];
}

/** AI に伝える用語の一覧（表記・読み・意味） */
export function describeGlossary(terms: GlossaryTerm[]): string {
  return terms
    .filter((t) => t.note)
    .map((t) => `- ${t.term}（読み: ${t.reading}）: ${t.note}`)
    .join('\n');
}

/**
 * 画面に出す文（字幕）から、音声合成に渡す読み上げ用の文を作る。
 * 記号・単位（mm / cm / m / g / % / 範囲記号）は音声合成が読み間違えやすいので読みに置き換える（字幕は元の表記のまま）。
 */
export function toSpeech(text: string, readings: [string | RegExp, string][] = []): string {
  let t = text;
  for (const [from, to] of readings) t = typeof from === 'string' ? t.split(from).join(to) : t.replace(from, to);
  return t
    .replace(/(\d)\s*[×xX✕]\s*(\d)/g, '$1かける$2')
    .replace(/([\d〇一二三四五六七八九十百千](?:mm|cm|m|g|%)?)\s*[〜~～]\s*([\d〇一二三四五六七八九十百千])/gi, '$1から$2')
    .replace(/(\d+(?:\.\d+)?)\s*mm\b/gi, '$1ミリ')
    .replace(/(\d+(?:\.\d+)?)\s*cm\b/gi, '$1センチ')
    .replace(/(\d+(?:\.\d+)?)\s*m\b/gi, '$1メートル')
    .replace(/(\d+(?:\.\d+)?)\s*g\b/gi, '$1グラム')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '$1パーセント')
    // 小数点は「てん」と読ませる（1.6グラム → 1点6グラム。音声合成が「いってんろく」と読む）
    .replace(/(\d)\.(\d)/g, '$1点$2')
    .replace(/[『』「」【】]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * エリアトラウトの台本で読み間違えやすい語。読み辞書（data/video-glossary.json）か台本の readings で
 * 読みを決めてから使う。辞書に入っている語は toSpeech で読みに置き換わるので、ここに挙げても指摘されない。
 */
export const DIFFICULT_READING_WORDS = [
  '泳層',
  '底層',
  '釣果',
  '放流',
  '居着き',
  '管釣り',
  '食い渋り',
  '見切り',
  '赤金',
  '地味色',
  '派手色',
  '魚影',
  '縦釣り',
  '止水',
  '流れ込み',
  '水温',
  '入れ食い',
] as const;

/** 読みに直したあとも、難読語が漢字のまま残っているものを返す */
export function unreadDifficultWords(text: string, readings: [string | RegExp, string][] | GlossaryTerm[] = []): string[] {
  const pairs =
    readings.length === 0
      ? []
      : Array.isArray(readings[0])
        ? (readings as [string | RegExp, string][])
        : buildReadings(readings as GlossaryTerm[]);
  const spoken = toSpeech(text, pairs);
  return [...new Set(DIFFICULT_READING_WORDS.filter((w) => spoken.includes(w)))];
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * 読み上げ用の文を Cloud TTS 向け SSML にする。
 * 句点・感嘆符の後に短い間（220ms）、読点にわずかな間（110ms）を入れて平坦な読み上げを防ぐ。
 */
export function toSsml(speech: string): string {
  const body = escapeXml(speech)
    .replace(/([。！？!?])(?=\S)/g, '$1<break time="220ms"/>')
    .replace(/([、])(?=\S)/g, '$1<break time="110ms"/>');
  return `<speak>${body}</speak>`;
}

// ---------------------------------------------------------------------------
// Issue に貼るコメント

const fence = (s: string) => '```text\n' + s + '\n```';
const cell = (s: string | undefined) => (s ?? '').replace(/\|/g, '｜').replace(/\r?\n/g, ' ');

/** 台本を、Issue 本文にそのまま貼れる形にする（as-is で再生成できるように） */
export function planToIssueScript(plan: ShortVideoPlan): string {
  return [
    '## 台本',
    ...(plan.format ? ['### 構成', formatOf(plan.format).label] : []),
    '### フック',
    plan.hook,
    '### シーン',
    '| 素材 | ナレーション | テロップ | 見せる場所 |',
    '|---|---|---|---|',
    ...plan.scenes.map((s) => `| ${cell(visualToCell(s))} | ${cell(s.line)} | ${cell(s.telop)} | ${cell(placeToCell(s))} |`),
    ...(plan.bgm ? ['### BGM', plan.bgm] : []),
  ].join('\n');
}

/** 表として読みやすく表示し、貼り付け用の元テキストを折りたたみで付ける */
const scriptBlock = (plan: ShortVideoPlan) =>
  [planToIssueScript(plan), '', '<details><summary>貼り付け用（Markdown）</summary>', '', fence(planToIssueScript(plan)), '', '</details>'].join('\n');

const HOW_TO_CONTINUE = [
  '### 次の操作',
  '- 台本や狙いを Issue 本文で直す（またはコメントで補足する）→ `/video` とコメントすると、もう一度判断します',
  '- 相談は不要で、AI の調整込みで作ってほしい → `/video go`',
  '- 書いた台本を一字一句変えずに作ってほしい → 本文の「この台本のまま作る」にチェック、または `/video as-is`',
].join('\n');

// ---------------------------------------------------------------------------
// AI に渡すサイトのデータを絞る（1分あたりのトークン数の上限に当たらないように）

const STOP_TOKENS = /^(minnow|spoon|crank|vib|vibration|lure|lures|trout|area|sinking|floating|heavy|slow|model|custom|series|shallow|deep|joint|flat|craft|works|design|designs|system|studio|pro|edition|original|special|limited|tournament)$/i;

/** ルアー名などのうち、台本の文に出てきたら「そのルアーの話」とみなす語（英数字 3 文字以上、または日本語 2 文字以上） */
function nameTokens(name: string): string[] {
  return name
    .split(/[\s・/（）()]+/)
    .map((t) => t.trim())
    .filter((t) => /[A-Za-z0-9]{3,}|[\u3040-\u30ff\u4e00-\u9fff]{2,}/.test(t) && !STOP_TOKENS.test(t));
}

/**
 * サイトのデータ（1行 = 「パス | 名前 | …」）から、台本に関係する行だけを取り出す。
 * 事実確認（批評家）に全ルアーを渡すと数万トークンになるため、関係する行に絞る。
 */
export function relevantCatalog(plan: ShortVideoPlan, catalogText: string, max = 60): string {
  const lines = catalogText.split('\n');
  const pages = new Set(plan.scenes.flatMap((s) => (s.source.kind === 'page' ? [s.source.path] : [])));
  const media = plan.scenes
    .flatMap((s) => [
      s.overlay,
      s.source.kind === 'media' ? s.source.url : undefined,
      s.source.kind === 'card' && s.source.card.template === 'vs-depth' ? s.source.card.leftImage : undefined,
      s.source.kind === 'card' && s.source.card.template === 'vs-depth' ? s.source.card.rightImage : undefined,
    ])
    .filter((x): x is string => Boolean(x));
  const cardTexts = plan.scenes.flatMap((s) => (s.source.kind === 'card' ? [JSON.stringify(s.source.card)] : []));
  const text = [plan.hook, plan.youtubeTitle ?? '', plan.caption, ...plan.scenes.flatMap((s) => [s.line, s.telop ?? '']), ...cardTexts].join(' ').toLowerCase();
  const picked = lines.filter((line) => {
    const [p = '', name = ''] = line.split(' | ').map((x) => x.trim());
    if (pages.has(p) || media.some((m) => line.includes(m))) return true;
    return nameTokens(name).some((t) => text.includes(t.toLowerCase()));
  });
  return picked.length ? picked.slice(0, max).join('\n') : '（台本に出てくるルアー・ページはありません）';
}

// ---------------------------------------------------------------------------
// 既存の動画との重複を避ける

/** ワークフローが集めた、既存の動画の Issue（本文と、動画を作ったときのコメントの台本） */
export interface ExistingVideo {
  number: number;
  title: string;
  /** done / draft / proposal / closed など */
  status: string;
  body: string;
  /** 最後に動画を作ったときのコメントにある台本（貼り付け用の Markdown） */
  script?: string;
}

/** 動画を作ったときのコメントから、貼り付け用の台本（```text … ``` の中の「## 台本」）を取り出す */
export function extractScriptFromComment(comment: string): string | undefined {
  const blocks = [...comment.matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]).filter((b) => b.startsWith('## 台本'));
  return blocks[blocks.length - 1];
}

export interface VideoSummary {
  number: number;
  title: string;
  status: string;
  goal: string;
  hook?: string;
  narration: string;
  pages: string[];
  /** 似ている度合いを測るための文（タイトル・狙い・フック・ナレーション） */
  text: string;
}

export function summarizeExistingVideo(v: ExistingVideo): VideoSummary {
  const fromBody = parseVideoIssue(v.title, v.body);
  const fromScript = v.script ? parseVideoIssue(v.title, v.script).script : undefined;
  const script = fromScript?.scenes?.length ? fromScript : fromBody.script;
  const scenes = script.scenes ?? [];
  const narration = scenes.map((s) => s.line ?? '').join('');
  const pages = [...new Set(scenes.flatMap((s) => (s.source?.kind === 'page' ? [s.source.path] : [])))];
  const title = v.title.replace(/^\[動画\]\s*/, '');
  const goal = fromBody.goal.split(/\n###/)[0].trim().slice(0, 200);
  return { number: v.number, title, status: v.status, goal, hook: script.hook, narration, pages, text: [title, goal, script.hook ?? '', narration].join(' ') };
}

/** AI に渡す既存の動画の一覧（新しいものから） */
export function describeExistingVideos(list: VideoSummary[], max = 40): string {
  if (list.length === 0) return '（なし）';
  return [...list]
    .sort((a, b) => b.number - a.number)
    .slice(0, max)
    .map((v) => `- #${v.number}［${v.status}］${v.title}｜狙い: ${v.goal.replace(/\s+/g, ' ')}${v.hook ? `｜フック: ${v.hook}` : ''}${v.pages.length ? `｜ページ: ${v.pages.join(' ')}` : ''}`)
    .join('\n');
}

const bigrams = (s: string): Map<string, number> => {
  const t = s.toLowerCase().normalize('NFKC').replace(/[\s\p{P}\p{S}]+/gu, '');
  const m = new Map<string, number>();
  for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) ?? 0) + 1);
  return m;
};

/** 文の似ている度合い（文字の2文字組の Dice 係数。0〜1。日本語でも言い回しの違いに強い） */
export function textSimilarity(a: string, b: string): number {
  const x = bigrams(a);
  const y = bigrams(b);
  let inter = 0;
  let total = 0;
  for (const [k, n] of x) {
    inter += Math.min(n, y.get(k) ?? 0);
    total += n;
  }
  for (const n of y.values()) total += n;
  return total === 0 ? 0 : (2 * inter) / total;
}

/** これ以上似ていたら「ほぼ同じ動画」とみなす（タイトル＋狙い同士で比べる） */
export const DUPLICATE_THRESHOLD = 0.5;

/** 一番似ている既存の動画（しきい値以上のときだけ） */
export function findDuplicate(text: string, existing: { number: number; title: string; text: string }[], threshold = DUPLICATE_THRESHOLD) {
  let best: { number: number; title: string; score: number } | undefined;
  for (const e of existing) {
    const score = textSimilarity(text, e.text);
    if (score >= threshold && (!best || score > best.score)) best = { number: e.number, title: e.title, score };
  }
  return best;
}

// ---------------------------------------------------------------------------
// 動画の提案・やり取りの順序（PR 79 / PR 87）

export interface VideoProposal {
  /** Issue のタイトル（「[動画] 」は付けない） */
  title: string;
  /** 動画の狙い（誰に・何を伝えて・見終わったらどうしてほしいか） */
  goal: string;
  /** 台本の根拠になる一般的な事実（ネットの調査。出典つき） */
  facts: { text: string; source?: { title: string; url: string } }[];
  /** なぜ今このテーマか（検索されやすさ・流行） */
  whyNow: string;
  recommendedMode: VideoMode;
  modeReason: string;
}

const PROPOSAL_LABEL = 'video-proposal';
const CHECKED_MARKER = 'ai-checked-plan:v1';

/** 本文の「## 台本」の節（次の「## 」見出しまで）。空白の違いは無視する */
export function scriptSection(body: string): string | undefined {
  const m = /^## 台本[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(body.replace(/\r\n/g, '\n'));
  return m ? m[0].replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim() : undefined;
}

const hashScript = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

export function embedCheckedPlan(plan: ShortVideoPlan, critique: ScriptCritique): string {
  const hash = hashScript(scriptSection(planToIssueScript(plan)) ?? '');
  const data = Buffer.from(JSON.stringify({ hash, critique, plan }), 'utf8').toString('base64');
  return `<!-- ${CHECKED_MARKER} ${data} -->`;
}

/**
 * コメントがコマンド（/video など）だけか。人の指示・前回の結果のコメントがあれば、チェック済みの台本は使わずに書き直す
 * （コメントの指示を無視しないように）
 */
export function onlyCommands(comments: { body: string }[]): boolean {
  return comments.every((c) => c.body.split(/\r?\n/).every((l) => !l.trim() || /^\/video(\s+\S+)?$/i.test(l.trim())));
}

// ---------------------------------------------------------------------------
// やり取りの順序（作成 → コメント → 作成 …）。コメントは「直前に作った動画」への指示として読む

const BOT_LOGIN = 'github-actions[bot]';
const BODY_SCRIPT_MARKER = 'video-body-script';

export interface IssueComment {
  author: string;
  body: string;
  createdAt: string;
}

/**
 * 結果・相談のコメントに隠して残す、そのときの本文の台本の指紋。
 * 次の実行で本文の台本と比べ、作った後に本文の台本が手で直されたかを見分ける
 */
export function bodyScriptMarker(body: string): string {
  return `<!-- ${BODY_SCRIPT_MARKER} ${hashScript(scriptSection(body) ?? '')} -->`;
}

/** 動画を作った（または作る前に相談した）ときのボットのコメント。失敗のお知らせは含めない */
const isVideoReply = (c: IssueComment) => c.author === BOT_LOGIN && c.body.trimStart().startsWith('## 🎬');

/** コマンドだけの行（/video など）を除いた本文 */
const withoutCommands = (body: string) =>
  body
    .split(/\r?\n/)
    .filter((l) => !/^\/video(\s+\S+)?$/i.test(l.trim()))
    .join('\n')
    .trim();

export interface DiscussionContext {
  /**
   * 最後に作った台本（最新の結果・相談のコメントにある「## 台本」の Markdown）。
   * まだ作っていない、または作った後に本文の台本が手で直されたときは undefined（本文の台本が土台）
   */
  latestScript?: string;
  /** 最新の結果・相談のコメントの所見（品質チェック・直したところ・切り口の案など。台本と投稿用は除く） */
  latestReview?: string;
  /** 最新の結果・相談のコメントより後の、人のコメント（今回の指示） */
  newInstructions: IssueComment[];
  /** それより前の、人のコメント（反映済みのはず） */
  earlierInstructions: IssueComment[];
}

/** やり取りを「前回作ったもの」「その後の指示（今回の指示）」「それより前の指示」に分ける */
export function splitDiscussion(comments: IssueComment[], issueBody: string): DiscussionContext {
  const sorted = [...comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let idx = -1;
  sorted.forEach((c, i) => {
    if (isVideoReply(c)) idx = i;
  });
  const human = (list: IssueComment[]) =>
    list.filter((c) => c.author !== BOT_LOGIN).map((c) => ({ ...c, body: withoutCommands(c.body) })).filter((c) => c.body);
  if (idx < 0) return { newInstructions: human(sorted), earlierInstructions: [] };

  const latest = sorted[idx].body;
  const recorded = new RegExp(`<!-- ${BODY_SCRIPT_MARKER} ([0-9a-f]+) -->`).exec(latest)?.[1];
  const bodyEdited = recorded !== undefined && recorded !== hashScript(scriptSection(issueBody) ?? '');
  const cut = /^### (台本|AI が直すとしたら)/m.exec(latest);
  const review = (cut ? latest.slice(0, cut.index) : latest).replace(/<!--[\s\S]*?-->/g, '').trim();
  return {
    latestScript: bodyEdited ? undefined : extractScriptFromComment(latest),
    latestReview: review || undefined,
    newInstructions: human(sorted.slice(idx + 1)),
    earlierInstructions: human(sorted.slice(0, idx)),
  };
}

/**
 * Issue 全体のコメント履歴から、視認性・見づらさの指摘や不合格スコアが繰り返されているかを検出する。
 * 繰り返されている場合は、見づらい page ビートを card に逃がすエスカレーション指示を返す。
 */
export function detectRepeatedVisibilityIssues(comments: IssueComment[]): {
  escalate: boolean;
  visibilityHits: number;
  failedVideoCount: number;
  guidance?: string;
} {
  let visibilityHits = 0;
  let failedVideoCount = 0;
  for (const c of comments) {
    if (isVideoReply(c)) {
      const cut = /^### (台本|AI が直すとしたら)/m.exec(c.body);
      const reviewPart = (cut ? c.body.slice(0, cut.index) : c.body).replace(/<!--[\s\S]*?-->/g, '');
      const readMatch = /\|\s*文字の読みやすさ\s*\|\s*(\d+)\s*\/\s*20\s*\|/.exec(reviewPart);
      const visMatch = /\|\s*映像の質と変化\s*\|\s*(\d+)\s*\/\s*20\s*\|/.exec(reviewPart);
      const lowRead = readMatch ? Number.parseInt(readMatch[1], 10) < 14 : false;
      const lowVis = visMatch ? Number.parseInt(visMatch[1], 10) < 14 : false;
      if (lowRead || lowVis || VISIBILITY_ISSUE_RE.test(reviewPart)) {
        visibilityHits++;
      }
      const totalMatch = /完成した動画:\s*\*\*(\d+)\s*\/\s*100\*\*/.exec(reviewPart);
      if (totalMatch && Number.parseInt(totalMatch[1], 10) < VIDEO_PASS) {
        failedVideoCount++;
      }
    } else if (c.author !== BOT_LOGIN) {
      const text = withoutCommands(c.body);
      if (text && VISIBILITY_ISSUE_RE.test(text)) {
        visibilityHits++;
      }
    }
  }
  const escalate = visibilityHits >= 2 || failedVideoCount >= 2;
  if (!escalate) return { escalate: false, visibilityHits, failedVideoCount };
  const reason =
    visibilityHits >= 2
      ? `過去のレビュー・コメントで視認性や見づらさが ${visibilityHits} 回指摘されています。`
      : `過去の動画生成で合格点（${VIDEO_PASS}点）に届かない状態が ${failedVideoCount} 回続いています。`;
  return {
    escalate: true,
    visibilityHits,
    failedVideoCount,
    guidance: [
      reason,
      '問題が起きやすいサイト画面（page）ビートは focus やスクロール位置の微調整だけで粘らず、枚数上限を気にせず積極的に図解カード（card）へ切り替えて見やすく構成してください。',
      'ただしメインはサイトのため、最低 1 ビートはサイト画面（できれば締めのセリフとともにトップ / の比較・絞り込み UI）を全体構成に合う形で残してください。',
    ].join('\n'),
  };
}

/** 埋め込まれたチェック済みの台本。台本の部分が変えられていたら（または埋め込みがなければ）undefined */
export function readCheckedPlan(body: string): { plan: ShortVideoPlan; critique: ScriptCritique } | undefined {
  const m = new RegExp(`<!-- ${CHECKED_MARKER} ([A-Za-z0-9+/=]+) -->`).exec(body);
  if (!m) return undefined;
  try {
    const { hash, critique, plan } = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')) as { hash: string; critique: ScriptCritique; plan: ShortVideoPlan };
    const current = scriptSection(body);
    return current !== undefined && hashScript(current) === hash && plan?.scenes?.length ? { plan, critique } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 提案を Issue にする。本文はショート動画のテンプレートと同じ形なので、ラベル（video-slide / video-veo）を
 * 付ければ、そのまま動画にできる。提案の Issue には video-proposal だけを付ける（付けた時点で動画が作られないように）
 */
export function proposalIssue(
  p: VideoProposal,
  plan: ShortVideoPlan,
  critique?: ScriptCritique,
  angles?: ScriptAngle[]
): { title: string; body: string; labels: string[] } {
  const label = (m: VideoMode) => (m === 'veo' ? 'video-veo' : 'video-slide');
  const other: VideoMode = p.recommendedMode === 'veo' ? 'slide' : 'veo';
  const facts = p.facts.map((f) => `- ${f.text}${f.source ? `（出典: [${f.source.title.replace(/[[\]]/g, '')}](${f.source.url})）` : ''}`);
  const weak = critique && critique.total < SCRIPT_PASS;
  const status = videoStatusBlock({ stage: 'proposal', recommended: p.recommendedMode, scriptScore: critique?.total, updatedAt: new Date().toISOString(), runs: [] });
  const body = [
    status,
    '## 動画の狙い',
    p.goal,
    ...(facts.length ? ['', '### 根拠（ネットの調査・出典つき）', ...facts] : []),
    '',
    planToIssueScript(plan),
    '',
    '## オプション',
    '- [ ] この台本のまま作る（AI に編集させない）',
    '',
    '## 提案メモ（AI）',
    `- 推奨: **\`${label(p.recommendedMode)}\`** … ${p.modeReason}`,
    `- なぜこのテーマか: ${p.whyNow}`,
    critique
      ? `- 台本の採点: **${critique.total} / 100**（合格 ${SCRIPT_PASS}）${weak ? ' ⚠️ 合格点に届いていません。動画にするなら、狙いや台本を直してからがおすすめ' : ''}`
      : '',
    ...(plan.youtubeTitle ? [`- YouTube のタイトル案: ${plan.youtubeTitle}`] : []),
    '',
    ...anglesSection(angles),
    '### 動画にするには',
    `- このまま作る → ラベル \`${label(p.recommendedMode)}\`（推奨）を付ける。\`${label(other)}\` でも作れる`,
    '- 直したい → 本文を編集してからラベルを付ける（一字一句このまま作るなら「この台本のまま作る」にチェック）',
    '- 動画にしない → この Issue を閉じる',
    ...(critique ? ['', embedCheckedPlan(plan, critique)] : []),
  ]
    .filter((l) => l !== '')
    .join('\n')
    .replace(/\n(##)/g, '\n\n$1');
  return { title: `[動画] ${p.title}`, body, labels: [PROPOSAL_LABEL] };
}

// ---------------------------------------------------------------------------
// Issue 本文の一番上に置く「現状」（点数・保存先・次にやること）。
// 提案の作成時に置き、動画を作るたびに video-generate.yml がこの部分だけを差し替える（本文のほかの部分は触らない）。
// 開始・終了の印は .github/scripts/video-status.cjs と同じにすること。

export const VIDEO_STATUS_START = '<!-- video-status:start -->';
export const VIDEO_STATUS_END = '<!-- video-status:end -->';
const VIDEO_STATUS_DATA = 'video-status-data:v1';
/** 結果コメントの URL。コメントを作った後にワークフローが置き換える */
export const RESULT_COMMENT_PLACEHOLDER = '{{RESULT_COMMENT_URL}}';
/**
 * Google Drive のリンク。動画づくりの後の別のステップが Drive にコピーし、結果のコメント・現状を書くときに
 * ワークフローがリンク（失敗したらその旨）に置き換える（Drive の鍵を動画づくりのステップに渡さないため）
 */
export const DRIVE_LINK_PLACEHOLDER = '{{GDRIVE_LINK}}';
/** Actions の Artifacts の保存日数（video-generate.yml の retention-days と同じ） */
const ARTIFACT_RETENTION_DAYS = 30;
/** 本文に残す実行の履歴の件数 */
const MAX_RUN_HISTORY = 10;

export type VideoStage = 'proposal' | 'discuss' | 'draft' | 'done';

export interface VideoRunRecord {
  /** 実行した日時（ISO 8601） */
  at: string;
  result: Exclude<VideoStage, 'proposal'>;
  mode: VideoMode;
  scriptScore?: number;
  videoScore?: number;
  durationSec?: number;
  veoClips?: number;
  runUrl?: string;
  /** Cloud Storage の保存先（gs://バケット/パス） */
  storagePath?: string;
  /** Google Drive にもコピーしたときの、マイドライブ直下のフォルダ名 */
  driveFolder?: string;
  /** 動画のファイル名 */
  file?: string;
}

export interface VideoStatus {
  stage: VideoStage;
  /** 提案の段階の推奨（提案の Issue だけ） */
  recommended?: VideoMode;
  /** 最新の台本の点（提案の段階では提案時の採点） */
  scriptScore?: number;
  updatedAt: string;
  /** 新しい順 */
  runs: VideoRunRecord[];
  /** Cloud Storage のコンソールのリンクに付けるプロジェクト ID */
  projectId?: string;
}

const STATUS_BLOCK_RE = new RegExp(`${VIDEO_STATUS_START}[\\s\\S]*?${VIDEO_STATUS_END}\\n*`);

/** 「現状」の部分を除いた本文（AI に渡す・台本を読むときに使う） */
export function stripVideoStatus(body: string): string {
  return body.replace(/\r\n/g, '\n').replace(STATUS_BLOCK_RE, '');
}

/** 本文の「現状」に埋め込んだ前回までの状態 */
export function readVideoStatus(body: string): VideoStatus | undefined {
  const block = STATUS_BLOCK_RE.exec(body.replace(/\r\n/g, '\n'))?.[0];
  const m = block && new RegExp(`<!-- ${VIDEO_STATUS_DATA} ([A-Za-z0-9+/=]+) -->`).exec(block);
  if (!m) return undefined;
  try {
    const s = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')) as VideoStatus;
    return s && Array.isArray(s.runs) ? s : undefined;
  } catch {
    return undefined;
  }
}

/** 前回までの状態に今回の実行を足す（新しい順・上限 MAX_RUN_HISTORY 件） */
export function nextVideoStatus(prev: VideoStatus | undefined, run: VideoRunRecord, projectId?: string): VideoStatus {
  return {
    stage: run.result,
    scriptScore: run.scriptScore ?? prev?.scriptScore,
    updatedAt: run.at,
    runs: [run, ...(prev?.runs ?? [])].slice(0, MAX_RUN_HISTORY),
    ...(projectId ? { projectId } : {}),
  };
}

/** gs://バケット/パス → ブラウザで開ける URL（Google にログインしていて、バケットを見る権限がある人だけ開ける） */
export function storageLinks(gsPath: string, projectId?: string): { open: string; console: string } | undefined {
  const m = /^gs:\/\/([^/]+)\/(.+)$/.exec(gsPath);
  if (!m) return undefined;
  const object = m[2].split('/').map(encodeURIComponent).join('/');
  const project = projectId ? `?project=${encodeURIComponent(projectId)}` : '';
  return {
    open: `https://storage.cloud.google.com/${m[1]}/${object}`,
    console: `https://console.cloud.google.com/storage/browser/_details/${m[1]}/${object}${project}`,
  };
}

const jst = (iso: string) =>
  new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const jstDate = (iso: string) =>
  new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const modeLabel = (m: VideoMode) => (m === 'veo' ? 'video-veo' : 'video-slide');
const scoreCell = (score: number | undefined, pass: number) => (score === undefined ? '—' : `${score} / 100（合格 ${pass}）${score >= pass ? ' ✅' : ' ❌'}`);

const STAGE_TEXT: Record<VideoStage, string> = {
  proposal: '💡 提案（まだ動画は作っていません）',
  discuss: '💬 相談中（点数が低いため、まだ動画は作っていません）',
  draft: '📝 下書き（品質基準に届いていません。投稿しないでください）',
  done: '✅ 完成（品質基準を満たしました。投稿してよい）',
};
const RESULT_SHORT: Record<VideoRunRecord['result'], string> = { discuss: '💬 相談', draft: '📝 下書き', done: '✅ 完成' };

function nextStep(s: VideoStatus): string {
  switch (s.stage) {
    case 'proposal':
      return `台本を確認して、ラベル \`${modeLabel(s.recommended ?? 'slide')}\`${s.recommended ? '（推奨）' : ''}を付けると作ります。作らないなら閉じる`;
    case 'discuss':
      return '最新の結果コメントの「気になる点」「提案」を見て本文を直し `/video`。このまま作るなら `/video go`';
    case 'draft':
      return '最新の結果コメントの「品質チェック」を見て台本・素材を直し、`/video` で作り直す';
    case 'done':
      return '最新の結果コメントの「投稿用の説明文」を使って投稿する。投稿したら閉じる';
  }
}

/** 本文の一番上に置く「現状」の Markdown（開始・終了の印つき） */
export function videoStatusBlock(s: VideoStatus): string {
  const last = s.runs[0];
  const rows: [string, string][] = [['状態', STAGE_TEXT[s.stage]]];
  if (s.stage === 'proposal') {
    rows.push(['台本の点（提案時）', scoreCell(s.scriptScore, SCRIPT_PASS)]);
  } else if (last) {
    rows.push(['台本の点', scoreCell(last.scriptScore ?? s.scriptScore, SCRIPT_PASS)]);
    if (last.result !== 'discuss') rows.push(['動画の点', scoreCell(last.videoScore, VIDEO_PASS)]);
    if (last.result !== 'discuss') {
      const links: string[] = [];
      // スマホ・Finder から見やすい Google Drive を先頭に
      if (last.driveFolder) links.push(DRIVE_LINK_PLACEHOLDER);
      const gs = last.storagePath ? storageLinks(last.storagePath, s.projectId) : undefined;
      if (gs) links.push(`[▶ 再生・ダウンロード](${gs.open})`, `[Cloud Console](${gs.console})`);
      if (last.runUrl) {
        const until = new Date(new Date(last.at).getTime() + ARTIFACT_RETENTION_DAYS * 86_400_000).toISOString();
        links.push(`[Actions の Artifacts](${last.runUrl})（${jstDate(until)} まで）`);
      }
      rows.push(['最新の動画', links.join(' / ') || '（保存先なし）']);
      const places = [
        ...(last.driveFolder ? [`Google Drive: \`マイドライブ/${last.driveFolder}/${last.file ?? ''}\`（Finder では「Google Drive」の中）`] : []),
        ...(last.storagePath ? [`\`${last.storagePath}\``] : []),
      ];
      if (places.length) rows.push(['保存先', places.join('<br>')]);
      const spec = [`\`${modeLabel(last.mode)}\``, last.durationSec ? `約 ${Math.round(last.durationSec)} 秒` : '', `Veo の新規生成 ${last.veoClips ?? 0} 本`].filter(Boolean);
      rows.push(['形式', spec.join(' / ')]);
    }
    rows.push(['最新の結果', [`[結果コメント](${RESULT_COMMENT_PLACEHOLDER})`, ...(last.runUrl ? [`[実行ログ](${last.runUrl})`] : [])].join(' / ')]);
  }
  rows.push(['次にやること', nextStep(s)], ['更新', jst(s.updatedAt)]);

  const history =
    s.runs.length > 1
      ? [
          '',
          `<details><summary>これまでの実行（${s.runs.length} 回${s.runs.length >= MAX_RUN_HISTORY ? '・新しい順に最大 ' + MAX_RUN_HISTORY + ' 件' : ''}）</summary>`,
          '',
          '| 日時 | 結果 | 形式 | 台本 | 動画 | 動画ファイル |',
          '|---|---|---|---|---|---|',
          ...s.runs.map((r) => {
            const gs = r.storagePath ? storageLinks(r.storagePath, s.projectId) : undefined;
            const file = gs ? `[${r.storagePath!.split('/').pop()}](${gs.open})` : r.runUrl && r.result !== 'discuss' ? `[Artifacts](${r.runUrl})` : '—';
            return `| ${jst(r.at)} | ${RESULT_SHORT[r.result]} | ${r.mode} | ${r.scriptScore ?? '—'} | ${r.videoScore ?? '—'} | ${file} |`;
          }),
          '',
          '</details>',
        ]
      : [];
  const data = Buffer.from(JSON.stringify(s), 'utf8').toString('base64');
  return [
    VIDEO_STATUS_START,
    '### 📊 現状（自動で更新）',
    '',
    '| | |',
    '|---|---|',
    ...rows.map(([k, v]) => `| ${k} | ${v.replace(/\|/g, '\\|')} |`),
    ...history,
    '',
    `<!-- ${VIDEO_STATUS_DATA} ${data} -->`,
    VIDEO_STATUS_END,
  ].join('\n');
}

/** 本文の「現状」を差し替える（無ければ一番上に置く） */
export function upsertVideoStatus(body: string, block: string): string {
  const normalized = body.replace(/\r\n/g, '\n');
  return STATUS_BLOCK_RE.test(normalized) ? normalized.replace(STATUS_BLOCK_RE, `${block}\n\n`) : `${block}\n\n${normalized}`;
}

export interface QualityReport {
  /** 台本の採点（書き直しのたびに追加） */
  script: ScriptCritique[];
  /** 完成した動画の検査（作り直しのたびに追加） */
  video: VideoQa[];
  /** 採用した台本採点のインデックス（未指定時は末尾） */
  adoptedScriptIndex?: number;
  /** 採用した動画検査のインデックス（未指定時は末尾） */
  adoptedVideoIndex?: number;
  /** 最終的に品質基準を満たしたか */
  passed: boolean;
}

function scoreTable<K extends string>(rubric: readonly { key: K; label: string; max: number }[], scores: Record<K, number>): string[] {
  return ['| 項目 | 点 |', '|---|---|', ...rubric.map((r) => `| ${r.label} | ${scores[r.key]} / ${r.max} |`)];
}

export function qualitySection(q: QualityReport): string[] {
  const scriptIdx = q.adoptedScriptIndex ?? q.script.length - 1;
  const videoIdx = q.adoptedVideoIndex ?? q.video.length - 1;
  const lastScript = q.script[scriptIdx];
  const lastVideo = q.video[videoIdx];
  const out = ['### 品質チェック'];
  if (lastScript) {
    out.push(
      `- 台本: **${lastScript.total} / 100**（合格 ${SCRIPT_PASS}）${q.script.length > 1 ? ` … ${q.script.map((c) => c.total).join(' → ')}（${q.script.length - 1} 回書き直し）` : ''}`
    );
  }
  if (lastVideo) {
    const adoptedNote = videoIdx < q.video.length - 1 ? `・${videoIdx + 1} 本目を採用` : '';
    out.push(
      `- 完成した動画: **${lastVideo.total} / 100**（合格 ${VIDEO_PASS}）${q.video.length > 1 ? ` … ${q.video.map((v) => v.total).join(' → ')}（${q.video.length - 1} 回作り直し${adoptedNote}）` : ''}`
    );
    if (lastVideo.summary) out.push(`- 所見: ${lastVideo.summary}`);
  }
  out.push('');
  const details: string[] = [];
  if (lastScript) {
    details.push('**台本の内訳**', '', ...scoreTable(SCRIPT_RUBRIC, lastScript.scores), '');
    if (lastScript.factIssues.length) details.push('事実の指摘:', ...lastScript.factIssues.map((i) => `- ${i}`), '');
    if (lastScript.suggestions.length) details.push('提案:', ...lastScript.suggestions.map((i) => `- ${i}`), '');
  }
  if (lastVideo) {
    details.push('**動画の内訳**', '', ...scoreTable(VIDEO_RUBRIC, lastVideo.scores), '');
    if (lastVideo.issues.length) {
      details.push('問題点:', ...sortIssues(lastVideo.issues).map((i) => `- [${i.severity}]${i.at ? ` ${i.at}` : ''} ${i.detail}（→ ${i.fix}）`), '');
    }
  }
  if (details.length) out.push('<details><summary>採点の内訳</summary>', '', ...details, '</details>', '');
  return out;
}

export function discussionComment(review: ScriptReview, quality?: QualityReport): string {
  return [
    '## 🎬 作る前に相談させてください',
    `見込み: **${review.score} / 5**（${DISCUSS_MAX_SCORE} 以下のため、動画はまだ作っていません）`,
    '',
    ...anglesSection(review.angles),
    '### 気になる点',
    ...review.problems.map((p) => `- ${p}`),
    '',
    '### 提案',
    ...review.proposals.map((p) => `- ${p}`),
    '',
    ...(quality ? ['', ...qualitySection(quality)] : []),
    '### AI が直すとしたらこの台本（たたき台）',
    '',
    scriptBlock(review.plan),
    '',
    HOW_TO_CONTINUE,
  ].join('\n');
}

export function resultComment(opts: {
  review: ScriptReview;
  decision: Decision;
  plan: ShortVideoPlan;
  mode: VideoMode;
  durationSec: number;
  veoClips: number;
  notes: string[];
  runUrl: string;
  storagePath?: string;
  /** Google Drive にもコピーするときのフォルダ名（リンクはワークフローが置き換える） */
  driveFolder?: string;
  quality?: QualityReport;
  /** 使った BGM（曲名 / 作曲者（ファイル名））。投稿の説明文にクレジットとして付ける */
  bgm?: string;
  /** 素材ライブラリから使った素材・新しく保存した素材（gs:// と説明） */
  assets?: string[];
}): string {
  const { review, decision, plan, mode, durationSec, veoClips, notes, runUrl, storagePath, driveFolder, quality, bgm, assets } = opts;
  const draft = quality && !quality.passed;
  const sec = (title: string, items: string[]) => (items.length > 0 ? [title, ...items.map((c) => `- ${c}`), ''] : []);
  const advice =
    decision.keptAsIs && review.reasons.length > 0
      ? ['<details><summary>参考: AI の所見（台本には反映していません）</summary>', '', ...review.reasons.map((r) => `- ${r}`), '', '</details>', '']
      : [];
  return [
    draft ? '## 🎬 下書きを作成しました（品質基準に届いていません）' : '## 🎬 ショート動画を作成しました',
    ...(draft
      ? ['', '> 自動の書き直し・作り直しでも基準に届かなかったため、**このまま投稿しないでください**。下の「品質チェック」を見て、台本や素材を直してから `/video` で作り直してください。', '']
      : []),
    `- 判断: ${decision.why}（見込み ${review.score} / 5）`,
    `- 形式: \`${mode}\`（Veo の新規生成 ${veoClips} 本）/ 長さ: 約 ${Math.round(durationSec)} 秒 / ${plan.scenes.length} ビート`,
    `- BGM: ${bgm ?? 'なし'}`,
    `- ダウンロード: ${driveFolder ? `${DRIVE_LINK_PLACEHOLDER} / ` : ''}[Actions の Artifacts](${runUrl})（30日で削除）${storagePath ? ` / Cloud Storage: \`${storagePath}\`` : ''}`,
    '',
    ...sec('### 使った素材（素材ライブラリ）', (assets ?? []).map((a) => `\`${a}\``)),
    ...(quality ? qualitySection(quality) : []),
    ...anglesSection(review.angles),
    ...sec('### お知らせ', notes),
    ...(decision.keptAsIs ? [] : sec('### AI が直したところ', review.changes)),
    ...advice,
    '### 台本（Issue 本文に貼って直せば、`/video as-is` で作り直せます）',
    '',
    scriptBlock(plan),
    '',
    '### 投稿用の説明文',
    ...(plan.youtubeTitle ? ['YouTube Shorts のタイトル:', fence(plan.youtubeTitle)] : []),
    fence(`${plan.caption}\n\n${plan.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}${bgm ? `\n\n♪ BGM: ${bgm.replace(/（[^）]*）$/, '')}` : ''}`),
    ...(plan.commentPrompt ? ['固定コメント案（二択）:', fence(plan.commentPrompt)] : []),
    '',
    '### 投稿チェック',
    '- [ ] YouTube Shorts',
    '- [ ] TikTok',
    '- [ ] Instagram Reels',
    '- [ ] X',
    '',
    HOW_TO_CONTINUE.replace('もう一度判断します', 'もう一度判断して作り直します'),
  ].join('\n');
}
