/**
 * ナレーション。ビートごとに音声を作って長さを測り、映像・字幕・テロップ・効果音（SE）・無音ブレイクの時刻を決める。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { SeType, toSpeech, toSsml, VideoScene } from '../../lib/shortVideo';
import { withRetry } from '../../lib/retry';
import { BEAT_GAP, ENABLE_SE, END_TAIL, FIXTURE, PARTS_DIR, PROJECT_ID, TTS_VOICE } from './config';
import { gcp } from './gcp';
import { ffmpeg, probe } from './ffmpeg';

/** 1動画あたりの SE の上限（うるさくならないよう意味が変わる瞬間だけに絞る） */
const MAX_SE_EVENTS = 6;

export interface SeEvent {
  time: number;
  se: SeType;
}

export interface NarrationBuild {
  spans: [number, number][];
  total: number;
  /** 反転直前などの無音ブレイク区間（この間は BGM も抜いて緊張感を作る） */
  silenceBreaks: [number, number][];
  /** ビート冒頭で鳴らす効果音のタイミング */
  seEvents: SeEvent[];
}

/** 1ビート分の読み上げ音声を作る（記号・単位は読みに直してから SSML で渡す。字幕は元の表記のまま） */
async function synthesizeLine(speech: string, outPath: string): Promise<void> {
  const res = await withRetry('Cloud TTS', async () =>
    (await gcp()).request<{ audioContent?: string }>({
      url: 'https://texttospeech.googleapis.com/v1/text:synthesize',
      method: 'POST',
      headers: { 'x-goog-user-project': PROJECT_ID },
      data: {
        input: { ssml: toSsml(speech) },
        voice: { languageCode: 'ja-JP', name: TTS_VOICE },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 1.15, sampleRateHertz: 44100 },
      },
    })
  );
  if (!res.data.audioContent) throw new Error('Text-to-Speech returned no audio');
  await fs.writeFile(outPath, Buffer.from(res.data.audioContent, 'base64'));
}

/**
 * ビートごとに音声を作り、ffprobe で長さを測って、区間・無音ブレイク・SE タイミングを決める。
 * pauseBefore があるビートの直前には無音ブレイクを挟み、前の映像を静止ホールドしたまま BGM を抜く。
 */
export async function buildNarration(
  scenes: Pick<VideoScene, 'line' | 'se' | 'pauseBefore'>[],
  outPath: string,
  cache: Map<string, string>,
  readings: [RegExp, string][] = []
): Promise<NarrationBuild> {
  const spans: [number, number][] = [];
  const silenceBreaks: [number, number][] = [];
  const seEvents: SeEvent[] = [];
  const padded: string[] = [];
  let t = 0;

  for (const [i, scene] of scenes.entries()) {
    // ビート直前の無音ブレイク（中盤の反転直前など）。最初のビートは 0.0 秒から即開始するため挟まない
    const pause = i > 0 && scene.pauseBefore && scene.pauseBefore >= 0.15 ? Math.min(0.4, scene.pauseBefore) : 0;
    if (pause > 0) {
      const pStart = Math.round(t * 1000) / 1000;
      const pEnd = Math.round((t + pause) * 1000) / 1000;
      silenceBreaks.push([pStart, pEnd]);
      // 直前のビートの映像区間を無音ブレイク分だけ伸ばし、反転フレームで切り替わるようにする
      if (spans.length > 0) spans[spans.length - 1][1] = pEnd;
      const silWav = path.join(PARTS_DIR, `silence_${i + 1}.wav`);
      await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', pause.toFixed(3), '-c:a', 'pcm_s16le', silWav]);
      padded.push(silWav);
      t = pEnd;
    }

    const speech = toSpeech(scene.line, readings);
    let raw = cache.get(speech);
    if (!raw) {
      raw = path.join(PARTS_DIR, `voice-${cache.size + 1}.mp3`);
      if (FIXTURE) {
        // 動作確認では、読み上げの長さの目安（1秒あたり約 5.5 文字）の無音を使う
        await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', Math.max(0.8, [...scene.line].length / 5.5).toFixed(2), '-c:a', 'libmp3lame', raw]);
      } else {
        await synthesizeLine(speech, raw);
      }
      cache.set(speech, raw);
    }

    const beatStart = Math.round(t * 1000) / 1000;
    if (ENABLE_SE && scene.se && seEvents.length < MAX_SE_EVENTS) {
      seEvents.push({ time: beatStart, se: scene.se });
    }
    const dur = (await probe(raw)).duration + (i === scenes.length - 1 ? END_TAIL : BEAT_GAP);
    const end = Math.round((t + dur) * 1000) / 1000;
    spans.push([beatStart, end]);
    const wav = path.join(PARTS_DIR, `voice_${i + 1}.wav`);
    await ffmpeg(['-i', raw, '-af', `apad=whole_dur=${(end - beatStart).toFixed(3)}`, '-ar', '44100', '-ac', '2', '-t', (end - beatStart).toFixed(3), wav]);
    padded.push(wav);
    t = end;
  }

  const list = path.join(PARTS_DIR, 'voices.txt');
  await fs.writeFile(list, padded.map((f) => `file '${f}'`).join('\n'));
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'pcm_s16le', outPath]);
  return { spans, total: t, silenceBreaks, seEvents };
}
