import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useT } from '@/i18n';
import { useCheckedInput } from '@/useCheckedInput';

type JoinPasswordModalProps = {
  onClose: () => void;
  onJoinLobby: (password: string) => void;
  submitLabel?: string;
};

export function JoinPasswordModal({ onClose, onJoinLobby, submitLabel }: JoinPasswordModalProps) {
  const t = useT();
  const { value, error, onChange, submit } = useCheckedInput('joinPassword');

  return (
    <Modal title={t('menu.privateTitle')} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(onJoinLobby); }} className="flex flex-col gap-4">
        <TextField
          type="text"
          autoComplete="off"
          value={value}
          error={error}
          onChange={onChange}
          placeholder={t('menu.lobbyPassword')}
          aria-label={t('menu.lobbyPassword')}
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="soft" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit">{submitLabel ?? t('common.join')}</Button>
        </div>
      </form>
    </Modal>
  );
}
