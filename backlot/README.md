# Backlot — the living storyboard

A read-only local board that shows a production happening: pipeline stages
lighting up, the script as a screenplay page, the scene plan as a filmstrip
that fills in as assets generate, decisions, spend, and activity — all
derived from what the pipeline already writes to `projects/<id>/`.

```bash
python -m backlot open <project-id>   # start server if needed + open browser
python -m backlot open                # library view (all projects)
python -m backlot serve --port 4750   # run the server in the foreground
```

Backlot binds to `127.0.0.1` and accepts HTTP requests only for `127.0.0.1`
or `localhost`, on the selected port. Other `Host` headers receive HTTP 400
to protect local project data from DNS rebinding.

## How it stays live

No agent involvement. Visible tabs poll board state every few seconds and redraw
only when it changed. Long-lived SSE streams starve the video once several tabs
are open, so the UI does not use them. State sources:

| Board element | Disk source |
|---|---|
| identity / rail order | `project.json` + `pipeline_defs/<type>.yaml` |
| stage states, gates, versions | `checkpoint_<stage>.json` + `history/` |
| script card / modal | `artifacts/script.json` |
| filmstrip cards | `scene_plan × script × asset_manifest` join |
| generating shimmer, activity | `events.jsonl` (written by `BaseTool` instrumentation) |
| cost meter | checkpoint `cost_snapshot` |
| renders | `renders/*.mp4` (+ root-level mp4 heuristic) |

Projects without checkpoints degrade gracefully to a "what the watcher
found" view — media, snapshots, renders.

**Replay**: a completed run can be scrubbed end-to-end (▶ REPLAY RUN on the
board) — reconstructed from checkpoint history and event timestamps.

## The agent in the flow

With DeepSeek Harness installed, each production has an agent bar at the bottom of its board:
what the agent is doing, the conversation, and a field to ask for changes. "Crear con el agente"
creates the project and hands the request to a new agent session; answers given on the board and
messages typed in the bar go to that same session, and the agent ends its turn at every gate.
A production with no session gets one on the first message or answer.

Backlot starts the agent on 127.0.0.1, registers this repo as its workspace and turns off
session-log upload and telemetry. It finds `dsh` through `DSH_BIN`, the PATH or the macOS app and
uses that install's DeepSeek sign-in. The private link stays in `projects/.agente/web.log` (0600);
`projects/.agente/sesiones.json` maps projects to sessions. When the agent asks for a tool permission,
the bar opens with the command, the reason, and Allow once / Reject. `/agente` shows the full agent UI.
The bar also shows the DeepSeek balance and what the production has cost since its session began.

This uses dsh's internal API (`workspace/create`, `session/create`, `session/prompt`,
`session/cancel`, `session.export`, `account/getBalance`, and the `$events` stream for permissions),
tested with dsh 0.2.1-rc.3. With another version the bar says so. Run
`python -m unittest tests.backlot.test_agente` after updating dsh.

## Answering from the board

Each gate shows its question on the board with Approve, Request changes and
Stop. The board only saves the answer to `respuestas/<stage>.json`; it never
writes a checkpoint. The agent reads the answer and advances the stage:

```bash
python -m backlot esperar <project-id> <stage>   # blocks, then prints the answer as JSON
```

Try it without a real production:

```bash
python scripts/backlot_simulate_run.py          # live demo run (~1 min)
python -m backlot open backlot-demo-run
```

Design doc: `internal/design/LIVING_STORYBOARD.md`.
