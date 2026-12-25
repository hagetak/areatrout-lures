/**
 * GCP の共通処理（認証・Cloud Storage・素材ライブラリ）。
 * 認証は GitHub Actions では Workload Identity 連携、手元では `gcloud auth application-default login`。
 */
import fs from 'node:fs/promises';
import { GoogleAuth } from 'google-auth-library';
import { GoogleGenAI } from '@google/genai';
import { GCS_BUCKET, GEMINI_LOCATION, MAX_MEDIA_BYTES, PROJECT_ID, VEO_LOCATION } from './config';
import { createVertexGemini } from '../../lib/geminiFlex';

let authClient: Awaited<ReturnType<GoogleAuth['getClient']>> | undefined;
export async function gcp() {
  authClient ??= await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  return authClient;
}

let textAi: GoogleGenAI | undefined;
let veoAi: GoogleGenAI | undefined;
export const gemini = () => (textAi ??= createVertexGemini({ project: PROJECT_ID, location: GEMINI_LOCATION }));
export const veo = () => (veoAi ??= new GoogleGenAI({ vertexai: true, project: PROJECT_ID, location: VEO_LOCATION }));

const objectUrl = (bucket: string, name: string) => `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}`;

export function splitGsUrl(url: string): { bucket: string; name: string } {
  const [bucket, ...rest] = url.slice('gs://'.length).split('/');
  return { bucket, name: rest.join('/') };
}

export async function downloadGs(url: string, out: string): Promise<void> {
  const { bucket, name } = splitGsUrl(url);
  const res = await (await gcp()).request<ArrayBuffer>({ url: `${objectUrl(bucket, name)}?alt=media`, responseType: 'arraybuffer' });
  if (res.data.byteLength > MAX_MEDIA_BYTES) throw new Error('素材が大きすぎます（300MB まで）');
  await fs.writeFile(out, Buffer.from(res.data));
}

export async function existsGs(url: string): Promise<boolean> {
  const { bucket, name } = splitGsUrl(url);
  try {
    await (await gcp()).request({ url: `${objectUrl(bucket, name)}?fields=name` });
    return true;
  } catch (e) {
    if ((e as { status?: number }).status === 404) return false;
    throw e;
  }
}

/**
 * Cloud Storage に保存する。既存のファイルは上書きしない（ifGenerationMatch=0）。
 * サービスアカウントは作成の権限（objectCreator）だけで、上書き・削除はできないため。
 * metadata を渡すと、ファイルのカスタムメタデータとして一緒に保存する（コンソールの「メタデータを編集」でも見られる）
 */
export async function uploadGs(file: string, name: string, contentType: string, metadata?: Record<string, string>): Promise<string> {
  const query = `ifGenerationMatch=0&name=${encodeURIComponent(name)}`;
  const body = await fs.readFile(file);
  if (!metadata) {
    await (await gcp()).request({
      url: `https://storage.googleapis.com/upload/storage/v1/b/${GCS_BUCKET}/o?uploadType=media&${query}`,
      method: 'POST',
      headers: { 'Content-Type': contentType },
      data: body,
    });
  } else {
    const boundary = `boundary-${Date.now().toString(36)}`;
    const json = JSON.stringify({ name, contentType, metadata });
    const data = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${json}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`),
      body,
      Buffer.from(`\r\n--${boundary}--`),
    ]);
    await (await gcp()).request({
      url: `https://storage.googleapis.com/upload/storage/v1/b/${GCS_BUCKET}/o?uploadType=multipart&${query}`,
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      data,
    });
  }
  return `gs://${GCS_BUCKET}/${name}`;
}

export interface LibraryItem {
  url: string;
  kind: 'broll' | 'bgm' | 'image' | 'other';
  /** 説明。メタデータの description があればそれ、なければファイル名から作る（例: "neon desk macro"） */
  label: string;
  /** カスタムメタデータ（description / prompt / model / createdAt / issue / tags など） */
  meta: Record<string, string>;
}

/**
 * 素材ライブラリ（バケットの assets/ 以下）の一覧。
 * - assets/broll/ … 背景映像（Veo で生成したものも自動でここに保存され、使い回される）
 * - assets/bgm/   … BGM（権利的に使えるもの）
 * - assets/images/… 画像
 * ファイル名が説明になるので、「neon-desk-macro.mp4」「lofi-chill-90bpm.mp3」のように付ける
 */
export async function listLibrary(): Promise<LibraryItem[]> {
  if (!GCS_BUCKET) return [];
  try {
    const items: LibraryItem[] = [];
    let pageToken: string | undefined;
    do {
      const res = await (await gcp()).request<{ items?: { name: string; metadata?: Record<string, string> }[]; nextPageToken?: string }>({
        url: `https://storage.googleapis.com/storage/v1/b/${GCS_BUCKET}/o?prefix=assets/&fields=items(name,metadata),nextPageToken${pageToken ? `&pageToken=${pageToken}` : ''}`,
      });
      for (const { name, metadata } of res.data.items ?? []) {
        if (name.endsWith('/')) continue;
        const folder = name.split('/')[1] ?? '';
        const kind = folder === 'broll' ? 'broll' : folder === 'bgm' ? 'bgm' : folder === 'images' ? 'image' : 'other';
        const fromName = (name.split('/').pop() ?? name).replace(/\.[^.]+$/, '').replace(/-[0-9a-f]{12,}$/, '').replace(/[-_]+/g, ' ');
        const meta = metadata ?? {};
        items.push({ url: `gs://${GCS_BUCKET}/${name}`, kind, label: meta.description || fromName, meta });
      }
      pageToken = res.data.nextPageToken;
    } while (pageToken && items.length < 500);
    return items;
  } catch (e) {
    console.warn(`素材ライブラリを読めませんでした: ${(e as Error).message}`);
    return [];
  }
}
