/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '../i18n/tr';

// Fincan ekleme 1. adım: izin, galeri ve fotoğrafsız devam (kamera ve galeri sahte).
let mockPermission: { granted: boolean; canAskAgain: boolean } | null = null;
const mockRequest = jest.fn<() => void>();
const mockPick = jest.fn<() => Promise<{ canceled: boolean; assets: { uri: string; width: number }[] }>>();
jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return { CameraView: View, useCameraPermissions: () => [mockPermission, mockRequest] };
});
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockPick() }));

const { CameraStep } = require('../components/CameraStep') as typeof import('../components/CameraStep');

const props = () => ({ onPhoto: jest.fn(), onSkip: jest.fn(), onClose: jest.fn() });

describe('Kamera adımı', () => {
  beforeEach(() => {
    mockRequest.mockClear();
    mockPick.mockReset();
  });

  it('izin sorulabiliyorsa izin düğmesi; basınca izin istenir', async () => {
    mockPermission = { granted: false, canAskAgain: true };
    await render(<CameraStep {...props()} />);
    expect(screen.getByText(tr.capture.permissionTitle)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.capture.allow));
    expect(mockRequest).toHaveBeenCalled();
  });

  it('izin kalıcı reddedildiyse Ayarlar düğmesi', async () => {
    mockPermission = { granted: false, canAskAgain: false };
    await render(<CameraStep {...props()} />);
    expect(screen.getByText(tr.capture.openSettings)).toBeTruthy();
  });

  it('fotoğrafsız devam edilebilir (izin ekranında ve kamera çubuğunda)', async () => {
    mockPermission = { granted: false, canAskAgain: true };
    const p = props();
    await render(<CameraStep {...p} />);
    const skips = screen.getAllByText(tr.capture.skipPhoto);
    expect(skips).toHaveLength(2);
    await fireEvent.press(skips[0]);
    await fireEvent.press(skips[1]);
    expect(p.onSkip).toHaveBeenCalledTimes(2);
  });

  it('galeriden seçilen fotoğraf forma gider; vazgeçilirse gitmez', async () => {
    mockPermission = { granted: true, canAskAgain: true };
    const p = props();
    await render(<CameraStep {...p} />);
    mockPick.mockResolvedValueOnce({ canceled: true, assets: [] });
    await fireEvent.press(screen.getByText(tr.capture.fromGallery));
    expect(p.onPhoto).not.toHaveBeenCalled();
    mockPick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///a.jpg', width: 3000 }] });
    await fireEvent.press(screen.getByText(tr.capture.fromGallery));
    await waitFor(() => expect(p.onPhoto).toHaveBeenCalledWith('file:///a.jpg', 3000, null));
  });

  it('kamera hazır olmadan deklanşör pasif', async () => {
    mockPermission = { granted: true, canAskAgain: true };
    await render(<CameraStep {...props()} />);
    expect(screen.getByLabelText(tr.capture.shutter)).toBeDisabled();
  });
});
