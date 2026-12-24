# セキュリティ点検・運用ガイドライン（依存関係・外部リンク・CSP）

「エリアトラウトルアー図鑑」のセキュリティ点検の結果と、依存関係の棚卸し手順、外部リンク・アフィリエイトリンクの rel 属性のルール、静的配信（Next.js 静的エクスポート＋Cloudflare Pages）での CSP・セキュリティヘッダーの点検結果をまとめる。

渓流ルアー図鑑（keiryu-lure-db PR #106）の点検結果を移植し、エリア版のコードで確かめ直したもの。

---

## 1. 依存関係の棚卸し

### 1.1 点検結果（2026年12月）
- `pnpm audit`: 既知の脆弱性 0 件（`No known vulnerabilities found`）
- Dependabot: `.github/dependabot.yml` で GitHub Actions（SHA 固定）の更新を月次で提案している。npm パッケージは対象外なので、下の手順で月 1 回確かめる。

### 1.2 定期の棚卸し手順
月 1 回、またはパッケージを足す・上げるときに行う。

```bash
pnpm audit      # 既知の脆弱性
pnpm outdated   # 新しい版があるか
pnpm update     # 必要ならマイナー・パッチだけ上げる（そのあと pnpm test と pnpm run build）
```

### 1.3 脆弱性が見つかったとき
1. 直したパッチ版があれば上げて、`pnpm test`・`pnpm run build` で確かめる。
2. 間接依存で、直接依存の更新を待てない深刻なものは、`package.json` の `pnpm.overrides` で安全な版に固定する。
3. 直せないものは、影響範囲（ビルド時だけ使う devDependencies か、配信物に入る dependencies か）を見て、必要なら別のパッケージに替える。

---

## 2. 外部リンク・アフィリエイトリンクの rel 属性

### 2.1 目的
- **リバースタブナビング対策**: `target="_blank"` で開いたタブから `window.opener` 経由で元のページを書き換えられないよう、`noopener` を付ける。
- **リファラーを渡さない**: 外部サイトに閲覧中のページを伝えないよう、`noreferrer` を付ける。
- **検索エンジンのガイドライン**: Amazon・楽天市場などのアフィリエイトリンクには `sponsored` を付ける。

### 2.2 定数（`lib/affiliate.ts`）

| リンクの種類 | 値 | 定数 | 例 |
|---|---|---|---|
| 一般の外部リンク | `noopener noreferrer` | `EXTERNAL_LINK_REL` | メーカー公式サイト、出典、画像の出典、X でシェア |
| アフィリエイトリンク | `noopener noreferrer sponsored` | `AFFILIATE_LINK_REL` | Amazon・楽天市場の検索・商品リンク |

### 2.3 点検結果と対応
- `src/components/LureBoxView.tsx` の「Xでシェア」ボタンに `rel` が付いていなかった → `EXTERNAL_LINK_REL` を付けた。
- `src/components/LureCard.tsx`・`src/components/LurePageLayout.tsx` は `sponsored` まで付いていたが、文字列がばらばらに書かれていた → 定数を使うようにそろえた。
- `src/components/DiagnosisWizard.tsx`: エリア版の診断結果には Amazon・楽天リンクがないため、渓流版で直した `sponsored` 抜けは該当しない。
- そのほかの外部リンク（`app/privacy/page.tsx`・`BrandPageLayout.tsx`・`BrandVisual.tsx`・`LureVisual.tsx`・`PageArticle.tsx`・`ContactForm.tsx`）は `rel="noopener noreferrer"` が付いていた。

---

## 3. CSP・セキュリティヘッダー

### 3.1 配信の仕組み
- Next.js App Router の静的エクスポート（`output: 'export'`）を Cloudflare Pages で配信する。
- Next.js のサーバーは動かないので、レスポンスヘッダーは `public/_headers` で付ける。

### 3.2 付けているヘッダー（`public/_headers`、全パス）

```http
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
```

あわせて `next.config.js` に `poweredByHeader: false` を設定し、`X-Powered-By: Next.js` を出さないようにした（`next start` などサーバーで動かす場合に効く）。

### 3.3 CSP をまだ付けていない理由
1. **MUI（Emotion）のインラインスタイル**: 描画時に `<style>` を差し込む。静的エクスポートではリクエストごとの `nonce` を発行できないので、`style-src 'unsafe-inline'` が要る。
2. **Google AdSense**: `app/layout.tsx` で `NEXT_PUBLIC_ADSENSE_CLIENT_ID` があるときだけ読み込む。AdSense は多くの Google ドメインへの通信と iframe を使うため、許可が足りないと広告が止まる。
3. **お問い合わせフォーム**: `/contact/` は Google フォーム（`docs.google.com/forms/…`）を iframe で埋め込んでいる（`lib/contact.ts` で `docs.google.com/forms` 以外は表示しない）。`frame-src` に `https://docs.google.com` が要る。
4. **`<meta>` での CSP**: HTML の `<meta http-equiv="Content-Security-Policy">` では `frame-ancestors` などが効かない。付けるなら `public/_headers` で付ける。

### 3.4 付けるときの案
まず `Content-Security-Policy-Report-Only` で出し、AdSense とお問い合わせフォームが動くのを確かめてから本番にする。

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://pagead2.googlesyndication.com https://*.google.com https://*.googlesyndication.com https://*.doubleclick.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: blob:; font-src 'self' data:; connect-src 'self' https://pagead2.googlesyndication.com https://*.google.com https://*.googlesyndication.com https://*.doubleclick.net; frame-src 'self' https://docs.google.com https://googleads.g.doubleclick.net https://*.googlesyndication.com https://*.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://docs.google.com;
```

---

## 4. テストでの自動点検

`pnpm test` で次を確かめている。

- **`lib/security.test.ts`**
  - `next.config.js` の `poweredByHeader: false`
  - `app/`・`src/` の `target="_blank"` すべてに `noopener noreferrer`（または定数）があり、Amazon・楽天リンクには `sponsored` もある
  - `serializeJsonLd` が `<`・`>`・`&`・`U+2028`・`U+2029` をエスケープし、`</script>` で抜けられない
  - `dangerouslySetInnerHTML` を使うのは `src/components/JsonLd.tsx` だけで、`serializeJsonLd` を通している
  - `app/`・`src/`・`lib/` で `innerHTML`・`outerHTML` への代入、`insertAdjacentHTML`、`document.write`、`eval`、`new Function` を使っていない
- **`lib/affiliate.test.ts`**: `EXTERNAL_LINK_REL`・`AFFILIATE_LINK_REL` の値
