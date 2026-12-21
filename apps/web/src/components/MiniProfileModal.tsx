import React from 'react';
import { X, Upload, RotateCcw, ExternalLink, Sparkles } from 'lucide-react';
import { STEAM_LIMITS, type ProfileSnapshot } from '@steam-diy/steam-specs';
import type { PresetBackground } from '../lib/api';

interface MiniProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: ProfileSnapshot;
  displayName: string;
  avatarUrl: string | null;
  avatarFrameUrl: string | null;
  avatarFramePreset: string;
  miniBgUrl: string | null;
  fallbackBgUrl: string | null;
  presetBg: PresetBackground;
  onMiniBgChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearMiniBg: () => void;
}

const FRAME_RING_STYLES: Record<string, string> = {
  neon_cyan: 'border-[3px] border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.8)]',
  nebula_violet: 'border-[3px] border-purple-400 shadow-[0_0_18px_rgba(192,132,252,0.8)]',
  crimson_gold: 'border-[3px] border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.8)]',
  minimal_white: 'border-2 border-white/80 shadow-[0_0_12px_rgba(255,255,255,0.4)]',
};

export const MiniProfileModal: React.FC<MiniProfileModalProps> = ({
  open,
  onClose,
  profile,
  displayName,
  avatarUrl,
  avatarFrameUrl,
  avatarFramePreset,
  miniBgUrl,
  fallbackBgUrl,
  presetBg,
  onMiniBgChange,
  onClearMiniBg,
}) => {
  if (!open) return null;

  const effectiveBg = miniBgUrl || fallbackBgUrl || profile.background_url || '';
  const effectiveAvatar = avatarUrl || profile.avatar_url || '';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-2xl bg-[#11141d] border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-semibold text-white">迷你个人资料悬浮窗预览 (Mini-Profile)</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* 1:1 模拟 Steam 好友列表悬停卡片 */}
          <div
            className="relative w-[340px] mx-auto rounded-lg overflow-hidden border border-white/15 shadow-[0_18px_50px_rgba(0,0,0,0.8)]"
            style={
              effectiveBg
                ? {
                    backgroundImage: `url("${effectiveBg}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : { background: presetBg.css_gradient }
            }
          >
            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-[#0c1018]/92" />
            <div className="relative z-10 p-4 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="relative w-[78px] h-[78px] shrink-0 bg-slate-900/90 border border-cyan-400/50">
                  {effectiveAvatar ? (
                    <img src={effectiveAvatar} alt="avatar" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">184px</div>
                  )}
                  {avatarFrameUrl ? (
                    <img
                      src={avatarFrameUrl}
                      alt="frame"
                      className="absolute inset-0 w-full h-full scale-[1.22] object-contain pointer-events-none"
                    />
                  ) : avatarFramePreset !== 'original' && avatarFramePreset !== 'none' && FRAME_RING_STYLES[avatarFramePreset] ? (
                    <div className={`absolute -inset-1 rounded pointer-events-none ${FRAME_RING_STYLES[avatarFramePreset]}`} />
                  ) : profile.avatar_frame_url && avatarFramePreset === 'original' ? (
                    <img
                      src={profile.avatar_frame_url}
                      alt="frame"
                      className="absolute inset-0 w-full h-full scale-[1.22] object-contain pointer-events-none"
                    />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <div className="text-base font-medium text-[#66c0f4] truncate">{displayName || profile.persona_name}</div>
                  <div className="text-xs text-emerald-400 mt-0.5">当前在线</div>
                  {profile.location && <div className="text-[11px] text-slate-300/80 mt-1 truncate">{profile.location}</div>}
                </div>
              </div>

              <div className="rounded bg-black/45 border border-white/10 px-3 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full border-2 border-emerald-400 flex items-center justify-center text-xs font-semibold text-white">
                    {profile.level}
                  </div>
                  <span className="text-xs text-slate-200">Steam 等级 {profile.level}</span>
                </div>
                <span className="text-[10px] text-slate-400">640×570 规格</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            好友在 Steam 聊天列表或社区把鼠标悬停在你头像上时，会弹出这张迷你个人资料卡片。官方规格为 <code className="text-slate-200">640×570</code>（点数商店兑换，建议与主资料背景/头像框同色系搭配）。
          </p>

          <div className="flex items-center gap-2">
            <label className="flex-1 py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-cyan-300" />
              {miniBgUrl ? '更换试穿迷你背景图' : '上传试穿迷你背景图'}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  onMiniBgChange(e);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            {miniBgUrl && (
              <button
                type="button"
                onClick={onClearMiniBg}
                className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                还原
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={STEAM_LIMITS.MINIPROFILE_EDIT_URL}
              target="_blank"
              rel="noreferrer"
              className="py-2 px-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-[11px] font-medium text-indigo-200 flex items-center justify-center gap-1 transition"
            >
              Steam 迷你资料设置
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://store.steampowered.com/points/shop/c/miniprofilebackgrounds"
              target="_blank"
              rel="noreferrer"
              className="py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[11px] font-medium text-amber-200 flex items-center justify-center gap-1 transition"
            >
              点数商店挑选同款
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
