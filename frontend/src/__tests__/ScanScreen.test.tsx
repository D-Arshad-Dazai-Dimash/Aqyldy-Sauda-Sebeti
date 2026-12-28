import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import ScanScreen from '../screens/ScanScreen';
import { api } from '../api/client';
import * as CartApi from '../api/cart';
import { useCartStore } from '../store/cartStore';
import { useLocationStore } from '../store/locationStore';

let mockFocused = true;
let mockCamera: any;
let mockScanner: any;

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-vision-camera', () => {
  const Camera: any = (props: any) => { mockCamera = props; return null; };
  Camera.requestCameraPermission = jest.fn(async () => 'granted');
  return {
    Camera,
    useCameraDevice: () => ({ id: 'back' }),
    useCodeScanner: (scanner: any) => { mockScanner = scanner; return scanner; },
  };
});
jest.mock('../api/client', () => ({ api: { get: jest.fn() } }));
jest.mock('../api/cart', () => ({ addToCart: jest.fn(), getCart: jest.fn() }));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const see = async (value: string, times = 1) => {
  await act(async () => {
    for (let i = 0; i < times; i += 1) mockScanner.onCodeScanned([{ value }]);
    await new Promise<void>((resolve) => { setImmediate(() => resolve()); });
  });
};
const open = async (mode: string) => {
  const element = () => <ScanScreen route={{ params: { mode } }} navigation={navigation} />;
  const screen = render(element());
  await act(async () => {});
  return { ...screen, refresh: () => screen.rerender(element()) };
};

describe('ScanScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocused = true;
    useCartStore.getState().reset();
    useLocationStore.setState({ activeStoreId: 'store-1' } as any);
    (api.get as jest.Mock).mockImplementation(async (url: string) => (
      { data: { id: url.split('/').pop(), title: 'Milk', price: 100 } }));
    (CartApi.addToCart as jest.Mock).mockImplementation(async (_s, productId, quantity) => ({
      id: 'c', items: [{ id: 'i', productId, price: 100, quantity }], total: 100,
    }));
  });

  it('adds one piece while the product stays in front of the camera', async () => {
    await open('buyer');
    for (let i = 0; i < 5; i += 1) await see('111', 10);
    expect((CartApi.addToCart as jest.Mock).mock.calls).toEqual([['store-1', '111', 1]]);
    expect(mockCamera.isActive).toBe(true);

    await see('222', 10);
    expect(CartApi.addToCart).toHaveBeenCalledTimes(2);
  });

  it('adds one more piece after "scan again" is pressed', async () => {
    const { getByText } = await open('buyer');
    await see('111');
    fireEvent.press(getByText('Қайта сканерлеу'));
    await see('111', 10);
    expect(CartApi.addToCart).toHaveBeenCalledTimes(2);
  });

  it('lets the seller scan the next product after coming back', async () => {
    const { refresh } = await open('business');
    await see('111', 10);
    expect(navigation.navigate).toHaveBeenCalledTimes(1);

    mockFocused = false;
    await act(async () => { refresh(); });
    expect(mockCamera.isActive).toBe(false);

    mockFocused = true;
    await act(async () => { refresh(); });
    expect(mockCamera.isActive).toBe(true);
    await see('222', 10);
    expect(navigation.navigate).toHaveBeenLastCalledWith('AddProduct', { barcode: '222' });
    expect(navigation.navigate).toHaveBeenCalledTimes(2);
  });
});
