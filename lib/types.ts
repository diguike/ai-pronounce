// 术语分类。一级分类保持小而稳定，多维标签走 Term.tags
export const CATEGORIES = [
  'gpu', // 算力 / 硬件
  'training', // 训练与微调
  'inference', // 推理与部署
  'model', // 模型与厂商名
  'agent', // Agent 与应用层
  'rag', // 检索增强
  'infra', // 基础设施 / 运维
  'tooling', // 工具链
  'concept', // 通用工程概念 / 黑话
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  gpu: '算力硬件',
  training: '训练微调',
  inference: '推理部署',
  model: '模型厂商',
  agent: 'Agent 应用',
  rag: '检索增强',
  infra: '基础设施',
  tooling: '工具链',
  concept: '工程概念',
};

// 发音引擎：google = Google 翻译 TTS（默认、首选）；edge = 微软 edge-tts（兜底）。
// 两个引擎都接受可选的 tts_text 改写文本，见下。
export type AudioSource = 'google' | 'edge';

// 参考链接类型，决定前端图标与文案。优先级 github > official > wikipedia。
export type RefType = 'github' | 'official' | 'wikipedia';

export interface Term {
  /** 稳定唯一 slug，^[a-z0-9-]+$，用作 anchor / key / 文件名 */
  id: string;
  /** 英文写法，保留原始大小写（展示用） */
  en: string;
  /** 一句话中文含义，目标「够开口对话」，不做百科 */
  zh_meaning: string;
  /** 中文谐音，核心原创资产，作者亲定 */
  zh_homophone: string;
  /** 单分类 */
  category: Category;
  /** mp3 路径 /audio/<id>-<hash8>.mp3，由 fetch-audio 脚本回填，人工不手改 */
  audio?: string;
  /** 发音引擎，缺省按 google 处理 */
  audio_source?: AudioSource;
  /**
   * 喂给 TTS 的改写文本，独立于引擎。缺省读 en 原词。
   * Google 把缩写/生造词读错时（如 CUDA），用音近拼写纠正且仍走 Google，如 "kooda"。
   * 仅当任何 Google 拼写都读不对时才把 audio_source 切到 edge。
   */
  tts_text?: string;
  /**
   * 候选改写拼写表，仅供 `npm run audit` 试听实验室逐一合成对比，
   * 作者听完把听感最准的一项提升为 tts_text。构建期专用，不进运行期数据。
   */
  tts_candidates?: string[];
  /** 抓取目标语言，默认 en */
  tl?: string;
  /** 国际音标，生造词常无标准 IPA，前端按存在与否渐进渲染 */
  ipa?: string;
  /** 搜索别名 / 常见写法，喂给 fuse 索引 */
  aliases?: string[];
  /** 相关术语 id，前端做交叉链接（V1） */
  related?: string[];
  /** 作者备注 / 争议读法说明 */
  note?: string;
  /** 参考链接 URL（GitHub 优先 > 官网 > 维基百科兜底），前端渲染为「了解」跳转 */
  ref_url?: string;
  /** 参考链接类型，决定图标与文案 */
  ref_type?: RefType;
  /** 词性 */
  part_of_speech?: string;
  /** 扩展标签位（如 nvidia），多维分类用它而非 category */
  tags?: string[];
}

export interface TermsFile {
  version: number;
  terms: Term[];
}
