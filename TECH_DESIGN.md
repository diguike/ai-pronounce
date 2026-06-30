# AI 术语发音速查词典 — 技术设计

## 1. 整体架构与数据流

整套系统严格切成两段，中间用 git 仓库里的静态产物隔离：

- **构建期（build-time，作者机器或 CI）**：唯一会接触第三方 TTS 端点的环节。作者维护 `data/terms.json`（单一真相源），抓取脚本据此把每个术语的发音落成本地 mp3，连同 `data/audio.lock.json`（manifest）一起提交进仓库，再 `next build` 静态导出、`wrangler` 部署。
- **运行期（runtime，用户浏览器）**：只与 Cloudflare 边缘节点交互。前端拉一份 `terms.json`、纯前端建索引和过滤，点击播放按钮时直接播放 CDN 上的静态 mp3。运行期不存在任何后端、任何第三方调用。

构建期的数据流（可转 Mermaid 的文字描述）：作者编辑 `terms.json` → `npm run fetch-audio` 遍历每条术语，按 `hash(en + tl + client + audio_source + tts_text)` 算输入指纹，与 `audio.lock.json` 比对，指纹未变就跳过（增量），变了或文件缺失才抓 → 按 `audio_source` 分流，`"google"` 走 translate_tts 端点、`"tts-override"` 走本地 edge-tts → 抓回的字节先过校验（HTTP 200 / MIME / magic bytes / 文件大小 / 时长），通过才落地为 content-addressed 文件名 `public/audio/<slug>-<hash8>.mp3` 并回写 manifest → `npm run build` 把 `terms.json` 拷到 `public/data/`、SSG 出 `out/` → `wrangler pages deploy out/` 推到 Cloudflare Pages。

运行期的数据流：用户打开页面 → 边缘返回 HTML/JS → 前端 `fetch('/data/terms.json')` 建索引、渲染卡片 → 用户搜索/筛选走纯前端 `filter` → 点击播放按钮（用户手势）→ 单例 Audio 元素改 `src` 后 `play()` → 边缘 CDN 命中 mp3 → 出声。

```mermaid
sequenceDiagram
    autonumber
    participant A as 作者 (terms.json)
    participant F as fetch-audio 脚本
    participant L as audio.lock.json (manifest)
    participant G as Google translate_tts
    participant E as edge-tts (本地)
    participant R as public/audio/*.mp3
    participant CI as next build / wrangler
    participant CDN as Cloudflare Pages 边缘
    participant U as 用户浏览器

    A->>F: 编辑并运行 npm run fetch-audio
    F->>L: 读取指纹 hash(en+tl+client+source+tts_text)
    alt 指纹未变且文件存在
        L-->>F: 命中, 跳过 (增量)
    else 新增 / 变更 / 缺文件
        alt audio_source = google
            F->>G: GET translate_tts?tl=en&client=tw-ob&q=... (UA+Referer)
            G-->>F: audio/mpeg 字节流
        else audio_source = tts-override
            F->>E: edge-tts --text tts_text --voice en-US-*
            E-->>F: mp3 字节流
        end
        F->>F: 校验 状态/MIME/magic bytes/大小/时长
        F->>R: 落地 <slug>-<hash8>.mp3
        F->>L: 回写 inputHash/file/bytes/fetchedAt/source
    end
    A->>CI: npm run build (terms.json→public/data) + wrangler deploy
    CI->>CDN: 上传 out/ (HTML/JS + data + audio)
    U->>CDN: 打开页面 + fetch terms.json
    U->>U: 纯前端搜索/筛选
    U->>CDN: 点击播放 → GET /audio/<slug>-<hash8>.mp3
    CDN-->>U: mp3 (边缘缓存) → play()
```

整条链路没有运行期后端、没有运行期第三方依赖。端点哪天变更，影响面被限制在「暂时加不了新词」，已抓的音频照常服务，站点不会下线——这是本方案最关键的容错设计。

## 2. 目录结构

完整目录树见本节末。三个约定要点：

- `data/terms.json` 是源，含 `note`、`tts_text` 等构建期字段；构建时由 `prebuild` 钩子拷一份精简版到 `public/data/terms.json` 供运行期 `fetch`，源数据的注释字段不进前端 bundle。几百条 JSON 也就几十 KB。
- `data/audio.lock.json` 是脚本维护的 manifest，提交进仓库，承担增量判断和断点续传，CI 上不重抓。
- `public/audio/` 的 mp3 用 content-addressed 命名，文件本身提交进仓库（MVP 阶段，理由见第 6 节）。

```
ai-pronounce/
├── data/
│   ├── terms.json              # 单一真相源（人工维护，含 note/tts_text 等构建期字段）
│   ├── terms.schema.json       # JSON Schema，prebuild 校验用
│   └── audio.lock.json         # manifest：inputHash → 文件/字节/时间/source（脚本维护，提交进仓库）
├── scripts/
│   ├── fetch-audio.ts          # 抓取主脚本（增量 + 校验 + 断点续传 + 限速重试）
│   ├── validate-terms.ts       # terms.json 结构/唯一性/字段互斥断言（prebuild 第一步）
│   ├── verify-audio.ts         # 全量体检：manifest↔磁盘一致性、空音频、缺失引用检测
│   ├── audit-google-audio.ts   # 集中试听 google 词、快速标记待 override 的人工辅助工具
│   ├── copy-terms.ts           # 构建期把精简版 terms.json 拷到 public/data/
│   └── lib/
│       ├── google-tts.ts       # translate_tts 端点封装（UA/Referer/tl/client=tw-ob）
│       ├── edge-tts.ts         # edge-tts 子进程封装（tts-override 分支）
│       ├── validate.ts         # mp3 校验（状态/MIME/magic bytes/大小/时长）
│       ├── naming.ts           # slug + inputHash → content-addressed 文件名
│       └── queue.ts            # 串行队列 + 随机间隔 + 指数退避
├── public/
│   ├── audio/                  # 预抓 mp3，content-addressed 命名，提交进仓库
│   │   ├── cuda-ab12cd34.mp3
│   │   └── lora-7f3e9a01.mp3
│   └── data/
│       └── terms.json          # 构建期由源拷贝的运行期精简版
├── app/                        # Next.js App Router
│   ├── layout.tsx
│   ├── page.tsx                # 主页：列表 + 搜索 + 筛选（MVP 唯一页）
│   ├── term/
│   │   └── [slug]/
│   │       └── page.tsx        # V1+ 术语详情页（SEO，generateStaticParams 全量静态）
│   ├── opengraph-image.tsx     # 默认 OG 卡片
│   └── globals.css
├── components/
│   ├── TermCard.tsx
│   ├── SearchBar.tsx
│   ├── CategoryFilter.tsx
│   ├── PlayButton.tsx
│   ├── usePlayer.ts            # 单例 Audio 播放 hook（preload=none）
│   └── useSearch.ts            # 精确层 + fuse.js 模糊层
├── lib/
│   ├── types.ts                # Term 类型定义
│   └── analytics.ts            # 零结果搜索 beacon 上报
├── next.config.mjs             # output: 'export'
├── tsconfig.json
├── package.json                # prebuild=validate+verify+copy-terms; fetch-audio 脚本
├── wrangler.toml
├── .gitignore
└── README.md
```

## 3. 数据模型最终字段定义

`terms.json` 形如 `{ "version": 1, "terms": [ Term, ... ] }`。单个 Term 字段：

| 字段 | 必填 | 类型 | 含义与约束 |
|------|------|------|-----------|
| `id` | 是 | string | 稳定唯一 slug，`^[a-z0-9-]+$`；用于 URL anchor / React key / 文件名；不随 `en` 大小写变；重复则脚本报错终止 |
| `en` | 是 | string | 英文写法，保留原始大小写（展示用），如 `CUDA`、`vLLM` |
| `zh_meaning` | 是 | string | 一句话中文含义，目标是「够开口对话」，不做百科 |
| `zh_homophone` | 是 | string | 中文谐音，核心原创资产，作者亲自定，如 `酷搭` |
| `category` | 是 | enum | 单分类，枚举：`gpu / training / inference / model / agent / rag / infra / tooling / concept` |
| `audio` | 是(脚本回填) | string | mp3 路径 `/audio/<slug>-<hash8>.mp3`；人工不手改；构建前为空由 fetch 脚本填；CI 发现指向文件缺失则 build fail |
| `audio_source` | 否 | enum | `"google"`(默认) \| `"tts-override"` |
| `tts_text` | 条件必填 | string | 仅 `audio_source="tts-override"` 时必填且非空（如 `koo-dah`）；`"google"` 时必须为空/缺失，防止误以为 Google 会读改写文本 |
| `tl` | 否 | string | 抓取目标语言，默认 `"en"`；极少数词可覆盖 |
| `ipa` | 否 | string | 国际音标。注意生造词（Qwen/LoRA）本无标准 IPA，前端按存在与否渐进渲染，不留半空列 |
| `aliases` | 否 | string[] | 搜索别名 / 常见写法，喂给 fuse 索引 |
| `related` | 否 | string[] | 相关术语 `id`，前端做交叉链接 |
| `note` | 否 | string | 作者备注 / 争议读法说明（如「社区多读 koo-dah，Google 读 kuda」）；构建期可选择渲染为词条「读法备注」 |
| `part_of_speech` | 否 | string | 词性 |
| `tags` | 否 | string[] | 扩展标签位（如 `nvidia`），多维分类用它而非 `category` |

校验建议配 JSON Schema (`data/terms.schema.json`) + `scripts/validate-terms.ts` 断言：`id` 唯一性、`audio_source`/`tts_text` 的互斥约束、`category` 枚举合法性。校验作为 `prebuild` 第一步，不过直接退出。

## 4. 发音抓取脚本设计

### 4.1 Google translate_tts 主路径

```
GET https://translate.google.com/translate_tts
  ?ie=UTF-8
  &tl=en            # 术语是英文生造词，统一 en，拿到 Google 翻译里读此词的音
  &client=tw-ob     # 非官方客户端标识，免 tk 签名
  &q=<URL编码文本>  # 单段 ≤ 200 字符
```

请求头必须带：浏览器 UA（`Mozilla/5.0 ... Chrome/...`）+ `Referer: https://translate.google.com/`，否则易 403。

- **200 字符上限**：术语本身都很短，单请求足够。整句解释拼接才需要分段，MVP 不处理，脚本对超长直接报错提示拆词而非静默截断。
- **`tl=en`**：与「Google 翻译里这个英文词怎么读」的产品标准定义一致。

### 4.2 频控规避

- **并发 = 1**（上限 2），串行队列，禁止 `Promise.all` 批量打。
- 每次请求后 `sleep(1500 + random*2500)` ms 随机间隔（1.5–4s 抖动）。
- **重试**：指数退避 1s/4s/9s，最多 3 次；遇 429/403 直接拉长到 30s 再试并打警告，连续多次 429 则中止整轮、提示作者稍后再跑（疑似端点变更或临时封禁）。
- **断点续传 / 增量**：靠 `audio.lock.json` 指纹比对跳过已抓且未变的项；Ctrl-C 中断后下次接着抓未完成的。稳态下绝大多数是跳过，新增/override 才抓。

### 4.3 产物校验（防错误页 / 空音频）

任一不过则不落地、不写 manifest、记入 `failed[]`，脚本结束打印需人工处理清单：

1. HTTP 状态 = 200。
2. `Content-Type` 含 `audio/mpeg`（Google 出错时返回 `text/html`）。
3. 字节数 ≥ 1KB（小于视为空音频/截断）。
4. Magic bytes：开头是 `ID3`（`49 44 33`）或 MPEG 帧同步 `FF Fx`；否则丢弃。
5. 可选 `music-metadata`/`ffprobe` 读时长，< 0.2s 判失败。

### 4.4 命名与缓存

文件名 `slug(en) + '-' + inputHash.slice(0,8) + '.mp3'`，content-addressed。`tts_text` 一改指纹变、文件名变，天然 cache-busting，浏览器和 CDN 旧缓存自动失效，不需手动清。

### 4.5 edge-tts 覆盖分支（一等公民，不是边角料）

只有 `audio_source="tts-override"` 走这里，读 `tts_text`：

```
uvx edge-tts --text "koo-dah" --voice en-US-AriaNeural --write-media <out>.mp3
```

进入 override 的条件：Google 明显读错（尤以核心词 Qwen / LoRA / CUDA / nginx / kubectl 为重灾区）且作者有更可信社区读法。判定「Google 读没读错」无法自动化——必须作者逐条听一遍。这是内容工作量的真实大头（见第 7 节路线图与第 8 节风险），脚本只能保证「一旦标了 override 就稳定重生成」，标不标得靠人。建议 `scripts/audit-google-audio.ts` 提供一个本地小页面或 CLI，把全部 google 词的音频列出来供作者集中试听、快速标记待 override，把这条人工链路工具化。

### 4.6 配套校验脚本

`scripts/verify-audio.ts`：全量体检，扫 manifest 与磁盘一致性、检测空音频、检测 `terms.json` 引用但缺失的文件。纳入 `prebuild`，CI 上一旦不一致直接 fail，避免「页面更新了音频没传」的半成品上线。

## 5. 前端实现

### 5.1 播放

- **单例 Audio 元素**：`usePlayer` hook 内 `useRef`，点击只改 `src` 再 `play()`，不为每个词创建 Audio 实例。
- `preload="none"`：绝不预加载全部 mp3，点击时才拉（~10–20KB，首播一次往返几乎无感）。可对 hover/focus 的词做 `<link rel="prefetch">` 级轻预热。
- **移动端 autoplay 限制**：iOS Safari / Android 要求播放由用户手势触发。播放都发生在 onClick 同步调用栈里，属手势，无需解锁 hack。**MVP 不做自动连播**——「页面加载自动读」「列表自动连播」会被拦，是把体验建在沙子上。连续播放作为 V1+ 可选项时，必须在 `audioEl.onended` 回调里直接 `play()` 同一个已激活的 Audio 元素，且首条由用户点击解锁，中间不 await 长 Promise 打断手势链。
- **可达性**：播放按钮用真正的 `<button>`（原生支持 Enter/Space）；列表项可 Tab 遍历，`:focus-visible` 样式清晰；播放态给 `aria-pressed`，按钮带 `aria-label="播放 CUDA 发音"`。

### 5.2 搜索与分类

- 数据量几百到上千条，纯前端，无后端。
- **两层匹配**：先做廉价精确层——输入归一化（小写、去空格、去连字符）后 `includes` 命中直接返回；命中不足再交给 **fuse.js**（gzip ~5KB）模糊兜底。索引字段 `en / zh_meaning / zh_homophone / aliases`，`threshold ≈ 0.3`。工程师会用拼音/谐音/部分英文乱搜，模糊匹配明显改善体验。
- 分类用 chip 多选，纯 `filter`。搜索框 150ms 防抖即可。

### 5.3 零结果埋点（MVP 唯一必埋的数据点）

用户搜了但词库没有的词，是最精准、最低成本的扩词数据源。静态站用 Cloudflare Web Analytics 自定义事件或一个极简 beacon（`navigator.sendBeacon` 打到 Cloudflare Pages Function / 第三方 analytics）上报 `search_no_result: <query>`。这是验证「搜索成功率」北极星指标的前提。

### 5.4 页面形态

MVP 为单页（列表 + 搜索 + 筛选），无路由、无详情页。V1 起每术语加静态详情页 `/term/[slug]`（SEO 主战场，见路线图），由 `terms.json` 在构建期 `generateStaticParams` 出全量静态页。

## 6. 音频托管选择：仓库 vs R2

**MVP 直接打进仓库 `public/audio/`，用 Cloudflare Pages 静态托管。**

算账：几百条 × 每条 ~10–20KB ≈ 几 MB。Cloudflare Pages 限制单文件 25MB、单次部署 ≤ 20000 文件，离上限很远。打进仓库的收益：部署原子（代码和音频同一次 deploy，不会出现页面已更新音频没传的中间态）、边缘自动缓存、零额外配置、`git clone` 即得全量。

**切到 R2 的临界点（任一触发再迁）：**

- 文件总数逼近 Pages 20000 上限（如每词配多音色/多变体，词条上千）。
- 音频总体积让 git 仓库臃肿（经验阈值 ~100MB 以上）。
- 想让音频与站点解耦独立更新，或多个站点（书、文章、widget）共用同一份音频。

迁移成本极低：mp3 传 R2 + 绑自定义域，前端把 `audioBase` 从 `/audio/` 换成 R2 域名即可，content-addressed 命名不冲突。**MVP 不要提前上 R2**，纯属增加复杂度。

## 7. 迭代路线图

### MVP（1 周内，验证「发音路线」是否成立）

范围：单页应用（搜索 + 分类筛选的卡片列表，无路由）；50–80 个高频易错词（Vibe Coding / CUDA / LoRA / Qwen / Kubernetes / RAG / Diffusion / vLLM / Triton / nginx / kubectl / Daemon / Cache 这类「看着就不敢读」的）；`terms.json` + 抓取脚本跑通 google 分支 + 校验 + 增量；卡片含英文 / 谐音 / 含义 / 播放按钮；零结果埋点；部署到 Cloudflare Pages。

退出标准：① 词音频 100% 抓到且能播（缺音零容忍，缺的进 override 补）；② 移动端 Safari/Chrome 点击即响，无需二次交互解锁（关键技术验证点）；③ 作者 + 3–5 个工程师朋友确认「发音准、想查的词基本都在」。

**前置低成本证伪（强烈建议，先于工程）**：先把 30–50 个手挑词做成一篇纯文字「en + 谐音 + 含义」清单（公众号/飞书文档，零音频、零脚本），发出去看谐音表本身会不会被转。纯文字表都没人转，音频救不了它。这步把「真实需求是发音还是黑话清单」隔离开，避免为不存在的需求过度建造流水线。

### V1（上线后 2–4 周，做成可被搜到、值得收藏的工具）

每术语静态详情页 `/term/[slug]`（SEO 主战场，title 写成「Kubernetes 怎么读？中文谐音 + 发音」这类真实长尾搜索词，加 JSON-LD `DefinedTerm`）；词量提到 200–300；分类体系定型（6–8 个一级类）；搜索覆盖 en / zh / 拼音三种输入；谐音开关；localStorage 收藏与「读错清单」（不做账号）；社交分享 OG 卡片（「这 N 个词你读对了吗」一图流）；edge-tts override 工作流跑顺。

### V2（1–3 个月，做成内容资产 + 引流位）

按价值排序、不必全做：每词挂 YouGlish 深链补真人语境；按主题成组的学习路径页（「LLM 训练必懂 30 词」做成公众号落地页）；嵌入式发音 widget（iframe/script，让书和文章复用同一套发音能力，形成复利）；GitHub Issue 模板驱动的轻量纠错；与作者书籍双向链接。退出标准：词库 400+，至少 3 篇主题页带稳定自然流量，widget 在自家书/站点先用起来。

### 远期（按数据决定，不预先承诺）

多音/口音切换（US/UK，或「Google 读法 vs 社区读法」对照）；PWA 离线词典；新词 RSS 订阅；众包审核工作台（仅当纠错量大到人工扛不住）。

**贯穿全程的内容运营纪律**：词库增长用「候选池 → 作者审核 → 发布」三级漏斗，只有审核是人工瓶颈（单词 2–3 分钟）；新词来源靠定期扫 HN/arXiv/GitHub Trending 产候选，作者只做收/不收二选一；谐音必须作者亲定，不众包、不 AI 实时生成；按每 1–2 周一批 10–20 词的节奏，把更新本身变成公众号内容。

## 8. 关键风险与缓解

**R1 translate_tts 是逆向端点，可能变更/封禁。** 真正会咬人的是端点格式变更，不是 IP ban（量太小）。缓解：① 只在构建期调用，运行期完全不依赖，端点挂掉只是「暂时加不了新词」，站点照常；② manifest 锁定，重复 build 不反复打 Google；③ 全量 edge-tts 兜底链路随时可用，极端情况把所有词临时切 edge-tts 重生成即可保站点完整（音色变但不影响可用）；④ 脚本失败汇总，端点一变立刻可见。

**R2 合规。** Google ToS 禁止自动化访问 Translate，这是真实违约。对免费小工具被起诉概率近乎零，但有两个真实代价：无法干净商业化/融资、不能声称授权；把生成音频落地再分发比热链更灰。缓解：定位为个人/教育性轻工具，增量 + 限速本身低调，不批量倒卖、不高频抓。

> 关于「站点明示发音以 Google 翻译为准」这条 banner：产品标准定为与 Google 一致是硬约束，不动摇。但这句**公开声明**有内在张力——它同时自证在抓 Google（ToS）、又把正确性外包给一个会读错核心词（Qwen/LoRA/CUDA）的工具，内行听到读错会判定「不靠谱」。工程上的务实建议：标准内部坚持 Google，但对外文案弱化「以 Google 为准」的自证味，改为面向用户的表述（如「发音为机器合成，争议词附社区读法备注」），并把 override 当一等公民工作流，对核心词逐条人工听校。这样既不撤掉标准，也不公开自证违约+自废权威。最终文案由作者拍板。

**R3 「以 Google 为准」但 Google 读错——全案最深的内伤。** 一定高频发生且恰在核心词上。这无法自动化，必须真人逐条听、判定是否 override。这是穿工程外衣的内容产品：工程是一个周末，逐条听校 + 写含义 + 造谐音才是真正成本（每词 3–8 分钟，300 词 = 15–40 小时，且永不完工）。缓解：把 override 做成正式工作流（`audit-google-audio.ts` 工具化集中试听标记），不要当边角料；用三级漏斗 + 作者守门控质量；接受「价值随新词衰减、签的是永久策展合同」这个事实，把目标诚实定为引流/品牌轻产品，用「搜索成功率 × 单次播放词数」而非 DAU 衡量。

**R4 未来迁 Google Cloud TTS 官方 API。** 改造量极小：`scripts/lib/` 新增 `gcloud-tts.ts`，`audio_source` 加 `"gcloud"` 分支，fetch 主流程加一路分流，前端/数据模型/播放/部署一律不动。成本几乎可忽略（几千字符总量首次全量 < 1 美分，有免费额度）。唯一拦路的不是成本而是官方 API 读不准生造词——所以迁不迁是音质/合规权衡，不是成本权衡。content-addressed + 构建期流水线让这个切换随时可做。

**R5 移动端 autoplay。** 已在 5.1 处理：MVP 只做「一次点击 = 一次 play()」，不做自动连播。这条不验证，后续连播等体验全建在沙子上。

**R6 伪需求 / 留存趋零。** 发音是一次性需求，学会就不回来。缓解：用第 7 节的低成本证伪先验真实需求；诚实把产品定位为「AI 黑话速查词典（带发音）」而非「发音工具」（当纯发音工具第一天输给 Google 翻译），护城河是谐音 + 含义 + 真实读法的策展，音频是 feature 不是 product；复访理由靠持续上新词 + 「本周新黑话」内容化。
