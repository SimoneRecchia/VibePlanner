import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useT } from '../react';
import type { ScanInput } from '../types';
import { Button, EmptyState } from '../ui/components';

/** Anteprima della fotocamera che legge codici a barre 1D e 2D (Android / iOS). */
export function ScannerCamera(props: { torch: boolean; onScan: (scan: ScanInput) => void }) {
  const t = useT();
  const [permission, request] = useCameraPermissions();

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) request();
  }, [permission, request]);

  if (!permission?.granted) {
    return (
      <EmptyState
        icon="camera-outline"
        title={t('scanner.permissionTitle')}
        text={t('scanner.permissionText')}
        action={permission?.canAskAgain ? <Button label={t('scanner.allow')} onPress={() => request()} /> : undefined}
      />
    );
  }
  return (
    <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        enableTorch={props.torch}
        barcodeScannerSettings={{
          barcodeTypes: ['code39', 'datamatrix', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'qr', 'itf14'],
        }}
        onBarcodeScanned={(result) => props.onScan({ type: String(result.type).toLowerCase(), data: result.data })}
      />
    </View>
  );
}

export const cameraAvailable = true;
