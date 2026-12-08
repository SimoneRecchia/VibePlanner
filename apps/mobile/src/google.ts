import { DRIVE_APPDATA_SCOPE, type GoogleAuth } from '@vibeplanner/core';
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Accesso a Google per salvare i dati nella cartella nascosta dell'app su Drive.
 *
 * Funziona appena esistono i client OAuth (vedi docs/google-drive.md): fino ad allora
 * `isConfigured()` è false e l'app resta solo in locale, senza errori.
 */
const CLIENT_ID = Platform.select({
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  default: undefined,
});
// Google accetta come destinazione del login lo schema uguale all'identificativo dell'app.
const REDIRECT_URI = 'com.simonerecchia.vibeplanner:/oauthredirect';
const SCOPES = ['openid', 'email', DRIVE_APPDATA_SCOPE];
const STORE_KEY = 'google.session';
const DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

interface Session {
  email: string | null;
  refreshToken?: string;
  accessToken: string;
  expiresAt: number;
}

let cached: Session | null | undefined;

async function load(): Promise<Session | null> {
  if (cached !== undefined) return cached;
  try {
    const raw = await SecureStore.getItemAsync(STORE_KEY);
    cached = raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    cached = null;
  }
  return cached;
}

async function save(session: Session | null) {
  cached = session;
  if (session) await SecureStore.setItemAsync(STORE_KEY, JSON.stringify(session));
  else await SecureStore.deleteItemAsync(STORE_KEY);
}

function toSession(token: AuthSession.TokenResponse, previous?: Session | null): Omit<Session, 'email'> {
  return {
    accessToken: token.accessToken,
    refreshToken: token.refreshToken ?? previous?.refreshToken,
    expiresAt: Date.now() + (token.expiresIn ?? 3600) * 1000,
  };
}

export const googleAuth: GoogleAuth = {
  isConfigured: () => !!CLIENT_ID,

  async currentEmail() {
    const session = await load();
    return session ? (session.email ?? 'Google') : null;
  },

  async signIn() {
    if (!CLIENT_ID) return null;
    const request = new AuthSession.AuthRequest({
      clientId: CLIENT_ID,
      scopes: SCOPES,
      redirectUri: REDIRECT_URI,
      usePKCE: true,
      responseType: AuthSession.ResponseType.Code,
    });
    const result = await request.promptAsync(DISCOVERY);
    if (result.type !== 'success' || !result.params.code) return null;
    const token = await AuthSession.exchangeCodeAsync(
      { clientId: CLIENT_ID, code: result.params.code, redirectUri: REDIRECT_URI, extraParams: { code_verifier: request.codeVerifier ?? '' } },
      DISCOVERY,
    );
    let email: string | null = null;
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token.accessToken}` } });
      email = ((await res.json()) as { email?: string }).email ?? null;
    } catch {
      // l'indirizzo serve solo per mostrarlo nelle impostazioni
    }
    await save({ ...toSession(token), email });
    return email ?? 'Google';
  },

  async signOut() {
    const session = await load();
    if (session && CLIENT_ID) {
      await AuthSession.revokeAsync({ token: session.refreshToken ?? session.accessToken, clientId: CLIENT_ID }, DISCOVERY).catch(() => false);
    }
    await save(null);
  },

  async getAccessToken() {
    const session = await load();
    if (!session || !CLIENT_ID) return null;
    if (session.expiresAt - 60_000 > Date.now()) return session.accessToken;
    if (!session.refreshToken) return null;
    try {
      const token = await AuthSession.refreshAsync({ clientId: CLIENT_ID, refreshToken: session.refreshToken }, DISCOVERY);
      const next = { ...toSession(token, session), email: session.email };
      await save(next);
      return next.accessToken;
    } catch {
      return null;
    }
  },
};
