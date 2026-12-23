'use client';

import React from 'react';
import { Box, Card, CardActionArea, CardContent, Chip, Typography } from '@mui/material';
import { Brand } from '../../lib/types';
import Link from 'next/link';
import { BrandVisual } from './BrandVisual';

interface BrandCardProps {
  brand: Brand;
}

export const BrandCard: React.FC<BrandCardProps> = ({ brand }) => {
  return (
    <Card
      sx={{
        height: '100%',
        transition: 'box-shadow 0.2s ease',
        '&:hover': {
          boxShadow: '0 6px 20px rgba(29, 78, 137, 0.12)',
        },
      }}
    >
      <CardActionArea
        component={Link}
        href={`/brands/${brand.slug}/`}
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
        }}
      >
        <BrandVisual brand={brand} variant="card" />
        <CardContent
          sx={{
            textAlign: 'center',
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <Box>
            <Typography gutterBottom variant="h6" component="div" sx={{ fontWeight: 700, mb: 0.25 }}>
              {brand.name}
            </Typography>
            {brand.nameJa && brand.nameJa !== brand.name && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {brand.nameJa}
              </Typography>
            )}
            {brand.tags && brand.tags.length > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 0.5, mb: 1.5 }}>
                {brand.tags.slice(0, 3).map((tag) => (
                  <Chip
                    key={tag}
                    label={tag}
                    size="small"
                    sx={{ height: 20, fontSize: '0.7rem', bgcolor: '#ECF1F8', color: '#1D4E89', fontWeight: 600 }}
                  />
                ))}
              </Box>
            )}
          </Box>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {brand.description}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
};
