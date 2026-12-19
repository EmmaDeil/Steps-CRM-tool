import { API_BASE_URL } from "../../services/apiConfig";

export default function AuditAvatar({ log, className = "" }) {
  return (
    <div className={`relative overflow-hidden rounded-full flex items-center justify-center bg-blue-100 text-blue-700 font-semibold shrink-0 ${className}`}>
      {log.actor?.initials || "?"}
      {log.actor?.photoCaptured && (
        <img
          src={`${API_BASE_URL}/api/audit-logs/${encodeURIComponent(log._id)}/profile-picture`}
          crossOrigin="use-credentials"
          loading="lazy"
          decoding="async"
          alt="Profile picture at the time of this event"
          className="absolute inset-0 w-full h-full object-cover"
          onError={(event) => { event.currentTarget.style.display = "none"; }}
        />
      )}
    </div>
  );
}
