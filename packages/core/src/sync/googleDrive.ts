import type { SyncProvider, SyncSnapshot } from './engine';

/** Accesso a Google fornito dall'app (il core non dipende da nessuna libreria di login). */
export interface GoogleAuth {
  isConfigured(): boolean;
  currentEmail(): Promise<string | null>;
  signIn(): Promise<string | null>;
  signOut(): Promise<void>;
  /** Token valido per lo scope drive.appdata. */
  getAccessToken(): Promise<string | null>;
}

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE_NAME = 'vibeplanner-data.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/**
 * Salva un unico file JSON nella cartella "appDataFolder" del Drive dell'utente:
 * è nascosta, la vede solo questa app e non serve nessun server nostro.
 */
export function createGoogleDriveProvider(auth: GoogleAuth, fetchImpl: typeof fetch = fetch): SyncProvider {
  const call = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const token = await auth.getAccessToken();
    if (!token) throw new Error('Accesso a Google scaduto');
    const res = await fetchImpl(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Google Drive ha risposto ${res.status}`);
    return res;
  };

  const findFileId = async (): Promise<string | null> => {
    const q = encodeURIComponent(`name = '${FILE_NAME}'`);
    const res = await call(`${API}?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`);
    const json = (await res.json()) as { files?: { id: string }[] };
    return json.files?.[0]?.id ?? null;
  };

  return {
    id: 'google-drive',
    label: 'Google Drive',
    isConfigured: () => auth.isConfigured(),
    account: () => auth.currentEmail(),
    signIn: () => auth.signIn(),
    signOut: () => auth.signOut(),

    async pull(): Promise<SyncSnapshot | null> {
      const id = await findFileId();
      if (!id) return null;
      const res = await call(`${API}/${id}?alt=media`);
      const json = (await res.json()) as SyncSnapshot;
      return json && Array.isArray(json.docs) ? json : null;
    },

    async push(snapshot: SyncSnapshot): Promise<void> {
      const body = JSON.stringify(snapshot);
      const id = await findFileId();
      if (id) {
        await call(`${UPLOAD}/${id}?uploadType=media`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
        return;
      }
      const boundary = 'vibeplanner-boundary';
      const metadata = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] });
      await call(`${UPLOAD}?uploadType=multipart`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body:
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
          `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`,
      });
    },
  };
}
