import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Video,
  Plus,
  LogOut,
  ArrowRight,
  AlertCircle,
  MessageSquare,
  MonitorUp,
  ShieldCheck,
} from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { API } from "../api/api";

const getInitial = (name) => (name?.trim()?.[0] || "U").toUpperCase();

export default function Dashboard() {
  const { logout, auth } = useContext(AuthContext);
  const navigate = useNavigate();

  const [roomId, setRoomId] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  const createRoom = async () => {
    setError("");
    setCreating(true);
    try {
      const { data } = await API.post("/room/create");
      navigate(`/room/${data.roomId}`);
    } catch (err) {
      if (err.response?.status === 401) {
        await logout();
        navigate("/login", { replace: true });
        return;
      }
      setError(
        err.response?.data?.message || "Failed to create room. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  const joinRoom = async (e) => {
    e.preventDefault();
    setError("");
    const trimmed = roomId.trim();
    if (!trimmed) {
      setError("Enter a room code to join.");
      return;
    }

    setJoining(true);
    try {
      const { data } = await API.post("/room/join", { roomId: trimmed });
      navigate(`/room/${data.roomId}`);
    } catch (err) {
      if (err.response?.status === 401) {
        await logout();
        navigate("/login", { replace: true });
        return;
      }
      setError(
        err.response?.data?.message || "Failed to join room. Check the code."
      );
    } finally {
      setJoining(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const busy = creating || joining;

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* Header */}
      <header className="h-14 border-b border-grape/40 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-indigoSpace border border-grape/80 flex items-center justify-center">
            <Video className="h-3.5 w-3.5 text-paleSky" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-snow">
            Quick Meet
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-full bg-indigoSpace border border-grape flex items-center justify-center text-xs font-semibold text-snow">
              {getInitial(auth?.user?.name)}
            </div>
            <span className="text-sm text-snow hidden sm:inline">
              {auth?.user?.name || "User"}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-snow bg-indigoSpace hover:bg-grape border border-grape/70 rounded-lg transition-colors"
          >
            <LogOut className="h-3.5 w-3.5 text-paleSky" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl">
          <h1 className="text-3xl font-semibold tracking-tight text-snow">
            Ready when you are, {auth?.user?.name?.split(" ")[0] || "there"}
          </h1>
          <p className="text-sm text-paleSky mt-2">
            Start a new 1-on-1 call or enter a room code to join someone else.
          </p>

          <div className="mt-7 bg-indigoSpace/55 border border-grape/60 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={createRoom}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-paleSky hover:bg-snow text-canvas transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Plus className="h-4 w-4" />
                <span>{creating ? "Creating..." : "New meeting"}</span>
              </button>

              <form onSubmit={joinRoom} className="flex flex-1 gap-2">
                <input
                  type="text"
                  className="flex-1 min-w-0 px-3 py-2.5 text-sm rounded-lg bg-canvas border border-grape/70 text-snow placeholder-paleSky/60 focus:outline-none focus:border-paleSky focus:ring-1 focus:ring-paleSky"
                  placeholder="Enter room code"
                  value={roomId}
                  onChange={(e) => {
                    setRoomId(e.target.value);
                    if (error) setError("");
                  }}
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg bg-indigoSpace hover:bg-grape text-snow border border-grape/80 transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span>{joining ? "Joining..." : "Join"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 text-sm text-red-100 bg-red-950/60 border border-red-800/80 rounded-lg px-3 py-2.5"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Subtle capability strip */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-paleSky">
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-grape/45 bg-indigoSpace/35">
              <ShieldCheck className="h-3.5 w-3.5 text-paleSky shrink-0" />
              <span>Peer-to-peer WebRTC</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-grape/45 bg-indigoSpace/35">
              <MonitorUp className="h-3.5 w-3.5 text-paleSky shrink-0" />
              <span>Screen sharing</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-grape/45 bg-indigoSpace/35">
              <MessageSquare className="h-3.5 w-3.5 text-paleSky shrink-0" />
              <span>Live room chat</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
