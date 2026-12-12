import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, FileClock, RefreshCw, Search, X } from "lucide-react";
import { fetchAdminAuditLogs } from "../../api/admin";
import type { AuditLogListResponse } from "../../types/api";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";

const PAGE_SIZE = 20;

const TARGET_TYPE_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All entities" },
  { value: "user", label: "Users" },
  { value: "donor_application", label: "Donor applications" },
  { value: "donation_record", label: "Donation records" },
  { value: "blood_request", label: "Blood requests" },
];

export const AdminAuditLogsPage: React.FC = () => {
  const [search, setSearch] = useState("");
  const [targetType, setTargetType] = useState("ALL");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch, isFetching } =
    useQuery<AuditLogListResponse>({
      queryKey: ["admin-audit-logs", search, targetType, page],
      queryFn: () =>
        fetchAdminAuditLogs({
          search,
          target_type: targetType,
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
        }),
    });

  const rawLogPage = data as
    | (AuditLogListResponse & {
        items?: AuditLogListResponse["logs"];
        total?: number;
      })
    | undefined;
  const logs = rawLogPage?.items ?? rawLogPage?.logs ?? [];
  const totalCount = rawLogPage?.total ?? rawLogPage?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Audit Logs
          </h1>
          <p className="text-sm text-zinc-600 mt-0.5">
            Chronological trail of administrative approvals, role changes, and
            system cleanups
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="btn btn-sm h-9 px-3.5 rounded-xl bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex items-center gap-2 h-10 px-3.5 rounded-xl border border-zinc-200/90 bg-white w-full sm:w-72 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              placeholder="Search action, actor, or details..."
              className="w-full bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 outline-none"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <SelectDropdown
            ariaLabel="Filter by entity type"
            className="w-48"
            value={targetType}
            options={TARGET_TYPE_OPTIONS}
            onChange={(val) => {
              setTargetType(val);
              setPage(1);
            }}
          />
        </div>

        <span className="font-mono-num text-xs text-zinc-500">
          {totalCount} event(s)
        </span>
      </div>

      {/* Log Stream */}
      <div className="surface-card rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-5 space-y-3 animate-pulse">
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
          </div>
        ) : isError ? (
          <div className="p-8 text-center space-y-3">
            <div className="flex items-center justify-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="w-4 h-4" />
              <span>Failed to load audit logs.</span>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <FileClock className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-800">
              No audit log entries found
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
                    <th>Timestamp</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-stone-50/70">
                      <td className="font-mono-num text-xs text-zinc-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString(undefined, {
                          timeZone: "Asia/Dhaka",
                        })}
                      </td>
                      <td className="text-xs font-medium text-zinc-800">
                        {log.actor_username
                          ? `@${log.actor_username}`
                          : log.actor_user_id
                            ? `User #${log.actor_user_id}`
                            : "System"}
                      </td>
                      <td>
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200/80 font-mono-num text-xs font-medium text-zinc-800">
                          {log.action}
                        </span>
                      </td>
                      <td className="font-mono-num text-xs text-zinc-600">
                        {log.target_type}
                        {log.target_id != null ? ` #${log.target_id}` : ""}
                      </td>
                      <td className="text-xs text-zinc-600 max-w-md truncate">
                        {log.details || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-zinc-200">
              {logs.map((log) => (
                <div key={log.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 font-mono-num text-xs font-medium text-zinc-800">
                      {log.action}
                    </span>
                    <span className="font-mono-num text-[11px] text-zinc-400">
                      {new Date(log.created_at).toLocaleString(undefined, {
                        timeZone: "Asia/Dhaka",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-700">
                    By{" "}
                    <strong>
                      {log.actor_username
                        ? `@${log.actor_username}`
                        : log.actor_user_id
                          ? `User #${log.actor_user_id}`
                          : "System"}
                    </strong>{" "}
                    on{" "}
                    <span className="font-mono-num">
                      {log.target_type}
                      {log.target_id != null ? ` #${log.target_id}` : ""}
                    </span>
                  </p>
                  {log.details && (
                    <p className="text-xs text-zinc-500">{log.details}</p>
                  )}
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="px-5 py-3.5 border-t border-zinc-100 flex items-center justify-between gap-2">
                <span className="font-mono-num text-xs text-zinc-500">
                  Page {page} of {totalPages}
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
