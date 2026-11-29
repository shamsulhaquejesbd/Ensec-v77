import { createClient, SupabaseClient } from '@supabase/supabase-js';

// All database URLs and API keys stay strictly on the server.
// The browser communicates through the authenticated /api/supabase-proxy endpoint.
export const DEFAULT_SUPABASE_URL = '';

const LEGACY_STORAGE_KEYS = [
  'ensec_supabase_url',
  'ensec_supabase_anon_key',
  'ensec_supabase_configured_project_id',
];

if (typeof window !== 'undefined') {
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage cleanup restrictions
  }
}

let serverSupabaseAvailable = false;
let sessionTokenGetter: () => string | null = () => null;
let cachedProxyClient: SupabaseClient | null = null;

export const registerSupabaseSessionTokenGetter = (getter: () => string | null) => {
  sessionTokenGetter = getter;
};

export const setServerSupabaseAvailable = (available: boolean) => {
  const next = Boolean(available);
  if (serverSupabaseAvailable !== next) {
    serverSupabaseAvailable = next;
    cachedProxyClient = null;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ensec-supabase-config-changed'));
    }
  }
};

export const getSupabaseUrl = (): string => '';

export const getSupabaseAnonKey = (): string => '';

const proxiedSupabaseFetch: typeof fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const token = sessionTokenGetter();
  const headers = new Headers(init?.headers || {});
  // Strip any dummy placeholder key header before forwarding to our own origin proxy
  headers.delete('apikey');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('x-erp-session-token', token);
  } else {
    headers.delete('Authorization');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');

  return fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });
};

export const getSupabase = (): SupabaseClient | null => {
  if (typeof window === 'undefined' || !serverSupabaseAvailable) {
    return null;
  }

  if (cachedProxyClient) {
    return cachedProxyClient;
  }

  try {
    const proxyBaseUrl = `${window.location.origin}/api/supabase-proxy`;
    cachedProxyClient = createClient(proxyBaseUrl, 'server-proxied', {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: proxiedSupabaseFetch,
      },
    });
    return cachedProxyClient;
  } catch (err) {
    console.error('Failed to initialize proxied Supabase client:', err);
    return null;
  }
};

export const checkSupabaseConfigured = (): boolean => serverSupabaseAvailable;

export const isSupabaseConfigured: boolean = false;

export const supabase: SupabaseClient | null = null;

export const saveSupabaseConfig = (_url: string, _anonKey: string) => {
  // Server-side environment variables manage database credentials; browser does not store API keys.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ensec-supabase-config-changed'));
  }
};

export const clearSupabaseConfig = () => {
  cachedProxyClient = null;
  if (typeof window !== 'undefined') {
    for (const key of LEGACY_STORAGE_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
    window.dispatchEvent(new Event('ensec-supabase-config-changed'));
  }
};

export const testSupabaseConnection = async (
  _url?: string,
  _anonKey?: string
): Promise<{ success: boolean; message: string }> => {
  try {
    const token = sessionTokenGetter();
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-erp-session-token'] = token;
    }
    const resp = await fetch('/api/supabase-status', {
      headers,
      credentials: 'include',
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { success: false, message: data?.message || data?.error || 'Unable to verify database connection.' };
    }
    setServerSupabaseAvailable(Boolean(data.configured));
    return {
      success: Boolean(data.success ?? data.configured),
      message: data.message || (data.configured ? 'Connected via secure server proxy.' : 'Server database is not configured.'),
    };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Connection test failed.' };
  }
};

export const testProductsTableConnection = async (
  _url?: string,
  _anonKey?: string
): Promise<{ success: boolean; message: string; tableExists: boolean; rowCount?: number }> => {
  try {
    const client = getSupabase();
    if (!client) {
      return { success: false, message: 'Server database connection is not configured.', tableExists: false };
    }
    const { data, count, error } = await client.from('products').select('id', { count: 'exact' }).limit(1);
    if (error) {
      if (error.code === '42P01' || (error.message && error.message.includes('relation "public.products" does not exist'))) {
        return { success: true, message: 'Connected to Supabase! But the "products" table does not exist yet.', tableExists: false };
      }
      return { success: false, message: `Supabase error: ${error.message}`, tableExists: false };
    }
    const rowCount = count !== null ? count : (data?.length || 0);
    return { success: true, message: `Connected via server proxy! "products" table is online (${rowCount} total products).`, tableExists: true, rowCount };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Connection test failed.', tableExists: false };
  }
};

export const testCategoriesTableConnection = async (
  _url?: string,
  _anonKey?: string
): Promise<{ success: boolean; message: string; tableExists: boolean; rowCount?: number }> => {
  try {
    const client = getSupabase();
    if (!client) {
      return { success: false, message: 'Server database connection is not configured.', tableExists: false };
    }
    const { data, count, error } = await client.from('product_categories').select('id', { count: 'exact' });
    if (error) {
      if (error.code === '42P01' || (error.message && error.message.includes('relation "public.product_categories" does not exist'))) {
        return { success: true, message: 'Connected to Supabase! But "product_categories" table does not exist yet.', tableExists: false };
      }
      return { success: false, message: `Supabase error: ${error.message}`, tableExists: false };
    }
    const rowCount = count !== null ? count : (data?.length || 0);
    return { success: true, message: `Connected via server proxy! "product_categories" table is online (${rowCount} categories).`, tableExists: true, rowCount };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Connection test failed.', tableExists: false };
  }
};
