import * as Crypto from 'expo-crypto';

// React Native has no Web Crypto. Supabase uses it for the one-time proof (PKCE, S256) of a sign-in through the browser;
// without it the proof would be made from Math.random and sent in the clear.
const g = globalThis as { crypto?: unknown };
g.crypto ??= {
  getRandomValues: Crypto.getRandomValues,
  randomUUID: Crypto.randomUUID,
  subtle: { digest: (name: string, data: BufferSource) => Crypto.digest(name as Crypto.CryptoDigestAlgorithm, data) },
};
