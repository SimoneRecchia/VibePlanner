import type { ScanInput } from '../types';

/** Nel browser non c'è lettore di codici: resta solo l'inserimento manuale. */
export function ScannerCamera(_props: { torch: boolean; onScan: (scan: ScanInput) => void }) {
  return null;
}

export const cameraAvailable = false;
