/**
 * @file avatars.ts
 * Available avatar emoji options for player profiles.
 *
 * `avatars` are free for everyone. Each Shop avatar pack unlocks 5 more,
 * per profile, once its item id is in `inventory.owned`.
 */

export const avatars = [
  '🧙‍♂️',
  '⚔️',
  '🛡️',
  '🧝',
  '🤖',
  '🐉',
  '👨‍🚀',
  '👑',
  '🧛',
  '🧟',
  '🦸‍♂️',
  '🦊',
] as const;

export const AVATAR_PACKS = [
  {
    /** Shop item id that unlocks the pack. */
    id: 'avatar-pack-1',
    /** Translation key of the pack name (shared with the Shop). */
    nameKey: 'shop.items.avatarPack1',
    avatars: ['🦄', '🐺', '🦉', '🐙', '🦁'],
  },
  {
    id: 'avatar-pack-2',
    nameKey: 'shop.items.avatarPack2',
    avatars: ['🧞', '🥷', '🧚', '👽', '👻'],
  },
] as const;

export type AvatarPack = (typeof AVATAR_PACKS)[number];
export type AvatarPackId = AvatarPack['id'];
export type FreeAvatar = (typeof avatars)[number];
export type PackAvatar = AvatarPack['avatars'][number];
/** Any known avatar, free or from a pack. */
export type Avatar = FreeAvatar | PackAvatar;

export const AVATAR_PACK_IDS: readonly AvatarPackId[] = AVATAR_PACKS.map((pack) => pack.id);

/** Every avatar, free and from packs. */
export const allAvatars: readonly Avatar[] = [
  ...avatars,
  ...AVATAR_PACKS.flatMap((pack) => pack.avatars),
];

const FREE_AVATARS: ReadonlySet<string> = new Set(avatars);
const KNOWN_AVATARS: ReadonlySet<string> = new Set(allAvatars);
const PACK_IDS: ReadonlySet<string> = new Set(AVATAR_PACK_IDS);

/**
 * Validate if a string is a known avatar (free or from any pack).
 * Use `isAvatarUnlocked` to check whether a profile may pick it.
 */
export function isValidAvatar(avatar: string): avatar is Avatar {
  return KNOWN_AVATARS.has(avatar);
}

/** True when the item id is an avatar pack (owning it is enough, no Equip). */
export function isAvatarPack(itemId: string): itemId is AvatarPackId {
  return PACK_IDS.has(itemId);
}

/** The pack an avatar belongs to, or null for free avatars and unknown values. */
export function getAvatarPack(avatar: string): AvatarPack | null {
  return (
    AVATAR_PACKS.find((pack) => (pack.avatars as readonly string[]).includes(avatar)) ?? null
  );
}

/** True when a profile owning `ownedItems` may select `avatar`. */
export function isAvatarUnlocked(avatar: string, ownedItems: readonly string[] = []): boolean {
  if (FREE_AVATARS.has(avatar)) return true;
  const pack = getAvatarPack(avatar);
  return pack !== null && ownedItems.includes(pack.id);
}

/** All avatars a profile owning `ownedItems` may select, free ones first. */
export function getUnlockedAvatars(ownedItems: readonly string[] = []): Avatar[] {
  return allAvatars.filter((avatar) => isAvatarUnlocked(avatar, ownedItems));
}
