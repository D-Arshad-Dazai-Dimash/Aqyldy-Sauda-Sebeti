import { useCartStore } from './cartStore';
import * as CartApi from '../api/cart';

jest.mock('../api/cart', () => ({
  addToCart: jest.fn(),
  updateCartItem: jest.fn(),
  removeCartItem: jest.fn(),
  clearCart: jest.fn(),
  getCart: jest.fn(),
}));

describe('cartStore optimistic updates', () => {
  beforeEach(() => {
    useCartStore.setState({
      cart: {
        id: 'cart-1',
        items: [
          {
            id: 'item-1',
            productId: 'product-1',
            productTitle: 'Milk',
            price: 100,
            imageUrl: null,
            quantity: 1,
            lineTotal: 100,
          },
        ],
        total: 100,
      },
      storeId: 'store-1',
      loading: false,
      error: null,
    });
    jest.clearAllMocks();
  });

  it('updates quantity optimistically and keeps server result', async () => {
    (CartApi.updateCartItem as jest.Mock).mockResolvedValue({
      id: 'cart-1',
      items: [
        {
          id: 'item-1',
          productId: 'product-1',
          productTitle: 'Milk',
          price: 100,
          imageUrl: null,
          quantity: 2,
          lineTotal: 200,
        },
      ],
      total: 200,
    });

    const promise = useCartStore.getState().updateItem('store-1', 'item-1', 2);

    expect(useCartStore.getState().cart?.items[0].quantity).toBe(2);
    expect(useCartStore.getState().cart?.total).toBe(200);

    await promise;

    expect(CartApi.updateCartItem).toHaveBeenCalledWith('store-1', 'item-1', 2);
    expect(useCartStore.getState().cart?.items[0].quantity).toBe(2);
  });

  it('rolls back optimistic remove on api failure', async () => {
    (CartApi.removeCartItem as jest.Mock).mockRejectedValue({
      response: { data: { detail: 'remove failed' } },
    });

    await expect(useCartStore.getState().removeItem('store-1', 'item-1')).rejects.toEqual(
      expect.objectContaining({
        response: { data: { detail: 'remove failed' } },
      }),
    );

    expect(useCartStore.getState().cart?.items).toHaveLength(1);
    expect(useCartStore.getState().error).toBe('remove failed');
  });

  it('sets loading=true immediately while addItem request is in flight', async () => {
    let resolveFn!: (value: any) => void;
    (CartApi.addToCart as jest.Mock).mockImplementation(
      () => new Promise((resolve) => {
        resolveFn = resolve as (value: any) => void;
      }),
    );

    const pending = useCartStore.getState().addItem('store-1', 'product-2', 1, {
      productTitle: 'Bread',
      price: 200,
    });

    expect(useCartStore.getState().loading).toBe(true);

    resolveFn({
      id: 'cart-1',
      items: [
        {
          id: 'item-1',
          productId: 'product-1',
          productTitle: 'Milk',
          price: 100,
          imageUrl: null,
          quantity: 1,
          lineTotal: 100,
        },
      ],
      total: 100,
    });

    await pending;
    expect(useCartStore.getState().loading).toBe(false);
  });

  it('does not produce NaN total when optimistic price is invalid', async () => {
    (CartApi.addToCart as jest.Mock).mockResolvedValue({
      id: 'cart-1',
      items: [],
      total: 0,
    });

    await useCartStore.getState().addItem('store-1', 'product-3', 1, {
      productTitle: 'Unknown',
      // @ts-expect-error validating runtime behavior for malformed data
      price: 'bad-price',
    });

    expect(Number.isNaN(useCartStore.getState().cart?.total ?? 0)).toBe(false);
  });

  describe('fast taps', () => {
    const cartWith = (quantity: number, id = 'item-1', productId = 'product-1') => ({
      id: 'cart-1',
      items: [{ id, productId, productTitle: 'Milk', price: 100, imageUrl: null, quantity, lineTotal: 100 * quantity }],
      total: 100 * quantity,
    });
    const shown = () => useCartStore.getState().cart?.items[0]?.quantity;

    it('shows every tap at once, never jumps back, and sends only the last value', async () => {
      const answers: Array<() => void> = [];
      (CartApi.updateCartItem as jest.Mock).mockImplementation(
        (_store, _item, quantity) => new Promise((resolve) => { answers.push(() => resolve(cartWith(quantity))); }),
      );
      const { updateItem } = useCartStore.getState();
      const seen: Array<number | undefined> = [];
      const unsubscribe = useCartStore.subscribe(() => seen.push(shown()));

      const taps = [2, 3, 4, 5].map((quantity) => updateItem('store-1', 'item-1', quantity));
      expect(shown()).toBe(5);

      answers[0]();
      await taps[0];
      expect(shown()).toBe(5);
      answers[1]();
      await Promise.all(taps);
      unsubscribe();

      expect((CartApi.updateCartItem as jest.Mock).mock.calls.map((c) => c[2])).toEqual([2, 5]);
      expect(seen).toEqual([...seen].sort());
      expect(shown()).toBe(5);
      expect(useCartStore.getState().loading).toBe(false);
    });

    it('returns to the last saved quantity when saving fails', async () => {
      (CartApi.updateCartItem as jest.Mock)
        .mockResolvedValueOnce(cartWith(2))
        .mockRejectedValueOnce(new Error('offline'));
      const { updateItem } = useCartStore.getState();
      const first = updateItem('store-1', 'item-1', 2);
      const second = updateItem('store-1', 'item-1', 3);
      await first;
      await expect(second).rejects.toThrow('offline');
      expect(shown()).toBe(2);
    });

    it('uses the real id when a just added product is changed', async () => {
      useCartStore.setState({ cart: null });
      (CartApi.addToCart as jest.Mock).mockResolvedValue(cartWith(1, 'real-id', 'product-9'));
      (CartApi.updateCartItem as jest.Mock).mockResolvedValue(cartWith(2, 'real-id', 'product-9'));
      const add = useCartStore.getState().addItem('store-1', 'product-9', 1, { price: 100 });
      const tempId = useCartStore.getState().cart!.items[0].id;
      const update = useCartStore.getState().updateItem('store-1', tempId, 2);
      await Promise.all([add, update]);
      expect(CartApi.updateCartItem).toHaveBeenCalledWith('store-1', 'real-id', 2);
      expect(shown()).toBe(2);
    });

    it('does not let a slow cart load overwrite a newer quantity', async () => {
      let answer!: (cart: any) => void;
      (CartApi.getCart as jest.Mock).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
      (CartApi.updateCartItem as jest.Mock).mockResolvedValue(cartWith(4));
      const load = useCartStore.getState().fetchCart('store-1');
      await useCartStore.getState().updateItem('store-1', 'item-1', 4);
      answer(cartWith(1));
      await load;
      expect(shown()).toBe(4);
      expect(useCartStore.getState().loading).toBe(false);
    });
  });
});
