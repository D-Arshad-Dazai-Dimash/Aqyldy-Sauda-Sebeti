import { create } from 'zustand';
import * as CartApi from '../api/cart';
import type { Cart, CartItem } from '../types/api';

interface CartState {
  cart: Cart | null;
  storeId: string | null;
  loading: boolean;
  error: string | null;

  setStore: (storeId: string) => void;
  fetchCart: (storeId: string) => Promise<void>;
  addItem: (storeId: string, productId: string, quantity?: number, optimisticItem?: Partial<CartItem>) => Promise<void>;
  updateItem: (storeId: string, itemId: string, quantity: number) => Promise<void>;
  removeItem: (storeId: string, itemId: string) => Promise<void>;
  clearCart: (storeId: string) => Promise<void>;
  reset: () => void;
}

function calculateTotal(items: CartItem[]) {
  return items.reduce((sum, item) => {
    const line = item.lineTotal ?? (Number(item.price) * item.quantity);
    return sum + (Number.isNaN(line) ? 0 : Number(line));
  }, 0);
}

const TEMP_ID = 'temp-';

function withQuantity(item: CartItem, quantity: number): CartItem {
  return { ...item, quantity, lineTotal: Number(item.price) * quantity };
}

function withItems(cart: Cart | null, items: CartItem[]): Cart {
  return { id: cart?.id ?? `optimistic_${Date.now()}`, items, total: calculateTotal(items) };
}

function errorText(error: any): string {
  return error?.response?.data?.detail || error?.message || 'Failed to update cart';
}

/** A new item has a temporary id until the server answers the "add" request. */
function serverItemId(itemId: string): string {
  if (!itemId.startsWith(TEMP_ID)) return itemId;
  const productId = itemId.slice(TEMP_ID.length);
  return confirmedCart?.items.find((item) => item.productId === productId)?.id ?? itemId;
}

/**
 * Cart changes are shown at once and sent to the server one after another.
 *
 * Without the queue every tap on + or - was a parallel request, and a late
 * answer to an earlier tap overwrote the newer quantity: the counter jumped.
 * Now the server's cart is applied only after the last change is saved.
 */
type Change = {
  /** Neighbouring changes with the same key are sent as one request. */
  key: string;
  storeId: string;
  quantity: number;
  send: (quantity: number) => Promise<Cart>;
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
};

const queue: Change[] = [];
let sending = false;
/** The last cart the server confirmed: shown again when a change fails. */
let confirmedCart: Cart | null = null;
/** Grows with every change, so that a slow fetchCart can see it is outdated. */
let changeCount = 0;

export const useCartStore = create<CartState>((set, get) => {
  const sendAll = async () => {
    sending = true;
    for (let change = queue.shift(); change; change = queue.shift()) {
      let failure: { error: any } | null = null;
      try {
        confirmedCart = await change.send(change.quantity);
      } catch (error) {
        failure = { error };
      }

      if (queue.length === 0) {
        sending = false;
        // After a store switch or a logout this cart is no longer on screen.
        if (get().storeId === change.storeId) {
          set({ cart: confirmedCart, loading: false, error: failure ? errorText(failure.error) : null });
        } else {
          set({ loading: false });
        }
      }
      if (failure) change.reject(failure.error);
      else change.resolve();
      if (!sending) return;
    }
  };

  const save = (
    key: string,
    storeId: string,
    showNow: (cart: Cart | null) => Cart | null,
    quantity: number,
    merge: (queued: number, next: number) => number,
    send: Change['send'],
  ): Promise<void> => {
    const { cart } = get();
    if (!sending) confirmedCart = cart;
    changeCount += 1;
    set({ cart: showNow(cart), storeId, loading: true, error: null });

    const last = queue[queue.length - 1];
    if (last?.key === key && last.storeId === storeId) {
      last.quantity = merge(last.quantity, quantity);
      return last.promise;
    }

    const change = { key, storeId, quantity, send } as Change;
    change.promise = new Promise<void>((resolve, reject) => {
      change.resolve = resolve;
      change.reject = reject;
    });
    queue.push(change);
    if (!sending) sendAll();
    return change.promise;
  };

  return {
    cart: null,
    storeId: null,
    loading: false,
    error: null,

    setStore: (storeId) => {
      const current = get().storeId;
      if (current !== storeId) {
        set({ storeId, cart: null, error: null });
      }
    },

    fetchCart: async (storeId) => {
      const changesBefore = changeCount;
      set({ loading: true, error: null });
      try {
        const cart = await CartApi.getCart(storeId);
        // The user changed the cart meanwhile: what is on screen is newer.
        if (changeCount === changesBefore && !sending) set({ cart, storeId, loading: false });
        else if (!sending) set({ loading: false });
      } catch (e: any) {
        if (!sending) set({ loading: false, error: e?.response?.data?.detail || 'Failed to load cart' });
      }
    },

    addItem: async (storeId, productId, quantity = 1, optimisticItem) => {
      const showNow = (cart: Cart | null) => {
        const items = cart?.items ?? [];
        const existing = items.find((item) => item.productId === productId);
        if (!existing && !optimisticItem) return cart;

        const price = Number(optimisticItem?.price ?? 0);
        return withItems(cart, existing
          ? items.map((item) => (item === existing ? withQuantity(item, item.quantity + quantity) : item))
          : [
              ...items,
              {
                id: `${TEMP_ID}${productId}`,
                productId,
                productTitle: optimisticItem?.productTitle ?? 'Тауар',
                price,
                imageUrl: optimisticItem?.imageUrl ?? null,
                quantity,
                lineTotal: price * quantity,
              },
            ]);
      };

      try {
        await save(`add:${productId}`, storeId, showNow, quantity, (queued, next) => queued + next,
          (total) => CartApi.addToCart(storeId, productId, total));
      } catch (e) {
        throw new Error(errorText(e));
      }
    },

    updateItem: (storeId, itemId, quantity) =>
      save(`update:${itemId}`, storeId,
        (cart) => cart && withItems(cart, cart.items.map((item) => (
          item.id === itemId ? withQuantity(item, quantity) : item))),
        quantity, (_queued, next) => next,
        (latest) => CartApi.updateCartItem(storeId, serverItemId(itemId), latest)),

    removeItem: (storeId, itemId) =>
      save(`remove:${itemId}`, storeId,
        (cart) => cart && withItems(cart, cart.items.filter((item) => item.id !== itemId)),
        0, () => 0,
        () => CartApi.removeCartItem(storeId, serverItemId(itemId))),

    clearCart: (storeId) =>
      save('clear', storeId, (cart) => cart && withItems(cart, []), 0, () => 0,
        () => CartApi.clearCart(storeId)),

    reset: () => set({ cart: null, storeId: null, loading: false, error: null }),
  };
});

// Helper: get item count for badge
export const useCartItemCount = () =>
  useCartStore((s) => s.cart?.items?.reduce((sum, i) => sum + i.quantity, 0) ?? 0);
