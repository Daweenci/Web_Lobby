import { toast } from 'sonner';
import { t, tServer } from '@/i18n';
import { useStore } from '@/store';
import { MessageTypes } from '@/structs';
import { applyTheme, type Theme } from '@/theme';
import type { Handlers, Send } from './types';

// Eigenes Profil: Bild, Farbschema, Gemini-Schlüssel

export const profileHandlers: Handlers = {
  [MessageTypes.ResponseAvatarChanged]: (data) => {
    useStore.getState().changeAvatar(data.playerID, data.avatar);
    // Ein Pfad ist immer das zuletzt hochgeladene Bild
    if (data.playerID === useStore.getState().player.id && data.avatar.startsWith('/')) {
      useStore.getState().setOwnPicture(data.avatar);
    }
  },

  [MessageTypes.ResponseAPIKeyStatus]: (data) => {
    useStore.getState().setHasApiKey(data.hasApiKey);
    if (data.code || data.error) useStore.getState().setFormError('apiKey', tServer(data.code, data.params, data.error));
    else toast(data.hasApiKey ? t('toast.apiKeySaved') : t('toast.apiKeyRemoved'));
  },

  [MessageTypes.ResponseKeySaver]: (data) => {
    useStore.getState().setKeySaver(data.enabled);
  },
};

let themeTimer: number | undefined;
export const cancelThemeSave = () => window.clearTimeout(themeTimer);

export const profileRequests = (sendMessage: Send) => ({
  setApiKey: (apiKey: string) =>
    sendMessage({ type: MessageTypes.RequestSetAPIKey, apiKey }),

  setKeySaver: (enabled: boolean) =>
    sendMessage({ type: MessageTypes.RequestSetKeySaver, enabled }),

  setAvatar: (avatar: string) =>
    sendMessage({ type: MessageTypes.RequestSetAvatar, avatar }),

  // Beim Ziehen im Farbwähler ändert sich die Farbe dauernd, gespeichert wird erst die letzte
  setTheme: (theme: Theme) => {
    applyTheme(theme);
    window.clearTimeout(themeTimer);
    themeTimer = window.setTimeout(
      () => sendMessage({ type: MessageTypes.RequestSetTheme, theme }), 300,
    );
  },
});
