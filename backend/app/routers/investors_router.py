from fastapi import APIRouter, Query, HTTPException, BackgroundTasks, Depends
from typing import Optional, List, Dict, Any
from ..core.security import get_current_user
from ..db.database import (
    get_all_investors,
    get_investor_detail,
    get_investor_portfolio,
    get_investor_transactions,
    get_investor_categories,
)

router = APIRouter(
    prefix="/api/investors",
    tags=["Investor Profiles & Portfolios"],
    dependencies=[Depends(get_current_user)]
)


@router.get("")
def list_investors_endpoint(
    type: Optional[str] = Query(None, description="Filter by 'INDIVIDUAL', 'INSTITUTIONAL', or 'POLITICIAN'"),
    category: Optional[str] = Query(None, description="Filter by category, e.g. 'US Politician', 'Tech Titan', 'Wall Street Leader', 'Superinvestor', 'S&P 500 Executive'"),
    q: Optional[str] = Query(None, description="Search by name, organization, role, or ticker"),
    limit: int = Query(100, ge=1, le=1000, description="Max items to return"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
):
    """
    List investor profiles (politicians, tech CEOs, hedge fund managers, institutions, corporate insiders).
    Returns profiles with portfolio values, top holding, and counts.
    """
    res = get_all_investors(investor_type=type, category=category, query=q, limit=limit, offset=offset)
    if isinstance(res, dict):
        investors = res.get("investors", [])
        total = res.get("total", len(investors))
    else:
        investors = res
        total = len(investors)

    return {
        "count": len(investors),
        "total": total,
        "filter_type": type,
        "filter_category": category,
        "query": q,
        "limit": limit,
        "offset": offset,
        "investors": investors,
    }


@router.get("/categories")
def get_categories_endpoint():
    """
    Get all distinct categories and their profile counts from the database.
    """
    categories = get_investor_categories()
    total_profiles = sum(c["count"] for c in categories)
    return {
        "total_profiles": total_profiles,
        "categories": categories,
    }


@router.get("/{investor_id}")
def get_investor_profile_endpoint(investor_id: str):
    """
    Get full profile card for an investor including:
    - Personal / Institutional profile (name, role, org, photo_url, bio, wikipedia_url)
    - Full reported portfolio holdings (symbol, shares, market value, weight, filing date)
    - Recent SEC Form 4 insider transactions & 13F changes
    """
    slug = investor_id.lower().strip()
    profile = get_investor_detail(slug)
    if not profile:
        raise HTTPException(status_code=404, detail=f"Investor '{investor_id}' not found.")

    holdings = get_investor_portfolio(slug)
    activity = get_investor_transactions(slug, limit=100)

    return {
        "profile": profile,
        "holdings_count": len(holdings),
        "holdings": holdings,
        "recent_activity_count": len(activity),
        "recent_activity": activity,
    }


@router.get("/{investor_id}/holdings")
def get_investor_holdings_endpoint(investor_id: str):
    """Get only the portfolio holdings for an investor ordered by market value descending."""
    slug = investor_id.lower().strip()
    profile = get_investor_detail(slug)
    if not profile:
        raise HTTPException(status_code=404, detail=f"Investor '{investor_id}' not found.")

    holdings = get_investor_portfolio(slug)
    return {
        "investor_id": slug,
        "name": profile.get("name"),
        "total_portfolio_value": profile.get("total_portfolio_value"),
        "portfolio_date": profile.get("portfolio_date"),
        "count": len(holdings),
        "holdings": holdings,
    }


@router.get("/{investor_id}/activity")
def get_investor_activity_endpoint(
    investor_id: str,
    limit: int = Query(50, ge=1, le=500)
):
    """Get recent SEC Form 4 insider transactions and 13F changes for an investor."""
    slug = investor_id.lower().strip()
    profile = get_investor_detail(slug)
    if not profile:
        raise HTTPException(status_code=404, detail=f"Investor '{investor_id}' not found.")

    activity = get_investor_transactions(slug, limit=limit)
    return {
        "investor_id": slug,
        "name": profile.get("name"),
        "count": len(activity),
        "activity": activity,
    }


@router.post("/sync/{investor_id}")
def sync_investor_endpoint(investor_id: str, background_tasks: BackgroundTasks):
    """
    Trigger live scrape / synchronization of an investor from SEC EDGAR and Wikipedia.
    Runs asynchronously in the background.
    """
    try:
        from WorkAround.investor_scraper import InvestorScraper, INVESTOR_REGISTRY

        def do_sync():
            scraper = InvestorScraper()
            slug = investor_id.lower().strip()
            entry = next((e for e in INVESTOR_REGISTRY if e["investor_id"] == slug), None)
            if entry:
                scraper.sync_investor(entry)
            else:
                scraper.scrape_custom_investor(slug.replace("-", " ").title(), "Corporate Organization")

        background_tasks.add_task(do_sync)
        return {
            "status": "sync_initiated",
            "investor_id": investor_id,
            "message": f"Scrape job scheduled for {investor_id}."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
