import { Stack } from 'expo-router';
import { DataProvider } from '@/features/auth/DataProvider';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useColors } from '@/stores/appearance';
import { light } from '@/theme/tokens';

export default function Root() {
  const c = useColors();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c === light ? 'dark' : 'light'} />
      <DataProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="settings/index" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account/signup" options={{ presentation: 'modal' }} />
        <Stack.Screen name="trip/index" options={{ presentation: 'modal' }} />
      </Stack>
      </DataProvider>
    </GestureHandlerRootView>
  );
}
