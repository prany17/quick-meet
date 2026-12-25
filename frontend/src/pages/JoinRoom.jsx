import React, { useContext, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft } from "lucide-react";
import VideoCall from "../components/VideoCall";
import { API } from "../api/api";
import { AuthContext } from "../context/AuthContext";

export default function JoinRoom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { logout } = useContext(AuthContext);

  const [status, setStatus] = useState("checking"); // checking | ready | error
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    const validateRoom = async () => {
      try {
        await API.post("/room/join", { roomId: id });
        if (active) setStatus("ready");
      } catch (err) {
        if (!active) return;
        if (err.response?.status === 401) {
          await logout();
          navigate("/login", { state: { from: `/room/${id}` }, replace: true });
          return;
        }
        setErrorMsg(
          err.response?.data?.message || "Could not join this room."
        );
        setStatus("error");
      }
    };
    validateRoom();
    return () => {
      active = false;
    };
  }, [id, logout, navigate]);

  if (status === "checking") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-paleSky px-4">
        <div className="h-6 w-6 rounded-full border-2 border-indigoSpace border-t-paleSky animate-spin" />
        <p className="mt-4 text-sm">Joining room {id}...</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-sm bg-indigoSpace/55 border border-grape/60 rounded-xl p-6 text-center">
          <div className="h-10 w-10 rounded-full bg-red-950/70 border border-red-800/80 flex items-center justify-center mx-auto">
            <AlertCircle className="h-5 w-5 text-red-400" />
          </div>
          <h1 className="text-lg font-semibold text-snow mt-4">
            Unable to join room
          </h1>
          <p className="text-sm text-paleSky mt-1.5">{errorMsg}</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigoSpace hover:bg-grape text-snow border border-grape/80 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return <VideoCall roomId={id} />;
}
