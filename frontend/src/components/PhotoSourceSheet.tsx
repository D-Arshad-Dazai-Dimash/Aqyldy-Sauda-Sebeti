import React, { useRef } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { pickPhoto, type PhotoSource, type PickedPhoto } from '../utils/pickPhoto';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  onPicked: (photo: PickedPhoto) => void;
  /** When set, the sheet also offers to remove the current photo. */
  onRemove?: () => void;
};

/** Bottom sheet "camera or gallery" that opens the picker and returns a photo. */
export function PhotoSourceSheet({ visible, title, onClose, onPicked, onRemove }: Props) {
  const chosen = useRef<PhotoSource | null>(null);

  const openChosen = async () => {
    const source = chosen.current;
    chosen.current = null;
    if (!source) return;
    const photo = await pickPhoto(source);
    if (photo) onPicked(photo);
  };

  const choose = (source: PhotoSource) => {
    chosen.current = source;
    onClose();
    // iOS can show only one window at a time, so there the picker waits for
    // onDismiss (iOS only): the sheet has to be completely closed first.
    if (Platform.OS !== 'ios') openChosen();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onDismiss={openChosen}
    >
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.content}>
          <Text style={styles.title}>{title}</Text>

          <TouchableOpacity style={styles.option} onPress={() => choose('camera')}>
            <View style={styles.optionIcon}>
              <Feather name="camera" size={24} color="#4AB7B6" />
            </View>
            <Text style={styles.optionText}>Камерамен түсіру</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.option} onPress={() => choose('gallery')}>
            <View style={styles.optionIcon}>
              <Feather name="image" size={24} color="#4AB7B6" />
            </View>
            <Text style={styles.optionText}>Галереядан таңдау</Text>
          </TouchableOpacity>

          {onRemove && (
            <TouchableOpacity
              style={styles.option}
              onPress={() => {
                onRemove();
                onClose();
              }}
            >
              <View style={[styles.optionIcon, styles.removeIcon]}>
                <Feather name="trash-2" size={24} color="#EF4444" />
              </View>
              <Text style={[styles.optionText, styles.removeText]}>Суретті жою</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>Бас тарту</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  content: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
  },
  title: {
    fontSize: 20, fontWeight: '800', color: '#1E293B',
    marginBottom: 20, textAlign: 'center',
  },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  optionIcon: {
    width: 48, height: 48, borderRadius: 14,
    backgroundColor: '#E0F2F1', justifyContent: 'center', alignItems: 'center',
    marginRight: 14,
  },
  optionText: { fontSize: 16, color: '#1E293B', fontWeight: '600' },
  removeIcon: { backgroundColor: '#FEF2F2' },
  removeText: { color: '#EF4444' },
  cancel: {
    marginTop: 12, paddingVertical: 14,
    alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9',
  },
  cancelText: { fontSize: 16, color: '#94A3B8', fontWeight: '600' },
});
