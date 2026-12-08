import { useState } from 'react';
import { tNutrition } from '../../../i18n/nutritionText';
import { Button } from '../../../ui';
import '../../../ui/ContextMenu.css';

export type AddKind = 'search' | 'quick' | 'meals' | 'recipes';

/**
 * NUTRI-0322 : un seul bouton « + Ajouter » qui ouvre Rechercher, Ajout rapide, Repas rapides et Recettes (au lieu de trois boutons
 * côte à côte). Menu au clic ou au toucher ; le choix referme le menu et ouvre le formulaire correspondant.
 */
export function AddMenu({ onChoose }: { readonly onChoose: (kind: AddKind) => void }) {
  const [open, setOpen] = useState(false);
  const items: readonly (readonly [AddKind, string])[] = [
    ['search', tNutrition('addSearch')],
    ['quick', tNutrition('addQuick')],
    ['meals', tNutrition('quickMealsOpen')],
    ['recipes', tNutrition('addRecipes')],
  ];
  return (
    <div className="ct-nutrition__add-menu">
      <Button haspopup="menu" expanded={open} onClick={() => setOpen((v) => !v)}>
        {tNutrition('addMenu')}
      </Button>
      {open ? (
        <div role="menu" aria-label={tNutrition('addMenu')} className="ct-context-menu ct-nutrition__add-items">
          {items.map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              className="ct-context-menu__item"
              onClick={() => {
                setOpen(false);
                onChoose(kind);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
