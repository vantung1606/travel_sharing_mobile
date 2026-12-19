import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Chiều cao bàn phím cho composer trong overlay.
 * Nhờ AppOverlay render trong Root Activity, Android tự resize (adjustResize)
 * nên không cộng thêm paddingBottom trên Android; chỉ iOS cần paddingBottom thủ công.
 */
export function useModalKeyboardLift(enabled: boolean): number {
  const [lift, setLift] = useState(0);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!enabled || Platform.OS !== 'ios') {
      setLift(0);
      return;
    }

    const apply = (height?: number) => {
      setLift(Math.max(0, Math.round(height || 0)));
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
