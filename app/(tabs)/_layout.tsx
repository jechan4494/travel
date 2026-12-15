import { Tabs } from 'expo-router';
import { tabs } from '@/constants/navigation';
import { Icon } from '@/components/Icon';
import { useColors } from '@/stores/appearance';

export default function Navigation() {
  const c = useColors();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: c.action,
      tabBarInactiveTintColor: c.muted,
      tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
    }}>
      {tabs.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color, focused }) => (
            <Icon name={name} color={color} active={focused} />
          ),
        }} />
      ))}
    </Tabs>
  );
}
