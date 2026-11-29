import type { NewProject, Project, ProjectPatch } from '../../domain/model';
import type { ProjectId, SpaceFilter } from '../../domain/types';
import type { ReadOptions, SortOrderEntry } from './common';

/** Projets facultatifs (ES-04, ES-05). */
export interface ProjectRepository {
  /** Projets du filtre, triés par `sort_order` ; archivés exclus par défaut. */
  listForFilter(filter: SpaceFilter, options?: { readonly includeArchived?: boolean }): Promise<Project[]>;
  getById(id: ProjectId, options?: ReadOptions): Promise<Project | null>;
  create(project: NewProject): Promise<Project>;
  update(id: ProjectId, patch: ProjectPatch): Promise<Project>;
  setArchived(id: ProjectId, archived: boolean): Promise<Project>;
  setSortOrders(entries: readonly SortOrderEntry<ProjectId>[]): Promise<void>;
  softDelete(id: ProjectId): Promise<Project>;
  restore(id: ProjectId): Promise<Project>;
}
