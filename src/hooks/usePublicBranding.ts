import { useEffect, useState } from "react";
import { apiRequest } from "../lib/apiClient";

export interface PublicBranding {
  name: string;
  legalName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  headquarters: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

let cachedBranding: PublicBranding | null = null;

export function usePublicBranding() {
  const [branding, setBranding] = useState<PublicBranding | null>(cachedBranding);

  useEffect(() => {
    if (cachedBranding) return;
    let cancelled = false;
    apiRequest<PublicBranding>("/public/branding")
      .then((data) => {
        if (!cancelled && data) {
          cachedBranding = data;
          setBranding(data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return branding;
}

