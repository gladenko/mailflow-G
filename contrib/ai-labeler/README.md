# MailFlow AI Labeler companion worker

This companion process classifies Inbox messages using an OpenAI-compatible chat-completions endpoint and applies narrowly allow-listed MailFlow labels. It is intentionally kept outside MailFlow's in-process plugin runtime so it can run next to a local inference service; message text need not leave the operator's machine when the configured endpoint and model are local.

## Behavior and safety

- Reads enabled MailFlow accounts and Inbox messages; it never sends, deletes, marks read, archives, or moves mail.
- Applies only fixed `AI/...` labels plus at most one validated custom topic tag. It never removes tags automatically.
- Requires confidence thresholds; spam is only a human-review label.
- Uses a MailFlow API token with `read` and `organize` scopes. It does not need draft/send capabilities.
- Sends bounded message context to the configured model endpoint. Keep that endpoint local if local-only inference is a requirement; the worker does not itself guarantee where a proxy forwards requests.
- Stores processing state and up to seven days of human tag-correction examples in a local SQLite database. Email snippets are private data: keep the `data/` directory local and protected.
- Attachments are not downloaded; attachment names may be included in the classification context.

The companion expects the matching MailFlow API additions in this repository: `POST /api/mail/messages/:id/ai-labels` and the read-only recent-feedback endpoint. Use a worker revision compatible with the MailFlow server branch you deploy.

## Local setup

Requirements: Docker Compose, a MailFlow instance reachable from the worker, and an OpenAI-compatible inference endpoint. For local inference, run the model service on the same host and configure the worker's container-to-host route accordingly.

1. Copy `env.example` to `.env` and adjust the URLs/model for your environment.
2. Create private runtime directories and credential files:

   ```sh
   install -d -m 700 data secrets
   install -m 600 /dev/null secrets/mailflow-token
   install -m 600 /dev/null secrets/litellm.key
   ```

   Fill these files locally; never commit them. The MailFlow token should have only `read` and `organize` scopes.
3. Start the worker:

   ```sh
   docker compose build
   docker compose up -d
   docker compose logs -f labeler
   ```

The Compose file uses bridge networking, publishes no inbound port, mounts credentials read-only, and runs with a read-only container filesystem and dropped Linux capabilities. Configure an SSH tunnel or another private route to MailFlow separately if needed; do not put deployment-specific hostnames, addresses, or credentials in this repository.

## Configuration

See `env.example` for polling, lookback, body-size, and confidence controls. `MAX_MESSAGES_PER_POLL` bounds each account's work per cycle. The first run uses `INITIAL_LOOKBACK_HOURS`; later cycles process new messages. The state database is persisted under `data/` and excluded by `.gitignore`.

## Tests

```sh
python3 -m unittest discover -s tests -v
```
