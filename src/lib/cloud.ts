import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { sessionStorage } from './sessionStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const cloud = url && /^https:\/\/[a-z0-9.-]+\/?$/i.test(url) && key?.startsWith('sb_publishable_')
  ? createClient(url, key, { auth: {
      storage: sessionStorage,
      autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web',
    } })
  : null;
