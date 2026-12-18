/**
 * @file avatars.ts
 * Available avatar emoji options for player profiles.
 *
 * `avatars` are free for everyone. Each Shop avatar pack unlocks 5 more,
 * per profile, once its item id is in `inventory.owned`.
 */

export const avatars: readonly string[] = [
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

export interface AvatarPack {
  /** Shop item id that unlocks the pack. */
  id: string;
  /** Translation key of the pack name (shared with the Shop). */
  nameKey: string;
  avatars: readonly string[];
}

export const AVATAR_PACKS: readonly AvatarPack[] = [
  {
    id: 'avatar-pack-1',
    nameKey: 'shop.items.avatarPack1',
    avatars: ['🦄', '🐺', '🦉', '🐙', '🦁'],
  },
  {
    id: 'avatar-pack-2',
    nameKey: 'shop.items.avatarPack2',
    avatars: ['🧞', '🥷', '🧚', '👽', '👻'],
  },
] as const;

export const AVATAR_PACK_IDS: readonly string[] = AVATAR_PACKS.map((pack) => pack.id);

/** Every avatar, free and from packs. */
export const allAvatars: readonly string[] = [
  ...avatars,
  ...AVATAR_PACKS.flatMap((pack) => pack.avatars),
];

export type Avatar = string;

/**
 * Validate if a string is a known avatar (free or from any pack).
 * Use `isAvatarUnlocked` to check whether a profile may pick it.
 */
export function isValidAvatar(avatar: string): avatar is Avatar {
  return allAvatars.includes(avatar);
}

/** True when the item id is an avatar pack (owning it is enough, no Equip). */
export function isAvatarPack(itemId: string): boolean {
  return AVATAR_PACK_IDS.includes(itemId);
}

/** The pack an avatar belongs to, or null for free avatars and unknown values. */
export function getAvatarPack(avatar: string): AvatarPack | null {
  return AVATAR_PACKS.find((pack) => pack.avatars.includes(avatar)) ?? null;
}

/** True when a profile owning `ownedItems` may select `avatar`. */
export function isAvatarUnlocked(avatar: string, ownedItems: readonly string[] = []): boolean {
  if (avatars.includes(avatar)) return true;
  const pack = getAvatarPack(avatar);
  return pack !== null && ownedItems.includes(pack.id);
}

/** All avatars a profile owning `ownedItems` may select, free ones first. */
export function getUnlockedAvatars(ownedItems: readonly string[] = []): string[] {
  return allAvatars.filter((avatar) => isAvatarUnlocked(avatar, ownedItems));
}
