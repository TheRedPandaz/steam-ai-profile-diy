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
  UserCircle2,
  Frame,
  FileText,
  Paintbrush,
  Image as ImageIcon,
  Copy,
  Check,
} from 'lucide-react';
import { STEAM_LIMITS, STEAM_THEMES, type ShowcaseMode, type SteamThemeId } from '@steam-diy/steam-specs';
import type { BioTemplate, InfoBoxTemplate, PresetBackground } from '../lib/api';
import { BioStudio } from './BioStudio';
import { PointsCostSummary } from './PointsCostSummary';
import { SelectedPartPreview, type PreviewAssetItem } from './SelectedPartPreview';

export interface DetectedSteamPart {
  id: string;
  title: string;
  showcaseKind?: 'image_showcase' | 'info_box' | 'steam_showcase';
  showcaseType?: string | null;
  itemCount?: number;
  defaultShowcaseMode?: ShowcaseMode | 'custom_info_box' | null;
  assetName?: string;
  extraMeta?: string;
  originType: 'steam_shop' | 'custom_diy' | 'default';
  originLabel: string;
  appId?: string | null;
  marketUrl?: string | null;
  shopUrl?: string | null;
  assetUrl?: string;
  previewAssets?: PreviewAssetItem[];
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
  customBgUrl: string | null;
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
  baseAvatarUrl: string;
  baseAvatarFrameUrl: string;
  avatarFile: File | null;
  avatarOverrideUrl: string | null;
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
  avatarFrameOverrideUrl: string | null;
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
  customInfoBox: { enabled: boolean; targetPartId: string; title: string; body: string };
  onCustomInfoBoxChange: (patch: Partial<{ enabled: boolean; targetPartId: string; title: string; body: string }>) => void;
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
  customBgUrl,
  overrideBgGradient,
  bgFitMode,
  onBgFitModeChange,
  onBgChange,
  onSelectPresetBg,
  onClearBg,
  themeId,
  onThemeChange,
  baseAvatarUrl,
  baseAvatarFrameUrl,
  avatarFile,
  avatarOverrideUrl,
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
  avatarFrameOverrideUrl,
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
  onJumpToExport,
}) => {
  const [resolvedApps, setResolvedApps] = useState<Record<string, ResolvedAppInfo>>({});
  const [copiedInfoBox, setCopiedInfoBox] = useState(false);
  const [partFilter, setPartFilter] = useState<'all' | 'diy' | 'shop'>('all');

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
            originLabel: '玩家自定义展柜',
            editable: true,
            hint: '支持精选 630px、双联 506+100、创意工坊 5 连、截图 4 连与指南 4 连。',
          },
          {
            id: 'avatar',
            title: '个人头像 (184×184)',
            originType: 'custom_diy',
            originLabel: '自定义 / 背景联动',
            editable: true,
            hint: '支持上传 184×184 自定义头像或一键生成背景融图联动头像。',
          },
          {
            id: 'avatar_frame',
            title: '头像框 (试穿预览)',
            originType: 'steam_shop',
            originLabel: '点数商店 / 可试穿',
            shopUrl: 'https://store.steampowered.com/points/shop/c/avatar',
            editable: true,
            hint: '支持光环试穿或上传透明 PNG 边框看搭配效果。',
          },
          {
            id: 'background',
            title: '个人资料背景 (Background)',
            originType: 'steam_shop',
            originLabel: '1920 居中 / 全屏',
            shopUrl: 'https://store.steampowered.com/points/shop/c/backgrounds',
            editable: true,
            hint: '支持自定义背景图试看、切换预设与原始/全屏缩放。',
          },
          {
            id: 'theme',
            title: '配色主题与透明皮肤 (Theme)',
            originType: 'default',
            originLabel: '6 套官方 + 透明',
            shopUrl: 'https://store.steampowered.com/points/shop/c/profilebundles',
            editable: true,
            hint: '一键试穿 Steam 官方 6 套免费主题或 Dying Light 2 透明毛玻璃骨架。',
          },
          {
            id: 'summary',
            title: '昵称与个人简介 (Summary)',
            originType: 'custom_diy',
            originLabel: '自定义文本 / BBCode',
            editable: true,
            hint: '支持实时试改昵称与 BBCode 个人简介。',
          },
          {
            id: 'custom_info_box',
            title: '自定义信息框 (Custom Info Box)',
            showcaseKind: 'info_box',
            originType: 'custom_diy',
            originLabel: '长文本 / 名片展柜',
            editable: true,
            hint: '高颜值主页常用的个人名片/主机配置/进度条展柜（最高 ~8,000 字）。',
          },
        ];

  const filteredParts = displayParts.filter((p) => {
    if (partFilter === 'diy') return p.editable;
    if (partFilter === 'shop') return p.originType === 'steam_shop';
    return true;
  });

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
  const isInfoBoxSelected = activePart?.id === 'custom_info_box' || activePart?.showcaseKind === 'info_box';
  const isImageShowcaseSelected =
    !isInfoBoxSelected && (activePart?.showcaseKind === 'image_showcase' || Boolean(activePart?.id.startsWith('showcase_') && activePart.editable));

  const renderPartIcon = (part: DetectedSteamPart) => {
    if (part.id === 'avatar') return <UserCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    if (part.id === 'avatar_frame') return <Frame className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    if (part.id === 'theme') return <Paintbrush className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />;
    if (part.id === 'background') return <ImageIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    if (part.id === 'custom_info_box' || part.id === 'summary' || part.showcaseKind === 'info_box')
      return <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    if (part.originType === 'steam_shop') return <ShoppingBag className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    return <Palette className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  };

  const detectedAvatarUrl = displayParts.find((p) => p.id === 'avatar')?.assetUrl || baseAvatarUrl;
  const detectedFrameUrl = displayParts.find((p) => p.id === 'avatar_frame')?.assetUrl || baseAvatarFrameUrl;

  return (
    <div className="h-full flex flex-col">
      {/* 精简顶栏：标题 + 模块分组筛选 */}
      <div className="px-4 py-3 border-b border-white/[0.1] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <MousePointerClick className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className="text-xs font-semibold text-white truncate">模块拆解与编辑</span>
          <span className="text-[10px] text-slate-300/70 font-mono">({displayParts.length})</span>
        </div>
        <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-white/[0.07] border border-white/[0.12] text-[10px] shrink-0 backdrop-blur-md">
          {[
            { id: 'all', label: '全部' },
            { id: 'diy', label: '可DIY' },
            { id: 'shop', label: '商店' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPartFilter(tab.id as 'all' | 'diy' | 'shop')}
              className={`px-2.5 py-0.5 rounded-full transition cursor-pointer ${
                partFilter === tab.id ? 'bg-white/22 text-white font-medium shadow-sm' : 'text-slate-300/80 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {/* 0. Steam 点数自动统计卡片（实时查官方点数商店价格 + 展柜升级/额外槽位） */}
        <PointsCostSummary parts={parts} onSelectPart={onSelectPart} />

        {/* 1. 紧凑模块导航列表（点击同步滚动左侧真实画布） */}
        <section className="space-y-1 max-h-[168px] overflow-y-auto pr-0.5">
          {filteredParts.map((part) => {
            const isSel = activePart?.id === part.id;
            const isShop = part.originType === 'steam_shop';
            const isModified = modifiedPartIds.has(part.id);
            return (
              <button
                key={part.id}
                onClick={() => onSelectPart(part.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer backdrop-blur-md ${
                  isSel
                    ? 'bg-white/[0.16] border-white/[0.26] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                    : 'bg-white/[0.04] border-white/[0.07] text-slate-200/90 hover:bg-white/[0.09]'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  {renderPartIcon(part)}
                  <span className="text-xs font-medium truncate">{part.title.split(' (')[0]}</span>
                  {isModified && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399] shrink-0" />
                  )}
                </div>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 font-medium ${
                    isModified
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : isShop
                      ? 'bg-amber-500/15 text-amber-300'
                      : part.editable
                      ? 'bg-cyan-500/15 text-cyan-200'
                      : 'bg-white/[0.07] text-slate-400'
                  }`}
                >
                  {isModified ? '已改' : isShop ? '商店' : part.editable ? 'DIY' : '参考'}
                </span>
              </button>
            );
          })}
        </section>

        {/* 2. 精细化对应点击预览舞台（多图拆解 / 原图 vs DIY 对比 / 头像边框咬合 / 视频背景 / 图标网格 / 灯箱） */}
        {activePart && (
          <SelectedPartPreview
            part={activePart}
            resolvedApp={activeResolved}
            showcaseConfig={isImageShowcaseSelected ? activeShowcaseConfig : undefined}
            baseAvatarUrl={detectedAvatarUrl}
            baseAvatarFrameUrl={detectedFrameUrl}
            avatarOverrideUrl={avatarOverrideUrl}
            avatarMatchBg={avatarMatchBg}
            avatarScale={avatarScale}
            avatarOffsetX={avatarOffsetX}
            avatarOffsetY={avatarOffsetY}
            avatarFrameOverrideUrl={avatarFrameOverrideUrl}
            avatarFramePreset={avatarFramePreset}
            customBgUrl={customBgUrl}
            overrideBgGradient={overrideBgGradient}
            bgFitMode={bgFitMode}
            themeId={themeId}
            personaName={personaName}
            overridePersonaName={overridePersonaName}
            summaryBbcode={summaryBbcode}
            overrideSummary={overrideSummary}
            customInfoBox={customInfoBox}
          />
        )}

        {/* 3. 按当前选中模块动态渲染专属 DIY 编辑器 */}

        {/* A. 个人头像 184×184 DIY */}
        {activePart?.id === 'avatar' && (
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <UserCircle2 className="w-3.5 h-3.5" />
                自定义头像 & 背景联动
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
                <div className="text-[10px] text-cyan-300/80">按 1920 基准精准裁切 (498,36) 区域</div>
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
                  {avatarFile ? avatarFile.name : '上传自定义头像 (PNG/JPG)'}
                </div>
                <div className="text-[10px] text-slate-500">上方预览台与左侧画布双端实时同步</div>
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
              前往 Steam 头像上传页 (/edit/avatar)
              <ExternalLink className="w-3 h-3" />
            </a>
          </section>
        )}

        {/* B. 头像框试穿 */}
        {activePart?.id === 'avatar_frame' && (
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Frame className="w-3.5 h-3.5" />
                头像框实时试穿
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
                <div className="text-[10px] text-slate-500">按官方 scale(1.22) 叠在头像上</div>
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
                Steam 配色主题切换
              </div>
              {themeId !== 'original' && (
                <button
                  type="button"
                  onClick={() => onThemeChange('original')}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  还原
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {STEAM_THEMES.map((t) => {
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onThemeChange(t.id)}
                    className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0" style={{ background: t.swatch }} />
                      <span className="text-[11px] font-medium truncate">{t.label}</span>
                    </div>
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
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                个人资料背景
              </div>
              {(bgFile || overrideBgGradient || bgFitMode !== 'original') && (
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
                原始 1920px（推荐）
              </button>
              <button
                type="button"
                onClick={() => onBgFitModeChange('fullscreen')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  bgFitMode === 'fullscreen' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                全屏铺满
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
                <div className="text-[10px] text-slate-500">同步用于无缝融图取色与导出</div>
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
                  <div className="w-9 h-6 rounded-md shrink-0 border border-white/15" style={{ background: p.css_gradient }} />
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-500 truncate">{p.tag}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* E. 昵称与个人简介 */}
        {activePart?.id === 'summary' && (
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  试改 Steam 昵称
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
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">个人简介 / BBCode</div>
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

        {/* F. 自定义信息框（支持就地编辑主页原信息框，或新增预览） */}
        {isInfoBoxSelected && (
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                自定义信息框编辑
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
              <span className="text-emerald-100 font-medium">实时应用到左侧画布预览</span>
              <input
                type="checkbox"
                checked={customInfoBox.enabled}
                onChange={(e) => onCustomInfoBoxChange({ enabled: e.target.checked, targetPartId: activePart.id })}
                className="accent-emerald-400"
              />
            </label>

            <input
              type="text"
              value={customInfoBox.title}
              onChange={(e) => onCustomInfoBoxChange({ title: e.target.value, enabled: true, targetPartId: activePart.id })}
              placeholder="信息框标题..."
              className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
            <textarea
              rows={6}
              value={customInfoBox.body}
              onChange={(e) => onCustomInfoBoxChange({ body: e.target.value, enabled: true, targetPartId: activePart.id })}
              placeholder="支持 [h1]、[b]、[i]、[code]、[quote]、[hr]、[spoiler]..."
              className="w-full rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
            />
            <div className="text-[10px] text-slate-400 flex justify-between">
              <span>{customInfoBox.body.length} / 8000 字符</span>
              <a
                href={STEAM_LIMITS.SHOWCASE_EDIT_URL}
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 hover:underline inline-flex items-center gap-0.5"
              >
                去展柜管理器粘贴 <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>

            {infoBoxTemplates.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                <div className="text-[11px] text-slate-400">高颜值模板一键套用</div>
                {infoBoxTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      onCustomInfoBoxChange({
                        enabled: true,
                        targetPartId: activePart.id,
                        title: tpl.title,
                        body: tpl.body,
                      })
                    }
                    className="w-full text-left p-2 rounded-xl bg-white/[0.03] hover:bg-emerald-500/15 border border-white/[0.08] hover:border-emerald-400/40 transition cursor-pointer flex items-center justify-between"
                  >
                    <span className="text-xs font-medium text-slate-100">{tpl.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">{tpl.category}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* G. 图片类展柜（5 种切图模式 + 参数恢复默认） */}
        {isImageShowcaseSelected && (
          <section className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                替换当前展柜
              </div>
              {activeShowcaseConfig.fgFile && (
                <button
                  type="button"
                  onClick={() => onClearShowcaseFg(activeShowcaseId)}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  回退原展柜
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {SHOWCASE_MODE_OPTIONS.map((opt) => {
                const active = activeShowcaseConfig.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateShowcaseConfig(activeShowcaseId, { mode: opt.id })}
                    className={`px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-indigo-500/20 border-indigo-400/60 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="text-[11px] font-medium">{opt.name}</div>
                    <div className="text-[10px] text-slate-400">{opt.spec}</div>
                  </button>
                );
              })}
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

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-indigo-400/50 cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {activeShowcaseConfig.fgFile ? activeShowcaseConfig.fgFile.name : '上传立绘/整图替换当前展柜'}
                </div>
                <div className="text-[10px] text-slate-500">右侧预览台与左侧画布同步按模式切分</div>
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

        <button
          type="button"
          onClick={onJumpToExport}
          className="w-full py-2.5 rounded-2xl bg-white/92 text-[#090b14] hover:bg-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-[0_8px_24px_rgba(255,255,255,0.16)] transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          导出合规切片包 & 同步
        </button>
      </div>
    </div>
  );
};
