import React, { useMemo } from 'react';
import type { ProfileSnapshot, ShowcaseMode } from '@steam-diy/steam-specs';
import type { PresetBackground } from '../lib/api';

interface SteamProfilePreviewProps {
  profile: ProfileSnapshot;
  presetBg: PresetBackground;
  customBgUrl: string | null;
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
}

/** 将 Steam 常用 BBCode 安全转换为预览 React 节点（无 dangerouslySetInnerHTML，防 XSS） */
function renderSteamBbcode(raw: string): React.ReactNode[] {
  const lines = raw.split('\n');
  return lines.map((line, idx) => {
    const h1Match = line.match(/^\[h1\](.*)\[\/h1\]$/i);
    if (h1Match) {
      return (
        <div key={idx} className="text-[17px] font-medium tracking-wide text-[#57cbde] leading-snug mb-1">
          {h1Match[1]}
        </div>
      );
    }
    // 清理基础标签做简洁富文本渲染
    const cleaned = line
      .replace(/\[b\](.*?)\[\/b\]/gi, '«B:$1»')
      .replace(/\[i\](.*?)\[\/i\]/gi, '«I:$1»')
      .replace(/\[spoiler\](.*?)\[\/spoiler\]/gi, '«S:$1»')
      .replace(/\[\/?(?:h1|h2|h3|u|strike|noparse|hr|url(?:=[^\]]+)?)\]/gi, '');

    const parts = cleaned.split(/(«[BIS]:.*?»)/g);
    return (
      <div key={idx} className="text-[13px] text-slate-300/90 leading-[18px] break-words">
        {parts.map((part, pIdx) => {
          if (part.startsWith('«B:') && part.endsWith('»')) {
            return (
              <strong key={pIdx} className="font-semibold text-white">
                {part.slice(3, -1)}
              </strong>
            );
          }
          if (part.startsWith('«I:') && part.endsWith('»')) {
            return (
              <em key={pIdx} className="italic text-slate-200">
                {part.slice(3, -1)}
              </em>
            );
          }
          if (part.startsWith('«S:') && part.endsWith('»')) {
            return (
              <span
                key={pIdx}
                className="bg-black/70 text-black hover:text-slate-100 transition-colors px-1 rounded cursor-pointer"
                title="鼠标悬停查看剧透"
              >
                {part.slice(3, -1)}
              </span>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </div>
    );
  });
}

export const SteamProfilePreview: React.FC<SteamProfilePreviewProps> = ({
  profile,
  presetBg,
  customBgUrl,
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
}) => {
  const effectiveBgImage = customBgUrl || profile.background_url || '';
  const bgStyle = useMemo<React.CSSProperties>(() => {
    if (effectiveBgImage) {
      return {
        backgroundImage: `url("${effectiveBgImage}")`,
        backgroundPosition: 'center top',
        backgroundSize: '1920px auto',
        backgroundRepeat: 'no-repeat',
      };
    }
    return {
      background: presetBg.css_gradient,
    };
  }, [effectiveBgImage, presetBg]);

  const cardClass = profile.is_transparent_theme ? 'steam-glass-card' : 'steam-opaque-card';
  const featuredSlice = composedPreviews.find((p) => p.id === 'featured_main');
  const leftSlice = composedPreviews.find((p) => p.id === 'artwork_left');
  const rightSlice = composedPreviews.find((p) => p.id === 'artwork_right');

  return (
    <div className="w-full h-full overflow-auto bg-[#07090e] flex justify-center py-6 px-4">
      <div
        style={{
          width: `${976 * previewZoom}px`,
          minHeight: `${(300 + height) * previewZoom}px`,
        }}
        className="relative shrink-0"
      >
        <div
          style={{
            width: '1240px',
            marginLeft: `${((976 - 1240) / 2) * previewZoom}px`,
            transform: `scale(${previewZoom})`,
            transformOrigin: 'top center',
            ...bgStyle,
          }}
          className="relative rounded-xl overflow-hidden shadow-2xl border border-white/10 pb-10"
        >
          {/* 动态背景视频层 */}
          {!customBgUrl && profile.background_video_url && (
            <video
              src={profile.background_video_url}
              autoPlay
              loop
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover object-top pointer-events-none"
            />
          )}

          {/* 顶部 Steam 伪导航栏，提升真实感 */}
          <div className="relative z-10 h-10 bg-[#171d25]/90 border-b border-white/10 px-6 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-5">
              <span>商店</span>
              <span>库</span>
              <span>社区</span>
              <span className="text-[#1a9fff] font-semibold tracking-wider uppercase underline underline-offset-4">
                {profile.persona_name}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              1:1 布局模拟 · 976px 主容器 · {showcaseMode === 'featured' ? '精选 630px' : '双联 506+9+100px'}
            </div>
          </div>

          {/* 976px Steam 核心个人资料容器 */}
          <div className={`relative z-10 w-[976px] mx-auto mt-0 ${cardClass} min-h-[960px] pb-8`}>
            {/* Header 区域（约 224px） */}
            <div className="px-6 pt-6 pb-4 grid grid-cols-[166px_1fr_288px] gap-5 items-start">
              {/* 166x166 头像 + 头像框 */}
              <div className="relative w-[166px] h-[166px] bg-slate-900/80 border border-cyan-400/40 shadow-lg">
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt="avatar" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                    Avatar 166px
                  </div>
                )}
                {profile.avatar_frame_url && (
                  <img
                    src={profile.avatar_frame_url}
                    alt="frame"
                    className="absolute inset-0 w-full h-full scale-[1.22] pointer-events-none"
                  />
                )}
              </div>

              {/* 昵称、地区与简介 BBCode */}
              <div className="min-w-0 pt-1">
                <div className="text-2xl font-normal text-white tracking-tight flex items-center gap-2">
                  <span>{profile.persona_name}</span>
                  <span className="text-xs text-slate-400">▾</span>
                </div>
                {profile.location && (
                  <div className="text-xs text-slate-300/80 mt-1">{profile.location}</div>
                )}
                <div className="mt-3 pr-2 max-h-[110px] overflow-hidden">
                  {renderSteamBbcode(summaryBbcode || profile.summary_raw || '暂无个人简介')}
                </div>
              </div>

              {/* 等级与徽章 */}
              <div className="pl-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full border-2 border-emerald-400 flex items-center justify-center text-sm font-semibold text-white">
                    {profile.level}
                  </div>
                  <span className="text-lg text-slate-200 font-light">级</span>
                </div>
                <div className="mt-3 rounded bg-black/35 border border-white/10 px-3 py-2 flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-gradient-to-br from-fuchsia-500/40 to-cyan-500/40 border border-white/15 flex items-center justify-center text-xs">
                    ★
                  </div>
                  <div className="text-xs">
                    <div className="text-slate-100 font-medium">Featured Badge</div>
                    <div className="text-slate-400">100 点经验值</div>
                  </div>
                </div>
                <div className="mt-3 inline-block px-3 py-1.5 rounded bg-white/10 text-xs text-slate-200 border border-white/10">
                  编辑个人资料
                </div>
              </div>
            </div>

            {/* 主体双列：左 652px 展柜列 + 右 288px 信息列 */}
            <div className="px-3 mt-2 flex gap-3 items-start">
              {/* 左列 652px */}
              <div className="w-[652px] shrink-0">
                <div className="rounded bg-black/25 border border-white/10 p-[11px]">
                  <div className="text-xs text-slate-300/80 mb-2 flex items-center justify-between">
                    <span>
                      {showcaseMode === 'featured'
                        ? '精选艺术作品展柜（Featured Artwork · 630px）'
                        : '艺术作品展柜（Artwork · 506px + 9px + 100px）'}
                    </span>
                    <span className="text-[11px] text-fuchsia-300/90">
                      {composedPreviews.length > 0 ? '已应用 AI 融图结果' : '实时草稿预览'}
                    </span>
                  </div>

                  {/* 展柜内容画布 */}
                  {showcaseMode === 'featured' ? (
                    <div
                      style={{ width: '630px', height: `${height}px` }}
                      className={`relative overflow-hidden border border-white/15 ${
                        blendMode === 'transparent' ? 'bg-transparent' : 'bg-black/40'
                      }`}
                    >
                      {featuredSlice ? (
                        <img
                          src={featuredSlice.data_url}
                          alt="featured preview"
                          className="w-full h-full object-cover"
                        />
                      ) : fgPreviewUrl ? (
                        <img
                          src={fgPreviewUrl}
                          alt="fg draft"
                          style={{
                            transform: `translate(${fgOffsetX}px, ${fgOffsetY}px) scale(${fgScale})`,
                          }}
                          className="w-full h-full object-contain transition-transform duration-75"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-sm gap-2 border border-dashed border-white/15">
                          <span>上传你的角色立绘（支持 PNG/JPG）</span>
                          <span className="text-xs text-slate-500">
                            630 × {height} px · 自动抠图 + Light Wrap 环境光融色
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-start gap-[9px]" style={{ width: '615px' }}>
                      {/* 506px 主图 */}
                      <div
                        style={{ width: '506px', height: `${height}px` }}
                        className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
                      >
                        {leftSlice ? (
                          <img src={leftSlice.data_url} alt="left" className="w-full h-full object-cover" />
                        ) : fgPreviewUrl ? (
                          <img
                            src={fgPreviewUrl}
                            alt="left draft"
                            style={{
                              transform: `translate(${fgOffsetX}px, ${fgOffsetY}px) scale(${fgScale})`,
                            }}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                            主图 506 × {height}
                          </div>
                        )}
                      </div>
                      {/* 100px 侧图 */}
                      <div
                        style={{ width: '100px', height: `${height}px` }}
                        className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
                      >
                        {rightSlice ? (
                          <img src={rightSlice.data_url} alt="right" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-500 text-center px-1">
                            侧栏
                            <br />
                            100 × {height}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 右列 288px */}
              <div className="w-[288px] shrink-0 rounded bg-black/35 backdrop-blur-md border border-white/10 p-3.5 text-sm text-slate-300 space-y-4">
                <div className="text-[#57cbde] text-base font-normal">当前在线</div>
                <div>
                  <div className="text-slate-300 text-xs mb-2">
                    徽章 <span className="text-lg text-white font-light ml-1">48</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {['8', '2026', '25+', '★'].map((b) => (
                      <div
                        key={b}
                        className="aspect-square rounded bg-white/10 border border-white/10 flex items-center justify-center text-xs text-slate-200"
                      >
                        {b}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2 text-xs text-slate-300/90 pt-2 border-t border-white/10">
                  {[
                    ['游戏', '26'],
                    ['库存', ''],
                    ['截图', '10'],
                    ['创意工坊物品', '15'],
                    ['艺术作品', '3'],
                    ['组', '8'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between">
                      <span>{k}</span>
                      <span className="text-slate-400 text-sm">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
