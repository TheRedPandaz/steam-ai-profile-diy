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
  ZoomIn,
  ZoomOut,
  Store,
  User,
  LogOut,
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
import { SteamProfilePreview } from './components/SteamProfilePreview';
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
  accent_color: '#a855f7',
  secondary_color: '#10b981',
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

  // 导出、简介与创意工坊
  const [rightTab, setRightTab] = useState<'workshop' | 'export' | 'bio'>('workshop');
  const [activeThemeId, setActiveThemeId] = useState<string | null>('nebula-rei-transparent');
  const [customGradientOverride, setCustomGradientOverride] = useState<string | null>(null);
  const [summaryBbcode, setSummaryBbcode] = useState<string>(DEFAULT_PROFILE.summary_raw);
  const [exportFormat, setExportFormat] = useState<'png' | 'gif'>('png');
  const [patchHex21, setPatchHex21] = useState<boolean>(false);
  const [addParticles, setAddParticles] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportResult, setExportResult] = useState<ComposeExportResponse | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(0.72);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    // 处理 Steam OpenID 回调携带的 ?auth_token=...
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

  // 监听来自 Chrome/Edge MV3 扩展的真实主页快照导入
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'STEAM_DIY_DOM_SNAPSHOT' && event.data.snapshot) {
        const snap = event.data.snapshot as ProfileSnapshot;
        setProfile(snap);
        if (snap.summary_raw) setSummaryBbcode(snap.summary_raw);
        setExportResult(null);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const basePreset = presets.find((p) => p.id === selectedPresetId) || presets[0] || FALLBACK_PRESET;
  const currentPreset: PresetBackground = customGradientOverride
    ? { ...basePreset, css_gradient: customGradientOverride }
    : basePreset;

  const handleApplyTheme = (theme: CommunityTheme) => {
    setActiveThemeId(theme.id);
    setSelectedPresetId(theme.style.preset_id || 'nebula-violet');
    setCustomGradientOverride(theme.style.css_gradient || null);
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
      background_url: theme.style.background_url || prev.background_url,
    }));
    if (theme.bio?.bbcode) setSummaryBbcode(theme.bio.bbcode);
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

  const handleImportSteam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!steamQuery.trim()) return;
    setImportLoading(true);
    setImportError('');
    try {
      const snap = await importSteamProfile(steamQuery);
      setProfile(snap);
      if (snap.summary_raw) setSummaryBbcode(snap.summary_raw);
      setExportResult(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '导入失败');
    } finally {
      setImportLoading(false);
    }
  };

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
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0b0e14] text-slate-100">
      {/* 顶部栏 */}
      <header className="h-13 shrink-0 border-b border-white/10 bg-[#10141d] px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-fuchsia-500 to-cyan-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight">Steam AI 个人资料主题 DIY</div>
            <div className="text-[11px] text-slate-400">
              1:1 实时预览 · AI 抠图与 Light Wrap 融色 · ≤5MiB 合规导出 · MV3 零密码一键替换
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setPreviewZoom((z) => Math.max(0.45, Number((z - 0.08).toFixed(2))))}
            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-slate-300"
            title="缩小预览"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs text-slate-400 w-12 text-center">{Math.round(previewZoom * 100)}%</span>
          <button
            onClick={() => setPreviewZoom((z) => Math.min(1.0, Number((z + 0.08).toFixed(2))))}
            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-slate-300"
            title="放大预览"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-white/10 mx-1" />

          {currentUser ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-200 flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                <User className="w-3.5 h-3.5 text-fuchsia-400" />
                {currentUser.username}
              </span>
              <button
                onClick={() => {
                  setStoredToken(null);
                  setCurrentUser(null);
                }}
                className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white"
                title="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-fuchsia-600/85 hover:bg-fuchsia-500 text-xs font-medium text-white flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5" />
              登录 / 注册
            </button>
          )}
        </div>
      </header>

      {/* 三栏主工作区 */}
      <div className="flex-1 min-h-0 flex">
        {/* 左栏：Steam 导入 + 素材与融图调节 */}
        <aside className="w-[310px] shrink-0 border-r border-white/10 bg-[#0e121a] overflow-y-auto p-4 space-y-5">
          {/* 1. Steam 主页导入 */}
          <section className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-cyan-400" />
              1. 导入你的 Steam 主页
            </div>
            <form onSubmit={handleImportSteam} className="flex gap-1.5">
              <input
                type="text"
                value={steamQuery}
                onChange={(e) => setSteamQuery(e.target.value)}
                placeholder="SteamID64 或主页链接"
                className="flex-1 min-w-0 rounded-lg bg-black/50 border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={importLoading}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-medium text-white shrink-0"
              >
                {importLoading ? '拉取中' : '导入'}
              </button>
            </form>
            {importError && <div className="text-[11px] text-rose-300 bg-rose-500/10 rounded p-2">{importError}</div>}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-400">透明主题卡片（如 Dying Light 2）</span>
              <input
                type="checkbox"
                checked={profile.is_transparent_theme}
                onChange={(e) => setProfile({ ...profile, is_transparent_theme: e.target.checked })}
                className="accent-fuchsia-500"
              />
            </div>

            {/* 内置主题背景快选 */}
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              {presets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedPresetId(p.id);
                    setCustomBgUrl(null);
                    setBgFile(null);
                    setProfile((prev) => ({
                      ...prev,
                      background_url: '',
                      background_video_url: '',
                      is_transparent_theme: p.is_transparent_theme,
                    }));
                    setExportResult(null);
                  }}
                  className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition ${
                    selectedPresetId === p.id && !customBgUrl && !profile.background_url
                      ? 'border-fuchsia-400 bg-fuchsia-500/15'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className="w-8 h-8 rounded shrink-0" style={{ background: p.css_gradient }} />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-400">{p.tag}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* 2. 展柜模式与素材上传 */}
          <section className="space-y-2.5 pt-3 border-t border-white/10">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-fuchsia-400" />
              2. 展柜规格与立绘素材
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  setShowcaseMode('featured');
                  setExportResult(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-xs border ${
                  showcaseMode === 'featured'
                    ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                精选单图 630px
              </button>
              <button
                onClick={() => {
                  setShowcaseMode('artwork_dual');
                  setExportResult(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-xs border ${
                  showcaseMode === 'artwork_dual'
                    ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                双联 506+9+100
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  setBlendMode('baked');
                  setExportResult(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-[11px] border ${
                  blendMode === 'baked'
                    ? 'bg-cyan-500/20 border-cyan-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                背景烘焙融图（推荐）
              </button>
              <button
                onClick={() => {
                  setBlendMode('transparent');
                  setExportResult(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-[11px] border ${
                  blendMode === 'transparent'
                    ? 'bg-cyan-500/20 border-cyan-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                透明前景通道
              </button>
            </div>

            <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-fuchsia-400/50 bg-fuchsia-500/10 hover:bg-fuchsia-500/15 cursor-pointer text-xs text-fuchsia-200">
              <Upload className="w-4 h-4" />
              <span>{fgFile ? `已选立绘：${fgFile.name}` : '上传角色立绘（PNG/JPG/WebP）'}</span>
              <input type="file" accept="image/*" onChange={handleFgChange} className="hidden" />
            </label>

            <label className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-dashed border-white/20 bg-white/5 hover:bg-white/10 cursor-pointer text-[11px] text-slate-300">
              <Upload className="w-3.5 h-3.5" />
              <span>{bgFile ? `自定义背景：${bgFile.name}` : '可选：上传自定义 1920 背景图'}</span>
              <input type="file" accept="image/*" onChange={handleBgChange} className="hidden" />
            </label>
          </section>

          {/* 3. AI 抠图与融色精调 */}
          <section className="space-y-3 pt-3 border-t border-white/10">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              3. AI 抠图与环境光融色
            </div>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-300 flex items-center gap-1">
                <Wand2 className="w-3.5 h-3.5 text-fuchsia-400" />
                自动抠除纯色/背景底
              </span>
              <input
                type="checkbox"
                checked={enableCutout}
                onChange={(e) => setEnableCutout(e.target.checked)}
                className="accent-fuchsia-500"
              />
            </label>

            <div className="space-y-2 text-[11px] text-slate-400">
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>展柜高度</span>
                  <span className="text-slate-200">{height} px</span>
                </div>
                <input
                  type="range"
                  min={420}
                  max={1400}
                  step={10}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full accent-fuchsia-500"
                />
              </div>
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>立绘缩放</span>
                  <span className="text-slate-200">{Math.round(fgScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.8}
                  step={0.05}
                  value={fgScale}
                  onChange={(e) => setFgScale(Number(e.target.value))}
                  className="w-full accent-fuchsia-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>水平偏移 X</span>
                    <span className="text-slate-200">{fgOffsetX}</span>
                  </div>
                  <input
                    type="range"
                    min={-250}
                    max={250}
                    value={fgOffsetX}
                    onChange={(e) => setFgOffsetX(Number(e.target.value))}
                    className="w-full accent-cyan-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>垂直偏移 Y</span>
                    <span className="text-slate-200">{fgOffsetY}</span>
                  </div>
                  <input
                    type="range"
                    min={-250}
                    max={250}
                    value={fgOffsetY}
                    onChange={(e) => setFgOffsetY(Number(e.target.value))}
                    className="w-full accent-cyan-500"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>Light Wrap 边缘环境光</span>
                  <span className="text-slate-200">{Math.round(lightWrap * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.02}
                  value={lightWrap}
                  onChange={(e) => setLightWrap(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
              <div>
                <div className="flex justify-between mb-0.5">
                  <span>暗部背景色调贴合</span>
                  <span className="text-slate-200">{Math.round(colorMatch * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.45}
                  step={0.02}
                  value={colorMatch}
                  onChange={(e) => setColorMatch(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>
          </section>
        </aside>

        {/* 中栏：1:1 Steam 个人资料实时模拟器 */}
        <main className="flex-1 min-w-0 min-h-0">
          <SteamProfilePreview
            profile={profile}
            presetBg={currentPreset}
            customBgUrl={customBgUrl}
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
          />
        </main>

        {/* 右栏：创意工坊 & 导出同步 & 整活简介工作室 */}
        <aside className="w-[340px] shrink-0 border-l border-white/10 bg-[#0e121a] flex flex-col">
          <div className="grid grid-cols-3 border-b border-white/10">
            <button
              onClick={() => setRightTab('workshop')}
              className={`py-3 text-xs font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'workshop'
                  ? 'border-fuchsia-500 text-white bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              创意工坊
            </button>
            <button
              onClick={() => setRightTab('export')}
              className={`py-3 text-xs font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'export'
                  ? 'border-emerald-400 text-white bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Rocket className="w-3.5 h-3.5" />
              导出同步
            </button>
            <button
              onClick={() => setRightTab('bio')}
              className={`py-3 text-xs font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                rightTab === 'bio'
                  ? 'border-cyan-400 text-white bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              整活简介
            </button>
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
              <BioStudio templates={bioTemplates} value={summaryBbcode} onChange={setSummaryBbcode} />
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
