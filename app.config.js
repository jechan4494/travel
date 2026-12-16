module.exports = ({ config }) => {
  const bundleIdentifier = process.env.IOS_BUNDLE_IDENTIFIER?.trim() || config.ios?.bundleIdentifier;
  const androidPackage = process.env.ANDROID_PACKAGE?.trim() || config.android?.package;
  const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim() || undefined;
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim() || undefined;
  const plugins = [...config.plugins, 'expo-secure-store',
    ['expo-image-picker', { photosPermission: '여행에 첨부할 사진을 선택합니다.', microphonePermission: false, cameraPermission: false }],
    ['expo-location', { locationWhenInUsePermission: '내 위치를 지도에 표시하고 주변 장소를 찾습니다.' }]];
  if (iosGoogleMapsApiKey || androidGoogleMapsApiKey) {
    plugins.push(['react-native-maps', { iosGoogleMapsApiKey, androidGoogleMapsApiKey }]);
  }
  return { ...config, ios: { ...config.ios, bundleIdentifier },
    android: { ...config.android, package: androidPackage }, plugins, extra: { ...config.extra, maps: {
    ios: Boolean(iosGoogleMapsApiKey), android: Boolean(androidGoogleMapsApiKey),
  } } };
};
