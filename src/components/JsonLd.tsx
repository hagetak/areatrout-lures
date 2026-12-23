import React from 'react';
import { serializeJsonLd } from '@/lib/jsonld';

export const JsonLd: React.FC<{ data: unknown }> = ({ data }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />
);
