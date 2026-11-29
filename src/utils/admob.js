import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
} from '@capacitor-community/admob';

/**
 * Google's official Android AdMob Test IDs.
 * Before publishing to Google Play, replace these with your real AdMob IDs
 * from https://admob.google.com and update the APPLICATION_ID meta-data in
 * android/app/src/main/AndroidManifest.xml.
 */
export const ADMOB_CONFIG = {
  isTesting: false,
  bannerId: 'ca-app-pub-1619071193381292/6314822323',
  interstitialId: 'ca-app-pub-1619071193381292/9907804162',
  rewardedId: 'ca-app-pub-1619071193381292/9212448408',
};

let initialized = false;
let initPromise = null;
let bannerVisible = false;
let interstitialReady = false;
let lastInterstitialAt = 0;
const INTERSTITIAL_COOLDOWN_MS = 45000;

function isNative() {
  return Capacitor.isNativePlatform();
}

export async function initAdMob() {
  if (!isNative()) return false;
  if (initialized) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await AdMob.initialize({
        initializeForTesting: ADMOB_CONFIG.isTesting,
      });
      initialized = true;
      preloadInterstitial();
      return true;
    } catch (err) {
      console.warn('[AdMob] init failed:', err?.message || err);
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

export async function showLobbyBanner() {
  if (!isNative()) return;
  const ok = await initAdMob();
  if (!ok || bannerVisible) return;

  try {
    await AdMob.showBanner({
      adId: ADMOB_CONFIG.bannerId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: ADMOB_CONFIG.isTesting,
    });
    bannerVisible = true;
  } catch (err) {
    console.warn('[AdMob] showBanner failed:', err?.message || err);
  }
}

export async function hideLobbyBanner() {
  if (!isNative() || !bannerVisible) return;
  try {
    await AdMob.hideBanner();
    bannerVisible = false;
  } catch (err) {
    console.warn('[AdMob] hideBanner failed:', err?.message || err);
  }
}

export async function preloadInterstitial() {
  if (!isNative()) return;
  const ok = await initAdMob();
  if (!ok || interstitialReady) return;

  try {
    await AdMob.prepareInterstitial({
      adId: ADMOB_CONFIG.interstitialId,
      isTesting: ADMOB_CONFIG.isTesting,
    });
    interstitialReady = true;
  } catch (err) {
    interstitialReady = false;
    console.warn('[AdMob] prepareInterstitial failed:', err?.message || err);
  }
}

export async function showMatchEndInterstitial(options = {}) {
  const { force = false } = options;
  if (!isNative()) return false;
  const now = Date.now();
  if (!force && now - lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) {
    return false;
  }

  const ok = await initAdMob();
  if (!ok) return false;

  try {
    if (!interstitialReady) {
      await AdMob.prepareInterstitial({
        adId: ADMOB_CONFIG.interstitialId,
        isTesting: ADMOB_CONFIG.isTesting,
      });
    }
    interstitialReady = false;
    await AdMob.showInterstitial();
    lastInterstitialAt = Date.now();
    // Preload next interstitial in background
    preloadInterstitial();
    return true;
  } catch (err) {
    interstitialReady = false;
    console.warn('[AdMob] showInterstitial failed:', err?.message || err);
    preloadInterstitial();
    return false;
  }
}

export async function showRewardedCoinsAd() {
  if (!isNative()) {
    return { rewarded: false, unavailable: true, message: 'Rewarded Ads are available in the Android app.' };
  }

  const ok = await initAdMob();
  if (!ok) {
    return { rewarded: false, unavailable: true, message: 'AdMob could not initialize.' };
  }

  try {
    await AdMob.prepareRewardVideoAd({
      adId: ADMOB_CONFIG.rewardedId,
      isTesting: ADMOB_CONFIG.isTesting,
    });
    const reward = await AdMob.showRewardVideoAd();
    if (reward && (reward.amount > 0 || reward.type)) {
      return { rewarded: true, coins: 200, gems: 0 };
    }
    return { rewarded: false, message: 'Watch the full video to earn rewards.' };
  } catch (err) {
    console.warn('[AdMob] Rewarded ad failed:', err?.message || err);
    return { rewarded: false, message: 'Ad not ready right now. Try again in a moment!' };
  }
}
