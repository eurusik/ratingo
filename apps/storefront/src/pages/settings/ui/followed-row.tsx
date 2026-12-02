import { mediaIdentity } from '@/entities/media';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { MediaRow, RowStatus, RowTextButton } from '@/shared/ui';
import { leadingTrigger, type FollowedTitle } from '../model/followed-titles';

interface FollowedRowProps {
  title: FollowedTitle;
  onUnfollow: () => void;
}

function useFollowStatus(title: FollowedTitle): string {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications;
  const trigger = copy.triggers[leadingTrigger(title.triggers)];
  const others = title.triggers.length - 1;
  return capitalizeFirst(
    others > 0 ? interpolate(copy.triggersMore, { trigger, count: others }) : trigger,
  );
}

export function FollowedRow({ title, onUnfollow }: FollowedRowProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications;
  const status = useFollowStatus(title);

  return (
    <MediaRow
      href={mediaRoute(title.type, title.slug)}
      title={title.title}
      identity={mediaIdentity(title, dict)}
      imageUrl={title.imageUrl}
      status={<RowStatus>{status}</RowStatus>}
      action={
        <RowTextButton
          label={interpolate(copy.unfollowLabel, { title: title.title })}
          onPress={onUnfollow}
        >
          {copy.unfollow}
        </RowTextButton>
      }
    />
  );
}
