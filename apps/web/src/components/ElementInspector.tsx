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
} from 'lucide-react';
import type { ShowcaseMode } from '@steam-diy/steam-specs';
import type { BioTemplate } from '../lib/api';
import { BioStudio } from './BioStudio';

export interface DetectedSteamPart {
  id: string;
  title: string;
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
  // 展柜 DIY 控件状态
  showcaseMode: ShowcaseMode;
  onShowcaseModeChange: (m: ShowcaseMode) => void;
  blendMode: 'baked' | 'transparent';
  onBlendModeChange: (m: 'baked' | 'transparent') => void;
  height: number;
  onHeightChange: (h: number) => void;
  fgFile: File | null;
  onFgChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearFg: () => void;
  bgFile: File | null;
  onBgChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearBg: () => void;
  onResetAll: () => void;
  fgScale: number;
  onFgScaleChange: (v: number) => void;
  fgOffsetX: number;
  onFgOffsetXChange: (v: number) => void;
  fgOffsetY: number;
  onFgOffsetYChange: (v: number) => void;
  enableCutout: boolean;
  onEnableCutoutChange: (v: boolean) => void;
  lightWrap: number;
  onLightWrapChange: (v: number) => void;
  colorMatch: number;
  onColorMatchChange: (v: number) => void;
  // 简介编辑
  bioTemplates: BioTemplate[];
  summaryBbcode: string;
  overrideSummary: boolean;
  onSummaryChange: (v: string) => void;
  onResetSummary: () => void;
  onJumpToExport: () => void;
}

export const ElementInspector: React.FC<ElementInspectorProps> = ({
  parts,
  selectedPartId,
  onSelectPart,
  showcaseMode,
  onShowcaseModeChange,
  blendMode,
  onBlendModeChange,
  height,
  onHeightChange,
  fgFile,
  onFgChange,
  onClearFg,
  bgFile,
  onBgChange,
  onClearBg,
  onResetAll,
  fgScale,
  onFgScaleChange,
  fgOffsetX,
  onFgOffsetXChange,
  fgOffsetY,
  onFgOffsetYChange,
  enableCutout,
  onEnableCutoutChange,
  lightWrap,
  onLightWrapChange,
  colorMatch,
  onColorMatchChange,
  bioTemplates,
  summaryBbcode,
  overrideSummary,
  onSummaryChange,
  onResetSummary,
  onJumpToExport,
}) => {
  const activePart = parts.find((p) => p.id === selectedPartId) || parts.find((p) => p.id === 'showcase') || parts[0] || null;
  const [resolvedApps, setResolvedApps] = useState<Record<string, ResolvedAppInfo>>({});

  // 自动查询所有带 AppID 的真实 Steam 游戏名称，让每个元素直接显示真实归属资产与市场链接
  useEffect(() => {
    const appIds = Array.from(
      new Set(parts.map((p) => p.appId).filter((id): id is string => Boolean(id && /^\d+$/.test(id))))
    );
    appIds.forEach((aid) => {
      if (resolvedApps[aid]) return;
      fetch(`/api/steam/resolve-asset?appid=${aid}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: ResolvedAppInfo | null) => {
          if (data) {
            setResolvedApps((prev) => ({ ...prev, [aid]: data }));
          }
        })
        .catch(() => {});
    });
  }, [parts]);

  const activeResolved = activePart?.appId ? resolvedApps[activePart.appId] : undefined;

  return (
    <div className="h-full flex flex-col">
      {/* 顶部标题 */}
      <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MousePointerClick className="w-4 h-4 text-indigo-400" />
          <span className="text-xs font-semibold text-white">元素识别与编辑</span>
        </div>
        <span className="text-[10px] text-slate-500">点击左侧预览任意项</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* 1. 已识别页面元素总览列表 */}
        {parts.length > 0 ? (
          <section className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              当前主页构成（已自动识别 {parts.length} 项）
            </div>
            <div className="space-y-1">
              {parts.map((part) => {
                const isSel = activePart?.id === part.id;
                const isShop = part.originType === 'steam_shop';
                const isDiy = part.originType === 'custom_diy';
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
                      {isShop ? (
                        <ShoppingBag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <Palette className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                      <span className="text-xs font-medium truncate">{part.title.split(' (')[0]}</span>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 font-medium ${
                        isShop
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                          : isDiy
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                          : 'bg-white/[0.07] text-slate-400'
                      }`}
                    >
                      {isShop ? 'Steam 商店' : isDiy ? '自定义 DIY' : '默认'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3.5 text-xs text-slate-400 leading-relaxed">
            在顶部粘贴任意 Steam 主页链接点 <strong className="text-white">加载主页</strong>，系统会自动拆解该主页的头像框、背景、透明主题、展柜与简介，并判断每一项来自{' '}
            <span className="text-amber-300">Steam 商店购买</span> 还是 <span className="text-emerald-300">玩家自定义 DIY</span>。
          </div>
        )}

        {/* 2. 当前选中元素的来源判定详情卡 */}
        {activePart && (
          <section className="rounded-xl bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-white flex items-center justify-between gap-2">
                <span>{activePart.title}</span>
              </div>

              {/* 真实资产名称 + 所属 Steam 游戏名 */}
              {(activePart.assetName || activeResolved?.game_name) && (
                <div className="rounded-lg bg-black/40 border border-white/[0.07] px-2.5 py-2 space-y-1">
                  {activePart.assetName && (
                    <div className="text-xs text-white font-medium flex items-center justify-between gap-2">
                      <span className="truncate">资产名：{activePart.assetName}</span>
                      {activePart.extraMeta && (
                        <span className="text-[10px] text-slate-400 shrink-0">{activePart.extraMeta}</span>
                      )}
                    </div>
                  )}
                  {activeResolved?.game_name && (
                    <div className="text-[11px] text-cyan-300 truncate">
                      所属游戏：{activeResolved.game_name}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    activePart.originType === 'steam_shop'
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                      : activePart.originType === 'custom_diy'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {activePart.originType === 'steam_shop' ? (
                    <ShoppingBag className="w-3 h-3" />
                  ) : (
                    <Palette className="w-3 h-3" />
                  )}
                  {activePart.originLabel}
                </span>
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
            </div>

            {activePart.assetUrl && !activePart.assetUrl.endsWith('.webm') && !activePart.assetUrl.endsWith('.mp4') && (
              <div className="rounded-lg overflow-hidden bg-black/50 border border-white/10 max-h-32 flex items-center justify-center">
                <img src={activePart.assetUrl} alt={activePart.title} className="max-h-32 object-contain" />
              </div>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">{activePart.hint}</p>

            {/* 精准直达 Steam 市场 / 徽章批量买卡 / 点数商店按钮 */}
            <div className="space-y-1.5">
              {activePart.marketUrl && (
                <a
                  href={activePart.marketUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 flex items-center justify-center gap-1.5 transition"
                >
                  <Store className="w-3.5 h-3.5" />
                  {activePart.id === 'badge'
                    ? '打开 Steam 徽章页（一键批量买卡合成）'
                    : '在 Steam 社区市场搜索同款背景'}
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {activePart.shopUrl && (
                <a
                  href={activePart.shopUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-xs font-medium text-amber-200 flex items-center justify-center gap-1.5 transition"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {activePart.id === 'badge' ? '在 SteamCardExchange 查看全等级徽章与市价' : '前往 Steam 点数商店查看同款'}
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </section>
        )}

        {/* 3. 针对选中项的实时 DIY 编辑面板 */}
        {activePart?.id === 'summary' ? (
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                实时自定义个人简介 / BBCode
              </div>
              {overrideSummary && (
                <button
                  type="button"
                  onClick={onResetSummary}
                  className="text-[10px] text-rose-300 hover:text-rose-200 flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 transition cursor-pointer"
                  title="回退为原 Steam 个人简介"
                >
                  <RotateCcw className="w-3 h-3" />
                  回退原简介
                </button>
              )}
            </div>
            <BioStudio templates={bioTemplates} value={summaryBbcode} onChange={onSummaryChange} />
          </section>
        ) : (
          <section className="space-y-4 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-400" />
                展柜与背景 DIY 替换
              </div>
              {(fgFile || bgFile) && (
                <button
                  type="button"
                  onClick={onResetAll}
                  className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] transition cursor-pointer"
                  title="同时恢复原展柜与原背景"
                >
                  <RotateCcw className="w-3 h-3" />
                  全部回退
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                onClick={() => onShowcaseModeChange('featured')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  showcaseMode === 'featured' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                精选单图 630
              </button>
              <button
                onClick={() => onShowcaseModeChange('artwork_dual')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  showcaseMode === 'artwork_dual' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                双联 506+100
              </button>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                onClick={() => onBlendModeChange('baked')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  blendMode === 'baked' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                背景烘焙融图
              </button>
              <button
                onClick={() => onBlendModeChange('transparent')}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  blendMode === 'transparent' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                透明前景通道
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="flex-1 min-w-0 flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-indigo-400/50 cursor-pointer transition">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {fgFile ? fgFile.name : '上传角色立绘替换当前展柜'}
                  </div>
                  <div className="text-[10px] text-slate-500">上传即刻实时覆盖到画布</div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    onFgChange(e);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
              {fgFile && (
                <button
                  type="button"
                  onClick={onClearFg}
                  className="h-[54px] px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 hover:text-rose-200 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition shrink-0 cursor-pointer"
                  title="回退为原 Steam 展柜图"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  回退
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <label className="flex-1 min-w-0 flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] hover:border-indigo-400/40 cursor-pointer transition">
                <div className="w-8 h-8 rounded-lg bg-white/[0.05] text-slate-400 flex items-center justify-center shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-300 truncate">
                    {bgFile ? bgFile.name : '覆盖自定义背景图（可选）'}
                  </div>
                  <div className="text-[10px] text-slate-500">默认沿用目标 Steam 原背景</div>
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
              {bgFile && (
                <button
                  type="button"
                  onClick={onClearBg}
                  className="h-[54px] px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 hover:text-rose-200 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition shrink-0 cursor-pointer"
                  title="回退为原 Steam 背景"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  回退
                </button>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                AI 抠图与融色
              </div>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-indigo-400" />
                  自动抠除背景底色
                </span>
                <input
                  type="checkbox"
                  checked={enableCutout}
                  onChange={(e) => onEnableCutoutChange(e.target.checked)}
                  className="accent-indigo-500"
                />
              </label>

              {[
                { label: '展柜高度', val: `${height} px`, min: 420, max: 1400, step: 10, value: height, set: onHeightChange },
                { label: '立绘缩放', val: `${Math.round(fgScale * 100)}%`, min: 0.4, max: 1.8, step: 0.05, value: fgScale, set: onFgScaleChange },
                { label: '水平偏移 X', val: `${fgOffsetX} px`, min: -250, max: 250, step: 1, value: fgOffsetX, set: onFgOffsetXChange },
                { label: '垂直偏移 Y', val: `${fgOffsetY} px`, min: -250, max: 250, step: 1, value: fgOffsetY, set: onFgOffsetYChange },
                { label: 'Light Wrap 环境光', val: `${Math.round(lightWrap * 100)}%`, min: 0, max: 0.6, step: 0.02, value: lightWrap, set: onLightWrapChange },
                { label: '暗部色调贴合', val: `${Math.round(colorMatch * 100)}%`, min: 0, max: 0.45, step: 0.02, value: colorMatch, set: onColorMatchChange },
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

            <button
              onClick={onJumpToExport}
              className="w-full py-2.5 rounded-xl bg-white text-[#090a0f] hover:bg-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              前往导出 ≤5MiB 素材包 & 一键同步
            </button>
          </section>
        )}
      </div>
    </div>
  );
};
