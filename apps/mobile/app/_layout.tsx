import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { fontAssets } from '@master-sheet/design-tokens/fonts';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'nativewind'; // Use o hook do nativewind para o tema
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { shouldRetryApiRequest } from '@master-sheet/api-client';
import { AuthProvider } from '../context/AuthContext';
import { MobileOfflineSyncBridge } from '../components/MobileSyncStatusBanner';
import '../global.css';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) =>
        shouldRetryApiRequest(failureCount, error),
    },
  },
});

export default function RootLayout() {
  const [loaded, error] = useFonts(fontAssets);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) return null;

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const { colorScheme } = useColorScheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MobileOfflineSyncBridge />
          {/* O ThemeProvider ajuda a manter as cores nativas do sistema em sincronia */}
          <ThemeProvider
            value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}
          >
            <Stack screenOptions={{ headerShown: false }}>
              {/* Tela de Login definida como inicial ou independente */}
              <Stack.Screen name="login" options={{ animation: 'fade' }} />

              {/* O grupo de abas principal do app */}
              <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />

              <Stack.Screen name="modal" options={{ presentation: 'modal' }} />

              <Stack.Screen
                name="builder"
                options={{ animation: 'slide_from_right' }}
              />
            </Stack>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
