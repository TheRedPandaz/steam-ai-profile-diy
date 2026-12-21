import React, { useEffect, useState } from 'react';
import { Store, Plus, Upload, Copy, Check, Sparkles, Search, Heart } from 'lucide-react';
import { fetchThemes, saveCommunityTheme, toggleThemeLike, type AuthUser, type CommunityTheme } from '../lib/api';

interface ThemeWorkshopProps {
  activeThemeId: string | null;
  currentUser: AuthUser | null;
  onRequireAuth: () => void;
  onApplyTheme: (theme: CommunityTheme) => void;
  buildCurrentThemeDraft: () => Partial<CommunityTheme>;
}

export const ThemeWorkshop: React.FC<ThemeWorkshopProps> = ({
  activeThemeId,
  currentUser,
  onRequireAuth,
  onApplyTheme,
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
        description: pubDesc.trim() || '由用户在工作台一键发布的社区主题配方。',
        tags: pubTags
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowPublish(false);
      setPubName('');
      setPubDesc('');
      setStatusMsg(`已发布「${created.name}」到创意工坊！`);
      await loadList('全部', '');
      setSelectedTag('全部');
      onApplyTheme(created);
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
      setStatusMsg(`已导入「${created.name}」并应用到画布！`);
      await loadList('全部', '');
      setSelectedTag('全部');
      onApplyTheme(created);
    } catch (err) {
      setStatusMsg(`JSON 格式错误：${err instanceof Error ? err.message : ''}`);
    }
  };

  const handleCopyJson = async (theme: CommunityTheme) => {
    await navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
    setCopiedId(theme.id);
    setTimeout(() => setCopiedId(null), 1600);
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
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => {
            setShowPublish((v) => !v);
            setShowImportJson(false);
          }}
          className="h-8 rounded-xl bg-white text-[#090a0f] hover:bg-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          发布当前主题
        </button>
        <button
          onClick={() => {
            setShowImportJson((v) => !v);
            setShowPublish(false);
          }}
          className="h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center justify-center gap-1 transition cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          导入 JSON
        </button>
      </div>

      {statusMsg && (
        <div className="text-[11px] text-emerald-200 bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-2.5">
          {statusMsg}
        </div>
      )}

      {showPublish && (
        <form onSubmit={handlePublishCurrent} className="rounded-xl bg-white/[0.03] border border-white/[0.1] p-3 space-y-2">
          <div className="text-xs font-semibold text-white">保存到社区创意工坊</div>
          <input
            type="text"
            required
            value={pubName}
            onChange={(e) => setPubName(e.target.value)}
            placeholder="主题名称"
            className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
          />
          {!currentUser && (
            <input
              type="text"
              value={pubAuthor}
              onChange={(e) => setPubAuthor(e.target.value)}
              placeholder="作者署名（可选）"
              className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
            />
          )}
          <input
            type="text"
            value={pubTags}
            onChange={(e) => setPubTags(e.target.value)}
            placeholder="标签（逗号分隔）"
            className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
          />
          <textarea
            rows={2}
            value={pubDesc}
            onChange={(e) => setPubDesc(e.target.value)}
            placeholder="简介..."
            className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
          />
          <button
            type="submit"
            className="w-full py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white"
          >
            确认发布
          </button>
        </form>
      )}

      {showImportJson && (
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.1] p-3 space-y-2">
          <div className="text-xs font-semibold text-white">粘贴社区主题 JSON</div>
          <textarea
            rows={5}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"name":"主题名","showcase":{...},"style":{...}}'
            className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-[11px] font-mono text-white outline-none focus:border-indigo-400"
          />
          <button
            onClick={handleImportJson}
            className="w-full py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white"
          >
            导入并套用
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && loadList(selectedTag, search)}
          placeholder="搜索主题、作者或风格..."
          className="w-full h-8 pl-8 pr-3 rounded-xl bg-white/[0.04] border border-white/[0.07] text-xs text-white placeholder:text-slate-500 outline-none focus:border-indigo-400/60"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        {['全部', ...tags.slice(0, 8)].map((t) => (
          <button
            key={t}
            onClick={() => setSelectedTag(t)}
            className={`px-2 py-0.5 rounded-md text-[10px] transition ${
              selectedTag === t
                ? 'bg-white text-[#090a0f] font-semibold'
                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="space-y-3 pt-1">
        {themes.map((theme) => {
          const isActive = activeThemeId === theme.id;
          return (
            <div
              key={theme.id}
              className={`rounded-xl border overflow-hidden transition ${
                isActive
                  ? 'border-indigo-400/70 bg-white/[0.05] shadow-[0_0_24px_rgba(99,102,241,0.15)]'
                  : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.15]'
              }`}
            >
              <div className="h-14 w-full relative" style={{ background: theme.style.css_gradient }}>
                <div className="absolute inset-0 bg-gradient-to-t from-[#0e1017] via-transparent to-transparent" />
                <div className="absolute top-2 left-2.5 flex items-center gap-1.5">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-slate-100 font-medium">
                    {theme.source === 'official' ? '精选' : '社区'}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/50 backdrop-blur-md text-slate-300">
                    {theme.showcase.mode === 'featured' ? '630px' : '506+100'} · {theme.showcase.export_format.toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="p-3 pt-1.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{theme.name}</div>
                    <div className="text-[10px] text-slate-500">by {theme.author}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleLike(theme)}
                      className={`px-1.5 py-1 rounded-lg text-[10px] flex items-center gap-1 transition ${
                        theme.liked_by_me
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-400'
                      }`}
                    >
                      <Heart className={`w-3 h-3 ${theme.liked_by_me ? 'fill-rose-400 text-rose-400' : ''}`} />
                      <span>{theme.likes_count ?? 0}</span>
                    </button>
                    <button
                      onClick={() => handleCopyJson(theme)}
                      className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-400 hover:text-white transition"
                      title="复制主题 JSON"
                    >
                      {copiedId === theme.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">{theme.description}</p>

                <button
                  onClick={() => onApplyTheme(theme)}
                  className={`w-full py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isActive
                      ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'
                      : 'bg-white/[0.07] hover:bg-white/[0.13] text-slate-100'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isActive ? '已套用到画布' : '套用到画布预览'}
                </button>
              </div>
            </div>
          );
        })}

        {themes.length === 0 && (
          <div className="text-center py-8 text-xs text-slate-500 flex flex-col items-center gap-2">
            <Store className="w-5 h-5 opacity-50" />
            <span>暂无匹配主题</span>
          </div>
        )}
      </div>
    </div>
  );
};
