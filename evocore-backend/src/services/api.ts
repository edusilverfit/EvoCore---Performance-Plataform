import axios from "axios";

export const api = axios.create({
  baseURL: "http://evocore-backend.up.railway.app",
});

api.interceptors.request.use(
  (config) => {

    const token =
      localStorage.getItem("token");

    if (token) {
      config.headers.Authorization =
        `Bearer ${token}`;
    }

    return config;
  }
);