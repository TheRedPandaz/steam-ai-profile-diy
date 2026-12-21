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

  const appendSnippet = (snippet: string) => {
    const next = value ? `${value}\n${snippet}` : snippet;
    handleValidate(next);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-slate-200">自定义简介（实时同步到画布预览）</label>
          <button
            type="button"
            onClick={handleCopy}
            className="text-xs flex items-center gap-1 text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>

        {/* 快捷插入 BBCode 标签栏 */}
        <div className="flex flex-wrap gap-1">
          {[
            { label: '+ 蓝色大字', code: '[h1]自定义蓝色标题[/h1]' },
            { label: '+ 加粗', code: '[b]加粗文字[/b]' },
            { label: '+ 剧透黑幕', code: '[spoiler]隐藏彩蛋文字[/spoiler]' },
            { label: '+ 斜体', code: '[i]斜体签名[/i]' },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => appendSnippet(btn.code)}
              className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[10px] text-slate-300 hover:text-white transition cursor-pointer"
            >
              {btn.label}
            </button>
          ))}
        </div>

        <textarea
          rows={5}
          value={value}
          onChange={(e) => handleValidate(e.target.value)}
          className="w-full rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-indigo-400"
          placeholder="直接输入你想展示的个人简介或 Steam BBCode..."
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

      <div className="space-y-2 pt-2 border-t border-white/[0.07]">
        <div className="text-[11px] font-medium text-slate-400">一键套用整活模板</div>
        <div className="grid grid-cols-1 gap-2">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleApplyTemplate(tpl)}
              className="text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-indigo-500/15 border border-white/[0.08] hover:border-indigo-400/40 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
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
      </div>
    </div>
  );
};
