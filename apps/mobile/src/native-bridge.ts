/**
 * BRAVO ERP 2027 — Capacitor Mobile/Tablet Native Bridge
 * Supports Android phones/tablets, iPhone (iOS), and iPad (iPadOS).
 * Gracefully degrades to browser APIs when executed on Web/Desktop.
 */

export interface NativeCapabilities {
  isNative: boolean;
  platform: 'android' | 'ios' | 'web';
}

export function getNativeCapabilities(): NativeCapabilities {
  const cap = (globalThis as unknown as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  const rawPlatform = cap?.getPlatform?.() || 'web';
  const platform = rawPlatform === 'android' ? 'android' : rawPlatform === 'ios' ? 'ios' : 'web';
  return { isNative, platform };
}

export async function capturePhotoDataUrl(): Promise<string | null> {
  const { isNative } = getNativeCapabilities();
  if (!isNative) return null;
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
  const photo = await Camera.getPhoto({
    quality: 82,
    allowEditing: true,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
  });
  return photo.dataUrl ?? null;
}

export async function subscribeNetworkStatus(cb: (connected: boolean) => void): Promise<() => void> {
  const { isNative } = getNativeCapabilities();
  if (!isNative) {
    const onUp = () => cb(true);
    const onDown = () => cb(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }
  const { Network } = await import('@capacitor/network');
  const status = await Network.getStatus();
  cb(status.connected);
  const handle = await Network.addListener('networkStatusChange', (s) => cb(s.connected));
  return () => {
    void handle.remove();
  };
}
