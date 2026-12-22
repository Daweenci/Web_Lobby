import { avatarUrl } from '@/avatars';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

type AvatarProps = {
  avatar: string | null; // null: unbekannt, dann nur der Anfangsbuchstabe
  name: string;
  online?: boolean; // ohne Angabe kein Statuspunkt
  className?: string;
};

export function Avatar({ avatar, name, online, className }: AvatarProps) {
  const t = useT();
  return (
    <span className={cn('relative inline-block size-9 shrink-0', className)}>
      {avatar ? (
        <img
          src={avatarUrl(avatar)}
          alt=""
          draggable={false}
          className={cn('size-full rounded-full object-cover bg-accent', online === false && 'opacity-45 grayscale')}
        />
      ) : (
        <span className="flex size-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-muted-foreground">
          {name.charAt(0).toUpperCase()}
        </span>
      )}
      {online !== undefined && (
        <span
          title={online ? t('common.online') : t('common.offline')}
          className={cn(
            'absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-[3px] border-sidebar',
            online ? 'bg-online' : 'bg-muted-foreground',
          )}
        />
      )}
    </span>
  );
}
