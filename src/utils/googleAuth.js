import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';

/**
 * Paste your Google Cloud OAuth 2.0 Web Client ID below (or set VITE_GOOGLE_WEB_CLIENT_ID)
 * to enable native Android Google Sign-In via Credential Manager.
 * Example: '1234567890-abcdefg.apps.googleusercontent.com'
 */
export const GOOGLE_WEB_CLIENT_ID =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID) ||
  '357216746485-t23gkunoauhque1upmqilbo842idpo4i.apps.googleusercontent.com';

let initialized = false;

export function isNativeGoogleAuthConfigured() {
  return Capacitor.isNativePlatform() && Boolean(GOOGLE_WEB_CLIENT_ID);
}

export async function signInWithGoogleNative() {
  if (!isNativeGoogleAuthConfigured()) {
    return { configured: false };
  }

  try {
    if (!initialized) {
      await SocialLogin.initialize({
        google: {
          webClientId: GOOGLE_WEB_CLIENT_ID,
          mode: 'online',
        },
      });
      initialized = true;
    }

    const res = await SocialLogin.login({
      provider: 'google',
      options: {
        scopes: ['email', 'profile'],
      },
    });

    const profile = res?.result?.profile;
    if (profile && (profile.email || profile.name || profile.id)) {
      return {
        configured: true,
        success: true,
        userInfo: {
          sub: profile.id || res.result.idToken || `g_${Date.now()}`,
          name: profile.name || profile.givenName || 'Google Player',
          email: profile.email || '',
          picture: profile.imageUrl || '',
        },
      };
    }

    return { configured: true, success: false, message: 'Google sign-in returned no profile.' };
  } catch (err) {
    if (err?.code === 'USER_CANCELLED') {
      return { configured: true, success: false, cancelled: true, message: 'Google sign-in cancelled.' };
    }
    return {
      configured: true,
      success: false,
      message: err?.message || 'Google sign-in failed.',
    };
  }
}

export async function signOutGoogleNative() {
  if (!isNativeGoogleAuthConfigured()) return;
  try {
    await SocialLogin.logout({ provider: 'google' });
  } catch {
    // Ignore logout errors when session isn't active
  }
}
