import { LobbyForm } from '@/components/LobbyForm';
import { Modal } from '@/components/ui/modal';
import type { LobbySettings } from '@/structs';

type CreateLobbyModalProps = {
  onClose: () => void;
  onCreateLobby: (settings: LobbySettings) => void;
};

export function CreateLobbyModal({ onClose, onCreateLobby }: CreateLobbyModalProps) {
  return (
    <Modal title="Create lobby" onClose={onClose}>
      <LobbyForm
        initial={{ name: '', maxPlayers: 2, isPrivate: false }}
        submitLabel="Create lobby"
        onCancel={onClose}
        onSubmit={onCreateLobby}
      />
    </Modal>
  );
}
