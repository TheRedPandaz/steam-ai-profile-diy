import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Search,
  Store,
  Rocket,
  User,
  LogOut,
  Link2,
  Palette,
  CheckCircle2,
} from 'lucide-react';
import type { ProfileSnapshot, ShowcaseMode, SteamThemeId } from '@steam-diy/steam-specs';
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
  type InfoBoxTemplate,
  type PresetBackground,
} from './lib/api';
import { LiveSteamFrame } from './components/LiveSteamFrame';
import {
  ElementInspector,
  type DetectedSteamPart,
  type ShowcaseSlotConfig,
} from './components/ElementInspector';
import { WorkshopPage } from './components/WorkshopPage';
import { SyncExportPanel } from './components/SyncExportPanel';
import { AuthModal } from './components/AuthModal';
import { MiniProfileModal } from './components/MiniProfileModal';

type NavPage = 'studio' | 'workshop' | 'sync';

const FEATURED_REFERENCE_PROFILES = [
  { label: 'ntrue', tag: '5连工坊+透明', url: 'https://steamcommunity.com/id/ntrue' },
  { label: 'stuff', tag: '双联+多展柜', url: 'https://steamcommunity.com/profiles/76561198088300620' },
  { label: 'Apr', tag: '极简暗黑', url: 'https://steamcommunity.com/id/Apr48' },
];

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

function makeDefaultShowcaseConfig(mode: ShowcaseMode = 'featured'): ShowcaseSlotConfig {
  const defaultHeights: Record<ShowcaseMode, number> = {
    featured: 820,
    artwork_dual: 820,
    workshop_5: 320,
    screenshot_4: 480,
    guide_4: 280,
  };
  return {
    mode,
    blendMode: 'baked',
    height: defaultHeights[mode],
    fgFile: null,
    fgPreviewUrl: null,
    fgScale: 1.0,
    fgOffsetX: 0,
    fgOffsetY: 0,
    enableCutout: true,
    lightWrap: 0.28,
    colorMatch: 0.18,
  };
}

export default function App() {
  const [navPage, setNavPage] = useState<NavPage>('studio');

  const [presets, setPresets] = useState<PresetBackground[]>([FALLBACK_PRESET]);
  const [bioTemplates, setBioTemplates] = useState<BioTemplate[]>([]);
  const [infoBoxTemplates, setInfoBoxTemplates] = useState<InfoBoxTemplate[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('nebula-violet');

  const [profile, setProfile] = useState<ProfileSnapshot>(DEFAULT_PROFILE);
  const [steamQuery, setSteamQuery] = useState<string>('');
  const [mirrorUrl, setMirrorUrl] = useState<string | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string>('');

  // 元素识别与选中状态
  const [detectedParts, setDetectedParts] = useState<DetectedSteamPart[]>([]);
  const [selectedPartId, setSelectedPartId] = useState<string | null>('showcase_default');
  const [scrollRequestNonce, setScrollRequestNonce] = useState<number>(0);

  // 多展柜独立 DIY 状态映射
  const [showcaseConfigs, setShowcaseConfigs] = useState<Record<string, ShowcaseSlotConfig>>({
    showcase_default: makeDefaultShowcaseConfig('featured'),
  });
  const [activeShowcaseId, setActiveShowcaseId] = useState<string>('showcase_default');
  const [composedPreviewsBySlot, setComposedPreviewsBySlot] = useState<
    Record<string, Array<{ id: string; data_url: string; width: number; height: number }>>
  >({});

  // 背景与主题皮肤
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [overrideBgGradient, setOverrideBgGradient] = useState<string | null>(null);
  const [bgFitMode, setBgFitMode] = useState<'original' | 'fullscreen'>('original');
  const [themeId, setThemeId] = useState<SteamThemeId>('original');

  // 头像、头像框与迷你资料卡
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarOverrideUrl, setAvatarOverrideUrl] = useState<string | null>(null);
  const [avatarMatchBg, setAvatarMatchBg] = useState<boolean>(false);
  const [avatarScale, setAvatarScale] = useState<number>(1.0);
  const [avatarOffsetX, setAvatarOffsetX] = useState<number>(0);
  const [avatarOffsetY, setAvatarOffsetY] = useState<number>(0);

  const [avatarFrameFile, setAvatarFrameFile] = useState<File | null>(null);
  const [avatarFrameOverrideUrl, setAvatarFrameOverrideUrl] = useState<string | null>(null);
  const [avatarFramePreset, setAvatarFramePreset] = useState<string>('original');

  const [miniProfileOpen, setMiniProfileOpen] = useState<boolean>(false);
  const [miniBgUrl, setMiniBgUrl] = useState<string | null>(null);

  // 昵称、简介与自定义信息框
  const [overridePersonaName, setOverridePersonaName] = useState<string>('');
  const [overrideSummary, setOverrideSummary] = useState<boolean>(false);
  const [originalSummaryText, setOriginalSummaryText] = useState<string>(DEFAULT_PROFILE.summary_raw);
  const [summaryBbcode, setSummaryBbcode] = useState<string>(DEFAULT_PROFILE.summary_raw);
  const [customInfoBox, setCustomInfoBox] = useState<{
    enabled: boolean;
    targetPartId: string;
    title: string;
    body: string;
  }>({
    enabled: false,
    targetPartId: 'custom_info_box',
    title: '✦ ABOUT ME // PROFILE CARD',
    body: '[h1]WELCOME TO MY STEAM SPACE[/h1]\n◈ [b]常驻游戏：[/b]CS2 · Cyberpunk 2077 · Elden Ring\n◈ [b]个性签名：[/b][i]星云之下，保持热爱。[/i]',
  });

  // 主题创意工坊与导出
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<'png' | 'gif'>('png');
  const [patchHex21, setPatchHex21] = useState<boolean>(false);
  const [addParticles, setAddParticles] = useState<boolean>(true);
  const [workshopSpacer100px, setWorkshopSpacer100px] = useState<boolean>(false);
  const [includeAvatar184, setIncludeAvatar184] = useState<boolean>(false);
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
        if (data.info_box_templates) setInfoBoxTemplates(data.info_box_templates);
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

  const handlePartsDetected = useCallback((parts: DetectedSteamPart[]) => {
    setDetectedParts(parts);

    const imageParts = parts.filter((p) => p.showcaseKind === 'image_showcase');
    if (imageParts.length > 0) {
      setShowcaseConfigs((prev) => {
        const next = { ...prev };
        imageParts.forEach((p) => {
          if (!next[p.id]) {
            const m = (p.defaultShowcaseMode && p.defaultShowcaseMode !== 'custom_info_box'
              ? p.defaultShowcaseMode
              : 'featured') as ShowcaseMode;
            next[p.id] = makeDefaultShowcaseConfig(m);
          }
        });
        return next;
      });
      setActiveShowcaseId((prev) => (imageParts.some((p) => p.id === prev) ? prev : imageParts[0].id));
      setSelectedPartId((prev) => (prev && parts.some((p) => p.id === prev) ? prev : imageParts[0].id));
    } else if (parts[0]) {
      setSelectedPartId((prev) => prev || parts[0].id);
    }

    const sumPart = parts.find((p) => p.id === 'summary');
    if (sumPart) {
      const realText = sumPart.textPreview || '';
      setOriginalSummaryText(realText);
      setOverrideSummary((isOverridden) => {
        if (!isOverridden) setSummaryBbcode(realText);
        return isOverridden;
      });
    }
  }, []);

  const syncSelectedPart = useCallback(
    (partId: string, fromListClick: boolean) => {
      setSelectedPartId(partId);
      if (fromListClick) setScrollRequestNonce((n) => n + 1);

      const targetPart = detectedParts.find((p) => p.id === partId);
      if (targetPart?.showcaseKind === 'info_box' && partId !== 'custom_info_box') {
        setCustomInfoBox((prev) =>
          prev.targetPartId === partId
            ? prev
            : {
                enabled: false,
                targetPartId: partId,
                title: targetPart.title.replace(/\s+#\d+$/, ''),
                body: targetPart.textPreview || prev.body,
              }
        );
        return;
      }

      if (targetPart?.showcaseKind === 'image_showcase' || (partId.startsWith('showcase_') && targetPart?.editable)) {
        setActiveShowcaseId(partId);
        const defMode = (targetPart?.defaultShowcaseMode && targetPart.defaultShowcaseMode !== 'custom_info_box'
          ? targetPart.defaultShowcaseMode
          : 'featured') as ShowcaseMode;
        setShowcaseConfigs((prev) => (prev[partId] ? prev : { ...prev, [partId]: makeDefaultShowcaseConfig(defMode) }));
      }
    },
    [detectedParts]
  );

  const handleElementSelected = useCallback(
    (part: DetectedSteamPart) => {
      syncSelectedPart(part.id, false);
    },
    [syncSelectedPart]
  );

  const activeShowcaseConfig = showcaseConfigs[activeShowcaseId] || makeDefaultShowcaseConfig('featured');

  const updateShowcaseConfig = (partId: string, patch: Partial<ShowcaseSlotConfig>) => {
    setShowcaseConfigs((prev) => {
      const cur = prev[partId] || makeDefaultShowcaseConfig('featured');
      const next = { ...cur, ...patch };
      if (patch.mode && patch.mode !== cur.mode && patch.height === undefined) {
        const defaultH: Record<ShowcaseMode, number> = {
          featured: 820,
          artwork_dual: 820,
          workshop_5: 320,
          screenshot_4: 480,
          guide_4: 280,
        };
        next.height = defaultH[patch.mode];
      }
      return { ...prev, [partId]: next };
    });
    setComposedPreviewsBySlot((prev) => {
      const copy = { ...prev };
      delete copy[partId];
      return copy;
    });
    setExportResult(null);
  };

  const handleShowcaseFgChange = (partId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    updateShowcaseConfig(partId, {
      fgFile: file,
      fgPreviewUrl: URL.createObjectURL(file),
    });
  };

  const handleClearShowcaseFg = (partId: string) => {
    updateShowcaseConfig(partId, { fgFile: null, fgPreviewUrl: null });
  };

  const basePreset = presets.find((p) => p.id === selectedPresetId) || presets[0] || FALLBACK_PRESET;
  const currentPreset: PresetBackground = overrideBgGradient
    ? { ...basePreset, css_gradient: overrideBgGradient }
    : basePreset;

  const resetAllOverrides = () => {
    setShowcaseConfigs((prev) => {
      const next: Record<string, ShowcaseSlotConfig> = {};
      Object.entries(prev).forEach(([k, v]) => {
        next[k] = { ...v, fgFile: null, fgPreviewUrl: null };
      });
      return next;
    });
    setComposedPreviewsBySlot({});
    setBgFile(null);
    setCustomBgUrl(null);
    setOverrideBgGradient(null);
    setBgFitMode('original');
    setThemeId('original');
    setAvatarFile(null);
    setAvatarOverrideUrl(null);
    setAvatarMatchBg(false);
    setAvatarFrameFile(null);
    setAvatarFrameOverrideUrl(null);
    setAvatarFramePreset('original');
    setOverridePersonaName('');
    setOverrideSummary(false);
    setSummaryBbcode(originalSummaryText);
    setCustomInfoBox((prev) => ({ ...prev, enabled: false }));
    setExportResult(null);
    setActiveThemeId(null);
  };

  const loadSteamUrl = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    setSteamQuery(q);
    setImportLoading(true);
    setImportError('');
    setMirrorUrl(q);
    setDetectedParts([]);
    setSelectedPartId(null);
    setScrollRequestNonce(0);
    setShowcaseConfigs({});
    setComposedPreviewsBySlot({});
    setBgFile(null);
    setCustomBgUrl(null);
    setOverrideBgGradient(null);
    setBgFitMode('original');
    setThemeId('original');
    setAvatarFile(null);
    setAvatarOverrideUrl(null);
    setAvatarMatchBg(false);
    setAvatarFrameFile(null);
    setAvatarFrameOverrideUrl(null);
    setAvatarFramePreset('original');
    setOverridePersonaName('');
    setOverrideSummary(false);
    setOriginalSummaryText('');
    setSummaryBbcode('');
    setCustomInfoBox((prev) => ({ ...prev, enabled: false, targetPartId: 'custom_info_box' }));
    setExportResult(null);
    setNavPage('studio');
    try {
      const snap = await importSteamProfile(q);
      setProfile(snap);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '元数据补充失败（真实镜像仍可预览）');
    } finally {
      setImportLoading(false);
    }
  };

  const handleImportSteam = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadSteamUrl(steamQuery);
  };

  const applyThemeConfig = (theme: CommunityTheme) => {
    setActiveThemeId(theme.id);
    setSelectedPresetId(theme.style.preset_id || 'nebula-violet');
    setOverrideBgGradient(theme.style.css_gradient || null);
    setThemeId(theme.style.is_transparent_theme ? 'GameProfile_Transparent' : 'DarkModeTheme');
    updateShowcaseConfig(activeShowcaseId, {
      mode: theme.showcase.mode,
      blendMode: theme.showcase.blend_mode,
      height: theme.showcase.height,
      lightWrap: theme.style.light_wrap,
      colorMatch: theme.style.color_match,
      fgScale: theme.style.fg_scale ?? 1.0,
      fgOffsetX: theme.style.fg_offset_x ?? 0,
      fgOffsetY: theme.style.fg_offset_y ?? 0,
    });
    setExportFormat(theme.showcase.export_format);
    setAddParticles(theme.showcase.add_particles ?? true);
    setPatchHex21(theme.showcase.patch_hex21 ?? false);
    setProfile((prev) => ({
      ...prev,
      is_transparent_theme: theme.style.is_transparent_theme,
    }));
    if (theme.bio?.bbcode) {
      setSummaryBbcode(theme.bio.bbcode);
      setOverrideSummary(true);
    }
    setExportResult(null);
    setNavPage('studio');
  };

  const buildCurrentThemeDraft = (): Partial<CommunityTheme> => ({
    showcase: {
      mode: activeShowcaseConfig.mode,
      blend_mode: activeShowcaseConfig.blendMode,
      height: activeShowcaseConfig.height,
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
      is_transparent_theme: themeId === 'GameProfile_Transparent' || profile.is_transparent_theme,
      light_wrap: activeShowcaseConfig.lightWrap,
      color_match: activeShowcaseConfig.colorMatch,
      fg_scale: activeShowcaseConfig.fgScale,
      fg_offset_x: activeShowcaseConfig.fgOffsetX,
      fg_offset_y: activeShowcaseConfig.fgOffsetY,
    },
    bio: {
      template_id: 'custom',
      bbcode: summaryBbcode,
    },
  });

  const handleBgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBgFile(file);
    setCustomBgUrl(URL.createObjectURL(file));
    setOverrideBgGradient(null);
    setExportResult(null);
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarOverrideUrl(URL.createObjectURL(file));
    setIncludeAvatar184(true);
    setExportResult(null);
  };

  const handleAvatarFrameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFrameFile(file);
    setAvatarFrameOverrideUrl(URL.createObjectURL(file));
  };

  const handleMiniBgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMiniBgUrl(URL.createObjectURL(file));
  };

  const modifiedPartIds = useMemo(() => {
    const s = new Set<string>();
    Object.entries(showcaseConfigs).forEach(([id, cfg]) => {
      if (cfg.fgFile || cfg.fgPreviewUrl) s.add(id);
    });
    if (bgFile || overrideBgGradient || bgFitMode !== 'original') s.add('background');
    if (themeId !== 'original') s.add('theme');
    if (avatarFile || avatarMatchBg) s.add('avatar');
    if (avatarFrameFile || avatarFramePreset !== 'original') s.add('avatar_frame');
    if (overrideSummary || overridePersonaName.trim()) s.add('summary');
    if (customInfoBox.enabled) s.add(customInfoBox.targetPartId || 'custom_info_box');
    return s;
  }, [
    showcaseConfigs,
    bgFile,
    overrideBgGradient,
    bgFitMode,
    themeId,
    avatarFile,
    avatarMatchBg,
    avatarFrameFile,
    avatarFramePreset,
    overrideSummary,
    overridePersonaName,
    customInfoBox.enabled,
    customInfoBox.targetPartId,
  ]);

  const exportTargets = useMemo(() => {
    const imgParts = detectedParts.filter((p) => p.showcaseKind === 'image_showcase');
    if (imgParts.length === 0) {
      const cfg = showcaseConfigs[activeShowcaseId] || makeDefaultShowcaseConfig('featured');
      return [
        {
          id: activeShowcaseId,
          label: '主展柜（本地沙盒）',
          mode: cfg.mode,
          hasCustomFile: Boolean(cfg.fgFile),
        },
      ];
    }
    return imgParts.map((p) => {
      const cfg = showcaseConfigs[p.id] || makeDefaultShowcaseConfig('featured');
      return {
        id: p.id,
        label: p.title,
        mode: cfg.mode,
        hasCustomFile: Boolean(cfg.fgFile),
      };
    });
  }, [detectedParts, showcaseConfigs, activeShowcaseId]);

  const handleRunExport = async () => {
    setIsExporting(true);
    try {
      const cfg = activeShowcaseConfig;
      const fd = new FormData();
      fd.append('mode', cfg.mode);
      fd.append('blend_mode', cfg.blendMode);
      fd.append('export_format', exportFormat);
      fd.append('height', String(cfg.height));
      fd.append('fg_scale', String(cfg.fgScale));
      fd.append('fg_offset_x', String(cfg.fgOffsetX));
      fd.append('fg_offset_y', String(cfg.fgOffsetY));
      fd.append('enable_cutout', String(cfg.enableCutout));
      fd.append('light_wrap', String(cfg.lightWrap));
      fd.append('color_match', String(cfg.colorMatch));
      fd.append('patch_hex21', String(patchHex21));
      fd.append('add_particles', String(addParticles));
      fd.append('workshop_spacer_100px', String(workshopSpacer100px));
      fd.append('export_avatar', String(includeAvatar184 || avatarMatchBg || Boolean(avatarFile)));
      fd.append('avatar_match_bg', String(avatarMatchBg));
      fd.append('avatar_scale', String(avatarScale));
      fd.append('avatar_offset_x', String(avatarOffsetX));
      fd.append('avatar_offset_y', String(avatarOffsetY));
      fd.append('preset_id', selectedPresetId);
      fd.append('background_url', profile.background_url || '');
      fd.append('steam_id', profile.steam_id || 'unknown');
      fd.append('summary_bbcode', summaryBbcode);
      if (customInfoBox.enabled) {
        fd.append('info_box_title', customInfoBox.title);
        fd.append('info_box_body', customInfoBox.body);
      }
      if (cfg.fgFile) fd.append('foreground_file', cfg.fgFile);
      if (bgFile) fd.append('background_file', bgFile);
      if (avatarFile) fd.append('avatar_file', avatarFile);

      const res = await composeAndExport(fd);
      setExportResult(res);
      const slotPreviews = res.previews.filter((p) => p.id !== 'avatar_184');
      setComposedPreviewsBySlot((prev) => ({ ...prev, [activeShowcaseId]: slotPreviews }));
      const avPreview = res.previews.find((p) => p.id === 'avatar_184');
      if (avPreview) {
        setAvatarOverrideUrl(avPreview.data_url);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : '导出失败');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#090a0f] text-slate-100">
      {/* 1. 最左侧主应用导航分栏 */}
      <aside className="w-[208px] shrink-0 border-r border-white/[0.07] bg-[#0c0e14] flex flex-col justify-between">
        <div>
          <div className="h-14 px-4 flex items-center gap-2.5 border-b border-white/[0.07]">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 via-violet-500 to-cyan-400 p-[1px]">
              <div className="w-full h-full rounded-[11px] bg-[#0c0e14] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-indigo-300" />
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">Steam Studio</div>
              <div className="text-[10px] text-slate-500">个人资料主题 DIY</div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            <button
              onClick={() => setNavPage('studio')}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                navPage === 'studio'
                  ? 'bg-white/[0.1] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Palette className={`w-4 h-4 ${navPage === 'studio' ? 'text-indigo-400' : ''}`} />
                <span>DIY 工作台</span>
              </span>
              {modifiedPartIds.size > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                  {modifiedPartIds.size}
                </span>
              )}
            </button>

            <button
              onClick={() => setNavPage('sync')}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2.5 transition cursor-pointer ${
                navPage === 'sync'
                  ? 'bg-white/[0.1] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
              }`}
            >
              <Rocket className={`w-4 h-4 ${navPage === 'sync' ? 'text-emerald-400' : ''}`} />
              <span>导出与同步</span>
            </button>

            <button
              onClick={() => setNavPage('workshop')}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2.5 transition cursor-pointer ${
                navPage === 'workshop'
                  ? 'bg-indigo-500/20 text-white border border-indigo-400/35'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <Store className={`w-4 h-4 ${navPage === 'workshop' ? 'text-indigo-300' : 'text-indigo-400/80'}`} />
              <span>创意工坊 / 社区</span>
            </button>
          </nav>
        </div>

        <div className="p-3 border-t border-white/[0.07] space-y-2.5">
          {mirrorUrl && (
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-2.5 flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white/10 overflow-hidden shrink-0">
                {(avatarOverrideUrl || profile.avatar_url) && (
                  <img src={avatarOverrideUrl || profile.avatar_url} alt="av" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium text-white truncate flex items-center gap-1">
                  {overridePersonaName || profile.persona_name}
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                </div>
                <div className="text-[10px] text-slate-500">Lv.{profile.level} · 实时镜像</div>
              </div>
            </div>
          )}

          {currentUser ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.07]">
              <div className="flex items-center gap-2 min-w-0">
                <User className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="text-xs text-slate-200 truncate">{currentUser.username}</span>
              </div>
              <button
                onClick={() => {
                  setStoredToken(null);
                  setCurrentUser(null);
                }}
                className="text-slate-500 hover:text-white cursor-pointer"
                title="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="w-full py-2 px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-slate-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-indigo-300" />
              登录 / 注册
            </button>
          )}
        </div>
      </aside>

      {/* 2. 右侧主内容区 */}
      <div className="flex-1 min-w-0 flex flex-col">
        {navPage === 'studio' && (
          <header className="h-14 shrink-0 border-b border-white/[0.07] bg-[#0e1017]/95 px-4 flex items-center justify-between gap-3">
            <form onSubmit={handleImportSteam} className="flex-1 max-w-xl flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={steamQuery}
                  onChange={(e) => setSteamQuery(e.target.value)}
                  placeholder="粘贴 Steam 主页链接 / SteamID64 加载实时镜像..."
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

            {/* 精选高颜值参考主页一键试看 */}
            <div className="hidden lg:flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-slate-500 mr-0.5">精选参考：</span>
              {FEATURED_REFERENCE_PROFILES.map((ref) => {
                const isActive = mirrorUrl === ref.url;
                return (
                  <button
                    key={ref.label}
                    type="button"
                    onClick={() => loadSteamUrl(ref.url)}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] flex items-center gap-1.5 transition cursor-pointer ${
                      isActive
                        ? 'bg-indigo-500/20 border-indigo-400/50 text-white font-medium'
                        : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08] text-slate-300'
                    }`}
                    title={`一键预览参考主页：${ref.url}`}
                  >
                    <span>{ref.label}</span>
                    <span className="text-[10px] text-slate-500">{ref.tag}</span>
                  </button>
                );
              })}
            </div>
          </header>
        )}

        {importError && (
          <div className="bg-rose-500/15 border-b border-rose-500/25 px-4 py-1.5 text-xs text-rose-200 text-center">
            {importError}
          </div>
        )}

        <div className="flex-1 min-h-0">
          {navPage === 'studio' && (
            <div className="h-full flex">
              <main className="flex-1 min-w-0 min-h-0">
                <LiveSteamFrame
                  mirrorUrl={mirrorUrl}
                  profile={profile}
                  presetBg={currentPreset}
                  customBgUrl={customBgUrl}
                  overrideBgGradient={overrideBgGradient}
                  bgFitMode={bgFitMode}
                  themeId={themeId}
                  overridePersonaName={overridePersonaName}
                  overrideSummary={overrideSummary}
                  summaryBbcode={summaryBbcode}
                  avatarOverrideUrl={avatarOverrideUrl}
                  avatarMatchBg={avatarMatchBg}
                  avatarScale={avatarScale}
                  avatarOffsetX={avatarOffsetX}
                  avatarOffsetY={avatarOffsetY}
                  avatarFrameOverrideUrl={avatarFrameOverrideUrl}
                  avatarFramePreset={avatarFramePreset}
                  customInfoBox={customInfoBox}
                  showcaseConfigs={showcaseConfigs}
                  activeShowcaseId={activeShowcaseId}
                  composedPreviewsBySlot={composedPreviewsBySlot}
                  modifiedCount={modifiedPartIds.size}
                  previewZoom={previewZoom}
                  selectedPartId={selectedPartId}
                  scrollRequestNonce={scrollRequestNonce}
                  onPartsDetected={handlePartsDetected}
                  onElementSelected={handleElementSelected}
                  onZoomChange={setPreviewZoom}
                  onOpenMiniProfile={() => setMiniProfileOpen(true)}
                  onResetOverrides={resetAllOverrides}
                />
              </main>

              <aside className="w-[376px] shrink-0 border-l border-white/[0.07] bg-[#0e1017]">
                <ElementInspector
                  parts={detectedParts}
                  selectedPartId={selectedPartId}
                  onSelectPart={(id) => syncSelectedPart(id, true)}
                  activeShowcaseId={activeShowcaseId}
                  activeShowcaseConfig={activeShowcaseConfig}
                  modifiedPartIds={modifiedPartIds}
                  onUpdateShowcaseConfig={updateShowcaseConfig}
                  onShowcaseFgChange={handleShowcaseFgChange}
                  onClearShowcaseFg={handleClearShowcaseFg}
                  presets={presets}
                  selectedPresetId={selectedPresetId}
                  bgFile={bgFile}
                  customBgUrl={customBgUrl}
                  overrideBgGradient={overrideBgGradient}
                  bgFitMode={bgFitMode}
                  onBgFitModeChange={setBgFitMode}
                  onBgChange={handleBgChange}
                  onSelectPresetBg={(p) => {
                    setSelectedPresetId(p.id);
                    setBgFile(null);
                    setCustomBgUrl(null);
                    setOverrideBgGradient(p.css_gradient);
                    setExportResult(null);
                  }}
                  onClearBg={() => {
                    setBgFile(null);
                    setCustomBgUrl(null);
                    setOverrideBgGradient(null);
                    setBgFitMode('original');
                    setExportResult(null);
                  }}
                  themeId={themeId}
                  onThemeChange={setThemeId}
                  baseAvatarUrl={profile.avatar_url}
                  baseAvatarFrameUrl={profile.avatar_frame_url || ''}
                  avatarFile={avatarFile}
                  avatarOverrideUrl={avatarOverrideUrl}
                  avatarMatchBg={avatarMatchBg}
                  avatarScale={avatarScale}
                  avatarOffsetX={avatarOffsetX}
                  avatarOffsetY={avatarOffsetY}
                  onAvatarChange={handleAvatarChange}
                  onAvatarMatchBgChange={(v) => {
                    setAvatarMatchBg(v);
                    if (v) setIncludeAvatar184(true);
                  }}
                  onAvatarScaleChange={setAvatarScale}
                  onAvatarOffsetXChange={setAvatarOffsetX}
                  onAvatarOffsetYChange={setAvatarOffsetY}
                  onClearAvatar={() => {
                    setAvatarFile(null);
                    setAvatarOverrideUrl(null);
                    setAvatarMatchBg(false);
                    setAvatarScale(1.0);
                    setAvatarOffsetX(0);
                    setAvatarOffsetY(0);
                  }}
                  avatarFrameFile={avatarFrameFile}
                  avatarFrameOverrideUrl={avatarFrameOverrideUrl}
                  avatarFramePreset={avatarFramePreset}
                  onAvatarFrameChange={handleAvatarFrameChange}
                  onAvatarFramePresetChange={(p) => {
                    setAvatarFrameFile(null);
                    setAvatarFrameOverrideUrl(null);
                    setAvatarFramePreset(p);
                  }}
                  onClearAvatarFrame={() => {
                    setAvatarFrameFile(null);
                    setAvatarFrameOverrideUrl(null);
                    setAvatarFramePreset('original');
                  }}
                  personaName={profile.persona_name}
                  overridePersonaName={overridePersonaName}
                  onOverridePersonaNameChange={setOverridePersonaName}
                  bioTemplates={bioTemplates}
                  summaryBbcode={summaryBbcode}
                  overrideSummary={overrideSummary}
                  onSummaryChange={(v) => {
                    setSummaryBbcode(v);
                    setOverrideSummary(true);
                  }}
                  onResetSummary={() => {
                    setOverrideSummary(false);
                    setSummaryBbcode(originalSummaryText);
                  }}
                  infoBoxTemplates={infoBoxTemplates}
                  customInfoBox={customInfoBox}
                  onCustomInfoBoxChange={(patch) => setCustomInfoBox((prev) => ({ ...prev, ...patch }))}
                  onJumpToExport={() => setNavPage('sync')}
                />
              </aside>
            </div>
          )}

          {navPage === 'workshop' && (
            <WorkshopPage
              activeThemeId={activeThemeId}
              currentUser={currentUser}
              onRequireAuth={() => setAuthModalOpen(true)}
              onPreviewTheme={applyThemeConfig}
              onImportThemeToStudio={applyThemeConfig}
              buildCurrentThemeDraft={buildCurrentThemeDraft}
            />
          )}

          {navPage === 'sync' && (
            <div className="h-full overflow-y-auto studio-canvas-bg">
              <div className="max-w-2xl mx-auto px-6 py-10 space-y-6">
                <div>
                  <h1 className="text-xl font-semibold text-white">全套合规素材包导出 & Steam 同步</h1>
                  <p className="text-xs text-slate-400 mt-1">
                    支持精选 630px、双联 506+9+100px、创意工坊 5×150px、截图 506+3×100px、指南 4×150px（≤2MiB）、184×184 联动头像与自定义信息框文本打包。
                  </p>
                </div>
                <div className="rounded-2xl bg-[#10121a] border border-white/[0.08] p-6">
                  <SyncExportPanel
                    exportTargets={exportTargets}
                    selectedTargetId={activeShowcaseId}
                    onSelectTargetId={(id) => setActiveShowcaseId(id)}
                    activeShowcaseMode={activeShowcaseConfig.mode}
                    exportFormat={exportFormat}
                    onExportFormatChange={setExportFormat}
                    patchHex21={patchHex21}
                    onPatchHex21Change={setPatchHex21}
                    addParticles={addParticles}
                    onAddParticlesChange={setAddParticles}
                    workshopSpacer100px={workshopSpacer100px}
                    onWorkshopSpacer100pxChange={setWorkshopSpacer100px}
                    includeAvatar184={includeAvatar184}
                    onIncludeAvatar184Change={setIncludeAvatar184}
                    includeCustomInfoBox={customInfoBox.enabled}
                    isExporting={isExporting}
                    onRunExport={handleRunExport}
                    result={exportResult}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} onSuccess={(u) => setCurrentUser(u)} />

      <MiniProfileModal
        open={miniProfileOpen}
        onClose={() => setMiniProfileOpen(false)}
        profile={profile}
        displayName={overridePersonaName || profile.persona_name}
        avatarUrl={avatarOverrideUrl}
        avatarFrameUrl={avatarFrameOverrideUrl}
        avatarFramePreset={avatarFramePreset}
        miniBgUrl={miniBgUrl}
        fallbackBgUrl={customBgUrl}
        presetBg={currentPreset}
        onMiniBgChange={handleMiniBgChange}
        onClearMiniBg={() => setMiniBgUrl(null)}
      />
    </div>
  );
}
