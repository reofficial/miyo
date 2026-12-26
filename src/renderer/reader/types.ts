export type SettingsTab = 'sensei' | 'voice' | 'reading' | 'capture' | 'about';

export interface ToastItem {
  id: number;
  message: string;
  kind: 'success' | 'info' | 'error';
}
