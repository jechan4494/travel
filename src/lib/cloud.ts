import 'react-native-url-polyfill/auto';
import { createClient, processLock } from '@supabase/supabase-js';
import * as secure from 'expo-secure-store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const cloud = url && /^https:\/\/[a-z0-9.-]+\/?$/i.test(url) && key?.startsWith('sb_publishable_')
  ? createClient(url, key, { auth: {
      storage: {
        getItem: secure.getItemAsync,
        setItem: secure.setItemAsync,
        removeItem: secure.deleteItemAsync,
      },
      autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, lock: processLock,
    } })
  : null;
