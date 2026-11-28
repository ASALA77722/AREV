/** Utilitaires partagés serveur. */
import type { Provenance } from '@arev/shared';

/** Concaténation sûre d'un identifiant d'actif dans une URL/chemin. */
export const SQLITE_SAFE_ID = /^[a-zA-Z0-9:_\-.]{1,120}$/;

export function nowIso(): string {
  return new Date().toISOString();
}

export function provenanceOf(source: Provenance['source'], fetchedAt: string, synthetic = false): Provenance {
  return { source, fetchedAt, status: synthetic ? 'synthetic' : 'live', synthetic };
}

/** Découpe un identifiant composé `assetId:network` en ses parties. */
export function splitAssetRef(ref: string): { assetId: string; network?: string } {
  const [assetId, network] = ref.split(':');
  return { assetId, network };
}
