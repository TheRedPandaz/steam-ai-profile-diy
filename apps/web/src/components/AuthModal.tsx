import React, { useState } from 'react';
import { X, LogIn, UserPlus, ShieldCheck } from 'lucide-react';
import { loginUser, registerUser, type AuthUser } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res =
        mode === 'register'
          ? await registerUser(email, username, password)
          : await loginUser(email, password);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#121722] border border-white/15 shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-white">
            {mode === 'register' ? '注册社区账号' : '登录社区账号'}
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Steam OpenID 一键登录 */}
        <a
          href="/api/auth/steam/login"
          className="w-full py-2.5 px-3 rounded-lg bg-[#1b2838] hover:bg-[#2a475e] border border-cyan-500/40 text-xs font-medium text-cyan-100 flex items-center justify-center gap-2 transition"
        >
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          通过 Steam OpenID 2.0 一键安全登录（免密码）
        </a>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <div className="h-px flex-1 bg-white/10" />
          <span>或使用邮箱账号</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={mode === 'register' ? '邮箱地址' : '邮箱或用户名'}
            className="w-full rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-400"
          />
          {mode === 'register' && (
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="社区昵称（发布主题时显示）"
              className="w-full rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-400"
            />
          )}
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="密码（至少 6 位）"
            className="w-full rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-400"
          />

          {error && <div className="text-[11px] text-rose-300 bg-rose-500/10 rounded p-2">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 rounded-lg bg-gradient-to-r from-fuchsia-600 to-cyan-600 hover:from-fuchsia-500 hover:to-cyan-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
          >
            {mode === 'register' ? <UserPlus className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
            {loading ? '提交中...' : mode === 'register' ? '立即注册' : '立即登录'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400">
          {mode === 'register' ? (
            <>
              已有账号？{' '}
              <button onClick={() => setMode('login')} className="text-cyan-300 hover:underline">
                去登录
              </button>
            </>
          ) : (
            <>
              还没有账号？{' '}
              <button onClick={() => setMode('register')} className="text-fuchsia-300 hover:underline">
                免费注册
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
