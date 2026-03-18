/**
 * Office Engine - Unified Exports
 * 办公室引擎统一导出
 */

// ── State Management ─────────────────────────────────────────────────
export { OfficeGameState, officeGameState, type ZSortedEntity } from './officeState';

// ── Game Loop ────────────────────────────────────────────────────────
export {
  GameLoop,
  startGameLoop,
  startGameLoopWithCallbacks,
  type GameLoopCallbacks,
} from './gameLoop';

// ── Characters ───────────────────────────────────────────────────────
export {
  createCharacter,
  updateCharacter,
  getCharacterSpriteFrame,
  startWorking,
  stopWorking,
  assignSeat,
  setCharacterHueShift,
  moveCharacterToTile,
} from './characters';

// ── Matrix Effect ────────────────────────────────────────────────────
export {
  initMatrixEffect,
  updateMatrixEffect,
  renderMatrixEffect,
  renderMatrixEffectSimple,
  generateMatrixSeeds,
} from './matrixEffect';

// ── Renderer ─────────────────────────────────────────────────────────
export {
  renderFrame,
  screenToWorld,
  worldToTile,
  screenToTile,
} from './renderer';

// ── Constants ────────────────────────────────────────────────────────
export * from './constants';
