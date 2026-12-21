/**
 * Steam 个人资料布局规格、裁切坐标公式与 2026-12 最新限制注册表
 * 坐标参考 sapic/sapic (MIT)、Steam.Design 与 2026-12 profilev2.css 实测值
 */

export type ShowcaseMode =
  | 'featured'
  | 'artwork_dual'
  | 'workshop_5'
  | 'screenshot_4'
  | 'guide_4';

export type SteamThemeId =
  | 'original'
  | 'DefaultTheme'
  | 'SummerTheme'
  | 'MidnightTheme'
  | 'SteelTheme'
  | 'CosmicTheme'
  | 'DarkModeTheme'
  | 'GameProfile_Transparent';

export interface SteamThemeSpec {
  id: SteamThemeId;
  label: string;
  description: string;
  bodyClass: string;
  isTransparent: boolean;
  swatch: string;
}

export const STEAM_THEMES: SteamThemeSpec[] = [
  {
    id: 'original',
    label: '保持原主题',
    description: '沿用导入主页原有的 Steam 配色主题',
    bodyClass: '',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#334155,#0f172a)',
  },
  {
    id: 'DefaultTheme',
    label: '默认主题',
    description: 'Steam 官方经典深蓝灰卡片',
    bodyClass: 'DefaultTheme',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#2a475e,#1b2838)',
  },
  {
    id: 'SummerTheme',
    label: '夏日',
    description: '暖阳金橙渐变配色主题',
    bodyClass: 'SummerTheme',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#f59e0b,#78350f)',
  },
  {
    id: 'MidnightTheme',
    label: '午夜',
    description: '深邃幽蓝夜景卡片配色',
    bodyClass: 'MidnightTheme',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#1e3a8a,#090d1f)',
  },
  {
    id: 'SteelTheme',
    label: '钢铁',
    description: '冷灰金属质感官方配色',
    bodyClass: 'SteelTheme',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#64748b,#1e293b)',
  },
  {
    id: 'CosmicTheme',
    label: '宇宙',
    description: '星云深紫梦幻官方配色',
    bodyClass: 'CosmicTheme',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#7c3aed,#1e1b4b)',
  },
  {
    id: 'DarkModeTheme',
    label: '深色模式',
    description: '极简纯黑高对比卡片配色',
    bodyClass: 'DarkModeTheme',
    isTransparent: false,
    swatch: 'linear-gradient(135deg,#27272a,#09090b)',
  },
  {
    id: 'GameProfile_Transparent',
    label: '透明毛玻璃（点数商店）',
    description: '模拟 Dying Light 2 等 Special Profile 全透明骨架效果',
    bodyClass: 'GameProfileTheme GameProfile_534380_54_Theme',
    isTransparent: true,
    swatch: 'linear-gradient(135deg,rgba(129,140,248,0.6),rgba(16,185,129,0.5))',
  },
];

export interface ShowcaseSliceSpec {
  id: string;
  label: string;
  /** 相对于背景中心线 (floor(bgWidth / 2)) 的 X 偏移 */
  offsetXFromCenter: number;
  /** 默认 1920 基准下的 Y 起点（首排展柜） */
  defaultY: number;
  width: number;
  defaultHeight: number;
  maxBytes: number;
  safeTargetBytes: number;
}

export const STEAM_LIMITS = {
  version: '2026-12-22.1',
  /** 2026-12 实测艺术作品 / 创意工坊单文件硬上限 5 MiB */
  ARTWORK_MAX_BYTES: 5 * 1024 * 1024,
  /** 工程安全导出目标 4.72 MiB */
  ARTWORK_SAFE_BYTES: 4_950_000,
  /** Steam 指南封面单文件硬上限 2 MiB */
  GUIDE_MAX_BYTES: 2 * 1024 * 1024,
  GUIDE_SAFE_BYTES: 1_980_000,
  /** 头像源素材官方规格 184×184 */
  AVATAR_SIZE: 184,
  AVATAR_CROP_SIZE: 164,
  AVATAR_OFFSET_X_FROM_CENTER: -462,
  AVATAR_DEFAULT_Y: 36,
  /** Steam 个人资料基准内容宽 */
  PROFILE_CONTENT_WIDTH: 976,
  PROFILE_LEFT_COL_WIDTH: 652,
  PROFILE_RIGHT_COL_WIDTH: 288,
  /** 双联展柜主图与侧图间距（2026 实测为 9px） */
  ARTWORK_DUAL_GAP: 9,
  /** 创意工坊 5 连图每格宽 150px，间隙 4px，总画布 766px */
  WORKSHOP_SLICE_WIDTH: 150,
  WORKSHOP_GAP: 4,
  WORKSHOP_CANVAS_WIDTH: 766,
  /** 指南 4 连图每格宽 150px，间隙 4px，总画布 612px */
  GUIDE_SLICE_WIDTH: 150,
  GUIDE_GAP: 4,
  GUIDE_CANVAS_WIDTH: 612,
  /** 官方上传与编辑入口 */
  ARTWORK_UPLOAD_URL: 'https://steamcommunity.com/sharedfiles/edititem/767/3/',
  GUIDE_UPLOAD_URL: 'https://steamcommunity.com/sharedfiles/editguide/?appid=753',
  AVATAR_EDIT_URL: 'https://steamcommunity.com/my/edit/avatar',
  BACKGROUND_EDIT_URL: 'https://steamcommunity.com/my/edit/background',
  MINIPROFILE_EDIT_URL: 'https://steamcommunity.com/my/edit/miniprofile',
  THEME_EDIT_URL: 'https://steamcommunity.com/my/edit/theme',
  SHOWCASE_EDIT_URL: 'https://steamcommunity.com/my/edit/showcases',
  INFO_EDIT_URL: 'https://steamcommunity.com/my/edit/info',
} as const;

export const SHOWCASE_SPECS: Record<ShowcaseMode, ShowcaseSliceSpec[]> = {
  featured: [
    {
      id: 'featured_main',
      label: '精选艺术作品主图 (630px)',
      offsetXFromCenter: -465,
      defaultY: 256,
      width: 630,
      defaultHeight: 820,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
  ],
  artwork_dual: [
    {
      id: 'artwork_left',
      label: '艺术作品主图 (506px)',
      offsetXFromCenter: -465,
      defaultY: 256,
      width: 506,
      defaultHeight: 820,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
    {
      id: 'artwork_right',
      label: '艺术作品右侧长条 (100px)',
      offsetXFromCenter: 50,
      defaultY: 256,
      width: 100,
      defaultHeight: 820,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
  ],
  workshop_5: Array.from({ length: 5 }, (_, i) => ({
    id: `workshop_${i + 1}`,
    label: `创意工坊切片 #${i + 1} (150px)`,
    offsetXFromCenter: -465 + i * 127,
    defaultY: 256,
    width: 150,
    defaultHeight: 360,
    maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
    safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
  })),
  screenshot_4: [
    {
      id: 'screenshot_main',
      label: '截图主图 (506px)',
      offsetXFromCenter: -465,
      defaultY: 256,
      width: 506,
      defaultHeight: 480,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
    {
      id: 'screenshot_side_1',
      label: '截图右侧 #1 (100px)',
      offsetXFromCenter: 50,
      defaultY: 256,
      width: 100,
      defaultHeight: 154,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
    {
      id: 'screenshot_side_2',
      label: '截图右侧 #2 (100px)',
      offsetXFromCenter: 50,
      defaultY: 419,
      width: 100,
      defaultHeight: 154,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
    {
      id: 'screenshot_side_3',
      label: '截图右侧 #3 (100px)',
      offsetXFromCenter: 50,
      defaultY: 582,
      width: 100,
      defaultHeight: 154,
      maxBytes: STEAM_LIMITS.ARTWORK_MAX_BYTES,
      safeTargetBytes: STEAM_LIMITS.ARTWORK_SAFE_BYTES,
    },
  ],
  guide_4: Array.from({ length: 4 }, (_, i) => ({
    id: `guide_${i + 1}`,
    label: `指南封面切片 #${i + 1} (150px, ≤2MiB)`,
    offsetXFromCenter: -465 + i * 154,
    defaultY: 256,
    width: 150,
    defaultHeight: 300,
    maxBytes: STEAM_LIMITS.GUIDE_MAX_BYTES,
    safeTargetBytes: STEAM_LIMITS.GUIDE_SAFE_BYTES,
  })),
};

export function computeCropRect(
  slice: ShowcaseSliceSpec,
  bgWidth: number,
  height: number,
  offsetYDelta = 0,
  offsetXDelta = 0
) {
  const halfW = Math.floor(bgWidth / 2);
  return {
    x: Math.max(0, halfW + slice.offsetXFromCenter + offsetXDelta),
    y: Math.max(0, slice.defaultY + offsetYDelta),
    width: slice.width,
    height,
  };
}

export interface ProfileSnapshot {
  steam_id: string;
  persona_name: string;
  real_name?: string;
  location?: string;
  avatar_url: string;
  avatar_frame_url?: string;
  level: number;
  summary_raw: string;
  background_url: string;
  background_video_url?: string;
  is_transparent_theme: boolean;
  theme_name: string;
  source: 'steam_public' | 'extension_dom' | 'demo_preset';
}
