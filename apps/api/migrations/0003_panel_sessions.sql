-- +goose Up

CREATE TABLE nn_panel_sessions (
    token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
    google_subject text NOT NULL CHECK (google_subject <> ''),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);