import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Chiều cao bàn phím cho composer trong RN Modal.
 * KeyboardAvoidingView thường không chạy trong Modal; Android resize cũng không
 * thu cửa sổ modal — cần paddingBottom thủ công.
 */
export function useModalKeyboardLift(enabled: boolean): number {
  const [lift, setLift] = useState(0);

  useEffect(() => {
    // Android tự xử lý resize bàn phím mặc định; chỉ iOS cần cộng paddingBottom trong Modal.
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
  }, [enabled]);

  return lift;
}
