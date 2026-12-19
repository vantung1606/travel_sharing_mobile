import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { LogBox, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { BrandSplash } from '@/components/BrandSplash';
import { ConfirmHost } from '@/components/ConfirmDialog';
import { ToastHost } from '@/components/Toast';
import { AppOverlayHost } from '@/components/ui/AppOverlay';
import { ShareInAppModal } from '@/components/ShareInAppModal';
import { useColorScheme } from '@/components/useColorScheme';
import { WF_PAPER } from '@/constants/Colors';
import { applyGlobalSerifTypography } from '@/constants/Typography';

// Initialize global Wanderlust typography across the entire app
applyGlobalSerifTypography();

LogBox.ignoreLogs(['Cannot connect to Expo CLI']);

const WAYFARE_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: WF_PAPER.clay,
    background: WF_PAPER.bg,
    card: WF_PAPER.card,
    text: WF_PAPER.inkPrimary,
    border: WF_PAPER.cardBorder,
    notification: WF_PAPER.clay,
  },
};

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    Arimo: require('../assets/fonts/Arimo-Variable.ttf'),
  });
  // On web, skip blocking launch splash to avoid animation stalls / hydration freeze
  const [showLaunchSplash, setShowLaunchSplash] = useState(Platform.OS !== 'web');

  const handleSplashFinish = useCallback(() => setShowLaunchSplash(false), []);

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style={showLaunchSplash ? 'light' : 'dark'} />
        <RootLayoutNav />
        <AppOverlayHost />
        <ShareInAppModal />
        <ConfirmHost />
        <ToastHost />
        {showLaunchSplash ? <BrandSplash onFinish={handleSplashFinish} /> : null}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: WF_PAPER.bg,
  },
});

function RootLayoutNav() {
  return (
    <ThemeProvider value={WAYFARE_THEME}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="oauth" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}

