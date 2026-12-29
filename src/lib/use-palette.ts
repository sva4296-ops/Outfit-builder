import { useColorScheme } from 'react-native';

// The same values as the CSS variables in global.css, for native bars that cannot read them.
const LIGHT = { paper: '#FAFAF7', ink: '#141414', muted: '#6B6B66', line: '#E4E3DD' };
const DARK = { paper: '#0E0E0D', ink: '#F4F3EE', muted: '#A3A29B', line: '#2B2B28' };

export const usePalette = () => (useColorScheme() === 'dark' ? DARK : LIGHT);
