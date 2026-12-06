/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { jest } from '@jest/globals';
// Ekran testleri için telefon modüllerinin sahteleri (yalnız jest).
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// Simge yazı tipi testte yüklenmez: simge adı düz metin olarak çizilir
jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = require('react-native');
  const Icon = ({ name }: { name: string }) => <Text>{name}</Text>;
  return { __esModule: true, default: Icon };
});
// Güvenli alan: test ortamında sıfır kenar boşluğu
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
