import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Lock,
  Mail,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { useAuth, DEMO_USERS, DEMO_PERSONAS } from "../../lib/authContext";
import { UserRole } from "../../types/hrms";
import { Input } from "../../components/ui/Input";
import { GaHrmsLogo } from "../../components/ui/GaHrmsLogo";

const REMEMBER_EMAIL_KEY = "ga_hrms_remember_email";

export function LoginPage() {
  const [email, setEmail] = useState<string>(() => {
    try {
      const remembered = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (remembered && !remembered.endsWith("@ga-hrms.io")) return remembered;
      return import.meta.env.DEV ? "hrmsadmin@gryphonacademy.co.in" : "";
    } catch {
      return import.meta.env.DEV ? "hrmsadmin@gryphonacademy.co.in" : "";
    }
  });
  const [password, setPassword] = useState(import.meta.env.DEV ? "Password@123" : "");
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string>("SUPER_ADMIN");
  const [rememberMe, setRememberMe] = useState(true);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const { loginWithEmailPassword, isLoading, error, clearError } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawRedirect = searchParams.get("redirect") || "";
  const safeRedirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") && !rawRedirect.startsWith("/login")
      ? rawRedirect
      : "/dashboard";

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    clearError();
    setResetMessage(null);
    try {
      if (rememberMe && email.trim()) {
        localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
      } else {
        localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
      await loginWithEmailPassword(email.trim(), password);
      navigate(safeRedirect, { replace: true });
    } catch {
      // Error handled by AuthContext
    }
  };

  const handleSelectPersona = (personaKey: string) => {
    setSelectedRole(personaKey);
    clearError();
    setResetMessage(null);

    let targetEmail = "hrmsadmin@gryphonacademy.co.in";
    if (personaKey === "NEW_HIRE") {
      targetEmail = DEMO_PERSONAS.NEW_HIRE.email;
    } else if (DEMO_USERS[personaKey as UserRole]) {
      targetEmail = DEMO_USERS[personaKey as UserRole].email;
    }
    setEmail(targetEmail);
    setPassword("Password@123");
  };

  const handleForgotPassword = () => {
    clearError();
    if (!email.trim()) {
      setResetMessage("Enter your work email address above, then click Forgot password.");
      return;
    }
    setResetMessage(
      `Password reset requests are handled by HR Admin. Contact HR to reset ${email.trim()}.`
    );
  };

  return (
    <div className="relative min-h-screen bg-[#F7F9FB] text-[#111312] flex flex-col font-sans selection:bg-[#62D84E] selection:text-[#111312] overflow-x-hidden">
      {/* Ambient Mesh Background */}
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden z-0"
        aria-hidden="true"
      >
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "900px",
            height: "700px",
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 50% 50%, rgba(233, 245, 243, 0.95) 0%, rgba(204, 251, 241, 0.35) 45%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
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
        <div
          className="absolute inset-0 opacity-[0.025] pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(#111312 1px, transparent 1px), linear-gradient(to right, #111312 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse at 50% 50%, black 40%, transparent 80%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at 50% 50%, black 40%, transparent 80%)",
          }}
        />
      </div>

      {/* Top Detached Glass Pill Header */}
      <div className="sticky top-4 z-50 w-full px-4 sm:px-6 pointer-events-none flex flex-col items-center">
        <header className="pointer-events-auto relative w-full max-w-4xl rounded-full border border-white/80 bg-white/85 backdrop-blur-md shadow-[0_10px_35px_-5px_rgba(0,0,0,0.05),inset_0_1px_1px_rgba(255,255,255,0.95)] ring-1 ring-black/[0.04] overflow-hidden">
          <div className="px-5 sm:px-7 h-14 flex items-center justify-between gap-4">
            <Link
              to="/"
              className="flex items-center gap-2 select-none group"
              id="login-brand-logo"
            >
              <GaHrmsLogo size="sm" variant="light" />
            </Link>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-white text-[#111312] border border-[#DDE3EA] hover:bg-gray-50 transition-all shadow-2xs active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#697586]" />
              <span>Back to Home</span>
            </Link>
          </div>
        </header>
      </div>

      {/* Main Centered Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md bg-white border border-[#DDE3EA] rounded-3xl p-7 sm:p-9 shadow-[0_16px_50px_rgba(3,45,66,0.08)] space-y-6">
          <div className="space-y-1 text-center">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#111312] tracking-tight">
              Sign In
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5D6B]">
              Enter your corporate credentials to access FLOU.
            </p>
          </div>

            {/* Error Alert */}
            {error && (
              <div className="p-3.5 rounded-2xl bg-[#FCE8E6] border border-[#FAD2CF] flex items-start gap-2.5 text-xs text-[#C62828]">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#C62828] mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">Authentication Failed</p>
                  <p className="mt-0.5">{error}</p>
                </div>
              </div>
            )}

            {/* Reset / Info Message */}
            {resetMessage && (
              <div className="p-3.5 rounded-2xl bg-[#E6F4EA] border border-[#CEEAD6] flex items-start gap-2.5 text-xs text-[#188038]">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#188038] mt-0.5" />
                <div className="flex-1 font-medium">{resetMessage}</div>
              </div>
            )}

            {/* Quick Demo Account Switcher (dev-only) */}
            {import.meta.env.DEV && (
              <div className="p-3.5 rounded-2xl bg-[#F7F9FB] border border-[#DDE3EA] space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#697586]">
                  <span className="font-bold uppercase tracking-wider">
                    Quick Demo Account
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#DDE3EA] text-[#1F8476] font-semibold">
                    pw: Password@123
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: "SUPER_ADMIN", label: "Admin" },
                    { key: "HR_ADMIN", label: "HR Ops" },
                    { key: "MANAGER", label: "Manager" },
                    { key: "EMPLOYEE", label: "Employee" },
                    { key: "NEW_HIRE", label: "New Hire" },
                  ].map((p) => {
                    const isSelected = selectedRole === p.key;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => handleSelectPersona(p.key)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                          isSelected
                            ? "bg-[#111312] text-white shadow-xs"
                            : "bg-white text-[#4B5D6B] border border-[#DDE3EA] hover:border-[#111312]/40 hover:text-[#111312]"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sign In Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="Work Email Address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gryphonacademy.co.in"
                leftIcon={<Mail className="w-4 h-4 text-[#80B6A1]" />}
                required
              />

              <Input
                label="Password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={(e) => setCapsLockOn(e.getModifierState("CapsLock"))}
                onKeyDown={(e) => setCapsLockOn(e.getModifierState("CapsLock"))}
                placeholder="••••••••••••"
                leftIcon={<Lock className="w-4 h-4 text-[#80B6A1]" />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-[#697586] hover:text-[#111312] focus:outline-none"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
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

              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer text-[#697586] select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#DDE3EA] text-[#111312] focus:ring-[#111312]/20 w-4 h-4 accent-[#111312]"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[#111312] hover:text-[#166C61] font-semibold hover:underline"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-3 px-5 rounded-full bg-[#62D84E] text-[#111312] hover:bg-[#50C838] font-bold text-sm shadow-[0_4px_16px_rgba(98,216,78,0.32)] transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#111312]" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In to Workplace</span>
                    <ArrowRight className="w-4 h-4 text-[#111312]" />
                  </>
                )}
              </button>
            </form>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#DDE3EA] bg-[#F7F9FB] py-5 text-[11px] text-[#697586]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GaHrmsLogo size="xs" variant="light" />
            <span>© {new Date().getFullYear()} FLOU. All rights reserved.</span>
          </div>
          <div>
            <span>Baner, Pune 411045</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
