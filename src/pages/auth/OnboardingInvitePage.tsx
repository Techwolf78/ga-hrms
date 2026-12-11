import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useAuth } from "../../lib/authContext";
import { CurrentUser } from "../../types/hrms";
import { Input } from "../../components/ui/Input";
import { GaHrmsLogo } from "../../components/ui/GaHrmsLogo";

interface VerifyInviteResponse {
  valid: boolean;
  purpose: "ONBOARDING_INVITE" | "PORTAL_ACTIVATION" | "PASSWORD_SETUP" | string;
  expiresAt: string;
  candidate: {
    employeeId: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    designation: string;
    department: string;
    joiningDate: string;
    maskedWorkEmail: string;
    onboardingCompleted: boolean;
  };
}

interface AcceptInviteResponse {
  token: string;
  redirectTo: string;
  user: CurrentUser;
}

export function OnboardingInvitePage() {
  const [searchParams] = useSearchParams();
  const token = useMemo(() => searchParams.get("token")?.trim() || "", [searchParams]);
  const navigate = useNavigate();
  const { user, isAuthenticated, logout, establishSession } = useAuth();

  const [verifying, setVerifying] = useState(true);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [inviteData, setInviteData] = useState<VerifyInviteResponse | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSwitchingSession, setIsSwitchingSession] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifying(false);
      setVerifyError("Missing invitation token. Please open the full link from your invitation email.");
      return;
    }

    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);

    apiRequest<VerifyInviteResponse>(`/auth/invite/verify?token=${encodeURIComponent(token)}`)
      .then((res) => {
        if (cancelled) return;
        setInviteData(res);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setVerifyError(err?.message || "This invitation link is invalid or has expired.");
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const hasMinLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const isPasswordValid = hasMinLen && hasLetter && hasNumber && passwordsMatch;

  const isDifferentSessionActive =
    Boolean(isAuthenticated && user && inviteData?.candidate) &&
    user?.employeeId !== inviteData?.candidate.employeeId;

  const isSameCandidateAlreadySignedIn =
    Boolean(isAuthenticated && user && inviteData?.candidate) &&
    user?.employeeId === inviteData?.candidate.employeeId &&
    inviteData?.purpose !== "PASSWORD_SETUP";

  const handleSwitchSession = async () => {
    setIsSwitchingSession(true);
    try {
      await logout();
    } finally {
      setIsSwitchingSession(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!isPasswordValid) {
      setSubmitError("Please meet all password requirements and ensure both passwords match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest<AcceptInviteResponse>("/auth/invite/accept", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });

      establishSession(res.token, res.user);
      const target =
        res.redirectTo && res.redirectTo.startsWith("/") ? res.redirectTo : "/onboarding";
      navigate(target, { replace: true });
    } catch (err: any) {
      setSubmitError(err?.message || "Could not activate your account. Please request a fresh invite.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const candidate = inviteData?.candidate;
  const isPasswordReset = inviteData?.purpose === "PASSWORD_SETUP";

  return (
    <div className="relative min-h-screen bg-[#F7F9FB] text-[#111312] flex flex-col font-sans selection:bg-[#62D84E] selection:text-[#111312] overflow-x-hidden">
      {/* Ambient Mesh Background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div
          style={{
            position: "absolute",
            top: "-120px",
            right: "-80px",
            width: "660px",
            height: "560px",
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 50% 40%, rgba(98, 216, 78, 0.22) 0%, rgba(167, 243, 208, 0.20) 45%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-140px",
            left: "-100px",
            width: "740px",
            height: "620px",
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 45% 45%, rgba(31, 132, 118, 0.22) 0%, rgba(45, 212, 191, 0.16) 45%, transparent 70%)",
            filter: "blur(85px)",
          }}
        />
      </div>

      {/* Top Pill Header */}
      <div className="sticky top-4 z-50 w-full px-4 sm:px-6 pointer-events-none flex flex-col items-center">
        <header className="pointer-events-auto relative w-full max-w-4xl rounded-full border border-white/80 bg-white/85 backdrop-blur-md shadow-[0_10px_35px_-5px_rgba(0,0,0,0.05),inset_0_1px_1px_rgba(255,255,255,0.95)] ring-1 ring-black/[0.04] overflow-hidden">
          <div className="px-5 sm:px-7 h-14 flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-2 select-none group">
              <GaHrmsLogo size="sm" variant="light" />
            </Link>

            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-white text-[#111312] border border-[#DDE3EA] hover:bg-gray-50 transition-all shadow-2xs active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#697586]" />
              <span>Sign In Instead</span>
            </Link>
          </div>
        </header>
      </div>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-lg bg-white border border-[#DDE3EA] rounded-3xl p-7 sm:p-9 shadow-[0_16px_50px_rgba(3,45,66,0.08)] space-y-6">
          {verifying ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-8 h-8 text-[#1F8476] animate-spin" />
              <p className="text-sm font-semibold text-[#111312]">
                Verifying your personal activation link...
              </p>
              <p className="text-xs text-[#697586]">
                Checking cryptographic invite signature and expiration.
              </p>
            </div>
          ) : verifyError || !inviteData || !candidate ? (
            <div className="space-y-5 text-center py-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FCE8E6] border border-[#FAD2CF] text-[#C62828] flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#111312]">
                  Activation Link Unavailable
                </h1>
                <p className="text-xs sm:text-sm text-[#4B5D6B] leading-relaxed">
                  {verifyError || "This invitation link is invalid or has expired."}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                <Link
                  to="/login"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#111312] text-white text-xs font-semibold hover:bg-black transition-colors"
                >
                  <span>Go to Sign In</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/"
                  className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-full border border-[#DDE3EA] bg-white text-[#111312] text-xs font-semibold hover:bg-gray-50 transition-colors"
                >
                  Back to Home
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5 text-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E9F5F3] border border-[#CEEAD6] text-[#1F8476] text-[11px] font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isPasswordReset
                      ? "Secure Password Setup"
                      : candidate.onboardingCompleted
                      ? "Portal Account Activation"
                      : "Candidate Pre-Boarding"}
                  </span>
                </span>
                <h1 className="text-2xl font-bold text-[#111312] tracking-tight pt-1">
                  Welcome, {candidate.firstName} {candidate.lastName}
                </h1>
                <p className="text-xs sm:text-sm text-[#4B5D6B]">
                  {isPasswordReset
                    ? "Create a new password to access your GA-HRMS account."
                    : "Create your personal password to unlock your onboarding workspace."}
                </p>
              </div>

              {/* Candidate Summary Card */}
              <div className="p-4 rounded-2xl bg-[#F7F9FB] border border-[#DDE3EA] space-y-2 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#DDE3EA]">
                  <span className="text-[#697586] flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#1F8476]" />
                    <span>{candidate.onboardingCompleted ? "Employee ID" : "Candidate ID"}</span>
                  </span>
                  <span className="font-mono font-bold text-[#111312]">{candidate.employeeCode}</span>
                </div>
                {candidate.designation && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#697586] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#697586]" />
                      <span>Role & Dept</span>
                    </span>
                    <span className="font-semibold text-[#111312] text-right">
                      {candidate.designation}
                      {candidate.department ? ` • ${candidate.department}` : ""}
                    </span>
                  </div>
                )}
                {candidate.joiningDate && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#697586] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#697586]" />
                      <span>Joining Date</span>
                    </span>
                    <span className="font-semibold text-[#111312]">{candidate.joiningDate}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#697586] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#697586]" />
                    <span>Portal Login</span>
                  </span>
                  <span className="font-mono font-medium text-[#111312]">
                    {candidate.maskedWorkEmail}
                  </span>
                </div>
              </div>

              {/* Active Session Mismatch Guard */}
              {isDifferentSessionActive ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3 text-xs">
                  <div className="flex items-start gap-2.5 text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">Different Account Currently Signed In</p>
                      <p className="text-amber-900 leading-relaxed">
                        You are currently signed in as <strong>{user?.name}</strong> ({user?.email}).
                        This personal invite belongs to{" "}
                        <strong>
                          {candidate.firstName} {candidate.lastName}
                        </strong>{" "}
                        ({candidate.employeeCode}). Sign out of the current session to activate this account.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchSession}
                    disabled={isSwitchingSession}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#111312] text-white font-semibold hover:bg-black transition-colors disabled:opacity-60"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {isSwitchingSession
                        ? "Signing out..."
                        : `Sign Out & Continue as ${candidate.firstName}`}
                    </span>
                  </button>
                </div>
              ) : isSameCandidateAlreadySignedIn ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3 text-xs text-center">
                  <p className="font-semibold text-emerald-950">
                    You are already signed in as {user?.name}.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(candidate.onboardingCompleted ? "/dashboard" : "/onboarding", {
                        replace: true,
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#111312] text-[#A3E635] font-bold hover:bg-black transition-colors"
                  >
                    <span>
                      {candidate.onboardingCompleted
                        ? "Open Employee Portal"
                        : "Continue Your Onboarding"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAcceptInvite} className="space-y-4">
                  {submitError && (
                    <div className="p-3.5 rounded-2xl bg-[#FCE8E6] border border-[#FAD2CF] flex items-start gap-2.5 text-xs text-[#C62828]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <Input
                    label="Create Personal Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) => setCapsLockOn(e.getModifierState("CapsLock"))}
                    onKeyDown={(e) => setCapsLockOn(e.getModifierState("CapsLock"))}
                    placeholder="At least 8 characters"
                    leftIcon={<Lock className="w-4 h-4 text-[#80B6A1]" />}
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        className="text-[#697586] hover:text-[#111312] focus:outline-none"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    }
                    required
                  />

                  <Input
                    label="Confirm Password"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    leftIcon={<Lock className="w-4 h-4 text-[#80B6A1]" />}
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((p) => !p)}
                        className="text-[#697586] hover:text-[#111312] focus:outline-none"
                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    }
                    required
                  />

                  {capsLockOn && (
                    <p className="text-[11px] font-medium text-amber-600 -mt-2">
                      Caps Lock is on
                    </p>
                  )}

                  {/* Password Policy Checklist */}
                  <div className="p-3 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className={`flex items-center gap-1.5 ${hasMinLen ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>8+ characters</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasLetter ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Contains a letter</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasNumber ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Contains a number</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${passwordsMatch ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Passwords match</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !isPasswordValid}
                    className="w-full h-11 rounded-full bg-[#111312] text-[#A3E635] hover:bg-black disabled:opacity-50 disabled:cursor-not-allowed font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Activating Your Account...</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {isPasswordReset
                            ? "Update Password & Sign In"
                            : candidate.onboardingCompleted
                            ? "Activate Account & Open Portal"
                            : "Activate & Start Onboarding"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-center text-[#697586]">
                    Link expires on {new Date(inviteData.expiresAt).toLocaleString()}. Single-use only.
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

