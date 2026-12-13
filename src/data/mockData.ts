/**
 * Compatibility barrel for anime domain types + empty catalog.
 * Keep this file present — package.json prebuild and many imports require it.
 * Canonical definitions live in src/types/anime.ts.
 * DO NOT DELETE — Render builds fail without it.
 */
export * from '../types/anime';
export { default } from '../types/anime';
