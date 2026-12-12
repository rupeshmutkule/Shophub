// src/config/api.js
const hostedApi = "https://shophub-api.onrender.com";
const API_BASE_URL =
  process.env.REACT_APP_API_URL ||
  (typeof window !== "undefined" && window.location.hostname === "localhost"
    ? "http://localhost:5000"
    : hostedApi);

export default API_BASE_URL;