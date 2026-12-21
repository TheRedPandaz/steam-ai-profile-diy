import React, { useState } from 'react';
import { Copy, Check, Sparkles, AlertTriangle } from 'lucide-react';
import { renderBio, validateBio, type BioTemplate } from '../lib/api';

interface BioStudioProps {
  templates: BioTemplate[];
  value: string;
  onChange: (next: string) => void;
}

export const BioStudio: React.FC<BioStudioProps> = ({ templates, value, onChange }) => {
  const [copied, setCopied] = useState(false);
  const [validation, setValidation] = useState<{
    char_count: number;
    utf8_bytes: number;
    valid: boolean;
    warnings: string[];
  } | null>(null);

  const handleApplyTemplate = async (tpl: BioTemplate) => {
    const res = await renderBio(tpl.id, tpl.defaults);
    onChange(res.bbcode);
    setValidation(res);
  };

  const handleValidate = async (text: string) => {
    onChange(text);
    try {
      const res = await validateBio(text);
      setValidation(res);
    } catch {
      // 忽略网络抖动
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="text-xs text-slate-400">
        一键套用 Steam 合规 BBCode 整活模板（支持 <code className="text-cyan-300">[h1]</code> 蓝色大字、剧透黑幕、终端框线）。
      </div>

      <div className="grid grid-cols-1 gap-2">
        {templates.map((tpl) => (
          <button
            key={tpl.id}
            onClick={() => handleApplyTemplate(tpl)}
            className="text-left p-2.5 rounded-lg bg-white/5 hover:bg-fuchsia-500/15 border border-white/10 hover:border-fuchsia-400/40 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                {tpl.name}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                {tpl.category}
              </span>
            </div>
            {tpl.notice && <div className="text-[11px] text-amber-300/80 mt-1">{tpl.notice}</div>}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-slate-300">BBCode 源码（实时同步到左侧预览）</label>
          <button
            onClick={handleCopy}
            className="text-xs flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>
        <textarea
          rows={6}
          value={value}
          onChange={(e) => handleValidate(e.target.value)}
          className="w-full rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-fuchsia-400"
          placeholder="输入 Steam BBCode 简介..."
        />
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>
            字符：{validation?.char_count ?? value.length} · UTF-8：{validation?.utf8_bytes ?? new Blob([value]).size} B
          </span>
          <span className={validation?.valid === false ? 'text-rose-400' : 'text-emerald-400'}>
            {validation?.valid === false ? '标签未闭合' : 'BBCode 校验通过'}
          </span>
        </div>
      </div>

      {validation && validation.warnings.length > 0 && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-2.5 space-y-1">
          {validation.warnings.map((w, i) => (
            <div key={i} className="text-[11px] text-amber-200 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
