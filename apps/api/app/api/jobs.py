"""Job routes."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession, require_csrf
from app.integrations.job_sources.registry import list_job_sources
from app.schemas import EEAJobRow, EEAJobSearchRequest, JobMatchOut, JobOut, JobSearchRequest
from app.services.eea_job_search_service import EEAJobSearchService
from app.services.job_service import JobService

router = APIRouter(prefix="/jobs", tags=["jobs"], dependencies=[Depends(require_csrf)])


@router.get("/sources")
async def sources() -> list[str]:
    return list_job_sources()


@router.get("", response_model=list[JobOut])
async def list_jobs(
    user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=50, ge=1, le=200),
    posted_within_hours: Literal[24, 72, 168, 720] | None = Query(default=None),
) -> list[JobOut]:
    from app.models import Job

    statement = select(Job)
    if posted_within_hours is not None:
        cutoff = datetime.now(UTC) - timedelta(hours=posted_within_hours)
        statement = statement.where(Job.posted_at.is_not(None), Job.posted_at >= cutoff)
    result = await db.execute(statement.order_by(Job.discovered_at.desc()).limit(limit))
    return [JobOut.model_validate(j) for j in result.scalars().all()]


@router.post("/search", response_model=list[JobOut])
async def search_jobs(
    data: JobSearchRequest, user: CurrentUser, db: DbSession
) -> list[JobOut]:
    results = await JobService(db).search_and_persist(user, data)
    return [JobOut.model_validate(job) for job, _ in results]


@router.post("/eea-search", response_model=list[EEAJobRow])
async def eea_search(
    data: EEAJobSearchRequest, user: CurrentUser, db: DbSession
) -> list[EEAJobRow]:
    """Regional discovery. ChatGPT searches Google, then Apify scrapes LinkedIn."""
    rows = await EEAJobSearchService(db).discover_and_rank(
        user,
        query=data.query,
        limit=data.limit,
        sources=data.sources,
        regions=list(data.regions),
        posted_within_hours=data.posted_within_hours,
        include_non_senior=data.include_non_senior,
        include_senior=data.include_senior,
        entry_level_only=data.entry_level_only,
        region_work_arrangements=data.region_work_arrangements,
    )
    return [EEAJobRow.model_validate(r) for r in rows]


@router.get("/matches", response_model=list[JobMatchOut])
async def list_matches(
    user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=50, ge=1, le=200),
) -> list[JobMatchOut]:
    matches = await JobService(db).list_matches(user, limit=limit)
    return [JobMatchOut.model_validate(m) for m in matches]


@router.get("/{job_id}", response_model=JobOut)
async def get_job(job_id: UUID, user: CurrentUser, db: DbSession) -> JobOut:
    job = await JobService(db).get_job(job_id)
    return JobOut.model_validate(job)
