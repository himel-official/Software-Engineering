import { Navigate, useParams } from "react-router-dom";

// Old investigator profile URLs now open the shared social profile page.
export default function InvestigatorProfile() {
  const { id } = useParams();
  return <Navigate to={`/u/${id}`} replace />;
}
