// --- Konfigurasi Koneksi Supabase ---
const SUPABASE_URL = 'https://vxjmhbgzdnvxuakuttlj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_N-qx0JwmEGLsqzxkv80-_A_-Q6jyh4I';

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);