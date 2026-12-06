import axios from "axios";

export async function getFinancialDashboard() {
  const token = localStorage.getItem("token");

  const response = await axios.get(
    "http://evocore-backend.up.railway.app/api/dashboard/financial",
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  return response.data.data;
}