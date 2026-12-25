import React, { useContext, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { Video, Eye, EyeOff, AlertCircle } from "lucide-react";
import { API } from "../api/api";
import { AuthContext } from "../context/AuthContext";

export default function Signup() {
  const { serverWaking } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/dashboard";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      await API.post("/auth/register", { name, email, password });
      navigate("/login", { state: { from }, replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not create account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 justify-center mb-6">
          <div className="h-8 w-8 rounded-lg bg-indigoSpace border border-grape/80 flex items-center justify-center">
            <Video className="h-4 w-4 text-paleSky" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-snow">
            Quick Meet
          </span>
        </div>

        <div className="bg-indigoSpace/55 border border-grape/60 rounded-xl p-7">
          <h1 className="text-xl font-semibold text-snow">
            Create an account
          </h1>
          <p className="text-sm text-paleSky mt-1">
            Sign up to start or join video calls.
          </p>

          {serverWaking && (
            <div className="mt-4 text-xs text-amber-100 bg-amber-950/50 border border-amber-700/70 rounded-lg px-3 py-2">
              Waking up server — free-tier hosting can take a few seconds.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 text-sm text-red-100 bg-red-950/60 border border-red-800/80 rounded-lg px-3 py-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="signup-name"
                className="block text-xs font-medium text-snow mb-1.5"
              >
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                className="w-full px-3 py-2.5 text-sm rounded-lg bg-canvas border border-grape/70 text-snow placeholder-paleSky/60 focus:outline-none focus:border-paleSky focus:ring-1 focus:ring-paleSky"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-xs font-medium text-snow mb-1.5"
              >
                Email
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                className="w-full px-3 py-2.5 text-sm rounded-lg bg-canvas border border-grape/70 text-snow placeholder-paleSky/60 focus:outline-none focus:border-paleSky focus:ring-1 focus:ring-paleSky"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="block text-xs font-medium text-snow mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className="w-full px-3 py-2.5 pr-10 text-sm rounded-lg bg-canvas border border-grape/70 text-snow placeholder-paleSky/60 focus:outline-none focus:border-paleSky focus:ring-1 focus:ring-paleSky"
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-paleSky/75 hover:text-snow p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-paleSky hover:bg-snow text-canvas transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-paleSky">
            Already have an account?{" "}
            <Link
              to="/login"
              state={{ from }}
              className="text-snow hover:text-paleSky font-medium underline underline-offset-4 decoration-paleSky/60"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
