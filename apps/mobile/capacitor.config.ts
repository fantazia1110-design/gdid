import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bravoerp.industrial2027',
  appName: 'BRAVO ERP 2027',
  webDir: '../web/public',
  server: {
    url: process.env.BRAVO_MOBILE_SERVER_URL || 'https://app.bravo-erp.example',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#080a10',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#080a10',
    preferredContentMode: 'recommended',
    allowsLinkPreview: false,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#080a10',
    },
  },
};

export default config;
