# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

hlyw.pl — a Polish-language Flask community site for a group of friends: news with reactions, photo albums, event calendar (incl. FIFA tournaments), browser mini-games with rankings, Hall of Fame, quiz, reports, chat, Twitch/camera page. All UI text, comments, flash messages and commit messages are in Polish — keep it that way.

## Running

```bash
venv\Scripts\activate            # Windows venv lives in ./venv (Python 3.12, same as production)
pip install -r requirements.txt  # same versions as on the server (/opt/hlyw-venv)
python run.py                    # dev server on 0.0.0.0:5000, debug on
```

Production (Ubuntu 24.04, Python 3.12) runs as the systemd service `hlyw` (gunicorn on port 8000 from `/opt/hlyw-venv`; reload code with `systemctl reload hlyw`) behind nginx (`hlyw` file = nginx config, git-ignored). There are no tests, linter or build step.

A `.env` file is **required** — `_load_env()` in `app/__init__.py` looks for `.env` / `.env.bak` in `app/` and the project root and raises if `SECRET_KEY` is missing. Other vars: `DATABASE_URI` (default `sqlite:///<root>/baza.db`; the local `app/.env` points it at **`instance/baza.db`** — that is the live dev DB, the root `baza.db` is an old copy), `SECURITY_PASSWORD_SALT`, `MAIL_*`, `LOGIN_MESSAGE*`, `SPOTIPY_*`. `config.py` is mostly vestigial (only applied in `run.py` after app creation).

## Architecture

Practically the whole app is the single `create_app()` factory in `app/__init__.py` (~1800 lines): config, `db = SQLAlchemy()`, **all models defined as local classes inside the function**, `db.create_all()`, template filters, and every `@app.route`. There are no blueprints and no migrations framework.
- Models are not importable at module level. Standalone scripts get them via `create_app()` + the SQLAlchemy registry (see `hash_passwords.py`: `next(m.class_ for m in db.Model.registry.mappers if ...)`).
- `app/views.py` is dead legacy code (imports a non-existent `app.models`) — don't edit/extend it.
- `app/forms.py` holds the Flask-WTF forms.
- Schema changes: `db.create_all()` only creates missing tables; it never alters existing ones. New columns on existing tables go in the idempotent `ALTER TABLE` list right after `create_all` (SQLite only; runs at startup, so a deploy needs no manual SQL). `create_all` is retried because several gunicorn workers start concurrently.
- One-off data scripts live in the root (`add_upgrades.py/.sql`, `add_news_gry.sql`, `hash_passwords.py`) and are written to be idempotent (skip rows that already exist). Follow that pattern for new data migrations.

Conventions worth knowing:
- `User.is_admin` is a **string** (`"0"` / non-`"0"`); admin checks are `current_user.is_admin == "0"`.
- Game score tables (`Snake`, `Tetris`, `Dino`, `IceTower`, `KolkoKrzyzyk`, `Formula`) share the shape `points / created_at / created_by`, where `created_by` is a **string** user id (compare with `str(current_user.id)`).
- Each game = `/<game>` page + `/<game>/save_score` JSON POST (`{score, run}` → `{ok, best}`) + `/ranking_<game>`; templates `<game>.html` and `ranking_<game>.html` (using shared `_ranking_table.html`). Rankings go through `game_ranking()` / `render_edition_ranking()`. A new game must be registered in two places: `game_catalog()` (feeds `/profil/<id>` and `/hall_of_fame`, incl. the 10→1 point overall ranking) and the hand-built list in the `/games` route. Icon is expected at `static/images/<slug>.svg`. (The `Statki` game was removed on purpose — don't bring it back.)
- Anti-cheat: every save needs a one-time `GameRun` ticket. The game calls `hlRun.start('<slug>')` (`static/js/game_run.js`) when a round starts and sends the score with `hlRun.send(SAVE_URL, score)`; the route calls `check_game_run()`, which rejects missing/reused tickets and scores above `GAME_SCORE_LIMITS[slug]` (base + points/second × elapsed). A new game needs an entry there too.
- GTA theme: `static/css/gta.css` (loaded after `custom.css`) overrides Bootstrap into a dark theme; Pricedown (`static/css/fonts/pricedown.otf`) for headings/UI, Barlow for body text — long text in Pricedown is unreadable, keep it to short labels. `static/js/gta.js`: `gta.passed()` / `gta.wasted()` banners (games call them on game over), cash counter refresh, SMS-style notifications (`/api/powiadomienia`, polled every 45 s), WebAudio sounds with a footer toggle. 404/500 render `error.html` ("wasted").
- `standings()` (cached 60 s per worker) = Hall of Fame overall ranking → `crown(user_id)` template global (👑 for TOP 3) and cash (`CASH_PER_HOF_POINT`, `CASH_PER_GAME`, shown in the menu via `inject_cash`). `wanted_stars(user_id)` = 1–5 stars from last-7-days activity (`WANTED_*` constants).
- Activity feed: `recent_activity(since, limit, kinds, exclude_user_id)` merges games (grouped per user+game), news, events, chat, photos, albums, reports/comments, Trackmania times, new users, camera visits (`CameraVisit`, written by `/user_active`), news reactions, event/FIFA sign-ups, FIFA match scores (`score_at`), quiz answers and upgrades (grouped per day). Reactions/sign-ups created before 17.10.2026 have no date and never show. Used by the home card „Co się dzieje” (`_activity.html`, refreshed every 60 s from `/aktywnosc/lista`), the `/aktywnosc` page and the SMS notifications (`NOTIFY_KINDS`).
- Trackmania tournament: events with "trackmania" in the title get `_trackmania.html` (models `TmTrack` / `TmTime`, F1-style `TM_POINTS`); event owner or admin manages tracks, participants enter their own times.
- Login accepts username or e-mail; one e-mail may own several accounts, so e-mail login picks the account whose password matches.
- `static/js/upload_resize.js` shrinks images client-side to ≤900 KB before upload (nginx default limit is 1 MB → 413).
- Editions: Snake/Tetris/Dino rankings split by `CURRENT_EDITION_START` / `PREVIOUS_EDITION_END` constants at the top of `app/__init__.py`.
- Datetimes are stored as UTC (`datetime.utcnow`); display via the `when` filter / `to_local()`.
- Passwords are hashed with werkzeug `pbkdf2:sha256` (`hash_password`, `is_password_hash`); email confirmation / password reset use `itsdangerous` tokens.
- Uploads go through `save_upload()` into `app/static/images/<folder>/` with random names; paths stored in DB may contain Windows backslashes — render them with the `media_url` filter.
- Quiz (`/quiz`, admin panel `/quiz/admin`): models `Quiz` / `QuizItem` / `QuizResponse`; players poll `/quiz/state` every 2 s. Old `quiz_question` / `quiz_answer` / `quiz_participant` tables are unused leftovers.
- FIFA tournament (events with "fifa" in the title): 2 groups → `sync_knockout()` fills semis (A1–B2, B1–A2), final and 3rd-place match automatically after each saved score; knockout matches can't end in a draw.
- Control panel `/panel` (admin only): site switches live in `SiteSetting` (key/value), declared in the `SITE_SETTINGS` list at the top of `app/__init__.py` (type, default, label, group — the form is generated from it); read via `site_settings()` (cached `SITE_SETTINGS_CACHE_SECONDS` per worker) and the `site` template variable. Defaults = previous behaviour, only changed values are stored. New toggles: add a tuple there, don't hardcode. Home carousel photos are `CarouselImage` rows (seeded once from the old hardcoded list, flag `carousel_seeded`), served resized via `/karuzela/<id>.jpg` and lazy-loaded.
- Loading screen (once per browser session, `inject_loading_screen`): random gallery photo from `loading_images_query()` with `Images.in_loading` on (default); the admin toggles photos in `/panel` (`POST /panel/ladowanie`). None enabled = default `hlyw_2.jpg`.
- Gallery likes: `ImageLike` (one ❤ per user and photo), `/zdjecie/<id>/like`, shown in `_thumb.html` / `_lightbox.html`; `Images.created_by` is set on upload (older photos have none).
- 3D-print proposals (`PrintRequest`, `/druk3d`): filament choice comes from the `Filament` table (material + colour + status dostepny/na_zyczenie/ukryty), managed by the admin at `/druk3d/filamenty` incl. import from the printer's AMS (`fetch_ams()` reads `PRINTER_STATUS_URL`); the form posts one `filament` field resolved by `apply_filament()` into `material` / `color` / `color_hex`. STL/OBJ thumbnails are a snapshot of the 3D preview sent with the form (`save_print_snapshot`, files `*.view.jpg`). Author edits while status is „nowa”, admin always (`can_edit_print`). MakerWorld data (profiles with settings/plates/rating, `model_info`) comes from the Pi service `model-zdjecia` (code lives only on the Pi, `~/model-zdjecia/`); everything it returns is re-validated in `clean_profiles()` / `clean_model_info()`.
- Rewards shop `/nagrody` (`RewardClaim`, `REWARDS` dict): cash $ buys real prizes (4-pak Tyskie / piwo / szlug); prices, stock, 30-day limits and `reward_game_share` live in `SITE_SETTINGS` („Nagrody za kasę”). Claims that aren't `anulowane` (current edition) are subtracted in `user_money`, `casino_money` and `casino_can_pay` — any new place computing a user's spendable cash must subtract `reward_spent()` too. Casino winnings count, but at most (100 − share)% of redeemed value may come from the casino (`reward_budget`; Hlywionerzy cash counts as games). Admin marks „wydane” (stock −1) on the same page.
- Bukmacher `/zaklady` (`Bet` / `BetOption` / `BetStake`): pari-mutuel pool — winners get their stake + share of the losers' money minus `bets_fee` %; nobody right = refunds. Stakes and payouts go through `CasinoWallet.balance` (`casino_update` + `casino_can_pay`, `wallet_add`). Kinds: `wlasny` (user-created, resolved by admin or by the author if the author has no stake) and `fifa` (one per `TournamentMatch`, created/settled/re-settled/cancelled by `bets_sync_fifa()`, called after `update_match`, `tournament_knockout` and on `/zaklady`; match players may only bet on their own win). Settings group „Bukmacher”. Third kind `sport` (`Bet.ext_key` unique: `f1:<season>:<round>:race|team|pole`, `cl:<match id>`): `sport_sync()` creates bets `sport_days_ahead` before start (closes at start) and settles from official results — F1 from Jolpica (`F1_API`, no key, ≤4 req/s), Champions League from football-data.org (`CL_API`, needs `FOOTBALL_DATA_TOKEN` in `.env`, 1X2 after 90 min). Runs in a background thread at most every `sport_sync_minutes` (lease row `sport_synced_at` in `site_setting`), triggered from `/zaklady` and `/aktywnosc/lista`. HTTP goes through module-level `sport_http_get()` so tests can stub it.
- Menu: keys missing from the saved `menu_layout` are appended to the **last group** (not top level) by `clean_menu_layout`, so a new `MENU_ITEMS` entry doesn't overflow the navbar.
- "Ostatnie Ulepszenia" (`Upgrade` model) is the user-facing changelog; a menu badge appears for entries newer than `UPGRADE_NEW_DAYS`.
- Templates extend `base.html` (Bootstrap 4.5 + jQuery from CDN, `static/css/custom.css`); games are self-contained HTML/JS in their templates.

Git-ignored but present locally: `baza.db`, `instance/`, `.env`, user uploads (`static/images/newsy/`, `profile_pics/`). Don't commit databases.
