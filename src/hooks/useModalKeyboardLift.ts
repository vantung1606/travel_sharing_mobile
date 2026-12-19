import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Chiều cao bàn phím cho composer trong RN Modal.
 * Android Dialog/Modal không tự resize theo adjustResize nên cần paddingBottom,
 * trừ đi insets.bottom để không bị đẩy quá cao.
 */
export function useModalKeyboardLift(enabled: boolean): number {
  const [lift, setLift] = useState(0);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!enabled) {
      setLift(0);
      return;
    }

    const apply = (height?: number) => {
      const raw = Math.round(height || 0);
      const adjusted = Platform.OS === 'android' ? raw - insets.bottom : raw;
      setLift(Math.max(0, adjusted));
    };

    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => apply(e.endCoordinates?.height)
    );
    const didShowSub =
      Platform.OS === 'ios'
        ? Keyboard.addListener('keyboardDidShow', (e) => apply(e.endCoordinates?.height))
        : null;
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => apply(0)
    );
    const didHideSub =
      Platform.OS === 'ios' ? Keyboard.addListener('keyboardDidHide', () => apply(0)) : null;

    return () => {
      showSub.remove();
      didShowSub?.remove();
      hideSub.remove();
      didHideSub?.remove();
    };
  }, [enabled, insets.bottom]);

  return lift;
}
