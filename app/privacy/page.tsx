import React from 'react';
import type { Metadata } from 'next';
import { Container, Box, Typography, Paper, Link as MuiLink } from '@mui/material';
import { AppLink } from '@/src/components/AppLink';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { SITE_NAME } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: `プライバシーポリシー・免責事項 | ${SITE_NAME}`,
  description: `${SITE_NAME}のプライバシーポリシー、広告配信、アフィリエイトプログラム、アクセス解析、免責事項について記載しています。`,
  path: '/privacy/',
});

export default function PrivacyPolicyPage() {
  return (
    <Container maxWidth="md">
      <Breadcrumbs items={[{ label: 'プライバシーポリシー', href: '/privacy/' }]} />
      <Box sx={{ my: 4 }}>
        <Typography variant="h3" component="h1" gutterBottom>
          プライバシーポリシー・免責事項
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
          {SITE_NAME}（以下「当サイト」）における個人情報の取り扱い、広告配信、免責事項について以下の通り定めます。
        </Typography>

        <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 2 }}>
          <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>
              1. 広告の配信について
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              当サイトでは、第三者配信の広告サービス（Google AdSense 等）を利用する場合があります。第三者広告配信事業者は、ユーザーの興味に応じた広告を表示するため、Cookie を使用することがあります。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              パーソナライズ広告を無効にする方法や Google によるデータ利用の詳細は、
              <MuiLink
                href="https://policies.google.com/technologies/ads?hl=ja"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google ポリシーと規約（広告）
              </MuiLink>
              をご確認ください。
            </Typography>
          </Box>

          <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>
              2. アフィリエイトプログラムについて
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              当サイトは、Amazon.co.jp を宣伝しリンクすることによってサイトが紹介料を獲得できる手段を提供することを目的に設定されたアフィリエイトプログラムである、Amazon アソシエイト・プログラムの参加者です。Amazon のアソシエイトとして、{SITE_NAME}は適格販売により収入を得ています。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              また、当サイトでは楽天アフィリエイトをはじめとする各種アフィリエイトプログラムを利用しています。各リンク先の商品購入・決済・配送等に関するお問い合わせは、リンク先の販売店へ直接ご連絡ください。
            </Typography>
          </Box>

          <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>
              3. アクセス解析ツールについて
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              当サイトでは、サイトの利用状況の把握や品質改善のためにアクセス解析ツールを利用する場合があります。データは匿名で収集されており、個人を特定するものではありません。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              アクセス解析には Cloudflare 社の Cloudflare Web Analytics を利用する場合があります。このツールは Cookie を使わず、閲覧したページや参照元などを匿名で集計します。詳しくは Cloudflare 社のプライバシーポリシーをご確認ください。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              また、Amazon・楽天・メーカー公式サイトへのリンクがクリックされた回数を、どのページのどのルアーのリンクかとあわせて匿名で集計する場合があります。氏名やメールアドレスなど、個人を特定する情報は送りません。
            </Typography>
          </Box>

          <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>
              4. 免責事項
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              当サイトに掲載しているエリアトラウトルアーのスペック（全長・自重・浮力・潜行レンジ・標準フックサイズ等）、価格、在庫状況、および解説内容は、メーカー公式サイトや信頼できる情報源をもとにできる限り正確な情報を掲載するよう努めておりますが、誤情報が含まれたり、メーカー仕様変更や廃盤等により情報が古くなったりする場合があります。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              ご購入の際は、必ずメーカー公式サイトや釣具販売店の最新情報をご確認ください。当サイトに掲載された内容によって生じた損害等の一切の責任を負いかねますのでご了承ください。
            </Typography>
          </Box>

          <Box component="section">
            <Typography variant="h5" component="h2" gutterBottom>
              5. 著作権・商標権について
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              当サイト内で言及している各ルアーメーカー名、ブランド名、製品名、ロゴおよび製品画像等の著作権・商標権は、各権利所有者に帰属します。掲載内容に問題がある場合は、
              <AppLink href="/contact/">
                お問い合わせページ
              </AppLink>
              よりご連絡いただければ速やかに対応いたします。
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
              制定日：2026年12月8日
            </Typography>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
}
