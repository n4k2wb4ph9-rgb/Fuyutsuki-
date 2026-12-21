import { useEffect, useState } from 'react';
import type { CastMember } from '../data/mockData';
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
      ? 'h-16 w-16 sm:h-[72px] sm:w-[72px]'
      : 'h-24 w-24 sm:h-[104px] sm:w-[104px]';

  const textSizeClass =
    size === 'list'
      ? 'text-xl sm:text-2xl'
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
        className={`aspect-square ${sizeClass} shrink-0 rounded-full bg-[#1C1C1E] object-cover object-top`}
      />
    );
  }

  const initials = member.initials || computePersonInitials(member.name);

  return (
    <div
      aria-hidden="true"
      className={`flex aspect-square ${sizeClass} shrink-0 items-center justify-center rounded-full bg-[#39334B] font-bold tracking-tight text-white ${textSizeClass}`}
    >
      {initials}
    </div>
  );
}
