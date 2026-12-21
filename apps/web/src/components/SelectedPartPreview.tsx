import React, { useEffect, useState } from 'react';
import { ExternalLink, ShoppingBag, Store, Maximize2, X, Layers, Sparkles } from 'lucide-react';
import { STEAM_THEMES, type ShowcaseMode, type SteamThemeId } from '@steam-diy/steam-specs';
import type { DetectedSteamPart, ShowcaseSlotConfig } from './ElementInspector';

export interface PreviewAssetItem {
  url: string;
  width?: number;
  height?: number;
  role: 'primary' | 'side' | 'workshop' | 'guide' | 'icon' | 'avatar' | 'frame' | 'background' | 'video';
  label?: string;
}

interface ResolvedAppInfo {
  appid: string;
  game_name: string | null;
}

interface SelectedPartPreviewProps {
  part: DetectedSteamPart;
  resolvedApp?: ResolvedAppInfo;
  // 展柜 DIY 实时预览数据
  showcaseConfig?: ShowcaseSlotConfig;
  // 头像 & 头像框实时合成预览
  baseAvatarUrl: string;
  baseAvatarFrameUrl: string;
  avatarOverrideUrl: string | null;
  avatarMatchBg: boolean;
  avatarScale: number;
  avatarOffsetX: number;
  avatarOffsetY: number;
  avatarFrameOverrideUrl: string | null;
  avatarFramePreset: string;
  // 背景实时预览
  customBgUrl: string | null;
  overrideBgGradient: string | null;
  bgFitMode: 'original' | 'fullscreen';
  // 主题与文本
  themeId: SteamThemeId;
  personaName: string;
  overridePersonaName: string;
  summaryBbcode: string;
  overrideSummary: boolean;
  customInfoBox: { enabled: boolean; title: string; body: string };
}

const FRAME_RING_STYLES: Record<string, string> = {
  neon_cyan: 'border-[3px] border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.85)]',
  nebula_violet: 'border-[3px] border-purple-400 shadow-[0_0_18px_rgba(192,132,252,0.85)]',
  crimson_gold: 'border-[3px] border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.85)]',
  minimal_white: 'border-2 border-white/85 shadow-[0_0_12px_rgba(255,255,255,0.4)]',
};

export const SelectedPartPreview: React.FC<SelectedPartPreviewProps> = ({
  part,
  resolvedApp,
  showcaseConfig,
  baseAvatarUrl,
  baseAvatarFrameUrl,
  avatarOverrideUrl,
  avatarMatchBg,
  avatarScale,
  avatarOffsetX,
  avatarOffsetY,
  avatarFrameOverrideUrl,
  avatarFramePreset,
  customBgUrl,
  overrideBgGradient,
  bgFitMode,
  themeId,
  personaName,
  overridePersonaName,
  summaryBbcode,
  overrideSummary,
  customInfoBox,
}) => {
  const [viewMode, setViewMode] = useState<'edited' | 'original'>('edited');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const assets = part.previewAssets || [];
  const isImageShowcase = part.showcaseKind === 'image_showcase' || part.id.startsWith('showcase_');
  const hasEditedShowcase = Boolean(isImageShowcase && showcaseConfig?.fgPreviewUrl);
  const showEdited = viewMode === 'edited' && hasEditedShowcase;

  // 切换选中模块或回退自定义图后，自动恢复对应预览视图并关闭旧灯箱
  useEffect(() => {
    setViewMode(hasEditedShowcase ? 'edited' : 'original');
    setLightboxUrl(null);
  }, [part.id, hasEditedShowcase]);

  const renderShowcaseStage = () => {
    if (showEdited && showcaseConfig?.fgPreviewUrl) {
      const mode: ShowcaseMode = showcaseConfig.mode;
      const fgUrl = showcaseConfig.fgPreviewUrl;

      if (mode === 'workshop_5') {
        return (
          <div className="space-y-1.5">
            <div className="grid grid-cols-5 gap-1 h-[126px]">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="relative rounded overflow-hidden border border-indigo-400/35 bg-black/50">
                  <div
                    className="w-full h-full bg-no-repeat"
                    style={{
                      backgroundImage: `url("${fgUrl}")`,
                      backgroundSize: `${Math.round(290 * showcaseConfig.fgScale)}px auto`,
                      backgroundPosition: `${Math.round(showcaseConfig.fgOffsetX * 0.45 - i * 58)}px ${Math.round(showcaseConfig.fgOffsetY * 0.45)}px`,
                    }}
                  />
                  <span className="absolute bottom-1 right-1 text-[9px] px-1 rounded bg-black/75 text-indigo-200 font-mono">
                    #{i + 1}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-indigo-300/90 flex justify-between">
              <span>5 连实时切分预览（每片 150px · 4px 缝）</span>
              <span className="font-mono">766 × {showcaseConfig.height}</span>
            </div>
          </div>
        );
      }

      if (mode === 'artwork_dual') {
        return (
          <div className="space-y-1.5">
            <div className="flex gap-1.5 h-[148px]">
              <div className="flex-[5.06] relative rounded overflow-hidden border border-indigo-400/35 bg-black/50">
                <div
                  className="w-full h-full bg-no-repeat"
                  style={{
                    backgroundImage: `url("${fgUrl}")`,
                    backgroundSize: `${Math.round(288 * showcaseConfig.fgScale)}px auto`,
                    backgroundPosition: `${Math.round(showcaseConfig.fgOffsetX * 0.46)}px ${Math.round(showcaseConfig.fgOffsetY * 0.46)}px`,
                  }}
                />
                <span className="absolute bottom-1 left-1 text-[9px] px-1 rounded bg-black/75 text-indigo-200 font-mono">506px</span>
              </div>
              <div className="flex-[1] relative rounded overflow-hidden border border-indigo-400/35 bg-black/50">
                <div
                  className="w-full h-full bg-no-repeat"
                  style={{
                    backgroundImage: `url("${fgUrl}")`,
                    backgroundSize: `${Math.round(288 * showcaseConfig.fgScale)}px auto`,
                    backgroundPosition: `${Math.round(showcaseConfig.fgOffsetX * 0.46 - 242)}px ${Math.round(showcaseConfig.fgOffsetY * 0.46)}px`,
                  }}
                />
                <span className="absolute bottom-1 right-0.5 text-[8px] px-0.5 rounded bg-black/75 text-indigo-200 font-mono">100</span>
              </div>
            </div>
            <div className="text-[10px] text-indigo-300/90 flex justify-between">
              <span>双联实时切分预览（9px 精确缝隙）</span>
              <span className="font-mono">506+9+100 × {showcaseConfig.height}</span>
            </div>
          </div>
        );
      }

      if (mode === 'screenshot_4') {
        return (
          <div className="space-y-1.5">
            <div className="flex gap-1.5 h-[142px]">
              <div className="flex-[5.06] relative rounded overflow-hidden border border-indigo-400/35 bg-black/50">
                <div
                  className="w-full h-full bg-no-repeat"
                  style={{
                    backgroundImage: `url("${fgUrl}")`,
                    backgroundSize: `${Math.round(288 * showcaseConfig.fgScale)}px auto`,
                    backgroundPosition: `${Math.round(showcaseConfig.fgOffsetX * 0.46)}px ${Math.round(showcaseConfig.fgOffsetY * 0.46)}px`,
                  }}
                />
                <span className="absolute bottom-1 left-1 text-[9px] px-1 rounded bg-black/75 text-indigo-200 font-mono">主 506</span>
              </div>
              <div className="flex-[1] flex flex-col gap-1">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="flex-1 relative rounded overflow-hidden border border-indigo-400/35 bg-black/50">
                    <div
                      className="w-full h-full bg-no-repeat"
                      style={{
                        backgroundImage: `url("${fgUrl}")`,
                        backgroundSize: `${Math.round(288 * showcaseConfig.fgScale)}px auto`,
                        backgroundPosition: `${Math.round(showcaseConfig.fgOffsetX * 0.46 - 242)}px ${Math.round(showcaseConfig.fgOffsetY * 0.46 - idx * 48)}px`,
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="text-[10px] text-indigo-300/90 flex justify-between">
              <span>截图 4 连实时切分预览</span>
              <span className="font-mono">506 + 3×100</span>
            </div>
          </div>
        );
      }

      if (mode === 'guide_4') {
        return (
          <div className="space-y-1.5">
            <div className="grid grid-cols-4 gap-1 h-[126px]">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="relative rounded overflow-hidden border border-indigo-400/35 bg-black/50">
                  <div
                    className="w-full h-full bg-no-repeat"
                    style={{
                      backgroundImage: `url("${fgUrl}")`,
                      backgroundSize: `${Math.round(290 * showcaseConfig.fgScale)}px auto`,
                      backgroundPosition: `${Math.round(showcaseConfig.fgOffsetX * 0.46 - i * 73)}px ${Math.round(showcaseConfig.fgOffsetY * 0.46)}px`,
                    }}
                  />
                  <span className="absolute bottom-1 right-1 text-[9px] px-1 rounded bg-black/75 text-indigo-200 font-mono">#{i + 1}</span>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-indigo-300/90 flex justify-between">
              <span>指南 4 连实时切分（每片 ≤ 2 MiB）</span>
              <span className="font-mono">612 × {showcaseConfig.height}</span>
            </div>
          </div>
        );
      }

      // featured 单图
      return (
        <div className="relative rounded-lg overflow-hidden border border-indigo-400/35 bg-black/60 h-[154px] flex items-center justify-center">
          <img
            src={fgUrl}
            alt="edited"
            style={{
              transform: `translate(${Math.round(showcaseConfig.fgOffsetX * 0.25)}px, ${Math.round(showcaseConfig.fgOffsetY * 0.25)}px) scale(${showcaseConfig.fgScale})`,
            }}
            className="max-h-full max-w-full object-contain"
          />
          <span className="absolute bottom-1.5 right-1.5 text-[9px] px-1.5 py-0.5 rounded bg-black/75 text-indigo-200 font-mono">
            630 × {showcaseConfig.height}
          </span>
        </div>
      );
    }

    // 原图结构化拆解预览：
    const workshopAssets = assets.filter((a) => a.role === 'workshop');
    if (workshopAssets.length > 0) {
      const visible = workshopAssets.slice(0, 10);
      return (
        <div className="space-y-1.5">
          <div className="grid grid-cols-5 gap-1">
            {visible.map((a, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setLightboxUrl(a.url)}
                className="group relative rounded overflow-hidden border border-white/12 bg-black/60 aspect-[1/1.55] cursor-pointer"
                title={`点击放大查看切片 #${idx + 1}${a.width && a.height ? ` (${a.width}×${a.height})` : ''}`}
              >
                <img src={a.url} alt={`w-${idx}`} className="w-full h-full object-cover group-hover:scale-105 transition" />
                <span className="absolute bottom-0.5 right-0.5 text-[9px] px-1 rounded bg-black/75 text-slate-200 font-mono">
                  #{idx + 1}
                </span>
              </button>
            ))}
          </div>
          <div className="text-[10px] text-slate-400 flex justify-between">
            <span>已提取 {workshopAssets.length} 格原切片（点击任意格放大）</span>
            <span className="font-mono">5 列拼接</span>
          </div>
        </div>
      );
    }

    const primary = assets.find((a) => a.role === 'primary');
    const sides = assets.filter((a) => a.role === 'side');
    if (primary && sides.length > 0) {
      return (
        <div className="space-y-1.5">
          <div className="flex gap-1.5 h-[150px]">
            <button
              type="button"
              onClick={() => setLightboxUrl(primary.url)}
              className="flex-[5.06] relative rounded overflow-hidden border border-white/12 bg-black/60 cursor-pointer group"
              title="点击放大查看主图"
            >
              <img src={primary.url} alt="primary" className="w-full h-full object-cover group-hover:opacity-90 transition" />
              <span className="absolute bottom-1 left-1 text-[9px] px-1.5 py-0.5 rounded bg-black/75 text-slate-100 font-mono">
                主图 {primary.width ? `${primary.width}×${primary.height}` : '506px'}
              </span>
            </button>
            <div className="flex-[1] flex flex-col gap-1">
              {sides.slice(0, 3).map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxUrl(s.url)}
                  className="flex-1 relative rounded overflow-hidden border border-white/12 bg-black/60 cursor-pointer group"
                  title="点击放大查看侧图"
                >
                  <img src={s.url} alt={`side-${idx}`} className="w-full h-full object-cover group-hover:opacity-90 transition" />
                  <span className="absolute bottom-0.5 right-0.5 text-[8px] px-1 rounded bg-black/75 text-slate-200 font-mono">
                    {sides.length === 1 ? '100' : `#${idx + 1}`}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="text-[10px] text-slate-400 flex justify-between">
            <span>主图 + {sides.length} 格侧栏结构拆解（点击放大）</span>
            <span className="font-mono">506 + 100</span>
          </div>
        </div>
      );
    }

    const guideAssets = assets.filter((a) => a.role === 'guide');
    if (guideAssets.length > 0) {
      return (
        <div className="grid grid-cols-4 gap-1.5">
          {guideAssets.slice(0, 4).map((g, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setLightboxUrl(g.url)}
              className="relative rounded overflow-hidden border border-white/12 bg-black/60 aspect-square cursor-pointer"
            >
              <img src={g.url} alt={`g-${idx}`} className="w-full h-full object-cover" />
              <span className="absolute bottom-0.5 right-0.5 text-[9px] px-1 rounded bg-black/75 text-slate-200 font-mono">#{idx + 1}</span>
            </button>
          ))}
        </div>
      );
    }

    if (primary || part.assetUrl) {
      const url = primary?.url || part.assetUrl || '';
      return (
        <button
          type="button"
          onClick={() => setLightboxUrl(url)}
          className="w-full relative rounded-lg overflow-hidden border border-white/12 bg-black/60 h-[156px] flex items-center justify-center group cursor-pointer"
          title="点击查看大图"
        >
          <img src={url} alt={part.title} className="max-h-full max-w-full object-contain" />
          <span className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-slate-300 opacity-0 group-hover:opacity-100 transition">
            <Maximize2 className="w-3 h-3" />
          </span>
        </button>
      );
    }

    return (
      <div className="rounded-lg border border-dashed border-white/12 bg-black/30 h-20 flex items-center justify-center text-[11px] text-slate-500">
        在下方上传立绘即可实时拆解预览
      </div>
    );
  };

  const renderSpecialStage = () => {
    // 1. 头像 / 头像框：120×120 精细合成放大预览台
    if (part.id === 'avatar' || part.id === 'avatar_frame') {
      const avSrc = avatarOverrideUrl || baseAvatarUrl;
      const frSrc = avatarFrameOverrideUrl || (avatarFramePreset === 'original' ? baseAvatarFrameUrl : '');
      const bgPreview = customBgUrl || overrideBgGradient || '';
      return (
        <div className="rounded-2xl bg-black/35 backdrop-blur-md border border-white/[0.12] py-4 px-3 flex items-center gap-4">
          <div
            className="relative w-[96px] h-[96px] shrink-0 mx-auto bg-slate-900 border border-cyan-400/40 shadow-lg"
            style={
              avatarMatchBg && !avatarOverrideUrl && bgPreview
                ? bgPreview.startsWith('blob:') || bgPreview.startsWith('http')
                  ? { backgroundImage: `url("${bgPreview}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : { background: bgPreview }
                : undefined
            }
          >
            <div className="w-full h-full overflow-hidden">
              {avSrc && !(avatarMatchBg && !avatarOverrideUrl) ? (
                <img
                  src={avSrc}
                  alt="avatar-stage"
                  style={{
                    transform: `translate(${Math.round(avatarOffsetX * 0.58)}px, ${Math.round(avatarOffsetY * 0.58)}px) scale(${avatarScale})`,
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] text-cyan-200/80 text-center px-1">
                  {avatarMatchBg ? '背景联动裁切' : '184×184'}
                </div>
              )}
            </div>
            {frSrc ? (
              <img
                src={frSrc}
                alt="frame-stage"
                className="absolute inset-0 w-full h-full scale-[1.22] object-contain pointer-events-none"
              />
            ) : avatarFramePreset !== 'original' && avatarFramePreset !== 'none' && FRAME_RING_STYLES[avatarFramePreset] ? (
              <div className={`absolute -inset-1.5 rounded-md pointer-events-none ${FRAME_RING_STYLES[avatarFramePreset]}`} />
            ) : null}
          </div>
          <div className="flex-1 min-w-0 space-y-1 text-[11px]">
            <div className="text-slate-200 font-medium">头像 + 边框 1:1 咬合预览</div>
            <div className="text-slate-400">头像规格：184×184 px</div>
            <div className="text-slate-400">边框比例：scale(1.22)</div>
            {avatarMatchBg && <div className="text-cyan-300">✓ 已启用背景 (498,36) 融图</div>}
          </div>
        </div>
      );
    }

    // 2. 背景预览台（支持动态背景视频实时播放 + 1920px 安全区示意）
    if (part.id === 'background') {
      const videoAsset = assets.find((a) => a.role === 'video');
      const staticAsset = assets.find((a) => a.role === 'background');
      return (
        <div className="relative rounded-xl overflow-hidden border border-white/12 bg-black/60 h-[126px]">
          {customBgUrl ? (
            <img
              src={customBgUrl}
              alt="custom-bg"
              className={`w-full h-full ${bgFitMode === 'fullscreen' ? 'object-cover' : 'object-contain'}`}
            />
          ) : overrideBgGradient ? (
            <div className="w-full h-full" style={{ background: overrideBgGradient }} />
          ) : videoAsset ? (
            <video src={videoAsset.url} autoPlay loop muted playsInline className="w-full h-full object-cover" />
          ) : staticAsset ? (
            <img src={staticAsset.url} alt="bg" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">Steam 默认深色背景</div>
          )}
          {/* 976px 中央内容区安全框线示意 */}
          <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[51%] border-x border-dashed border-cyan-300/65 bg-black/20 flex items-end justify-center pb-1">
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/75 text-cyan-200 font-mono">
              976px 主资料区 · {bgFitMode === 'fullscreen' ? '全屏' : '1920 居中'}
            </span>
          </div>
        </div>
      );
    }

    // 3. 配色主题色板预览
    if (part.id === 'theme') {
      const cur = STEAM_THEMES.find((t) => t.id === themeId) || STEAM_THEMES[0];
      return (
        <div className="rounded-xl p-3 border border-white/10 flex items-center gap-3" style={{ background: cur.swatch }}>
          <div className="w-10 h-10 rounded-lg bg-black/45 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">当前主题：{cur.label}</div>
            <div className="text-[11px] text-white/80 truncate">{cur.description}</div>
          </div>
        </div>
      );
    }

    // 4. 徽章收藏家 / 成就展柜：高清多图标网格预览
    const iconAssets = assets.filter((a) => a.role === 'icon');
    if (iconAssets.length > 1) {
      return (
        <div className="space-y-1.5">
          <div className="grid grid-cols-6 gap-1.5 bg-black/45 p-2 rounded-xl border border-white/[0.08]">
            {iconAssets.slice(0, 18).map((ic, idx) => (
              <div
                key={idx}
                className="aspect-square rounded bg-white/[0.05] border border-white/10 overflow-hidden flex items-center justify-center"
                title={ic.label || `#${idx + 1}`}
              >
                <img src={ic.url} alt={ic.label || 'icon'} className="w-full h-full object-contain" />
              </div>
            ))}
          </div>
          <div className="text-[10px] text-slate-400">已采集 {iconAssets.length} 枚真实图标（悬停查看名称）</div>
        </div>
      );
    }

    // 5. 昵称与个人简介 / 自定义信息框实时卡片预览
    if (part.id === 'summary' || part.showcaseKind === 'info_box' || part.id === 'custom_info_box') {
      const isInfo = part.showcaseKind === 'info_box' || part.id === 'custom_info_box';
      const title = isInfo ? customInfoBox.title || part.title : overridePersonaName || personaName;
      const text = isInfo
        ? customInfoBox.enabled
          ? customInfoBox.body
          : part.textPreview || customInfoBox.body
        : overrideSummary
        ? summaryBbcode
        : part.textPreview || summaryBbcode;
      return (
        <div className="rounded-2xl bg-black/35 backdrop-blur-md border border-white/12 p-3 space-y-1">
          <div className="text-xs font-semibold text-[#57cbde] truncate">{title}</div>
          <div className="text-[11px] text-slate-300/90 whitespace-pre-wrap line-clamp-4 font-mono leading-relaxed">
            {text || '（暂无文本内容）'}
          </div>
        </div>
      );
    }

    // 6. 图像展柜 / 最喜爱游戏 / 单个展示徽章
    if (isImageShowcase) return renderShowcaseStage();

    if (part.assetUrl) {
      return (
        <div className="rounded-xl bg-black/50 border border-white/10 p-2.5 flex items-center justify-center max-h-28">
          <img src={part.assetUrl} alt={part.title} className="max-h-24 object-contain" />
        </div>
      );
    }
    return null;
  };

  return (
    <section className="apple-glass-card rounded-2xl p-3 space-y-2.5">
      {/* 标题栏 + 原图/DIY 对比切换 */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">{part.title}</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap mt-1">
            {resolvedApp?.game_name && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-400/25 truncate max-w-[175px]">
                {resolvedApp.game_name}
              </span>
            )}
            {part.dimensions && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 text-slate-300 border border-white/10">
                {part.dimensions}
              </span>
            )}
            {part.appId && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 text-slate-400 border border-white/10">
                #{part.appId}
              </span>
            )}
          </div>
        </div>

        {hasEditedShowcase && (
          <div className="flex rounded-lg bg-black/50 border border-white/10 p-0.5 shrink-0 text-[10px]">
            <button
              type="button"
              onClick={() => setViewMode('edited')}
              className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                viewMode === 'edited' ? 'bg-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              DIY
            </button>
            <button
              type="button"
              onClick={() => setViewMode('original')}
              className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                viewMode === 'original' ? 'bg-white/15 text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              原图
            </button>
          </div>
        )}
      </div>

      {/* 精细可视化预览舞台 */}
      {renderSpecialStage()}

      {/* 精简一行提示 + 外部商店/市场直达按钮 */}
      {part.hint && <p className="text-[11px] text-slate-400 leading-snug">{part.hint}</p>}

      {(part.marketUrl || part.shopUrl) && (
        <div className="flex gap-1.5">
          {part.marketUrl && (
            <a
              href={part.marketUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[11px] font-medium text-emerald-200 flex items-center justify-center gap-1 transition"
            >
              <Store className="w-3 h-3 shrink-0" />
              <span className="truncate">{part.id === 'badge' || part.title.includes('徽章') ? '徽章买卡页' : '社区市场'}</span>
              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
            </a>
          )}
          {part.shopUrl && (
            <a
              href={part.shopUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[11px] font-medium text-amber-200 flex items-center justify-center gap-1 transition"
            >
              <ShoppingBag className="w-3 h-3 shrink-0" />
              <span className="truncate">{part.id === 'badge' ? '卡牌图鉴' : '点数/商店'}</span>
              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
            </a>
          )}
        </div>
      )}

      {/* 原图高清放大灯箱 */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="fixed top-5 right-5 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="full"
            className="max-w-[90vw] max-h-[88vh] object-contain rounded-xl border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </section>
  );
};
