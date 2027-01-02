import { Linking, Platform } from 'react-native';
import { directionsUrl } from './network';

/** The phone's own map app, by coordinates: a translated name would find another place. Coming back, everything here is as it was. */
export const directions = (lat: number, lng: number, name: string) => void Linking.openURL(directionsUrl(lat, lng, name, Platform.OS === 'ios'));
