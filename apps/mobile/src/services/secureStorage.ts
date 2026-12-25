import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'kip_auth_access_token';
const REFRESH_TOKEN_KEY = 'kip_auth_refresh_token';
const SESSION_USER_ID_KEY = 'kip_auth_user_id';

/**
 * Hardware-backed secure storage (iOS Keychain / Android Keystore via expo-secure-store).
 * Never store authentication tokens or secrets in AsyncStorage or plain SQLite tables.
 */
export const secureAuthStorage = {
  async saveTokens(accessToken: string, refreshToken: string, userId: string): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
      SecureStore.setItemAsync(SESSION_USER_ID_KEY, userId, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
    ]);
  },

  async getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async getUserId(): Promise<string | null> {
    return SecureStore.getItemAsync(SESSION_USER_ID_KEY);
  },

  async clearSession(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(SESSION_USER_ID_KEY),
    ]);
  },
};
