import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.morningstride.app',
  appName: 'Mile Hunters',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Allow HTTP local Wi-Fi backend testing inside Android APK (e.g. http://192.168.1.5:4000)
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0B1120',
  },
};

export default config;
