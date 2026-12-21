import React, { useEffect, useMemo, useState } from 'react';
import { Coins, ChevronDown, ChevronUp, ExternalLink, Loader2, Sparkles, Tag } from 'lucide-react';
import { estimateSteamPoints, type PointsEstimateResponse } from '../lib/api';
import type { DetectedSteamPart } from './ElementInspector';

interface PointsCostSummaryProps {
  parts: DetectedSteamPart[];
  onSelectPart: (partId: string) => void;
}

export const PointsCostSummary: React.FC<PointsCostSummaryProps> = ({ parts, onSelectPart }) => {
  const [data, setData] = useState<PointsEstimateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // 用稳定指纹防重复请求
  const signature = useMemo(() => {
    if (parts.length === 0) return '';
    return parts
      .map((p) => `${p.id}|${p.originType}|${p.appId || ''}|${p.assetUrl || ''}|${p.showcaseType || ''}|${p.itemCount || 0}`)
      .join(';;');
  }, [parts]);

  useEffect(() => {
    if (!signature) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    estimateSteamPoints(parts)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [signature]);

  if (parts.length === 0) return null;

  const totalPoints = data?.total_points ?? 0;

  return (
    <section className="apple-glass-card rounded-2xl overflow-hidden transition-all">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400/25 via-orange-400/20 to-fuchsia-500/25 border border-amber-300/30 flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
            {loading ? (
              <Loader2 className="w-4 h-4 text-amber-200 animate-spin" />
            ) : (
              <Coins className="w-4 h-4 text-amber-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-slate-300/80 flex items-center gap-1">
              <span>此主页所需 Steam 点数</span>
              {data && data.item_count > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[9px] text-slate-200">
                  {data.item_count} 项
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-semibold tracking-tight text-white font-mono">
                {loading && !data ? '核算中...' : totalPoints.toLocaleString()}
              </span>
              {(!loading || data) && <span className="text-[11px] text-amber-300 font-medium">点数</span>}
              {data && totalPoints > 0 && (
                <span className="text-[10px] text-slate-400 truncate">
                  ≈ ¥{data.cny_equivalent.toLocaleString()} 消费额
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 text-[10px] text-slate-300 shrink-0">
          <span>{expanded ? '收起' : '明细'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </button>

      {expanded && data && (
        <div className="px-3.5 pb-3 pt-1 border-t border-white/[0.09] space-y-2">
          {data.items.length === 0 ? (
            <div className="text-[11px] text-emerald-200/90 flex items-center gap-1.5 py-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>未检测到付费点数商店物品，几乎零点数即可复刻！</span>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-0.5">
              {data.items.map((item, idx) => (
                <div
                  key={`${item.part_id}-${idx}`}
                  className="rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] px-2.5 py-1.5 flex items-center justify-between gap-2 transition"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPart(item.part_id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                    title="点击定位到对应模块"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-white/10 text-slate-200 shrink-0">
                        {item.category}
                      </span>
                      <span className="text-[11px] text-white font-medium truncate">{item.name}</span>
                    </div>
                    {item.note && <div className="text-[10px] text-slate-400 mt-0.5">{item.note}</div>}
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] font-mono font-semibold text-amber-300">
                        {item.points.toLocaleString()}
                      </div>
                      <div className="text-[9px] text-slate-400">{item.source_label}</div>
                    </div>
                    {item.shop_url && (
                      <a
                        href={item.shop_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.16] text-slate-200 transition"
                        title="前往 Steam 点数商店"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.non_points_items.length > 0 && (
            <div className="pt-1.5 border-t border-white/[0.08] space-y-1">
              {data.non_points_items.map((n, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-[10px] text-cyan-200/90">
                  <span className="flex items-center gap-1 truncate">
                    <Tag className="w-3 h-3 shrink-0 text-cyan-300" />
                    <span className="truncate">{n.label}</span>
                  </span>
                  {n.url && (
                    <a
                      href={n.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-300 hover:underline shrink-0 inline-flex items-center gap-0.5"
                    >
                      去买卡 <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="text-[10px] text-slate-400/90 pt-0.5">
            注：按 Steam 商店消费每 $1 ≈ 100 点数（国区约 ¥1 ≈ 14 点数）估算；单品优先走官方点数商店接口实查。
          </div>
        </div>
      )}
    </section>
  );
};
