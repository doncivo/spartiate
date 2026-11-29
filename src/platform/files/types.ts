/**
 * Export et fichiers (H-03 D4) : contrat commun à l'export de l'historique (H-03), à la copie d'une sauvegarde (P-04) et à l'import
 * CSV (P-07). Implémentations : Tauri PC (boîte « Enregistrer sous » système, écriture du seul fichier choisi), iPhone (sélecteur
 * « Enregistrer dans Fichiers » du plugin ct-files, FILES-IOS-01), navigateur (téléchargement, développement et tests), mémoire (faux des
 * tests), indisponible.
 */

/** Taille maximale d'un fichier exporté (64 Mio), la même que `MAX_EXPORT_BYTES` de `src-tauri/src/export_common.rs`. */
export const MAX_EXPORT_BYTES = 64 * 1024 * 1024;

export interface SaveRequest {
  /** Nom proposé dans la boîte « Enregistrer sous ». */
  readonly suggestedName: string;
  readonly mime: string;
  readonly data: Uint8Array;
}

export interface SaveResult {
  /** Faux si l'utilisateur a annulé (ce n'est pas une erreur). */
  readonly saved: boolean;
  /** Chemin choisi, quand la plateforme le connaît (PC) : sert à « Afficher dans le dossier ». */
  readonly path?: string;
}

export type FileFailureReason = 'write-failed' | 'unavailable' | 'unsupported' | 'too-large' | 'unreadable';

/** Échec d'enregistrement (disque plein, droits…) : aucun fichier partiel n'est laissé. */
export class FileExportError extends Error {
  override readonly name = 'FileExportError';
  readonly reason: FileFailureReason;

  constructor(reason: FileFailureReason, cause?: unknown) {
    super(`export de fichier : ${reason}`, cause === undefined ? undefined : { cause });
    this.reason = reason;
  }
}

export interface FileExporter {
  /** Cette plateforme sait-elle enregistrer un fichier ? Vrai sur PC, sur iPhone (plugin ct-files) et dans le navigateur. */
  canSave(): boolean;
  /** Propose l'enregistrement ; `{ saved: false }` si l'utilisateur annule ; `FileExportError` en cas d'échec. */
  save(request: SaveRequest): Promise<SaveResult>;
  /** Ouvre le dossier du dernier fichier enregistré (PC) ; absent ailleurs. `path` ne sert qu'aux faux : Rust ignore tout chemin venant de la WebView. */
  reveal?(path: string): Promise<void>;
}

export interface PickedText {
  readonly name: string;
  readonly text: string;
}

/** Taille maximale d'un fichier texte (CSV) choisi par défaut (2 Mo) ; les archives d'export ont leur plafond propre, `DEFAULT_PICK_ARCHIVE_MAX_BYTES` (24 Mio, = `MAX_IMPORT_BYTES` de `src-tauri/src/import.rs`, D-335). */
export const DEFAULT_PICK_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Taille maximale d'une archive d'export choisie pour l'import (48 Mio : 24 Mio en FIX-EXPORT C-136, relevé par l'ADR 0019, DATA-0311) : la même que `IMPORT_ZIP_LIMITS.maxBytes` (limite de lecture
 * de l'archive, `archive.ts`) et que `MAX_IMPORT_BYTES` de `src-tauri/src/import.rs` (test par lecture du source). Une archive d'export n'est pas compressée.
 */
export const DEFAULT_PICK_ARCHIVE_MAX_BYTES = 48 * 1024 * 1024;

export interface PickedBytes {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface FilePicker {
  /**
   * Fichier texte choisi par l'utilisateur (P-07) ; null s'il annule. Décodé en UTF-8 / UTF-16 / Windows-1252 (`decodeTextBytes`).
   * `maxBytes` (défaut : 2 Mo) ne peut que RÉDUIRE la limite : sur PC, la commande Rust refuse de toute façon au-delà de 2 Mo (limite fixe de
   * `import.rs`) ; sur iPhone et dans le navigateur, le fichier est refusé avant lecture. Dépassement : `FileExportError('too-large')`.
   */
  pickText(options: { readonly accept: readonly string[]; readonly maxBytes?: number }): Promise<PickedText | null>;
  /**
   * Fichier binaire choisi par l'utilisateur (archive d'export Spartiate, SPA-005) : octets intacts, aucun décodage texte. Mêmes règles
   * que `pickText` : null s'il annule, `maxBytes` ne peut que réduire le plafond (2 Mo), dépassement = `FileExportError('too-large')`.
   */
  pickBytes(options: { readonly accept: readonly string[]; readonly maxBytes?: number }): Promise<PickedBytes | null>;
}

export interface FileService extends FileExporter, FilePicker {}

