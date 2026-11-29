import { supabase } from './supabaseClient.js';

export async function checkUserSession() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;

    const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

    return { ...session.user, ...profile };
}

export async function handleLogin(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
}

export async function handleLogout() {
    await supabase.auth.signOut();
    window.location.reload();
}