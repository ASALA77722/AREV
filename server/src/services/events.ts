/**
 * AREV — calendrier économique.
 * Aucune API de calendrier économique n'est accessible sans abonnement
 * commercial. Le service expose donc :
 *  - un calendrier de référence (dates réglementaires publiques et réunions
 *    institutionnelles connues), explicitement marqué `synthetic` tant qu'il
 *    n'est pas alimenté par un fournisseur sous licence ;
 *  - un point d'extension documenté (docs/DATA.md) pour brancher un
 *    fournisseur réel.
 */
import type { EconomicEvent } from '@arev/shared';
import { demoEvents } from '../providers/demo-data.js';

export interface EventsResult {
  events: EconomicEvent[];
  provenance: { source: string; fetchedAt: string; status: 'synthetic' | 'live'; synthetic?: boolean };
}

export function getEvents(nowMs = Date.now()): EventsResult {
  // Point d'extension : remplacer par un appel fournisseur sous licence.
  const events = demoEvents(nowMs);
  return {
    events,
    provenance: { source: 'demo', fetchedAt: new Date(nowMs).toISOString(), status: 'synthetic', synthetic: true },
  };
}

/** Événements sur une fenêtre temporelle, pour le Market Replay et le Dashboard. */
export function eventsBetween(fromMs: number, toMs: number): EconomicEvent[] {
  return getEvents().events.filter((e) => {
    const t = new Date(e.scheduledAt).getTime();
    return t >= fromMs && t <= toMs;
  });
}
