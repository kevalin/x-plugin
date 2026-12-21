export type LanguagePreference = 'auto' | 'zh' | 'en';
export type ResolvedLocale = 'zh' | 'en';

export interface Messages {
  // Inline timeline
  mutual: string;
  mutualTooltip: string;
  followsYou: string;
  following: string;
  viewsAria: (formatted: string) => string;
  velocityAria: (formatted: string) => string;
  viralAria: (score: number, breakout: string) => string;

  // Hovercard
  viralLabel: string;
  modeCuratedShort: string;
  modeAlgoShort: string;
  ratioBadge: string;
  tierBreakout: string;
  tierHot: string;
  tierNotable: string;
  tierBaseline: string;
  impressions: string;
  likesUnit: string;
  retweetsUnit: string;
  breakoutRatio: string;
  breakoutSub: string;
  weightedEng: string;
  repliesUnit: string;
  quotesUnit: string;
  bookmarkRate: string;
  bookmarksUnit: string;
  qualityPrefix: string;
  followersUnit: string;
  followingUnit: string;
  accountAgeYears: (years: number) => string;
  accountAgeUnderYear: string;
  accountAgeNA: string;

  // Author quality signals
  signalHighRatio: (ratio: string) => string;
  signalHealthyRatio: (ratio: string) => string;
  signalFollowHeavy: string;
  signalAudience: (count: string) => string;
  signalVeteran: (years: number) => string;
  signalNewAccount: string;

  // Popup
  popupTweetsIndexed: (count: string) => string;
  popupWaitingTimeline: string;
  popupActive: string;
  popupPaused: string;
  popupDisableTitle: string;
  popupEnableTitle: string;
  popupGithubTitle: string;
  popupGroupTimeline: string;
  popupGroupScoring: string;
  popupGroupSystem: string;
  popupViewsTitle: string;
  popupVelocityTitle: string;
  popupViralTitle: string;
  popupScoringModeLabel: string;
  popupModeCurated: string;
  popupModeAlgo: string;
  popupModeCuratedHint: string;
  popupModeAlgoHint: string;
  popupThresholdLabel: string;
  popupMutualTitle: string;
  popupHovercardTitle: string;
  popupObsidianHooksTitle: string;
  popupLanguageLabel: string;
  popupLangAuto: string;
  popupLangZh: string;
  popupLangEn: string;
  popupObsidianSection: string;
  popupCopyClipper: string;
  popupCopiedJson: string;
  popupCopyBase: string;
  popupCopiedBase: string;
}

const EN_MESSAGES: Messages = {
  mutual: 'Mutual',
  mutualTooltip: 'You follow each other',
  followsYou: 'Follows you',
  following: 'Following',
  viewsAria: (v) => `${v} views`,
  velocityAria: (v) => `${v} views per hour`,
  viralAria: (score, breakout) => `Viral score ${score}, breakout ${breakout}`,

  viralLabel: 'Viral',
  modeCuratedShort: 'Curated',
  modeAlgoShort: 'X Algo',
  ratioBadge: 'Ratio',
  tierBreakout: 'Breakout',
  tierHot: 'Hot Signal',
  tierNotable: 'Notable',
  tierBaseline: 'Baseline',
  impressions: 'Views',
  likesUnit: 'likes',
  retweetsUnit: 'reposts',
  breakoutRatio: 'Breakout',
  breakoutSub: 'Views vs follower base',
  weightedEng: 'Engagement',
  repliesUnit: 'replies',
  quotesUnit: 'quotes',
  bookmarkRate: 'Bookmark Rate',
  bookmarksUnit: 'bookmarks',
  qualityPrefix: 'Quality',
  followersUnit: 'Followers',
  followingUnit: 'Following',
  accountAgeYears: (y) => `${y}y account`,
  accountAgeUnderYear: '<1y account',
  accountAgeNA: 'Age n/a',

  signalHighRatio: (r) => `High ratio (${r})`,
  signalHealthyRatio: (r) => `Healthy ratio (${r})`,
  signalFollowHeavy: 'Follow-heavy',
  signalAudience: (c) => `${c} audience`,
  signalVeteran: (y) => `${y}y veteran`,
  signalNewAccount: 'New account (<6m)',

  popupTweetsIndexed: (c) => `${c} posts indexed`,
  popupWaitingTimeline: 'Open x.com to start',
  popupActive: 'Active',
  popupPaused: 'Paused',
  popupDisableTitle: 'Pause x-plugin',
  popupEnableTitle: 'Resume x-plugin',
  popupGithubTitle: 'View on GitHub',
  popupGroupTimeline: 'Timeline',
  popupGroupScoring: 'Viral Score',
  popupGroupSystem: 'Preferences',
  popupViewsTitle: 'View counts',
  popupVelocityTitle: 'Hourly velocity (/h)',
  popupViralTitle: 'Score badge',
  popupScoringModeLabel: 'Model',
  popupModeCurated: 'Curated',
  popupModeAlgo: 'X Algo',
  popupModeCuratedHint: 'Weights bookmarks & breakout; dampens rage-bait.',
  popupModeAlgoHint: 'Mirrors X Heavy Ranker (Reply×6 · Quote×5 · BM×4).',
  popupThresholdLabel: 'Threshold',
  popupMutualTitle: 'Mutual badge',
  popupHovercardTitle: 'Hover details',
  popupObsidianHooksTitle: 'Obsidian Clipper metadata',
  popupLanguageLabel: 'Language',
  popupLangAuto: 'Auto',
  popupLangZh: '中文',
  popupLangEn: 'EN',
  popupObsidianSection: 'Obsidian Templates',
  popupCopyClipper: 'Clipper JSON',
  popupCopiedJson: 'Copied',
  popupCopyBase: '.base View',
  popupCopiedBase: 'Copied',
};

const ZH_MESSAGES: Messages = {
  mutual: '互关',
  mutualTooltip: '你们互相关注',
  followsYou: '关注了你',
  following: '已关注',
  viewsAria: (v) => `${v} 次查看`,
  velocityAria: (v) => `每小时 ${v} 次查看`,
  viralAria: (score, breakout) => `火爆值 ${score}，破圈倍数 ${breakout}`,

  viralLabel: '火爆值',
  modeCuratedShort: '干货',
  modeAlgoShort: '推流',
  ratioBadge: '争议',
  tierBreakout: '破圈爆款',
  tierHot: '高潜热门',
  tierNotable: '值得关注',
  tierBaseline: '常规表现',
  impressions: '浏览量',
  likesUnit: '赞',
  retweetsUnit: '转发',
  breakoutRatio: '破圈倍数',
  breakoutSub: '相对作者粉丝基数',
  weightedEng: '加权互动率',
  repliesUnit: '回复',
  quotesUnit: '引用',
  bookmarkRate: '收藏率',
  bookmarksUnit: '次收藏',
  qualityPrefix: '账号质量',
  followersUnit: '粉丝',
  followingUnit: '关注',
  accountAgeYears: (y) => `${y}年老号`,
  accountAgeUnderYear: '注册不足1年',
  accountAgeNA: '注册时间未知',

  signalHighRatio: (r) => `高粉关比 (${r})`,
  signalHealthyRatio: (r) => `粉关比健康 (${r})`,
  signalFollowHeavy: '关注数偏多',
  signalAudience: (c) => `${c} 粉丝体量`,
  signalVeteran: (y) => `${y}年老账号`,
  signalNewAccount: '新注册账号 (<6月)',

  popupTweetsIndexed: (c) => `已索引 ${c} 条推文`,
  popupWaitingTimeline: '打开 x.com 即可生效',
  popupActive: '运行中',
  popupPaused: '已暂停',
  popupDisableTitle: '暂停 x-plugin',
  popupEnableTitle: '启用 x-plugin',
  popupGithubTitle: '打开 GitHub 仓库',
  popupGroupTimeline: '时间线显示',
  popupGroupScoring: '火爆值',
  popupGroupSystem: '偏好与剪藏',
  popupViewsTitle: '浏览量',
  popupVelocityTitle: '每小时增速 (/h)',
  popupViralTitle: '火爆值徽标',
  popupScoringModeLabel: '评分模型',
  popupModeCurated: '干货模式',
  popupModeAlgo: 'X 推流模式',
  popupModeCuratedHint: '侧重收藏率与破圈倍数，自动压低引战争议贴。',
  popupModeAlgoHint: '参考 X 推荐权重（回复×6 · 引用×5 · 收藏×4）与流速。',
  popupThresholdLabel: '展示阈值',
  popupMutualTitle: '互关标识',
  popupHovercardTitle: '悬停指标卡',
  popupObsidianHooksTitle: 'Obsidian 剪藏元数据',
  popupLanguageLabel: '语言',
  popupLangAuto: '自动',
  popupLangZh: '中文',
  popupLangEn: 'EN',
  popupObsidianSection: 'Obsidian 模板',
  popupCopyClipper: '复制 Clipper JSON',
  popupCopiedJson: '已复制',
  popupCopyBase: '复制 .base 视图',
  popupCopiedBase: '已复制',
};

export function resolveLocale(pref: LanguagePreference): ResolvedLocale {
  if (pref === 'zh' || pref === 'en') return pref;

  // Prefer X's own <html lang="..."> when running on x.com, otherwise navigator.language
  const pageLang =
    typeof document !== 'undefined' ? document.documentElement?.lang?.toLowerCase() : '';
  const navLang = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : '';
  const candidate = pageLang || navLang;

  return candidate.startsWith('zh') ? 'zh' : 'en';
}

export function getMessages(locale: ResolvedLocale): Messages {
  return locale === 'zh' ? ZH_MESSAGES : EN_MESSAGES;
}
