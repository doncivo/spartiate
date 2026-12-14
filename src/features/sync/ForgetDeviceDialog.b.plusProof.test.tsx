// PLUS-0324 (lot B, preuves strictes) : boîte « Oublier cet appareil » : titre, explication et « Continuer ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { ForgetDeviceDialog } from './ForgetDeviceDialog';

afterEach(cleanup);

describe('Oublier un appareil', () => {
  it('plus.synchro.appareils.oublier-appareil-titre, plus.synchro.appareils.oublier-appareil-texte et plus.synchro.appareils.oublier-appareil-continuer : la boîte dit l’appareil et ses conséquences', () => {
    render(<ForgetDeviceDialog deviceName="iPhone" onContinue={() => undefined} onCancel={() => undefined} />);
    expect(screen.getByText(t('sync.forget.dialogTitle', { device: 'iPhone' }))).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.dialogBody', { device: 'iPhone' }))).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.continue'))).toBeInTheDocument();
  });
});
