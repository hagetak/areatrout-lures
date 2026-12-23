import React from 'react';
import { toLureListItem } from '../../lib/listData';
import { Container, Box, Typography, Grid, Button, Chip } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Brand, Lure } from '../../lib/types';
import { LureCard } from './LureCard';
import { Breadcrumbs } from './Breadcrumbs';
import Link from 'next/link';
import { BrandVisual } from './BrandVisual';

interface BrandPageLayoutProps {
  brand: Brand;
  lures: Lure[];
  children: React.ReactNode;
}

export const BrandPageLayout: React.FC<BrandPageLayoutProps> = ({ brand, lures, children }) => {
  const brandName = brand.nameJa ? `${brand.name} (${brand.nameJa})` : brand.name;

  const breadcrumbItems = [
    { label: 'メーカー一覧', href: '/brands/' },
    { label: brand.nameJa || brand.name, href: `/brands/${brand.slug}/` },
  ];

  return (
    <Container maxWidth="lg">
      <Breadcrumbs items={breadcrumbItems} />
      <Box sx={{ my: 4 }}>
        {/* Brand Header */}
        <Box
          component="header"
          sx={{
            textAlign: 'center',
            mb: 4,
            borderBottom: 1,
            borderColor: 'divider',
            pb: 4,
          }}
        >
          <Box sx={{ mb: 2 }}>
            <BrandVisual brand={brand} variant="detail" />
          </Box>
          <Typography variant="h2" component="h1" gutterBottom>
            {brand.name}
            {brand.nameJa && brand.nameJa !== brand.name ? `（${brand.nameJa}）` : ''}
          </Typography>
          {brand.tags && brand.tags.length > 0 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
              {brand.tags.map((tag) => (
                <Chip
                  key={tag}
                  label={tag}
                  size="small"
                  sx={{ bgcolor: '#E8EFF8', color: '#1D4E89', fontWeight: 600 }}
                />
              ))}
            </Box>
          )}
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ mb: 2.5, maxWidth: 760, mx: 'auto' }}
          >
            {brand.description}
          </Typography>
          {brand.website && (
            <Button
              variant="outlined"
              size="small"
              href={brand.website}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={<OpenInNewIcon />}
            >
              公式サイト
            </Button>
          )}
        </Box>

        {/* AI-editable custom content */}
        <Box component="main" sx={{ my: 4 }}>
          {children}
        </Box>

        {/* Lures Section */}
        <Box component="section" sx={{ mt: 6 }}>
          <Typography variant="h4" component="h2" gutterBottom sx={{ mb: 3 }}>
            {brand.name}のエリアトラウトルアー一覧
          </Typography>
          {lures.length === 0 ? (
            <Typography variant="body1" color="text.secondary">
              このメーカーのルアーは準備中です。収録済みのルアーは
              <Link href="/lures/">ルアー一覧</Link>
              からご覧いただけます。
            </Typography>
          ) : (
            <Grid container spacing={3}>
              {lures.map((lure) => (
                <Grid key={lure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                  <LureCard lure={toLureListItem(lure, brandName)} brandName={brandName} layout="stacked" />
                </Grid>
              ))}
            </Grid>
          )}
        </Box>
      </Box>
    </Container>
  );
};
