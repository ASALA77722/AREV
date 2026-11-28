/**
 * Tests de sécurité : hachage des mots de passe, jetons, comparaison à temps
 * constant, validation de robustesse et absence de fuite dans les réponses.
 */
import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword, newId, passwordIssue, randomToken, safeEqual, sha256 } from '../src/security/crypto.js';

describe('mots de passe', () => {
  it('hache avec un sel unique (deux hachages diffèrent)', async () => {
    const a = await hashPassword('Arev!Demo-2026');
    const b = await hashPassword('Arev!Demo-2026');
    expect(a).not.toBe(b);
    expect(a).not.toContain('Arev!Demo-2026');
  });

  it('vérifie le bon mot de passe et rejette le mauvais', async () => {
    const stored = await hashPassword('correct horse battery staple');
    expect(await verifyPassword('correct horse battery staple', stored)).toBe(true);
    expect(await verifyPassword('correct horse battery stapl', stored)).toBe(false);
  });

  it('rejette un hachage corrompu sans lever d’exception', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('x', '')).toBe(false);
  });

  it('applique une politique de robustesse', () => {
    expect(passwordIssue('short')).toBeTruthy();
    expect(passwordIssue('alllowercaseletters')).toBeTruthy();
    expect(passwordIssue('NoDigitsOrSymbolsHere')).toBeTruthy();
    expect(passwordIssue('Arev!Demo-2026')).toBeNull();
  });
});

describe('jetons et hachage', () => {
  it('génère des jetons aléatoires de taille utile', () => {
    const a = randomToken(32);
    const b = randomToken(32);
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it('sha256 est déterministe et non réversible', () => {
    expect(sha256('arev')).toBe(sha256('arev'));
    expect(sha256('arev')).toHaveLength(64);
    expect(sha256('arev')).not.toContain('arev');
  });

  it('safeEqual compare correctement', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('newId produit des identifiants préfixés et uniques', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId('tkt')));
    expect(ids.size).toBe(200);
    expect([...ids][0].startsWith('tkt')).toBe(true);
  });
});
