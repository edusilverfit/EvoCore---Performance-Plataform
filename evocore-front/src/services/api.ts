import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  const gymId = localStorage.getItem("activeGymId");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (gymId) {
    config.headers["X-Gym-Id"] = gymId;
  }

  return config;
});
