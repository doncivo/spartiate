/**
 * Kit de test (SHELL-0311, BL-145) : moteur SQL de test (SQLite WASM) pour les tests de `src/features` qui ouvrent une vraie base. Les features
 * n'importent jamais un driver (ADR 0001, règle ESLint) ; `tests/unit/testLayers.test.ts` refuse aussi l'import direct depuis un test de feature.
 */
export { exportSqliteWasmImage, openSqliteWasmDriver } from '../../../src/db/drivers/sqliteWasm';
