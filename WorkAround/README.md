# US Stock Universe & Benchmark Indices Pipeline

A production-grade Python and SQLite engine designed to ingest the entire universe of US equities (~31,000+ symbols), scrape and track major benchmark indices (S&P 500, Nasdaq-100, Dow Jones 30, S&P MidCap 400, S&P SmallCap 600), classify stocks by market cap ranges, enrich company profiles with CDN logos and live quotes via Finnhub API, and automatically detect and audit index rebalancing adjustments (additions and removals).

---

## Key Features

1. **Complete US Stock Universe Ingestion**:
   - Ingests **31,120+ symbols** spanning **NASDAQ (XNAS)**, **NYSE (XNYS)**, **NYSE American (XASE)**, **NYSE Arca (ARCX)**, **Cboe BATS**, **IEX**, and **OTC Markets (OOTC)**.
   - Preserves FIGI, Share Class FIGI, asset types (Common Stock, ADR, REIT, ETP, Unit), and exchange MIC codes.

2. **Benchmark Indices with Relational Modeling**:
   - **S&P 500** (`^GSPC`): 503 large-cap US market leaders
   - **Nasdaq-100** (`^NDX`): 101 premier non-financial tech and growth companies
   - **Dow Jones Industrial Average** (`^DJI`): 30 prominent blue-chip corporations
   - **S&P MidCap 400** (`^MID`): 400 mid-range companies ($2B - $10B)
   - **S&P SmallCap 600** (`^SP600`): 603 small-range companies ($300M - $2B)
   - Each index includes official descriptions, providers, and high-resolution SVG/PNG benchmark icons.

3. **Market Capitalization Tier Classification**:
   - Stocks are automatically categorized into industry-standard market cap tiers based on real-time valuation:
     - **Mega-Cap** (`MEGA`): $\ge \$200\text{ Billion}$
     - **Large-Cap** (`LARGE`): $\$10\text{B} - \$200\text{B}$
     - **Mid-Cap** (`MID`): $\$2\text{B} - \$10\text{B}$
     - **Small-Cap** (`SMALL`): $\$300\text{M} - \$2\text{B}$
     - **Micro-Cap** (`MICRO`): $\$50\text{M} - \$300\text{M}$
     - **Nano-Cap** (`NANO`): $< \$50\text{M}$

4. **Finnhub Profile & Logo Enrichment**:
   - Pulls high-resolution company logos (direct CDN image URLs), sector, industry, shares outstanding, float, website URL, phone number, IPO date, and real-time quotes.
   - Throttled rate-limiting and exponential backoff to respect free tier limits (60 calls/min).

5. **Automated Rebalancing & Audit Trail**:
   - When the scraper runs, it reconciles the latest scraped constituents against the current database state.
   - **Removals**: Marks `is_active = 0`, records `date_removed`, and inserts an audit entry into `index_changes_log` with action `REMOVED`.
   - **Additions**: Sets `is_active = 1`, records `date_added`, and logs an audit entry with action `ADDED` (or `REACTIVATED`).

6. **Production-Grade SQLite Architecture**:
   - **Write-Ahead Logging (WAL)** enabled (`PRAGMA journal_mode = WAL;`) for maximum concurrent read/write throughput.
   - **Referential Integrity**: `PRAGMA foreign_keys = ON;`
   - **Indexes**: Composite and single-column indexes on symbols, exchanges, market cap, tiers, and index active flags.
   - **Pre-built Views**: Fast, zero-friction reporting views (`v_sp500`, `v_nasdaq100`, `v_dow30`, `v_midcap_stocks`, `v_smallcap_stocks`, `v_market_cap_summary`, `v_indices_overview`).

---

## Database Schema

```
exchanges (mic PK, name, country, currency, timezone)
    │
    ▼
stocks (symbol PK, name, asset_type, exchange_mic FK, is_active)
    │                                                     │
    ├───► company_profiles (symbol PK FK, logo_url,       │
    │     market_capitalization, market_cap_tier FK, ...) │
    │                                                     ▼
    │                           index_constituents (index_id FK, symbol FK,
    ▼                                               is_active, date_added, date_removed)
market_cap_tiers                                          ▲
(tier_code PK, min_cap, max_cap)                          │
                                                indices (index_id PK, symbol, name, icon_url)
                                                          │
                                                index_changes_log (change_id PK, index_id FK,
                                                                   symbol, action, effective_date)
```

---

## File Structure

- [config.py](file:///c:/Users/venka/Trading/config.py): API keys, database paths, rate limits, tier definitions, index metadata.
- [database.py](file:///c:/Users/venka/Trading/database.py): Database initialization, WAL mode configuration, upsert queries, and reconciliation logic.
- [scrapers.py](file:///c:/Users/venka/Trading/scrapers.py): Index scrapers for S&P 500, Nasdaq 100, Dow 30, S&P 400, and S&P 600 with ticker normalization.
- [finnhub_client.py](file:///c:/Users/venka/Trading/finnhub_client.py): Rate-limited Finnhub wrapper for universe, company profiles, logos, and quotes.
- [pipeline.py](file:///c:/Users/venka/Trading/pipeline.py): Orchestrator for running universe ingestion, constituent rebalancing, and profile enrichment.
- [cli.py](file:///c:/Users/venka/Trading/cli.py): Interactive command-line interface with status dashboards, stock inspector, and SQL query runner.
- [test.py](file:///c:/Users/venka/Trading/test.py): Quick demonstration script fetching a profile, saving to SQLite, and querying relationships.

---

## Usage Examples

### 1. Continuous Background Profile Enrichment Loop ([test.py](file:///c:/Users/venka/Trading/test.py))
Run continuous stock-by-stock enrichment with 1-second latency between calls to capture company details, CDN logos, market caps, tiers, and live quotes.

**Scraping Order**:
1. **Mega-Cap** (DJIA 30 & top Mega tech)
2. **Large-Cap** (S&P 500 & Nasdaq-100)
3. **Mid-Cap** (S&P MidCap 400)
4. **Small-Cap** (S&P SmallCap 600)
5. **Micro-Cap** (NASDAQ / NYSE / AMEX common stocks)
6. **Nano-Cap** (OTC Markets & sub-penny equities)

> **Rule**: All 6 tiers (Mega, Large, Mid, Small, Micro, Nano) are saved to the database. If a ticker does NOT have a company profile on Finnhub (e.g. blank shell, expired warrant), it is skipped and not added to the DB.

```bash
# Run continuous enrichment across all stocks in tier order (1-second delay, resumable)
python test.py

# Optional: specify custom delay or limit
python test.py --delay 1.0 --limit 1000

# Filter by specific tier stage
python test.py --tier micro
python test.py --tier nano

# Query a single ticker
python test.py --symbol NVDA
```

### 2. View Database Dashboard & Statistics
```bash
python cli.py --status
```

### 3. Inspect a Single Stock (Profile, Logo, Tiers & Index Memberships)
```bash
python cli.py --inspect AAPL
python cli.py --inspect NVDA
python cli.py --inspect AAON
```

### 4. Sync Index Constituents & Audit Rebalancing Changes
```bash
python cli.py --indices
```

### 5. Enrich Specific Stocks or Index Constituents with Logos & Market Caps
```bash
# Enrich specific tickers
python cli.py --enrich --symbols "AAPL,MSFT,AMZN,NVDA,GOOGL"

# Enrich top 50 active index constituents
python cli.py --enrich --indices-only --limit 50
```

### 6. Run Custom SQL Queries
```bash
# View top 5 S&P 500 companies by market cap
python cli.py --query "SELECT symbol, company_name, market_cap_tier, ROUND(market_capitalization/1e9, 2) AS cap_billions, logo_url FROM v_sp500 LIMIT 5"

# View Market Cap Tier Distribution
python cli.py --query "SELECT * FROM v_market_cap_summary"

# View Benchmark Indices Overview
python cli.py --query "SELECT index_id, symbol, name, market_cap_focus, active_constituents, icon_url FROM v_indices_overview"
```

---

## Investor Profiles & Portfolio Scraping ([investor_scraper.py](file:///c:/Users/venka/Trading/WorkAround/investor_scraper.py))

A dedicated ingestion engine for individual corporate leaders / superinvestors (Jensen Huang, Warren Buffett, Elon Musk, Michael Burry, Bill Ackman, etc.) and institutional investment managers (D. E. Shaw, Berkshire Hathaway, Pershing Square, Citadel, etc.).

### Architecture & Data Layers
- **Profile, Photo & Bio**: Wikipedia / Wikidata REST API (`https://en.wikipedia.org/api/rest_v1/page/summary/{slug}`) provides crisp biography extracts and portrait photos.
- **Individual Equity & Transactions**: Official SEC Form 4 filings (XML) and Finnhub SEC insider records (transaction code, shares bought/sold, prices, filing dates, shares owned following transaction).
- **Institutional Portfolios**: Official SEC Form 13F-HR filings (XML infotables from SEC EDGAR) parsing all reportable equity holdings, shares, market value, and computing portfolio concentration weights.

### Usage Commands
```bash
# View sample demonstration (Jensen Huang, D. E. Shaw, Warren Buffett)
python test_investors.py

# Inspect an individual executive profile (Form 4 transactions & equity holdings)
python test_investors.py --investor jensen-huang
python test_investors.py --investor elon-musk

# Inspect an institutional hedge fund manager (13F holdings & top allocations)
python test_investors.py --investor de-shaw
python test_investors.py --investor michael-burry
python test_investors.py --investor warren-buffett

# List all investor profiles stored in the database
python test_investors.py --list
# or via CLI:
python cli.py --investors

# Sync / Refresh all registered investors from SEC and Wikipedia
python test_investors.py --sync-all
# or via CLI:
python cli.py --sync-all-investors

# Dynamically scrape any custom individual or institution on demand
python test_investors.py --custom "Sundar Pichai" --org "Alphabet Inc." --symbol "GOOGL"
```

### REST API Endpoints
The FastAPI backend exposes these endpoints:
- `GET /api/investors`: List all investor profiles (filter by `?type=INDIVIDUAL`, `?type=POLITICIAN`, `?type=INSTITUTIONAL` or `?category=...` or search `?q=...`)
- `GET /api/investors/{investor_id}`: Full profile, holdings, and SEC activity
- `GET /api/investors/{investor_id}/holdings`: Detailed portfolio holdings sorted by value
- `GET /api/investors/{investor_id}/activity`: Recent SEC Form 4 insider transactions & 13F adjustments
- `POST /api/investors/sync/{investor_id}`: Trigger asynchronous live scrape from SEC EDGAR and Wikipedia

---

## Bulk People Ingestion Pipeline: 1,500+ Individuals ([bulk_people_scraper.py](file:///c:/Users/venka/Trading/WorkAround/bulk_people_scraper.py))

A mass-scale ingestion orchestrator that populates over **1,500+ high-profile individuals** into `trading.db` across the United States:

### Covered Categories
1. **US Politicians & White House Administration (549 people)**:
   - Official US Congress database (House & Senate voting members) and Executive branch leaders.
   - Includes Donald Trump (DJT stake), Nancy Pelosi (NVDA, MSFT, AAPL, AMZN portfolio), Ro Khanna, Tommy Tuberville, Dan Crenshaw, Michael McCaul, Markwayne Mullin, Josh Gottheimer, Mitch McConnell, Chuck Schumer, J.D. Vance, etc.
   - Includes direct official government portraits from `unitedstates/images`.
2. **Tech Titans & AI Leaders**:
   - Sundar Pichai (Alphabet / Google), Sam Altman (OpenAI), Jensen Huang (NVIDIA), Tim Cook (Apple), Satya Nadella (Microsoft), Mark Zuckerberg (Meta), Andy Jassy & Jeff Bezos (Amazon), Elon Musk (Tesla), Alexander Karp & Peter Thiel (Palantir), Marc Benioff (Salesforce), Bill McDermott (ServiceNow), Shantanu Narayen (Adobe), Dara Khosrowshahi (Uber), etc.
3. **Wall Street Titans & Superinvestors**:
   - Larry Fink (BlackRock), Jamie Dimon (JPMorgan Chase), David Solomon (Goldman Sachs), Brian Moynihan (Bank of America), Jane Fraser (Citigroup), Ted Pick (Morgan Stanley), Warren Buffett, Ken Griffin, Ray Dalio, Bill Ackman, Michael Burry, Stanley Druckenmiller, Carl Icahn, Cathie Wood, Steve Cohen, George Soros, D. E. Shaw.
4. **Financial Analysts**:
   - Dan Ives (Wedbush Securities), Tom Lee (Fundstrat Global Advisors), Mike Wilson (Morgan Stanley).
5. **S&P 500 Chief Executives (488 corporate leaders)**:
   - Direct mapping of all S&P 500 constituents to their chief executives with company CDN logos and equity stakes.
6. **SEC Form 4 Corporate Officers (501 executives)**:
   - Real-world C-Suite officers (CFOs, COOs, CTOs, General Counsels) extracted from SEC Form 4 transactions with active share counts and transaction prices.

### Bulk Ingestion Commands
```bash
# Run full bulk pipeline (1,500+ individuals)
python bulk_people_scraper.py

# Or run specific segments:
python bulk_people_scraper.py --politicians-only
python bulk_people_scraper.py --vips-only
python bulk_people_scraper.py --ceos-only
python bulk_people_scraper.py --insiders-only
```

---

## Stock Synchronization from JSON via Yahoo Finance ([sync_stocks_from_json.py](file:///c:/Users/venka/Trading/WorkAround/sync_stocks_from_json.py))

Ingests symbols from `WorkAround/stock.json` (~5,625 stocks) and fetches rich market data and company fundamentals from Yahoo Finance (`yfinance`) to satisfy all columns in the database.

- **Insert or Update**: If the stock already exists in the database, its fundamental fields (market cap, tier, shares, float, price, change, sector, industry, HQ, website, phone, exchange) are updated. If it does not exist, it is newly inserted into both `stocks` and `company_profiles`.
- **High Concurrency**: Multi-threaded with `ThreadPoolExecutor` for fast ingestion and batch transaction commits in SQLite WAL mode.
- **Database Schema Fulfillment**: Satisfies all columns in `stocks` and `company_profiles`.

### Usage Commands
```bash
# Run complete synchronization of all symbols in stock.json
python WorkAround/sync_stocks_from_json.py

# Run with custom concurrency and batch size
python WorkAround/sync_stocks_from_json.py --workers 12 --batch-size 50

# Test run on the first 20 symbols
python WorkAround/sync_stocks_from_json.py --limit 20

# Sync specific symbols
python WorkAround/sync_stocks_from_json.py --symbols AAPL,MSFT,NVDA,A,AA

# Or trigger via the main CLI
python WorkAround/cli.py --sync-json --limit 50
```

