/**
 * Steam 个人资料布局规格、裁切坐标公式与 2026-12 最新限制注册表
 * 坐标参考 sapic/sapic (MIT) 与 profilev2.css 实测值
 */

export type ShowcaseMode = 'featured' | 'artwork_dual';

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
  version: '2026-12-21.1',
  /** 2026-12 实测单文件硬上限 5 MiB */
  ARTWORK_MAX_BYTES: 5 * 1024 * 1024,
  /** 工程安全导出目标 4.85 MiB */
  ARTWORK_SAFE_BYTES: Math.floor(4.85 * 1024 * 1024),
  /** Steam 个人资料基准内容宽 */
  PROFILE_CONTENT_WIDTH: 976,
  PROFILE_LEFT_COL_WIDTH: 652,
  PROFILE_RIGHT_COL_WIDTH: 288,
  /** 双联展柜主图与侧图间距（2026 实测为 9px） */
  ARTWORK_DUAL_GAP: 9,
  /** 官方长图上传入口（2026-12 wg_hmac 后仍有效） */
  ARTWORK_UPLOAD_URL: 'https://steamcommunity.com/sharedfiles/edititem/767/3/',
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
