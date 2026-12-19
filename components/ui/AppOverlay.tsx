import React, { useEffect, useId, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
 * Tự động phát hiện xem Android có tự resize (Expo Go) hay không (APK Android 15 edge-to-edge)
 * để chỉ bù chiều cao bàn phím khi hệ điều hành không tự co cửa sổ.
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
  const insets = useSafeAreaInsets();
  const [androidExtraLift, setAndroidExtraLift] = useState(0);

  const idleHeightRef = useRef(0);
  const currentHeightRef = useRef(0);
  const keyboardVisibleRef = useRef(false);
  const keyboardHeightRef = useRef(0);
  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const evaluateLift = () => {
      if (!keyboardVisibleRef.current) {
        setAndroidExtraLift(0);
        return;
      }
      const idleH = idleHeightRef.current;
      const curH = currentHeightRef.current;
      const shrunkBy = idleH > 0 && curH > 0 ? idleH - curH : 0;

      // Nếu hệ điều hành đã tự co cửa sổ (Expo Go / Android <= 14), KHÔNG cộng thêm nữa
      if (shrunkBy >= 60) {
        setAndroidExtraLift(0);
      } else {
        // APK Android 15+ (edge-to-edge bỏ qua adjustResize): tự bù đúng phần bàn phím
        const kbH = keyboardHeightRef.current;
        setAndroidExtraLift(Math.max(0, Math.round(kbH - insets.bottom)));
      }
    };

    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      keyboardVisibleRef.current = true;
      keyboardHeightRef.current = e.endCoordinates?.height || 0;
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      // Chờ 60ms để onLayout cập nhật nếu OS có tự resize
      checkTimerRef.current = setTimeout(evaluateLift, 60);
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      keyboardVisibleRef.current = false;
      keyboardHeightRef.current = 0;
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      setAndroidExtraLift(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
    };
  }, [insets.bottom]);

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

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.host,
        androidExtraLift > 0 ? { paddingBottom: androidExtraLift } : null,
      ]}
      pointerEvents="box-none"
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        currentHeightRef.current = h;
        if (!keyboardVisibleRef.current && h > 0) {
          idleHeightRef.current = h;
        }
      }}
    >
      <View style={styles.innerArea} pointerEvents="box-none">
        {entries.map((entry) => (
          <View key={entry.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {entry.node}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    zIndex: 9000,
    elevation: 9000,
  },
  innerArea: {
    flex: 1,
  },
});
