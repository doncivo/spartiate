// CI-0305 (C-160, § 19.4 b) : entitlements en liste blanche ; Info.plist contrôlé sur les valeurs, pas seulement sur la présence des clés.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateEntitlements } from './apply-entitlements.mjs';
import { checkPlistContract } from './check-plist-contract.mjs';
import { parsePlist } from './plist.mjs';

const root = resolve(__dirname, '..', '..');
const entitlements = (keys: string): string => `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>com.apple.developer.healthkit</key><true/>${keys}</dict></plist>`;

describe('C-160 : entitlements en liste blanche', () => {
  it('une clé inconnue, absente de la liste interdite d’hier, est refusée', () => {
    const problems = validateEntitlements(entitlements('<key>com.apple.developer.associated-domains</key><array/>'));
    expect(problems.join(' ')).toContain('com.apple.developer.associated-domains');
  });

  it('com.apple.developer.healthkit.access (écartée par D-598) est refusée', () => {
    expect(validateEntitlements(entitlements('<key>com.apple.developer.healthkit.access</key><array/>')).join(' ')).toContain('healthkit.access');
  });

  it('la source durable (HealthKit seule) et les clés déjà interdites restent jugées comme avant', () => {
    expect(validateEntitlements(readFileSync(resolve(root, 'src-tauri/ios/Spartiate.entitlements'), 'utf8'))).toEqual([]);
    expect(validateEntitlements(entitlements('<key>com.apple.security.application-groups</key><array/>')).join(' ')).toContain('application-groups');
  });
});

describe('C-160 : check-plist-contract contrôle les valeurs', () => {
  const contract = { formatVersion: 1, plugins: { journal: { story: 'T', values: { UIFileSharingEnabled: true, ITSAppUsesNonExemptEncryption: false } } } };

  it('une valeur différente de celle du contrat est une erreur (clé présente mais fausse)', () => {
    const { errors } = checkPlistContract(contract, { UIFileSharingEnabled: false, ITSAppUsesNonExemptEncryption: false });
    expect(errors.join(' ')).toContain('UIFileSharingEnabled');
  });

  it('une clé de « values » absente est une erreur, des valeurs conformes passent', () => {
    expect(checkPlistContract(contract, { UIFileSharingEnabled: true }).errors.join(' ')).toContain('ITSAppUsesNonExemptEncryption');
    expect(checkPlistContract(contract, { UIFileSharingEnabled: true, ITSAppUsesNonExemptEncryption: false }).errors).toEqual([]);
  });

  it('« values » doit être un objet de scalaires (contrat mal écrit refusé)', () => {
    expect(checkPlistContract({ formatVersion: 1, plugins: { x: { story: 'T', values: ['a'] } } }, {}).errors.join(' ')).toContain('values');
  });

  it('le contrat versionné déclare les valeurs vitales et Info.ios.plist les respecte', () => {
    const real = JSON.parse(readFileSync(resolve(root, 'scripts/ios/plist-contract.json'), 'utf8')) as { plugins: Record<string, { values?: Record<string, unknown> }> };
    const declared = Object.values(real.plugins).flatMap((p) => Object.keys(p.values ?? {}));
    for (const key of ['UIFileSharingEnabled', 'LSSupportsOpeningDocumentsInPlace', 'NSSupportsLiveActivities', 'ITSAppUsesNonExemptEncryption']) expect(declared, key).toContain(key);
    const plist = parsePlist(readFileSync(resolve(root, 'src-tauri/Info.ios.plist'), 'utf8')) as Record<string, unknown>;
    expect(checkPlistContract(real, plist).errors).toEqual([]);
  });
});
