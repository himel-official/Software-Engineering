import { useNavigate } from "react-router-dom";
import ReportForm from "../components/ReportForm";
import { api } from "../api";

export default function ReportCrime() {
  const navigate = useNavigate();
  return (
    <div className="page wide report-page">
      <div className="page-head">
        <h1>Report a crime</h1>
        <p>Post anonymously or show your profile — you choose. Only a few details are needed, and the more precise they are the more useful the report is to investigators.</p>
      </div>
      <ReportForm
        submitLabel="Submit report"
        showAfter
        onCancel={() => navigate("/")}
        onSubmit={async (values) => {
          await api("/reports", { method: "POST", body: values });
          navigate("/my-reports");
        }}
      />
    </div>
  );
}
