'use client';

import React from 'react';
import NextLink, { type LinkProps as NextLinkProps } from 'next/link';
import { Link as MuiLink, type LinkProps as MuiLinkProps } from '@mui/material';

export type AppLinkProps = Omit<MuiLinkProps, 'href'> & {
  href: NextLinkProps['href'];
};

export const AppLink: React.FC<AppLinkProps> = ({ href, ...rest }) => {
  return <MuiLink component={NextLink} href={href} {...rest} />;
};
