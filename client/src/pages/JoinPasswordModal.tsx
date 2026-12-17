import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useCheckedInput } from '@/useCheckedInput';

type JoinPasswordModalProps = {
  onClose: () => void;
  onJoinLobby: (password: string) => void;
  submitLabel?: string;
};

export function JoinPasswordModal({ onClose, onJoinLobby, submitLabel = 'Join' }: JoinPasswordModalProps) {
  const { value, error, onChange, submit } = useCheckedInput('joinPassword');

  return (
    <Modal title="This lobby is private" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(onJoinLobby); }} className="flex flex-col gap-4">
        <TextField
          type="text"
          autoComplete="off"
          value={value}
          error={error}
          onChange={onChange}
          placeholder="Lobby password"
          aria-label="Lobby password"
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="soft" onClick={onClose}>Cancel</Button>
          <Button type="submit">{submitLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}
