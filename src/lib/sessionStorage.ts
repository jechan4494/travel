import * as SecureStore from 'expo-secure-store';

// AFTER_FIRST_UNLOCK (device only): the background location task must read the session while the iPhone is
// locked in a pocket. The default (WHEN_UNLOCKED) would make every background update fail until it is unlocked.
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const sessionStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key, options),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value, options),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key, options),
};

/** On a phone the session always stays in the Keychain / Keystore of this device ("로그인 상태 유지" is the web's choice). */
export function rememberLogin(_on: boolean) {}
export const remembersLogin = () => true;
