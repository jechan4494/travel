import { Alert, Platform } from 'react-native';

// react-native-web's Alert.alert is a no-op, so Safari users would never see
// errors or confirmations. Use the browser dialogs there.
export function notify(title: string, body = '') {
  if (Platform.OS === 'web') globalThis.alert?.(body ? title + '\n' + body : title);
  else Alert.alert(title, body);
}

export function confirmAction(title: string, body: string, ok: () => void, label = '확인') {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(body ? title + '\n' + body : title)) ok();
    return;
  }
  Alert.alert(title, body, [{ text: '취소', style: 'cancel' }, { text: label, style: 'destructive', onPress: ok }]);
}
