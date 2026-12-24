import type { LureListItem } from './listData';
import type { BuoyancyType } from './types';

export const DEFAULT_BOX_ID = 'default';
export const DEFAULT_BOX_NAME = 'メインボックス';

export interface LureBoxItem {
  slug: string;
  variationName?: string;
  color?: string;
}

export interface LureBox {
  id: string;
  name: string;
  slugs: string[];
  items?: LureBoxItem[];
  tag?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedBoxData {
  name: string;
  slugs: string[];
  items?: LureBoxItem[];
  tag?: string;
}

export interface BoxSituationTag {
  id: string;
  label: string;
  shortDescription: string;
  features: string;
  advice: string;
}

export const BOX_SITUATION_TAGS: BoxSituationTag[] = [
  {
    id: 'stocking-rush',
    label: '放流直後・高活性',
    shortDescription: 'スピード・アピール・オレキン',
    features:
      '魚が放流された直後や朝イチのタイミング。活性が非常に高く、派手な動きや色に強く反応します。',
    advice:
      '1.5g〜2.5g程度の重めのスプーンや、強波動のクランクが必須です。カラーはオレキン（オレンジゴールド）や赤金など、遠くからでも目立つアピール系を中心に、スピードを落とさずテンポよく探るのが基本です。',
  },
  {
    id: 'tough-condition',
    label: '日中・渋い時間帯',
    shortDescription: '食わせ・スロー・ペレットカラー',
    features:
      '放流から時間が経過し、魚がルアーを見切り始めた状況。プレッシャーが高まり、速い動きや派手な色を嫌うようになります。',
    advice:
      '0.5g〜0.9gのマイクロスプーンや、ゆっくり引けるちびクランク、ニョロ系などが活躍します。カラーはカラシ、ブラウン、オリーブといったペレット（餌）に近いナチュラル系を選び、デッドスローに誘うのが打開策になります。',
  },
  {
    id: 'top-water-rise',
    label: '夕まづめ・表層ライズ',
    shortDescription: 'トップ・表層・シルエット',
    features:
      '虫がハッチし始め、魚の意識が水面に向いている状況。水面でパチャパチャとライズが起きている時に有効です。',
    advice:
      'トップウォータープラグや、水面直下を引ける0.4g程度の超軽量スプーンが武器になります。着水音で寄せて、水面の波紋やシルエットで喰わせる釣りが楽しめます。黒やクリア系のカラーも効果的です。',
  },
  {
    id: 'bottom-strategy',
    label: '冬場・ボトム攻略',
    shortDescription: '底・リアクション・デジ巻き',
    features:
      '厳冬期など水温が低く、魚が池の底に固まっている状況。中層を引いても反応が得られない時に必須のパターンです。',
    advice:
      'メタルバイブレーションやボトムプラグ、ダートマジックなどが活躍します。底まで沈めてから、デジ巻き（リールを半回転ずつパッパッと巻く）やリフト＆フォールで、魚の目の前で跳ねさせてリアクションバイトを誘います。',
  },
  {
    id: 'big-one-target',
    label: '大物・イロモノ狙い',
    shortDescription: '大型ミノー・ダート・色物',
    features:
      'イトウや大型ブラウン、イワナ系（イロモノ）を狙う特化パターン。普通に巻くだけでは口を使わない大型魚の闘争心を刺激します。',
    advice:
      '60mm〜70mmクラスの大型ミノーや、左右に大きくダートするミノーイングが圧倒的な釣果差を生みます。ジャークやトゥイッチを駆使して「逃げ惑う小魚」を演出し、大型魚のスイッチを入れる攻撃的な釣りです。',
  },
];

export const GENERAL_COLOR_PRESETS = [
  'オレキン (オレンジゴールド)',
  'アカキン (レッドゴールド)',
  '放流系アピール (チャート / ピンク)',
  'カラシ / 黄色系',
  'ブラウン / オリーブ系 (ペレット系)',
  'ダーク / ブラック系 (シルエット重視)',
  'クリア系 (透明)',
  'グロー / 蓄光系',
  'メタリック / シルバー系',
  'その他 / オリジナルカラー',
] as const;

export interface CategoryCounts {
  spoon: number;
  crank: number;
  minnow: number;
  vibration: number;
  bottom: number;
  other: number;
}

export interface SpoonWeightCounts {
  under1g: number; // 〜1.0g (マイクロ)
  standard: number; // 1.0〜1.8g (スタンダード)
  over18g: number; // 1.8g〜 (ヘビー・放流)
}

export interface BuoyancyCounts {
  floating: number;
  sinking: number;
  heavySinking: number;
  suspending: number;
}

export interface LengthCounts {
  compact: number; // <= 25mm (マイクロ)
  standard: number; // 26 - 35mm
  mid: number; // 36 - 50mm
  large: number; // >= 51mm (大型ミノー等)
}

export interface BoxDistribution {
  total: number;
  category: CategoryCounts;
  categoryPercentages: CategoryCounts;
  spoonWeight: SpoonWeightCounts;
  spoonWeightPercentages: SpoonWeightCounts;
  spoonTotal: number;
}

export interface RecommendationReason {
  id: string;
  type: 'category' | 'weight' | 'buoyancy' | 'length' | 'balanced' | 'situation';
  title: string;
  description: string;
  advice: string;
  candidateLures: LureListItem[];
}

export interface BoxAnalysisResult {
  distribution: BoxDistribution;
  recommendations: RecommendationReason[];
  situationTag?: BoxSituationTag;
}

/**
 * ルアーの代表自重（g）を取得する。
 */
export function getLureRepresentativeWeight(lure: LureListItem): number {
  if (!lure.variations || lure.variations.length === 0) {
    return 1.5;
  }
  const weights = lure.variations
    .map((v) => v.weightG)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
  if (weights.length === 0) return 1.5;
  return weights[0];
}

/**
 * ルアーの代表全長（mm）を取得する。
 */
export function getLureRepresentativeLength(lure: LureListItem): number {
  if (!lure.variations || lure.variations.length === 0) {
    return 30;
  }
  const lengths = lure.variations
    .map((v) => v.lengthMm)
    .filter((n): n is number => typeof n === 'number' && !Number.isNaN(n));
  if (lengths.length === 0) return 30;
  return Math.min(...lengths);
}

/**
 * ルアーの代表浮力を正規化して取得する。
 */
export function getLureRepresentativeBuoyancy(lure: LureListItem): BuoyancyType {
  return lure.buoyancy || 'sinking';
}

/**
 * ボックス内ルアーの種類（スプーン/クランク/ミノー/バイブ/ボトム）およびスプーン重量帯分布を集計する。
 */
export function calculateBoxDistribution(boxLures: LureListItem[]): BoxDistribution {
  const total = boxLures.length;
  const category: CategoryCounts = {
    spoon: 0,
    crank: 0,
    minnow: 0,
    vibration: 0,
    bottom: 0,
    other: 0,
  };

  const spoonWeight: SpoonWeightCounts = {
    under1g: 0,
    standard: 0,
    over18g: 0,
  };

  let spoonTotal = 0;

  for (const lure of boxLures) {
    const cat = lure.category;
    if (cat === 'spoon') {
      category.spoon += 1;
      spoonTotal += 1;
      const weight = getLureRepresentativeWeight(lure);
      if (weight <= 1.0) {
        spoonWeight.under1g += 1;
      } else if (weight <= 1.8) {
        spoonWeight.standard += 1;
      } else {
        spoonWeight.over18g += 1;
      }
    } else if (cat === 'crank') {
      category.crank += 1;
    } else if (cat === 'minnow') {
      category.minnow += 1;
    } else if (cat === 'vibration') {
      category.vibration += 1;
    } else if (cat === 'bottom') {
      category.bottom += 1;
    } else {
      category.other += 1;
    }
  }

  const calcPct = (count: number, denom: number) =>
    denom > 0 ? Math.round((count / denom) * 100) : 0;

  const categoryPercentages: CategoryCounts = {
    spoon: calcPct(category.spoon, total),
    crank: calcPct(category.crank, total),
    minnow: calcPct(category.minnow, total),
    vibration: calcPct(category.vibration, total),
    bottom: calcPct(category.bottom, total),
    other: calcPct(category.other, total),
  };

  const spoonWeightPercentages: SpoonWeightCounts = {
    under1g: calcPct(spoonWeight.under1g, spoonTotal),
    standard: calcPct(spoonWeight.standard, spoonTotal),
    over18g: calcPct(spoonWeight.over18g, spoonTotal),
  };

  return {
    total,
    category,
    categoryPercentages,
    spoonWeight,
    spoonWeightPercentages,
    spoonTotal,
  };
}

/**
 * 候補ルアーの選出スコアを計算（定番・初心者おすすめなどを優先）
 */
function scoreCandidate(lure: LureListItem): number {
  let score = 0;
  const tags = lure.tags || [];
  if (tags.includes('定番')) score += 5;
  if (tags.includes('トーナメント実績')) score += 3;
  if (tags.includes('初心者おすすめ')) score += 2;
  if (tags.includes('新作')) score += 1;
  return score;
}

/**
 * ボックスの偏りを分析し、不足している要素と補完候補ルアー（理由付き）を提示する。
 */
export function analyzeBox(
  boxLures: LureListItem[],
  allLures: LureListItem[],
  tagId?: string
): BoxAnalysisResult {
  const distribution = calculateBoxDistribution(boxLures);
  const recommendations: RecommendationReason[] = [];
  const currentSlugs = new Set(boxLures.map((l) => l.slug));

  const availableLures = allLures.filter((l) => !currentSlugs.has(l.slug));

  const situationTag = BOX_SITUATION_TAGS.find((t) => t.id === tagId);

  // 目的・シチュエーション特化のレコメンド（タグが設定されている場合）
  if (situationTag) {
    if (situationTag.id === 'stocking-rush') {
      const candidates = availableLures
        .filter((l) => (l.tags || []).includes('放流狙い') || l.category === 'spoon')
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'situation-stocking-rush',
        type: 'situation',
        title: `【${situationTag.label} 特化診断】${situationTag.shortDescription}`,
        description: `${situationTag.features}`,
        advice: `${situationTag.advice} ボックスに高活性な魚を素早く釣るための重めのスプーンや、アピール力の強いクランクが十分あるか確認しましょう。`,
        candidateLures: candidates,
      });
    } else if (situationTag.id === 'tough-condition') {
      const candidates = availableLures
        .filter((l) => (l.tags || []).includes('スレ対策') || (l.tags || []).includes('デッドスロー対応'))
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'situation-tough-condition',
        type: 'situation',
        title: `【${situationTag.label} 特化診断】${situationTag.shortDescription}`,
        description: `${situationTag.features}`,
        advice: `${situationTag.advice} プレッシャーに強いマイクロスプーンや、超低速でもしっかり動くクランクを配備して、繊細に誘いましょう。`,
        candidateLures: candidates,
      });
    } else if (situationTag.id === 'top-water-rise') {
      const candidates = availableLures
        .filter((l) => l.category === 'topwater' || (l.swimRange || []).includes('surface'))
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'situation-top-water',
        type: 'situation',
        title: `【${situationTag.label} 特化診断】${situationTag.shortDescription}`,
        description: `${situationTag.features}`,
        advice: `${situationTag.advice} 表層を意識した魚を狙い撃つためのトッププラグや、超軽量スプーンを忍ばせておくと釣果が伸びます。`,
        candidateLures: candidates,
      });
    } else if (situationTag.id === 'bottom-strategy') {
      const candidates = availableLures
        .filter((l) => l.category === 'bottom' || (l.tags || []).includes('ボトム攻略'))
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'situation-bottom',
        type: 'situation',
        title: `【${situationTag.label} 特化診断】${situationTag.shortDescription}`,
        description: `${situationTag.features}`,
        advice: `${situationTag.advice} ボトムに張り付いた魚のスイッチを入れるための、メタルバイブや専用プラグが必須です。`,
        candidateLures: candidates,
      });
    } else if (situationTag.id === 'big-one-target') {
      const candidates = availableLures
        .filter((l) => (l.tags || []).includes('大物狙い') || l.category === 'minnow')
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'situation-big-one',
        type: 'situation',
        title: `【${situationTag.label} 特化診断】${situationTag.shortDescription}`,
        description: `${situationTag.features}`,
        advice: `${situationTag.advice} 大型トラウトの捕食本能や闘争心を揺さぶる、ボリュームのあるミノーやダートミノーでの攻略が有効です。`,
        candidateLures: candidates,
      });
    }
  }

  if (distribution.total === 0) {
    const basicCandidates = [...availableLures]
      .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
      .slice(0, 4);

    recommendations.push({
      id: 'empty-box-start',
      type: 'balanced',
      title: 'エリアトラウト・ボックス作りの第一歩',
      description: 'ボックスが空の状態です。まずは基本となる定番ルアーを揃えましょう。',
      advice:
        'エリアトラウトでは、1.5g〜2.0g程度の「スプーン」が基本軸になります。まずは実績の高い定番モデルを数色（オレキン、ブラウン、カラシ等）揃え、そこからクランクやボトムルアーを広げていくのがおすすめです。',
      candidateLures: basicCandidates,
    });

    return { distribution, recommendations, situationTag };
  }

  // カテゴリ不足判定
  const categories = new Set(boxLures.map((l) => l.category));

  if (!categories.has('spoon')) {
    const candidates = availableLures
      .filter((l) => l.category === 'spoon')
      .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
      .slice(0, 3);

    recommendations.push({
      id: 'missing-spoon',
      type: 'category',
      title: 'エリアの基本「スプーン」の不足',
      description: '釣果の核となるスプーンがボックスに含まれていません。',
      advice:
        'スプーンはエリアトラウトで最も基本的なルアーです。幅広い層を探れ、カラーローテーションで魚の反応を追う釣りの醍醐味を味わえます。',
      candidateLures: candidates,
    });
  }

  if (!categories.has('crank')) {
    const candidates = availableLures
      .filter((l) => l.category === 'crank')
      .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
      .slice(0, 3);

    recommendations.push({
      id: 'missing-crank',
      type: 'category',
      title: '安定した泳ぎ「クランク」の不足',
      description: '投げて巻くだけで一定の層を引けるクランクが含まれていません。',
      advice:
        'クランクはスプーンよりも大きな波動で魚を寄せやすく、また層の維持がしやすいため初心者にも扱いやすいルアーです。スプーンにスレた魚の攻略にも活躍します。',
      candidateLures: candidates,
    });
  }

  if (!categories.has('bottom') && !categories.has('vibration') && distribution.total >= 3) {
    const candidates = availableLures
      .filter((l) => l.category === 'bottom' || l.category === 'vibration')
      .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
      .slice(0, 3);

    recommendations.push({
      id: 'missing-bottom',
      type: 'category',
      title: '底の魚をリアクションで狙う「ボトムルアー」の不足',
      description: 'ボトムプラグやメタルバイブレーションが含まれていません。',
      advice:
        '低水温期やプレッシャーで魚が底に沈んだ時、ボトムバンプやリフト＆フォールで口を使わせるルアーがあると釣果が安定します。',
      candidateLures: candidates,
    });
  }

  if (!categories.has('minnow') && distribution.total >= 5) {
    const candidates = availableLures
      .filter((l) => l.category === 'minnow')
      .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
      .slice(0, 3);

    recommendations.push({
      id: 'missing-minnow',
      type: 'category',
      title: '大型・イロモノを狙う「ミノー」の不足',
      description: 'ロッド操作でキレのあるダートを演出するミノーが含まれていません。',
      advice:
        'イワナ系や大型ブラウンなど、ただ巻きのスプーンやクランクに口を使わない魚には、激しいジャークやダートでリアクションを誘うミノーイングが効果的です。',
      candidateLures: candidates,
    });
  }

  // スプーン重量帯の偏り判定
  if (distribution.spoonTotal > 0) {
    if (distribution.spoonWeight.over18g === 0) {
      const candidates = availableLures
        .filter((l) => l.category === 'spoon' && (l.variations || []).some((v) => v.weightG >= 1.8))
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'missing-heavy-spoon',
        type: 'weight',
        title: '放流・遠投を攻める「重いスプーン（1.8g〜）」の不足',
        description: '1.8g以上の重めスプーンがボックスに含まれていません。',
        advice:
          '放流直後の活性が高い魚をテンポよく釣る際や、遠投して沖の未警戒な魚を直撃するのに1.8g以上のスプーンが効果的です。',
        candidateLures: candidates,
      });
    }

    if (distribution.spoonWeight.under1g === 0) {
      const candidates = availableLures
        .filter((l) => l.category === 'spoon' && (l.variations || []).some((v) => v.weightG <= 1.0))
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'missing-micro-spoon',
        type: 'weight',
        title: 'プレッシャーを打開する「マイクロスプーン（〜1.0g）」の不足',
        description: '1.0g以下の軽量マイクロスプーンがボックスに含まれていません。',
        advice:
          '日中のスレた時間帯や表層直下をデッドスローに誘う際、シルエットの小さい1.0g以下のマイクロスプーンが威力を発揮します。',
        candidateLures: candidates,
      });
    }

    if (distribution.spoonWeight.standard === 0) {
      const candidates = availableLures
        .filter(
          (l) =>
            l.category === 'spoon' &&
            (l.variations || []).some((v) => v.weightG >= 1.0 && v.weightG <= 1.8)
        )
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
        .slice(0, 3);

      recommendations.push({
        id: 'missing-standard-spoon',
        type: 'weight',
        title: '基本のサーチを担う「スタンダードスプーン（1.0〜1.8g）」の不足',
        description: 'パイロットルアーとなる1.0〜1.8gのスプーンが含まれていません。',
        advice:
          '1.0〜1.8gのスプーンはエリアトラウトの基準となるルアーです。まずこの重さを投げて魚のタナや活性を探るのが基本戦略です。',
        candidateLures: candidates,
      });
    }
  }

  return {
    distribution,
    recommendations,
    situationTag,
  };
}

/**
 * 共有用データをURLセーフなBase64文字列にエンコードする。
 */
export function encodeSharedBox(data: SharedBoxData): string {
  const payload: Record<string, unknown> = {
    n: (data.name || '').trim() || DEFAULT_BOX_NAME,
    s: Array.from(new Set(data.slugs || [])).filter(Boolean),
  };

  if (data.tag) payload.t = data.tag;

  if (data.items && data.items.length > 0) {
    const validItems = data.items
      .filter((it) => it && typeof it.slug === 'string' && it.slug.trim())
      .map((it) => {
        const itemObj: Record<string, string> = { s: it.slug };
        if (it.variationName) itemObj.v = it.variationName;
        if (it.color) itemObj.c = it.color;
        return itemObj;
      });
    if (validItems.length > 0) payload.i = validItems;
  }

  const json = JSON.stringify(payload);

  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    const utf8Bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < utf8Bytes.length; i++) {
      binary += String.fromCharCode(utf8Bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  return Buffer.from(json, 'utf-8').toString('base64url');
}

/**
 * URLセーフなBase64文字列から共有ボックスデータをデコードする。
 */
export function decodeSharedBox(code: string): SharedBoxData | null {
  if (!code || typeof code !== 'string') return null;

  try {
    let json = '';
    if (typeof window !== 'undefined' && typeof window.atob === 'function') {
      const base64 = code.replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4;
      const padded = pad ? base64 + '='.repeat(4 - pad) : base64;
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      json = new TextDecoder().decode(bytes);
    } else {
      json = Buffer.from(code, 'base64url').toString('utf-8');
    }

    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;

    const rawName =
      typeof parsed.n === 'string' ? parsed.n : typeof parsed.name === 'string' ? parsed.name : '';
    const name = rawName.trim() || DEFAULT_BOX_NAME;

    const rawSlugs = Array.isArray(parsed.s) ? parsed.s : Array.isArray(parsed.slugs) ? parsed.slugs : [];
    const validSlugs: string[] = rawSlugs.filter(
      (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0
    );
    let slugs: string[] = Array.from(new Set(validSlugs));

    const tag =
      typeof parsed.t === 'string' ? parsed.t : typeof parsed.tag === 'string' ? parsed.tag : undefined;

    let items: LureBoxItem[] | undefined;
    if (Array.isArray(parsed.i)) {
      items = parsed.i
        .filter((it: unknown) => it && typeof it === 'object' && typeof (it as { s?: unknown }).s === 'string')
        .map((it: { s: string; v?: unknown; c?: unknown }) => ({
          slug: it.s,
          variationName: typeof it.v === 'string' ? it.v : undefined,
          color: typeof it.c === 'string' ? it.c : undefined,
        }));
    }

    if (items && items.length > 0 && slugs.length === 0) {
      slugs = Array.from(new Set(items.map((it) => it.slug)));
    }

    const result: SharedBoxData = { name, slugs };
    if (items && items.length > 0) result.items = items;
    if (tag) result.tag = tag;

    return result;
  } catch {
    return null;
  }
}

/**
 * 共有URLを組み立てる。
 */
export function buildBoxShareUrl(baseUrl: string, data: SharedBoxData): string {
  const code = encodeSharedBox(data);
  const normalizedBase = baseUrl.replace(/\/?$/, '');
  return `${normalizedBase}/box/?share=${code}`;
}
