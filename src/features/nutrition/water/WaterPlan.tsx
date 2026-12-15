import { useEffect, useState } from 'react';
import { WATER_GLASS_RANGE, WATER_TARGET_RANGE, validateWaterSettings } from '../../../domain/nutrition/water';
import { formatInt } from '../../../i18n/nutritionText';
import { tWater } from '../../../i18n/nutritionWaterText';
import { Button } from '../../../ui';
import { useAppContainer } from '../../app/AppContainerContext';
import { NumberField, parseNumber } from '../shared';
import { loadWaterSettings, saveWaterSettings } from './waterUseCases';

/**
 * Réglage de l'eau dans Nutrition › Plan (EAU-0330, D-1026) : cible quotidienne (2 500 ml par défaut) et taille du verre (250 ml par défaut). Réglage
 * LOCAL (`nutrition.water`, D-55) ; valeur hors bornes refusée et dite, l'ancienne reste ; rien n'est écrit avant « Enregistrer l'eau ».
 */
export function WaterPlan() {
  const { data } = useAppContainer();
  const [target, setTarget] = useState<string | null>(null);
  const [glass, setGlass] = useState('');
  const [issues, setIssues] = useState<readonly ('target' | 'glass')[]>([]);
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');

  useEffect(() => {
    let live = true;
    void loadWaterSettings(data).then((settings) => {
      if (!live) return;
      setTarget(String(settings.targetMl));
      setGlass(String(settings.glassMl));
    });
    return () => {
      live = false;
    };
  }, [data]);

  if (target === null) return null;
  const save = async (): Promise<void> => {
    setStatus('idle');
    // Une saisie illisible (« beaucoup ») vaut NaN : refusée comme une valeur hors bornes, jamais remplacée par un défaut.
    const next = { targetMl: parseNumber(target) ?? Number.NaN, glassMl: parseNumber(glass) ?? Number.NaN };
    const found = validateWaterSettings(next);
    setIssues(found);
    if (found.length > 0) return;
    try {
      setStatus((await saveWaterSettings(data, next)) ? 'saved' : 'failed');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <div className="ct-nutrition__water-plan">
      <p className="ct-nutrition__muted">{tWater('planHint')}</p>
      <NumberField label={tWater('targetLabel')} value={target} onChange={setTarget} invalid={issues.includes('target')} />
      {issues.includes('target') ? <p role="alert" className="ct-nutrition__warning">{tWater('targetInvalid', { min: formatInt(WATER_TARGET_RANGE.min), max: formatInt(WATER_TARGET_RANGE.max) })}</p> : null}
      <NumberField label={tWater('glassLabel')} value={glass} onChange={setGlass} invalid={issues.includes('glass')} />
      {issues.includes('glass') ? <p role="alert" className="ct-nutrition__warning">{tWater('glassInvalid', { min: formatInt(WATER_GLASS_RANGE.min), max: formatInt(WATER_GLASS_RANGE.max) })}</p> : null}
      <Button variant="secondary" onClick={() => void save()}>
        {tWater('save')}
      </Button>
      {status === 'saved' ? <p role="status">{tWater('saved')}</p> : null}
      {status === 'failed' ? <p role="alert" className="ct-nutrition__warning">{tWater('saveFailed')}</p> : null}
    </div>
  );
}
