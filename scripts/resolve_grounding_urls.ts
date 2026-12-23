import * as fs from 'fs';
import * as path from 'path';
import type { Brand, Lure, ReferenceSource } from '../lib/types';

const GROUNDING_REDIRECT_HOST = 'vertexaisearch.cloud.google.com';
const GROUNDING_URL_REGEX = /https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[^\s"'<>)\]}]+/g;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'gclid',
  'fbclid',
  'srsltid',
];

export function isGroundingRedirectUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.includes(GROUNDING_REDIRECT_HOST);
}

export function cleanCanonicalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return rawUrl.trim();
    }
    // Google search /url?q=... wrapper unwrap
    if (
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target && target.startsWith('http')) {
        return cleanCanonicalUrl(target);
      }
    }
    for (let i = 0; i < TRACKING_PARAMS.length; i++) {
      parsed.searchParams.delete(TRACKING_PARAMS[i]);
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

async function fetchSingleRedirectLocation(url: string): Promise<string | undefined> {
  const methods: Array<'HEAD' | 'GET'> = ['HEAD', 'GET'];

  for (let i = 0; i < methods.length; i++) {
    const method = methods[i];
    try {
      const res = await fetch(url, {
        method,
        redirect: 'manual',
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(10000),
      });

      const location = res.headers.get('location');
      if (location) {
        return new URL(location, url).toString();
      }

      // If final response is OK and not grounding host, return res.url
      if (res.ok && res.url && !isGroundingRedirectUrl(res.url)) {
        return res.url;
      }

      // If HEAD didn't give a redirect (e.g. 405), try GET
      if (method === 'HEAD') continue;
    } catch {
      if (method === 'HEAD') continue;
    }
  }

  return undefined;
}

export async function resolveGroundingRedirectUrl(
  url: string,
  maxHops = 4
): Promise<string | undefined> {
  const trimmed = url.trim();
  if (!trimmed.startsWith('http')) return undefined;
  if (!isGroundingRedirectUrl(trimmed)) {
    return cleanCanonicalUrl(trimmed);
  }

  let current = trimmed;
  for (let hop = 0; hop < maxHops; hop++) {
    const next = await fetchSingleRedirectLocation(current);
    if (!next) return undefined;

    const cleaned = cleanCanonicalUrl(next);
    if (!isGroundingRedirectUrl(cleaned)) {
      return cleaned;
    }
    current = cleaned;
  }

  return undefined;
}

export async function resolveReferenceSourcesList(
  sources: ReferenceSource[] | undefined,
  maxItems = 5
): Promise<ReferenceSource[]> {
  if (!sources || sources.length === 0) return [];

  const resolvedEntries = await Promise.all(
    sources.map(async (src) => {
      const resolvedUrl = await resolveGroundingRedirectUrl(src.url);
      if (!resolvedUrl || isGroundingRedirectUrl(resolvedUrl)) return null;
      return {
        title: src.title.trim(),
        url: resolvedUrl,
      };
    })
  );

  const seen = new Set<string>();
  const results: ReferenceSource[] = [];
  for (let i = 0; i < resolvedEntries.length; i++) {
    const entry = resolvedEntries[i];
    if (!entry || !entry.title || seen.has(entry.url)) continue;
    seen.add(entry.url);
    results.push(entry);
    if (results.length >= maxItems) break;
  }
  return results;
}

function collectPageFiles(baseDir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(baseDir)) return results;
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.isDirectory()) {
      const pagePath = path.join(baseDir, entry.name, 'page.tsx');
      if (fs.existsSync(pagePath)) {
        results.push(pagePath);
      }
    }
  }
  return results;
}

async function resolveWithConcurrency(
  urls: string[],
  concurrency = 6
): Promise<Map<string, string | undefined>> {
  const map = new Map<string, string | undefined>();
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < urls.length) {
      const idx = cursor++;
      const url = urls[idx];
      const resolved = await resolveGroundingRedirectUrl(url);
      map.set(url, resolved);
    }
  }

  const workers: Array<Promise<void>> = [];
  for (let i = 0; i < Math.min(concurrency, urls.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return map;
}

function dedupeReferenceSources(
  sources: ReferenceSource[] | undefined,
  urlMap: Map<string, string | undefined>
): ReferenceSource[] | undefined {
  if (!sources || sources.length === 0) return sources;
  const seen = new Set<string>();
  const next: ReferenceSource[] = [];

  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    const resolved = isGroundingRedirectUrl(src.url) ? urlMap.get(src.url) : cleanCanonicalUrl(src.url);
    if (!resolved || isGroundingRedirectUrl(resolved) || seen.has(resolved)) continue;
    seen.add(resolved);
    next.push({ title: src.title, url: resolved });
  }

  return next.length > 0 ? next : undefined;
}

function updateTsxPageFile(filePath: string, urlMap: Map<string, string | undefined>): boolean {
  const original = fs.readFileSync(filePath, 'utf-8');
  if (!original.includes(GROUNDING_REDIRECT_HOST)) return false;

  const lines = original.split('\n');
  const seenUrlsInFile = new Set<string>();
  const nextLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes(GROUNDING_REDIRECT_HOST)) {
      nextLines.push(line);
      continue;
    }

    const matches = line.match(GROUNDING_URL_REGEX);
    if (!matches || matches.length === 0) {
      nextLines.push(line);
      continue;
    }

    let updatedLine = line;
    let shouldDropLine = false;
    for (let j = 0; j < matches.length; j++) {
      const rawUrl = matches[j];
      const resolved = urlMap.get(rawUrl);
      if (!resolved || isGroundingRedirectUrl(resolved) || seenUrlsInFile.has(resolved)) {
        shouldDropLine = true;
        break;
      }
      seenUrlsInFile.add(resolved);
      updatedLine = updatedLine.split(rawUrl).join(resolved);
    }

    if (!shouldDropLine) {
      nextLines.push(updatedLine);
    }
  }

  const updated = nextLines.join('\n');
  if (updated !== original) {
    fs.writeFileSync(filePath, updated, 'utf-8');
    return true;
  }
  return false;
}

function updateMarkdownFile(filePath: string, urlMap: Map<string, string | undefined>): boolean {
  if (!fs.existsSync(filePath)) return false;
  const original = fs.readFileSync(filePath, 'utf-8');
  if (!original.includes(GROUNDING_REDIRECT_HOST)) return false;

  const lines = original.split('\n');
  const nextLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes(GROUNDING_REDIRECT_HOST)) {
      nextLines.push(line);
      continue;
    }

    // Markdown reference line format: `- **参考・出典:** [title](url) / [title2](url2)`
    const prefixMatch = line.match(/^(- \*\*[^*]+:\*\* )(.*)$/);
    if (prefixMatch) {
      const prefix = prefixMatch[1];
      const body = prefixMatch[2];
      const parts = body.split(' / ');
      const seen = new Set<string>();
      const kept: string[] = [];

      for (let j = 0; j < parts.length; j++) {
        const part = parts[j];
        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (!linkMatch) {
          kept.push(part);
          continue;
        }
        const title = linkMatch[1];
        const rawUrl = linkMatch[2];
        const resolved = isGroundingRedirectUrl(rawUrl) ? urlMap.get(rawUrl) : cleanCanonicalUrl(rawUrl);
        if (!resolved || isGroundingRedirectUrl(resolved) || seen.has(resolved)) continue;
        seen.add(resolved);
        kept.push(`[${title}](${resolved})`);
      }

      if (kept.length > 0) {
        nextLines.push(`${prefix}${kept.join(' / ')}`);
      }
      continue;
    }

    // Generic fallback replacement
    let updatedLine = line;
    const matches = line.match(GROUNDING_URL_REGEX) || [];
    for (let j = 0; j < matches.length; j++) {
      const resolved = urlMap.get(matches[j]);
      if (resolved) {
        updatedLine = updatedLine.split(matches[j]).join(resolved);
      }
    }
    nextLines.push(updatedLine);
  }

  const updated = nextLines.join('\n');
  if (updated !== original) {
    fs.writeFileSync(filePath, updated, 'utf-8');
    return true;
  }
  return false;
}

async function main(): Promise<void> {
  const brandsJsonPath = path.resolve('data/brands.json');
  const luresJsonPath = path.resolve('data/lures.json');
  const docBrandsPath = path.resolve('doc/brands.md');
  const docLuresPath = path.resolve('doc/lures.md');
  const pageFiles = [
    ...collectPageFiles(path.resolve('app/brands')),
    ...collectPageFiles(path.resolve('app/lures')),
  ];

  const filesToScan = [brandsJsonPath, luresJsonPath, docBrandsPath, docLuresPath, ...pageFiles];
  const uniqueUrls = new Set<string>();

  for (let i = 0; i < filesToScan.length; i++) {
    const fp = filesToScan[i];
    if (!fs.existsSync(fp)) continue;
    const content = fs.readFileSync(fp, 'utf-8');
    const matches = content.match(GROUNDING_URL_REGEX);
    if (!matches) continue;
    for (let j = 0; j < matches.length; j++) {
      uniqueUrls.add(matches[j]);
    }
  }

  const urlList = Array.from(uniqueUrls);
  console.log(`Found ${urlList.length} unique grounding redirect URLs.`);
  if (urlList.length === 0) return;

  const urlMap = await resolveWithConcurrency(urlList, 6);

  let resolvedCount = 0;
  let failedCount = 0;
  urlMap.forEach((val, key) => {
    if (val) {
      resolvedCount++;
    } else {
      failedCount++;
      console.warn(`[Unresolved] ${key.slice(0, 90)}...`);
    }
  });
  console.log(`Resolved: ${resolvedCount}, Unresolved: ${failedCount}`);

  // 1. Update data/brands.json
  const brandsData = JSON.parse(fs.readFileSync(brandsJsonPath, 'utf-8')) as { brands: Brand[] };
  let brandsUpdated = 0;
  for (let i = 0; i < brandsData.brands.length; i++) {
    const b = brandsData.brands[i];
    if (b.referenceSources?.some((r) => isGroundingRedirectUrl(r.url))) {
      const nextRefs = dedupeReferenceSources(b.referenceSources, urlMap);
      if (nextRefs) {
        b.referenceSources = nextRefs;
      } else {
        delete b.referenceSources;
      }
      brandsUpdated++;
    }
  }
  if (brandsUpdated > 0) {
    fs.writeFileSync(brandsJsonPath, `${JSON.stringify(brandsData, null, 2)}\n`, 'utf-8');
  }

  // 2. Update data/lures.json
  const luresData = JSON.parse(fs.readFileSync(luresJsonPath, 'utf-8')) as { lures: Lure[] };
  let luresUpdated = 0;
  for (let i = 0; i < luresData.lures.length; i++) {
    const l = luresData.lures[i];
    if (l.referenceSources?.some((r) => isGroundingRedirectUrl(r.url))) {
      const nextRefs = dedupeReferenceSources(l.referenceSources, urlMap);
      if (nextRefs) {
        l.referenceSources = nextRefs;
      } else {
        delete l.referenceSources;
      }
      luresUpdated++;
    }
  }
  if (luresUpdated > 0) {
    fs.writeFileSync(luresJsonPath, `${JSON.stringify(luresData, null, 2)}\n`, 'utf-8');
  }

  // 3. Update app/brands/*/page.tsx and app/lures/*/page.tsx
  let pagesUpdated = 0;
  for (let i = 0; i < pageFiles.length; i++) {
    if (updateTsxPageFile(pageFiles[i], urlMap)) {
      pagesUpdated++;
    }
  }

  // 4. Update doc/brands.md and doc/lures.md
  const docBrandsUpdated = updateMarkdownFile(docBrandsPath, urlMap);
  const docLuresUpdated = updateMarkdownFile(docLuresPath, urlMap);

  console.log(
    `Updated: brands.json (${brandsUpdated} entries), lures.json (${luresUpdated} entries), TSX pages (${pagesUpdated} files), doc/brands.md (${docBrandsUpdated}), doc/lures.md (${docLuresUpdated})`
  );
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('resolve_grounding_urls.ts');

if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
