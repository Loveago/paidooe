import { Button } from "@/components/ui/button";
import { PAGE_SIZE_OPTIONS, formatPageSizeLabel } from "@/lib/pagination";

export function Pagination({
  page,
  pages,
  total,
  onPage,
  pageSize,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  onPageSizeChange,
}: {
  page: number;
  pages: number;
  total?: number;
  onPage: (page: number) => void;
  pageSize?: number;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (size: number) => void;
}) {
  if (pages <= 0 && (!total || total === 0)) return null;
  if (pages <= 1 && !onPageSizeChange && (total === undefined || total === 0)) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
      <div className="flex flex-wrap items-center gap-3 text-[#475569] dark:text-[#94A3B8]">
        <span>
          Page {page} of {Math.max(1, pages)}
          {typeof total === "number" ? ` · ${total} total` : ""}
        </span>
        {onPageSizeChange && pageSize != null && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[#475569] dark:text-[#94A3B8]">Show</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] shadow-sm transition hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:hover:bg-[#1A1F2C] dark:focus-visible:ring-[#6366F1] cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt} className="dark:bg-[#11141D]">
                  {formatPageSizeLabel(opt)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}