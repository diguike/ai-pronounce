# AI 发音速查（AI 黑话怎么读）

**在线使用 → [inferloop.dev/pronounce](https://inferloop.dev/pronounce)**

一个面向中文工程师的发音速查词典：CUDA、Qwen、nginx、Kubernetes、Claude 这些**看得懂、写得出、却念不准、不敢念**的技术黑话，点击即听标准读法，配中文谐音、一句话含义、常见误读说明与参考链接。

不是「教你音标」的发音工具，而是一本**带发音的 AI 黑话词典**——价值在谐音、含义和争议读法的策展上，音频只是其中一项。

## 收录什么

当前收录 **315 个术语**，覆盖：

| 分类 | 举例 |
|------|------|
| 模型与架构 | Transformer、Qwen、GPT-6 Astra、GPT-5.6 Sol / Terra / Luna、Claude Fable 5.1、Kimi、MiniMax、Nano Banana |
| 训练与推理 | LoRA、RLHF、Quantization、vLLM、TensorRT、ONNX |
| Agent 与 RAG | MCP、LangChain、Faiss、Milvus、WorkBuddy、Cowork、Manus、OpenClaw |
| 基础设施 | Kubernetes、kubectl、nginx、etcd、Ceph、Linux、Ubuntu |
| AI 编程工具 | Claude Code、Cursor、Copilot、CodeBuddy、TRAE、Aider、Replit、Kiro |
| 高频易错词 | suite、queue、height、tuple、Django、GNU、Deno、SciPy |

每个词条都标注「正确读法 + 中国工程师常见的误读」，两派读法并存的词（GIF、SQL、tuple）会如实标注争议，不武断站队。

## 工作原理

构建期抓发音、运行期只播本地缓存，用户端无任何第三方请求：

1. 维护 `data/terms.json`（单一真相源）。
2. `npm run fetch-audio` 逐词抓发音（默认 Google 翻译 TTS；读的文本是 `tts_text` 改写 ?? `en` 原词），落地到 `public/audio/`，写 `data/audio.lock.json` 增量锁。
3. `npm run build` 静态导出到 `out/`，`npm run deploy` 推到 Cloudflare Pages。

设计与技术细节见 [PRD.md](./PRD.md) 与 [TECH_DESIGN.md](./TECH_DESIGN.md)。

## 本地开发

```bash
npm install
npm run fetch-audio     # 抓发音（增量，已抓的会跳过）
npm run audit           # 发音校验实验室：把候选拼写都用 Google 合成，生成 audio-audit.html 并排试听
npm run dev             # 本地预览
```

## 怎么加一个新词

1. 在 `data/terms.json` 追加词条（字段定义见下方数据模型；`id`/`en`/`zh_meaning`/`zh_homophone`/`category` 必填）。
2. `npm run fetch-audio` 抓取该词发音。
3. 提交**三件套**：`data/terms.json` + `data/audio.lock.json` + 新增的 `public/audio/*.mp3`，少任何一个都会导致构建失败或播放 404。

`npm run build` 内置门禁（schema 校验 + 音频完整性检查），不合规会直接 fail，不用担心提交坏数据。

## 怎么纠正读错的发音

发音以 **Google 翻译 TTS 为准**，但 Google 会把一些缩写、生造词读错（如 CUDA 读成英文拼读的 KYOO-da，而非「库达」KOO-dah）。校验/纠正流程：

1. 给可疑词在 `data/terms.json` 里加 `"tts_candidates": ["kooda", "koodah", ...]`（几种音近拼写）。
2. `npm run audit` 把每个候选都用 Google 合成，生成 `audio-audit.html`，浏览器打开逐条并排试听。
3. 把听感最准的拼写填进该词的 `"tts_text"`（**仍走 Google**），再 `npm run fetch-audio` 重抓。
4. 只有当任何 Google 拼写都读不对时，才把 `"audio_source"` 改成 `"edge"`，用微软 edge-tts 兜底（需本机有 `uvx`）。

`tts_text` 和引擎相互独立：Google + `tts_text` 是首选纠错路径，edge 是最后兜底。

## 部署

```bash
npm run deploy          # = build + wrangler pages deploy out/
```

站点以 [InferLoop](https://inferloop.dev) 子页面形式发布在 [inferloop.dev/pronounce](https://inferloop.dev/pronounce)，本仓库是其数据与实现的开源真相源。

## 数据模型

每个术语的字段定义见 `lib/types.ts` 与 `data/terms.schema.json`，核心字段：

- `id` / `en` / `zh_meaning` / `zh_homophone` / `category`：必填
- `audio`：由 `fetch-audio` 回填，人工不手改
- `audio_source`：发音引擎，`google`（默认/首选）或 `edge`（兜底）
- `tts_text`：喂给 TTS 的改写文本，独立于引擎，缺省读 `en`
- `tts_candidates`：候选改写表，仅供 `npm run audit` 试听对比，不进运行期数据
- `tags`：多维标签，前端可点击搜索
- `note`：争议读法与常见误读说明，前端渲染为「读法备注」
- `ref_url` + `ref_type`：参考链接，按 GitHub > 官网 > 维基百科 优先级取一条，前端渲染为跳转

每个词条还会自动生成一个「Google 翻译验证」链接（由 `en` 拼出 translate.google.com 的预填 URL），读者点开即可自行核对发音，无需存储。

## 纠错与补词

发现读音不准或想补词，欢迎提 Issue。谐音由作者亲定，含义可参考社区建议。
