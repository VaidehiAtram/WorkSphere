import { Navigate, Outlet, useLocation } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { roleDashboardPath } from "./routeUtils.js";

const ProtectedRoute = ({ allowedRoles }) => {
  const { user, status, sessionError, refreshUser } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <main className="screen-state" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p>Restoring your secure session…</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="screen-state">
        <p role="alert">{sessionError}</p>
        <button className="secondary-button" type="button" onClick={refreshUser}>
          Try again
        </button>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={roleDashboardPath(user.role)} replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
