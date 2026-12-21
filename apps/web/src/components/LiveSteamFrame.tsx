import React, { useEffect, useRef, useState } from 'react';
import { Eye, Loader2, MousePointerClick, RotateCcw, Sparkles, Maximize2, ArrowLeft, CreditCard } from 'lucide-react';
import type { ProfileSnapshot, ShowcaseMode, SteamThemeId } from '@steam-diy/steam-specs';
import type { PresetBackground } from '../lib/api';
import type { DetectedSteamPart, ShowcaseSlotConfig } from './ElementInspector';
import { SteamProfilePreview } from './SteamProfilePreview';

interface LiveSteamFrameProps {
  mirrorUrl: string | null;
  profile: ProfileSnapshot;
  presetBg: PresetBackground;
  customBgUrl: string | null;
  overrideBgGradient: string | null;
  bgFitMode: 'original' | 'fullscreen';
  themeId: SteamThemeId;
  overridePersonaName: string;
  overrideSummary: boolean;
  summaryBbcode: string;
  avatarOverrideUrl: string | null;
  avatarMatchBg: boolean;
  avatarScale: number;
  avatarOffsetX: number;
  avatarOffsetY: number;
  avatarFrameOverrideUrl: string | null;
  avatarFramePreset: string;
  customInfoBox: { enabled: boolean; targetPartId: string; title: string; body: string };
  showcaseConfigs: Record<string, ShowcaseSlotConfig>;
  activeShowcaseId: string;
  composedPreviewsBySlot: Record<string, Array<{ id: string; data_url: string; width: number; height: number }>>;
  modifiedCount: number;
  previewZoom: number;
  selectedPartId: string | null;
  scrollRequestNonce: number;
  onPartsDetected: (parts: DetectedSteamPart[]) => void;
  onElementSelected: (part: DetectedSteamPart) => void;
  onZoomChange: (z: number) => void;
  onOpenMiniProfile: () => void;
  onResetOverrides: () => void;
}

export const LiveSteamFrame: React.FC<LiveSteamFrameProps> = ({
  mirrorUrl,
  profile,
  presetBg,
  customBgUrl,
  overrideBgGradient,
  bgFitMode,
  themeId,
  overridePersonaName,
  overrideSummary,
  summaryBbcode,
  avatarOverrideUrl,
  avatarMatchBg,
  avatarScale,
  avatarOffsetX,
  avatarOffsetY,
  avatarFrameOverrideUrl,
  avatarFramePreset,
  customInfoBox,
  showcaseConfigs,
  activeShowcaseId,
  composedPreviewsBySlot,
  modifiedCount,
  previewZoom,
  selectedPartId,
  scrollRequestNonce,
  onPartsDetected,
  onElementSelected,
  onZoomChange,
  onOpenMiniProfile,
  onResetOverrides,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [inspectMode, setInspectMode] = useState(true);
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [autoFit, setAutoFit] = useState(true);
  const [fitZoom, setFitZoom] = useState(0.68);
  const [viewportH, setViewportH] = useState(800);

  useEffect(() => {
    if (!fullscreenPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenPreview(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenPreview]);

  const mirrorSrc = mirrorUrl ? `/api/steam/mirror?url=${encodeURIComponent(mirrorUrl)}` : null;
  const activeCfg = showcaseConfigs[activeShowcaseId];
  const frameWidth = 1140;
  const effectiveZoom = autoFit ? fitZoom : previewZoom;
  // 让 iframe 精确贴合视口高度并在内部顺滑滚动，彻底消除双重滚动条，也绝不截断 stuff 35 个展柜的长主页
  const innerIframeHeight = Math.max(760, Math.round((viewportH - 72) / effectiveZoom));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const availW = Math.max(420, el.clientWidth - 36);
      const next = Math.min(0.95, Math.max(0.45, Number((availW / frameWidth).toFixed(2))));
      setFitZoom(next);
      setViewportH(el.clientHeight || 800);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setIframeReady(false);
  }, [mirrorSrc]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'SDIY_MIRROR_READY') {
        setIframeReady(true);
      } else if (e.data?.type === 'SDIY_PARTS_DETECTED' && Array.isArray(e.data.parts)) {
        onPartsDetected(e.data.parts as DetectedSteamPart[]);
      } else if (e.data?.type === 'SDIY_ELEMENT_SELECTED' && e.data.part) {
        onElementSelected(e.data.part as DetectedSteamPart);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [onPartsDetected, onElementSelected]);

  // 同步外部选中的元素高亮到 iframe，并仅在点击右侧列表时平滑滚动居中
  useEffect(() => {
    if (!mirrorSrc || !iframeReady || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'SDIY_SELECT_PART', partId: selectedPartId, scroll: scrollRequestNonce > 0 },
      '*'
    );
  }, [mirrorSrc, iframeReady, selectedPartId, scrollRequestNonce]);

  useEffect(() => {
    if (!mirrorSrc || !iframeReady || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'SDIY_TOGGLE_INSPECT', enabled: inspectMode && !fullscreenPreview },
      '*'
    );
    if (fullscreenPreview) {
      iframeRef.current.contentWindow.postMessage({ type: 'SDIY_SELECT_PART', partId: null, scroll: false }, '*');
    }
  }, [mirrorSrc, iframeReady, inspectMode, fullscreenPreview]);

  useEffect(() => {
    if (!mirrorSrc || !iframeReady || !iframeRef.current?.contentWindow) return;

    const serializedShowcases: Record<
      string,
      {
        mode: ShowcaseMode;
        blendMode: 'baked' | 'transparent';
        height: number;
        fgPreviewUrl: string;
        fgScale: number;
        fgOffsetX: number;
        fgOffsetY: number;
        composedPreviews: Array<{ id: string; data_url: string; width: number; height: number }>;
      }
    > = {};

    Object.entries(showcaseConfigs).forEach(([slotId, cfg]) => {
      const composed = composedPreviewsBySlot[slotId] || [];
      if (cfg.fgPreviewUrl || composed.length > 0) {
        serializedShowcases[slotId] = {
          mode: cfg.mode,
          blendMode: cfg.blendMode,
          height: cfg.height,
          fgPreviewUrl: cfg.fgPreviewUrl || '',
          fgScale: cfg.fgScale,
          fgOffsetX: cfg.fgOffsetX,
          fgOffsetY: cfg.fgOffsetY,
          composedPreviews: composed,
        };
      }
    });

    iframeRef.current.contentWindow.postMessage(
      {
        type: 'SDIY_LIVE_PATCH',
        payload: {
          showOriginal,
          themeId,
          bgFitMode,
          overrideBgImage: customBgUrl || '',
          overrideBgGradient: overrideBgGradient || '',
          overridePersonaName,
          overrideSummary,
          summaryBbcode,
          avatarOverrideUrl: avatarOverrideUrl || '',
          avatarMatchBg,
          avatarScale,
          avatarOffsetX,
          avatarOffsetY,
          avatarFrameOverrideUrl: avatarFrameOverrideUrl || '',
          avatarFramePreset,
          customInfoBox,
          showcaseOverrides: serializedShowcases,
        },
      },
      '*'
    );
  }, [
    mirrorSrc,
    iframeReady,
    showOriginal,
    themeId,
    bgFitMode,
    customBgUrl,
    overrideBgGradient,
    overridePersonaName,
    overrideSummary,
    summaryBbcode,
    avatarOverrideUrl,
    avatarMatchBg,
    avatarScale,
    avatarOffsetX,
    avatarOffsetY,
    avatarFrameOverrideUrl,
    avatarFramePreset,
    customInfoBox,
    showcaseConfigs,
    composedPreviewsBySlot,
  ]);

  return (
    <div
      ref={containerRef}
      className={
        fullscreenPreview
          ? 'fixed inset-0 z-50 w-screen h-screen flex flex-col bg-[#090a0f] overflow-hidden'
          : 'relative w-full h-full flex flex-col studio-canvas-bg overflow-hidden'
      }
    >
      {fullscreenPreview ? (
        <div className="fixed top-4 left-4 z-50 flex items-center gap-2">
          <button
            onClick={() => setFullscreenPreview(false)}
            className="px-4 py-2 rounded-full bg-[#11131b]/95 hover:bg-white hover:text-[#090a0f] text-white border border-white/20 shadow-[0_8px_30px_rgba(0,0,0,0.65)] backdrop-blur-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            闪回 DIY 界面 (ESC)
          </button>
          <button
            onMouseDown={() => setShowOriginal(true)}
            onMouseUp={() => setShowOriginal(false)}
            onMouseLeave={() => setShowOriginal(false)}
            className="px-3.5 py-2 rounded-full bg-[#11131b]/90 hover:bg-white/15 text-slate-200 border border-white/15 backdrop-blur-xl text-xs font-medium flex items-center gap-1.5 transition select-none cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            按住对比原主页
          </button>
        </div>
      ) : (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[96%] overflow-x-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#12141c]/92 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.55)] text-[11px] whitespace-nowrap">
          <button
            onClick={onOpenMiniProfile}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 transition shrink-0 whitespace-nowrap cursor-pointer"
            title="预览好友列表悬停时的迷你个人资料卡片"
          >
            <CreditCard className="w-3 h-3 shrink-0" />
            迷你资料卡
          </button>

          {mirrorSrc && (
            <>
              <button
                onClick={() => setFullscreenPreview(true)}
                className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-[#090a0f] hover:bg-slate-200 font-semibold transition shrink-0 whitespace-nowrap cursor-pointer"
              >
                <Maximize2 className="w-3 h-3 shrink-0" />
                全屏预览
              </button>
              <button
                onClick={() => setInspectMode((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full transition shrink-0 whitespace-nowrap cursor-pointer ${
                  inspectMode
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MousePointerClick className="w-3 h-3 shrink-0" />
                点选 {inspectMode ? '开' : '关'}
              </button>
            </>
          )}

          <div className="h-3.5 w-px bg-white/10 mx-0.5 shrink-0" />

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => setAutoFit(true)}
              className={`px-2 py-0.5 rounded-full transition whitespace-nowrap cursor-pointer ${
                autoFit ? 'bg-white text-[#090a0f] font-semibold' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              自适应 {Math.round(fitZoom * 100)}%
            </button>
            {[0.75, 0.9, 1.0].map((z) => (
              <button
                key={z}
                onClick={() => {
                  setAutoFit(false);
                  onZoomChange(z);
                }}
                className={`px-2 py-0.5 rounded-full transition whitespace-nowrap cursor-pointer ${
                  !autoFit && Math.abs(previewZoom - z) < 0.03
                    ? 'bg-white text-[#090a0f] font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {Math.round(z * 100)}%
              </button>
            ))}
          </div>

          {mirrorSrc && (
            <>
              <div className="h-3.5 w-px bg-white/10 mx-0.5 shrink-0" />
              <button
                onMouseDown={() => setShowOriginal(true)}
                onMouseUp={() => setShowOriginal(false)}
                onMouseLeave={() => setShowOriginal(false)}
                className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full transition select-none shrink-0 whitespace-nowrap cursor-pointer ${
                  showOriginal
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Eye className="w-3 h-3 shrink-0" />
                对比原主页
              </button>
            </>
          )}

          {modifiedCount > 0 && (
            <button
              onClick={onResetOverrides}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/30 transition shrink-0 whitespace-nowrap cursor-pointer"
              title="还原所有已修改项"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              还原全部 ({modifiedCount})
            </button>
          )}
        </div>
      )}

      {mirrorSrc ? (
        <div
          className={
            fullscreenPreview
              ? 'flex-1 w-full h-full overflow-hidden'
              : 'flex-1 overflow-hidden pt-14 pb-4 px-4 flex justify-center items-start'
          }
        >
          <div
            style={
              fullscreenPreview
                ? { width: '100%', height: '100%' }
                : {
                    width: `${frameWidth * effectiveZoom}px`,
                    height: `${Math.max(460, viewportH - 72)}px`,
                  }
            }
            className={
              fullscreenPreview
                ? 'relative w-full h-full bg-[#0b0d13]'
                : 'relative shrink-0 rounded-2xl overflow-hidden border border-white/12 shadow-[0_24px_80px_rgba(0,0,0,0.7)] bg-[#0b0d13]'
            }
          >
            {!iframeReady && (
              <div className="absolute inset-0 z-20 bg-[#0b0d13]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 text-slate-300">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                <div className="text-xs font-medium">正在加载真实 Steam 主页并拆解全部展柜...</div>
              </div>
            )}
            <iframe
              ref={iframeRef}
              src={mirrorSrc}
              title="Live Steam Profile Mirror"
              sandbox="allow-same-origin allow-scripts"
              onLoad={() => setIframeReady(true)}
              style={
                fullscreenPreview
                  ? { width: '100%', height: '100%' }
                  : {
                      width: `${frameWidth}px`,
                      height: `${innerIframeHeight}px`,
                      transform: `scale(${effectiveZoom})`,
                      transformOrigin: 'top left',
                    }
              }
              className="border-0 block bg-[#0b0d13]"
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 pt-10 relative">
          <SteamProfilePreview
            profile={profile}
            presetBg={presetBg}
            customBgUrl={customBgUrl}
            bgFitMode={bgFitMode}
            themeId={themeId}
            overridePersonaName={overridePersonaName}
            avatarOverrideUrl={avatarOverrideUrl}
            avatarMatchBg={avatarMatchBg}
            avatarScale={avatarScale}
            avatarOffsetX={avatarOffsetX}
            avatarOffsetY={avatarOffsetY}
            avatarFrameOverrideUrl={avatarFrameOverrideUrl}
            avatarFramePreset={avatarFramePreset}
            customInfoBox={customInfoBox}
            showcaseMode={activeCfg?.mode || 'featured'}
            blendMode={activeCfg?.blendMode || 'baked'}
            height={activeCfg?.height || 820}
            fgPreviewUrl={activeCfg?.fgPreviewUrl || null}
            fgScale={activeCfg?.fgScale ?? 1}
            fgOffsetX={activeCfg?.fgOffsetX ?? 0}
            fgOffsetY={activeCfg?.fgOffsetY ?? 0}
            composedPreviews={composedPreviewsBySlot[activeShowcaseId] || []}
            summaryBbcode={summaryBbcode}
            previewZoom={effectiveZoom}
          />
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#12141c]/90 border border-white/10 text-[11px] text-slate-400 flex items-center gap-1.5 shadow-xl whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            点击顶部「精选参考」或粘贴 Steam 链接，即可拆解预览全部展柜并实时 DIY
          </div>
        </div>
      )}
    </div>
  );
};
