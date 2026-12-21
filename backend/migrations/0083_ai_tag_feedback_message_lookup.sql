-- The feedback endpoint joins each recent correction back to its Inbox message by the
-- normalized email key. Without this expression index PostgreSQL scans the messages table
-- once per feedback event and can hit statement_timeout on a large mailbox.
CREATE INDEX IF NOT EXISTS idx_messages_ai_feedback_lookup
  ON messages (account_id, folder, tag_email_key(message_id, id), id);
