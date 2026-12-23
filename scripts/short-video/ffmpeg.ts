import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function ffmpeg(args: string[]): Promise<void> {
  await execFileAsync('ffmpeg', ['-y', '-v', 'error', ...args], { maxBuffer: 64 * 1024 * 1024 });
}

export async function probe(file: string): Promise<{ duration: number; isImage: boolean; hasVideo: boolean; hasAudio: boolean }> {
  const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=format_name,duration:stream=codec_type', '-of', 'json', file]);
  const j = JSON.parse(stdout) as { format?: { format_name?: string; duration?: string }; streams?: { codec_type: string }[] };
  const format = j.format?.format_name ?? '';
  const types = (j.streams ?? []).map((s) => s.codec_type);
  return {
    duration: Number.parseFloat(j.format?.duration ?? '0') || 0,
    isImage: /(_pipe|image2)$/.test(format),
    hasVideo: types.includes('video'),
    hasAudio: types.includes('audio'),
  };
}
