import { apiRequest } from "./apiClient";

export interface OutlookStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
  displayName: string | null;
  connectedAt: string | null;
  updatedAt: string | null;
  redirectUri: string;
}

export async function fetchOutlookStatus(): Promise<OutlookStatus | null> {
  try {
    return await apiRequest<OutlookStatus>("/integrations/outlook/status");
  } catch {
    return null;
  }
}

export async function openOutlookConnectPopup(callbacks: {
  onSuccess: (info: { email: string; displayName: string }) => void;
  onError: (message: string) => void;
}): Promise<void> {
  try {
    const res = await apiRequest<{ url: string }>("/integrations/outlook/auth-url");
    if (!res?.url) {
      callbacks.onError("Could not generate Microsoft login URL.");
      return;
    }

    const width = 540;
    const height = 660;
    const left = Math.max(0, window.screenX + (window.outerWidth - width) / 2);
    const top = Math.max(0, window.screenY + (window.outerHeight - height) / 2);
    const popup = window.open(
      res.url,
      "ga_hrms_outlook_oauth",
      `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no`
    );

    if (!popup) {
      callbacks.onError("Popup was blocked by your browser. Please allow popups for this site.");
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        email?: string;
        displayName?: string;
        message?: string;
      };
      if (!data || (data.type !== "OUTLOOK_CONNECTED" && data.type !== "OUTLOOK_ERROR")) return;

      window.removeEventListener("message", handleMessage);
      clearInterval(closeWatcher);
      if (data.type === "OUTLOOK_CONNECTED") {
        callbacks.onSuccess({ email: data.email || "", displayName: data.displayName || "" });
      } else {
        callbacks.onError(data.message || "Outlook authentication failed.");
      }
    };

    window.addEventListener("message", handleMessage);

    // Fallback cleanup if user manually closes the popup without completing login
    const closeWatcher = setInterval(() => {
      if (popup.closed) {
        clearInterval(closeWatcher);
        window.removeEventListener("message", handleMessage);
      }
    }, 800);
  } catch (err: any) {
    callbacks.onError(err?.message || "Failed to start Outlook authentication.");
  }
}

export async function disconnectOutlook(): Promise<void> {
  await apiRequest("/integrations/outlook/disconnect", { method: "POST" });
}

export async function sendOutlookTestEmail(to?: string): Promise<{
  sent: boolean;
  senderEmail: string;
  recipient: string;
}> {
  return apiRequest("/integrations/outlook/test", {
    method: "POST",
    body: JSON.stringify(to ? { to } : {}),
  });
}

