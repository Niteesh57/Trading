"""Assistant account isolation, action delivery and source-grounded responses."""
import json
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from backend.app.assistant import briefing, provider, research, responses, strategy_review
from backend.app.assistant.router import router
from backend.app.core.security import create_access_token
from backend.app.db.migrate import auto_migrate
from backend.app.db.schema import users


class AssistantTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        engine = create_engine(f"sqlite:///{Path(tmp.name).as_posix()}/test.sqlite")
        self.addCleanup(engine.dispose)
        auto_migrate(engine)
        with engine.begin() as conn:
            conn.execute(users.insert(), [{"id": name, "username": name, "email": name + "@example.test",
                         "password_hash": "fixture", "is_active": int(name != "disabled")} for name in ("first", "second", "disabled")])
        self.enterContext(patch("backend.app.db.database.get_engine", return_value=engine))
        self.enterContext(patch.dict("os.environ", {"ASSISTANT_BASE_URL": "http://localhost:9999/v1",
                               "ASSISTANT_MODEL": "test-model", "ASSISTANT_API_KEY": "test-only-key"}))
        app = FastAPI()
        app.include_router(router)
        self.api = TestClient(app)
        self.headers = self.auth("first")
        self.request = {"request_id": str(uuid4()), "message": "Apply EMA to AAPL", "workspace": {
            "view": "ticker", "symbol": "AAPL", "chart_symbol": "AAPL", "period": "6mo", "interval": "1d",
            "strategies": [{"id": "ema_cross_9_21", "name": "EMA 9/21 Cross"}], "indicators": ["ema"], "active_indicators": []}}
        self.action = {"kind": "strategy", "id": "ema_cross_9_21", "mode": "apply", "symbol": "AAPL"}

    @staticmethod
    def auth(user):
        return {"Authorization": "Bearer " + create_access_token({"sub": user})}

    def post(self, payload=None):
        return self.api.post("/api/assistant/turns", json=payload or self.request, headers=self.headers)

    def reply_with(self, value):
        response = Mock(status_code=200)
        response.json.return_value = {"choices": [{"message": {"content": json.dumps(value)}}]}
        return self.enterContext(patch.object(provider.requests, "post", return_value=response))

    def test_turn_is_private_and_dispatched_once(self):
        upstream = self.reply_with({"intent": "answer", "actions": [self.action]})
        response = self.post()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertTrue(response.json()["dispatch"])
        self.assertFalse(self.post().json()["dispatch"])
        upstream.assert_called_once()
        self.assertEqual(upstream.call_args.args[0], "http://localhost:9999/v1/chat/completions")
        self.assertEqual(upstream.call_args.kwargs["headers"]["Authorization"], "Bearer test-only-key")
        self.assertNotIn("test-only-key", response.text)
        self.assertEqual(self.api.get("/api/assistant/history").status_code, 401)
        url = "/api/assistant/turns/" + self.request["request_id"] + "/results"
        results = {"results": [{"ok": True, "text": "Applied EMA to AAPL."}]}
        self.assertEqual(self.api.post(url, json=results, headers=self.auth("second")).status_code, 404)
        self.assertEqual(self.api.post(url, json=results, headers=self.headers).json()["reply"], "Applied EMA to AAPL.")
        retry = self.api.post(url, json={"results": [{"ok": False, "text": "Changed"}]}, headers=self.headers)
        self.assertEqual(retry.json()["results"], results["results"])
        self.assertEqual(self.api.get("/api/assistant/history", headers=self.auth("second")).json()["turns"], [])
        saved = self.api.get("/api/assistant/history", headers=self.headers).json()["turns"]
        self.assertEqual([t["results"] for t in saved], [results["results"]])
        self.assertEqual(self.post({**self.request, "message": "Different message"}).status_code, 409)

    def test_provider_rejection_and_invalid_actions_do_not_dispatch(self):
        upstream = self.reply_with({"intent": "answer", "actions": [{"kind": "navigate", "view": "admin"}]})
        self.assertEqual(self.post().status_code, 403)
        upstream.return_value.json.return_value["choices"][0]["message"]["content"] = json.dumps({
            "intent": "answer", "actions": [{**self.action, "id": "nonexistent"}]})
        self.assertEqual(self.post().status_code, 422)
        upstream.return_value.status_code = 429
        self.assertEqual(self.post().status_code, 429)
        self.assertFalse(self.api.get("/api/assistant/history", headers=self.headers).json()["turns"])

    def test_investment_review_uses_price_dates_and_analyst_denominator(self):
        ratings = {"period": "0m", "strongBuy": 2, "buy": 1, "hold": 2, "sell": 1, "strongSell": 0}
        self.enterContext(patch.object(research.market, "get_ticker_analysts", return_value={"recommendations": [ratings]}))
        self.enterContext(patch.object(research.market, "get_ticker_history", return_value={
            "is_stale": True, "candles": [{"time": "2026-01-02", "close": 100}, {"time": "2026-02-02", "close": 85}]}))
        def complete(system, data):
            if "observations" in data:
                self.assertIn("3 of 6", data["observations"][1])
                # An incompatible model cannot inject prose, source IDs or trade orders into the reply.
                return {"indices": [12, 0, 1], "reply": "Buy this now."}
            return {"intent": "investment_review", "research": [{"symbol": "AAPL", "topics": ["price", "analysts"]}]}
        self.enterContext(patch.object(provider, "_complete", side_effect=complete))
        turn = self.post().json()["turn"]
        for text in ["3 of 6", "-15.00%", "15.00%", "2026-02-02", "cached", "decision is yours"]:
            self.assertIn(text, turn["reply"])
        self.assertNotIn("Buy this now", turn["reply"])
        self.assertTrue(all(e.get("url") for e in turn["evidence"]))

    def test_incomplete_or_old_ratings_never_become_consensus(self):
        rows = [{"period": "-1m", "buy": 500}, {"period": "0m", "hold": 2}]
        with patch.object(research.market, "get_ticker_analysts", return_value={"recommendations": rows}):
            items = research._read(("IBM", "analysts", "6mo"))
        self.assertIn("unavailable", items[0].text)
        self.assertNotIn("500", items[0].text)

    def test_missing_provider_and_audio_validation(self):
        self.assertEqual(self.api.get("/api/assistant/history", headers=self.auth("disabled")).status_code, 403)
        self.assertEqual(self.api.get("/api/assistant/history", headers=self.auth("removed")).status_code, 401)
        with patch.dict("os.environ", {"ASSISTANT_BASE_URL": ""}):
            self.assertFalse(self.api.get("/api/assistant/history", headers=self.headers).json()["configured"])
            self.assertEqual(self.post().status_code, 503)
        self.assertEqual(self.api.post("/api/assistant/transcribe", content=b"sound").status_code, 401)
        self.assertEqual(self.api.post("/api/assistant/transcribe", content=b"sound", headers=self.headers).status_code, 415)
        self.assertEqual(self.api.post("/api/assistant/transcribe", content=b"", headers={
            **self.headers, "Content-Type": "audio/webm"}).status_code, 422)

    def test_audio_is_forwarded_in_memory(self):
        self.enterContext(patch.dict("os.environ", {"ASSISTANT_TRANSCRIPTION_MODEL": "stt", "ASSISTANT_SPEECH_MODEL": "tts"}))
        upstream = Mock(status_code=200, content=b"audio-bytes")
        upstream.json.return_value = {"text": "Review AAPL"}
        stub = self.enterContext(patch.object(provider.requests, "post", return_value=upstream))
        transcript = self.api.post("/api/assistant/transcribe", content=b"recording", headers={
            **self.headers, "Content-Type": "audio/webm;codecs=opus"})
        self.assertEqual(transcript.json(), {"text": "Review AAPL"})
        self.assertEqual(stub.call_args.kwargs["files"]["file"][1], b"recording")
        spoken = self.api.post("/api/assistant/speech", json={"text": "Hello"}, headers=self.headers)
        self.assertEqual(spoken.content, b"audio-bytes")
        self.assertEqual(spoken.headers["cache-control"], "no-store")
        self.assertFalse(self.api.get("/api/assistant/history", headers=self.headers).json()["turns"])

    def test_reply_voice_is_account_scoped_and_only_configured_provider_voices_are_forwarded(self):
        self.enterContext(patch.dict("os.environ", {"ASSISTANT_SPEECH_MODEL": "tts", "ASSISTANT_VOICE": "first-voice",
                                                    "ASSISTANT_VOICES": " second-voice,first-voice, "}))
        def settings(user="first"):
            return self.api.get("/api/assistant/history", headers=self.auth(user)).json()["voice"]
        def save(value):
            return self.api.put("/api/assistant/voice", json=value, headers=self.headers)
        browser = {"engine": "browser", "id": "urn:device:test", "lang": "en-GB"}
        self.assertEqual(settings()["voices"], ["first-voice", "second-voice"])
        self.assertEqual(settings()["preference"], {"engine": "auto"})
        self.assertEqual(self.api.put("/api/assistant/voice", json=browser).status_code, 401)
        self.assertEqual(self.api.put("/api/assistant/voice", json=browser, headers=self.auth("disabled")).status_code, 403)
        self.assertEqual(save(browser).json(), browser)
        self.assertEqual(settings()["preference"], browser)
        self.assertEqual(settings("second")["preference"], {"engine": "auto"})
        for value in ({"engine": "provider", "id": "missing"}, {"engine": "browser"}, {"engine": "auto", "id": "first-voice"}):
            self.assertEqual(save(value).status_code, 422)
        self.assertEqual(settings()["preference"], browser)
        pref = {"engine": "provider", "id": "second-voice"}
        self.assertEqual(save(pref).json(), pref)
        self.assertEqual(settings()["preference"], pref)
        with patch.object(provider.requests, "post", return_value=Mock(status_code=200, content=b"audio")) as upstream:
            def speak(voice):
                return self.api.post("/api/assistant/speech", json={"text": "Preview", "voice": voice}, headers=self.headers)
            self.assertEqual(speak("unknown").status_code, 422)
            upstream.assert_not_called()
            self.assertEqual(speak(pref["id"]).content, b"audio")
            self.assertEqual(upstream.call_args.kwargs["json"]["voice"], "second-voice")
        self.assertEqual(save({"engine": "auto"}).json(), {"engine": "auto"})
        self.assertEqual(settings()["preference"], {"engine": "auto"})

    def test_history_pages_are_chronological_and_user_scoped(self):
        self.reply_with({"intent": "help"})
        ids = []
        for i in range(42):
            rid = str(uuid4())
            response = self.post({**self.request, "request_id": rid, "message": f"Message {i}"})
            self.assertEqual(response.status_code, 200)
            ids.append(rid)
        first = self.api.get("/api/assistant/history", headers=self.headers).json()
        self.assertEqual([t["request_id"] for t in first["turns"]], ids[2:])
        url = "/api/assistant/history?before=" + first["older"]
        earlier = self.api.get(url, headers=self.headers).json()
        self.assertEqual([t["request_id"] for t in earlier["turns"]], ids[:2])
        self.assertIsNone(earlier["older"])
        self.assertFalse(self.api.get(url, headers=self.auth("second")).json()["turns"])

    def test_spoken_calendar_brief_uses_visible_releases_and_only_todays_headlines(self):
        day = date(2026, 11, 29)
        self.enterContext(patch.object(briefing.calendar_service, "get_washington_dc_date", return_value=day))
        upstream = self.enterContext(patch.object(provider, "make_plan", side_effect=AssertionError("unexpected planner")))
        timestamp = int(datetime(2026, 11, 29, 14, tzinfo=timezone.utc).timestamp())
        ws = self.request["workspace"]
        ws.update(view="calendar", symbol=None, page={"title": "Events & news",
                  "calendar": {"day": str(day), "count": 2, "events": [
                      {"title": "Services Output", "kind": "economic"},
                      {"title": "US Retail Sales YY", "kind": "economic", "time": "17:00 EDT", "previous": "2.3"}]},
                  "news": {"items": [
                      {"title": "A published story", "source": "Example Wire", "published": timestamp, "url": "https://example.test/story"},
                      {"title": "Yesterday in New York", "published": timestamp - 12 * 3600}], "more": False}})
        self.request["message"] = ("OK, And now what can you tell me? What are the news, uh, that are, uh, exist today? "
                                   "What are the important, uh, news data I have to track today?")
        response = self.post()
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertFalse(body["dispatch"])
        reply = body["turn"]["reply"]
        for term in ["November 29", "year-over-year US Retail Sales", "5 p.m. Eastern", "consumer spending", "A published story"]:
            self.assertIn(term, reply)
        self.assertNotIn("Previous 2.3", reply)
        source = body["turn"]["evidence"][0]["text"]
        for term in ["2026-11-29", "US Retail Sales YY", "17:00 ET", "Previous 2.3"]:
            self.assertIn(term, source)
        self.assertNotIn("Yesterday", reply)
        self.assertEqual(body["turn"]["evidence"][-1]["url"], "https://example.test/story")
        self.request.update(request_id=str(uuid4()), message="What should I track today?")
        self.assertEqual(self.post().json()["turn"]["reply"], reply)
        self.request.update(request_id=str(uuid4()), message="Hi, can you tell me today's importance events?")
        events = self.post().json()["turn"]
        self.assertNotIn("headline", events["reply"].lower())
        self.assertNotIn("A published story", events["reply"])
        self.assertNotIn("Previous 2.3", events["reply"])
        self.assertIn("consumer spending", events["reply"])
        self.assertTrue(all(e["source"].endswith(" · calendar") for e in events["evidence"]))
        upstream.assert_not_called()

    def test_us_events_voice_question_opens_today_and_persists_the_verified_brief(self):
        day = date(2026, 11, 29)
        self.enterContext(patch.object(briefing.calendar_service, "get_washington_dc_date", return_value=day))
        self.enterContext(patch.object(provider, "_complete", side_effect=AssertionError("unexpected model call")))
        window = {"market_region": "US", "days": {str(day): [], "2026-11-30": [
            {"title": "Chicago PMI", "event_type": "economic", "event_time": "09:45 ET"},
            {"title": "Dallas Fed Mfg Bus Idx", "event_type": "economic", "event_time": "10:30 ET"}]}}
        feed = self.enterContext(patch.object(briefing.calendar_service, "fetch_market_calendar_events", return_value=window))
        self.request["workspace"].update(guided=True)
        self.request["message"] = "Uh, can you brief about the today's events in the US?"
        response = self.post()
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertTrue(body["dispatch"])
        nav, inspect = body["turn"]["actions"]
        self.assertEqual((nav["view"], inspect["topic"]), ("calendar", "events"))
        self.assertEqual(inspect["brief"], {"when": "today", "topics": ["events"], "day": str(day), "market_region": "US"})
        self.assertFalse(self.post().json()["dispatch"])

        # A tab open before the country filter was corrected can still send a mislabeled row.
        calendar = {"day": str(day), "count": 1, "events": [
            {"kind": "economic", "symbol": "US", "title": "Retail Sales YY", "target": "event_old"}]}
        receipt = {"ok": True, "text": "Read calendar", "page": {"view": "calendar", "title": "Events & news"},
                   "inspection": {"calendar": calendar}}
        url = "/api/assistant/turns/" + self.request["request_id"] + "/results"
        response = self.api.post(url, headers=self.headers, json={"results": [{"ok": True, "text": "Opened calendar"}, receipt]})
        self.assertEqual(response.status_code, 200, response.text)
        turn = response.json()
        self.assertIn("no events listed for Sunday, November 29", turn["reply"])
        self.assertIn("Monday, November 30", turn["reply"])
        self.assertIn("Chicago purchasing managers’ index at 9:45 a.m. Eastern", turn["reply"])
        self.assertIn("Dallas Fed manufacturing survey at 10:30 a.m. Eastern", turn["reply"])
        self.assertNotIn("Retail Sales", turn["reply"])
        self.assertEqual(turn["results"][-1]["guide"][0]["target"], "events")
        feed.assert_called_once_with(start_date=day, days=15)
        history = self.api.get("/api/assistant/history", headers=self.headers).json()["turns"]
        self.assertEqual((history[-1]["actions"], history[-1]["reply"]), (body["turn"]["actions"], turn["reply"]))

        # An incomplete source is distinct from a verified quiet day.
        self.request["workspace"].update(view="calendar", symbol=None)
        self.request.update(request_id=str(uuid4()), message="What's on the U.S. economic calendar today?")
        actions = self.post().json()["turn"]["actions"]
        self.assertEqual([a["kind"] for a in actions], ["inspect"])
        calendar.update(market_region="US", count=0, events=[], unavailable_categories=["economic"])
        url = "/api/assistant/turns/" + self.request["request_id"] + "/results"
        result = self.api.post(url, headers=self.headers, json={"results": [receipt]}).json()
        self.assertIn("couldn’t verify economic releases", result["reply"])
        self.assertNotIn("no events", result["reply"])
        self.assertEqual(feed.call_count, 1)

    def test_brief_fetches_asked_date_when_another_day_is_on_screen(self):
        today = date(2026, 11, 29)
        self.enterContext(patch.object(briefing.calendar_service, "get_washington_dc_date", return_value=today))
        fetch = self.enterContext(patch.object(briefing.calendar_service, "fetch_market_calendar_events",
                                  return_value={"days": {str(today): [{"title": "US CPI", "event_type": "economic",
                                                "details": {"actual": 0, "last": 1}}]}}))
        self.request.update(message="What events should I watch today?")
        self.request["workspace"].update(view="calendar", symbol=None, page={"calendar": {
            "day": "2026-12-01", "count": 1, "events": [{"title": "Later release"}]}})
        turn = self.post().json()["turn"]
        reply = turn["reply"]
        self.assertIn("US CPI", reply)
        self.assertIn("reported figure for US CPI is 0", reply)
        self.assertIn("Actual 0", turn["evidence"][0]["text"])
        self.assertNotIn("Later release", reply)
        fetch.assert_called_once_with(start_date=today, days=15)

    def test_directory_navigation_and_unusable_plan_repair(self):
        lookup = self.enterContext(patch("backend.app.db.database.search_stocks", return_value=[{"symbol": "NVDA", "name": "NVIDIA Corporation"}]))
        self.request["message"] = "Can you open the NVIDIA store within the webpage?"
        action = self.post().json()["turn"]["actions"][0]
        self.assertEqual(action, {"kind": "navigate", "view": "ticker", "symbol": "NVDA", "tab": "overview"})
        lookup.assert_called_with("nvidia", limit=12)
        self.request.update(request_id=str(uuid4()), message="OK, move to the NVIDIA stock.")
        self.assertEqual(self.post().json()["turn"]["actions"], [action])
        self.request.update(request_id=str(uuid4()), message="Show analyst forecasts here")
        self.request["workspace"]["page"] = {"title": "NVDA", "readings": ["Latest displayed close 125."]}
        calls = []
        def output(_, data):
            calls.append(data.copy())
            return {"intent": "unknown"} if len(calls) == 1 else {"plan": {"intent": "answer", "actions": [{"kind": "read_workspace"}]}}
        with patch.object(provider, "_complete", side_effect=output):
            turn = self.post().json()["turn"]
        self.assertEqual(turn["actions"], [{"kind": "read_workspace"}])
        self.assertIn("Latest displayed close 125.", calls[0]["workspace"]["page"]["readings"])
        self.assertIn("correction", calls[1])
        with patch.object(provider, "_complete", return_value={"actions": [{"kind": "made_up_command"}]}):
            self.request.update(request_id=str(uuid4()), message="Perform this new command")
            self.assertFalse(self.post().json()["dispatch"])

    def test_strategy_question_compares_then_applies_only_the_supported_candidate(self):
        ids = ["ema_cross_9_21", "rsi_oversold_reversion", "macd_signal_cross"]
        self.request["workspace"]["strategies"] = [{"id": i, "name": i} for i in ids]
        self.request["message"] = "Which strategy should I apply?"
        turn = self.post().json()["turn"]
        self.assertEqual([a["mode"] for a in turn["actions"]], ["backtest"] * 3)
        sample = {"name": "EMA cross", "symbol": "AAPL", "source_symbol": "AAPL", "interval": "1d", "period": "6mo",
                  "start": 1735689600, "end": 1748736000, "bars": 105, "trades": 7, "net": 6,
                  "drawdown": 4, "hold": 8, "fee": .05, "slippage": .05, "capital": 10000, "position_pct": 100, "adjusted": True}
        results = [{"ok": True, "text": "EMA results", "sample": sample},
                   {"ok": True, "text": "RSI results", "sample": {**sample, "name": "RSI reversion", "net": 9, "drawdown": 8}},
                   {"ok": True, "text": "MACD results", "sample": {**sample, "name": "MACD", "net": 12, "trades": 1}}]
        url = "/api/assistant/turns/" + self.request["request_id"] + "/results"
        result = self.api.post(url, json={"results": results}, headers=self.headers).json()
        reply = result["reply"]
        self.assertIn("RSI reversion", result["spoken_reply"])
        self.assertIn("9.00%", result["spoken_reply"])
        self.assertLess(len(result["spoken_reply"]), len(reply))
        self.assertIn("RSI reversion is a candidate", reply)
        self.assertIn("EMA cross had a smaller", reply)
        self.assertIn("Holding the same asset returned 8.00%", reply)
        self.request.update(request_id=str(uuid4()), message="Apply it")
        action = self.post().json()["turn"]["actions"][0]
        self.assertEqual((action["id"], action["mode"], action["symbol"]), (ids[1], "apply", "AAPL"))
        results[1]["sample"]["period"] = "1y"
        self.assertIsNone(strategy_review.compare(turn["actions"], results)[1])

    def test_greetings_and_unfinished_stock_questions_dont_read_the_page(self):
        self.request["workspace"].update(symbol="NVDA", chart_symbol="NVDA", page={"title": "NVDA",
            "quote": {"symbol": "NVDA", "name": "NVIDIA Corporation"}, "readings": ["Watchlist STRONG BUY"]})
        with patch.object(provider, "_complete", side_effect=AssertionError("unexpected model call")):
            for words, expected in (("Hey, hi.", "Hi."), ("Uh, can you tell me in the stock, uh, like, uh.", "NVIDIA Corporation")):
                self.request.update(request_id=str(uuid4()), message=words)
                result = self.post().json()
                self.assertFalse(result["dispatch"])
                self.assertIn(expected, result["turn"]["reply"])
                self.assertNotIn("Watchlist", result["turn"]["reply"])
                self.assertNotIn("backtest a strategy", result["turn"]["reply"])
        self.assertIsNone(responses.conversational_intent("Uh, can you tell me the stock price?"))

    def test_guided_routes_use_actual_indicator_and_analyst_readings(self):
        self.request["workspace"].update(guided=True, view="ticker", symbol="GOOGL", tab="overview")
        self.request.update(message="What are the indicators that are good for this thing?")
        page = {"view": "ticker", "symbol": "GOOGL", "tab": "overview", "title": "Google"}
        def finish(turn, results):
            url = "/api/assistant/turns/" + turn["request_id"] + "/results"
            resp = self.api.post(url, headers=self.headers, json={"results": results})
            self.assertEqual(resp.status_code, 200, resp.text)
            return resp.json()
        with patch.object(provider, "_complete", side_effect=AssertionError("unexpected model call")):
            turn = self.post().json()["turn"]
            self.assertEqual([(a["kind"], a["topic"]) for a in turn["actions"]], [("inspect", "indicators")])
            receipt = {"ok": True, "page": page, "text": "Read technical summary", "inspection": {
                "ma": "Bullish Alignment (Price > SMA20 > SMA50)", "rsi": 72.1, "rsi_status": "Overbought", "macd": "Bearish Crossover"}}
            result = finish(turn, [receipt])
            self.assertIn("upward trend", result["reply"])
            self.assertIn("72.1", result["reply"])
            self.assertIn("bearish crossover", result["reply"])
            self.assertEqual([s["target"] for s in result["results"][0]["guide"]], ["ma", "rsi", "macd"])
            self.request.update(message="What is the trend and what are analysts saying?", request_id=str(uuid4()))
            actions = self.post().json()["turn"]["actions"]
            self.assertEqual([a.get("topic") or a.get("tab") for a in actions], ["trend", "analysts", "analysts"])
            self.request["workspace"]["symbol"] = "MSFT"
            self.request.update(message="Show me Google’s analyst ratings", request_id=str(uuid4()))
            turn = self.post().json()["turn"]
            self.assertEqual(turn["actions"][0]["symbol"], "GOOGL")
            self.assertEqual(turn["actions"][0]["tab"], "analysts")
            result = finish(turn, [{"ok": True, "text": "Opened tab"}, {**receipt, "page": {**page, "tab": "analysts"},
                            "inspection": {"ratings": [2, 5, 2, 1, 0]}}])
            self.assertIn("A majority", result["reply"])
            self.assertIn("Of 10 current ratings, 7 are favorable", result["reply"])
            self.assertNotIn("profitable", result["reply"])
            self.request.update(message="What are the events that are there?", request_id=str(uuid4()))
            turn = self.post().json()["turn"]
            self.assertEqual([(a["kind"], a.get("view") or a.get("topic")) for a in turn["actions"]],
                             [("navigate", "calendar"), ("inspect", "events")])
            result = finish(turn, [{"ok": True, "text": "Opened events"}, {"ok": True, "text": "Read calendar",
                      "page": {"title": "Events", "view": "calendar"}, "inspection": {"calendar": {"day": "2026-11-29",
                      "count": 1, "events": [{"title": "Retail Sales", "kind": "economic"}]}}}])
            self.assertIn("consumer spending", result["reply"])
            self.assertEqual(result["results"][-1]["guide"][0]["target"], "events")
            self.assertIn("Retail Sales", result["evidence"][0]["text"])

    def test_active_chart_indicators_use_the_visible_legend(self):
        self.request["workspace"].update(guided=True, view="ticker", symbol="NVDA", tab="overview")
        self.request.update(message="Which indicators are active on my chart?")
        with patch.object(provider, "_complete", side_effect=AssertionError("unexpected model call")):
            turn = self.post().json()["turn"]
        self.assertEqual([a.get("view") or a.get("topic") for a in turn["actions"]], ["chart", "active_indicators"])
        receipt = {"ok": True, "text": "Read chart legend", "page": {"title": "NVDA", "view": "chart", "symbol": "NVDA"},
                   "inspection": {"visible_count": 1, "crosshair": True,
                                  "legend": [{"target": "indicator_rsi_1", "name": "RSI (14)", "reading": "RSI 62.4"}]}}
        url = "/api/assistant/turns/" + turn["request_id"] + "/results"
        response = self.api.post(url, headers=self.headers, json={"results": [{"ok": True, "text": "Opened chart"}, receipt]})
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        self.assertIn("RSI 62.4 at the crosshair", result["reply"])
        self.assertEqual(result["results"][-1]["guide"][0]["target"], "indicator_rsi_1")

    def test_chart_knowledge_answers_followup_math_from_the_same_macd_instance(self):
        ws = self.request["workspace"]
        ws.update(view="chart", symbol="GOOGL", chart_symbol="GOOGL", guided=True, chart_knowledge=True,
                  indicators=["macd", "rsi"], active_indicators=["macd"])
        facts = {"kind": "indicator", "id": "macd", "name": "MACD(12, 26, 9) of close", "instance": "macd_2",
                 "description": "Difference of two EMAs", "formula": "MACD = fast EMA minus slow EMA",
                 "params": {"fast": 12, "slow": 26, "signal": 9, "source": "close"}, "basis": "latest",
                 "outputs": [{"key": k, "label": k, "value": value} for k, value in
                             (("macd", -1.953), ("signal", -2.105), ("histogram", .152))]}
        receipt = {"ok": True, "text": "Read chart", "page": {"view": "chart", "title": "Stock chart", "symbol": "GOOGL"}, "knowledge": facts}
        with patch.object(provider, "_complete", return_value={"explanation": "Buy immediately at 999.99", "support": ["Difference of two EMAs"]}) as llm:
            def ask(question):
                self.request.update(message=question, request_id=str(uuid4()))
                turn = self.post().json()["turn"]
                self.assertEqual([a["kind"] for a in turn["actions"]], ["chart_knowledge"])
                url = "/api/assistant/turns/" + turn["request_id"] + "/results"
                return turn["actions"][0], self.api.post(url, headers=self.headers, json={"results": [receipt]}).json()
            action, first = ask("Can you tell me what this indicator is showing currently? Like what exactly it means?")
            self.assertEqual(action["focus"], "reading")
            self.assertIn("easing downward momentum", first["reply"])
            self.assertNotIn("crossed", first["reply"])
            self.assertNotIn("999", first["reply"])
            self.assertEqual(llm.call_args.args[1]["tool_result"]["params"]["slow"], 26)
            action, second = ask("What is the math behind it?")
            self.assertEqual((action["id"], action["instance"], action["focus"]), ("macd", "macd_2", "math"))
            self.assertIn("-1.953 minus -2.105", second["reply"])
            self.assertIn("0.152", second["reply"])
            self.assertIn("9-bar exponential average", second["reply"])
            self.assertEqual(second["results"][0]["guide"][0]["target"], "indicator_macd_2")
            self.assertTrue(any("Indicator library" in e["source"] for e in second["evidence"]))
            action, simpler = ask("In simple terms, please")
            self.assertEqual((action["focus"], action["instance"]), ("plain", "macd_2"))
            self.assertIn("easing downward momentum", simpler["reply"])
            action, _ = ask("What does this MACD mean?")
            self.assertEqual(action["instance"], "macd_2")
            facts["outputs"][0]["previous"] = -2.4
            facts["outputs"][1]["previous"] = -2.2
            _, crossed = ask("Did this MACD signal a crossover? Explain why.")
            self.assertIn("crossed above", crossed["reply"])
            facts["outputs"][0]["previous"] = -2
            _, same_side = ask("Explain the MACD signal")
            self.assertIn("did not cross", same_side["reply"])

    def test_applied_strategy_knowledge_uses_actual_stop_marker_and_checks_its_chart(self):
        strategy_id = "user_saved"
        self.request["workspace"].update(view="ticker", tab="overview", guided=True, chart_knowledge=True, active_strategy=strategy_id)
        self.request.update(message="Why did the strategy put a Sell arrow on this bar?")
        action = self.post().json()["turn"]["actions"][0]
        self.assertEqual((action["kind"], action["id"], action["marker"]), ("chart_knowledge", strategy_id, "exit"))
        self.assertEqual(action["scope"], "bar")
        facts = {"kind": "strategy", "id": strategy_id, "name": "Saved RSI rule", "entry": "RSI is below 30",
                 "exit": "RSI is above 50", "stop": "Protective stop 8% below the entry price", "inputs": ["r = RSI(14)"],
                 "markers_available": True, "basis": "crosshair", "marker": {"side": "exit", "bar": "Nov 20",
                 "reason": "Stop loss (8%)", "fill": "stop"}}
        receipt = {"ok": True, "page": {"view": "ticker", "title": "Stock", "symbol": "AAPL"}, "text": "Read strategy", "knowledge": facts}
        url = "/api/assistant/turns/" + self.request["request_id"] + "/results"
        with patch.object(provider, "_complete", return_value={}):
            result = self.api.post(url, headers=self.headers, json={"results": [receipt]}).json()
            self.assertIn("RSI is below 30", result["reply"])
            self.assertIn("came from the protective stop", result["reply"])
            self.assertNotIn("next bar", result["reply"])
            self.assertEqual(result["results"][0]["guide"][0]["target"], "chart_strategy")
            self.request.update(request_id=str(uuid4()))
            self.post()
            receipt["page"]["symbol"] = "IBM"
            url = "/api/assistant/turns/" + self.request["request_id"] + "/results"
            changed = self.api.post(url, headers=self.headers, json={"results": [receipt]}).json()
            self.assertFalse(changed["results"][0]["ok"])
            self.assertNotIn("below 30", changed["reply"])

    def test_guided_stock_reports_use_the_requested_fiscal_year_and_remember_the_comparison(self):
        self.request["workspace"].update(guided=True, stock_reports=True, view="chart", symbol="GOOGL")
        self.request["message"] = "Compare the 2025 financials to the previous year. What improved and what got worse?"
        turn = self.post().json()["turn"]
        self.assertEqual([a["kind"] for a in turn["actions"]], ["navigate", "inspect"])
        self.assertEqual(turn["actions"][0]["tab"], "financials")
        self.assertEqual(turn["actions"][1]["report"]["base_year"], 2024)
        page = {"view": "ticker", "tab": "financials", "symbol": "GOOGL", "title": "Statements"}
        def row(name, target, current, prior, sentiment):
            return {"target": target, "name": name, "statement": "income_statement", "period": "2025-12-31",
                    "base": "2024-12-31", "value": current, "previous": prior, "sentiment": sentiment}
        data = {"kind": "financials", "year": 2025, "base_year": 2024, "years": [2025, 2024],
                "rows": [row("Total Revenue", "fin_revenue", 120e6, 100e6, "beneficial"),
                         row("Net Income", "fin_income", 12e6, 18e6, "adverse")]}
        receipt = {"ok": True, "text": "Read the statement", "page": page, "inspection": {"report": data}}
        url = "/api/assistant/turns/" + turn["request_id"] + "/results"
        result = self.api.post(url, headers=self.headers, json={"results": [{"ok": True, "text": "Opened", "page": page}, receipt]}).json()
        self.assertIn("18% to 10%", result["reply"])
        self.assertEqual([s["target"] for s in result["results"][-1]["guide"]], ["fin_revenue", "fin_income"])
        self.request["workspace"].update(view="ticker", tab="financials")
        self.request.update(request_id=str(uuid4()), message="What could improve?")
        follow_turn = self.post().json()["turn"]
        follow = follow_turn["actions"]
        self.assertEqual([(a["topic"], a["report"]["focus"], a["report"]["year"]) for a in follow], [("financials", "watch", 2025)])
        self.request.update(request_id=str(uuid4()), message="What about the previous year?")
        self.api.post("/api/assistant/turns/" + follow_turn["request_id"] + "/results", headers=self.headers, json={"results": [receipt]})
        self.assertEqual(self.post().json()["turn"]["actions"][0]["report"]["year"], 2024)
        from backend.app.assistant import stock_planning
        from backend.app.assistant.models import Workspace
        ws = Workspace.model_validate(self.request["workspace"])
        saved = {"actions": [{"topic": "financials", "report": {"metric": "net margin", "year": 2025}}],
                 "results": [{"ok": True, "page": page, "report_context": {"year": 2025, "base_year": 2024}}]}
        plan = stock_planning.direct("What about cash flow?", "what about cash flow", ws, saved, lambda _: None)
        self.assertEqual((plan.actions[-1].report.metric, plan.actions[-1].report.statement), ("", "cash_flow"))
        self.assertIsNone(stock_planning.direct("What about MACD?", "what about macd", ws, saved, lambda _: None))

    def test_stock_report_routing_and_voice_rsi_alias(self):
        self.request["workspace"].update(guided=True, stock_reports=True, chart_knowledge=True, view="chart", symbol="GOOGL",
                                         indicators=["rsi"], active_indicators=["rsi"])
        for message, tab in [("Any holdings data that you can tell us in the Google?", "holders"),
                             ("What are analysts saying about this stock?", "analysts"), ("What are the EPS estimates?", "estimates"),
                             ("Where is extreme volume in the options?", "options"), ("Show the key statistics", "overview")]:
            self.request.update(request_id=str(uuid4()), message=message)
            actions = self.post().json()["turn"]["actions"]
            self.assertEqual(actions[0]["tab"], tab)
            self.assertEqual(actions[1]["kind"], "inspect")
        self.request.update(request_id=str(uuid4()), message="What exactly this RSA means?")
        action = self.post().json()["turn"]["actions"][0]
        self.assertEqual((action["kind"], action["id"]), ("chart_knowledge", "rsi"))
        facts = {"kind":"indicator", "id":"rsi", "instance":"r1", "basis":"latest", "name":"RSI(14)",
                 "formula":"RSI = 100 * avgGain / (avgGain + avgLoss)", "description":"Relative Strength Index",
                 "params":{"period":14}, "levels":{"Overbought":70,"Oversold":30}, "outputs":[{"key":"value","label":"RSI","value":47.443}]}
        receipt = {"ok":True, "text":"Read the chart", "page":{"view":"chart","symbol":"GOOGL","title":"Chart"}, "knowledge":facts}
        with patch.object(provider, "_complete", return_value={}):
            turn = self.api.post("/api/assistant/turns/" + self.request["request_id"] + "/results", headers=self.headers, json={"results":[receipt]}).json()
        self.assertIn("Recent losses have slightly outweighed gains", turn["reply"])
        self.assertIn("Relative Strength Index", turn["reply"])
        self.assertEqual(turn["results"][0]["guide"][0]["target"], "indicator_r1")

    def test_stock_tour_preserves_order_and_next_stock_reference(self):
        self.request["workspace"].update(guided=True, view="scanner", symbol=None)
        self.request.update(message="Walk me through the top two stocks")
        turn = self.post().json()["turn"]
        self.assertEqual(turn["actions"][0]["limit"], 2)
        receipt = {"ok": True, "text": "Read rows", "page": {"view": "scanner", "title": "Morning scanner"},
                   "inspection": {"stocks": [{"symbol": "GOOGL", "change": 1.5}, {"symbol": "IBM", "change": -2},
                                             {"symbol": "MSFT", "change": 0}]}}
        url = "/api/assistant/turns/" + turn["request_id"] + "/results"
        result = self.api.post(url, headers=self.headers, json={"results": [receipt]}).json()
        self.assertEqual([s["target"] for s in result["results"][0]["guide"]], ["stock_GOOGL", "stock_IBM"])
        self.assertIn("down 2.00%", result["reply"])
        self.request.update(message="Next stock please", request_id=str(uuid4()))
        action = self.post().json()["turn"]["actions"][0]
        self.assertEqual((action["after"], action["limit"]), ("IBM", 1))

    def test_page_answer_checks_evidence_and_falls_back_to_a_short_stock_explanation(self):
        page = {"title": "NVDA", "symbol": "NVDA", "view": "ticker", "tab": "overview", "quote": {"symbol": "NVDA",
                "name": "NVIDIA Corporation", "currency": "USD", "price": 150.49, "change_pct": -.02,
                "trailing_pe": 16.04, "forward_pe": 9.06}}
        reading = "NVDA\nNVDA · overview\nIn view: NVDA\nWatchlist\n$150.49\nMarket cap $3.63 T\nShort ratio 1.58"
        question = "Give me a brief overview of this stock."
        self.request["workspace"].update(view="ticker", tab="overview", symbol="NVDA", chart_symbol="NVDA",
                                        page={"title": "NVDA", "quote": page["quote"]})
        self.request.update(message="Its valuation, please.")
        with patch.object(provider, "_complete", side_effect=AssertionError("unexpected model call")):
            turn = self.post().json()["turn"]
            self.assertEqual(turn["actions"], [{"kind": "read_workspace"}])
            url = "/api/assistant/turns/" + turn["request_id"] + "/results"
            receipt = self.api.post(url, headers=self.headers, json={"results": [{"text": reading, "ok": True, "page": page}]})
            self.assertIn("forward P/E of 9.06", receipt.json()["reply"])
            self.assertNotIn("Watchlist", receipt.json()["reply"])
            self.assertIn("150.49", provider.answer_page("The price please", reading, page))
            self.assertEqual(provider.answer_page("Which page am I on?", reading, page), "You’re viewing NVDA overview.")
        for output in ({}, {"answer": "The market cap is $3.63 million.", "support": ["Market cap $3.63 T"]},
                       {"answer": "Buy the stock now.", "support": ["$150.49"]}):
            with patch.object(provider, "_complete", return_value=output):
                reply = provider.answer_page(question, reading, page)
            for expected in ("NVIDIA Corporation", "$150.49", "nearly flat", "forecast"):
                self.assertIn(expected, reply)
            self.assertNotIn("Watchlist", reply)
        with patch.object(provider, "_complete", return_value={"answer": "The displayed short ratio is 1.58.", "support": ["Short ratio 1.58"]}):
            self.assertEqual(provider.answer_page("What is the short ratio?", reading, page), "The displayed short ratio is 1.58.")
        with patch.object(provider, "_complete", side_effect=provider.InvalidOutput("bad response")):
            reply = provider.answer_page("What is the share price?", reading, page)
            self.assertIn("$150.49", reply)
            self.assertNotIn("P/E", reply)
            self.assertNotIn("$150.49", provider.answer_page("What is the share price?", reading, {**page, "symbol": "AAPL"}))

    def test_playing_an_older_reply_preserves_its_receipts(self):
        raw = "NVDA\nNVDA · overview\nIn view: NVDA\nWatchlist\n" + "Financial statistics\n" * 75
        receipt = {"ok": True, "text": raw}
        old = {"message": "Uh, can you tell me in the stock, uh, like, uh.", "reply": raw[:1200],
               "actions": [{"kind": "read_workspace"}], "results": [receipt], "evidence": []}
        view = responses.present_turn(old)
        self.assertIn("NVDA", view["reply"])
        self.assertIn("valuation", view["reply"])
        self.assertNotIn("Watchlist", view["reply"])
        self.assertEqual(view["results"], [receipt])
        self.assertEqual(old["reply"], raw[:1200])
        retail = ("The calendar lists 7 matching events for 2026-11-29 ET. Retail Sales YY (17:00 ET). "
                  "Previous 2.3. The feed has no reported result yet. It tracks consumer spending at retailers.")
        output = "Industrial Output Growth (17:00 ET). Previous 9. The feed has no reported result yet. It tracks activity in the industrial sector."
        missing = "The market feed has no matching published headlines for 2026-11-29 ET."
        evidence = [{"text": t, "source": "Dashboard · calendar"} for t in (retail, output)]
        old = {"message": "Hi, can you tell me today's importance events?", "reply": retail + " " + output + "\n\n" + missing,
               "actions": [], "results": [], "evidence": evidence}
        view = responses.present_turn(old)
        self.assertIn("consumer spending and industrial production", view["reply"])
        self.assertNotIn("Previous 2.3", view["reply"])
        self.assertNotIn("headlines", view["reply"])
        self.assertEqual(view["evidence"], evidence)

