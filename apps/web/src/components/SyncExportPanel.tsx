import React, { useState } from 'react';
import { Download, Send, CheckCircle2, ShieldCheck, RefreshCw, ExternalLink, AlertCircle } from 'lucide-react';
import { STEAM_LIMITS, type ShowcaseMode } from '@steam-diy/steam-specs';
import { getSyncJob, type ComposeExportResponse } from '../lib/api';

interface ExportTargetOption {
  id: string;
  label: string;
  mode: ShowcaseMode;
  hasCustomFile: boolean;
}

interface SyncExportPanelProps {
  exportTargets: ExportTargetOption[];
  selectedTargetId: string;
  onSelectTargetId: (id: string) => void;
  activeShowcaseMode: ShowcaseMode;
  exportFormat: 'png' | 'gif';
  onExportFormatChange: (fmt: 'png' | 'gif') => void;
  patchHex21: boolean;
  onPatchHex21Change: (v: boolean) => void;
  addParticles: boolean;
  onAddParticlesChange: (v: boolean) => void;
  workshopSpacer100px: boolean;
  onWorkshopSpacer100pxChange: (v: boolean) => void;
  includeAvatar184: boolean;
  onIncludeAvatar184Change: (v: boolean) => void;
  includeCustomInfoBox: boolean;
  isExporting: boolean;
  onRunExport: () => void;
  result: ComposeExportResponse | null;
}

const MODE_UPLOAD_GUIDE: Record<ShowcaseMode, { label: string; url: string; note: string }> = {
  featured: {
    label: '官方艺术作品上传页 (630px)',
    url: STEAM_LIMITS.ARTWORK_UPLOAD_URL,
    note: '2026-12 稳定有效：支持原生 630px 长图上传（单文件 ≤ 5 MiB），配合 MV3 插件自动填参数。',
  },
  artwork_dual: {
    label: '官方艺术作品上传页 (506+100px)',
    url: STEAM_LIMITS.ARTWORK_UPLOAD_URL,
    note: '分别上传主图 (506px) 与右侧长条 (100px)，并在「艺术作品展柜」中依次装配。',
  },
  workshop_5: {
    label: 'Steam 展柜管理器 / 创意工坊',
    url: STEAM_LIMITS.SHOWCASE_EDIT_URL,
    note: '2026-12 wg_hmac 更新后，旧网页 F12 改 file_type=0 伪装创意工坊已失效；请通过真实创意工坊发布工具上传这 5 张 150px 切片后再装入创意工坊展柜。',
  },
  screenshot_4: {
    label: 'Steam 展柜管理器 (截图展柜)',
    url: STEAM_LIMITS.SHOWCASE_EDIT_URL,
    note: '静态 4 连截图（506 + 3×100）请放入 Steam 桌面客户端本地截图库上传；动态图建议改用「双联艺术作品」模式。',
  },
  guide_4: {
    label: '官方 Steam 指南创建页 (≤2MiB)',
    url: STEAM_LIMITS.GUIDE_UPLOAD_URL,
    note: '2026-12 仍稳定有效！逐个创建 4 篇指南并分别上传 4 张 150px 封面（本工具已按 ≤ 2 MiB 硬限压制），再选入「我的指南展柜」。',
  },
};

export const SyncExportPanel: React.FC<SyncExportPanelProps> = ({
  exportTargets,
  selectedTargetId,
  onSelectTargetId,
  activeShowcaseMode,
  exportFormat,
  onExportFormatChange,
  patchHex21,
  onPatchHex21Change,
  addParticles,
  onAddParticlesChange,
  workshopSpacer100px,
  onWorkshopSpacer100pxChange,
  includeAvatar184,
  onIncludeAvatar184Change,
  includeCustomInfoBox,
  isExporting,
  onRunExport,
  result,
}) => {
  const [syncNotice, setSyncNotice] = useState<string>('');
  const [liveStatus, setLiveStatus] = useState<string>('');

  const uploadGuide = MODE_UPLOAD_GUIDE[activeShowcaseMode] || MODE_UPLOAD_GUIDE.featured;

  const handleDispatchExtension = () => {
    if (!result) return;
    const payload = {
      type: 'STEAM_DIY_DISPATCH_JOB',
      apiOrigin: window.location.origin,
      job: result.sync_job,
    };
    window.postMessage(payload, window.location.origin);
    setSyncNotice(
      '已向浏览器 MV3 扩展派发同步任务！如果你已加载 apps/extension 插件，它会自动打开 Steam 官方上传页并注入长图参数（全程不碰密码/Cookie）。'
    );
  };

  const handleRefreshJob = async () => {
    if (!result) return;
    const latest = await getSyncJob(result.sync_job.job_id);
    setLiveStatus(`${latest.status} · ${latest.message}`);
  };

  return (
    <div className="space-y-4">
      {/* 多展柜导出目标选择 */}
      {exportTargets.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-300">选择本次要合成导出的目标展柜</div>
          <div className="grid grid-cols-1 gap-1.5">
            {exportTargets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTargetId(t.id)}
                className={`px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between transition cursor-pointer ${
                  selectedTargetId === t.id
                    ? 'bg-indigo-500/20 border-indigo-400/60 text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                <span className="font-medium truncate">{t.label}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-slate-300 shrink-0">
                  {t.mode} {t.hasCustomFile ? '· 已换图' : '· 纯背景切图'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 导出格式选择 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onExportFormatChange('png')}
          className={`p-2.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
            exportFormat === 'png'
              ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          静态高清 PNG
          <div className="text-[10px] text-slate-400 font-normal mt-0.5">支持真透明 & 极清细节</div>
        </button>
        <button
          onClick={() => onExportFormatChange('gif')}
          className={`p-2.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
            exportFormat === 'gif'
              ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          呼吸微动效 GIF
          <div className="text-[10px] text-slate-400 font-normal mt-0.5">
            FFmpeg 两遍压 {activeShowcaseMode === 'guide_4' ? '≤2MiB' : '≤5MiB'}
          </div>
        </button>
      </div>

      {/* 随包附带资产选项 */}
      <div className="space-y-2 rounded-lg bg-white/5 border border-white/10 p-3 text-xs">
        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <div className="text-slate-200">同时打包导出 184×184 个人头像</div>
            <div className="text-[10px] text-slate-400">自动按你的自定义头像或背景融图联动裁切生成</div>
          </div>
          <input
            type="checkbox"
            checked={includeAvatar184}
            onChange={(e) => onIncludeAvatar184Change(e.target.checked)}
            className="accent-indigo-500"
          />
        </label>

        {includeCustomInfoBox && (
          <div className="text-[11px] text-cyan-300/90 pt-1 border-t border-white/10">
            ✓ 将自动在 ZIP 内附带 <code className="text-cyan-200">custom-info-box-bbcode.txt</code>（标题 + 正文）
          </div>
        )}

        {exportFormat === 'gif' && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-200">叠加无缝星尘粒子微光</span>
              <input
                type="checkbox"
                checked={addParticles}
                onChange={(e) => onAddParticlesChange(e.target.checked)}
                className="accent-fuchsia-500"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-slate-200">GIF 尾字节 0x3B → 0x21 兼容补丁</div>
                <div className="text-[10px] text-slate-400">防长图被压缩，保留原母版可回退</div>
              </div>
              <input
                type="checkbox"
                checked={patchHex21}
                onChange={(e) => onPatchHex21Change(e.target.checked)}
                className="accent-fuchsia-500"
              />
            </label>
            {activeShowcaseMode === 'workshop_5' && (
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <div className="text-slate-200">创意工坊 100px 底部透明垫片 + 高度回写</div>
                  <div className="text-[10px] text-slate-400">防 5 连长条底部出现黑条或方形裁切</div>
                </div>
                <input
                  type="checkbox"
                  checked={workshopSpacer100px}
                  onChange={(e) => onWorkshopSpacer100pxChange(e.target.checked)}
                  className="accent-fuchsia-500"
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* 对应展柜类型的 2026-12 合规提示 */}
      <div className="rounded-lg bg-amber-500/10 border border-amber-400/25 p-2.5 text-[11px] text-amber-200/90 flex items-start gap-2">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
        <div className="space-y-1">
          <div>{uploadGuide.note}</div>
          <div className="flex flex-wrap gap-3 pt-0.5">
            <a href={uploadGuide.url} target="_blank" rel="noreferrer" className="text-cyan-300 hover:underline inline-flex items-center gap-0.5">
              打开 {uploadGuide.label} <ExternalLink className="w-3 h-3" />
            </a>
            <a href={STEAM_LIMITS.AVATAR_EDIT_URL} target="_blank" rel="noreferrer" className="text-cyan-300 hover:underline inline-flex items-center gap-0.5">
              头像上传页 <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      <button
        onClick={onRunExport}
        disabled={isExporting}
        className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-fuchsia-600 to-cyan-600 hover:from-fuchsia-500 hover:to-cyan-500 disabled:opacity-50 text-white text-sm font-medium shadow-lg shadow-fuchsia-900/30 transition cursor-pointer"
      >
        {isExporting ? '正在 AI 融图切片与压制中...' : 'AI 融图切片并生成合规导出包'}
      </button>

      {result && (
        <div className="space-y-3 rounded-xl bg-black/40 border border-white/10 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              导出校验通过（共 {result.bundle.files.length} 个文件）
            </span>
            <span className="text-[11px] text-slate-400">抠图引擎：{result.meta.cutout_engine}</span>
          </div>

          <div className="space-y-2">
            {result.bundle.files.map((f) => {
              const limitMb = ((f.max_bytes || 5 * 1024 * 1024) / 1024 / 1024).toFixed(0);
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-slate-100 font-medium truncate">{f.filename}</div>
                    <div className="text-[10px] text-slate-400">
                      {f.width}×{f.height} · {(f.bytes / 1024 / 1024).toFixed(2)} MiB ·{' '}
                      <span className={f.within_5mb ? 'text-emerald-400' : 'text-rose-400'}>
                        {f.within_5mb ? `≤${limitMb}MiB 达标` : `超 ${limitMb}MiB`}
                      </span>
                      {f.spacer_patched ? ' · 含100px垫片' : ''}
                    </div>
                  </div>
                  <a
                    href={f.download_url}
                    download={f.filename}
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 shrink-0"
                    title="单独下载"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1">
            <a
              href={result.bundle.zip_url}
              download="steam-showcase-bundle.zip"
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-100 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              下载完整 ZIP 素材包（含全部切片/头像/信息框文本）
            </a>

            <button
              onClick={handleDispatchExtension}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-xs text-white font-medium cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              通过 MV3 插件一键同步到 Steam
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/10">
            <span>任务：{result.sync_job.job_id}</span>
            <button onClick={handleRefreshJob} className="flex items-center gap-1 text-cyan-300 hover:underline cursor-pointer">
              <RefreshCw className="w-3 h-3" />
              刷新状态
            </button>
          </div>

          {liveStatus && <div className="text-[11px] text-cyan-200 bg-cyan-500/10 rounded p-2">{liveStatus}</div>}
          {syncNotice && <div className="text-[11px] text-emerald-200 bg-emerald-500/10 rounded p-2">{syncNotice}</div>}

          <div className="text-[10px] text-slate-400 flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              零密码托管：MV3 插件仅在你的 Steam 已登录页自动填入长图参数并辅助上传。
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
