/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';

const mockReport = jest.fn();
jest.mock('../lib/crashReport', () => ({ reportError: (e: unknown) => mockReport(e) }));

const { CrashScreen } = require('../components/CrashScreen') as typeof import('../components/CrashScreen');

describe('Hata ekranı', () => {
  it('kendi metnini gösterir, hatayı raporlar, "Yeniden dene" ekranı yeniler', async () => {
    const retry = jest.fn(async () => {});
    const err = new Error('çizim');
    await render(<CrashScreen error={err} retry={retry} />);
    expect(screen.getByText(tr.settings.crashTitle)).toBeTruthy();
    expect(mockReport).toHaveBeenCalledWith(err);
    await fireEvent.press(screen.getByRole('button', { name: tr.settings.crashRetry }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
