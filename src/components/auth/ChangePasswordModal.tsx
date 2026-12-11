import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Lock, X } from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useAuth } from "../../lib/authContext";
import { useToast } from "../../lib/toastContext";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ isOpen, onClose }: ChangePasswordModalProps) {
  const { user, establishSession } = useAuth();
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const hasMinLen = newPassword.length >= 8;
  const hasLetter = /[A-Za-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPassword;
  const isValid = Boolean(currentPassword) && hasMinLen && hasLetter && hasNumber && matches;

  const handleClose = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValid) {
      setError("Please satisfy all password rules and confirm your new password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest<{ updated: boolean; token?: string }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (res?.token && user) {
        establishSession(res.token, user);
      }

      toast.success("Your password has been updated and other sessions were signed out.");
      handleClose();
    } catch (err: any) {
      setError(err?.message || "Failed to update password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={handleClose} />
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-[#DDE3EA] shadow-2xl overflow-hidden animate-scale-in">
        <div className="px-5 py-4 border-b border-[#DDE3EA] bg-[#F7F9FB] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#E9F5F3] border border-[#CEEAD6] text-[#1F8476] flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#111312]">Change Password</h3>
              <p className="text-[11px] text-[#697586]">
                Updating your password revokes all other active sessions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[#697586] hover:text-[#111312] hover:bg-gray-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FCE8E6] border border-[#FAD2CF] flex items-start gap-2 text-xs text-[#C62828]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <Input
            label="Current Password"
            type={showCurrent ? "text" : "password"}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4 text-[#80B6A1]" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowCurrent((p) => !p)}
                className="text-[#697586] hover:text-[#111312]"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
            required
          />

          <Input
            label="New Password"
            type={showNew ? "text" : "password"}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 8 characters"
            leftIcon={<Lock className="w-4 h-4 text-[#80B6A1]" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowNew((p) => !p)}
                className="text-[#697586] hover:text-[#111312]"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
            required
          />

          <Input
            label="Confirm New Password"
            type={showNew ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            leftIcon={<Lock className="w-4 h-4 text-[#80B6A1]" />}
            required
          />

          <div className="p-3 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] grid grid-cols-2 gap-1.5 text-[11px]">
            <span className={`flex items-center gap-1.5 ${hasMinLen ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> 8+ characters
            </span>
            <span className={`flex items-center gap-1.5 ${hasLetter ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Contains a letter
            </span>
            <span className={`flex items-center gap-1.5 ${hasNumber ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Contains a number
            </span>
            <span className={`flex items-center gap-1.5 ${matches ? "text-[#188038] font-semibold" : "text-[#697586]"}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Passwords match
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!isValid || isSubmitting}>
              {isSubmitting ? "Updating..." : "Update Password"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

