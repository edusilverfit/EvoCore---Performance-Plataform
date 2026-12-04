import axios from "axios";

export async function getFinancialDashboard() {
  const token = localStorage.getItem("token");

  const response = await axios.get(
    "http://localhost:3000/api/dashboard/financial",
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  return response.data.data;
}