import type { LocalState } from "../shared/contracts";
import type { CookieState, LocalReport } from "../shared/protocol-v3.generated";

export function localCookieState(state: LocalState): CookieState {
  if (state.manualOverride) return "manual";
  if (state.localWriteState === "foreign_session") return "foreign";
  if (state.localError === "LOCAL_PERMISSION_DENIED") return "permission_denied";
  if (state.localWriteState === "error") return "write_failed";
  if (state.localWriteState === "writing") return "applying";
  if (state.receipt?.result === "foreign") return "foreign";
  if (state.receipt?.result === "applied" && state.localWriteState === "ready") return "applied";
  return "unknown";
}

export function localReport(state: LocalState): LocalReport {
  return {
    enabledIntent: state.enabledIntent,
    mode: state.manualOverride ? "manual" : "automatic",
    cookieState: localCookieState(state),
    receipt: state.receipt,
    schoolAccess: state.schoolAccess,
  };
}
