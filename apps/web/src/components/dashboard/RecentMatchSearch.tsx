"use client";

import { DataTable, type Column } from "@/components/DataTable";
import { ErrorState } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { endpoints, type RecentJobMatch } from "@/lib/endpoints";
import type {
  JobRegion,
  JobWorkArrangement,
  RegionWorkArrangements,
} from "@/lib/types";
import { useState } from "react";

// With as const, the TypeScript compiler transforms it into
// a readonly tuple. This strips away all methods that mutate
// data and blocks direct index assignments.
export const JOB_REGIONS = [
  "Europe",
  "North America",
  "South America",
  "Asia",
  "Africa",
] as const satisfies readonly JobRegion[];

const WORK_ARRANGEMENTS: { value: JobWorkArrangement; label: string }[] = [
  { value: "in_person", label: "In-person" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
];

const INITIAL_REGION_ARRANGEMENTS: RegionWorkArrangements = {
  Europe: ["in_person", "remote", "hybrid"],
  "North America": ["in_person", "remote", "hybrid"],
  "South America": ["in_person", "remote", "hybrid"],
  Asia: ["in_person", "remote", "hybrid"],
  Africa: ["in_person", "remote", "hybrid"],
};

const columns: Column<RecentJobMatch>[] = [
  { key: "rank", header: "#", render: (row) => row.rank },
  {
    key: "role",
    header: "Role",
    render: (row) =>
      row.job_link ? (
        <a href={row.job_link} target="_blank" rel="noreferrer" className="underline">
          {row.role}
        </a>
      ) : row.role,
  },
  { key: "company", header: "Company", render: (row) => row.company },
  { key: "location", header: "Location", render: (row) => row.location || "—" },
  {
    key: "posted",
    header: "Posted",
    render: (row) => formatPosted(row.posted),
  },
  { key: "source", header: "Source", render: (row) => row.source },
  {
    key: "applicants",
    header: "Applicants",
    render: (row) => row.applicant_count ?? "—",
  },
  {
    key: "fit",
    header: "Fit Score",
    render: (row) => (
      <details>
        <summary className="cursor-pointer">{row.fit_score.toFixed(1)}/10</summary>
        <div className="mt-1 min-w-48 text-xs">
          <div>Skills: {Math.round((row.skill_match ?? 0) * 100)}%</div>
          <div>Experience: {Math.round((row.experience_match ?? 0) * 100)}%</div>
          {row.fit_strengths?.length ? <div className="mt-1">Matches: {row.fit_strengths.join(", ")}</div> : null}
          {row.fit_gaps?.length ? <div className="mt-1">Gaps: {row.fit_gaps.join(", ")}</div> : null}
        </div>
      </details>
    ),
  },
  {
    key: "apply",
    header: "Apply Link On Company Website",
    render: (row) =>
      row.apply_link ? (
        <a href={row.apply_link} target="_blank" rel="noreferrer" className="underline">
          {row.apply_link}
        </a>
      ) : (
        ""
      ),
  },
];

function formatPosted(value: string): string {
  if (!value) return "Date unverified";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RecentMatchSearch() {
  const [regions, setRegions] = useState<JobRegion[]>([...JOB_REGIONS]);
  const [regionWorkArrangements, setRegionWorkArrangements] =
    useState<RegionWorkArrangements>(INITIAL_REGION_ARRANGEMENTS);
  const [includeNonSenior, setIncludeNonSenior] = useState(true);
  const [includeSenior, setIncludeSenior] = useState(false);
  const [postedWithinHours, setPostedWithinHours] = useState(24);
  const [rows, setRows] = useState<RecentJobMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [networking, setNetworking] = useState<
    Record<string, {
      recommended_contacts: Record<string, {
        name?: string;
        title?: string;
        linkedin_url?: string;
        relevance_score?: number;
        why_selected?: string;
        evidence?: Record<string, unknown>;
        search_url?: string;
        search_terms?: string;
      } | null>;
    }>
  >({});
  const [networkingPending, setNetworkingPending] = useState<string | null>(null);
  const [networkingError, setNetworkingError] = useState<string | null>(null);
  const [networkingBatch, setNetworkingBatch] = useState<string | null>(null);

  function toggleRegion(region: JobRegion) {
    setRegions((current) =>
      current.includes(region)
        ? current.filter((item) => item !== region)
        : [...current, region],
    );
  }

  function toggleWorkArrangement(region: JobRegion, arrangement: JobWorkArrangement) {
    setRegionWorkArrangements((current) => {
      const selected = current[region];
      return {
        ...current,
        [region]: selected.includes(arrangement)
          ? selected.filter((value) => value !== arrangement)
          : [...selected, arrangement],
      };
    });
  }

  async function onSearch() {
    const activeRegions = JOB_REGIONS.filter(
      (region) => regions.includes(region) && regionWorkArrangements[region].length > 0,
    );
    if (activeRegions.length === 0) {
      setError("Select at least one continent and work arrangement.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const matches = await endpoints.recentJobMatches(
        activeRegions,
        postedWithinHours,
        includeNonSenior,
        includeSenior,
        regionWorkArrangements,
      );
      setRows(matches);
      setNetworking({});
      setNetworkingError(null);
    } catch (err) {
      setRows(null);
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Job search failed",
      );
    } finally {
      setPending(false);
    }
  }

  async function findContacts(row: RecentJobMatch) {
    if (!row.job_id) return;
    setNetworkingPending(row.job_id);
    setNetworkingError(null);
    try {
      const result = await endpoints.researchJobNetwork(row.job_id);
      setNetworking((current) => ({ ...current, [row.job_id!]: result }));
    } catch (err) {
      setNetworkingError(
        err instanceof Error ? err.message : "LinkedIn contact research failed",
      );
    } finally {
      setNetworkingPending(null);
    }
  }

  async function findAllContacts() {
    const matches = (rows ?? []).filter((row) => row.job_id);
    if (!matches.length) return;
    setNetworkingBatch(`0/${matches.length}`);
    setNetworkingError(null);
    let completed = 0;
    const failures: string[] = [];
    for (let offset = 0; offset < matches.length; offset += 3) {
      const batch = matches.slice(offset, offset + 3);
      await Promise.all(
        batch.map(async (row) => {
          try {
            const result = await endpoints.researchJobNetwork(row.job_id!);
            setNetworking((current) => ({ ...current, [row.job_id!]: result }));
          } catch {
            failures.push(`${row.company}: research failed`);
          } finally {
            completed += 1;
            setNetworkingBatch(`${completed}/${matches.length}`);
          }
        }),
      );
    }
    setNetworkingError(failures.length ? failures.join("; ") : null);
    setNetworkingBatch(null);
  }

  return (
    <div className="mb-4 w-full">
      <fieldset className="mb-3">
        <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Posted within
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[
            { hours: 24, label: "Past 24 hours" },
            { hours: 72, label: "Past 72 hours" },
            { hours: 168, label: "Past 7 days" },
            { hours: 720, label: "Past month" },
          ].map((range) => (
            <label
              key={range.hours}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                postedWithinHours === range.hours
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--fg)]"
              }`}
            >
              <input
                type="radio"
                name="posted-within-hours"
                value={range.hours}
                checked={postedWithinHours === range.hours}
                onChange={() => {
                  setPostedWithinHours(range.hours);
                  setRows(null);
                  setError(null);
                }}
              />
              {range.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mb-3">
        <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Seniority
        </legend>
        <div className="mt-2 flex flex-wrap gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeNonSenior}
              onChange={(event) => setIncludeNonSenior(event.target.checked)}
            />
            Non-senior
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeSenior}
              onChange={(event) => setIncludeSenior(event.target.checked)}
            />
            Senior
          </label>
        </div>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Jobs with unclear seniority remain eligible regardless of these selections.
        </p>
      </fieldset>
      <fieldset className="mb-3">
        <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Continents and work arrangements
        </legend>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Select a continent and the work arrangements you will consider there. A continent with no
          arrangement selected is excluded.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {JOB_REGIONS.map((region) => (
            <fieldset key={region} className="rounded-md border border-[var(--border)] p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={regions.includes(region)}
                  aria-label={`Include ${region}`}
                  onChange={() => toggleRegion(region)}
                />
                {region}
              </label>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {WORK_ARRANGEMENTS.map((arrangement) => (
                  <label key={arrangement.value} className="flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      aria-label={`${region} ${arrangement.label}`}
                      checked={regionWorkArrangements[region].includes(arrangement.value)}
                      disabled={!regions.includes(region)}
                      onChange={() => toggleWorkArrangement(region, arrangement.value)}
                    />
                    {arrangement.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        className="btn-primary"
        onClick={onSearch}
        disabled={pending || !JOB_REGIONS.some((region) => regions.includes(region) && regionWorkArrangements[region].length > 0)}
        data-testid="recent-match-search"
      >
        {pending ? "Searching…" : "Find matching jobs"}
      </button>
      {error ? (
        <div className="mt-3">
          <ErrorState title="Job search failed" message={error} />
        </div>
      ) : null}
      {rows ? (
        <div className="mt-3" data-testid="recent-match-table">
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => `${row.rank}-${row.apply_link}`}
            emptyTitle="No matching jobs"
            emptyDescription="No jobs from the connected sources met the location, language, entry-level, and profile-fit requirements. Add profile details or widen the date window to improve coverage."
          />
          {rows.length > 0 ? (
            <section className="mt-5 space-y-3" aria-label="Networking research">
              <h3 className="text-sm font-semibold">People to connect with at these companies</h3>
              <p className="text-xs text-[var(--muted)]">
                Search LinkedIn for a hiring manager, technical recruiter, and engineering peer
                for each matched opening. Confirm role ownership before reaching out.
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void findAllContacts()}
                disabled={networkingBatch !== null}
              >
                {networkingBatch
                  ? `Researching contacts ${networkingBatch}…`
                  : `Find contacts for all ${rows.length} matches`}
              </button>
              {rows.map((row) => {
                const result = row.job_id ? networking[row.job_id] : undefined;
                const contacts = result?.recommended_contacts;
                return (
                  <article key={`network-${row.rank}`} className="rounded-md border border-[var(--border)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-medium">{row.company} · {row.role}</div>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => void findContacts(row)}
                        disabled={!row.job_id || networkingPending === row.job_id || networkingBatch !== null}
                      >
                        {networkingPending === row.job_id ? "Searching LinkedIn…" : "Find 3 contacts"}
                      </button>
                    </div>
                    {contacts ? (
                      <div className="mt-3 grid gap-2 md:grid-cols-3">
                        {([
                          ["hiring_manager", "Hiring manager"],
                          ["technical_recruiter", "Technical recruiter"],
                          ["engineering_peer", "Engineering peer"],
                        ] as const).map(([key, label]) => {
                          const person = contacts[key];
                          return (
                            <div key={key} className="rounded border border-[var(--border)] p-2 text-sm">
                              <div className="font-medium">{label}</div>
                              {person?.name && person.linkedin_url ? (
                                <>
                                  <a className="underline" href={person.linkedin_url} target="_blank" rel="noreferrer">
                                    {person.name}
                                  </a>
                                  <div className="text-xs text-[var(--muted)]">{person.title}</div>
                                  <div className="mt-1 text-xs">
                                    Relevance score: {Math.round((person.relevance_score ?? 0) * 100)}%
                                  </div>
                                  {typeof person.evidence?.current_company === "string" ? (
                                    <div className="mt-1 text-xs">
                                      Current company: {person.evidence.current_company}
                                    </div>
                                  ) : null}
                                  <div className="mt-1 text-xs text-[var(--muted)]">{person.why_selected}</div>
                                </>
                              ) : (
                                <p className="mt-1 text-xs text-[var(--muted)]">
                                  No confident profile match returned.
                                  {person?.search_url ? (
                                    <a className="ml-1 underline" href={person.search_url} target="_blank" rel="noreferrer">
                                      Search LinkedIn
                                    </a>
                                  ) : null}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </article>
                );
              })}
              {networkingError ? <p role="alert" className="text-sm text-red-700">{networkingError}</p> : null}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
