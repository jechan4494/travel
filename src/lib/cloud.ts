import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { sessionStorage } from './sessionStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

// HTTPS only, except a local Supabase (supabase start, or the E2E stack) on this computer in development.
const local = __DEV__ && !!url && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(url);
export const cloud = url && (/^https:\/\/[a-z0-9.-]+\/?$/i.test(url) || local) && key?.startsWith('sb_publishable_')
  ? createClient(url, key, { auth: {
      storage: sessionStorage,
      autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web',
    } })
  : null;
