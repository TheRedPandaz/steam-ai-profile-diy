import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Upload,
  Search,
  Layers,
  Wand2,
  Sliders,
  FileCode2,
  Rocket,
  Store,
  User,
  LogOut,
  Link2,
  CheckCircle2,
} from 'lucide-react';
import type { ProfileSnapshot, ShowcaseMode } from '@steam-diy/steam-specs';
import {
  composeAndExport,
  fetchCurrentUser,
  fetchPresets,
  importSteamProfile,
  setStoredToken,
  type AuthUser,
  type BioTemplate,
  type CommunityTheme,
  type ComposeExportResponse,
  type PresetBackground,
} from './lib/api';
import { LiveSteamFrame } from './components/LiveSteamFrame';
import { BioStudio } from './components/BioStudio';
import { SyncExportPanel } from './components/SyncExportPanel';
import { ThemeWorkshop } from './components/ThemeWorkshop';
import { AuthModal } from './components/AuthModal';

const DEFAULT_PROFILE: ProfileSnapshot = {
  steam_id: '76561198870858542',
  persona_name: 'Zero./gg',
  location: 'Nanning, Guangxi, China',
  avatar_url: '',
  level: 41,
  summary_raw: '[h1]591512651个记录在案的 摸鱼封禁 | 信息[/h1]',
  background_url: '',
  is_transparent_theme: true,
  theme_name: 'GameProfile_Transparent',
  source: 'demo_preset',
};

const FALLBACK_PRESET: PresetBackground = {
  id: 'nebula-violet',
  name: '星云紫绿 · 透明主题风',
  tag: '二次元 / 透明融图',
  theme_name: 'GameProfile_Transparent',
  is_transparent_theme: true,
  accent_color: '#818cf8',
  secondary_color: '#34d399',
  css_gradient:
    'radial-gradient(circle at 20% 35%, rgba(16,185,129,0.55), transparent 45%), radial-gradient(circle at 78% 60%, rgba(192,38,211,0.6), transparent 50%), radial-gradient(circle at 50% 20%, rgba(59,7,100,0.9), #07050f 85%)',
  background_url: '',
};

export default function App() {
  const [presets, setPresets] = useState<PresetBackground[]>([FALLBACK_PRESET]);
  const [bioTemplates, setBioTemplates] = useState<BioTemplate[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('nebula-violet');

  const [profile, setProfile] = useState<ProfileSnapshot>(DEFAULT_PROFILE);
  const [steamQuery, setSteamQuery] = useState<string>('');
  const [mirrorUrl, setMirrorUrl] = useState<string | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string>('');

  // 展柜与 AI 融图参数
  const [showcaseMode, setShowcaseMode] = useState<ShowcaseMode>('featured');
  const [blendMode, setBlendMode] = useState<'baked' | 'transparent'>('baked');
  const [height, setHeight] = useState<number>(820);
  const [fgFile, setFgFile] = useState<File | null>(null);
  const [fgPreviewUrl, setFgPreviewUrl] = useState<string | null>(null);
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [fgScale, setFgScale] = useState<number>(1.0);
  const [fgOffsetX, setFgOffsetX] = useState<number>(0);
  const [fgOffsetY, setFgOffsetY] = useState<number>(0);
  const [enableCutout, setEnableCutout] = useState<boolean>(true);
  const [lightWrap, setLightWrap] = useState<number>(0.28);
  const [colorMatch, setColorMatch] = useState<number>(0.18);

  // 创意工坊、简介与导出
  const [rightTab, setRightTab] = useState<'workshop' | 'export' | 'bio'>('workshop');
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [overrideBgGradient, setOverrideBgGradient] = useState<string | null>(null);
  const [overrideSummary, setOverrideSummary] = useState<boolean>(false);
  const [summaryBbcode, setSummaryBbcode] = useState<string>(DEFAULT_PROFILE.summary_raw);
  const [exportFormat, setExportFormat] = useState<'png' | 'gif'>('png');
  const [patchHex21, setPatchHex21] = useState<boolean>(false);
  const [addParticles, setAddParticles] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportResult, setExportResult] = useState<ComposeExportResponse | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(0.78);

  // 用户账号
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cbToken = params.get('auth_token');
    if (cbToken) {
      setStoredToken(cbToken);
      window.history.replaceState({}, '', window.location.pathname);
    }
    fetchCurrentUser()
      .then((u) => setCurrentUser(u))
      .catch(() => {});

    fetchPresets()
      .then((data) => {
        if (data.backgrounds.length > 0) setPresets(data.backgrounds);
        setBioTemplates(data.bio_templates);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'STEAM_DIY_DOM_SNAPSHOT' && event.data.snapshot) {
        const snap = event.data.snapshot as ProfileSnapshot;
        setProfile(snap);
        if (snap.steam_id && snap.steam_id !== 'current_user') {
          setMirrorUrl(`https://steamcommunity.com/profiles/${snap.steam_id}`);
        }
        setExportResult(null);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const basePreset = presets.find((p) => p.id === selectedPresetId) || presets[0] || FALLBACK_PRESET;
  const currentPreset: PresetBackground = overrideBgGradient
    ? { ...basePreset, css_gradient: overrideBgGradient }
    : basePreset;

  const handleImportSteam = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = steamQuery.trim();
    if (!q) return;
    setImportLoading(true);
    setImportError('');
    try {
      const snap = await importSteamProfile(q);
      setProfile(snap);
      setMirrorUrl(q);
      // 导入新主页时默认先完整展示原主页，不强制覆盖其背景和简介
      setOverrideBgGradient(null);
      setOverrideSummary(false);
      setCustomBgUrl(null);
      setBgFile(null);
      setExportResult(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '导入失败');
    } finally {
      setImportLoading(false);
    }
  };

  const handleApplyTheme = (theme: CommunityTheme) => {
    setActiveThemeId(theme.id);
    setSelectedPresetId(theme.style.preset_id || 'nebula-violet');
    setOverrideBgGradient(theme.style.css_gradient || null);
    setShowcaseMode(theme.showcase.mode);
    setBlendMode(theme.showcase.blend_mode);
    setHeight(theme.showcase.height);
    setExportFormat(theme.showcase.export_format);
    setAddParticles(theme.showcase.add_particles ?? true);
    setPatchHex21(theme.showcase.patch_hex21 ?? false);
    setLightWrap(theme.style.light_wrap);
    setColorMatch(theme.style.color_match);
    if (theme.style.fg_scale !== undefined) setFgScale(theme.style.fg_scale);
    if (theme.style.fg_offset_x !== undefined) setFgOffsetX(theme.style.fg_offset_x);
    if (theme.style.fg_offset_y !== undefined) setFgOffsetY(theme.style.fg_offset_y);
    setProfile((prev) => ({
      ...prev,
      is_transparent_theme: theme.style.is_transparent_theme,
    }));
    if (theme.bio?.bbcode) {
      setSummaryBbcode(theme.bio.bbcode);
      setOverrideSummary(true);
    }
    setExportResult(null);
  };

  const buildCurrentThemeDraft = (): Partial<CommunityTheme> => ({
    showcase: {
      mode: showcaseMode,
      blend_mode: blendMode,
      height,
      export_format: exportFormat,
      add_particles: addParticles,
      patch_hex21: patchHex21,
    },
    style: {
      preset_id: selectedPresetId,
      background_url: profile.background_url || '',
      css_gradient: currentPreset.css_gradient,
      accent_color: currentPreset.accent_color,
      secondary_color: currentPreset.secondary_color,
      is_transparent_theme: profile.is_transparent_theme,
      light_wrap: lightWrap,
      color_match: colorMatch,
      fg_scale: fgScale,
      fg_offset_x: fgOffsetX,
      fg_offset_y: fgOffsetY,
    },
    bio: {
      template_id: 'custom',
      bbcode: summaryBbcode,
    },
  });

  const handleFgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFgFile(file);
    setFgPreviewUrl(URL.createObjectURL(file));
    setExportResult(null);
  };

  const handleBgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBgFile(file);
    setCustomBgUrl(URL.createObjectURL(file));
    setOverrideBgGradient(null);
    setExportResult(null);
  };

  const handleRunExport = async () => {
    setIsExporting(true);
    try {
      const fd = new FormData();
      fd.append('mode', showcaseMode);
      fd.append('blend_mode', blendMode);
      fd.append('export_format', exportFormat);
      fd.append('height', String(height));
      fd.append('fg_scale', String(fgScale));
      fd.append('fg_offset_x', String(fgOffsetX));
      fd.append('fg_offset_y', String(fgOffsetY));
      fd.append('enable_cutout', String(enableCutout));
      fd.append('light_wrap', String(lightWrap));
      fd.append('color_match', String(colorMatch));
      fd.append('patch_hex21', String(patchHex21));
      fd.append('add_particles', String(addParticles));
      fd.append('preset_id', selectedPresetId);
      fd.append('background_url', profile.background_url || '');
      fd.append('steam_id', profile.steam_id || 'unknown');
      fd.append('summary_bbcode', summaryBbcode);
      if (fgFile) fd.append('foreground_file', fgFile);
      if (bgFile) fd.append('background_file', bgFile);

      const res = await composeAndExport(fd);
      setExportResult(res);
    } catch (err) {
      alert(err instanceof Error ? err.message : '导出失败');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#090a0f] text-slate-100">
      {/* 顶部极简 Studio 工具栏：左品牌 · 中间实时 Steam URL 导入 · 右账号 */}
      <header className="h-14 shrink-0 border-b border-white/[0.07] bg-[#0e1017]/95 backdrop-blur-md px-4 flex items-center justify-between gap-4 z-40">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 via-violet-500 to-cyan-400 p-[1px] shadow-[0_0_20px_rgba(99,102,241,0.3)]">
            <div className="w-full h-full rounded-[11px] bg-[#0e1017] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-indigo-300" />
            </div>
          </div>
          <div>
            <div className="text-[13px] font-semibold tracking-tight text-white flex items-center gap-1.5">
              Steam Studio
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.07] text-slate-300">
                DIY
              </span>
            </div>
            <div className="text-[10px] text-slate-500">1:1 真实镜像 · AI 融图 · 创意工坊</div>
          </div>
        </div>

        {/* 中央：粘贴任意 Steam 主页链接直接框入中间画布 */}
        <form onSubmit={handleImportSteam} className="flex-1 max-w-xl flex items-center gap-1.5">
          <div className="relative flex-1">
            <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={steamQuery}
              onChange={(e) => setSteamQuery(e.target.value)}
              placeholder="粘贴任意 Steam 主页链接或 SteamID64，直接 1:1 框入画布实时预览..."
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.06] focus:bg-white/[0.07] border border-white/[0.08] focus:border-indigo-400/60 text-xs text-slate-100 placeholder:text-slate-500 outline-none transition"
            />
          </div>
          <button
            type="submit"
            disabled={importLoading}
            className="h-9 px-4 rounded-xl bg-white text-[#090a0f] hover:bg-slate-200 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            {importLoading ? '载入中...' : '加载主页'}
          </button>
        </form>

        {/* 右侧：登录 / 注册 */}
        <div className="flex items-center gap-2 shrink-0">
          {currentUser ? (
            <div className="flex items-center gap-1.5">
              <span className="h-8 px-3 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs text-slate-200 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-indigo-400" />
                {currentUser.username}
              </span>
              <button
                onClick={() => {
                  setStoredToken(null);
                  setCurrentUser(null);
                }}
                className="h-8 w-8 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] flex items-center justify-center text-slate-400 hover:text-white transition"
                title="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="h-8 px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-slate-100 flex items-center gap-1.5 transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-indigo-300" />
              登录 / 注册
            </button>
          )}
        </div>
      </header>

      {importError && (
        <div className="bg-rose-500/15 border-b border-rose-500/25 px-4 py-1.5 text-xs text-rose-200 text-center">
          {importError}
        </div>
      )}

      {/* 三栏主工作台 */}
      <div className="flex-1 min-h-0 flex">
        {/* 左栏：精致属性检查器 Inspector */}
        <aside className="w-[292px] shrink-0 border-r border-white/[0.07] bg-[#0e1017] overflow-y-auto p-4 space-y-5">
          {/* 当前已加载主页摘要 */}
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/[0.06] overflow-hidden shrink-0 border border-white/10 flex items-center justify-center text-xs text-slate-500">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="avatar" className="w-full h-full object-cover" />
              ) : (
                'ST'
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate flex items-center gap-1">
                {profile.persona_name}
                {mirrorUrl && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Lv.{profile.level} · {mirrorUrl ? '真实镜像已连接' : '本地演示模式'}
              </div>
            </div>
          </div>

          {/* 展柜与画布模式 */}
          <section className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              展柜布局与素材
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                onClick={() => {
                  setShowcaseMode('featured');
                  setExportResult(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  showcaseMode === 'featured' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                精选单图 630
              </button>
              <button
                onClick={() => {
                  setShowcaseMode('artwork_dual');
                  setExportResult(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  showcaseMode === 'artwork_dual' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                双联 506+100
              </button>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              <button
                onClick={() => {
                  setBlendMode('baked');
                  setExportResult(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  blendMode === 'baked' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                背景烘焙融图
              </button>
              <button
                onClick={() => {
                  setBlendMode('transparent');
                  setExportResult(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                  blendMode === 'transparent' ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                透明前景通道
              </button>
            </div>

            <label className="group flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-indigo-400/50 cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {fgFile ? fgFile.name : '替换展柜立绘 / 角色图'}
                </div>
                <div className="text-[10px] text-slate-500">上传后立刻实时覆盖到中间画布</div>
              </div>
              <input type="file" accept="image/*" onChange={handleFgChange} className="hidden" />
            </label>

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] cursor-pointer transition">
              <div className="w-8 h-8 rounded-lg bg-white/[0.05] text-slate-400 flex items-center justify-center shrink-0">
                <Upload className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-300 truncate">
                  {bgFile ? bgFile.name : '可选：覆盖自定义背景图'}
                </div>
                <div className="text-[10px] text-slate-500">默认沿用目标 Steam 主页原背景</div>
              </div>
              <input type="file" accept="image/*" onChange={handleBgChange} className="hidden" />
            </label>
          </section>

          {/* AI 抠图与光影融色 */}
          <section className="space-y-3.5 pt-4 border-t border-white/[0.07]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              AI 抠图与融色参数
            </div>

            <label className="flex items-center justify-between text-xs cursor-pointer py-1">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-indigo-400" />
                自动抠除背景底色
              </span>
              <input
                type="checkbox"
                checked={enableCutout}
                onChange={(e) => setEnableCutout(e.target.checked)}
                className="accent-indigo-500 w-3.5 h-3.5"
              />
            </label>

            <div className="space-y-3 text-[11px]">
              {[
                { label: '展柜高度', val: `${height} px`, min: 420, max: 1400, step: 10, value: height, set: setHeight },
                { label: '立绘缩放', val: `${Math.round(fgScale * 100)}%`, min: 0.4, max: 1.8, step: 0.05, value: fgScale, set: setFgScale },
                { label: '水平偏移 X', val: `${fgOffsetX} px`, min: -250, max: 250, step: 1, value: fgOffsetX, set: setFgOffsetX },
                { label: '垂直偏移 Y', val: `${fgOffsetY} px`, min: -250, max: 250, step: 1, value: fgOffsetY, set: setFgOffsetY },
                { label: 'Light Wrap 环境光', val: `${Math.round(lightWrap * 100)}%`, min: 0, max: 0.6, step: 0.02, value: lightWrap, set: setLightWrap },
                { label: '暗部背景色调贴合', val: `${Math.round(colorMatch * 100)}%`, min: 0, max: 0.45, step: 0.02, value: colorMatch, set: setColorMatch },
              ].map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex justify-between text-slate-400">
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
        </aside>

        {/* 中栏：真正 1:1 真实 Steam 主页镜像画布 */}
        <main className="flex-1 min-w-0 min-h-0">
          <LiveSteamFrame
            mirrorUrl={mirrorUrl}
            profile={profile}
            presetBg={currentPreset}
            customBgUrl={customBgUrl}
            overrideBgGradient={overrideBgGradient}
            overrideSummary={overrideSummary}
            showcaseMode={showcaseMode}
            blendMode={blendMode}
            height={height}
            fgPreviewUrl={fgPreviewUrl}
            fgScale={fgScale}
            fgOffsetX={fgOffsetX}
            fgOffsetY={fgOffsetY}
            composedPreviews={exportResult?.previews || []}
            summaryBbcode={summaryBbcode}
            previewZoom={previewZoom}
            onZoomChange={setPreviewZoom}
            onResetOverrides={() => {
              setFgFile(null);
              setFgPreviewUrl(null);
              setBgFile(null);
              setCustomBgUrl(null);
              setOverrideBgGradient(null);
              setOverrideSummary(false);
              setExportResult(null);
              setActiveThemeId(null);
            }}
          />
        </main>

        {/* 右栏：创意工坊 / 导出同步 / 整活简介 */}
        <aside className="w-[336px] shrink-0 border-l border-white/[0.07] bg-[#0e1017] flex flex-col">
          <div className="p-2.5 border-b border-white/[0.07]">
            <div className="grid grid-cols-3 p-1 rounded-xl bg-black/40 border border-white/[0.06]">
              {[
                { id: 'workshop', label: '创意工坊', icon: Store },
                { id: 'export', label: '导出同步', icon: Rocket },
                { id: 'bio', label: '整活简介', icon: FileCode2 },
              ].map((t) => {
                const Icon = t.icon;
                const active = rightTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setRightTab(t.id as 'workshop' | 'export' | 'bio')}
                    className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                      active ? 'bg-white/[0.12] text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {rightTab === 'workshop' ? (
              <ThemeWorkshop
                activeThemeId={activeThemeId}
                currentUser={currentUser}
                onRequireAuth={() => setAuthModalOpen(true)}
                onApplyTheme={handleApplyTheme}
                buildCurrentThemeDraft={buildCurrentThemeDraft}
              />
            ) : rightTab === 'export' ? (
              <SyncExportPanel
                exportFormat={exportFormat}
                onExportFormatChange={setExportFormat}
                patchHex21={patchHex21}
                onPatchHex21Change={setPatchHex21}
                addParticles={addParticles}
                onAddParticlesChange={setAddParticles}
                isExporting={isExporting}
                onRunExport={handleRunExport}
                result={exportResult}
              />
            ) : (
              <BioStudio
                templates={bioTemplates}
                value={summaryBbcode}
                onChange={(v) => {
                  setSummaryBbcode(v);
                  setOverrideSummary(true);
                }}
              />
            )}
          </div>
        </aside>
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(u) => setCurrentUser(u)}
      />
    </div>
  );
}
