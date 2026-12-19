import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  XCircle,
  FileCheck2,
  Loader2,
  AlertTriangle,
  Building2,
  Calendar,
  MapPin,
  UserCheck,
} from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { usePublicBranding } from "../../hooks/usePublicBranding";

interface OfferVerifyData {
  employeeId: string;
  employeeCode: string;
  offerStatus: "NOT_SENT" | "SENT" | "ACCEPTED" | "REJECTED";
  offerSentAt?: string;
  offerRespondedAt?: string;
  offerRejectionReason?: string;
  offer: {
    offerDate: string;
    candidateName: string;
    position: string;
    functionName: string;
    joiningDate: string;
    reportingManager: string;
    location: string;
    placeOfEmployment: string;
    probationMonths: number;
    compensation: {
      basicMonthly: number;
      basicAnnual: number;
      hraMonthly: number;
      hraAnnual: number;
      specialAllowanceMonthly: number;
      specialAllowanceAnnual: number;
      grossMonthly: number;
      grossAnnual: number;
      pfEmployeeMonthly: number;
      pfEmployeeAnnual: number;
      professionalTaxMonthly: number;
      professionalTaxAnnual: number;
      totalEmployeeContributionMonthly: number;
      totalEmployeeContributionAnnual: number;
      pfEmployerMonthly: number;
      pfEmployerAnnual: number;
      totalEmployerContributionMonthly: number;
      totalEmployerContributionAnnual: number;
      netPayableMonthly: number;
      netPayableAnnual: number;
      fixedCtcMonthly: number;
      fixedCtcAnnual: number;
      pliPayoutMode: string;
      pliAnnual: number;
      totalCtcAnnual: number;
    };
  };
}

function fmtInr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function PublicOfferPage() {
  const [searchParams] = useSearchParams();
  const branding = usePublicBranding();
  const token = searchParams.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<OfferVerifyData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError("Missing offer token. Please open the full link from your offer letter email.");
      return;
    }

    setLoading(true);
    setError(null);
    apiRequest<OfferVerifyData>(`/public/offer/verify?token=${encodeURIComponent(token)}`)
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Invalid or expired offer link.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  const handleDecision = async (decision: "ACCEPTED" | "REJECTED") => {
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        offerStatus: "ACCEPTED" | "REJECTED";
        message: string;
      }>("/public/offer/respond", {
        method: "POST",
        body: JSON.stringify({
          token,
          decision,
          reason: decision === "REJECTED" ? rejectReason.trim() || undefined : undefined,
        }),
      });

      setData((prev) => (prev ? { ...prev, offerStatus: res.offerStatus } : prev));
      setResultMessage(res.message);
      setShowRejectBox(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record your response.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="bg-[#111312] text-white rounded-t-2xl px-6 py-5 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#A3E635] text-xs font-bold uppercase tracking-wider">
              <FileCheck2 className="w-4 h-4" />
              {branding?.name || "HRMS Portal"}
            </div>
            <h1 className="text-xl font-bold mt-1">Employment Offer Portal</h1>
          </div>
          {data && (
            <span className="text-xs px-3 py-1 rounded-full bg-white/10 text-white font-semibold">
              Date: {data.offer.offerDate}
            </span>
          )}
        </div>

        <div className="bg-white border border-t-0 border-[#E6E8EC] rounded-b-2xl shadow-sm p-6 sm:p-8">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-[#68707D] gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#111312]" />
              <p className="text-sm font-medium">Loading your offer details...</p>
            </div>
          ) : error ? (
            <div className="py-12 text-center max-w-md mx-auto">
              <AlertTriangle className="w-10 h-10 text-[#D97706] mx-auto mb-3" />
              <h2 className="text-lg font-bold text-[#111312]">Offer Link Unavailable</h2>
              <p className="text-sm text-[#68707D] mt-1">{error}</p>
            </div>
          ) : data ? (
            <div className="space-y-6">
              {data.offerStatus === "ACCEPTED" && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#166534]">Offer Accepted</h3>
                    <p className="text-xs text-[#15803D] mt-0.5">
                      {resultMessage ||
                        "You have accepted this offer letter. Our HR team has been notified and will send your onboarding credentials shortly."}
                    </p>
                  </div>
                </div>
              )}

              {data.offerStatus === "REJECTED" && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#991B1B]">Offer Declined</h3>
                    <p className="text-xs text-[#B91C1C] mt-0.5">
                      {resultMessage ||
                        "Your response to decline this offer has been recorded and our HR team has been notified."}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <p className="text-sm text-[#111312]">
                  Dear <span className="font-bold">{data.offer.candidateName}</span>,
                </p>
                <p className="text-sm text-[#4B5563] mt-1.5 leading-relaxed">
                  We are pleased to offer you the position of{" "}
                  <span className="font-semibold text-[#111312]">{data.offer.position}</span> at{" "}
                  <span className="font-semibold text-[#111312]">{branding?.name || "our organization"}</span>.{" "}
                  Please review your profile placement and compensation details below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F9FAFB] border border-[#E6E8EC] rounded-xl p-4 text-xs">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#68707D]" />
                  <div>
                    <span className="text-[#68707D] block">Position &amp; Function</span>
                    <span className="font-semibold text-[#111312]">
                      {data.offer.position} ({data.offer.functionName})
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-[#68707D]" />
                  <div>
                    <span className="text-[#68707D] block">Joining Date</span>
                    <span className="font-semibold text-[#111312]">{data.offer.joiningDate}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <UserCheck className="w-4 h-4 text-[#68707D]" />
                  <div>
                    <span className="text-[#68707D] block">Reporting Manager</span>
                    <span className="font-semibold text-[#111312]">{data.offer.reportingManager}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-[#68707D]" />
                  <div>
                    <span className="text-[#68707D] block">Location</span>
                    <span className="font-semibold text-[#111312]">{data.offer.location}</span>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-[#111312] mb-2">
                  Annexure 1: Compensation &amp; Benefits
                </h2>
                <div className="overflow-x-auto border border-[#E6E8EC] rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-[#111312] text-white">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Compensation Break up</th>
                        <th className="text-right px-3 py-2 font-semibold">Monthly</th>
                        <th className="text-right px-3 py-2 font-semibold">Annual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E8EC]">
                      <tr>
                        <td className="px-3 py-2">Basic</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.basicMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.basicAnnual)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">HRA</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.hraMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.hraAnnual)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">Special Allowance</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.specialAllowanceMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.specialAllowanceAnnual)}</td>
                      </tr>
                      <tr className="bg-[#F9FAFB] font-semibold">
                        <td className="px-3 py-2">Gross</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.grossMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.grossAnnual)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">PF - Employee Contribution</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.pfEmployeeMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.pfEmployeeAnnual)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">Profession Tax</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.professionalTaxMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.professionalTaxAnnual)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">PF - Employer Contribution</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.pfEmployerMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.pfEmployerAnnual)}</td>
                      </tr>
                      <tr className="bg-[#ECFCCB] font-bold">
                        <td className="px-3 py-2">Net Payable</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.netPayableMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.netPayableAnnual)}</td>
                      </tr>
                      <tr className="font-semibold">
                        <td className="px-3 py-2">Fixed CTC</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.fixedCtcMonthly)}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.fixedCtcAnnual)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">
                          PLI ({data.offer.compensation.pliPayoutMode})
                        </td>
                        <td className="px-3 py-2 text-right">-</td>
                        <td className="px-3 py-2 text-right">{fmtInr(data.offer.compensation.pliAnnual)}</td>
                      </tr>
                      <tr className="bg-[#111312] text-white font-bold">
                        <td className="px-3 py-2.5">Total CTC</td>
                        <td className="px-3 py-2.5 text-right">-</td>
                        <td className="px-3 py-2.5 text-right">{fmtInr(data.offer.compensation.totalCtcAnnual)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {data.offerStatus === "SENT" && (
                <div className="pt-2 border-t border-[#E6E8EC] space-y-3">
                  {showRejectBox ? (
                    <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 space-y-3">
                      <label className="block text-xs font-semibold text-[#991B1B]">
                        Optional: Reason for declining the offer
                      </label>
                      <textarea
                        rows={2}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Share a brief reason (optional)..."
                        className="w-full rounded-lg border border-[#FECACA] bg-white p-2.5 text-xs focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => setShowRejectBox(false)}
                          disabled={submitting}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#4B5563] hover:bg-white"
                        >
                          Back
                        </button>
                        <button
                          onClick={() => handleDecision("REJECTED")}
                          disabled={submitting}
                          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                        >
                          {submitting ? "Submitting..." : "Confirm Decline Offer"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                      <p className="text-xs text-[#68707D]">
                        Please refer to the attached PDF in your email for full Terms of Employment.
                      </p>
                      <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                        <button
                          onClick={() => setShowRejectBox(true)}
                          disabled={submitting}
                          className="px-4 py-2.5 rounded-xl text-xs font-bold border border-[#FCA5A5] text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          Reject Offer
                        </button>
                        <button
                          onClick={() => handleDecision("ACCEPTED")}
                          disabled={submitting}
                          className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#A3E635] text-[#111312] hover:bg-[#BEF264] shadow-sm inline-flex items-center gap-1.5"
                        >
                          {submitting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Accept Offer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

