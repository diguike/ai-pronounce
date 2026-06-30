// 发音校验实验室：用户分辨不了哪个发音对，但能听出「这个听起来对/不对」。
// 这个脚本把每个词的「当前读法」和若干「候选改写拼写」都用 Google TTS 合成出来，
// 摆在同一张 HTML 表里并排试听，作者听完把最准的一项填进 data/terms.json 的 tts_text。
//
// 工作流：
//   1) 给可疑词（尤其 Google 读错的缩写/生造词）在 terms.json 里加 tts_candidates: ["kooda","koodah",...]
//   2) npm run audit          # 合成全部候选，生成 audio-audit.html
//   3) 浏览器打开 audio-audit.html 逐条试听，挑出听感最准的拼写
//   4) 把它填进该词的 tts_text，npm run fetch-audio 重抓，npm run audit 复听确认
//   5) 若任何 Google 拼写都读不对，再把 audio_source 改成 "edge" 兜底
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Term, TermsFile } from '../lib/types.ts';
import { ROOT, TERMS_PATH } from './lib/paths.ts';
import { fetchGoogleTTS } from './lib/google-tts.ts';
import { jitter, sleep } from './lib/queue.ts';

const AUDIT_DIR = join(ROOT, 'public', 'audit');

// 看起来像「应当整词读、但 Google 容易逐字母拼或读错」的缩写：全大写 2+ 字母
const ACRONYM_RE = /^[A-Z0-9]{2,}$/;

interface Candidate {
  text: string; // 喂给 Google 的文本
  file: string; // public/audit 下的相对文件名
  bytes: number;
  label: string; // 这一行的角色说明：原词 / 当前 tts_text / 候选
  isCurrent: boolean; // 是否为当前生效的读法
}

/** 收集一个词要试听的全部文本（去重，保持顺序：原词 → 当前 tts_text → 候选） */
function candidateTexts(term: Term): { text: string; role: string }[] {
  const out: { text: string; role: string }[] = [];
  const seen = new Set<string>();
  const push = (text: string | undefined, role: string) => {
    const t = text?.trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push({ text: t, role });
  };
  push(term.en, '原词 en');
  push(term.tts_text, '当前 tts_text');
  for (const c of term.tts_candidates ?? []) push(c, '候选');
  return out;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function main() {
  const data: TermsFile = JSON.parse(await readFile(TERMS_PATH, 'utf8'));
  await rm(AUDIT_DIR, { recursive: true, force: true });
  await mkdir(AUDIT_DIR, { recursive: true });

  const blocks: string[] = [];
  const flagged: string[] = [];
  let fetched = 0;

  for (const term of data.terms) {
    const effective = (term.tts_text ?? term.en).trim();
    const texts = candidateTexts(term);

    // 只有一个候选（就是原词、且没改写）的常规词不必反复试听，但仍提示可疑缩写
    if (texts.length === 1 && ACRONYM_RE.test(term.en) && !term.tts_text) {
      flagged.push(term.en);
    }

    const cands: Candidate[] = [];
    for (let i = 0; i < texts.length; i++) {
      const { text, role } = texts[i];
      const file = `${term.id}-c${i}.mp3`;
      try {
        const { buf, contentType } = await fetchGoogleTTS(text, term.tl);
        if (!contentType || !contentType.includes('audio')) throw new Error(`非音频响应：${contentType}`);
        await writeFile(join(AUDIT_DIR, file), buf);
        cands.push({ text, file, bytes: buf.length, label: role, isCurrent: text === effective });
        fetched++;
        await sleep(jitter());
      } catch (err) {
        cands.push({ text, file: '', bytes: 0, label: `${role}（抓取失败：${(err as Error).message}）`, isCurrent: text === effective });
      }
    }

    const engineNote =
      (term.audio_source ?? 'google') === 'edge'
        ? '<span class="badge edge">当前走 edge-tts 兜底</span>'
        : '';

    const rows = cands
      .map((c) => {
        const player = c.file
          ? `<audio controls preload="none" src="public/audit/${c.file}"></audio>`
          : '<span class="fail">—</span>';
        const cur = c.isCurrent ? '<span class="badge cur">★ 当前生效</span>' : '';
        return `<tr class="${c.isCurrent ? 'is-cur' : ''}">
        <td class="role">${esc(c.label)} ${cur}</td>
        <td class="text"><code>${esc(c.text)}</code></td>
        <td>${player}</td>
        <td class="bytes">${c.bytes ? c.bytes + 'B' : ''}</td>
      </tr>`;
      })
      .join('\n');

    blocks.push(`<section class="term">
      <h2>${esc(term.en)} <span class="hp">${esc(term.zh_homophone)}</span> ${engineNote}</h2>
      <p class="mean">${esc(term.zh_meaning)}</p>
      ${term.note ? `<p class="note">读法备注：${esc(term.note)}</p>` : ''}
      <table>
        <tr><th>角色</th><th>喂给 Google 的文本</th><th>试听</th><th>大小</th></tr>
        ${rows}
      </table>
    </section>`);
  }

  const flagBox = flagged.length
    ? `<div class="flag"><b>可能读错的缩写（全大写、未设 tts_text）：</b>${flagged
        .map(esc)
        .join('、')}。建议给它们加 <code>tts_candidates</code> 试听几种音近拼写。</div>`
    : '';

  const html = `<!doctype html><meta charset="utf-8"><title>发音校验实验室</title>
<style>
  body{font:15px/1.6 -apple-system,system-ui,"PingFang SC",sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#1a1a1a}
  h1{font-size:24px}
  .intro{color:#555;background:#f6f7f9;border:1px solid #e5e7eb;border-radius:10px;padding:14px 16px}
  .intro code{background:#eef0f3;padding:1px 5px;border-radius:4px}
  .flag{margin:16px 0;padding:12px 14px;background:#fff7ed;border:1px solid #fdba74;border-radius:10px}
  section.term{border-top:1px solid #eaecef;padding:18px 0}
  h2{font-size:19px;margin:0 0 4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  h2 .hp{font-family:-apple-system,system-ui;color:#2563eb;font-size:16px;margin-left:8px}
  .mean{margin:2px 0 6px;color:#333}
  .note{margin:2px 0 8px;color:#7a5;font-size:13px;border-left:3px solid #cde;padding-left:8px}
  table{border-collapse:collapse;width:100%}
  th,td{text-align:left;padding:6px 10px;border-bottom:1px solid #f0f1f3;vertical-align:middle}
  th{color:#888;font-weight:600;font-size:13px}
  tr.is-cur{background:#f0fdf4}
  td.text code{background:#f3f4f6;padding:2px 7px;border-radius:5px;font-size:14px}
  .bytes{color:#999;font-size:12px;white-space:nowrap}
  .badge{font-size:11px;padding:1px 7px;border-radius:999px;vertical-align:middle}
  .badge.cur{background:#16a34a;color:#fff}
  .badge.edge{background:#7c3aed;color:#fff;margin-left:6px}
  .fail,.role .fail{color:#dc2626}
</style>
<h1>发音校验实验室（${data.terms.length} 词 · 已合成 ${fetched} 段）</h1>
<div class="intro">
  你分辨不了「哪个是标准发音」没关系——只需要逐条听，挑出<b>听起来最顺、最像大家平时念的</b>那一行。
  全部用 <b>Google 翻译 TTS</b> 合成（和你的「以 Google 为准」一致）。
  选定后把那一行的文本填进 <code>data/terms.json</code> 对应词的 <code>tts_text</code>，再 <code>npm run fetch-audio</code> 重抓。
  想多试几种拼写，就给该词加 <code>tts_candidates: ["kooda","koodah"]</code> 后重跑 <code>npm run audit</code>。
</div>
${flagBox}
${blocks.join('\n')}
`;

  const out = join(ROOT, 'audio-audit.html');
  await writeFile(out, html);
  console.log(`已生成试听页：${out}`);
  console.log(`候选音频在 public/audit/（${fetched} 段）。用浏览器打开 audio-audit.html 逐条试听。`);
  if (flagged.length) console.log(`提示：${flagged.length} 个全大写缩写未设 tts_text，可能被 Google 读错：${flagged.join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
