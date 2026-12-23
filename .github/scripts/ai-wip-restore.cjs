/* eslint-disable @typescript-eslint/no-require-imports -- actions/github-script から require する CommonJS のファイル */
// issue-to-PR の「途中の作業」を復元する（agent-issue-to-pr.yml から actions/github-script で呼ぶ）。
// 前回の実行が時間切れ・エラーで止まったとき、差分（changes.patch）と AI の進み具合のメモ（progress.md）を
// 成果物 `ai-wip-issue-<番号>` に保存している。ここではその最新を取り出して作業ツリーに当て、続きから始められるようにする。
// AI を動かす前（作業ツリーがチェックアウト直後のまま）に実行すること。
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

module.exports = async ({ github, context, core, issueNumber }) => {
  const { owner, repo } = context.repo;
  const name = `ai-wip-issue-${issueNumber}`;
  const { data } = await github.rest.actions.listArtifactsForRepo({ owner, repo, name, per_page: 100 });
  const artifacts = data.artifacts
    .filter((a) => !a.expired)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  core.setOutput('artifact_ids', artifacts.map((a) => a.id).join(','));
  if (!artifacts.length) {
    core.info('保存された途中の作業はありません。最初から始めます。');
    core.setOutput('resumed', 'false');
    return;
  }

  const latest = artifacts[0];
  const dir = path.join(process.env.RUNNER_TEMP, 'ai-wip-restore');
  fs.mkdirSync(dir, { recursive: true });
  const zip = path.join(dir, 'wip.zip');
  const res = await github.rest.actions.downloadArtifact({ owner, repo, artifact_id: latest.id, archive_format: 'zip' });
  fs.writeFileSync(zip, Buffer.from(res.data));
  execFileSync('unzip', ['-o', '-q', zip, '-d', dir]);

  const read = (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '');
  const meta = (() => {
    try {
      return JSON.parse(read('meta.json') || '{}');
    } catch {
      return {};
    }
  })();
  const attempt = Number(meta.attempt ?? 1) + 1;
  const progress = read('progress.md').trim();
  const patch = path.join(dir, 'changes.patch');

  let applied = false;
  if (fs.existsSync(patch) && fs.statSync(patch).size > 0) {
    try {
      execFileSync('git', ['apply', '--binary', '--whitespace=nowarn', patch], { stdio: 'pipe' });
      applied = true;
    } catch (e) {
      core.warning(`前回の差分を当てられませんでした（main が先に進んだ可能性）。最初からやり直します: ${String(e.stderr ?? e.message).slice(0, 500)}`);
    }
  }

  // 進み具合のメモは作業ツリーに戻し、AI が引き続き更新できるようにする
  if (progress) fs.writeFileSync('.ai-progress.md', `${progress}\n`);

  core.info(`途中の作業を復元しました（成果物 ${latest.id}、${attempt} 回目、差分の適用: ${applied ? '成功' : 'なし／失敗'}）`);
  core.setOutput('resumed', 'true');
  core.setOutput('attempt', String(attempt));
  core.setOutput('patch_applied', applied ? 'true' : 'false');
  core.setOutput('has_progress', progress ? 'true' : 'false');
};
