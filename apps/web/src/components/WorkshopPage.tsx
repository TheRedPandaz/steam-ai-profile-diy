import React, { useEffect, useState } from 'react';
import { Store, Plus, Upload, Copy, Check, Eye, Download, Search, Heart, Sparkles } from 'lucide-react';
import { fetchThemes, saveCommunityTheme, toggleThemeLike, type AuthUser, type CommunityTheme } from '../lib/api';

interface WorkshopPageProps {
  activeThemeId: string | null;
  currentUser: AuthUser | null;
  onRequireAuth: () => void;
  onPreviewTheme: (theme: CommunityTheme) => void;
  onImportThemeToStudio: (theme: CommunityTheme) => void;
  buildCurrentThemeDraft: () => Partial<CommunityTheme>;
}

export const WorkshopPage: React.FC<WorkshopPageProps> = ({
  activeThemeId,
  currentUser,
  onRequireAuth,
  onPreviewTheme,
  onImportThemeToStudio,
  buildCurrentThemeDraft,
}) => {
  const [themes, setThemes] = useState<CommunityTheme[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>('全部');
  const [search, setSearch] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showPublish, setShowPublish] = useState(false);
  const [showImportJson, setShowImportJson] = useState(false);
  const [pubName, setPubName] = useState('');
  const [pubAuthor, setPubAuthor] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubTags, setPubTags] = useState('社区分享, 透明主题');
  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const loadList = async (tag = selectedTag, q = search) => {
    try {
      const data = await fetchThemes(tag, q);
      setThemes(data.themes);
      setTags(data.tags);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadList();
  }, [selectedTag]);

  const handlePublishCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubName.trim()) return;
    try {
      const draft = buildCurrentThemeDraft();
      const created = await saveCommunityTheme({
        ...draft,
        name: pubName.trim(),
        author: pubAuthor.trim() || currentUser?.username || 'Community Creator',
        description: pubDesc.trim() || '由创作者发布到 Steam Studio 创意工坊的主题方案。',
        tags: pubTags
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowPublish(false);
      setPubName('');
      setPubDesc('');
      setStatusMsg(`已发布「${created.name}」到社区创意工坊！`);
      await loadList('全部', '');
      setSelectedTag('全部');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : '发布失败');
    }
  };

  const handleImportJson = async () => {
    try {
      const parsed = JSON.parse(importText);
      const created = await saveCommunityTheme(parsed);
      setShowImportJson(false);
      setImportText('');
      setStatusMsg(`已导入社区主题「${created.name}」！`);
      await loadList('全部', '');
      setSelectedTag('全部');
    } catch (err) {
      setStatusMsg(`JSON 格式错误：${err instanceof Error ? err.message : ''}`);
    }
  };

  const handleLike = async (theme: CommunityTheme) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await toggleThemeLike(theme.id);
      setThemes((prev) =>
        prev.map((t) =>
          t.id === theme.id ? { ...t, liked_by_me: res.liked, likes_count: res.likes_count } : t
        )
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : '点赞失败');
    }
  };

  return (
    <div className="h-full overflow-y-auto studio-canvas-bg">
      <div className="max-w-6xl mx-auto px-8 py-8 space-y-6">
        {/* Hero Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 mb-3">
              <Store className="w-3.5 h-3.5" />
              Steam Theme Workshop · 社区创意工坊
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">探索、导入并实时预览社区主题</h1>
            <p className="text-xs text-slate-400 mt-1.5">
              点击任意主题即可进入 DIY 工作台实时预览并拆解每个组件来源（Steam 商店物品 vs 自定义 DIY），或把你自己的方案发布给社区。
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setShowImportJson((v) => !v);
                setShowPublish(false);
              }}
              className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              导入社区 JSON
            </button>
            <button
              onClick={() => {
                setShowPublish((v) => !v);
                setShowImportJson(false);
              }}
              className="h-9 px-4 rounded-xl bg-white text-[#090a0f] hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              发布当前工作台主题
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}

        {/* 发布 / 导入折叠表单 */}
        {showPublish && (
          <form onSubmit={handlePublishCurrent} className="rounded-2xl bg-[#11131b] border border-white/10 p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2 text-sm font-semibold text-white">发布当前主题配方到创意工坊</div>
            <input
              type="text"
              required
              value={pubName}
              onChange={(e) => setPubName(e.target.value)}
              placeholder="主题名称（如：星云紫绿透明长图风）"
              className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
            <input
              type="text"
              value={pubTags}
              onChange={(e) => setPubTags(e.target.value)}
              placeholder="标签（逗号分隔）"
              className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
            {!currentUser && (
              <input
                type="text"
                value={pubAuthor}
                onChange={(e) => setPubAuthor(e.target.value)}
                placeholder="作者署名（登录后自动关联账号）"
                className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
              />
            )}
            <input
              type="text"
              value={pubDesc}
              onChange={(e) => setPubDesc(e.target.value)}
              placeholder="简短介绍配色、推荐背景与展柜风格..."
              className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
            <div className="md:col-span-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowPublish(false)} className="px-4 py-2 rounded-xl bg-white/5 text-xs text-slate-400">
                取消
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white">
                确认发布到社区
              </button>
            </div>
          </form>
        )}

        {showImportJson && (
          <div className="rounded-2xl bg-[#11131b] border border-white/10 p-5 space-y-3">
            <div className="text-sm font-semibold text-white">导入别人分享的主题 JSON</div>
            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='粘贴符合 themes/SCHEMA.json 的主题配置...'
              className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs font-mono text-white outline-none focus:border-indigo-400"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowImportJson(false)} className="px-4 py-2 rounded-xl bg-white/5 text-xs text-slate-400">
                取消
              </button>
              <button onClick={handleImportJson} className="px-5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white">
                导入入库
              </button>
            </div>
          </div>
        )}

        {/* 搜索 + 标签筛选条 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {['全部', ...tags].map((t) => (
              <button
                key={t}
                onClick={() => setSelectedTag(t)}
                className={`px-3 py-1 rounded-full text-xs transition cursor-pointer ${
                  selectedTag === t
                    ? 'bg-white text-[#090a0f] font-semibold'
                    : 'bg-white/[0.04] border border-white/[0.07] text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadList(selectedTag, search)}
              placeholder="搜索主题名 / 作者..."
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#11131b] border border-white/[0.08] text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>
        </div>

        {/* 3 列宽敞画廊网格 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {themes.map((theme) => {
            const isActive = activeThemeId === theme.id;
            return (
              <div
                key={theme.id}
                className={`group rounded-2xl border overflow-hidden bg-[#10121a] transition flex flex-col ${
                  isActive
                    ? 'border-indigo-400/70 shadow-[0_0_30px_rgba(99,102,241,0.18)]'
                    : 'border-white/[0.08] hover:border-white/[0.18]'
                }`}
              >
                {/* 视觉封面预览 */}
                <div className="h-36 w-full relative p-3 flex flex-col justify-between" style={{ background: theme.style.css_gradient }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white font-medium">
                      {theme.source === 'official' ? '官方精选' : '社区投稿'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-slate-200 font-mono">
                      {theme.showcase.mode === 'featured' ? '630px 精选' : '506+100 双联'} · {theme.showcase.export_format.toUpperCase()}
                    </span>
                  </div>
                  {/* 迷你透明卡片示意 */}
                  <div className="mx-auto w-44 h-16 rounded-lg bg-black/45 backdrop-blur-md border border-white/15 p-2 flex items-center gap-2">
                    <div className="w-9 h-9 rounded bg-white/15 shrink-0" />
                    <div className="space-y-1 flex-1">
                      <div className="h-2 w-20 rounded bg-white/50" />
                      <div className="h-1.5 w-24 rounded bg-cyan-300/60" />
                      <div className="h-1.5 w-14 rounded bg-white/20" />
                    </div>
                  </div>
                </div>

                {/* 卡片内容 */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">{theme.name}</h3>
                        <div className="text-[11px] text-slate-500">by {theme.author}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleLike(theme)}
                          className={`px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 transition cursor-pointer ${
                            theme.liked_by_me ? 'bg-rose-500/20 text-rose-300' : 'bg-white/[0.05] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Heart className={`w-3 h-3 ${theme.liked_by_me ? 'fill-rose-400 text-rose-400' : ''}`} />
                          {theme.likes_count ?? 0}
                        </button>
                        <button
                          onClick={async () => {
                            await navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
                            setCopiedId(theme.id);
                            setTimeout(() => setCopiedId(null), 1600);
                          }}
                          className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-400 hover:text-white transition cursor-pointer"
                          title="复制主题 JSON"
                        >
                          {copiedId === theme.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{theme.description}</p>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {theme.tags.map((tg) => (
                        <span key={tg} className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-400">
                          #{tg}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* 双操作：实时预览 + 导入编辑 */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      onClick={() => onPreviewTheme(theme)}
                      className="py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-xs font-medium text-slate-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-300" />
                      实时预览
                    </button>
                    <button
                      onClick={() => onImportThemeToStudio(theme)}
                      className="py-2 rounded-xl bg-white text-[#090a0f] hover:bg-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      导入 DIY
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {themes.length === 0 && (
          <div className="text-center py-16 text-slate-500 text-sm flex flex-col items-center gap-2">
            <Sparkles className="w-6 h-6 opacity-50" />
            <span>未找到匹配的社区主题</span>
          </div>
        )}
      </div>
    </div>
  );
};
