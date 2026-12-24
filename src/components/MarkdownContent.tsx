import React from 'react';
import { Box, Grid, Typography } from '@mui/material';
import { AppLink } from './AppLink';
import { ComparisonTable } from './ComparisonTable';
import { LureCard } from './LureCard';
import { Block, Inline } from '@/lib/markdown';
import { getAllBrands, getBrandBySlug, getLureBySlug } from '@/lib/data';
import { toBrandListItem, toLureListItem } from '@/lib/listData';
import type { Lure } from '@/lib/types';

// 記事本文（lib/markdown.ts の Block）を描画する。生 HTML は解釈せず、React 要素だけで組み立てる。
// 埋め込み記法（::compare / ::lure / ::lures）はデータから比較表・ルアーのカードを作る。

const EXTERNAL = /^https?:\/\//;

function renderInline(nodes: Inline[]): React.ReactNode[] {
  return nodes.map((node, i) => {
    if (node.type === 'text') return <React.Fragment key={i}>{node.value}</React.Fragment>;
    if (node.type === 'strong') {
      return (
        <Box component="strong" key={i} sx={{ fontWeight: 700 }}>
          {renderInline(node.children)}
        </Box>
      );
    }
    return EXTERNAL.test(node.href) ? (
      <Box component="a" key={i} href={node.href} target="_blank" rel="noopener noreferrer" sx={{ color: 'primary.main' }}>
        {renderInline(node.children)}
      </Box>
    ) : (
      <AppLink key={i} href={node.href}>
        {renderInline(node.children)}
      </AppLink>
    );
  });
}

function loadLures(slugs: string[]): Lure[] {
  return slugs.map((s) => getLureBySlug(s)).filter((l): l is Lure => Boolean(l));
}

function LureGrid({ lures }: { lures: Lure[] }) {
  return (
    <Grid container spacing={2} sx={{ my: 3 }}>
      {lures.map((lure) => (
        <Grid key={lure.slug} size={{ xs: 12, sm: 6, md: lures.length >= 3 ? 4 : 6 }}>
          <LureCard
            lure={toLureListItem(lure, getBrandBySlug(lure.brandId)?.name ?? lure.brandId)}
            brandName={getBrandBySlug(lure.brandId)?.name ?? lure.brandId}
            layout="stacked"
          />
        </Grid>
      ))}
    </Grid>
  );
}

function renderBlock(block: Block, key: number): React.ReactNode {
  switch (block.type) {
    case 'heading':
      return block.level === 2 ? (
        <Typography key={key} variant="h4" component="h2" sx={{ mt: 5, mb: 2 }}>
          {renderInline(block.children)}
        </Typography>
      ) : (
        <Typography key={key} variant="h5" component="h3" sx={{ mt: 3, mb: 1.5 }}>
          {renderInline(block.children)}
        </Typography>
      );
    case 'paragraph':
      return (
        <Typography key={key} sx={{ lineHeight: 1.9, mb: 2 }}>
          {renderInline(block.children)}
        </Typography>
      );
    case 'list':
      return (
        <Box component="ul" key={key} sx={{ pl: 3, mb: 2 }}>
          {block.items.map((item, i) => (
            <li key={i}>
              <Typography sx={{ lineHeight: 1.8 }}>{renderInline(item)}</Typography>
            </li>
          ))}
        </Box>
      );
    case 'compare': {
      const lures = loadLures(block.slugs);
      const brandIds = new Set(lures.map((l) => l.brandId));
      const brands = getAllBrands()
        .filter((b) => brandIds.has(b.id))
        .map(toBrandListItem);
      return (
        <Box key={key} sx={{ my: 3, overflowX: 'auto' }}>
          <ComparisonTable
            lures={lures.map((l) => toLureListItem(l, getBrandBySlug(l.brandId)?.name ?? l.brandId))}
            brands={brands}
          />
        </Box>
      );
    }
    case 'lure':
      return <LureGrid key={key} lures={loadLures([block.slug])} />;
    case 'lureGrid':
      return <LureGrid key={key} lures={loadLures(block.slugs)} />;
  }
}

export const MarkdownContent: React.FC<{ blocks: Block[] }> = ({ blocks }) => (
  <Box sx={{ maxWidth: 840, mx: 'auto' }}>{blocks.map((b, i) => renderBlock(b, i))}</Box>
);
