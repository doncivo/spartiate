import { catalogText } from './catalogText';
import { leaveGuardFr } from './fr.leaveGuard';

/** AUDIT-0.34 (UI-6) : textes de la garde de navigation, à part du catalogue principal (jamais au départ). */
export type LeaveGuardWork = Exclude<keyof typeof leaveGuardFr, 'title' | 'confirm' | 'stay'>;
export const tLeaveGuard = catalogText(leaveGuardFr);
