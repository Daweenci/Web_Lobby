import { useRef, useState } from 'react';
import { Check, ImageUp } from 'lucide-react';
import { toast } from 'sonner';
import { AVATAR_PRESETS, avatarUrl, loadPicture, resolveAvatar, uploadPicture, type Crop } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { PictureCropper } from '@/components/PictureCropper';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { t as translate, useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';

const showError = (error: unknown) => toast(error instanceof Error ? error.message : translate('profile.uploadFailed'));

type ProfileModalProps = {
  onClose: () => void;
  onSetAvatar: (avatar: string) => void;
};

export function ProfileModal({ onClose, onSetAvatar }: ProfileModalProps) {
  const t = useT();
  const player = useStore((state) => state.player);
  const ownPicture = useStore((state) => state.ownPicture);
  const [picture, setPicture] = useState<ImageBitmap | null>(null); // wird gerade zugeschnitten
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const current = resolveAvatar(player.id, player.avatar);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // sonst löst dieselbe Datei kein zweites Mal aus
    if (!file) return;
    try {
      setPicture(await loadPicture(file));
    } catch (error) {
      showError(error);
    }
  };

  const handleSave = async (crop: Crop) => {
    if (!picture) return;
    setUploading(true);
    try {
      await uploadPicture(picture, crop);
      setPicture(null);
    } catch (error) {
      showError(error);
    } finally {
      setUploading(false);
    }
  };

  if (picture) {
    return (
      <Modal title={t('profile.adjustPicture')} onClose={() => setPicture(null)} className="max-w-md">
        <PictureCropper
          picture={picture}
          saving={uploading}
          onCancel={() => setPicture(null)}
          onSave={handleSave}
        />
      </Modal>
    );
  }

  return (
    <Modal title={t('profile.title')} onClose={onClose} className="max-w-md">
      <div className="mb-4 flex items-center gap-4 rounded-lg bg-sidebar p-4">
        <Avatar avatar={current} name={player.name} className="size-20" />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <span className="max-w-full truncate text-lg font-bold">{player.name}</span>
          <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <ImageUp />
            {ownPicture ? t('profile.replacePicture') : t('profile.uploadPicture')}
          </Button>
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
        </div>
      </div>

      <div className="grid grid-cols-5 gap-3 p-1 sm:grid-cols-6">
        {(ownPicture ? [ownPicture, ...AVATAR_PRESETS] : AVATAR_PRESETS).map((avatar) => {
          const selected = avatar === current;
          return (
            <button
              key={avatar}
              onClick={() => onSetAvatar(avatar)}
              aria-label={avatar === ownPicture ? t('profile.yourOwnPicture') : t(`profile.avatar.${avatar}` as TranslationKey)}
              aria-pressed={selected}
              className={cn(
                'relative aspect-square rounded-full outline-none ring-offset-2 ring-offset-card transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-foreground',
                selected && 'ring-2 ring-primary',
              )}
            >
              <img src={avatarUrl(avatar)} alt="" draggable={false} className="size-full rounded-full object-cover" />
              {selected && (
                <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-primary p-0.5 text-primary-foreground">
                  <Check className="size-3" strokeWidth={3.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
