import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { PromptCard } from '../components/PromptCard';

describe('PromptCard', () => {
  it('başlık, açıklama ve iki düğme; düğmeler kendi işini yapar', async () => {
    const yes = jest.fn();
    const no = jest.fn();
    await render(<PromptCard icon={<Text>i</Text>} title="Hatırlatma" body="Açıklama" primary={{ label: 'Evet', onPress: yes }} secondary={{ label: 'Hayır', onPress: no }} />);
    expect(screen.getByText('Hatırlatma')).toBeTruthy();
    expect(screen.getByText('Açıklama')).toBeTruthy();
    await fireEvent.press(screen.getByText('Evet'));
    await fireEvent.press(screen.getByText('Hayır'));
    expect(yes).toHaveBeenCalledTimes(1);
    expect(no).toHaveBeenCalledTimes(1);
  });

  it('tek düğmeli kartta ikinci düğme yok', async () => {
    await render(<PromptCard icon={null} title="Widget" body="b" primary={{ label: 'Tamam', onPress: () => {} }} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
