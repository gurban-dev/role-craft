import { apiFetch, apiGet, apiPost, apiPut } from "./api";
import type {
  Application,
  Contact,
  DashboardStats,
  HealthStatus,
  Job,
  OutreachMessage,
  Paginated,
  Profile,
  QueueInfo,
  ReadyStatus,
  ResearchNote,
  ResumeSummary,
  Run,
  Settings,
  WorkerInfo,
  JobRegion,
  RegionWorkArrangements,
} from "./types";

export type RecentJobMatch = {
  job_id?: string;
  rank: number;
  role: string;
  company: string;
  posted: string;
  source: string;
  fit_score: number;
  skill_match?: number | null;
  experience_match?: number | null;
  fit_strengths?: string[];
  fit_gaps?: string[];
  apply_link: string;
  job_link?: string | null;
  location?: string | null;
  applicant_count?: number | null;
};

export const endpoints = {
  dashboardStats: () => apiGet<DashboardStats>("/api/dashboard/stats"),
  recentJobMatches: (
    regions: JobRegion[],
    postedWithinHours: number,
    includeNonSenior: boolean,
    includeSenior: boolean,
    regionWorkArrangements: RegionWorkArrangements,
  ) =>
    apiPost<RecentJobMatch[]>("/api/jobs/eea-search", {
      query: "software engineer",
      limit: 10,
      regions,
      posted_within_hours: postedWithinHours,
      include_non_senior: includeNonSenior,
      include_senior: includeSenior,
      entry_level_only: !includeSenior,
      region_work_arrangements: regionWorkArrangements,
    }),
  researchJobNetwork: (jobId: string) =>
    apiPost<{
      recommended_contacts: Record<
        string,
        | {
            name?: string;
            title?: string;
            linkedin_url?: string;
            relevance_score?: number;
            why_selected?: string;
            evidence?: Record<string, unknown>;
            search_url?: string;
            search_terms?: string;
          }
        | null
      >;
    }>("/api/contacts/networking", { job_id: jobId }),
  jobs: (query = "") =>
    apiGet<Paginated<Job> | Job[]>(`/api/jobs${query ? `?${query}` : ""}`),
  job: (id: string) => apiGet<Job & { match?: unknown }>(`/api/jobs/${id}`),
  applications: (query = "") =>
    apiGet<Paginated<Application> | Application[]>(
      `/api/applications${query ? `?${query}` : ""}`,
    ),
  application: (id: string) => apiGet<Application>(`/api/applications/${id}`),
  prepareApplication: (id: string) =>
    apiPost<Application>(`/api/applications/${id}/prepare`),
  approveApplication: (id: string) =>
    apiPost<Application>(`/api/applications/${id}/approve`),
  submitApplication: (id: string) =>
    apiPost<Application>(`/api/applications/${id}/submit`),
  profile: () => apiGet<Profile>("/api/profile"),
  updateProfile: (body: Partial<Profile>) => apiPut<Profile>("/api/profile", body),
  settings: () => apiGet<Settings>("/api/settings"),
  updateSettings: (body: Partial<Settings>) =>
    apiPut<Settings>("/api/settings", body),
  runs: () => apiGet<Paginated<Run> | Run[]>("/api/runs"),
  health: () => apiGet<HealthStatus>("/api/health"),
  ready: () => apiGet<ReadyStatus>("/api/ready"),
  queues: () => apiGet<QueueInfo[]>("/api/dev/queues").catch(() => [] as QueueInfo[]),
  workers: () =>
    apiGet<WorkerInfo[]>("/api/dev/workers").catch(() => [] as WorkerInfo[]),
  contacts: () => apiGet<Paginated<Contact> | Contact[]>("/api/contacts"),
  resumes: () => apiGet<Paginated<ResumeSummary> | ResumeSummary[]>("/api/resumes"),
  uploadResume: (body: FormData) =>
    apiFetch<ResumeSummary>("/api/resumes", { method: "POST", body }),
  research: () => apiGet<Paginated<ResearchNote> | ResearchNote[]>("/api/research"),
  outreach: () =>
    apiGet<Paginated<OutreachMessage> | OutreachMessage[]>("/api/outreach"),
  approveOutreach: (id: string) =>
    apiPost<OutreachMessage>(`/api/outreach/${id}/approve`),
  sendOutreach: (id: string) => apiPost<OutreachMessage>(`/api/outreach/${id}/send`),
};

export function asList<T>(data: Paginated<T> | T[] | null | undefined): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.items ?? [];
}
