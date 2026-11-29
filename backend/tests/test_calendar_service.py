"""U.S. economic releases are scoped and grouped by the Eastern trading calendar."""
import unittest
from datetime import date
from unittest.mock import Mock, patch

from backend.app.services import calendar_service as calendar


class MarketCalendarTests(unittest.TestCase):
    def test_us_query_keeps_country_minutes_and_eastern_day_at_midnight(self):
        client = calendar.YahooClient()
        client.create_session = Mock()
        client.crumb = "fixture"
        self.addCleanup(client.session.close)
        fields = ["econ_release", "country_code", "startdatetime"]
        rows = [
            ["Retail Sales YY", "JP", "2026-11-29T23:50:00Z"],
            ["Industrial Output", "KR", "2026-11-29T23:00:00Z"],
            ["Unidentified release", None, "2026-11-29T15:00:00Z"],
            ["Chicago PMI", "US", "2026-11-30T14:45:00Z"],
            ["Evening release", "US", "2026-12-01T01:15:00Z"],
            ["Outside the window", "US", "2026-12-01T05:00:00Z"],
        ]

        def respond(url, *, json, **kwargs):
            document = {"columns": [{"id": field} for field in fields],
                        "rows": rows if json["entityIdType"] == "economic_event" else []}
            response = Mock(status_code=200)
            response.json.return_value = {"finance": {"result": [{"documents": [document]}]}}
            return response

        with patch.object(calendar, "YahooClient", return_value=client), patch.object(calendar, "_CALENDAR_CACHE", {}), \
             patch.object(client.session, "post", side_effect=respond) as post:
            payload = calendar.fetch_market_calendar_events(date(2026, 11, 29), days=1)
            self.assertEqual(payload["market_region"], "US")
            self.assertEqual(payload["unavailable_categories"], [])
            self.assertEqual(payload["days"]["2026-11-29"], [])
            self.assertEqual([(e["title"], e["event_time"], e["hour"]) for e in payload["days"]["2026-11-30"]],
                             [("Chicago PMI", "09:45 ET", 9), ("Evening release", "20:15 ET", 20)])
            body = post.call_args.kwargs["json"]
            self.assertIn("country_code", body["includeFields"])
            self.assertEqual(body["query"]["operands"], [
                {"operator": "gte", "operands": ["startdatetime", "2026-11-29T05:00:00+00:00"]},
                {"operator": "lt", "operands": ["startdatetime", "2026-12-01T05:00:00+00:00"]},
                {"operator": "eq", "operands": ["country_code", "US"]},
            ])
            client.calendar("economic_event", fields, date(2026, 11, 1), date(2026, 11, 1))
            bounds = post.call_args.kwargs["json"]["query"]["operands"]
            self.assertEqual([clause["operands"][1] for clause in bounds[:2]],
                             ["2026-11-01T04:00:00+00:00", "2026-11-02T05:00:00+00:00"])
