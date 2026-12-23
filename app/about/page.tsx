import React from 'react';
import type { Metadata } from 'next';
import {
  Container,
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableRow,
} from '@mui/material';
import { AppLink } from '@/src/components/AppLink';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { PageBanner } from '@/src/components/PageBanner';
import { getListedBrands, getAllLures } from '@/lib/data';
import { SITE_NAME, SITE_URL } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: `このサイトについて・運営者情報 | ${SITE_NAME}`,
  description: `エリアトラウト（管理釣り場）ルアー専門の検索・比較図鑑サイト「${SITE_NAME}」の目的、収録方針（エリア専用設計の既製品のみ）、データ整理・レビュー方針をご紹介します。`,
  path: '/about/',
});

export default function AboutPage() {
  const brandCount = getListedBrands().length;
  const lureCount = getAllLures().length;

  return (
    <Container maxWidth="md">
      <Breadcrumbs items={[{ label: 'このサイトについて', href: '/about/' }]} />
      <Box sx={{ my: 4 }}>
        <PageBanner
          eyebrow="ABOUT"
          title="このサイトについて"
          description={`${SITE_NAME}は、「今日の『当たりルアー』が見つかる」をコンセプトに、スプーン・クランク・ミノー・メタルバイブ・ボトムプラグを、自重(g)・全長(mm)・浮力(F/SS/S)・泳層・フック仕様から横断比較できるエリアトラウト専用の図鑑サイトです。`}
          imageSrc="/art/site/banner-brands.webp"
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
            gap: 2.5,
            mb: 4,
          }}
        >
          {[
            {
              name: 'スプーン',
              sub: '0.3g前後のマイクロから3g超まで、自重とカップ形状で泳層とアピールを刻むエリアの基本。放流直後は重め・派手め、スレてきたら軽め・地味めへローテーション。',
            },
            {
              name: 'クランク',
              sub: 'F（フローティング）とSS（スローシンキング）、潜行深度の違いでレンジを合わせ、デッドスローで「巻いて食わせる」。スプーンを追い切れない魚への次の一手。',
            },
            {
              name: 'ミノー',
              sub: 'トゥイッチ・ダート・ストップ&ゴーで反応させるエリア専用設計。ヤマメ・イワナ・ブラウンなどのイロモノ狙いでは主役になりやすく、ボトムを跳ねさせるボトムミノーや、大型狙いのジョイントミノーもある。テール1本のシングルフックが標準のモデルも多い。',
            },
            {
              name: 'メタルバイブ・ボトムプラグ',
              sub: 'リフト&フォールやボトムバンプで底の魚をリアクションで獲る。複数のラインアイで波動の強さを変えられるモデルも。',
            },
          ].map((type) => (
            <Paper
              key={type.name}
              variant="outlined"
              sx={{ borderRadius: 2.5, p: 2, borderTop: '4px solid', borderTopColor: 'secondary.main' }}
            >
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
                {type.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                {type.sub}
              </Typography>
            </Paper>
          ))}
        </Box>

        <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 2, mb: 4 }}>
          <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>
              サイトの目的と収録対象
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              エリアトラウト（管理釣り場）では、わずか0.2〜0.3gの自重差や、クランクのF（フローティング）とSS（スローシンキング）の違い、そしてカラーの明暗によって釣果が大きく変わります。ローテーションの「次の1本」をスペックで比べられるよう、メーカー公式の数値を一か所に集めています。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              当サイトでは現在 <strong>{brandCount}メーカー・{lureCount}シリーズ</strong> の情報を起点に、<strong>エリアトラウト向けに設計されたスプーン・クランク・ミノー・メタルバイブ・ボトムプラグ</strong>をデータベース化しています。ネイティブ（渓流・湖）向けのルアーは、エリア専用チューンが出ているものを除いて対象外です。カラーはメーカーの通常ラインナップ（標準色）のみを掲載し、釣具店のオリジナルカラー・限定カラーは扱いません。
            </Typography>
            <Typography sx={{ lineHeight: 1.85, mb: 2 }}>
              多くの管理釣り場では「シングルフック・バーブレス」がルールです。各ルアーの標準フック仕様（シングル / ダブル / トレブル、バーブレスの明記の有無）も掲載していますが、最終的には釣り場のレギュレーションを必ずご確認ください。
            </Typography>
          </Box>

          <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>
              掲載データの収集・編集方針
            </Typography>
            <ul>
              <li>
                <Typography sx={{ lineHeight: 1.85, mb: 1 }}>
                  <strong>公式スペックの整理：</strong>
                  各メーカーの公式サイト・カタログ仕様をもとに、自重(g)・全長(mm)・浮力タイプ・潜行深度・標準フック・カラーラインナップ等の一次情報を整理して掲載しています。
                </Typography>
              </li>
              <li>
                <Typography sx={{ lineHeight: 1.85, mb: 1 }}>
                  <strong>強みと使いどころの公平な解説：</strong>
                  アピールの強さやデッドスロー性能といった長所だけでなく、向かない状況（活性・水色・泳層）や操作のコツなど注意点も含めて解説しています。
                </Typography>
              </li>
              <li>
                <Typography sx={{ lineHeight: 1.85 }}>
                  <strong>継続的なアップデート：</strong>
                  新モデルの追加や仕様変更にあわせてデータを随時拡充しています。誤りやリクエストがありましたら、
                  <AppLink href="/contact/">
                    お問い合わせページ
                  </AppLink>
                  よりお知らせください。
                </Typography>
              </li>
            </ul>
          </Box>

          <Box component="section">
            <Typography variant="h5" component="h2" gutterBottom>
              運営者情報
            </Typography>
            <TableContainer sx={{ mt: 2 }}>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ width: { xs: '35%', sm: '30%' }, fontWeight: 'bold' }}>
                      サイト名
                    </TableCell>
                    <TableCell>{SITE_NAME}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 'bold' }}>
                      サイトURL
                    </TableCell>
                    <TableCell>{SITE_URL}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 'bold' }}>
                      運営者
                    </TableCell>
                    <TableCell>{SITE_NAME} 編集部（個人運営）</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 'bold' }}>
                      主な掲載内容
                    </TableCell>
                    <TableCell>エリアトラウト（管理釣り場）用ルアーのスペック比較・ウエイト検索・メーカー別解説</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 'bold' }}>
                      お問い合わせ
                    </TableCell>
                    <TableCell>
                      <AppLink href="/contact/">
                        お問い合わせページ
                      </AppLink>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 'bold' }}>
                      プライバシーポリシー
                    </TableCell>
                    <TableCell>
                      <AppLink href="/privacy/">
                        プライバシーポリシー・免責事項
                      </AppLink>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
}
