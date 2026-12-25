import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { API } from "../api/api";

export default function Dashboard() {
  const { logout, auth } = useContext(AuthContext);
  const [roomId, setRoomId] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const createRoom = async () => {
    setLoading(true);
    try {
      const { data } = await API.post("/room/create");
      navigate(`/room/${data.roomId}`);
    } catch (err) {
      alert(
        "Failed to create room: " + (err.response?.data?.message || err.message)
      );
    } finally {
      setLoading(false);
    }
  };

  const joinRoom = async () => {
    const trimmed = roomId.trim();
    if (!trimmed) return alert("Enter room id");
    setLoading(true);
    try {
      const { data } = await API.post("/room/join", { roomId: trimmed });
      navigate(`/room/${data.roomId}`);
    } catch (err) {
      alert(
        "Failed to join room: " + (err.response?.data?.message || err.message)
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-screen gap-6">
      <div className="absolute top-4 right-4">
        <button
          onClick={() => {
            logout();
            navigate("/login");
          }}
          className="px-4 py-2 bg-red-600 rounded"
        >
          Logout
        </button>
      </div>

      <h1 className="text-3xl font-bold">
        Welcome, {auth?.user?.name || "User"}
      </h1>
      <div className="flex gap-3">
        <input
          className="p-3 rounded bg-gray-700"
          placeholder="Enter room id"
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
        />
        <button
          onClick={joinRoom}
          disabled={loading}
          className="px-4 py-2 bg-blue-600 rounded disabled:opacity-50"
        >
          Join
        </button>
        <button
          onClick={createRoom}
          disabled={loading}
          className="px-4 py-2 bg-green-600 rounded disabled:opacity-50"
        >
          Create
        </button>
      </div>
    </div>
  );
}
