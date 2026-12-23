import * as SecureStore from 'expo-secure-store';

// AFTER_FIRST_UNLOCK (device only): the background location task must read the session while the iPhone is
// locked in a pocket. The default (WHEN_UNLOCKED) would make every background update fail until it is unlocked.
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const sessionStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key, options),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value, options),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key, options),
};
