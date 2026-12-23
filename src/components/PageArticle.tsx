import React from 'react';
import { Box, List, ListItem, ListItemText, Typography } from '@mui/material';
import type { BrandPageContent, FaqItem, LurePageContent, ReferenceSource } from '@/lib/types';
import { splitParagraphs } from '@/lib/content';

// data/content の本文を描画する固定コンポーネント群。
// 本文はプレーンテキストとして React に渡すため、HTML として解釈されることはない。

// 本文の1行が長くなりすぎないよう、本文だけ幅を絞る（スペック表やカード一覧の幅は変えない）
const ARTICLE_MAX_WIDTH = 840;

const ArticleBody: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Box sx={{ maxWidth: ARTICLE_MAX_WIDTH, mx: 'auto' }}>{children}</Box>
);

const Section: React.FC<{ id?: string; title: string; level?: 'h2-small'; children: React.ReactNode }> = ({
  id,
  title,
  level,
  children,
}) => (
  <Box component="section" id={id} sx={{ my: 4, scrollMarginTop: 80 }}>
    <Typography variant={level === 'h2-small' ? 'h5' : 'h4'} component="h2" gutterBottom>
      {title}
    </Typography>
    {children}
  </Box>
);

interface ArticleSection {
  title: string;
  body: React.ReactNode;
}

// 目次はセクションが3つ以上のときだけ出す
const MIN_SECTIONS_FOR_TOC = 3;

const TableOfContents: React.FC<{ titles: string[] }> = ({ titles }) => (
  <Box
    component="nav"
    aria-label="目次"
    sx={{
      my: 3,
      px: 2.5,
      py: 2,
      border: 1,
      borderColor: 'divider',
      borderRadius: 2,
      bgcolor: 'background.paper',
    }}
  >
    <Typography variant="subtitle1" component="p" sx={{ fontWeight: 700, mb: 1 }}>
      目次
    </Typography>
    <Box component="ol" sx={{ m: 0, pl: 3, '& li': { my: 0.5 } }}>
      {titles.map((title, i) => (
        <li key={i}>
          <Typography
            component="a"
            href={`#section-${i + 1}`}
            color="primary"
            sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
          >
            {title}
          </Typography>
        </li>
      ))}
    </Box>
  </Box>
);

/** 表示するセクションに連番の id（section-1, section-2 …）を振り、目次と本文を描画する。 */
const Article: React.FC<{ sections: (ArticleSection | null | undefined | false | '')[] }> = ({ sections }) => {
  const visible = sections.filter((s): s is ArticleSection => Boolean(s));
  return (
    <ArticleBody>
      {visible.length >= MIN_SECTIONS_FOR_TOC && <TableOfContents titles={visible.map((s) => s.title)} />}
      {visible.map((s, i) => (
        <Section key={i} id={`section-${i + 1}`} title={s.title}>
          {s.body}
        </Section>
      ))}
    </ArticleBody>
  );
};

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Typography variant="h5" component="h3" sx={{ mt: 3 }} gutterBottom>
    {children}
  </Typography>
);

const Paragraphs: React.FC<{ text: string }> = ({ text }) => (
  <>
    {splitParagraphs(text).map((p, i) => (
      <Typography key={i} sx={{ lineHeight: 1.85, mb: 2 }}>
        {p}
      </Typography>
    ))}
  </>
);

const Bullets: React.FC<{ items: string[] }> = ({ items }) => (
  <ul>
    {items.map((item, i) => (
      <li key={i}>
        <Typography sx={{ lineHeight: 1.8 }}>{item}</Typography>
      </li>
    ))}
  </ul>
);

const FAQ_TITLE = 'よくある質問 (FAQ)';

// HTML 標準の details / summary で開閉する（JS 不要）。閉じていても回答は HTML に含まれる。
const Faqs: React.FC<{ faqs: FaqItem[] }> = ({ faqs }) => (
  <>
    {faqs.map((q, i) => (
      <Box
        key={i}
        component="details"
        open={i === 0}
        sx={{
          my: 1.5,
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'background.paper',
          '&[open] > summary': { borderBottom: 1, borderColor: 'divider' },
        }}
      >
        <Box
          component="summary"
          sx={{
            cursor: 'pointer',
            px: 2,
            py: 1.5,
            fontWeight: 700,
            color: 'primary.main',
            '&::marker': { color: 'primary.main' },
          }}
        >
          <Typography component="h3" variant="subtitle1" sx={{ display: 'inline', fontWeight: 700 }}>
            Q: {q.question}
          </Typography>
        </Box>
        <Typography sx={{ lineHeight: 1.85, px: 2, py: 1.5 }}>A: {q.answer}</Typography>
      </Box>
    ))}
  </>
);

const isHttpUrl = (url: string): boolean => {
  try {
    const { protocol } = new URL(url);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
};

export const References: React.FC<{ sources?: ReferenceSource[] }> = ({ sources }) => {
  const valid = (sources || []).filter((s) => s.title && isHttpUrl(s.url));
  if (valid.length === 0) return null;
  return (
    <ArticleBody>
      <Section title="参考・出典リンク" level="h2-small">
        <ul>
          {valid.map((s) => (
            <li key={s.url}>
              <Typography>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              </Typography>
            </li>
          ))}
        </ul>
      </Section>
    </ArticleBody>
  );
};

export const LureArticle: React.FC<{ content: LurePageContent }> = ({ content: c }) => (
  <Article
    sections={[
      (c.catchHeadline || c.overviewParagraph) && {
        title: c.catchHeadline || '概要',
        body: <Paragraphs text={c.overviewParagraph} />,
      },
      (c.swimAndActionReview || c.castAndFieldHandling) && {
        title: 'スイム特性・アクションの実力と評判',
        body: (
          <>
            <Paragraphs text={c.swimAndActionReview} />
            {c.castAndFieldHandling && (
              <>
                <SubHeading>キャスタビリティ・押し流れでの扱いやすさ</SubHeading>
                <Paragraphs text={c.castAndFieldHandling} />
              </>
            )}
          </>
        ),
      },
      (c.sizeAndColorGuide || c.suitableFields.length > 0) && {
        title: 'サイズ・カラー選びと得意なフィールド',
        body: (
          <>
            <Paragraphs text={c.sizeAndColorGuide} />
            {c.suitableFields.length > 0 && (
              <>
                <SubHeading>相性の良いエリア・シチュエーション</SubHeading>
                <Bullets items={c.suitableFields} />
              </>
            )}
          </>
        ),
      },
      c.recommendedFor.length > 0 && { title: 'こんなアングラーにおすすめ', body: <Bullets items={c.recommendedFor} /> },
      c.cautions.length > 0 && { title: '購入前の注意点', body: <Bullets items={c.cautions} /> },
      c.faqs.length > 0 && { title: FAQ_TITLE, body: <Faqs faqs={c.faqs} /> },
    ]}
  />
);

export const BrandArticle: React.FC<{ brandName: string; content: BrandPageContent }> = ({
  brandName,
  content: c,
}) => (
  <Article
    sections={[
      Boolean(c.overviewParagraph) && { title: `${brandName}とは`, body: <Paragraphs text={c.overviewParagraph} /> },
      c.features.length > 0 && {
        title: `${brandName} エリアトラウトルアーの主な特徴`,
        body: (
          <List>
            {c.features.map((f, i) => (
              <ListItem key={i} alignItems="flex-start">
                <ListItemText primary={f.title} secondary={f.detail} />
              </ListItem>
            ))}
          </List>
        ),
      },
      Boolean(c.lineupGuide) && { title: 'ラインナップの傾向と選び方', body: <Paragraphs text={c.lineupGuide} /> },
      Boolean(c.reputationSummary) && {
        title: 'アングラーの評判・使用感',
        body: <Paragraphs text={c.reputationSummary} />,
      },
      c.faqs.length > 0 && { title: FAQ_TITLE, body: <Faqs faqs={c.faqs} /> },
    ]}
  />
);
