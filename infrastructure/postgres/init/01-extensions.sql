-- =============================================================================
-- OPERA — инициализация PostgreSQL расширений.
-- Запускается контейнером postgres при первом старте.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Часовой пояс по умолчанию
SET TIME ZONE 'Europe/Moscow';
