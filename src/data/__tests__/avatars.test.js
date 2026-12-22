import { describe, expect, it } from 'vitest';
import {
  AVATAR_PACKS,
  allAvatars,
  avatars,
  getAvatarPack,
  getUnlockedAvatars,
  isAvatarPack,
  isAvatarUnlocked,
  isValidAvatar,
} from '../avatars';

const [PACK_1, PACK_2] = AVATAR_PACKS;

describe('avatar packs', () => {
  it('match the Shop items with 5 avatars each', () => {
    expect(AVATAR_PACKS.map((pack) => pack.id)).toEqual(['avatar-pack-1', 'avatar-pack-2']);
    for (const pack of AVATAR_PACKS) {
      expect(pack.avatars).toHaveLength(5);
    }
  });

  it('use avatars that differ from the free ones and from each other', () => {
    expect(new Set(allAvatars).size).toBe(avatars.length + 10);
    for (const pack of AVATAR_PACKS) {
      for (const avatar of pack.avatars) {
        expect(avatars).not.toContain(avatar);
      }
    }
  });

  it('isValidAvatar accepts free and pack avatars only', () => {
    expect(isValidAvatar(avatars[0])).toBe(true);
    expect(isValidAvatar(PACK_1.avatars[0])).toBe(true);
    expect(isValidAvatar(PACK_2.avatars[4])).toBe(true);
    expect(isValidAvatar('not-an-avatar')).toBe(false);
  });

  it('isAvatarPack recognises only pack item ids', () => {
    expect(isAvatarPack('avatar-pack-1')).toBe(true);
    expect(isAvatarPack('avatar-pack-2')).toBe(true);
    expect(isAvatarPack('premium-badge')).toBe(false);
  });

  it('getAvatarPack returns the owning pack, or null', () => {
    expect(getAvatarPack(PACK_2.avatars[2])).toBe(PACK_2);
    expect(getAvatarPack(avatars[0])).toBeNull();
    expect(getAvatarPack('nope')).toBeNull();
  });

  it('isAvatarUnlocked: free always, pack avatars only when the pack is owned', () => {
    expect(isAvatarUnlocked(avatars[5], [])).toBe(true);
    expect(isAvatarUnlocked(PACK_1.avatars[0], [])).toBe(false);
    expect(isAvatarUnlocked(PACK_1.avatars[0], ['avatar-pack-1'])).toBe(true);
    expect(isAvatarUnlocked(PACK_2.avatars[0], ['avatar-pack-1'])).toBe(false);
    expect(isAvatarUnlocked('nope', ['avatar-pack-1', 'avatar-pack-2'])).toBe(false);
  });

  it('getUnlockedAvatars lists free avatars plus owned packs', () => {
    expect(getUnlockedAvatars([])).toEqual([...avatars]);
    expect(getUnlockedAvatars(['avatar-pack-2'])).toEqual([...avatars, ...PACK_2.avatars]);
    expect(getUnlockedAvatars(['avatar-pack-1', 'avatar-pack-2'])).toEqual([...allAvatars]);
  });
});
