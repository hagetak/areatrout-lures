import type { LureListItem } from './listData';
import {
  BUOYANCY_LABELS,
  CATEGORY_LABELS,
} from './labels';

export type DiagnosisSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type DiagnosisActivity = 'stocking' | 'active' | 'tough';
export type DiagnosisDepth = 'surface' | 'mid' | 'bottom';
export type DiagnosisLureType = 'spoon' | 'crank' | 'minnow-vib';

export interface DiagnosisAnswers {
  season?: DiagnosisSeason;
  activity?: DiagnosisActivity;
  depth?: DiagnosisDepth;
  lureType?: DiagnosisLureType;
}

export interface DiagnosisOption<T extends string> {
  value: T;
  label: string;
  subLabel: string;
  description: string;
  hint: string;
}

export const DIAGNOSIS_SEASONS: readonly DiagnosisOption<DiagnosisSeason>[] = [
  {
    value: 'spring',
    label: '春（3〜5月）',
    subLabel: '好適水温・活性上昇',
    description: '水温が上がり、魚が中層付近で活発にルアーを追う時期。幅広いルアーで楽しめます。',
    hint: 'スプーンの巻きやクランクでの中層攻略が基本',
  },
  {
    value: 'summer',
    label: '夏（6〜8月）',
    subLabel: '高水温・表層意識',
    description: '日中は底に沈むこともありますが、朝夕は虫を意識して表層に魚が浮きやすい時期です。',
    hint: 'トップや超軽量スプーンでの表層攻略が鍵',
  },
  {
    value: 'autumn',
    label: '秋（9〜11月）',
    subLabel: '適温・荒食い',
    description: '再び水温が安定し、冬に備えて魚が積極的に餌を追います。中層から底まで幅広く探れます。',
    hint: 'スプーンのカラーローテーションで反応を追う',
  },
  {
    value: 'winter',
    label: '冬（12〜2月）',
    subLabel: '低水温・ボトム停滞',
    description: '魚の動きが鈍くなり、池の底付近で固まる時期。デッドスローやリアクションの釣りが有効。',
    hint: 'メタルバイブやボトムプラグ、デジ巻きが必須',
  },
] as const;

export const DIAGNOSIS_ACTIVITIES: readonly DiagnosisOption<DiagnosisActivity>[] = [
  {
    value: 'stocking',
    label: '放流直後・高活性',
    subLabel: 'スピード・アピール',
    description: '放流車が入った直後や朝イチ。派手な色や大きな動きのルアーに猛烈に反応します。',
    hint: '重めのスプーン（1.8g〜）や金系カラーで手返しよく',
  },
  {
    value: 'active',
    label: '通常・そこそこ追う',
    subLabel: 'バーサタイル',
    description: 'プレッシャーはあるが、レンジとスピードが合えば素直に口を使う標準的なコンディション。',
    hint: 'クランクでレンジを固定するか、スプーンで層を探る',
  },
  {
    value: 'tough',
    label: '渋い・シブシブ',
    subLabel: '食わせ・繊細',
    description: '日中の暑い時間帯や激戦区。ルアーを見切り、スローな動きや小さなシルエットしか追いません。',
    hint: 'マイクロスプーンや小型クランク、ナチュラルカラー',
  },
] as const;

export const DIAGNOSIS_DEPTHS: readonly DiagnosisOption<DiagnosisDepth>[] = [
  {
    value: 'surface',
    label: '表層（〜0.5m）',
    subLabel: 'ライズ多発・見えマス',
    description: '水面でパチャパチャしている時や、目視で魚が浮いているのが見える状況。',
    hint: 'トップウォーターや軽量スプーン（0.6g以下）',
  },
  {
    value: 'mid',
    label: '中層（0.5〜2.0m）',
    subLabel: '定番レンジ',
    description: 'エリアトラウトのメインレンジ。魚がどこにいるか絞りきれない時はここから探ります。',
    hint: 'クランクや1.5g前後のスプーンで幅広く',
  },
  {
    value: 'bottom',
    label: 'ボトム（2.0m〜底）',
    subLabel: '低活性・冬場',
    description: '魚が沈んで底に張り付いている状況。冬や真夏の日中など過酷な環境で有効。',
    hint: 'ボトム専用プラグやメタルバイブ、ダート',
  },
] as const;

export const DIAGNOSIS_LURE_TYPES: readonly DiagnosisOption<DiagnosisLureType>[] = [
  {
    value: 'spoon',
    label: 'スプーン中心',
    subLabel: '巻きの釣り',
    description: 'エリアトラウトの醍醐味である「巻き」で探り、カラーローテーションで攻略したい。',
    hint: '基本の1.5gからマイクロスプーンまで',
  },
  {
    value: 'crank',
    label: 'クランク中心',
    subLabel: 'オートマチック',
    description: 'レンジキープが楽で、ゆっくり引いても魚を誘えるクランクで確実に釣りたい。',
    hint: 'シャローからディープまで、波動で寄せる',
  },
  {
    value: 'minnow-vib',
    label: '操作系・その他',
    subLabel: 'アクション重視',
    description: 'トゥイッチやジャーク、底でのリアクションなど、自分でアクションを加えて釣りたい。',
    hint: 'ミノーイング、ボトムバンプ、バイブレーション',
  },
] as const;

export interface DiagnosisResultItem {
  lure: LureListItem;
  score: number;
  rank: number;
  headline: string;
  reason: string;
  matchedTraits: string[];
}

export function scoreLureForDiagnosis(
  lure: LureListItem,
  answers: DiagnosisAnswers
): { score: number; reason: string; headline: string; matchedTraits: string[] } {
  let score = 50;
  const matchedTraits: string[] = [];
  const reasonClauses: string[] = [];

  const hasTag = (tag: string) => lure.tags?.includes(tag) ?? false;

  // --- 1. 活性 (Activity) ---
  if (answers.activity === 'stocking') {
    if (lure.category === 'spoon') {
      score += 30;
      matchedTraits.push('放流対応');
    }
    if (hasTag('放流狙い')) {
      score += 20;
      reasonClauses.push('放流直後の高活性な魚を素早く呼び寄せるアピール力');
    }
  } else if (answers.activity === 'tough') {
    if (hasTag('スレ対策') || hasTag('デッドスロー対応')) {
      score += 25;
      matchedTraits.push('シブい状況に強い');
      reasonClauses.push('プレッシャーの高い状況でも見切られない繊細な動き');
    }
    if (lure.variations.some(v => (v.weightG < 1.0))) {
      score += 15;
      reasonClauses.push('軽量・コンパクトなシルエットで食わせる');
    }
  }

  // --- 2. 水深・層 (Depth) ---
  if (answers.depth === 'surface') {
    if (lure.category === 'topwater' || (lure.swimRange || []).includes('surface')) {
      score += 35;
      matchedTraits.push('表層攻略');
      reasonClauses.push('水面を意識した魚に効果的なレンジ設定');
    }
  } else if (answers.depth === 'bottom') {
    if (lure.category === 'bottom' || (lure.swimRange || []).includes('bottom')) {
      score += 35;
      matchedTraits.push('ボトム攻略');
      reasonClauses.push('底に張り付いた魚の目の前を通せる潜行能力');
    }
    if (lure.category === 'vibration') {
      score += 20;
    }
  }

  // --- 3. ルアー種別好み (LureType) ---
  if (answers.lureType === 'spoon' && lure.category === 'spoon') score += 20;
  if (answers.lureType === 'crank' && lure.category === 'crank') score += 20;
  if (answers.lureType === 'minnow-vib' && (lure.category === 'minnow' || lure.category === 'vibration')) score += 20;

  // --- 4. 季節 (Season) ---
  if (answers.season === 'winter') {
    if (lure.category === 'bottom' || lure.category === 'vibration') {
      score += 20;
      reasonClauses.push('冬の定番であるボトムでのリアクション釣りに最適');
    }
  }

  // 定番・初心者おすすめ
  if (hasTag('定番')) {
    score += 10;
    matchedTraits.push('定番の一品');
  }
  if (hasTag('初心者おすすめ')) {
    score += 5;
  }

  const categoryLabel = CATEGORY_LABELS[lure.category] || lure.category;
  const buoyancyLabel = BUOYANCY_LABELS[lure.buoyancy] || lure.buoyancy;

  let headline = `${lure.nameJa || lure.name}`;
  if (matchedTraits.length > 0) {
    headline = `【${matchedTraits[0]}】${headline}`;
  }

  let reason = '';
  if (reasonClauses.length > 0) {
    reason = `${reasonClauses[0]}。${categoryLabel}の${buoyancyLabel}で、状況にマッチした釣果が期待できます。`;
  } else {
    reason = `${categoryLabel}の中でも安定した実績を持つモデルで、幅広い状況で信頼して投げられる1本です。`;
  }

  return {
    score,
    headline,
    reason,
    matchedTraits: Array.from(new Set(matchedTraits)),
  };
}

export function diagnoseTopLures(
  allLures: readonly LureListItem[],
  answers: DiagnosisAnswers,
  limit: number = 3
): DiagnosisResultItem[] {
  const scored = allLures.map((lure) => {
    const res = scoreLureForDiagnosis(lure, answers);
    return { lure, ...res };
  });

  scored.sort((a, b) => b.score - a.score || (b.lure.releaseYear || 0) - (a.lure.releaseYear || 0));

  // 結果の3本（limit本）が同じ種類だけにならないよう、偏る場合は2本目以降に別の種類を混ぜる
  const maxPerCategory = Math.max(1, limit - 1);
  const selected: (typeof scored)[number][] = [];
  const categoryCounts = new Map<string, number>();

  for (const item of scored) {
    const cat = item.lure.category;
    const count = categoryCounts.get(cat) || 0;
    if (count < maxPerCategory) {
      selected.push(item);
      categoryCounts.set(cat, count + 1);
      if (selected.length >= limit) break;
    }
  }

  // 候補の種類数が少なくlimitに満たない場合は、残りの上位候補から補充する
  if (selected.length < limit) {
    for (const item of scored) {
      if (!selected.includes(item)) {
        selected.push(item);
        if (selected.length >= limit) break;
      }
    }
  }

  return selected.slice(0, limit).map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
}

export function buildDiagnosisShareUrl(answers: DiagnosisAnswers, basePath: string = '/diagnosis/'): string {
  const params = new URLSearchParams();
  if (answers.season) params.set('s', answers.season);
  if (answers.activity) params.set('a', answers.activity);
  if (answers.depth) params.set('d', answers.depth);
  if (answers.lureType) params.set('t', answers.lureType);
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function parseDiagnosisAnswersFromSearchParams(
  searchParams: URLSearchParams
): DiagnosisAnswers {
  return {
    season: (searchParams.get('s') as DiagnosisSeason) || undefined,
    activity: (searchParams.get('a') as DiagnosisActivity) || undefined,
    depth: (searchParams.get('d') as DiagnosisDepth) || undefined,
    lureType: (searchParams.get('t') as DiagnosisLureType) || undefined,
  };
}

export function isDiagnosisComplete(answers: DiagnosisAnswers): boolean {
  return Boolean(answers.season && answers.activity && answers.depth && answers.lureType);
}

export function buildSearchHandoffUrl(answers: DiagnosisAnswers): string {
  const params = new URLSearchParams();
  if (answers.depth === 'surface') params.set('swimRange', 'surface');
  if (answers.depth === 'bottom') params.set('swimRange', 'bottom');
  if (answers.activity === 'stocking') params.set('tag', '放流狙い');
  if (answers.activity === 'tough') params.set('tag', 'スレ対策');
  const qs = params.toString();
  return qs ? `/?${qs}#comparison-tool` : '/#comparison-tool';
}
