import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Camera,
  MapPin,
  RefreshCw,
  Upload,
  CheckCircle2,
  Clock,
  Calendar,
  Laptop,
  Navigation,
  ExternalLink,
  AlertCircle,
  LogIn,
  LogOut,
  Building2,
  Home,
  Briefcase,
  Eye,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useHrms } from "../../../lib/hrmsContext";
import { useAuth } from "../../../lib/authContext";
import { useToast } from "../../../lib/toastContext";
import { AttendanceRecord, PunchLog, Shift } from "../../../types/hrms";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { Avatar } from "../../../components/ui/Avatar";
import { Modal } from "../../../components/ui/Modal";
import {
  formatDate,
  formatTime,
  getLocalDateStr,
  getLocalTimeStr,
} from "../../../lib/utils";

export interface GeoSelfieAttendanceViewProps {
  employeeId?: string;
  readOnlyLogsMode?: boolean;
  onOpenTimelineModal?: (record: AttendanceRecord) => void;
  onViewMyAttendance?: () => void;
}

interface LiveLocationState {
  status: "idle" | "locating" | "ready" | "error";
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  address?: string;
  errorMessage?: string;
}

interface GeoPunchFeedItem {
  record: AttendanceRecord;
  punch: PunchLog;
  employeeName: string;
  employeeCode: string;
  employeeAvatar?: string;
  departmentName?: string;
}

function detectDeviceSummary(): string {
  if (typeof navigator === "undefined") return "Web Browser";
  const ua = navigator.userAgent;
  let browser = "Browser";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Safari";

  let os = "Device";
  if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Mac OS")) os = "macOS";
  else if (ua.includes("Linux")) os = "Linux";

  const screenTag =
    typeof window !== "undefined"
      ? `${window.screen.width}×${window.screen.height}`
      : "";
  return screenTag ? `${browser} · ${os} (${screenTag})` : `${browser} · ${os}`;
}

function compressImageToJpeg(
  source: HTMLVideoElement | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
  maxWidth = 480
): string {
  const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1;
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.74);
}

function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function GeoSelfieAttendanceView({
  employeeId,
  readOnlyLogsMode = false,
  onOpenTimelineModal,
  onViewMyAttendance,
}: GeoSelfieAttendanceViewProps) {
  const { user } = useAuth();
  const {
    attendance,
    employees,
    departments,
    shifts,
    punchGeoSelfieAttendance,
  } = useHrms();
  const toast = useToast();

  const role = user?.role || "EMPLOYEE";
  const canViewAllEmployees =
    role === "SUPER_ADMIN" || role === "HR_ADMIN" || role === "MANAGER";

  const currentEmp = useMemo(() => {
    if (readOnlyLogsMode) return null;
    const targetId = employeeId || user?.employeeId || "";
    return (
      employees.find(
        (e) => e.id === targetId || e.employeeCode === targetId
      ) || null
    );
  }, [employees, employeeId, user?.employeeId, readOnlyLogsMode]);

  const effectiveEmpId =
    currentEmp?.id || employeeId || user?.employeeId || "EMP-SELF";
  const assignedShift: Shift | undefined = useMemo(() => {
    return shifts.find((s) => s.id === currentEmp?.shiftId) || shifts[0];
  }, [shifts, currentEmp?.shiftId]);

  const [now, setNow] = useState<Date>(() => new Date());
  const todayStr = getLocalDateStr(now);
  const liveTimeStr = getLocalTimeStr(now);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const todayRecord = useMemo(() => {
    if (readOnlyLogsMode) return undefined;
    return attendance.find(
      (a) =>
        (a.employeeId === effectiveEmpId ||
          a.employeeId === currentEmp?.employeeCode) &&
        a.date === todayStr
    );
  }, [attendance, effectiveEmpId, currentEmp?.employeeCode, todayStr, readOnlyLogsMode]);

  const hasCheckedInToday = Boolean(todayRecord?.firstIn);
  const hasCheckedOutToday = Boolean(
    todayRecord?.lastOut && todayRecord?.lastOut !== todayRecord?.firstIn
  );

  const [punchType, setPunchType] = useState<"IN" | "OUT">(() =>
    hasCheckedInToday && !hasCheckedOutToday ? "OUT" : "IN"
  );

  useEffect(() => {
    if (hasCheckedInToday && !hasCheckedOutToday) {
      setPunchType("OUT");
    } else if (!hasCheckedInToday) {
      setPunchType("IN");
    }
  }, [hasCheckedInToday, hasCheckedOutToday]);

  const [workMode, setWorkMode] = useState<"OFFICE" | "REMOTE" | "FIELD">("OFFICE");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Camera & Photo state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraState, setCameraState] = useState<
    "idle" | "starting" | "active" | "error"
  >("idle");
  const [cameraError, setCameraError] = useState<string>("");
  const [capturedPhoto, setCapturedPhoto] = useState<string>("");

  // Live Location state
  const [locationState, setLocationState] = useState<LiveLocationState>({
    status: "idle",
  });

  // History scope & proof zoom modal
  const [historyScope, setHistoryScope] = useState<"MINE" | "ALL">(
    readOnlyLogsMode ? "ALL" : "MINE"
  );
  const [selectedProof, setSelectedProof] = useState<GeoPunchFeedItem | null>(
    null
  );

  const deviceInfo = useMemo(() => detectDeviceSummary(), []);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (readOnlyLogsMode) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("error");
      setCameraError(
        "Live camera preview is not supported in this browser. Use Upload / Click Photo instead."
      );
      return;
    }

    stopCameraStream();
    setCameraState("starting");
    setCameraError("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 540 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState("active");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Camera permission denied";
      setCameraState("error");
      setCameraError(
        `Camera unavailable (${message}). You can retry or click/upload a selfie directly.`
      );
    }
  }, [readOnlyLogsMode, stopCameraStream]);

  // Attach active stream to <video> whenever mounted
  useEffect(() => {
    if (cameraState === "active" && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraState]);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!res.ok) return undefined;
      const data = (await res.json()) as {
        display_name?: string;
        address?: {
          suburb?: string;
          neighbourhood?: string;
          city?: string;
          town?: string;
          village?: string;
          state?: string;
        };
      };
      if (data.address) {
        const parts = [
          data.address.neighbourhood || data.address.suburb,
          data.address.city || data.address.town || data.address.village,
          data.address.state,
        ].filter(Boolean);
        if (parts.length > 0) return parts.join(", ");
      }
      return data.display_name;
    } catch {
      return undefined;
    }
  }, []);

  const detectLocation = useCallback(() => {
    if (readOnlyLogsMode) return;
    if (!navigator.geolocation) {
      setLocationState({
        status: "error",
        errorMessage: "Geolocation is not supported by this browser.",
      });
      return;
    }

    setLocationState({ status: "locating" });

    const onSuccess = async (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = Math.round(pos.coords.accuracy);

      setLocationState({
        status: "ready",
        latitude: lat,
        longitude: lng,
        accuracyMeters: acc,
        address: "Resolving street address...",
      });

      const resolvedAddress = await reverseGeocode(lat, lng);
      setLocationState({
        status: "ready",
        latitude: lat,
        longitude: lng,
        accuracyMeters: acc,
        address:
          resolvedAddress || `GPS Verified (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      });
    };

    const handleFailure = (err: GeolocationPositionError) => {
      // Fallback attempt with coarse accuracy (helps Windows/desktop Wi-Fi location)
      navigator.geolocation.getCurrentPosition(
        onSuccess,
        (fallbackErr) => {
          setLocationState({
            status: "error",
            errorMessage:
              fallbackErr.code === 1
                ? "Location permission denied. Please allow browser location access and click Refresh GPS."
                : fallbackErr.message ||
                  err.message ||
                  "Unable to fetch live GPS coordinates.",
          });
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
      );
    };

    navigator.geolocation.getCurrentPosition(onSuccess, handleFailure, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });
  }, [readOnlyLogsMode, reverseGeocode]);

  useEffect(() => {
    if (readOnlyLogsMode) return;
    void startCamera();
    detectLocation();
    return () => {
      stopCameraStream();
    };
  }, [readOnlyLogsMode, startCamera, detectLocation, stopCameraStream]);

  const handleCaptureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      toast.warning("Camera feed is still warming up. Please wait a second.");
      return;
    }
    const dataUrl = compressImageToJpeg(
      video,
      video.videoWidth || 640,
      video.videoHeight || 480
    );
    if (!dataUrl) {
      toast.error("Could not capture frame from camera.");
      return;
    }
    setCapturedPhoto(dataUrl);
    stopCameraStream();
    setCameraState("idle");
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = compressImageToJpeg(img, img.width, img.height);
        setCapturedPhoto(compressed);
        stopCameraStream();
        setCameraState("idle");
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleRetakePhoto = () => {
    setCapturedPhoto("");
    void startCamera();
  };

  // Preview projected attendance status if user punches right now
  const projectedStatus = useMemo(() => {
    const shiftStart = assignedShift?.startTime || "09:30";
    const grace = assignedShift?.graceMinutes ?? 15;
    const referenceIn =
      punchType === "IN" ? liveTimeStr : todayRecord?.firstIn || liveTimeStr;
    const lateDiff =
      parseTimeToMinutes(referenceIn) - parseTimeToMinutes(shiftStart);
    if (lateDiff > grace) {
      return {
        label: `Late (+${lateDiff}m)`,
        variant: "warning" as const,
      };
    }
    return {
      label: "On Time (Present)",
      variant: "success" as const,
    };
  }, [assignedShift, liveTimeStr, punchType, todayRecord?.firstIn]);

  const handleSubmitGeoPunch = () => {
    if (!capturedPhoto) {
      toast.warning("Please click or upload your selfie photo first.");
      return;
    }
    if (
      locationState.status !== "ready" ||
      locationState.latitude === undefined ||
      locationState.longitude === undefined
    ) {
      toast.warning("Please enable and capture your live GPS location first.");
      return;
    }

    setSubmitting(true);
    try {
      punchGeoSelfieAttendance({
        employeeId: effectiveEmpId,
        type: punchType,
        photoDataUrl: capturedPhoto,
        latitude: locationState.latitude,
        longitude: locationState.longitude,
        accuracyMeters: locationState.accuracyMeters,
        address: locationState.address,
        deviceInfo,
        workMode,
        remarks,
        capturedAtIso: new Date().toISOString(),
      });

      setCapturedPhoto("");
      setRemarks("");
      void startCamera();
    } finally {
      setSubmitting(false);
    }
  };

  // Collect Geo-Selfie punch feed from attendance records
  const geoPunchFeed = useMemo<GeoPunchFeedItem[]>(() => {
    const items: GeoPunchFeedItem[] = [];
    attendance.forEach((rec) => {
      const emp = employees.find(
        (e) => e.id === rec.employeeId || e.employeeCode === rec.employeeId
      );
      if (
        historyScope === "MINE" &&
        rec.employeeId !== effectiveEmpId &&
        rec.employeeId !== currentEmp?.employeeCode
      ) {
        return;
      }

      const dept = departments.find((d) => d.id === emp?.departmentId);
      rec.punches.forEach((p) => {
        if (
          p.source === "MOBILE_GPS" ||
          p.photoDataUrl ||
          p.latitude !== undefined
        ) {
          items.push({
            record: rec,
            punch: p,
            employeeName: emp
              ? `${emp.firstName} ${emp.lastName}`
              : user?.name || rec.employeeId,
            employeeCode: emp?.employeeCode || rec.employeeId,
            employeeAvatar: emp?.avatar,
            departmentName: dept?.name,
          });
        }
      });
    });

    return items.sort((a, b) => {
      const keyA = a.punch.timestampIso || `${a.record.date}T${a.punch.time}`;
      const keyB = b.punch.timestampIso || `${b.record.date}T${b.punch.time}`;
      return keyB.localeCompare(keyA);
    });
  }, [
    attendance,
    employees,
    departments,
    historyScope,
    effectiveEmpId,
    currentEmp?.employeeCode,
    user?.name,
  ]);

  const canSubmit =
    Boolean(capturedPhoto) &&
    locationState.status === "ready" &&
    !submitting;

  return (
    <div className="space-y-4">
      {/* Top Status & Live Clock Strip */}
      {!readOnlyLogsMode && (
        <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#111312] text-[#A3E635] flex items-center justify-center shrink-0 shadow-xs">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-[#111312]">
                  Live Geo-Location & Selfie Attendance
                </h2>
                <Badge variant="neutral" size="sm">
                  UI Preview Mode
                </Badge>
              </div>
              <p className="text-xs text-[#4B5D6B] mt-0.5">
                Click your live picture with verified GPS location to record today's attendance (
                {formatDate(todayStr)} · {assignedShift?.name || "General Shift"}{" "}
                {assignedShift?.startTime || "09:30"}–{assignedShift?.endTime || "18:30"}).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="px-3.5 py-2 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] flex items-center gap-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#697586] block">
                  Live Time · {formatDate(todayStr)}
                </span>
                <span className="font-mono font-bold text-sm text-[#111312] tabular-nums">
                  {now.toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: true,
                  })}
                </span>
              </div>
              <div className="h-7 w-px bg-[#DDE3EA]" />
              <div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#697586] block">
                  Today Status
                </span>
                {todayRecord ? (
                  <Badge
                    variant={
                      todayRecord.status === "PRESENT"
                        ? "success"
                        : todayRecord.status === "LATE" ||
                          todayRecord.status === "HALF_DAY"
                        ? "warning"
                        : "neutral"
                    }
                    size="sm"
                    dot
                  >
                    {todayRecord.status.replace("_", " ")}
                    {todayRecord.firstIn ? ` · In ${formatTime(todayRecord.firstIn)}` : ""}
                  </Badge>
                ) : (
                  <Badge variant="neutral" size="sm">
                    Not Marked Yet
                  </Badge>
                )}
              </div>
            </div>

            {onViewMyAttendance && (
              <Button
                variant="outline"
                size="sm"
                onClick={onViewMyAttendance}
                leftIcon={<Calendar className="w-3.5 h-3.5" />}
              >
                View Calendar
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Main Capture Grid (Hidden for Super Admin readOnlyLogsMode) */}
      {!readOnlyLogsMode && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 7 cols: Live Selfie Camera / Upload */}
          <div className="lg:col-span-7 bg-white rounded-card border border-surface-border shadow-card overflow-hidden">
            <div className="px-4 py-3 border-b border-surface-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#111312]" />
                <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  1. Live Selfie Capture
                </span>
              </div>
              {capturedPhoto ? (
                <Badge variant="success" size="sm" dot>
                  Photo Ready
                </Badge>
              ) : cameraState === "active" ? (
                <Badge variant="cyan" size="sm" dot>
                  Camera Live
                </Badge>
              ) : (
                <Badge variant="neutral" size="sm">
                  Waiting for Photo
                </Badge>
              )}
            </div>

            <div className="p-4 space-y-3">
              {/* Hidden file input for click/upload fallback */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleFileUpload}
                className="hidden"
              />

              {/* Camera Viewport / Captured Photo Frame */}
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#111312] border border-[#DDE3EA] flex items-center justify-center">
                {capturedPhoto ? (
                  <>
                    <img
                      src={capturedPhoto}
                      alt="Captured attendance selfie"
                      className="w-full h-full object-cover"
                    />
                    {/* Verification Overlay Stamp */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent p-3 text-white text-[11px] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#A3E635]" />
                          {currentEmp
                            ? `${currentEmp.firstName} ${currentEmp.lastName} (${currentEmp.employeeCode})`
                            : user?.name}
                        </span>
                        <span className="font-mono text-[#A3E635]">
                          {formatDate(todayStr)} ·{" "}
                          {now.toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })}
                        </span>
                      </div>
                      <p className="text-white/80 truncate flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#A3E635] shrink-0" />
                        {locationState.status === "ready"
                          ? `${locationState.address} (${locationState.latitude?.toFixed(4)}, ${locationState.longitude?.toFixed(4)})`
                          : "Waiting for GPS lock..."}
                      </p>
                    </div>
                  </>
                ) : cameraState === "active" || cameraState === "starting" ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover -scale-x-100"
                    />
                    {/* Live HUD Overlay */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-white text-[11px] font-medium">
                      <span className="w-2 h-2 rounded-full bg-[#A3E635] animate-pulse" />
                      <span>LIVE SELFIE</span>
                    </div>
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-white font-mono text-[11px]">
                      {now.toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: true,
                      })}
                    </div>
                    {cameraState === "starting" && (
                      <div className="absolute inset-0 bg-[#111312]/80 flex flex-col items-center justify-center text-white text-xs gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-[#A3E635]" />
                        <span>Starting camera...</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="p-6 text-center max-w-sm space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-white/10 text-[#A3E635] flex items-center justify-center mx-auto">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-white">
                        {cameraError
                          ? "Camera Access Needed"
                          : "Camera Standby"}
                      </p>
                      <p className="text-[11px] text-white/70 leading-relaxed">
                        {cameraError ||
                          "Start your live camera to click a selfie, or upload/capture an image directly."}
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void startCamera()}
                        leftIcon={<Camera className="w-3.5 h-3.5" />}
                      >
                        Start Camera
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="bg-white/10 text-white border-white/20 hover:bg-white/20"
                        onClick={() => fileInputRef.current?.click()}
                        leftIcon={<Upload className="w-3.5 h-3.5" />}
                      >
                        Upload Photo
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Camera Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {capturedPhoto ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleRetakePhoto}
                      leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                    >
                      Retake with Camera
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      leftIcon={<Upload className="w-3.5 h-3.5" />}
                    >
                      Choose Another Image
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={cameraState !== "active"}
                      onClick={handleCaptureFromCamera}
                      leftIcon={<Camera className="w-4 h-4 text-[#A3E635]" />}
                    >
                      Click Selfie Photo
                    </Button>
                    <Button
                      variant="outline"
                      size="md"
                      onClick={() => fileInputRef.current?.click()}
                      leftIcon={<Upload className="w-3.5 h-3.5" />}
                    >
                      Upload / Mobile Camera
                    </Button>
                  </div>
                )}

                <span className="text-[11px] text-text-muted">
                  Auto-stamped with date, time &amp; GPS
                </span>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Live GPS Location + Punch Metadata & Submit */}
          <div className="lg:col-span-5 space-y-4">
            {/* Live Location Card */}
            <div className="bg-white rounded-card border border-surface-border shadow-card overflow-hidden">
              <div className="px-4 py-3 border-b border-surface-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#111312]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                    2. Live GPS Location
                  </span>
                </div>
                <button
                  type="button"
                  onClick={detectLocation}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F8476] hover:underline"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${
                      locationState.status === "locating" ? "animate-spin" : ""
                    }`}
                  />
                  Refresh GPS
                </button>
              </div>

              <div className="p-4 space-y-3 text-xs">
                {locationState.status === "locating" && (
                  <div className="p-3 rounded-xl bg-surface-subtle border border-surface-border flex items-center gap-2.5 text-text-secondary">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#1F8476] shrink-0" />
                    <span>Fetching high-accuracy GPS coordinates...</span>
                  </div>
                )}

                {locationState.status === "error" && (
                  <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
                    <div className="flex items-start gap-2 text-rose-800">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p className="text-xs leading-relaxed">
                        {locationState.errorMessage}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={detectLocation}
                      leftIcon={<Navigation className="w-3.5 h-3.5" />}
                    >
                      Retry Live Location
                    </Button>
                  </div>
                )}

                {locationState.status === "ready" &&
                  locationState.latitude !== undefined &&
                  locationState.longitude !== undefined && (
                    <div className="space-y-2.5">
                      <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Live Coordinates Locked
                          </span>
                          {locationState.accuracyMeters !== undefined && (
                            <Badge variant="success" size="sm">
                              ±{locationState.accuracyMeters}m accuracy
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs font-medium text-[#111312]">
                          {locationState.address}
                        </p>
                        <div className="flex items-center justify-between text-[11px] font-mono text-text-secondary pt-0.5">
                          <span>
                            {locationState.latitude.toFixed(6)},{" "}
                            {locationState.longitude.toFixed(6)}
                          </span>
                          <a
                            href={`https://maps.google.com/?q=${locationState.latitude},${locationState.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-sans font-semibold text-[#1F8476] hover:underline"
                          >
                            Google Maps
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      {/* Lightweight OpenStreetMap Embed Preview */}
                      <div className="rounded-xl overflow-hidden border border-surface-border h-32 bg-surface-subtle">
                        <iframe
                          title="Live Location Map Preview"
                          className="w-full h-full border-0"
                          loading="lazy"
                          src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                            locationState.longitude - 0.004
                          }%2C${locationState.latitude - 0.003}%2C${
                            locationState.longitude + 0.004
                          }%2C${locationState.latitude + 0.003}&layer=mapnik&marker=${
                            locationState.latitude
                          }%2C${locationState.longitude}`}
                        />
                      </div>
                    </div>
                  )}
              </div>
            </div>

            {/* Attendance Record Details & Submit */}
            <div className="bg-white rounded-card border border-surface-border shadow-card overflow-hidden">
              <div className="px-4 py-3 border-b border-surface-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#111312]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                    3. Attendance Details &amp; Submit
                  </span>
                </div>
                <Badge variant={projectedStatus.variant} size="sm">
                  {projectedStatus.label}
                </Badge>
              </div>

              <div className="p-4 space-y-3.5 text-xs">
                {/* Punch Type IN / OUT */}
                <div>
                  <label className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider block mb-1.5">
                    Punch Action
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPunchType("IN")}
                      className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        punchType === "IN"
                          ? "bg-[#111312] text-white border-[#111312] shadow-xs"
                          : "bg-surface-subtle text-text-secondary border-surface-border hover:text-text-primary"
                      }`}
                    >
                      <LogIn
                        className={`w-3.5 h-3.5 ${
                          punchType === "IN" ? "text-[#A3E635]" : ""
                        }`}
                      />
                      <span>Punch IN</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPunchType("OUT")}
                      className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        punchType === "OUT"
                          ? "bg-[#111312] text-white border-[#111312] shadow-xs"
                          : "bg-surface-subtle text-text-secondary border-surface-border hover:text-text-primary"
                      }`}
                    >
                      <LogOut
                        className={`w-3.5 h-3.5 ${
                          punchType === "OUT" ? "text-[#A3E635]" : ""
                        }`}
                      />
                      <span>Punch OUT</span>
                    </button>
                  </div>
                </div>

                {/* Work Mode */}
                <div>
                  <label className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider block mb-1.5">
                    Work Mode
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "OFFICE" as const, label: "Office", icon: Building2 },
                      { id: "REMOTE" as const, label: "Remote", icon: Home },
                      { id: "FIELD" as const, label: "Field Visit", icon: Briefcase },
                    ].map((mode) => {
                      const Icon = mode.icon;
                      const active = workMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setWorkMode(mode.id)}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-all ${
                            active
                              ? "bg-[#F0FDF4] text-[#111312] border-[#62D84E]"
                              : "bg-white text-text-secondary border-surface-border hover:bg-surface-subtle"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto-captured metadata summary */}
                <div className="p-2.5 rounded-xl bg-surface-subtle/80 border border-surface-border space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" /> Date &amp; Time
                    </span>
                    <span className="font-mono font-semibold text-text-primary">
                      {formatDate(todayStr)} · {formatTime(liveTimeStr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text-secondary flex items-center gap-1.5 shrink-0">
                      <Laptop className="w-3.5 h-3.5" /> Device
                    </span>
                    <span className="font-medium text-text-primary truncate">
                      {deviceInfo}
                    </span>
                  </div>
                </div>

                {/* Remarks */}
                <div>
                  <label className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider block mb-1">
                    Note / Visit Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g. Pune HQ desk check-in or client visit"
                    className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312] placeholder:text-[#8A94A6] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/25 focus:border-[#1F8476]"
                  />
                </div>

                {/* Submit Button */}
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full font-bold"
                  disabled={!canSubmit}
                  isLoading={submitting}
                  onClick={handleSubmitGeoPunch}
                  leftIcon={<CheckCircle2 className="w-4 h-4" />}
                >
                  {punchType === "IN"
                    ? "Mark Punch IN & Record Attendance"
                    : "Mark Punch OUT & Update Hours"}
                </Button>

                {!canSubmit && (
                  <p className="text-[11px] text-center text-text-muted">
                    {!capturedPhoto
                      ? "Click or upload your selfie photo to enable submission."
                      : locationState.status !== "ready"
                      ? "Waiting for live GPS coordinates to enable submission."
                      : ""}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recorded Geo-Selfie Punches Feed */}
      <div className="bg-white rounded-card border border-surface-border shadow-card overflow-hidden">
        <div className="px-4 py-3 border-b border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Recorded Geo-Selfie Attendance Logs ({geoPunchFeed.length})
            </span>
            <p className="text-[11px] text-text-muted mt-0.5">
              Verified check-ins &amp; check-outs with captured photo, timestamp, GPS coordinates, and device metadata.
            </p>
          </div>

          {canViewAllEmployees && !readOnlyLogsMode && (
            <div className="flex items-center gap-1 bg-surface-subtle p-0.5 rounded-lg border border-surface-border text-xs self-start">
              <button
                type="button"
                onClick={() => setHistoryScope("MINE")}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                  historyScope === "MINE"
                    ? "bg-white shadow-xs text-[#111312]"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                My Logs
              </button>
              <button
                type="button"
                onClick={() => setHistoryScope("ALL")}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                  historyScope === "ALL"
                    ? "bg-white shadow-xs text-[#111312]"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                All Employees
              </button>
            </div>
          )}
        </div>

        {geoPunchFeed.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-text-muted space-y-1.5">
            <Camera className="w-7 h-7 mx-auto opacity-40" />
            <p className="font-semibold text-text-primary">
              No geo-selfie attendance records yet
            </p>
            <p>
              {readOnlyLogsMode
                ? "Employees' photo and GPS-verified punches will appear here once recorded."
                : "Capture your selfie and live location above to mark today's attendance."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-surface-border">
            {geoPunchFeed.map((item) => {
              const { record, punch } = item;
              return (
                <div
                  key={punch.id}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Selfie Thumbnail */}
                    {punch.photoDataUrl ? (
                      <button
                        type="button"
                        onClick={() => setSelectedProof(item)}
                        className="w-16 h-16 rounded-xl overflow-hidden border border-[#DDE3EA] shrink-0 relative group"
                        title="Click to inspect selfie & GPS proof"
                      >
                        <img
                          src={punch.photoDataUrl}
                          alt={`${item.employeeName} punch selfie`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                          <Eye className="w-4 h-4 text-white opacity-0 group-hover:opacity-100" />
                        </span>
                      </button>
                    ) : (
                      <Avatar
                        src={item.employeeAvatar}
                        name={item.employeeName}
                        size="md"
                      />
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#111312]">
                          {item.employeeName}
                        </span>
                        <span className="text-[11px] font-mono text-text-muted">
                          {item.employeeCode}
                        </span>
                        <Badge
                          variant={punch.type === "IN" ? "success" : "neutral"}
                          size="sm"
                        >
                          Punch {punch.type}
                        </Badge>
                        <Badge
                          variant={
                            record.status === "PRESENT"
                              ? "success"
                              : record.status === "LATE" ||
                                record.status === "HALF_DAY"
                              ? "warning"
                              : "neutral"
                          }
                          size="sm"
                        >
                          {record.status.replace("_", " ")}
                        </Badge>
                        {punch.workMode && (
                          <Badge variant="cyan" size="sm">
                            {punch.workMode}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-text-secondary flex-wrap">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#111312]">
                          <Clock className="w-3 h-3 text-[#1F8476]" />
                          {formatDate(punch.date || record.date)} ·{" "}
                          {punch.timestampIso
                            ? new Date(punch.timestampIso).toLocaleTimeString(
                                "en-IN",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                  hour12: true,
                                }
                              )
                            : formatTime(punch.time)}
                        </span>
                        {punch.deviceInfo && (
                          <span className="inline-flex items-center gap-1 text-text-muted">
                            <Laptop className="w-3 h-3" />
                            {punch.deviceInfo}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-text-secondary flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="break-words">
                          {punch.address || punch.location || "GPS Recorded"}
                          {punch.latitude !== undefined &&
                            punch.longitude !== undefined && (
                              <span className="font-mono text-text-muted ml-1.5">
                                ({punch.latitude.toFixed(5)},{" "}
                                {punch.longitude.toFixed(5)}
                                {punch.accuracyMeters !== undefined
                                  ? ` · ±${punch.accuracyMeters}m`
                                  : ""}
                                )
                              </span>
                            )}
                        </span>
                      </p>

                      {punch.remarks && (
                        <p className="text-[11px] text-text-muted italic">
                          Note: "{punch.remarks}"
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {punch.latitude !== undefined &&
                      punch.longitude !== undefined && (
                        <a
                          href={`https://maps.google.com/?q=${punch.latitude},${punch.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-surface-border text-[11px] font-semibold text-[#1F8476] hover:bg-surface-subtle transition-colors"
                        >
                          <MapPin className="w-3 h-3" />
                          Map
                        </a>
                      )}

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedProof(item)}
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                    >
                      Proof
                    </Button>

                    {onOpenTimelineModal && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onOpenTimelineModal(record)}
                      >
                        Day Log
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Geo-Selfie Proof Modal */}
      <Modal
        isOpen={!!selectedProof}
        onClose={() => setSelectedProof(null)}
        title="Geo-Selfie Attendance Proof"
        description={
          selectedProof
            ? `${selectedProof.employeeName} (${selectedProof.employeeCode}) · ${formatDate(
                selectedProof.punch.date || selectedProof.record.date
              )}`
            : ""
        }
      >
        {selectedProof && (
          <div className="space-y-3 text-xs">
            {selectedProof.punch.photoDataUrl && (
              <div className="rounded-xl overflow-hidden border border-surface-border bg-[#111312] max-h-80 flex items-center justify-center">
                <img
                  src={selectedProof.punch.photoDataUrl}
                  alt="Attendance proof selfie"
                  className="w-full max-h-80 object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-surface-subtle border border-surface-border">
              <div>
                <span className="text-[10px] uppercase text-text-muted block">
                  Punch Type &amp; Day Status
                </span>
                <div className="flex items-center gap-1.5 mt-1">
                  <Badge
                    variant={
                      selectedProof.punch.type === "IN" ? "success" : "neutral"
                    }
                    size="sm"
                  >
                    Punch {selectedProof.punch.type}
                  </Badge>
                  <Badge
                    variant={
                      selectedProof.record.status === "PRESENT"
                        ? "success"
                        : "warning"
                    }
                    size="sm"
                  >
                    {selectedProof.record.status.replace("_", " ")}
                  </Badge>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase text-text-muted block">
                  Exact Timestamp
                </span>
                <span className="font-mono font-bold text-[#111312] mt-1 block">
                  {selectedProof.punch.timestampIso
                    ? new Date(selectedProof.punch.timestampIso).toLocaleString(
                        "en-IN"
                      )
                    : `${formatDate(selectedProof.record.date)} ${formatTime(
                        selectedProof.punch.time
                      )}`}
                </span>
              </div>

              <div className="col-span-2">
                <span className="text-[10px] uppercase text-text-muted block">
                  Recorded Live Location
                </span>
                <p className="font-medium text-[#111312] mt-0.5">
                  {selectedProof.punch.address || selectedProof.punch.location}
                </p>
                {selectedProof.punch.latitude !== undefined &&
                  selectedProof.punch.longitude !== undefined && (
                    <div className="flex items-center justify-between mt-1 font-mono text-[11px] text-text-secondary">
                      <span>
                        Lat {selectedProof.punch.latitude.toFixed(6)}, Lng{" "}
                        {selectedProof.punch.longitude.toFixed(6)}
                        {selectedProof.punch.accuracyMeters !== undefined
                          ? ` (±${selectedProof.punch.accuracyMeters}m)`
                          : ""}
                      </span>
                      <a
                        href={`https://maps.google.com/?q=${selectedProof.punch.latitude},${selectedProof.punch.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-sans font-semibold text-[#1F8476] hover:underline inline-flex items-center gap-1"
                      >
                        Open Maps <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
              </div>

              <div>
                <span className="text-[10px] uppercase text-text-muted block">
                  Work Mode
                </span>
                <span className="font-semibold text-[#111312] mt-0.5 block">
                  {selectedProof.punch.workMode || "OFFICE"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase text-text-muted block">
                  Device / Browser
                </span>
                <span className="font-medium text-[#111312] mt-0.5 block">
                  {selectedProof.punch.deviceInfo || "Web Browser"}
                </span>
              </div>

              {selectedProof.punch.remarks && (
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-text-muted block">
                    Remarks
                  </span>
                  <span className="text-text-primary mt-0.5 block">
                    {selectedProof.punch.remarks}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
