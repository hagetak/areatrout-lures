# データスキーマとルール定義書（エリアトラウトルアー図鑑）

このドキュメントは、`data/brands.json` および `data/lures.json` のデータ構造と、エリアトラウト（管理釣り場）用ルアーを管理・更新する上でのルールを定義します。

---

## 0. 対象ドメイン・収録方針

- **対象**: エリアトラウト（管理釣り場・ポンド／ストリームエリア）向けに設計されたルアー。
  - **スプーン**（`spoon`）: マイクロスプーン〜3g台、ボトム用スプーンを含む
  - **プラグ**: クランク・シャッド（`crank`）、ミノー（`minnow`、ジョイント含む）、ボトム専用プラグ（`bottom`）、トップ（`topwater`）、ニョロ系など（`other`）
  - **バイブレーション**（`vibration`）: メタルバイブ・樹脂バイブ（例: ALFRED ギロチン）
- **カラー**: メーカー通常ラインナップ（標準色）のみ。釣具店オリジナルカラー・限定カラー・コラボ限定品は収録しない。
- **優先**: エリア専門ブランド（Forest、ValkeIN、Rodio Craft、Mukai、NORIES TROUT、ALFRED、IVYLINE 等）を優先する。総合メーカーはエリア専用シリーズ（例: DAIWA PRESSO、Timon）を対象にする。
- **対象外**: ネイティブ（渓流・湖）専用ルアー。ただしエリア専用チューン・エリアモデルがあるもの（例: SMITH DDパニッシュエリアR、Forest i-Fish AT）はそのモデルとして収録してよい。スピナー・ワーム・フライは対象外。
- **不明な値は書かない**: 公式ページで確認できない項目（全長・潜行深度・フック仕様・発売日など）は推測で埋めず省略する。

---

## 1. `brands.json` のスキーマとルール

### 用途
- トップページの比較・絞り込み機能、検索オートコンプリート、内部リンクの参照。
- メーカー詳細ページ (`app/brands/[slug]/page.tsx`) の生成。本文は `data/content/brands/<slug>.json`（後述）。

### スキーマ (`lib/types.ts` の `Brand` インターフェースに対応)
```typescript
export type PriceRange = 'entry' | 'mid' | 'high' | 'premium';
export type BodyMaterial = 'plastic' | 'balsa' | 'wood' | 'resin' | 'metal';

export interface ReferenceSource {
  title: string; // 参考・出典ページのタイトル
  url: string;   // 参考・出典ページのURL
}

export interface Brand {
  id: string;              // メーカーの一意識別子 (小文字ケバブケース、slugと統一)
  name: string;            // メーカー名（英語/公式表記 例: Forest, ValkeIN, NORIES）
  nameJa?: string;         // メーカー名（日本語 例: フォレスト, ヴァルケイン, ノリーズ）
  country: string;         // 国コード（JP, FI, US, SE 等）
  website: string;         // 公式サイトURL
  logo?: string;           // ロゴ画像のパス (例: /images/brands/smith.png)
  logoSourceUrl?: string;  // ロゴ画像の取得元URL（任意）
  description: string;     // メーカーの特徴説明（200-300文字推奨）
  priceRange: PriceRange;  // 価格帯（entry / mid / high / premium）
  materials?: BodyMaterial[]; // 主な取り扱い素材
  tags?: string[];         // タグ（例: "バルサ製", "インジェクション", "国産ハンドメイド", "定番"）
  slug: string;            // URL用スラッグ (idと統一)
  referenceSources?: ReferenceSource[];
  lastUpdatedAt?: string;  // ISO 8601
}
```

### ルール
- `id` と `slug` は小文字のケバブケース（例: `forest`, `valkein`, `nories`, `lucky-craft`）で統一すること。
- `logo` 画像は `public/images/brands/[brandId].png` に配置し、取得元URLを `logoSourceUrl` に記録する。画像がない場合はフロントエンドでエンブレムSVGがフォールバック表示される。
- `tags` はメーカーの特色を表す簡潔なラベル（`"国産メーカー"`, `"エリア専門"`, `"スプーン定番"`, `"クランク定番"`, `"ボトム系"`, `"コスパ優秀"` 等）を2〜4個付与する。

---

## 2. `lures.json` のスキーマとルール

### 用途
- トップページの比較・絞り込み・ソート機能、検索オートコンプリート、内部リンク。
- ルアー詳細ページ (`app/lures/[slug]/page.tsx`) の生成。本文は `data/content/lures/<slug>.json`（後述）。

### スキーマ (`lib/types.ts` の `Lure` / `LureVariation` / `LureColor` に対応)
```typescript
export type LureCategory = 'spoon' | 'crank' | 'minnow' | 'vibration' | 'bottom' | 'topwater' | 'other';
export type BuoyancyType = 'floating' | 'suspending' | 'slow-sinking' | 'sinking' | 'heavy-sinking';
export type BodyMaterial = 'plastic' | 'balsa' | 'wood' | 'resin' | 'metal';
export type TargetFish = 'rainbow' | 'donaldson' | 'brown' | 'iwana' | 'yamame' | 'tiger';
export type ActionType = 'wobbling' | 'rolling' | 'wobble-roll' | 'wiggle' | 'dart' | 'slide' | 'vibration' | 'irregular';
export type LipType = 'standard' | 'short' | 'long' | 'deep' | 'lipless';
export type WeightSystem = 'fixed' | 'moving' | 'tungsten-fixed' | 'tungsten-moving';
export type SwimRange = 'surface' | 'shallow' | 'mid' | 'deep' | 'bottom'; // 得意な泳層
export type FieldType = 'pond' | 'stream'; // 推奨・対応釣り場タイプ（ポンド/ストリーム）
export type RetrieveStyle = 'steady' | 'dead-slow' | 'twitch' | 'stop-and-go' | 'lift-fall' | 'bottom-bump' | 'drift';
export type HookType = 'single' | 'double' | 'treble' | 'hookless';
export type LureColorType = 'metallic' | 'appeal' | 'natural' | 'dark' | 'pellet' | 'glow' | 'other';

export interface LureVariation {
  name: string;            // 例: "1.6g"（スプーン）, "30F", "30SS", "MR"（プラグ）
  lengthMm?: number;       // 全長 (mm)。スプーンなどメーカー非公表なら省略
  weightG: number;         // 自重 (g)
  buoyancy?: BuoyancyType; // バリエーション個別の浮力タイプ（シリーズ内にF/S/HSが混在する場合に設定）
  depthRange?: string;     // 潜行深度 (例: "約0.6m", "最大約1.2m")
  hookSize?: string;       // 標準フック (例: "#6", "OWNER Cultiva SBL-31 #6")
  ringSize?: string;       // 標準スプリットリングサイズ (例: "#1")
  priceJpy?: number;       // 参考定価（税込・円）
  releaseDate?: string;    // バリエーション固有の発売日 (YYYY-MM-DD または YYYY-MM、任意)
  asin?: string;           // Amazon ASIN
  rakutenItemCode?: string; // 楽天商品コード
  officialLink?: string;
  amazonLink?: string;
  rakutenLink?: string;
}

export interface LureColor {
  name: string;
  code?: string;
  colorType: LureColorType;
}

export interface Lure {
  id: string;              // `brandId-lure-slug` 形式（例: forest-miu, valkein-hi-burst）
  brandId: string;         // brands.json の id と一致
  name: string;            // ルアー名（英語/アルファベット）
  nameJa?: string;         // ルアー名（日本語）
  category: LureCategory;
  buoyancy: BuoyancyType;  // シリーズの代表浮力タイプ（スプーン・メタルバイブは sinking）
  bodyMaterial: BodyMaterial;
  targetFish: TargetFish[];
  actionType?: ActionType[];
  lipType?: LipType;
  weightSystem?: WeightSystem;
  swimRange?: SwimRange[];
  fieldType?: FieldType[]; // 釣り場タイプ（ポンド/ストリーム）。メーカー明記時のみ
  retrieveStyle?: RetrieveStyle[];
  hookType?: HookType;
  barbless?: boolean;      // 標準フックがバーブレスと公式に明記されている場合のみ true
  releaseDate?: string;    // 発売日 (YYYY-MM-DD または YYYY-MM、不明な場合は省略し releaseYear のみ)
  releaseYear?: number;    // 発売年 (YYYY。releaseDate 設定時は年と一致)
  referencePriceJpy?: number;
  image?: string;          // 例: /images/lures/smith-d-contact.jpg
  imageSourceUrl?: string;
  officialProductUrl?: string;
  slug: string;            // idと統一
  variations: LureVariation[];
  colors?: LureColor[];
  tags?: string[];         // STATIC_LURE_TAGS から 0〜3個（「新作」は動的付与のため保存しない）
  referenceSources?: ReferenceSource[];
  lastUpdatedAt?: string;
}
```

### ルール
- **ID・スラッグ**: `brandId-lure-name` 形式の小文字ケバブケース（例: `forest-miu`, `valkein-hi-burst`, `nories-crankin-pupa`）。
- **発売日 (`releaseDate` / `releaseYear`)**:
  - 発売日が特定できる場合は `releaseDate` に `"YYYY-MM-DD"`（発売月のみ判明する場合は `"YYYY-MM"`）を記録し、`releaseYear` にも発売年を設定する。年のみ判明する場合は `releaseYear` のみ記載する。
  - シリーズ追加サイズなどバリエーション個別の発売日がある場合は `variation.releaseDate` に記録可能。
- **バリエーションの扱い**:
  - 同シリーズ内のウエイト・サイズ展開（例: スプーンの `1.4g` / `2.2g` / `2.8g`、クランクの `30F` / `30SS`）は原則 `variations` 配列にまとめる。
  - シリーズ内で浮力が混在する場合（例: `30F` と `30SS`）は、各 `variation.buoyancy` に個別の浮力を設定する。
  - 名前・コンセプトが別製品として売られている派生モデル（例: `MARSHAL` と `MARSHAL Tournament`、`鱒玄人` と `鱒玄人 LOKI`）は別エントリとして登録する。
- **カラー (`colors`)**: メーカー通常ラインナップの全色を、公式のカラー名・コードのまま記録する（タックルボックス機能で色を選ぶため、代表色だけにしない）。`colorType` は色名からの大まかな系統分類。
- **釣り場タイプ (`fieldType`)**: ポンド型エリア（`pond`）またはストリーム型エリア（`stream`）の向き不向き・対応。メーカーが公式に明記している場合のみ設定し、推測では設定しない（空配列や未設定のままにする）。
- **対象魚 (`targetFish`)**: 基本は `rainbow`。イロモノ（`iwana` / `yamame` / `brown` / `tiger`）は、公式説明や評判でイロモノ向けと明記されている場合だけ付ける。ミノーは得意な操作（`retrieveStyle` の `twitch` / `stop-and-go` 等）も必ず埋める（比較ツールの「ミノーイング・イロモノ」はこの2項目で絞り込む）。
- **フック (`hookType` / `barbless`)**: 多くの管理釣り場が「シングル・バーブレス」をルールにしているため重要な項目。公式に明記がある場合のみ記載する。
- **タグ (`tags`)**: 検索サポート（クイックフィルター）およびカード・詳細ページのバッジ用。
  - **動的タグ（JSONへ保存しない）**:
    - `新作`: `releaseDate`（または `releaseYear`）が現在日（JST）から**1年以内**のルアーに対してフロントエンド／検索インデックス側で自動的に付与される。`data/lures.json` には書き込まないこと（1年経過後に自動で外れる）。
  - **静的タグ (`STATIC_LURE_TAGS`)**: 明確な強みがある場合のみ、次の定義済み候補から 0〜3個付与する（該当なしは省略可）:
    - `定番`: エリアの基準になるロングセラー
    - `トーナメント実績`: 大会での優勝・ウイニングパターン等の実績が公式に示されている
    - `放流狙い`: 放流直後・高活性時に強いアピール系
    - `スレ対策`: プレッシャーの高い魚・低活性時に口を使わせる弱波動・食わせ系
    - `デッドスロー対応`: デッドスローでも泳ぎが破綻しない
    - `ボトム攻略`: リフト&フォール・ボトムバンプなどボトム専用設計
    - `大物狙い`: 大型魚狙いの設計・実績
    - `シングルフック標準`: シングルフック（テールワンフック等）を標準装備したミノー・プラグ
    - `コスパ優秀`: 手頃な価格でロストを恐れず使いやすい
    - `初心者おすすめ`: 投げて巻くだけでも扱いやすく最初の1本に向く
- **画像フォールバック**: `image` が未設定または読み込み失敗の場合、フロントエンドの `LureVisual` が種別ごとのシルエット（スプーン・クランク・バイブ・ミノー）に全長スケール（公表時のみ）・自重(g)・浮力バッジ(F/SP/SS/S/HS)・素材を重ねたSVG図解を自動表示する。

---

## 3. 画像ファイルの命名規則

- **メーカーロゴ**: `public/images/brands/[brandId].png`
- **ルアー画像**: `public/images/lures/[lureId].jpg`
- **プレースホルダー画像**: `public/images/placeholder.png`

---

## 3.5 詳細ページ本文（`data/content/`）

- **場所**: `data/content/lures/<slug>.json`（`LurePageContent`）、`data/content/brands/<slug>.json`（`BrandPageContent`）。型は `lib/types.ts`。
- **描画**: `app/{lures,brands}/[slug]/page.tsx` が、`src/components/PageArticle.tsx` の固定コンポーネントで描画する。ページ（TSX）をルアーごとに作る必要はない。
- **ルール**
  - 値は**プレーンテキストのみ**（HTML・Markdown・JSX を書かない）。段落は空行（`\n\n`）で区切る。
  - 空文字・空配列のセクションは表示されない。ファイルが無いルアーでも、スペック表だけのページは生成される。
  - 読み込み時に `lib/content.ts` で正規化される（型が違う値は捨てる）。
  - 出典は本文ではなく、`lures.json` / `brands.json` の `referenceSources` に書く。
- **生成**: `scripts/batch_enrich_lures.ts` が Gemini の出力をこの形式で書き出す。手で書いてもよい。

---

## 4. 環境変数

一覧と設定方法は [environment.md](environment.md) を参照。
