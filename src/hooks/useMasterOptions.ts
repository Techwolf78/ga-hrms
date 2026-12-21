import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/apiClient";

export interface MasterOption {
  id: string;
  category: string;
  label: string;
  value: string;
  sortOrder: number;
  isActive: boolean;
}

export async function fetchMasterOptions(category?: string): Promise<MasterOption[]> {
  const query = category ? `?category=${encodeURIComponent(category)}` : "";
  return apiRequest<MasterOption[]>(`/organization/master-options${query}`);
}

export async function createMasterOption(payload: {
  category: string;
  label: string;
  value: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<MasterOption> {
  return apiRequest<MasterOption>("/organization/master-options", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateMasterOption(
  id: string,
  payload: Partial<Pick<MasterOption, "label" | "value" | "sortOrder" | "isActive">>
): Promise<MasterOption> {
  return apiRequest<MasterOption>(`/organization/master-options/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteMasterOption(id: string): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(`/organization/master-options/${id}`, {
    method: "DELETE",
  });
}

export function useMasterOptions(category?: string) {
  const [options, setOptions] = useState<MasterOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMasterOptions(category);
      setOptions(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load master options");
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { options, loading, error, reload };
}

