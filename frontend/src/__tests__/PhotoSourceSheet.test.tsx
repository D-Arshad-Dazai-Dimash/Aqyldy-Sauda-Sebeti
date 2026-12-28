import React from 'react';
import { Alert, Modal, Platform } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { Camera } from 'react-native-vision-camera';
import { PhotoSourceSheet } from '../components/PhotoSourceSheet';

jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn(), launchImageLibrary: jest.fn() }));
jest.mock('react-native-vision-camera', () => ({ Camera: { requestCameraPermission: jest.fn() } }));

const photo = { assets: [{ uri: 'file:///a.jpg', type: 'image/jpg', base64: 'AAA', width: 800 }] };
const open = () => {
  const onPicked = jest.fn();
  const onClose = jest.fn();
  const screen = render(<PhotoSourceSheet visible title="t" onClose={onClose} onPicked={onPicked} />);
  const press = (label: string) => act(async () => { fireEvent.press(screen.getByText(label)); });
  const closed = () => act(async () => { screen.UNSAFE_getByType(Modal).props.onDismiss(); });
  return { onPicked, onClose, press, closed };
};

describe('PhotoSourceSheet', () => {
  const os = Platform.OS;
  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'ios';
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    (Camera.requestCameraPermission as jest.Mock).mockResolvedValue('granted');
    (launchImageLibrary as jest.Mock).mockResolvedValue(photo);
    (launchCamera as jest.Mock).mockResolvedValue(photo);
  });
  afterAll(() => { Platform.OS = os; });

  it('on iOS opens the gallery only after the sheet is closed', async () => {
    const { onPicked, onClose, press, closed } = open();
    await press('Галереядан таңдау');
    expect(onClose).toHaveBeenCalled();
    expect(launchImageLibrary).not.toHaveBeenCalled();
    await closed();
    expect(onPicked).toHaveBeenCalledWith({ uri: 'file:///a.jpg', dataUrl: 'data:image/jpg;base64,AAA' });
  });

  it('on Android opens the camera right away', async () => {
    Platform.OS = 'android';
    const { onPicked, press } = open();
    await press('Камерамен түсіру');
    expect(launchCamera).toHaveBeenCalledTimes(1);
    expect(onPicked).toHaveBeenCalled();
  });

  it('explains what to do when the camera is not allowed', async () => {
    (Camera.requestCameraPermission as jest.Mock).mockResolvedValue('denied');
    const { press, closed } = open();
    await press('Камерамен түсіру');
    await closed();
    expect(launchCamera).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('stays quiet on cancel and shows a message on an unreadable photo', async () => {
    const { onPicked, press, closed } = open();
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({ didCancel: true });
    await press('Галереядан таңдау');
    await closed();
    expect(Alert.alert).not.toHaveBeenCalled();

    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({ errorCode: 'others' });
    await press('Галереядан таңдау');
    await closed();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(onPicked).not.toHaveBeenCalled();
  });
});
