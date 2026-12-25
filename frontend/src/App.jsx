import React, { useContext } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import JoinRoom from "./pages/JoinRoom";
import { AuthContext } from "./context/AuthContext";

function SessionLoader({ waking }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-paleSky px-4">
      <div className="h-6 w-6 rounded-full border-2 border-indigoSpace border-t-paleSky animate-spin" />
      <p className="mt-4 text-sm text-paleSky/80">
        {waking
          ? "Connecting to server — free-tier hosting may take a few seconds..."
          : "Loading Quick Meet..."}
      </p>
    </div>
  );
}

function PrivateRoute({ children }) {
  const { auth, checkingSession, serverWaking } = useContext(AuthContext);
  const location = useLocation();

  if (checkingSession) return <SessionLoader waking={serverWaking} />;

  if (!auth?.token) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}

function PublicOnlyRoute({ children }) {
  const { auth, checkingSession, serverWaking } = useContext(AuthContext);
  const location = useLocation();

  if (checkingSession) return <SessionLoader waking={serverWaking} />;

  if (auth?.token) {
    const dest = location.state?.from || "/dashboard";
    return <Navigate to={dest} replace />;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <Login />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicOnlyRoute>
            <Signup />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <Dashboard />
          </PrivateRoute>
        }
      />
      <Route
        path="/room/:id"
        element={
          <PrivateRoute>
            <JoinRoom />
          </PrivateRoute>
        }
      />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
