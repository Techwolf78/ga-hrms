import React from "react";

export function PageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3.5 w-40 rounded-full bg-[#E6E8EC]" />
          <div className="h-7 w-56 rounded-xl bg-[#E6E8EC]" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-32 rounded-full bg-[#E6E8EC]" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl bg-white/95 border border-[#E6E8EC] p-5 flex flex-col justify-between"
          >
            <div className="h-3 w-24 rounded-full bg-[#E6E8EC]" />
            <div className="h-7 w-16 rounded-lg bg-[#E6E8EC]" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white/95 border border-[#E6E8EC] p-5 space-y-3">
        <div className="h-9 w-full rounded-xl bg-[#F1F5F9]" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-12 w-full rounded-xl bg-[#F8FAFC]" />
        ))}
      </div>
    </div>
  );
}

