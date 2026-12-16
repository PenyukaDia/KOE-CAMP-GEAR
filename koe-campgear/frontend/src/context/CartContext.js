import React, { createContext, useState, useContext } from 'react';

const CartContext = createContext();

export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState([]);

  const buildCartKey = (item) => {
    if (item.bundle_id) return `b-${item.bundle_id}`;
    if (item.variant_id) return `p-${item.product_id || item.id}-v-${item.variant_id}`;
    return `p-${item.product_id || item.id}`;
  };

  const addToCart = (item, quantity = 1, variant = null) => {
    const isBundle = Boolean(item.isBundle || item.items);
    const entry = isBundle
      ? {
          cartKey: `b-${item.id}`,
          bundle_id: item.id,
          product_id: null,
          variant_id: null,
          variant_label: '',
          name: item.name,
          price_per_day: Number(item.price_per_day),
          stock: Math.max(1, Number(item.available_qty ?? 10)),
          image_url: item.image_url,
          bundle_items: item.items || [],
        }
      : {
          cartKey: variant ? `p-${item.id}-v-${variant.id}` : `p-${item.id}`,
          bundle_id: null,
          product_id: item.id,
          variant_id: variant ? variant.id : null,
          variant_label: variant ? variant.label : '',
          name: variant ? `${item.name} (${variant.label})` : item.name,
          price_per_day: Number(variant?.price_override ?? item.price_per_day),
          stock: Math.max(1, Number(variant ? (variant.available_stock ?? variant.stock) : (item.available_stock ?? item.stock))),
          image_url: item.image_url,
        };

    setCart((prev) => {
      const existing = prev.find((c) => (c.cartKey || buildCartKey(c)) === entry.cartKey);
      if (existing) {
        const newQty = Math.min(existing.quantity + quantity, entry.stock);
        return prev.map((c) =>
          (c.cartKey || buildCartKey(c)) === entry.cartKey ? { ...c, quantity: newQty } : c
        );
      }
      return [...prev, { ...entry, quantity: Math.min(quantity, entry.stock) }];
    });
  };

  const updateQuantity = (cartKeyOrId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          const key = item.cartKey || buildCartKey(item);
          if (key === cartKeyOrId || item.id === cartKeyOrId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return { ...item, quantity: Math.min(newQty, item.stock) };
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (cartKeyOrId) => {
    setCart((prev) =>
      prev.filter((item) => (item.cartKey || buildCartKey(item)) !== cartKeyOrId && item.id !== cartKeyOrId)
    );
  };

  const clearCart = () => setCart([]);

  return (
    <CartContext.Provider
      value={{ cart, addToCart, updateQuantity, removeFromCart, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
