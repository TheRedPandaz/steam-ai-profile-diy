import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Palette,
  ExternalLink,
  Upload,
  Wand2,
  Sliders,
  Layers,
  MousePointerClick,
  Sparkles,
  RotateCcw,
  Store,
  UserCircle2,
  Frame,
  FileText,
  Paintbrush,
  Image as ImageIcon,
  Copy,
  Check,
  CreditCard,
} from 'lucide-react';
import { STEAM_LIMITS, STEAM_THEMES, type ShowcaseMode, type SteamThemeId } from '@steam-diy/steam-specs';
import type { BioTemplate, InfoBoxTemplate, PresetBackground } from '../lib/api';
import { BioStudio } from './BioStudio';

export interface DetectedSteamPart {
  id: string;
  title: string;
  showcaseKind?: 'image_showcase' | 'info_box' | 'steam_showcase';
  defaultShowcaseMode?: ShowcaseMode | 'custom_info_box' | null;
  assetName?: string;
  extraMeta?: string;
  originType: 'steam_shop' | 'custom_diy' | 'default';
  originLabel: string;
  appId?: string | null;
  marketUrl?: string | null;
  shopUrl?: string | null;
  assetUrl?: string;
  dimensions?: string;
  textPreview?: string;
  editable: boolean;
  hint: string;
}

export interface ShowcaseSlotConfig {
  mode: ShowcaseMode;
  blendMode: 'baked' | 'transparent';
  height: number;
  fgFile: File | null;
  fgPreviewUrl: string | null;
  fgScale: number;
  fgOffsetX: number;
  fgOffsetY: number;
  enableCutout: boolean;
  lightWrap: number;
  colorMatch: number;
}

interface ResolvedAppInfo {
  appid: string;
  game_name: string | null;
  store_url?: string;
  points_shop_url?: string;
  market_cards_url?: string;
  market_backgrounds_url?: string;
}

interface ElementInspectorProps {
  parts: DetectedSteamPart[];
  selectedPartId: string | null;
  onSelectPart: (partId: string) => void;
  // 多展柜配置
  activeShowcaseId: string;
  activeShowcaseConfig: ShowcaseSlotConfig;
  modifiedPartIds: Set<string>;
  onUpdateShowcaseConfig: (partId: string, patch: Partial<ShowcaseSlotConfig>) => void;
  onShowcaseFgChange: (partId: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearShowcaseFg: (partId: string) => void;
  // 背景与预设
  presets: PresetBackground[];
  selectedPresetId: string;
  bgFile: File | null;
  overrideBgGradient: string | null;
  bgFitMode: 'original' | 'fullscreen';
  onBgFitModeChange: (m: 'original' | 'fullscreen') => void;
  onBgChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectPresetBg: (preset: PresetBackground) => void;
  onClearBg: () => void;
  // 主题与透明皮肤
  themeId: SteamThemeId;
  onThemeChange: (id: SteamThemeId) => void;
  // 头像 & 头像框
  avatarFile: File | null;
  avatarMatchBg: boolean;
  avatarScale: number;
  avatarOffsetX: number;
  avatarOffsetY: number;
  onAvatarChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAvatarMatchBgChange: (v: boolean) => void;
  onAvatarScaleChange: (v: number) => void;
  onAvatarOffsetXChange: (v: number) => void;
  onAvatarOffsetYChange: (v: number) => void;
  onClearAvatar: () => void;
  avatarFrameFile: File | null;
  avatarFramePreset: string;
  onAvatarFrameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAvatarFramePresetChange: (preset: string) => void;
  onClearAvatarFrame: () => void;
  // 昵称与简介
  personaName: string;
  overridePersonaName: string;
  onOverridePersonaNameChange: (v: string) => void;
  bioTemplates: BioTemplate[];
  summaryBbcode: string;
  overrideSummary: boolean;
  onSummaryChange: (v: string) => void;
  onResetSummary: () => void;
  // 自定义信息框
  infoBoxTemplates: InfoBoxTemplate[];
  customInfoBox: { enabled: boolean; title: string; body: string };
  onCustomInfoBoxChange: (patch: Partial<{ enabled: boolean; title: string; body: string }>) => void;
  // 其他动作
  onOpenMiniProfile: () => void;
  onResetAll: () => void;
  onJumpToExport: () => void;
}

const SHOWCASE_MODE_OPTIONS: Array<{ id: ShowcaseMode; name: string; spec: string }> = [
  { id: 'featured', name: '精选单图', spec: '630px 宽' },
  { id: 'artwork_dual', name: '双联艺术作品', spec: '506+9+100' },
  { id: 'workshop_5', name: '创意工坊 5 连', spec: '5×150px' },
  { id: 'screenshot_4', name: '截图 4 连', spec: '506+3×100' },
  { id: 'guide_4', name: '指南 4 连', spec: '4×150 ≤2M' },
];

const DEFAULT_SHOWCASE_HEIGHT: Record<ShowcaseMode, number> = {
  featured: 820,
  artwork_dual: 820,
  workshop_5: 320,
  screenshot_4: 480,
  guide_4: 280,
};

const FRAME_PRESETS = [
  { id: 'original', label: '保持原边框' },
  { id: 'neon_cyan', label: '青色霓虹光环' },
  { id: 'nebula_violet', label: '星云紫绿光晕' },
  { id: 'crimson_gold', label: '熔金暗红光环' },
  { id: 'minimal_white', label: '极简发光白框' },
  { id: 'none', label: '隐藏原边框' },
];

export const ElementInspector: React.FC<ElementInspectorProps> = ({
  parts,
  selectedPartId,
  onSelectPart,
  activeShowcaseId,
  activeShowcaseConfig,
  modifiedPartIds,
  onUpdateShowcaseConfig,
  onShowcaseFgChange,
  onClearShowcaseFg,
  presets,
  selectedPresetId,
  bgFile,
  overrideBgGradient,
  bgFitMode,
  onBgFitModeChange,
  onBgChange,
  onSelectPresetBg,
  onClearBg,
  themeId,
  onThemeChange,
  avatarFile,
  avatarMatchBg,
  avatarScale,
  avatarOffsetX,
  avatarOffsetY,
  onAvatarChange,
  onAvatarMatchBgChange,
  onAvatarScaleChange,
  onAvatarOffsetXChange,
  onAvatarOffsetYChange,
  onClearAvatar,
  avatarFrameFile,
  avatarFramePreset,
  onAvatarFrameChange,
  onAvatarFramePresetChange,
  onClearAvatarFrame,
  personaName,
  overridePersonaName,
  onOverridePersonaNameChange,
  bioTemplates,
  summaryBbcode,
  overrideSummary,
  onSummaryChange,
  onResetSummary,
  infoBoxTemplates,
  customInfoBox,
  onCustomInfoBoxChange,
  onOpenMiniProfile,
  onResetAll,
  onJumpToExport,
}) => {
  const [resolvedApps, setResolvedApps] = useState<Record<string, ResolvedAppInfo>>({});
  const [copiedInfoBox, setCopiedInfoBox] = useState(false);

  // 未加载真实链接时，也提供完整的本地沙盒可自定义入口清单
  const displayParts: DetectedSteamPart[] =
    parts.length > 0
      ? parts
      : [
          {
            id: 'showcase_default',
            title: '主图像展柜 (支持 5 种布局)',
            showcaseKind: 'image_showcase',
            defaultShowcaseMode: 'featured',
            originType: 'custom_diy',
            originLabel: '玩家自定义上传展柜图',
            editable: true,
            hint: '可自由切换精选 630px、双联 506+100、创意工坊 5 连、截图 4 连、指南 4 连并实时上传立绘。',
          },
          {
            id: 'avatar',
            title: '个人头像 (184×184)',
            originType: 'custom_diy',
            originLabel: '自定义上传 / 背景融图联动',
            editable: true,
            hint: 'Steam 官方支持上传 184×184 自定义头像，也支持从背景精准裁切无缝联动头像。',
          },
          {
            id: 'avatar_frame',
            title: '头像框 (试穿预览)',
            originType: 'steam_shop',
            originLabel: '点数商店购买 / 支持实时试穿',
            shopUrl: 'https://store.steampowered.com/points/shop/c/avatar',
            editable: true,
            hint: '可先试穿光环风格或上传透明边框 PNG 看搭配效果，再去点数商店购买同款。',
          },
          {
            id: 'background',
            title: '个人资料背景 (Background)',
            originType: 'steam_shop',
            originLabel: '自定义试看 / 1920 或全屏',
            shopUrl: 'https://store.steampowered.com/points/shop/c/backgrounds',
            editable: true,
            hint: '支持上传自定义背景图试看、切换内置氛围背景，以及切换原始 1920px 与全屏铺满。',
          },
          {
            id: 'theme',
            title: '配色主题与透明皮肤 (Theme)',
            originType: 'default',
            originLabel: '官方 6 套主题 + 透明毛玻璃',
            shopUrl: 'https://store.steampowered.com/points/shop/c/profilebundles',
            editable: true,
            hint: '一键试穿 Steam 官方 6 套免费主题或 Dying Light 2 同款透明毛玻璃主题。',
          },
          {
            id: 'summary',
            title: '昵称与个人简介 (BBCode)',
            originType: 'custom_diy',
            originLabel: '玩家自定义 DIY 文本',
            editable: true,
            hint: '自定义昵称与顶部 BBCode 简介。',
          },
          {
            id: 'custom_info_box',
            title: '自定义信息框 (Custom Info Box)',
            showcaseKind: 'info_box',
            originType: 'custom_diy',
            originLabel: '自定义长文本 / 名片展柜',
            editable: true,
            hint: '高颜值主页常用的个人名片/主机配置/进度条展柜，支持最高 ~8,000 字符 BBCode。',
          },
        ];

  const activePart =
    displayParts.find((p) => p.id === selectedPartId) ||
    displayParts.find((p) => p.showcaseKind === 'image_showcase') ||
    displayParts[0];

  useEffect(() => {
    const appIds = Array.from(
      new Set(displayParts.map((p) => p.appId).filter((id): id is string => Boolean(id && /^\d+$/.test(id))))
    );
    appIds.forEach((aid) => {
      if (resolvedApps[aid]) return;
      fetch(`/api/steam/resolve-asset?appid=${aid}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: ResolvedAppInfo | null) => {
          if (data) setResolvedApps((prev) => ({ ...prev, [aid]: data }));
        })
        .catch(() => {});
    });
  }, [parts]);

  const activeResolved = activePart?.appId ? resolvedApps[activePart.appId] : undefined;
  const isImageShowcaseSelected =
    activePart?.showcaseKind === 'image_showcase' ||
    activePart?.id.startsWith('showcase_');

  const renderPartIcon = (part: DetectedSteamPart) => {
    if (part.id === 'avatar') return <UserCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    if (part.id === 'avatar_frame') return <Frame className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    if (part.id === 'theme') return <Paintbrush className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />;
    if (part.id === 'background') return <ImageIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    if (part.id === 'custom_info_box' || part.id === 'summary') return <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    if (part.originType === 'steam_shop') return <ShoppingBag className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    return <Palette className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  };

  return (
    <div className="h-full flex flex-col">
      {/* 顶部标题 */}
      <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MousePointerClick className="w-4 h-4 text-indigo-400" />
          <span className="text-xs font-semibold text-white">全槽位 DIY 检查与编辑</span>
        </div>
        <button
          type="button"
          onClick={onOpenMiniProfile}
          className="text-[10px] px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 flex items-center gap-1 transition cursor-pointer"
          title="预览好友列表悬停时的迷你个人资料卡片"
        >
          <CreditCard className="w-3 h-3" />
          迷你资料卡
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* 1. 全部可定制模块清单 */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {parts.length > 0 ? `已识别主页模块 (${displayParts.length} 项)` : `Steam 全套可自定义位 (${displayParts.length} 项)`}
            </div>
            {modifiedPartIds.size > 0 && (
              <button
                type="button"
                onClick={onResetAll}
                className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                重置全部 ({modifiedPartIds.size})
              </button>
            )}
          </div>

          <div className="space-y-1 max-h-[220px] overflow-y-auto pr-0.5">
            {displayParts.map((part) => {
              const isSel = activePart?.id === part.id;
              const isShop = part.originType === 'steam_shop';
              const isDiy = part.originType === 'custom_diy';
              const isModified = modifiedPartIds.has(part.id);
              return (
                <button
                  key={part.id}
                  onClick={() => onSelectPart(part.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                    isSel
                      ? 'bg-indigo-500/15 border-indigo-400/50 text-white'
                      : 'bg-white/[0.02] border-white/[0.06] text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {renderPartIcon(part)}
                    <span className="text-xs font-medium truncate">{part.title.split(' (')[0]}</span>
                    {isModified && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399] shrink-0" title="已自定义修改" />
                    )}
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 font-medium ${
                      isModified
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                        : isShop
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                        : isDiy
                        ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/25'
                        : 'bg-white/[0.07] text-slate-400'
                    }`}
                  >
                    {isModified ? '已修改' : isShop ? 'Steam 商店' : isDiy ? '可 DIY' : '可切换'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. 当前选中项来源判定卡 */}
        {activePart && (
          <section className="rounded-xl bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-white">{activePart.title}</div>

            {(activePart.assetName || activeResolved?.game_name) && (
              <div className="rounded-lg bg-black/40 border border-white/[0.07] px-2.5 py-1.5 space-y-0.5">
                {activePart.assetName && (
                  <div className="text-[11px] text-white font-medium flex items-center justify-between gap-2">
                    <span className="truncate">资产：{activePart.assetName}</span>
                    {activePart.extraMeta && <span className="text-[10px] text-slate-400 shrink-0">{activePart.extraMeta}</span>}
                  </div>
                )}
                {activeResolved?.game_name && (
                  <div className="text-[11px] text-cyan-300 truncate">所属游戏：{activeResolved.game_name}</div>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-200">{activePart.originLabel}</span>
              {activePart.appId && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 text-slate-300 border border-white/10">
                  AppID: {activePart.appId}
                </span>
              )}
              {activePart.dimensions && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 text-slate-300 border border-white/10">
                  {activePart.dimensions}
                </span>
              )}
            </div>

            {activePart.assetUrl && !activePart.assetUrl.endsWith('.webm') && !activePart.assetUrl.endsWith('.mp4') && (
              <div className="rounded-lg overflow-hidden bg-black/50 border border-white/10 max-h-28 flex items-center justify-center">
                <img src={activePart.assetUrl} alt={activePart.title} className="max-h-28 object-contain" />
              </div>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">{activePart.hint}</p>

            {(activePart.marketUrl || activePart.shopUrl) && (
              <div className="space-y-1.5 pt-0.5">
                {activePart.marketUrl && (
                  <a
                    href={activePart.marketUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-1.5 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[11px] font-medium text-emerald-200 flex items-center justify-center gap-1.5 transition"
                  >
                    <Store className="w-3.5 h-3.5" />
                    {activePart.id === 'badge' || activePart.title.includes('徽章')
                      ? '打开 Steam 徽章页（批量买卡）'
                      : '在 Steam 社区市场查找同款'}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {activePart.shopUrl && (
                  <a
                    href={activePart.shopUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[11px] font-medium text-amber-200 flex items-center justify-center gap-1.5 transition"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    {activePart.id === 'badge' ? 'SteamCardExchange 查看全等级徽章' : '前往 Steam 商店 / 点数商店'}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </section>
        )}

        {/* 3. 按当前选中模块动态渲染专属 DIY 编辑器 */}

        {/* A. 个人头像 184×184 DIY */}
        {activePart?.id === 'avatar' && (
          <section className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <UserCircle2 className="w-3.5 h-3.5" />
                自定义头像 & 背景联动 (184×184)
              </div>
              {(avatarFile || avatarMatchBg) && (
                <button
                  type="button"
                  onClick={onClearAvatar}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  回退原头像
                </button>
              )}
            </div>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-xs cursor-pointer">
              <div>
                <div className="text-cyan-100 font-medium">一键生成「背景融图联动头像」</div>
                <div className="text-[10px] text-cyan-300/80">按 1920 基准精准裁切 (498,36) 与背景无缝衔接</div>
              </div>
              <input
                type="checkbox"
                checked={avatarMatchBg}
                onChange={(e) => onAvatarMatchBgChange(e.target.checked)}
                className="accent-cyan-400"
              />
            </label>

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.09] hover:border-cyan-400/50 cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-300 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {avatarFile ? avatarFile.name : '上传自定义头像图片 (PNG/JPG)'}
                </div>
                <div className="text-[10px] text-slate-500">支持透明立绘叠加到联动背景上</div>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  onAvatarChange(e);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            {avatarFile && (
              <div className="space-y-2.5 pt-1 border-t border-white/[0.06]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    头像缩放与位移
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onAvatarScaleChange(1.0);
                      onAvatarOffsetXChange(0);
                      onAvatarOffsetYChange(0);
                    }}
                    disabled={avatarScale === 1.0 && avatarOffsetX === 0 && avatarOffsetY === 0}
                    className={`text-[10px] flex items-center gap-1 px-2 py-0.5 rounded-md border transition cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                      avatarScale !== 1.0 || avatarOffsetX !== 0 || avatarOffsetY !== 0
                        ? 'text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35'
                        : 'text-slate-400 bg-white/[0.03] border-white/[0.07]'
                    }`}
                    title="仅将头像缩放和偏移恢复为默认值，保留当前上传头像"
                  >
                    <RotateCcw className="w-3 h-3" />
                    恢复默认
                  </button>
                </div>
                {[
                  { label: '头像缩放', val: `${Math.round(avatarScale * 100)}%`, min: 0.6, max: 2.2, step: 0.05, value: avatarScale, set: onAvatarScaleChange },
                  { label: '水平偏移 X', val: `${avatarOffsetX} px`, min: -80, max: 80, step: 1, value: avatarOffsetX, set: onAvatarOffsetXChange },
                  { label: '垂直偏移 Y', val: `${avatarOffsetY} px`, min: -80, max: 80, step: 1, value: avatarOffsetY, set: onAvatarOffsetYChange },
                ].map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>{item.label}</span>
                      <span className="font-mono text-slate-200">{item.val}</span>
                    </div>
                    <input
                      type="range"
                      min={item.min}
                      max={item.max}
                      step={item.step}
                      value={item.value}
                      onChange={(e) => item.set(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                ))}
              </div>
            )}

            <a
              href={STEAM_LIMITS.AVATAR_EDIT_URL}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-xs text-slate-200 flex items-center justify-center gap-1.5 transition"
            >
              前往 Steam 官方头像上传页 (/edit/avatar)
              <ExternalLink className="w-3 h-3" />
            </a>
          </section>
        )}

        {/* B. 头像框试穿预览 */}
        {activePart?.id === 'avatar_frame' && (
          <section className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Frame className="w-3.5 h-3.5" />
                头像框实时试穿（购买前预览搭配）
              </div>
              {(avatarFrameFile || avatarFramePreset !== 'original') && (
                <button
                  type="button"
                  onClick={onClearAvatarFrame}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  还原
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FRAME_PRESETS.map((fp) => (
                <button
                  key={fp.id}
                  type="button"
                  onClick={() => onAvatarFramePresetChange(fp.id)}
                  className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                    !avatarFrameFile && avatarFramePreset === fp.id
                      ? 'bg-amber-500/20 border-amber-400/60 text-white'
                      : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  {fp.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {avatarFrameFile ? avatarFrameFile.name : '上传透明边框 PNG/APNG 试穿'}
                </div>
                <div className="text-[10px] text-slate-500">按官方 scale(1.22) 比例叠在头像上</div>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  onAvatarFrameChange(e);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </section>
        )}

        {/* C. 配色主题与透明皮肤 */}
        {activePart?.id === 'theme' && (
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5" />
                Steam 配色主题 & 透明骨架切换
              </div>
              {themeId !== 'original' && (
                <button
                  type="button"
                  onClick={() => onThemeChange('original')}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  还原原主题
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {STEAM_THEMES.map((t) => {
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onThemeChange(t.id)}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                        style={{ background: t.swatch }}
                      />
                      <span className="text-xs font-medium truncate">{t.label}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 line-clamp-2">{t.description}</div>
                  </button>
                );
              })}
            </div>

            <a
              href={STEAM_LIMITS.THEME_EDIT_URL}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-xs text-slate-200 flex items-center justify-center gap-1.5 transition"
            >
              打开 Steam 主题设置页 (/edit/theme)
              <ExternalLink className="w-3 h-3" />
            </a>
          </section>
        )}

        {/* D. 背景与展示模式 */}
        {activePart?.id === 'background' && (
          <section className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                个人资料背景 & 缩放模式
              </div>
              {(bgFile || overrideBgGradient) && (
                <button
                  type="button"
                  onClick={onClearBg}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  回退原背景
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => onBgFitModeChange('original')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  bgFitMode === 'original' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                原始大小 1920px（推荐）
              </button>
              <button
                type="button"
                onClick={() => onBgFitModeChange('fullscreen')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  bgFitMode === 'fullscreen' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                全屏铺满 (Full)
              </button>
            </div>

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {bgFile ? bgFile.name : '上传 1920×1080 背景图试看'}
                </div>
                <div className="text-[10px] text-slate-500">用于无缝融图取色与实时预览</div>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  onBgChange(e);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">内置高颜值氛围背景试穿</div>
              <div className="grid grid-cols-1 gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPresetBg(p)}
                    className={`p-2 rounded-xl border flex items-center gap-2.5 text-left transition cursor-pointer ${
                      overrideBgGradient && selectedPresetId === p.id
                        ? 'bg-indigo-500/15 border-indigo-400/50 text-white'
                        : 'bg-white/[0.02] border-white/[0.06] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="w-10 h-7 rounded-lg shrink-0 border border-white/15" style={{ background: p.css_gradient }} />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{p.tag}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <a
              href={STEAM_LIMITS.BACKGROUND_EDIT_URL}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-xs text-slate-200 flex items-center justify-center gap-1.5 transition"
            >
              前往 Steam 背景设置页 (/edit/background)
              <ExternalLink className="w-3 h-3" />
            </a>
          </section>
        )}

        {/* E. 昵称与个人简介 */}
        {activePart?.id === 'summary' && (
          <section className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  实时试改 Steam 昵称
                </label>
                {overridePersonaName && (
                  <button
                    type="button"
                    onClick={() => onOverridePersonaNameChange('')}
                    className="text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    回退原昵称
                  </button>
                )}
              </div>
              <input
                type="text"
                value={overridePersonaName}
                onChange={(e) => onOverridePersonaNameChange(e.target.value)}
                placeholder={`当前原昵称：${personaName}`}
                className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                实时自定义个人简介 / BBCode
              </div>
              {overrideSummary && (
                <button
                  type="button"
                  onClick={onResetSummary}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  回退原简介
                </button>
              )}
            </div>
            <BioStudio templates={bioTemplates} value={summaryBbcode} onChange={onSummaryChange} />
          </section>
        )}

        {/* F. 自定义信息框 (Custom Info Box) */}
        {activePart?.id === 'custom_info_box' && (
          <section className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                自定义信息框展柜 (最高 ~8,000 字)
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(`${customInfoBox.title}\n\n${customInfoBox.body}`);
                  setCopiedInfoBox(true);
                  setTimeout(() => setCopiedInfoBox(false), 1800);
                }}
                className="text-[11px] flex items-center gap-1 text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                {copiedInfoBox ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedInfoBox ? '已复制' : '复制全文'}
              </button>
            </div>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs cursor-pointer">
              <div>
                <div className="text-emerald-100 font-medium">在画布中实时显示信息框预览</div>
                <div className="text-[10px] text-emerald-300/80">即使当前主页未装此展柜也可预览排版效果</div>
              </div>
              <input
                type="checkbox"
                checked={customInfoBox.enabled}
                onChange={(e) => onCustomInfoBoxChange({ enabled: e.target.checked })}
                className="accent-emerald-400"
              />
            </label>

            <div className="space-y-2">
              <input
                type="text"
                value={customInfoBox.title}
                onChange={(e) => onCustomInfoBoxChange({ title: e.target.value, enabled: true })}
                placeholder="信息框标题，例如：✦ ABOUT ME // PROFILE"
                className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
              />
              <textarea
                rows={7}
                value={customInfoBox.body}
                onChange={(e) => onCustomInfoBoxChange({ body: e.target.value, enabled: true })}
                placeholder="支持 [h1]、[b]、[i]、[code]、[quote]、[hr]、[spoiler] 以及 ASCII 进度条..."
                className="w-full rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
              />
              <div className="text-[10px] text-slate-400 flex justify-between">
                <span>当前字符：{customInfoBox.body.length} / 8000</span>
                <a
                  href={STEAM_LIMITS.SHOWCASE_EDIT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-300 hover:underline inline-flex items-center gap-0.5"
                >
                  去展柜管理器粘贴 <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
            </div>

            {infoBoxTemplates.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                <div className="text-[11px] text-slate-400">高颜值信息框模板一键套用</div>
                {infoBoxTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onCustomInfoBoxChange({ enabled: true, title: tpl.title, body: tpl.body })}
                    className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-emerald-500/15 border border-white/[0.08] hover:border-emerald-400/40 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-100">{tpl.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">{tpl.category}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* G. 图片类展柜（支持全部 5 种 Steam 展柜模式 & 多展柜独立编辑！） */}
        {isImageShowcaseSelected && (
          <section className="space-y-4 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                展柜切图与替换（当前槽位）
              </div>
              {activeShowcaseConfig.fgFile && (
                <button
                  type="button"
                  onClick={() => onClearShowcaseFg(activeShowcaseId)}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  回退此展柜
                </button>
              )}
            </div>

            {/* 5 大 Steam 图片展柜布局模式 */}
            <div className="space-y-1.5">
              <div className="text-[10px] text-slate-400">选择展柜切图规格（支持 Steam 全套图片展柜）</div>
              <div className="grid grid-cols-2 gap-1.5">
                {SHOWCASE_MODE_OPTIONS.map((opt) => {
                  const active = activeShowcaseConfig.mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateShowcaseConfig(activeShowcaseId, { mode: opt.id })}
                      className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-indigo-500/20 border-indigo-400/60 text-white shadow'
                          : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="text-[11px] font-medium">{opt.name}</div>
                      <div className="text-[10px] text-slate-400">{opt.spec}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => onUpdateShowcaseConfig(activeShowcaseId, { blendMode: 'baked' })}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  activeShowcaseConfig.blendMode === 'baked' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                背景烘焙融图
              </button>
              <button
                type="button"
                onClick={() => onUpdateShowcaseConfig(activeShowcaseId, { blendMode: 'transparent' })}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  activeShowcaseConfig.blendMode === 'transparent' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                透明前景通道
              </button>
            </div>

            {/* 上传当前展柜的立绘/横幅图 */}
            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-indigo-400/50 cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {activeShowcaseConfig.fgFile ? activeShowcaseConfig.fgFile.name : '上传立绘/整图替换当前展柜'}
                </div>
                <div className="text-[10px] text-slate-500">
                  自动按所选模式实时切分预览（支持多展柜各自独立替换）
                </div>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  onShowcaseFgChange(activeShowcaseId, e);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              {(() => {
                const defaultH = DEFAULT_SHOWCASE_HEIGHT[activeShowcaseConfig.mode] ?? 820;
                const isParamsDirty =
                  activeShowcaseConfig.enableCutout !== true ||
                  activeShowcaseConfig.height !== defaultH ||
                  activeShowcaseConfig.fgScale !== 1.0 ||
                  activeShowcaseConfig.fgOffsetX !== 0 ||
                  activeShowcaseConfig.fgOffsetY !== 0 ||
                  Math.abs(activeShowcaseConfig.lightWrap - 0.28) > 0.001 ||
                  Math.abs(activeShowcaseConfig.colorMatch - 0.18) > 0.001;
                return (
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                      尺寸、位置与 AI 融色
                    </div>
                    <button
                      type="button"
                      disabled={!isParamsDirty}
                      onClick={() =>
                        onUpdateShowcaseConfig(activeShowcaseId, {
                          enableCutout: true,
                          height: defaultH,
                          fgScale: 1.0,
                          fgOffsetX: 0,
                          fgOffsetY: 0,
                          lightWrap: 0.28,
                          colorMatch: 0.18,
                        })
                      }
                      className={`text-[10px] flex items-center gap-1 px-2 py-0.5 rounded-md border transition cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                        isParamsDirty
                          ? 'text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35'
                          : 'text-slate-400 bg-white/[0.03] border-white/[0.07]'
                      }`}
                      title="将抠图开关、高度、缩放、偏移和融色参数恢复默认（保留已上传立绘）"
                    >
                      <RotateCcw className="w-3 h-3" />
                      恢复默认
                    </button>
                  </div>
                );
              })()}

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-indigo-400" />
                  自动抠除背景底色
                </span>
                <input
                  type="checkbox"
                  checked={activeShowcaseConfig.enableCutout}
                  onChange={(e) => onUpdateShowcaseConfig(activeShowcaseId, { enableCutout: e.target.checked })}
                  className="accent-indigo-500"
                />
              </label>

              {[
                {
                  label: '展柜高度',
                  val: `${activeShowcaseConfig.height} px`,
                  min: 180,
                  max: 1400,
                  step: 10,
                  value: activeShowcaseConfig.height,
                  set: (v: number) => onUpdateShowcaseConfig(activeShowcaseId, { height: v }),
                },
                {
                  label: '图片缩放',
                  val: `${Math.round(activeShowcaseConfig.fgScale * 100)}%`,
                  min: 0.4,
                  max: 2.0,
                  step: 0.05,
                  value: activeShowcaseConfig.fgScale,
                  set: (v: number) => onUpdateShowcaseConfig(activeShowcaseId, { fgScale: v }),
                },
                {
                  label: '水平偏移 X',
                  val: `${activeShowcaseConfig.fgOffsetX} px`,
                  min: -300,
                  max: 300,
                  step: 1,
                  value: activeShowcaseConfig.fgOffsetX,
                  set: (v: number) => onUpdateShowcaseConfig(activeShowcaseId, { fgOffsetX: v }),
                },
                {
                  label: '垂直偏移 Y',
                  val: `${activeShowcaseConfig.fgOffsetY} px`,
                  min: -300,
                  max: 300,
                  step: 1,
                  value: activeShowcaseConfig.fgOffsetY,
                  set: (v: number) => onUpdateShowcaseConfig(activeShowcaseId, { fgOffsetY: v }),
                },
                {
                  label: 'Light Wrap 环境光',
                  val: `${Math.round(activeShowcaseConfig.lightWrap * 100)}%`,
                  min: 0,
                  max: 0.6,
                  step: 0.02,
                  value: activeShowcaseConfig.lightWrap,
                  set: (v: number) => onUpdateShowcaseConfig(activeShowcaseId, { lightWrap: v }),
                },
                {
                  label: '暗部色调贴合',
                  val: `${Math.round(activeShowcaseConfig.colorMatch * 100)}%`,
                  min: 0,
                  max: 0.45,
                  step: 0.02,
                  value: activeShowcaseConfig.colorMatch,
                  set: (v: number) => onUpdateShowcaseConfig(activeShowcaseId, { colorMatch: v }),
                },
              ].map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>{item.label}</span>
                    <span className="font-mono text-slate-200">{item.val}</span>
                  </div>
                  <input
                    type="range"
                    min={item.min}
                    max={item.max}
                    step={item.step}
                    value={item.value}
                    onChange={(e) => item.set(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 底部统一导出跳转按钮 */}
        <button
          type="button"
          onClick={onJumpToExport}
          className="w-full py-2.5 rounded-xl bg-white text-[#090a0f] hover:bg-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          前往导出合规切片包 & 头像 & 同步
        </button>
      </div>
    </div>
  );
};
