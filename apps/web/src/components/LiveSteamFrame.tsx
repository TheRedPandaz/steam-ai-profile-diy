import React, { useEffect, useRef, useState } from 'react';
import { Eye, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import type { ProfileSnapshot, ShowcaseMode } from '@steam-diy/steam-specs';
import type { PresetBackground } from '../lib/api';
import { SteamProfilePreview } from './SteamProfilePreview';

interface LiveSteamFrameProps {
  /** 当用户导入了真实 Steam 主页链接时，直接内嵌真实镜像页 */
  mirrorUrl: string | null;
  profile: ProfileSnapshot;
  presetBg: PresetBackground;
  customBgUrl: string | null;
  overrideBgGradient: string | null;
  overrideSummary: boolean;
  showcaseMode: ShowcaseMode;
  blendMode: 'baked' | 'transparent';
  height: number;
  fgPreviewUrl: string | null;
  fgScale: number;
  fgOffsetX: number;
  fgOffsetY: number;
  composedPreviews: Array<{ id: string; data_url: string; width: number; height: number }>;
  summaryBbcode: string;
  previewZoom: number;
  onZoomChange: (z: number) => void;
  onResetOverrides: () => void;
}

export const LiveSteamFrame: React.FC<LiveSteamFrameProps> = ({
  mirrorUrl,
  profile,
  presetBg,
  customBgUrl,
  overrideBgGradient,
  overrideSummary,
  showcaseMode,
  blendMode,
  height,
  fgPreviewUrl,
  fgScale,
  fgOffsetX,
  fgOffsetY,
  composedPreviews,
  summaryBbcode,
  previewZoom,
  onZoomChange,
  onResetOverrides,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  const mirrorSrc = mirrorUrl ? `/api/steam/mirror?url=${encodeURIComponent(mirrorUrl)}` : null;

  useEffect(() => {
    setIframeReady(false);
  }, [mirrorSrc]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'SDIY_MIRROR_READY') {
        setIframeReady(true);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // 每次任意编辑参数变化，毫秒级同步到内嵌真实 Steam DOM
  useEffect(() => {
    if (!mirrorSrc || !iframeReady || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      {
        type: 'SDIY_LIVE_PATCH',
        payload: {
          showOriginal,
          overrideBgImage: customBgUrl || '',
          overrideBgGradient: overrideBgGradient || '',
          overrideSummary,
          summaryBbcode,
          showcaseMode,
          blendMode,
          height,
          fgPreviewUrl: fgPreviewUrl || '',
          fgScale,
          fgOffsetX,
          fgOffsetY,
          composedPreviews,
        },
      },
      '*'
    );
  }, [
    mirrorSrc,
    iframeReady,
    showOriginal,
    customBgUrl,
    overrideBgGradient,
    overrideSummary,
    summaryBbcode,
    showcaseMode,
    blendMode,
    height,
    fgPreviewUrl,
    fgScale,
    fgOffsetX,
    fgOffsetY,
    composedPreviews,
  ]);

  const frameWidth = 1360;
  const frameHeight = Math.max(1180, height + 460);

  return (
    <div className="relative w-full h-full flex flex-col studio-canvas-bg overflow-hidden">
      {/* 顶部悬浮 Studio 画布控制胶囊 */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#12141c]/90 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.5)] text-[11px]">
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-200 font-medium">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              mirrorSrc ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-indigo-400'
            }`}
          />
          {mirrorSrc ? '真实 Steam 实时镜像' : '本地 1:1 主题沙盒'}
        </span>

        <div className="h-3.5 w-px bg-white/10 mx-0.5" />

        {/* 缩放档位 */}
        <div className="flex items-center gap-0.5">
          {[0.65, 0.78, 0.9, 1.0].map((z) => (
            <button
              key={z}
              onClick={() => onZoomChange(z)}
              className={`px-2 py-0.5 rounded-full transition ${
                Math.abs(previewZoom - z) < 0.03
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
            <div className="h-3.5 w-px bg-white/10 mx-0.5" />
            <button
              onMouseDown={() => setShowOriginal(true)}
              onMouseUp={() => setShowOriginal(false)}
              onMouseLeave={() => setShowOriginal(false)}
              className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full transition select-none ${
                showOriginal
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
              title="按住查看该账号原本未修改的 Steam 主页"
            >
              <Eye className="w-3 h-3" />
              按住对比原主页
            </button>
            <button
              onClick={onResetOverrides}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition"
              title="清除覆盖，恢复该账号真实展柜与背景"
            >
              <RotateCcw className="w-3 h-3" />
              还原
            </button>
          </>
        )}
      </div>

      {/* 主视口区域：框在中间，完全不遮挡两侧面板 */}
      {mirrorSrc ? (
        <div className="flex-1 overflow-auto pt-14 pb-8 px-6 flex justify-center items-start">
          <div
            style={{
              width: `${frameWidth * previewZoom}px`,
              height: `${frameHeight * previewZoom}px`,
            }}
            className="relative shrink-0 rounded-2xl overflow-hidden border border-white/12 shadow-[0_24px_80px_rgba(0,0,0,0.7)] bg-[#0b0d13]"
          >
            {!iframeReady && (
              <div className="absolute inset-0 z-20 bg-[#0b0d13]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 text-slate-300">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                <div className="text-xs font-medium">正在加载真实 Steam 主页与主题样式...</div>
                <div className="text-[11px] text-slate-500">保留原版透明主题、平铺/动态背景、头像框与展柜</div>
              </div>
            )}
            <iframe
              ref={iframeRef}
              src={mirrorSrc}
              title="Live Steam Profile Mirror"
              sandbox="allow-same-origin allow-scripts"
              style={{
                width: `${frameWidth}px`,
                height: `${frameHeight}px`,
                transform: `scale(${previewZoom})`,
                transformOrigin: 'top left',
              }}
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
            showcaseMode={showcaseMode}
            blendMode={blendMode}
            height={height}
            fgPreviewUrl={fgPreviewUrl}
            fgScale={fgScale}
            fgOffsetX={fgOffsetX}
            fgOffsetY={fgOffsetY}
            composedPreviews={composedPreviews}
            summaryBbcode={summaryBbcode}
            previewZoom={previewZoom}
          />
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#12141c]/90 border border-white/10 text-[11px] text-slate-400 flex items-center gap-1.5 shadow-xl">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            在顶部粘贴任意 Steam 个人资料链接，即可直接把他的真实主页 1:1 框进画布里实时编辑
          </div>
        </div>
      )}
    </div>
  );
};
