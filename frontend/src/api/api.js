import axios from "axios";

export const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export const API = axios.create({
  baseURL: `${BACKEND_URL}/api`,
});

export const setAuthToken = (token) => {
  if (token) {
    API.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete API.defaults.headers.common["Authorization"];
  }
};

// Lightweight health ping to wake up free-tier hosting (Render)
export const pingServer = async () => {
  const res = await fetch(`${BACKEND_URL}/health`, { method: "GET" });
  return res.ok;
};
