-- Short-lived, user-authored corrections for AI tags. The worker may read these
-- events for at most seven days; email content stays on its local KDE host.
CREATE TABLE IF NOT EXISTS ai_tag_feedback_events (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id  UUID NOT NULL REFERENCES email_accounts(id) ON DELETE CASCADE,
  email_key   TEXT NOT NULL,
  tag_name    VARCHAR(80) NOT NULL,
  applied     BOOLEAN NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_tag_feedback_user_id
  ON ai_tag_feedback_events (user_id, id);
CREATE INDEX IF NOT EXISTS idx_ai_tag_feedback_created_at
  ON ai_tag_feedback_events (created_at);
