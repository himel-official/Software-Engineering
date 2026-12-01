import { Navigate } from "react-router-dom";

// The investigator form now lives in the "Police / Journalist" tab of the registration page.
export default function RegisterInvestigator() {
  return <Navigate to="/register?role=investigator" replace />;
}
