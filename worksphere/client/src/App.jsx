import { Navigate, Route, Routes } from "react-router-dom";
import useAuth from "./auth/useAuth.js";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AuthenticatedLayout from "./components/AuthenticatedLayout.jsx";
import { roleDashboardPath } from "./components/routeUtils.js";
import CreateUserPage from "./pages/CreateUserPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import DepartmentPage from "./pages/DepartmentPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import MyProfilePage from "./pages/MyProfilePage.jsx";
import ProjectDetailPage from "./pages/ProjectDetailPage.jsx";
import ProjectDirectoryPage from "./pages/ProjectDirectoryPage.jsx";
import TeamDetailPage from "./pages/TeamDetailPage.jsx";
import TeamDirectoryPage from "./pages/TeamDirectoryPage.jsx";
import TaskDirectoryPage from "./pages/TaskDirectoryPage.jsx";
import TaskDetailPage from "./pages/TaskDetailPage.jsx";
import UserDetailPage from "./pages/UserDetailPage.jsx";
import UserDirectoryPage from "./pages/UserDirectoryPage.jsx";
import "./App.css";

const RoleLanding = () => {
  const { user } = useAuth();
  return <Navigate to={roleDashboardPath(user.role)} replace />;
};

const App = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<AuthenticatedLayout />}>
        <Route path="/" element={<RoleLanding />} />
        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
          <Route path="/admin/dashboard" element={<DashboardPage />} />
          <Route path="/admin/users/new" element={<CreateUserPage />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["manager"]} />}>
          <Route path="/manager/dashboard" element={<DashboardPage />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["employee"]} />}>
          <Route path="/employee/dashboard" element={<DashboardPage />} />
        </Route>
        <Route path="/users" element={<UserDirectoryPage />} />
        <Route path="/users/:id" element={<UserDetailPage />} />
        <Route path="/departments" element={<DepartmentPage />} />
        <Route path="/departments/:id" element={<DepartmentPage />} />
        <Route path="/teams" element={<TeamDirectoryPage />} />
        <Route path="/teams/:id" element={<TeamDetailPage />} />
        <Route path="/projects" element={<ProjectDirectoryPage />} />
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/tasks" element={<TaskDirectoryPage />} />
        <Route element={<ProtectedRoute allowedRoles={["employee"]} />}>
          <Route path="/tasks/my" element={<TaskDirectoryPage mine />} />
        </Route>
        <Route path="/tasks/:id" element={<TaskDetailPage />} />
        <Route path="/profile" element={<MyProfilePage />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default App;
