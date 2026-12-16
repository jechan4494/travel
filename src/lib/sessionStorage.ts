import * as SecureStore from 'expo-secure-store';

// Metro uses the web-specific implementation in browsers and this fallback on native platforms.
export const sessionStorage = {
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
  removeItem: SecureStore.deleteItemAsync,
};
