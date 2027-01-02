import { Jua_400Regular } from '@expo-google-fonts/jua';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { DialogHost } from '@/components/DialogHost';
import { DataProvider } from '@/features/auth/DataProvider';
// Registers the background location task at launch, so iOS can wake the app with new positions.
import '@/features/world/background';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LogBox } from 'react-native';
import { KeyboardRoot } from '@/lib/keyboard';
import { useColors } from '@/stores/appearance';
import { light } from '@/theme/tokens';
import { fontFiles, installWebFonts } from '@/theme/fonts';

installWebFonts();

// react-native-web's responder bookkeeping logs this in development when one finger of a
// two-finger map pinch lifts first on iOS Safari. It is harmless and absent from production builds.
LogBox.ignoreLogs(['Cannot find single active touch']);

export default function Root() {
  const c = useColors();
  // Pretendard (interface) and Jua (game moments) load in the background; text uses the system font until they arrive.
  useFonts({ Jua: Jua_400Regular, ...fontFiles });
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c === light ? 'dark' : 'light'} />
      <KeyboardRoot>
      <DataProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="trips" options={{ presentation: 'modal' }} />
        <Stack.Screen name="journal" options={{ presentation: 'modal' }} />
        <Stack.Screen name="itinerary" options={{ presentation: 'modal' }} />
        <Stack.Screen name="expenses" options={{ presentation: 'modal' }} />
        <Stack.Screen name="dev/status" options={{ presentation: 'modal' }} />
        <Stack.Screen name="dev/events" options={{ presentation: 'modal' }} />
        <Stack.Screen name="dev/characters" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings/index" options={{ presentation: 'modal' }} />
        <Stack.Screen name="login" />
        <Stack.Screen name="account/signup" />
        <Stack.Screen name="account/forgot" />
        <Stack.Screen name="reset" />
        <Stack.Screen name="trip/index" options={{ presentation: 'modal' }} />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
        <Stack.Screen name="invite" options={{ presentation: 'modal' }} />
        <Stack.Screen name="scan" options={{ presentation: 'modal' }} />
        <Stack.Screen name="expedition" options={{ presentation: 'modal' }} />
        <Stack.Screen name="guide" options={{ presentation: 'modal' }} />
        <Stack.Screen name="collection" options={{ presentation: 'modal' }} />
        <Stack.Screen name="character" options={{ presentation: 'modal' }} />
        <Stack.Screen name="couple" options={{ presentation: 'modal' }} />
      </Stack>
      <DialogHost />
      </DataProvider>
      </KeyboardRoot>
    </GestureHandlerRootView>
  );
}
