import { Pressable, View, type TextInputProps } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useColors } from '@/stores/appearance';

export function Action({ title, onPress, disabled, secondary }: {
  title: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable testID={'btn-' + title} accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        backgroundColor: secondary ? c.tint : c.action, padding: 15, borderRadius: 15 })}>
      <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: '700',
        color: secondary ? c.ink : c.onAction }}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.muted, fontWeight: '600' }}>{label}</Text>
      <TextInput testID={'field-' + label} accessibilityLabel={label} autoCapitalize="none" autoCorrect={false}
        style={{ backgroundColor: c.surface, borderColor: c.line, borderWidth: 1,
          color: c.ink, padding: 14, fontSize: 16, borderRadius: 14 }} {...props} />
    </View>
  );
}
