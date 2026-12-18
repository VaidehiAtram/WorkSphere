import { Navigate, Route, Routes } from "react-router-dom";
import useAuth from "./auth/useAuth.js";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { roleDashboardPath } from "./components/routeUtils.js";
import CreateUserPage from "./pages/CreateUserPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import "./App.css";

const RoleLanding = () => {
  const { user } = useAuth();
  return <Navigate to={roleDashboardPath(user.role)} replace />;
};

const App = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/" element={<RoleLanding />} />
    </Route>
    <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
      <Route path="/admin/dashboard" element={<DashboardPage />} />
    </Route>
    <Route element={<ProtectedRoute allowedRoles={["manager"]} />}>
      <Route path="/manager/dashboard" element={<DashboardPage />} />
    </Route>
    <Route element={<ProtectedRoute allowedRoles={["employee"]} />}>
      <Route path="/employee/dashboard" element={<DashboardPage />} />
    </Route>
    <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
      <Route path="/admin/users/new" element={<CreateUserPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default App;
