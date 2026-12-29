import { useEffect, useState } from "react";
import { Mail, Unlink, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { useToast } from "../../lib/toastContext";
import {
  fetchOutlookStatus,
  openOutlookConnectPopup,
  disconnectOutlook,
  sendOutlookTestEmail,
  OutlookStatus,
} from "../../lib/outlookIntegration";

export function OutlookIntegrationCard() {
  const toast = useToast();
  const [status, setStatus] = useState<OutlookStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    const data = await fetchOutlookStatus();
    setStatus(data);
    setLoading(false);
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleConnect = () => {
    setConnecting(true);
    openOutlookConnectPopup({
      onSuccess: ({ email }) => {
        setConnecting(false);
        toast.success(`Outlook connected: ${email}`);
        loadStatus();
      },
      onError: (msg) => {
        setConnecting(false);
        toast.error(msg);
      },
    });
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectOutlook();
      toast.success("Outlook disconnected.");
      setShowDisconnectConfirm(false);
      loadStatus();
    } catch (err: any) {
      toast.error(err?.message || "Failed to disconnect Outlook.");
    } finally {
      setDisconnecting(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await sendOutlookTestEmail(testTo.trim() || undefined);
      toast.success(`Test email sent from ${res.senderEmail} to ${res.recipient}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send Outlook test email.");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Mail className="w-4 h-4 text-[#1F8476]" />
          <span>Outlook / Microsoft 365 Mailer</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        {loading ? (
          <p className="text-gray-500">Checking Outlook connection...</p>
        ) : status?.connected ? (
          <>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div className="min-w-0">
                <p className="font-semibold truncate">{status.email}</p>
                <p className="text-[11px] opacity-80">
                  All HRMS emails go through Outlook and appear in your Sent tab.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder={status.email || "recipient@company.com"}
                className="flex-1 h-8 px-2.5 text-xs bg-white border border-gray-200 rounded-lg focus:outline-none focus:border-gray-900"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={handleTest}
                disabled={testing}
                leftIcon={<Send className="w-3.5 h-3.5" />}
              >
                {testing ? "Sending..." : "Test"}
              </Button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDisconnectConfirm(true)}
              leftIcon={<Unlink className="w-3.5 h-3.5" />}
            >
              Disconnect Outlook
            </Button>
          </>
        ) : (
          <>
            {!status?.configured && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p className="text-[11px] leading-relaxed">
                  Set <code>AZURE_CLIENT_ID</code> and <code>AZURE_CLIENT_SECRET</code> in backend{" "}
                  <code>.env</code> to enable Outlook OAuth.
                </p>
              </div>
            )}
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Connect your Microsoft 365 mailbox so every onboarding, leave, and offer email appears in Outlook&apos;s Sent tab.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConnect}
              disabled={connecting || !status?.configured}
              leftIcon={<Mail className="w-3.5 h-3.5" />}
            >
              {connecting ? "Connecting..." : "Connect Outlook"}
            </Button>
          </>
        )}
      </CardContent>
      <ConfirmDialog
        isOpen={showDisconnectConfirm}
        onClose={() => setShowDisconnectConfirm(false)}
        onConfirm={handleDisconnect}
        title="Disconnect Outlook Mailbox"
        description="Disconnect Outlook sender mailbox? Emails will fall back to Resend/SMTP."
        confirmText="Disconnect"
        variant="warning"
        isLoading={disconnecting}
      />
    </Card>
  );
}

