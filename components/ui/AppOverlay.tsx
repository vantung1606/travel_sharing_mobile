import React, { useEffect, useId, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

interface OverlayEntry {
  id: string;
  node: React.ReactNode;
  onRequestClose?: () => void;
}

const overlayStore = new Map<string, OverlayEntry>();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

interface AppOverlayProps {
  visible: boolean;
  onRequestClose?: () => void;
  children: React.ReactNode;
  // Kept for drop-in compatibility with RN <Modal>
  animationType?: string;
  transparent?: boolean;
  statusBarTranslucent?: boolean;
  presentationStyle?: string;
}

/**
 * Drop-in replacement cho RN <Modal> nhưng render trong Root Activity qua Portal.
 * Nhờ nằm chung Activity chính, Android tự động resize bàn phím (adjustResize)
 * chuẩn xác cho mọi ô nhập mà không bị lỗi Dialog của RN Modal.
 */
export function AppOverlay({
  visible,
  onRequestClose,
  children,
}: AppOverlayProps) {
  const id = useId();

  useEffect(() => {
    if (!visible) {
      if (overlayStore.delete(id)) {
        emitChange();
      }
      return;
    }

    overlayStore.set(id, { id, node: children, onRequestClose });
    emitChange();
  }, [id, visible, children, onRequestClose]);

  useEffect(() => {
    return () => {
      if (overlayStore.delete(id)) {
        emitChange();
      }
    };
  }, [id]);

  return null;
}

export function AppOverlayHost() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  const entries = Array.from(overlayStore.values());

  useEffect(() => {
    if (entries.length === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const top = entries[entries.length - 1];
      if (top?.onRequestClose) {
        top.onRequestClose();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [entries]);

  if (entries.length === 0) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.host]} pointerEvents="box-none">
      {entries.map((entry) => (
        <View key={entry.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {entry.node}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    zIndex: 9000,
    elevation: 9000,
  },
});
