import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/app/layouts/AppShell";
import { AccessibilityProvider } from "@/app/providers/AccessibilityProvider";
import { LanguageProvider } from "@/app/providers/LanguageProvider";
import { ToastProvider } from "@/app/providers/ToastProvider";
import { CitizenCommunityPage } from "@/features/citizen/CitizenCommunityPage";
import { CitizenEmergencyPage } from "@/features/citizen/CitizenEmergencyPage";
import { CitizenMapPage } from "@/features/citizen/CitizenMapPage";
import { CitizenOverviewPage } from "@/features/citizen/CitizenOverviewPage";
import { CitizenProfilePage } from "@/features/citizen/CitizenProfilePage";
import { CitizenReportPage } from "@/features/citizen/CitizenReportPage";
import { CitizenReportsPage } from "@/features/citizen/CitizenReportsPage";
import { DepartmentDashboardPage } from "@/features/department/DepartmentDashboardPage";
import { LandingPage } from "@/features/landing/LandingPage";
import { OperatorDashboardPage } from "@/features/operator/OperatorDashboardPage";
import { OperatorEmergenciesPage } from "@/features/operator/OperatorEmergenciesPage";
import { OperatorMapPage } from "@/features/operator/OperatorMapPage";
import { WorkerTasksPage } from "@/features/worker/WorkerTasksPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <LanguageProvider>
      <AccessibilityProvider>
      <ToastProvider>
        <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/" element={<LandingPage />} />

          <Route
            path="/citizen"
            element={
              <AppShell
                area="citizen"
                title="Civic Pulse — Citizen"
                subtitle="Bhubaneswar Public Reporting Portal"
              />
            }
          >
            <Route index element={<CitizenOverviewPage />} />
            <Route path="report" element={<CitizenReportPage />} />
            <Route path="reports" element={<CitizenReportsPage />} />
            <Route path="map" element={<CitizenMapPage />} />
            <Route path="community" element={<CitizenCommunityPage />} />
            <Route path="emergency" element={<CitizenEmergencyPage />} />
            <Route path="profile" element={<CitizenProfilePage />} />
          </Route>

          <Route
            path="/operator"
            element={
              <AppShell
                area="operator"
                title="Civic Pulse — Central Command"
                subtitle="Operator Triage, Duplicate Detection & Dispatch"
              />
            }
          >
            <Route index element={<OperatorDashboardPage mode="command" />} />
            <Route path="issues" element={<OperatorDashboardPage mode="issues" />} />
            <Route path="map" element={<OperatorMapPage />} />
            <Route path="emergencies" element={<OperatorEmergenciesPage />} />
          </Route>

          <Route
            path="/department"
            element={
              <AppShell
                area="department"
                title="Civic Pulse — Department Head"
                subtitle="Assigned Queue & Field Crew Allocation"
              />
            }
          >
            <Route index element={<DepartmentDashboardPage />} />
          </Route>

          <Route
            path="/worker"
            element={
              <AppShell
                area="worker"
                title="Civic Pulse — Field Crew"
                subtitle="Mobile Task Execution & Completion Proof"
              />
            }
          >
            <Route index element={<WorkerTasksPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
      </ToastProvider>
    </AccessibilityProvider>
    </LanguageProvider>
  );
}

export default App;
