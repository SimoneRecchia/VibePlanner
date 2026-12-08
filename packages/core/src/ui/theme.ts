import { useColorScheme } from 'react-native';

import type { Tone } from '../types';

export interface Theme {
  dark: boolean;
  colors: {
    bg: string;
    card: string;
    cardAlt: string;
    text: string;
    muted: string;
    faint: string;
    border: string;
    primary: string;
    onPrimary: string;
    success: string;
    warning: string;
    danger: string;
    info: string;
  };
}

const light: Theme = {
  dark: false,
  colors: {
    bg: '#F4F4F8',
    card: '#FFFFFF',
    cardAlt: '#EDEDF3',
    text: '#17171C',
    muted: '#5F6170',
    faint: '#9A9CAB',
    border: '#E2E2EA',
    primary: '#5B5BD6',
    onPrimary: '#FFFFFF',
    success: '#1E9E6A',
    warning: '#C77A0A',
    danger: '#D93D42',
    info: '#2F7FD8',
  },
};

const dark: Theme = {
  dark: true,
  colors: {
    bg: '#0F0F12',
    card: '#1B1B20',
    cardAlt: '#26262D',
    text: '#F2F2F5',
    muted: '#A6A8B5',
    faint: '#6F7180',
    border: '#2E2E36',
    primary: '#8E8EF5',
    onPrimary: '#101014',
    success: '#3DD68C',
    warning: '#F5B544',
    danger: '#FF6369',
    info: '#70B8FF',
  },
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export function toneColor(theme: Theme, tone: Tone | undefined): string {
  switch (tone) {
    case 'success':
      return theme.colors.success;
    case 'warning':
      return theme.colors.warning;
    case 'danger':
      return theme.colors.danger;
    case 'info':
      return theme.colors.info;
    default:
      return theme.colors.muted;
  }
}

/** Colore con trasparenza (per sfondi tenui di badge e icone). */
export function alpha(hex: string, opacity: number): string {
  const a = Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0');
  return hex.length === 7 ? hex + a : hex;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
