import { LobbyForm } from '@/components/LobbyForm';
import { Modal } from '@/components/ui/modal';
import { useT } from '@/i18n';
import type { LobbySettings } from '@/structs';

type CreateLobbyModalProps = {
  onClose: () => void;
  onCreateLobby: (settings: LobbySettings) => void;
};

export function CreateLobbyModal({ onClose, onCreateLobby }: CreateLobbyModalProps) {
  const t = useT();
  return (
    <Modal title={t('menu.createLobby')} onClose={onClose}>
      <LobbyForm
        initial={{ name: '', maxPlayers: 2, isPrivate: false }}
        submitLabel={t('menu.createLobby')}
        onCancel={onClose}
        onSubmit={onCreateLobby}
      />
    </Modal>
  );
}
