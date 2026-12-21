import { storage } from 'wxt/utils/storage';
import { DEFAULT_SETTINGS, type UserSettings } from './types';

export const settingsStorage = storage.defineItem<UserSettings>('local:xplugin:settings', {
  fallback: DEFAULT_SETTINGS,
});

export interface SessionStats {
  tweetsCaptured: number;
  lastUpdated: number;
}

export const statsStorage = storage.defineItem<SessionStats>('local:xplugin:stats', {
  fallback: {
    tweetsCaptured: 0,
    lastUpdated: 0,
  },
});
