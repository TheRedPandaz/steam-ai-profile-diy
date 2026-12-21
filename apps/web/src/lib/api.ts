import type { ProfileSnapshot } from '@steam-diy/steam-specs';

export interface PresetBackground {
  id: string;
  name: string;
  tag: string;
  theme_name: string;
  is_transparent_theme: boolean;
  accent_color: string;
  secondary_color: string;
  css_gradient: string;
  background_url: string;
}

export interface BioTemplate {
  id: string;
  name: string;
  category: string;
  template: string;
  defaults: Record<string, string>;
  notice?: string;
}

export interface InfoBoxTemplate {
  id: string;
  name: string;
  category: string;
  title: string;
  body: string;
}

export interface ExportFileInfo {
  id: string;
  label: string;
  filename: string;
  width: number;
  height: number;
  format: 'png' | 'gif';
  bytes: number;
  max_bytes?: number;
  within_5mb: boolean;
  trailer_patched: boolean;
  spacer_patched?: boolean;
  download_url: string;
  sha256: string;
}

export interface SyncJobInfo {
  job_id: string;
  token: string;
  export_id: string;
  steam_id: string;
  showcase_mode: string;
  status: string;
  files: ExportFileInfo[];
  summary_bbcode: string;
  uploaded_item_ids: string[];
  message: string;
}

export interface ComposeExportResponse {
  export_id: string;
  meta: {
    mode: string;
    blend_mode: string;
    canvas_width: number;
    height: number;
    cutout_engine: string;
    dominant_color: string;
  };
  bundle: {
    files: ExportFileInfo[];
    zip_url: string;
    all_within_5mb: boolean;
  };
  previews: Array<{
    id: string;
    label: string;
    width: number;
    height: number;
    data_url: string;
  }>;
  sync_job: SyncJobInfo;
}

export async function fetchPresets(): Promise<{
  backgrounds: PresetBackground[];
  bio_templates: BioTemplate[];
  info_box_templates?: InfoBoxTemplate[];
}> {
  const res = await fetch('/api/presets');
  if (!res.ok) throw new Error('加载预设失败');
  return res.json();
}

export async function importSteamProfile(query: string): Promise<ProfileSnapshot & { warnings?: string[] }> {
  const res = await fetch('/api/steam/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Steam 主页导入失败');
  return data;
}

export async function renderBio(templateId: string, variables?: Record<string, string>) {
  const res = await fetch('/api/bio/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ template_id: templateId, variables }),
  });
  return res.json();
}

export async function validateBio(bbcode: string) {
  const res = await fetch('/api/bio/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bbcode }),
  });
  return res.json();
}

export async function composeAndExport(formData: FormData): Promise<ComposeExportResponse> {
  const res = await fetch('/api/compose-and-export', {
    method: 'POST',
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || '合成导出失败');
  return data;
}

export interface AuthUser {
  id: number;
  email?: string | null;
  username: string;
  steam_id?: string | null;
  avatar_url?: string;
  role: string;
}

const TOKEN_KEY = 'steam_diy_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function authHeaders(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function registerUser(email: string, username: string, password: string): Promise<{ access_token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || '注册失败');
  setStoredToken(data.access_token);
  return data;
}

export async function loginUser(identifier: string, password: string): Promise<{ access_token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || '登录失败');
  setStoredToken(data.access_token);
  return data;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!getStoredToken()) return null;
  const res = await fetch('/api/auth/me', { headers: authHeaders() });
  if (!res.ok) {
    setStoredToken(null);
    return null;
  }
  const data = await res.json();
  return data.user || null;
}

export interface CommunityTheme {
  id: string;
  name: string;
  author: string;
  description: string;
  tags: string[];
  source?: 'official' | 'community';
  likes_count?: number;
  liked_by_me?: boolean;
  recommended_steam_items?: {
    special_profile?: string;
    background_hint?: string;
  };
  showcase: {
    mode: 'featured' | 'artwork_dual' | 'workshop_5' | 'screenshot_4' | 'guide_4';
    blend_mode: 'baked' | 'transparent';
    height: number;
    export_format: 'png' | 'gif';
    add_particles?: boolean;
    patch_hex21?: boolean;
  };
  style: {
    preset_id: string;
    background_url?: string;
    css_gradient: string;
    accent_color?: string;
    secondary_color?: string;
    is_transparent_theme: boolean;
    light_wrap: number;
    color_match: number;
    fg_scale?: number;
    fg_offset_x?: number;
    fg_offset_y?: number;
  };
  bio: {
    template_id?: string;
    bbcode: string;
  };
}

export async function fetchThemes(tag?: string, q?: string): Promise<{
  themes: CommunityTheme[];
  tags: string[];
}> {
  const params = new URLSearchParams();
  if (tag && tag !== '全部') params.set('tag', tag);
  if (q && q.trim()) params.set('q', q.trim());
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`/api/themes${qs}`, { headers: authHeaders() });
  if (!res.ok) throw new Error('加载创意工坊主题失败');
  return res.json();
}

export async function saveCommunityTheme(payload: Partial<CommunityTheme>): Promise<CommunityTheme> {
  const res = await fetch('/api/themes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || '保存主题失败');
  return data;
}

export async function toggleThemeLike(themeId: string): Promise<{ theme_id: string; liked: boolean; likes_count: number }> {
  const res = await fetch(`/api/themes/${themeId}/like`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || '操作失败，请先登录');
  return data;
}

export async function getSyncJob(jobId: string): Promise<SyncJobInfo> {
  const res = await fetch(`/api/sync/jobs/${jobId}`);
  if (!res.ok) throw new Error('查询同步状态失败');
  return res.json();
}

export interface PointsCostItem {
  part_id: string;
  category: string;
  name: string;
  points: number;
  verified: boolean;
  source_label: string;
  shop_url: string;
  note?: string;
}

export interface PointsEstimateResponse {
  total_points: number;
  item_count: number;
  usd_equivalent: number;
  cny_equivalent: number;
  items: PointsCostItem[];
  non_points_items: Array<{ part_id: string; label: string; url: string }>;
}

export async function estimateSteamPoints(parts: unknown[]): Promise<PointsEstimateResponse> {
  const res = await fetch('/api/steam/estimate-points', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parts }),
  });
  if (!res.ok) throw new Error('Steam 点数统计失败');
  return res.json();
}
