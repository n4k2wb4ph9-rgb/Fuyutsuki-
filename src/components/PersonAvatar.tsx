import { useEffect, useState } from 'react';
import type { CastMember } from '../types/anime';
import {
  computePersonInitials,
  isAniListPlaceholderImage,
} from '../utils/castFilmography';

interface PersonAvatarProps {
  member: Pick<CastMember, 'name' | 'initials' | 'imageUrl'>;
  size?: 'carousel' | 'list';
}

export function PersonAvatar({ member, size = 'carousel' }: PersonAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [member.imageUrl, member.name]);

  const sizeClass =
    size === 'list'
      ? 'h-12 w-12'
      : 'h-24 w-24 sm:h-[104px] sm:w-[104px]';

  const textSizeClass =
    size === 'list'
      ? 'text-sm'
      : 'text-2xl sm:text-[28px]';

  const validImage =
    !imgError && !isAniListPlaceholderImage(member.imageUrl)
      ? member.imageUrl
      : undefined;

  if (validImage) {
    return (
      <img
        src={validImage}
        alt={member.name}
        onError={() => setImgError(true)}
        referrerPolicy="no-referrer"
        data-avatar-circle="true"
        className={`avatar-circle aspect-square ${sizeClass} shrink-0 rounded-full border border-white/10 bg-[#0B0B0B] object-cover object-top`}
      />
    );
  }

  const initials = member.initials || computePersonInitials(member.name);

  return (
    <div
      aria-hidden="true"
      data-avatar-circle="true"
      className={`avatar-circle flex aspect-square ${sizeClass} shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#0B0B0B] font-bold tracking-tight text-white ${textSizeClass}`}
    >
      {initials}
    </div>
  );
}
