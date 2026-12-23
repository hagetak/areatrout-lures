import React from 'react';
import { Breadcrumbs as MuiBreadcrumbs, Typography } from '@mui/material';
import { AppLink } from './AppLink';
import { JsonLd } from './JsonLd';
import {
  BreadcrumbItem,
  buildBreadcrumbJsonLd,
  HOME_BREADCRUMB_ITEM,
} from '@/lib/breadcrumbs';

export type { BreadcrumbItem };

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items = [] }) => {
  const allItems: BreadcrumbItem[] = [HOME_BREADCRUMB_ITEM, ...items];
  const jsonLd = buildBreadcrumbJsonLd(allItems);

  return (
    <>
      <JsonLd data={jsonLd} />
      <MuiBreadcrumbs aria-label="breadcrumb" sx={{ my: 2 }}>
        {allItems.map((item, index) =>
          index === allItems.length - 1 ? (
            <Typography key={item.href} color="text.primary" variant="body2" sx={{ fontWeight: 600 }}>
              {item.label}
            </Typography>
          ) : (
            <AppLink
              key={item.href}
              href={item.href}
              color="text.secondary"
              underline="hover"
              variant="body2"
            >
              {item.label}
            </AppLink>
          )
        )}
      </MuiBreadcrumbs>
    </>
  );
};
