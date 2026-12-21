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

  // 发布 / 导入弹窗状态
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
      // 忽略首次加载网络波动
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
        author: pubAuthor.trim() || 'Community Creator',
        description: pubDesc.trim() || '由用户在本地工作台一键保存的社区主题配方。',
        tags: pubTags
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowPublish(false);
      setPubName('');
      setPubDesc('');
      setStatusMsg(`已发布「${created.name}」到 themes/community/${created.id}.json！`);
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
      setStatusMsg(`已导入社区主题「${created.name}」并套用预览！`);
      await loadList('全部', '');
      setSelectedTag('全部');
      onApplyTheme(created);
    } catch (err) {
      setStatusMsg(`JSON 格式错误或导入失败：${err instanceof Error ? err.message : ''}`);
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
    <div className="space-y-3">
      <div className="text-[11px] text-slate-400 leading-relaxed">
        类似 Steam 创意工坊：一键套用别人做好的主题到 1:1 模拟器预览，或将你的配方保存为{' '}
        <code className="text-fuchsia-300">themes/community/*.json</code> 分享给社区与 AI Agent。
      </div>

      {/* 顶部操作按钮 */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => {
            setShowPublish((v) => !v);
            setShowImportJson(false);
          }}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-fuchsia-600/85 hover:bg-fuchsia-500 text-xs font-medium text-white"
        >
          <Plus className="w-3.5 h-3.5" />
          保存当前主题
        </button>
        <button
          onClick={() => {
            setShowImportJson((v) => !v);
            setShowPublish(false);
          }}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200"
        >
          <Upload className="w-3.5 h-3.5" />
          导入别人主题
        </button>
      </div>

      {statusMsg && (
        <div className="text-[11px] text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2">
          {statusMsg}
        </div>
      )}

      {/* 保存当前方案表单 */}
      {showPublish && (
        <form onSubmit={handlePublishCurrent} className="rounded-xl bg-black/50 border border-fuchsia-500/30 p-3 space-y-2">
          <div className="text-xs font-medium text-fuchsia-300">发布当前配置到社区创意工坊</div>
          <input
            type="text"
            required
            value={pubName}
            onChange={(e) => setPubName(e.target.value)}
            placeholder="主题名称（如：赛博初音透明长图）"
            className="w-full rounded bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white"
          />
          <input
            type="text"
            value={pubAuthor}
            onChange={(e) => setPubAuthor(e.target.value)}
            placeholder="作者署名（可选）"
            className="w-full rounded bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white"
          />
          <input
            type="text"
            value={pubTags}
            onChange={(e) => setPubTags(e.target.value)}
            placeholder="标签（逗号分隔）"
            className="w-full rounded bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white"
          />
          <textarea
            rows={2}
            value={pubDesc}
            onChange={(e) => setPubDesc(e.target.value)}
            placeholder="一句话介绍风格与推荐背景..."
            className="w-full rounded bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            className="w-full py-1.5 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-xs font-medium text-white"
          >
            确认保存到 themes/community/
          </button>
        </form>
      )}

      {/* 导入别人分享的 JSON */}
      {showImportJson && (
        <div className="rounded-xl bg-black/50 border border-cyan-500/30 p-3 space-y-2">
          <div className="text-xs font-medium text-cyan-300">粘贴别人分享的主题 JSON</div>
          <textarea
            rows={5}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"name":"某大佬的炫酷主题","showcase":{...},"style":{...},"bio":{...}}'
            className="w-full rounded bg-white/5 border border-white/15 px-2.5 py-1.5 text-[11px] font-mono text-white"
          />
          <button
            onClick={handleImportJson}
            className="w-full py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white"
          >
            导入到创意工坊并预览
          </button>
        </div>
      )}

      {/* 搜索与标签筛选 */}
      <div className="flex gap-1.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && loadList(selectedTag, search)}
          placeholder="搜索主题名 / 作者 / 风格..."
          className="flex-1 min-w-0 rounded-lg bg-black/50 border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-fuchsia-400"
        />
        <button
          onClick={() => loadList(selectedTag, search)}
          className="px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200"
          title="搜索"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1">
        {['全部', ...tags].map((t) => (
          <button
            key={t}
            onClick={() => setSelectedTag(t)}
            className={`px-2 py-0.5 rounded-full text-[10px] border transition ${
              selectedTag === t
                ? 'bg-fuchsia-500/25 border-fuchsia-400 text-white'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* 主题卡片列表 */}
      <div className="space-y-2.5 pt-1">
        {themes.map((theme) => {
          const isActive = activeThemeId === theme.id;
          return (
            <div
              key={theme.id}
              className={`rounded-xl border overflow-hidden transition ${
                isActive
                  ? 'border-fuchsia-400 bg-fuchsia-500/10'
                  : 'border-white/10 bg-white/[0.03] hover:border-white/20'
              }`}
            >
              {/* 顶部氛围色预览条 */}
              <div className="h-10 w-full relative" style={{ background: theme.style.css_gradient }}>
                <div className="absolute top-1.5 left-2 flex items-center gap-1">
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      theme.source === 'official'
                        ? 'bg-black/60 text-fuchsia-200'
                        : 'bg-emerald-950/80 text-emerald-300'
                    }`}
                  >
                    {theme.source === 'official' ? '官方精选' : '社区主题'}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/55 text-slate-200">
                    {theme.showcase.mode === 'featured' ? '精选630' : '双联506+100'} · {theme.showcase.export_format.toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="p-2.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{theme.name}</div>
                    <div className="text-[10px] text-slate-400">by {theme.author}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleLike(theme)}
                      className={`px-1.5 py-1 rounded text-[11px] flex items-center gap-1 transition ${
                        theme.liked_by_me
                          ? 'bg-rose-500/25 text-rose-300'
                          : 'bg-white/5 hover:bg-white/15 text-slate-300'
                      }`}
                      title="点赞收藏"
                    >
                      <Heart className={`w-3 h-3 ${theme.liked_by_me ? 'fill-rose-400 text-rose-400' : ''}`} />
                      <span>{theme.likes_count ?? 0}</span>
                    </button>
                    <button
                      onClick={() => handleCopyJson(theme)}
                      className="p-1 rounded bg-white/5 hover:bg-white/15 text-slate-300"
                      title="复制主题 JSON 分享给好友或 AI Agent"
                    >
                      {copiedId === theme.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">{theme.description}</p>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {theme.tags.map((tg) => (
                    <span key={tg} className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                      #{tg}
                    </span>
                  ))}
                </div>

                <button
                  onClick={() => onApplyTheme(theme)}
                  className="w-full mt-1 py-1.5 rounded-lg bg-white/10 hover:bg-fuchsia-500/30 text-xs font-medium text-white flex items-center justify-center gap-1 transition"
                >
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />
                  {isActive ? '当前已套用（重新重置参数）' : '一键套用到 1:1 模拟器预览'}
                </button>
              </div>
            </div>
          );
        })}

        {themes.length === 0 && (
          <div className="text-center py-8 text-xs text-slate-500 flex flex-col items-center gap-2">
            <Store className="w-5 h-5 opacity-60" />
            <span>暂无匹配的社区主题，试试清空筛选或发布第一个！</span>
          </div>
        )}
      </div>
    </div>
  );
};
