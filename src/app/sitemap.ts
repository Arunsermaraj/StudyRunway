import type { MetadataRoute } from 'next';

function resolveSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.startsWith('http') ? configured : `https://${configured}`;
  }
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl}`;
  }
  return 'http://localhost:3000';
}

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = resolveSiteUrl().replace(/\/+$/, '');

  return [
    {
      url: `${siteUrl}/`,
      lastModified: '2026-12-17',
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}