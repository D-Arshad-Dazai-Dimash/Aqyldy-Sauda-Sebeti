import { Alert, Linking } from 'react-native';
import { launchCamera, launchImageLibrary, type ImagePickerResponse } from 'react-native-image-picker';
import { Camera } from 'react-native-vision-camera';

export type PhotoSource = 'camera' | 'gallery';

export type PickedPhoto = {
  uri: string;
  /** Null when the picker gave no base64: upload the file by its uri instead. */
  dataUrl: string | null;
};

const OPTIONS = {
  mediaType: 'photo',
  maxWidth: 800,
  maxHeight: 800,
  quality: 0.8,
  includeBase64: true,
  // iPhone photos are HEIC: ask for JPEG, which the server and Android can show.
  assetRepresentationMode: 'compatible',
  // A sheet can be swiped away, which reports the result twice.
  presentationStyle: 'fullScreen',
} as const;

async function ensureCameraPermission(): Promise<boolean> {
  // The picker never asks by itself: iOS shows a black camera and Android
  // returns an error, because the manifest declares the CAMERA permission.
  const status = await Camera.requestCameraPermission();
  if (status === 'granted') return true;

  Alert.alert('Камераға рұқсат жоқ', 'Телефон баптауларында камераға рұқсат беріңіз.', [
    { text: 'Бас тарту', style: 'cancel' },
    { text: 'Баптаулар', onPress: () => { Linking.openSettings(); } },
  ]);
  return false;
}

/**
 * Opens the camera or the gallery. Returns null when the user cancels or when
 * the photo cannot be read (the user has already seen a message in that case).
 *
 * On iOS no React Native Modal may be on screen or closing at this moment,
 * otherwise the picker does not appear and the app stops reacting to touches.
 */
export async function pickPhoto(source: PhotoSource): Promise<PickedPhoto | null> {
  try {
    let response: ImagePickerResponse;
    if (source === 'camera') {
      if (!(await ensureCameraPermission())) return null;
      response = await launchCamera(OPTIONS);
    } else {
      response = await launchImageLibrary(OPTIONS);
    }

    if (response.didCancel) return null;

    const asset = response.assets?.[0];
    // A photo that could not be read comes back with an empty size.
    if (response.errorCode || !asset?.uri || asset.width === 0) {
      throw new Error(response.errorMessage || response.errorCode || 'no photo');
    }
    return {
      uri: asset.uri,
      dataUrl: asset.base64 ? `data:${asset.type || 'image/jpeg'};base64,${asset.base64}` : null,
    };
  } catch (error: any) {
    console.warn('Photo was not picked:', error?.message);
    Alert.alert('Қате', 'Суретті ашу мүмкін болмады. Басқа суретті таңдап көріңіз.');
    return null;
  }
}
