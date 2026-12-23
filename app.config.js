// Build-time configuration on top of app.json. Values come from the environment of the machine or EAS profile
// that builds (eas.json "env", EAS environment variables, or a local .env for `expo start`).
//   APP_VARIANT=development  separate app id and name, so a development build and the real app live side by side.
module.exports = ({ config }) => {
  const variant = process.env.APP_VARIANT?.trim() || 'production';
  const dev = variant === 'development';
  const baseIos = process.env.IOS_BUNDLE_IDENTIFIER?.trim() || config.ios?.bundleIdentifier;
  const baseAndroid = process.env.ANDROID_PACKAGE?.trim() || config.android?.package;
  const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim() || undefined;
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim() || undefined;
  const projectId = process.env.EAS_PROJECT_ID?.trim() || config.extra?.eas?.projectId;
  const plugins = [...config.plugins];
  // iOS uses Apple Maps (no key). Android's Google map needs a key restricted to this app's package.
  if (iosGoogleMapsApiKey || androidGoogleMapsApiKey) {
    plugins.push(['react-native-maps', { iosGoogleMapsApiKey, androidGoogleMapsApiKey }]);
  }
  return {
    ...config,
    name: dev ? 'TripQuest Dev' : config.name,
    scheme: dev ? 'tripquest-dev' : config.scheme,
    ios: { ...config.ios, bundleIdentifier: dev ? baseIos + '.dev' : baseIos },
    android: { ...config.android, package: dev ? baseAndroid + '.dev' : baseAndroid },
    plugins,
    extra: {
      ...config.extra,
      variant,
      maps: { ios: Boolean(iosGoogleMapsApiKey), android: Boolean(androidGoogleMapsApiKey) },
      ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}),
    },
  };
};
