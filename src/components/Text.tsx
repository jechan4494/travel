// Text and TextInput that use Pretendard at the weight a style asks for (see theme/fonts). A style that names
// its own fontFamily (the rounded game face, Jua) keeps it. Everything else in react-native is unchanged.
import { forwardRef, useId, type ComponentRef } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps, type TextStyle }
  from 'react-native';
import { fieldMoved } from '@/lib/keyboard';
import { faceFor } from '@/theme/fonts';

function face(style: TextProps['style']) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (flat?.fontFamily) return undefined;
  return faceFor(flat?.fontWeight);
}

export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text(props, ref) {
  const f = face(props.style);
  return <RNText ref={ref} {...props} style={f ? [props.style, f] : props.style} />;
});

export const TextInput = forwardRef<ComponentRef<typeof RNTextInput>, TextInputProps>(function TextInput(props, ref) {
  const f = face(props.style);
  // An id of its own: UI tests on the web (Maestro) find the focused field again by it.
  const own = useId();
  return <RNTextInput ref={ref} {...props} id={props.id ?? (props.testID ?? '').replace(/\s+/g, '-') + own} style={f ? [props.style, f] : props.style}
    onFocus={e => { fieldMoved(); props.onFocus?.(e); }}
    onContentSizeChange={props.multiline ? e => { fieldMoved(); props.onContentSizeChange?.(e); } : props.onContentSizeChange} />;
});
