import { t, tServer } from './i18n';
import { refreshSession } from './session';

// Dateien in public/avatars, dieselbe Liste prüft der Server in avatars.go
export const AVATAR_PRESETS = [
  'skull', 'knight', 'ninja', 'oni', 'ghost', 'astronaut',
  'alien', 'wizard', 'cat', 'fire', 'dice', 'gamepad',
];

const PICTURE_SIDE = 256;
const MAX_WORKING_SIDE = 2048;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function pickPreset(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_PRESETS[hash % AVATAR_PRESETS.length];
}

// Wer noch nichts gewählt hat, bekommt ein festes Bild nach seiner ID
export const resolveAvatar = (playerID: string, avatar: string) => avatar || pickPreset(playerID);

// Hochgeladene Bilder kommen als Pfad vom Server, alles andere ist ein mitgeliefertes Bild
export const avatarUrl = (avatar: string) => (avatar.startsWith('/') ? avatar : `/avatars/${avatar}.svg`);

// Quadratischer Ausschnitt in Pixeln des Bildes
export type Crop = { x: number; y: number; size: number };

// Riesige Fotos werden gleich verkleinert, damit das Verschieben flüssig bleibt
export async function loadPicture(file: File): Promise<ImageBitmap> {
  if (file.size > MAX_FILE_BYTES) throw new Error(t('profile.errTooLarge'));
  try {
    const picture = await createImageBitmap(file);
    const scale = MAX_WORKING_SIDE / Math.max(picture.width, picture.height);
    if (scale >= 1) return picture;
    return await createImageBitmap(picture, {
      resizeWidth: Math.max(1, Math.round(picture.width * scale)),
      resizeHeight: Math.max(1, Math.round(picture.height * scale)),
      resizeQuality: 'high',
    });
  } catch {
    throw new Error(t('profile.errNotUsable'));
  }
}

export function drawCrop(canvas: HTMLCanvasElement, picture: ImageBitmap, { x, y, size }: Crop) {
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#34363f'; // hinter durchsichtigen Stellen
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, x, y, size, size, 0, 0, canvas.width, canvas.height);
}

function exportCrop(picture: ImageBitmap, crop: Crop): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PICTURE_SIDE;
  drawCrop(canvas, picture, crop);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('profile.uploadFailed')))), 'image/jpeg', 0.92),
  );
}

// Das neue Bild meldet der Server danach über den WebSocket, so wie jedem anderen auch
export async function uploadPicture(picture: ImageBitmap, crop: Crop) {
  const body = await exportCrop(picture, crop);
  const send = () =>
    fetch('/pictures', { method: 'POST', body }).catch(() => {
      throw new Error(t('auth.serverUnreachable'));
    });

  let response = await send();
  // Das Access-Token lebt nur 15 Minuten
  if (response.status === 401 && (await refreshSession()) === 'ok') response = await send();
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(tServer(data?.code, data?.params, data?.message) || t('profile.uploadFailed'));
  }
}
