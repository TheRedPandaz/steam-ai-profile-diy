import React, { useState } from 'react';
import { Download, Send, CheckCircle2, ShieldCheck, RefreshCw, ExternalLink } from 'lucide-react';
import { getSyncJob, type ComposeExportResponse } from '../lib/api';

interface SyncExportPanelProps {
  exportFormat: 'png' | 'gif';
  onExportFormatChange: (fmt: 'png' | 'gif') => void;
  patchHex21: boolean;
  onPatchHex21Change: (v: boolean) => void;
  addParticles: boolean;
  onAddParticlesChange: (v: boolean) => void;
  isExporting: boolean;
  onRunExport: () => void;
  result: ComposeExportResponse | null;
}

export const SyncExportPanel: React.FC<SyncExportPanelProps> = ({
  exportFormat,
  onExportFormatChange,
  patchHex21,
  onPatchHex21Change,
  addParticles,
  onAddParticlesChange,
  isExporting,
  onRunExport,
  result,
}) => {
  const [syncNotice, setSyncNotice] = useState<string>('');
  const [liveStatus, setLiveStatus] = useState<string>('');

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
      {/* 导出格式选择 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onExportFormatChange('png')}
          className={`p-2.5 rounded-lg border text-xs font-medium transition ${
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
          className={`p-2.5 rounded-lg border text-xs font-medium transition ${
            exportFormat === 'gif'
              ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          呼吸微动效 GIF
          <div className="text-[10px] text-slate-400 font-normal mt-0.5">FFmpeg 两遍压 ≤5MiB</div>
        </button>
      </div>

      {exportFormat === 'gif' && (
        <div className="space-y-2 rounded-lg bg-white/5 border border-white/10 p-3 text-xs">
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
        </div>
      )}

      <button
        onClick={onRunExport}
        disabled={isExporting}
        className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-fuchsia-600 to-cyan-600 hover:from-fuchsia-500 hover:to-cyan-500 disabled:opacity-50 text-white text-sm font-medium shadow-lg shadow-fuchsia-900/30 transition"
      >
        {isExporting ? '正在 AI 融图与压制中...' : 'AI 融图合成并生成 ≤5MiB 导出包'}
      </button>

      {result && (
        <div className="space-y-3 rounded-xl bg-black/40 border border-white/10 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              导出校验通过
            </span>
            <span className="text-[11px] text-slate-400">
              抠图引擎：{result.meta.cutout_engine}
            </span>
          </div>

          <div className="space-y-2">
            {result.bundle.files.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-xs"
              >
                <div>
                  <div className="text-slate-100 font-medium">{f.filename}</div>
                  <div className="text-[10px] text-slate-400">
                    {f.width}×{f.height} · {(f.bytes / 1024 / 1024).toFixed(2)} MiB ·{' '}
                    <span className={f.within_5mb ? 'text-emerald-400' : 'text-rose-400'}>
                      {f.within_5mb ? '≤5MiB 达标' : '超限'}
                    </span>
                  </div>
                </div>
                <a
                  href={f.download_url}
                  download={f.filename}
                  className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-slate-200"
                  title="单独下载"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1">
            <a
              href={result.bundle.zip_url}
              download="steam-showcase-bundle.zip"
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-100 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              下载完整 ZIP 素材包
            </a>

            <button
              onClick={handleDispatchExtension}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-xs text-white font-medium"
            >
              <Send className="w-3.5 h-3.5" />
              通过 MV3 插件一键同步到 Steam
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/10">
            <span>任务：{result.sync_job.job_id}</span>
            <button onClick={handleRefreshJob} className="flex items-center gap-1 text-cyan-300 hover:underline">
              <RefreshCw className="w-3 h-3" />
              刷新状态
            </button>
          </div>

          {liveStatus && <div className="text-[11px] text-cyan-200 bg-cyan-500/10 rounded p-2">{liveStatus}</div>}
          {syncNotice && <div className="text-[11px] text-emerald-200 bg-emerald-500/10 rounded p-2">{syncNotice}</div>}

          <div className="text-[10px] text-slate-400 flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              零密码托管：MV3 插件仅在你的 Steam 已登录页自动填入长图参数并辅助上传。也可以直接打开{' '}
              <a
                href="https://steamcommunity.com/sharedfiles/edititem/767/3/"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 inline-flex items-center gap-0.5 underline"
              >
                官方上传页 <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
