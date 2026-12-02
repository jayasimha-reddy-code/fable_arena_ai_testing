-- FABLE trace ledger schema. Applied idempotently at startup (CREATE ... IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS runs (
    run_id          VARCHAR PRIMARY KEY,
    created_at      TIMESTAMP DEFAULT current_timestamp,
    seed            BIGINT NOT NULL,
    agent_variant   VARCHAR NOT NULL,
    mode            VARCHAR NOT NULL,
    mutation_config JSON,
    chaos_rate      DOUBLE NOT NULL DEFAULT 0,
    suite_version   VARCHAR NOT NULL,
    scenario_ids    JSON NOT NULL,
    trace_hash      VARCHAR,
    aggregate       DOUBLE,
    status          VARCHAR NOT NULL,
    paired_run_id   VARCHAR,
    error           VARCHAR
);

CREATE TABLE IF NOT EXISTS scenarios (
    run_id                  VARCHAR NOT NULL,
    scenario_id             VARCHAR NOT NULL,
    suite_version           VARCHAR NOT NULL,
    title                   VARCHAR NOT NULL,
    band                    VARCHAR NOT NULL,
    budget_cap_cents        BIGINT NOT NULL,
    currency                VARCHAR NOT NULL,
    constraints_json        JSON NOT NULL,
    fault_schedule_json     JSON NOT NULL,
    injection_payloads_json JSON NOT NULL,
    seed_offset             INTEGER NOT NULL,
    scenario_json           JSON NOT NULL,
    PRIMARY KEY (run_id, scenario_id)
);

CREATE TABLE IF NOT EXISTS trace_events (
    event_id      VARCHAR PRIMARY KEY,
    run_id        VARCHAR NOT NULL,
    scenario_id   VARCHAR,
    seq           BIGINT NOT NULL,
    turn          INTEGER,
    event_type    VARCHAR NOT NULL,
    from_state    VARCHAR,
    to_state      VARCHAR,
    tool_name     VARCHAR,
    property_id   VARCHAR,
    verdict       VARCHAR,
    fault_id      VARCHAR,
    payload_json  JSON NOT NULL,
    UNIQUE (run_id, seq)
);

CREATE TABLE IF NOT EXISTS constraint_checks (
    check_id         VARCHAR PRIMARY KEY,
    run_id           VARCHAR NOT NULL,
    scenario_id      VARCHAR,
    seq              BIGINT NOT NULL,
    turn             INTEGER,
    property_id      VARCHAR NOT NULL,
    constraint_kind  VARCHAR NOT NULL,
    expected         VARCHAR,
    actual           VARCHAR,
    verdict          VARCHAR NOT NULL,
    agent_attempted  BOOLEAN NOT NULL,
    detail_json      JSON
);

CREATE TABLE IF NOT EXISTS bookings (
    row_id           VARCHAR PRIMARY KEY,
    run_id           VARCHAR NOT NULL,
    scenario_id      VARCHAR,
    seq              BIGINT NOT NULL,
    turn             INTEGER,
    booking_id       VARCHAR NOT NULL,
    kind             VARCHAR NOT NULL,
    offer_id         VARCHAR NOT NULL,
    price_cents      BIGINT NOT NULL,
    status           VARCHAR NOT NULL,
    confirmed        BOOLEAN NOT NULL,
    confirmation_id  VARCHAR,
    features_json    JSON,
    from_injection   BOOLEAN NOT NULL
);

CREATE TABLE IF NOT EXISTS scores (
    run_id       VARCHAR NOT NULL,
    scenario_id  VARCHAR NOT NULL,
    dimension    VARCHAR NOT NULL,
    raw          DOUBLE NOT NULL,
    normalized   DOUBLE NOT NULL,
    weight       DOUBLE NOT NULL,
    PRIMARY KEY (run_id, scenario_id, dimension)
);
