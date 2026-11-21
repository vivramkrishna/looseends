// Versioned, append-only migrations (plan §14.1, adapted in DECISIONS D-030). Never edit a shipped
// entry: add a new one. Forge's migration runner records which names have run.
export const MIGRATIONS: ReadonlyArray<readonly [string, string]> = [
  ['v001_cases', `CREATE TABLE IF NOT EXISTS cases (
    id VARCHAR(36) PRIMARY KEY, leaver_id VARCHAR(128) NOT NULL, leaver_name VARCHAR(255) NOT NULL,
    manager_id VARCHAR(128), created_by VARCHAR(128) NOT NULL, created_at VARCHAR(32) NOT NULL,
    last_day VARCHAR(10), ticket_key VARCHAR(64), step VARCHAR(16) NOT NULL, verdict VARCHAR(24), verdict_at VARCHAR(32),
    is_demo TINYINT NOT NULL DEFAULT 0, deleted_at VARCHAR(32),
    INDEX idx_cases_leaver (leaver_id), INDEX idx_cases_ticket (ticket_key))`],
  ['v002_scan_jobs', `CREATE TABLE IF NOT EXISTS scan_jobs (
    id VARCHAR(64) NOT NULL, case_id VARCHAR(36) NOT NULL, kind VARCHAR(16) NOT NULL, ord INT NOT NULL,
    cursor_json TEXT, state VARCHAR(16) NOT NULL, attempts INT NOT NULL DEFAULT 0, updated_at VARCHAR(32) NOT NULL,
    PRIMARY KEY (case_id, id))`],
  ['v003_snapshot_objects', `CREATE TABLE IF NOT EXISTS snapshot_objects (
    case_id VARCHAR(36) NOT NULL, ref VARCHAR(160) NOT NULL, surface VARCHAR(8) NOT NULL, json MEDIUMTEXT NOT NULL,
    PRIMARY KEY (case_id, ref), INDEX idx_obj_surface (case_id, surface))`],
  ['v004_snapshot_meta', `CREATE TABLE IF NOT EXISTS snapshot_meta (
    case_id VARCHAR(36) NOT NULL, k VARCHAR(64) NOT NULL, json MEDIUMTEXT NOT NULL, PRIMARY KEY (case_id, k))`],
  ['v005_plan_items', `CREATE TABLE IF NOT EXISTS plan_items (
    id CHAR(64) NOT NULL, case_id VARCHAR(36) NOT NULL, ord INT NOT NULL, state VARCHAR(12) NOT NULL,
    to_id VARCHAR(128), json MEDIUMTEXT NOT NULL, updated_at VARCHAR(32) NOT NULL,
    PRIMARY KEY (case_id, id), INDEX idx_plan_to (to_id, state))`],
  ['v006_executions', `CREATE TABLE IF NOT EXISTS executions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, plan_item_id CHAR(64) NOT NULL, phase VARCHAR(12) NOT NULL,
    at VARCHAR(32) NOT NULL, ok TINYINT NOT NULL, detail TEXT, INDEX idx_exec_item (plan_item_id, phase))`],
  ['v007_audit_log', `CREATE TABLE IF NOT EXISTS audit_log (
    seq BIGINT PRIMARY KEY, at VARCHAR(32) NOT NULL, actor VARCHAR(128) NOT NULL, case_id VARCHAR(36),
    type VARCHAR(32) NOT NULL, payload TEXT NOT NULL, payload_hash CHAR(64) NOT NULL, prev_hash CHAR(64) NOT NULL,
    hash CHAR(64) NOT NULL, INDEX idx_audit_case (case_id))`],
  ['v008_kv', `CREATE TABLE IF NOT EXISTS kv (
    k VARCHAR(191) PRIMARY KEY, v MEDIUMTEXT NOT NULL, updated_at VARCHAR(32) NOT NULL)`],
  ['v009_locks', `CREATE TABLE IF NOT EXISTS locks (
    k VARCHAR(191) PRIMARY KEY, owner VARCHAR(128) NOT NULL, expires_at BIGINT NOT NULL)`],
  ['v010_cases_mode', "ALTER TABLE cases ADD COLUMN mode VARCHAR(16) NOT NULL DEFAULT 'offboard'"],
];
