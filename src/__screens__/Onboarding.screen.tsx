/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '../i18n/tr';

// Tanıtım anketi: hesapsız kullanıcı soruları cevaplar, cevaplar girişe kadar telefonda bekletilir.
const mockSetSurvey = jest.fn(async (_: unknown) => {});
jest.mock('../lib/auth', () => ({ currentSession: () => null }));
jest.mock('../lib/survey', () => ({ setSurvey: (v: unknown) => mockSetSurvey(v), setTourPending: async () => {} }));
jest.mock('../lib/storage', () => ({ ...jest.requireActual<object>('../lib/storage'), saveProfile: async () => {} }));

const Onboarding = require('../app/onboarding').default as () => React.JSX.Element;

describe('Tanıtım', () => {
  beforeEach(() => {
    mockSetSurvey.mockClear();
  });

  it('karşılamada başla ve "zaten hesabım var" görünür', async () => {
    await render(<Onboarding />);
    expect(screen.getByText(tr.onboarding.welcomeTitle)).toBeTruthy();
    expect(screen.getByText(tr.onboarding.haveAccount)).toBeTruthy();
  });

  it('"zaten hesabım var" anketi atlar', async () => {
    await render(<Onboarding />);
    await fireEvent.press(screen.getByText(tr.onboarding.haveAccount));
    expect(mockSetSurvey).toHaveBeenCalledWith({ skip: true });
  });

  it('sorular cevaplanınca cevaplar kaydedilir', async () => {
    await render(<Onboarding />);
    await fireEvent.press(screen.getByText(tr.onboarding.start));
    await fireEvent.press(screen.getByText(tr.onboarding.place.cafe));
    await waitFor(() => screen.getByText(tr.methods.espresso));
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    await waitFor(() => screen.getByText(tr.notes.fruity));
    await fireEvent.press(screen.getByText(tr.notes.fruity));
    await fireEvent.press(screen.getByText(tr.onboarding.next));
    await fireEvent.press(screen.getByText(tr.onboarding.finish));
    await waitFor(() => expect(mockSetSurvey).toHaveBeenCalledTimes(1));
    const { profile } = mockSetSurvey.mock.calls[0][0] as { profile: Record<string, unknown> };
    expect(profile).toMatchObject({ usualPlace: 'cafe', favMethod: 'espresso', notes: ['fruity'] });
  });

  it('geri düğmesi önceki soruya döner', async () => {
    await render(<Onboarding />);
    await fireEvent.press(screen.getByText(tr.onboarding.start));
    expect(screen.getByText(tr.onboarding.placeQ)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(tr.settings.back));
    expect(screen.getByText(tr.onboarding.welcomeTitle)).toBeTruthy();
  });
});
