import React, { useMemo } from 'react';
import type { ProfileSnapshot, ShowcaseMode, SteamThemeId } from '@steam-diy/steam-specs';
import type { PresetBackground } from '../lib/api';

interface SteamProfilePreviewProps {
  profile: ProfileSnapshot;
  presetBg: PresetBackground;
  customBgUrl: string | null;
  bgFitMode: 'original' | 'fullscreen';
  themeId: SteamThemeId;
  overridePersonaName: string;
  avatarOverrideUrl: string | null;
  avatarMatchBg: boolean;
  avatarScale: number;
  avatarOffsetX: number;
  avatarOffsetY: number;
  avatarFrameOverrideUrl: string | null;
  avatarFramePreset: string;
  customInfoBox: { enabled: boolean; title: string; body: string };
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

const MODE_LABELS: Record<ShowcaseMode, string> = {
  featured: '精选艺术作品展柜（Featured · 630px）',
  artwork_dual: '艺术作品展柜（双联 · 506+9+100px）',
  workshop_5: '创意工坊 5 连展柜（5×150px · 总宽 766px）',
  screenshot_4: '截图展柜（506px 主图 + 3×100px 侧格）',
  guide_4: '我的指南展柜（4×150px · 总宽 612px · ≤2MiB）',
};

const THEME_CARD_STYLES: Record<SteamThemeId, string> = {
  original: 'steam-glass-card',
  DefaultTheme: 'bg-[#1b2838]/92 border-x border-white/10',
  SummerTheme: 'bg-[#3e2618]/92 border-x border-amber-400/20',
  MidnightTheme: 'bg-[#0d142c]/93 border-x border-blue-400/20',
  SteelTheme: 'bg-[#222a35]/93 border-x border-slate-400/20',
  CosmicTheme: 'bg-[#1c1234]/92 border-x border-purple-400/20',
  DarkModeTheme: 'bg-[#0e0e10]/95 border-x border-white/10',
  GameProfile_Transparent: 'steam-glass-card',
};

const FRAME_RING_STYLES: Record<string, string> = {
  neon_cyan: 'border-[3px] border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.85)]',
  nebula_violet: 'border-[3px] border-purple-400 shadow-[0_0_22px_rgba(192,132,252,0.85)]',
  crimson_gold: 'border-[3px] border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.85)]',
  minimal_white: 'border-2 border-white/85 shadow-[0_0_14px_rgba(255,255,255,0.4)]',
};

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
    const cleaned = line
      .replace(/\[b\](.*?)\[\/b\]/gi, '«B:$1»')
      .replace(/\[i\](.*?)\[\/i\]/gi, '«I:$1»')
      .replace(/\[spoiler\](.*?)\[\/spoiler\]/gi, '«S:$1»')
      .replace(/\[\/?(?:h1|h2|h3|u|strike|noparse|hr|code|quote(?:=[^\]]+)?|url(?:=[^\]]+)?)\]/gi, '');

    const parts = cleaned.split(/(«[BIS]:.*?»)/g);
    return (
      <div key={idx} className="text-[13px] text-slate-300/90 leading-[19px] break-words whitespace-pre-wrap">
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
  bgFitMode,
  themeId,
  overridePersonaName,
  avatarOverrideUrl,
  avatarMatchBg,
  avatarScale,
  avatarOffsetX,
  avatarOffsetY,
  avatarFrameOverrideUrl,
  avatarFramePreset,
  customInfoBox,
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
        backgroundSize: bgFitMode === 'fullscreen' ? 'cover' : '1920px auto',
        backgroundRepeat: 'no-repeat',
      };
    }
    return {
      background: presetBg.css_gradient,
    };
  }, [effectiveBgImage, presetBg, bgFitMode]);

  const cardClass =
    themeId === 'original'
      ? profile.is_transparent_theme
        ? 'steam-glass-card'
        : 'steam-opaque-card'
      : THEME_CARD_STYLES[themeId];

  const displayName = overridePersonaName.trim() || profile.persona_name;
  const effectiveAvatar = avatarOverrideUrl || profile.avatar_url;

  const findSlice = (id: string) => composedPreviews.find((p) => p.id === id);

  const renderShowcaseBody = () => {
    if (showcaseMode === 'featured') {
      const featuredSlice = findSlice('featured_main');
      return (
        <div
          style={{ width: '630px', height: `${height}px` }}
          className={`relative overflow-hidden border border-white/15 ${
            blendMode === 'transparent' ? 'bg-transparent' : 'bg-black/40'
          }`}
        >
          {featuredSlice ? (
            <img src={featuredSlice.data_url} alt="featured" className="w-full h-full object-cover" />
          ) : fgPreviewUrl ? (
            <img
              src={fgPreviewUrl}
              alt="fg draft"
              style={{ transform: `translate(${fgOffsetX}px, ${fgOffsetY}px) scale(${fgScale})` }}
              className="w-full h-full object-contain transition-transform duration-75"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-sm gap-2 border border-dashed border-white/15">
              <span>上传立绘或横幅图（支持 PNG/JPG）</span>
              <span className="text-xs text-slate-500">630 × {height} px · 精选艺术作品长图</span>
            </div>
          )}
        </div>
      );
    }

    if (showcaseMode === 'artwork_dual') {
      const leftSlice = findSlice('artwork_left');
      const rightSlice = findSlice('artwork_right');
      const bgSize = `${Math.round(615 * fgScale)}px auto`;
      return (
        <div className="flex items-start gap-[9px]" style={{ width: '615px' }}>
          <div
            style={{ width: '506px', height: `${height}px` }}
            className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
          >
            {leftSlice ? (
              <img src={leftSlice.data_url} alt="left" className="w-full h-full object-cover" />
            ) : fgPreviewUrl ? (
              <div
                className="w-full h-full bg-no-repeat"
                style={{
                  backgroundImage: `url("${fgPreviewUrl}")`,
                  backgroundSize: bgSize,
                  backgroundPosition: `${fgOffsetX}px ${fgOffsetY}px`,
                }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">主图 506 × {height}</div>
            )}
          </div>
          <div
            style={{ width: '100px', height: `${height}px` }}
            className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
          >
            {rightSlice ? (
              <img src={rightSlice.data_url} alt="right" className="w-full h-full object-cover" />
            ) : fgPreviewUrl ? (
              <div
                className="w-full h-full bg-no-repeat"
                style={{
                  backgroundImage: `url("${fgPreviewUrl}")`,
                  backgroundSize: bgSize,
                  backgroundPosition: `${fgOffsetX - 515}px ${fgOffsetY}px`,
                }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-500 text-center px-1">
                右侧长条
                <br />
                100 × {height}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (showcaseMode === 'workshop_5') {
      const dispH = Math.min(height, 560);
      const totalW = Math.round(630 * fgScale);
      return (
        <div className="flex items-start gap-[4px]" style={{ width: '630px' }}>
          {[1, 2, 3, 4, 5].map((idx) => {
            const sl = findSlice(`workshop_${idx}`);
            return (
              <div
                key={idx}
                style={{ width: '122px', height: `${dispH}px` }}
                className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
              >
                {sl ? (
                  <img src={sl.data_url} alt={`w-${idx}`} className="w-full h-full object-cover" />
                ) : fgPreviewUrl ? (
                  <div
                    className="w-full h-full bg-no-repeat"
                    style={{
                      backgroundImage: `url("${fgPreviewUrl}")`,
                      backgroundSize: `${totalW}px auto`,
                      backgroundPosition: `${fgOffsetX - (idx - 1) * 126}px ${fgOffsetY}px`,
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[11px] text-slate-400">
                    <span>#{idx}</span>
                    <span className="text-[10px] text-slate-500">150px</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (showcaseMode === 'screenshot_4') {
      const dispH = Math.min(height, 640);
      const tileH = Math.max(60, Math.floor((dispH - 18) / 3));
      const bgSize = `${Math.round(615 * fgScale)}px auto`;
      const main = findSlice('screenshot_main');
      return (
        <div className="flex items-start gap-[9px]" style={{ width: '615px' }}>
          <div
            style={{ width: '506px', height: `${dispH}px` }}
            className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
          >
            {main ? (
              <img src={main.data_url} alt="sc-main" className="w-full h-full object-cover" />
            ) : fgPreviewUrl ? (
              <div
                className="w-full h-full bg-no-repeat"
                style={{
                  backgroundImage: `url("${fgPreviewUrl}")`,
                  backgroundSize: bgSize,
                  backgroundPosition: `${fgOffsetX}px ${fgOffsetY}px`,
                }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">截图主图 506 × {dispH}</div>
            )}
          </div>
          <div className="flex flex-col gap-[9px] w-[100px] shrink-0">
            {[1, 2, 3].map((idx) => {
              const sl = findSlice(`screenshot_side_${idx}`);
              return (
                <div
                  key={idx}
                  style={{ width: '100px', height: `${tileH}px` }}
                  className="relative overflow-hidden border border-white/15 bg-black/35"
                >
                  {sl ? (
                    <img src={sl.data_url} alt={`sc-${idx}`} className="w-full h-full object-cover" />
                  ) : fgPreviewUrl ? (
                    <div
                      className="w-full h-full bg-no-repeat"
                      style={{
                        backgroundImage: `url("${fgPreviewUrl}")`,
                        backgroundSize: bgSize,
                        backgroundPosition: `${fgOffsetX - 515}px ${fgOffsetY - (idx - 1) * (tileH + 9)}px`,
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">侧格 #{idx}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // guide_4: 4×150px
    const dispH = Math.min(height, 440);
    const totalW = Math.round(612 * fgScale);
    return (
      <div className="flex items-start gap-[4px]" style={{ width: '612px' }}>
        {[1, 2, 3, 4].map((idx) => {
          const sl = findSlice(`guide_${idx}`);
          return (
            <div
              key={idx}
              style={{ width: '150px', height: `${dispH}px` }}
              className="relative overflow-hidden border border-white/15 bg-black/35 shrink-0"
            >
              {sl ? (
                <img src={sl.data_url} alt={`g-${idx}`} className="w-full h-full object-cover" />
              ) : fgPreviewUrl ? (
                <div
                  className="w-full h-full bg-no-repeat"
                  style={{
                    backgroundImage: `url("${fgPreviewUrl}")`,
                    backgroundSize: `${totalW}px auto`,
                    backgroundPosition: `${fgOffsetX - (idx - 1) * 154}px ${fgOffsetY}px`,
                  }}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-[11px] text-slate-400">
                  <span>指南 #{idx}</span>
                  <span className="text-[10px] text-slate-500">150px · ≤2MiB</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="w-full h-full overflow-auto bg-[#07090e] flex justify-center py-6 px-4">
      <div
        style={{
          width: `${976 * previewZoom}px`,
          minHeight: `${(360 + height) * previewZoom}px`,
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

          {/* 顶部 Steam 伪导航栏 */}
          <div className="relative z-10 h-10 bg-[#171d25]/90 border-b border-white/10 px-6 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-5">
              <span>商店</span>
              <span>库</span>
              <span>社区</span>
              <span className="text-[#1a9fff] font-semibold tracking-wider uppercase underline underline-offset-4">
                {displayName}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              1:1 本地沙盒 · 976px 主容器 · {MODE_LABELS[showcaseMode]}
            </div>
          </div>

          {/* 976px Steam 核心个人资料容器 */}
          <div className={`relative z-10 w-[976px] mx-auto mt-0 ${cardClass} min-h-[960px] pb-8`}>
            {/* Header 区域 */}
            <div className="px-6 pt-6 pb-4 grid grid-cols-[166px_1fr_288px] gap-5 items-start">
              {/* 166x166 头像 + 头像框 */}
              <div
                className="relative w-[166px] h-[166px] bg-slate-900/80 border border-cyan-400/40 shadow-lg overflow-visible"
                style={
                  avatarMatchBg && !avatarOverrideUrl && effectiveBgImage
                    ? {
                        backgroundImage: `url("${effectiveBgImage}")`,
                        backgroundSize: '1920px auto',
                        backgroundPosition: '-498px -36px',
                      }
                    : undefined
                }
              >
                <div className="w-full h-full overflow-hidden">
                  {effectiveAvatar && !(avatarMatchBg && !avatarOverrideUrl) ? (
                    <img
                      src={effectiveAvatar}
                      alt="avatar"
                      style={{
                        transform: `translate(${avatarOffsetX}px, ${avatarOffsetY}px) scale(${avatarScale})`,
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : avatarMatchBg ? null : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">Avatar 184px</div>
                  )}
                </div>
                {avatarFrameOverrideUrl ? (
                  <img
                    src={avatarFrameOverrideUrl}
                    alt="frame"
                    className="absolute inset-0 w-full h-full scale-[1.22] object-contain pointer-events-none"
                  />
                ) : avatarFramePreset !== 'original' && avatarFramePreset !== 'none' && FRAME_RING_STYLES[avatarFramePreset] ? (
                  <div className={`absolute -inset-2 rounded-lg pointer-events-none ${FRAME_RING_STYLES[avatarFramePreset]}`} />
                ) : profile.avatar_frame_url && avatarFramePreset === 'original' ? (
                  <img
                    src={profile.avatar_frame_url}
                    alt="frame"
                    className="absolute inset-0 w-full h-full scale-[1.22] pointer-events-none"
                  />
                ) : null}
              </div>

              {/* 昵称、地区与简介 BBCode */}
              <div className="min-w-0 pt-1">
                <div className="text-2xl font-normal text-white tracking-tight flex items-center gap-2">
                  <span>{displayName}</span>
                  <span className="text-xs text-slate-400">▾</span>
                </div>
                {profile.location && <div className="text-xs text-slate-300/80 mt-1">{profile.location}</div>}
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
              <div className="w-[652px] shrink-0 space-y-3">
                {/* 可选自定义信息框展柜预览 */}
                {customInfoBox.enabled && (
                  <div className="rounded bg-black/30 border border-white/10 p-3.5 space-y-2">
                    <div className="text-sm font-medium text-[#66c0f4] border-b border-white/10 pb-1.5">
                      {customInfoBox.title || '自定义信息框'}
                    </div>
                    <div className="space-y-0.5">{renderSteamBbcode(customInfoBox.body || '')}</div>
                  </div>
                )}

                {/* 主图像展柜 */}
                <div className="rounded bg-black/25 border border-white/10 p-[11px]">
                  <div className="text-xs text-slate-300/80 mb-2 flex items-center justify-between">
                    <span>{MODE_LABELS[showcaseMode]}</span>
                    <span className="text-[11px] text-fuchsia-300/90">
                      {composedPreviews.length > 0 ? '已应用 AI 融图结果' : '实时草稿预览'}
                    </span>
                  </div>
                  {renderShowcaseBody()}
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
