import type { fr } from './fr';

type Source = typeof fr;

/** Même arborescence que fr.ts, valeurs libres : forme imposée aux autres langues. */
type Shape<T> = { readonly [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
export type Messages = Shape<Source>;

/** Clés à points, ex. 'app.name'. */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Source>;

type ValueAt<T, K extends string> = K extends `${infer H}.${infer R}`
  ? H extends keyof T
    ? ValueAt<T[H], R>
    : never
  : K extends keyof T
    ? T[K]
    : never;

export type ParamNames<S> = S extends `${string}{${infer P}}${infer R}` ? P | ParamNames<R> : never;

export type MessageParams<K extends MessageKey> = TextParams<ValueAt<Source, K>>;

/** Arguments de t() : paramètres obligatoires si le texte français en contient. */
export type TArgs<K extends MessageKey> = [ParamNames<ValueAt<Source, K>>] extends [never]
  ? []
  : [params: MessageParams<K>];

/**
 * Clés sans paramètre : utilisables dans des tables de configuration (onglets,
 * raccourcis, messages d'annulation) puis passées telles quelles à t().
 */
export type PlainMessageKey = { [K in MessageKey]: TArgs<K> extends [] ? K : never }[MessageKey];

export type Locale = 'fr';

declare const formattedNumberBrand: unique symbol;
/**
 * I18N-0314 (C-084, Q-59 A, D-1007) : nombre déjà formaté par le formateur français (`formatQuantity` et dérivés : virgule décimale,
 * espace fine insécable U+202F des milliers). Chaîne marquée : ni un `number`, ni une chaîne quelconque ne s'y substitue.
 */
export type FormattedNumber = string & { readonly [formattedNumberBrand]: true };

type QuantityUnit = 'kcal' | 'pas' | 'm' | 'g' | 'ml' | 'mL' | 'kJ' | 'mg';
/** Ce qui peut suivre une unité sans la prolonger en mot (« m » dans « min » n'est pas une unité). */
type AfterUnit = '' | `${' ' | '.' | ',' | ';' | ')' | '/' | '·' | ':' | '’' | '—' | '!' | '?'}${string}`;
/** « pas encore » est la négation, pas l'unité de comptage. */
type UnitHit<R extends string> = R extends ` pas encore${string}` ? never : {
  [U in QuantityUnit]: R extends `${U}${infer A}` ? (A extends AfterUnit ? true : never) : R extends ` ${U}${infer A}` ? (A extends AfterUnit ? true : never) : never;
}[QuantityUnit];

/** Paramètres d'un texte directement suivis d'une unité de grandeur pouvant atteindre 1 000 (kcal, pas, m, g, ml) : même règle que la garde par script. */
export type QuantityParamNames<S> = S extends `${string}{${infer P}}${infer R}` ? ([UnitHit<R>] extends [never] ? never : P) | QuantityParamNames<R> : never;

/** Paramètres d'un texte : un nombre formaté pour les grandeurs à milliers, un nombre ou une chaîne pour les autres. */
export type TextParams<S> = { [P in Exclude<ParamNames<S>, QuantityParamNames<S>>]: string | number } & { [P in QuantityParamNames<S>]: FormattedNumber };
