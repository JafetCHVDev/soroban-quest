import React, { useState } from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { useGameState } from '../systems/GameStateContext';
import { useToast } from '../systems/ToastContext';
import { getHintTokenCount, purchaseHintTokens, spendGold } from '../systems/gameEngine';
import { logActivity, ACTIVITY_TYPES } from '../systems/activityLogger';
import useDocumentTitle from '../systems/useDocumentTitle';
import './Shop.css';

interface ShopItem {
  id: string;
  name: string;
  description: string;
  price: number;
  icon: string;
  category: 'avatars' | 'boosts' | 'badges';
  /** Consumables are bought repeatedly and stack in the inventory. */
  stackable?: boolean;
}

const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'avatar-pack-1',
    name: 'avatarPack1',
    description: 'avatarPack1Desc',
    price: 500,
    icon: '🎭',
    category: 'avatars',
  },
  {
    id: 'avatar-pack-2',
    name: 'avatarPack2',
    description: 'avatarPack2Desc',
    price: 750,
    icon: '🎪',
    category: 'avatars',
  },
  {
    id: 'xp-boost',
    name: 'xpBoost',
    description: 'xpBoostDesc',
    price: 1000,
    icon: '⚡',
    category: 'boosts',
  },
  {
    id: 'streak-freeze',
    name: 'streakFreeze',
    description: 'streakFreezeDesc',
    price: 300,
    icon: '❄️',
    category: 'boosts',
  },
  {
    id: 'hint-token',
    name: 'hintToken',
    description: 'hintTokenDesc',
    price: 150,
    icon: '💡',
    category: 'boosts',
    // Consumable: purchases stack a count instead of unlocking the item once.
    stackable: true,
  },
  {
    id: 'premium-badge',
    name: 'premiumBadge',
    description: 'premiumBadgeDesc',
    price: 2000,
    icon: '👑',
    category: 'badges',
  },
];

export default function Shop() {
  useDocumentTitle('Shop');
  const { t } = useTranslation();
  const { progress, updateProgress } = useGameState();
  const { showToast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const ownedItems = progress.inventory?.owned || [];
  const hintTokenCount = getHintTokenCount(progress);

  const categories = [
    { id: 'all', name: 'shop.categories.all' },
    { id: 'avatars', name: 'shop.categories.avatars' },
    { id: 'boosts', name: 'shop.categories.boosts' },
    { id: 'badges', name: 'shop.categories.badges' },
  ];

  const filteredItems = selectedCategory === 'all'
    ? SHOP_ITEMS
    : SHOP_ITEMS.filter(item => item.category === selectedCategory);

  const handlePurchase = (item: ShopItem): void => {
    const outcomeRef = { value: 'purchased' as 'alreadyOwned' | 'insufficientFunds' | 'purchased' };

    updateProgress((prev) => {
      const prevOwned = prev.inventory?.owned || [];
      if (!item.stackable && prevOwned.includes(item.id)) {
        outcomeRef.value = 'alreadyOwned';
        return prev;
      }

      const currentGold = prev.gold || 0;
      if (currentGold < item.price) {
        outcomeRef.value = 'insufficientFunds';
        return prev;
      }

      let newProgress = spendGold(prev, item.price);
      if (!newProgress.inventory) {
        newProgress.inventory = { owned: [], equipped: [], hintTokens: 0 };
      }

      newProgress = item.stackable
        ? purchaseHintTokens(newProgress, 1)
        : {
            ...newProgress,
            inventory: { ...newProgress.inventory, owned: [...prevOwned, item.id] },
          };
      return newProgress;
    });

    if (outcomeRef.value === 'alreadyOwned') {
      showToast(t('shop.alreadyPurchased'), 'error');
      return;
    }

    if (outcomeRef.value === 'insufficientFunds') {
      showToast(t('shop.insufficientFunds'), 'error');
      return;
    }

    logActivity(
      ACTIVITY_TYPES.SHOP_PURCHASE,
      { itemId: item.id, price: item.price },
      `Purchased ${item.name} for ${item.price} gold`,
    );
    showToast(t('shop.purchaseSuccess', { item: t(`shop.items.${item.name}`) }), 'success');
  };

  return (
    <div id="main-content" className="shop-page">
      <section className="shop-header">
        <div>
          <h1 className="shop-title">{t('shop.title')}</h1>
          <p className="shop-subtitle">{t('shop.subtitle')}</p>
        </div>
        <div className="shop-balances">
          <div className="shop-balance" title={t('shop.hintTokensLabel')}>
            <div className="balance-icon">💡</div>
            <div className="balance-tokens" data-testid="shop-hint-tokens">
              {t('shop.hintTokensCount', { count: hintTokenCount })}
            </div>
          </div>
          <div className="shop-balance">
            <div className="balance-icon">💰</div>
            <div className="balance-amount">{progress.gold || 0}</div>
          </div>
        </div>
      </section>

      <nav className="shop-categories" aria-label={t('shop.ariaCategories')}>
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            className={`shop-category-btn ${selectedCategory === category.id ? 'active' : ''}`}
            onClick={() => setSelectedCategory(category.id)}
            aria-pressed={selectedCategory === category.id}
          >
            {t(category.name)}
          </button>
        ))}
      </nav>

      <div className="shop-grid">
        {filteredItems.map((item) => {
          const isOwned = !item.stackable && ownedItems.includes(item.id);
          const canAfford = (progress.gold || 0) >= item.price;

          return (
            <article
              key={item.id}
              className={`shop-item ${isOwned ? 'purchased' : ''} ${!canAfford && !isOwned ? 'unaffordable' : ''}`}
            >
              <div className="shop-item-icon">{item.icon}</div>
              <div className="shop-item-content">
                <h3 className="shop-item-name">{t(`shop.items.${item.name}`)}</h3>
                <p className="shop-item-description">{t(`shop.items.${item.description}`)}</p>
                <div className="shop-item-price">
                  {item.price} 🪙
                </div>
                {item.stackable && (
                  <p className="shop-item-owned-count">
                    {t('shop.hintTokensCount', { count: hintTokenCount })}
                  </p>
                )}
              </div>
              <button
                type="button"
                className={`shop-item-btn ${isOwned ? 'purchased' : 'btn-primary'}`}
                onClick={() => handlePurchase(item)}
                disabled={isOwned || !canAfford}
                aria-label={
                  isOwned
                    ? t('shop.ariaPurchased', { item: t(`shop.items.${item.name}`) })
                    : t('shop.ariaPurchase', { item: t(`shop.items.${item.name}`), price: item.price })
                }
              >
                {isOwned ? t('shop.purchased') : t('shop.buy')}
              </button>
            </article>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div className="shop-empty">
          <div className="shop-empty-icon">📦</div>
          <p>{t('shop.empty')}</p>
        </div>
      )}
    </div>
  );
}
