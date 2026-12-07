import { Fragment } from 'react';
import { SEP } from '../../../i18n/units';

const NBSP = ' ';

/** FIX-0320b (D-1017) : une valeur avec son unité ou son heure est d'une seule pièce (espace insécable + nowrap). */
export function NowrapValue({ children }: { readonly children: string }) {
  return <span className="ct-nowrap">{children.replace(/ /g, NBSP)}</span>;
}

/** Valeurs séparées par « · » ; le retour à la ligne n'est permis qu'entre deux valeurs. Un tableau est une liste de valeurs séparées par « , ». */
export function NowrapValues({ parts, className }: { readonly parts: readonly (string | readonly string[])[]; readonly className?: string }) {
  return (
    <p className={className}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? SEP : null}
          {typeof part === 'string' ? (
            <NowrapValue>{part}</NowrapValue>
          ) : (
            part.map((value, j) => (
              <Fragment key={j}>
                {j > 0 ? ', ' : null}
                <NowrapValue>{value}</NowrapValue>
              </Fragment>
            ))
          )}
        </Fragment>
      ))}
    </p>
  );
}
