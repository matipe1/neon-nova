-- name: CreateSession :exec
INSERT INTO nn_panel_sessions (token_hash, google_subject, expires_at)
VALUES ($1, $2, $3);

-- name: GetActiveSession :one
SELECT google_subject, expires_at
FROM nn_panel_sessions
WHERE token_hash = $1
  AND expires_at > now();

-- name: RevokeSession :exec
DELETE FROM nn_panel_sessions
WHERE token_hash = $1;