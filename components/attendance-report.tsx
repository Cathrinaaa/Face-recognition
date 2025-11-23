"use client"

import { useState, useEffect } from "react"
import axios from "axios"
import { BarChart3, Clock } from "lucide-react"
import { useAuth } from "@/lib/auth-context"

interface ReportEntry {
  student_id: number
  name: string
  year: string
  checked_in: boolean
  time_in: string | null
  time_out: string | null
}

const API_BASE_URL = "http://localhost:8000/api"

export default function AttendanceReport() {
  const { token, isAuthenticated } = useAuth()
  const [report, setReport] = useState<ReportEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (token) {
      fetchReport()
      const interval = setInterval(fetchReport, 10000) // Refresh every 10 seconds
      return () => clearInterval(interval)
    } else {
      setLoading(false)
    }
  }, [token])

  const fetchReport = async () => {
    if (!token || !isAuthenticated) {
      console.warn("No token or not authenticated")
      setLoading(false)
      setError("Please log in to view attendance report")
      return
    }

    try {
      setError(null)
      const response = await axios.get(`${API_BASE_URL}/attendance-report/`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setReport(response.data)
    } catch (error: any) {
      console.error("Error fetching report:", error)
      if (error.response?.status === 401) {
        setError("Authentication failed. Please log in again.")
        setReport([])
      } else if (error.response?.status === 403) {
        setError("You don't have permission to view this report.")
        setReport([])
      } else {
        setError("Failed to load attendance report. Please try again.")
        setReport([])
      }
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (timeStr: string | null) => {
    if (!timeStr) return "-"
    // Ensure UTC time is properly converted to local time
    const utcTimeStr = timeStr.endsWith('Z') ? timeStr : timeStr + 'Z'
    const date = new Date(utcTimeStr)
    // Format as local time to match what users see during check-in/check-out
    const hours = date.getHours().toString().padStart(2, '0')
    const minutes = date.getMinutes().toString().padStart(2, '0')
    const seconds = date.getSeconds().toString().padStart(2, '0')
    return `${hours}:${minutes}:${seconds}`
  }

  const checkedInCount = report.filter((r) => r.checked_in).length
  const totalStudents = report.length

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
        <BarChart3 size={28} className="text-indigo-600" />
        Today's Attendance Report
      </h2>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 text-white p-6 rounded-lg shadow-lg">
          <p className="text-sm opacity-90">Total Students</p>
          <p className="text-3xl font-bold">{totalStudents}</p>
        </div>
        <div className="bg-gradient-to-br from-green-500 to-green-600 text-white p-6 rounded-lg shadow-lg">
          <p className="text-sm opacity-90">Checked In</p>
          <p className="text-3xl font-bold">{checkedInCount}</p>
        </div>
        <div className="bg-gradient-to-br from-orange-500 to-orange-600 text-white p-6 rounded-lg shadow-lg">
          <p className="text-sm opacity-90">Attendance Rate</p>
          <p className="text-3xl font-bold">
            {totalStudents > 0 ? ((checkedInCount / totalStudents) * 100).toFixed(0) : 0}%
          </p>
        </div>
      </div>

      {/* Attendance Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100 border-b-2 border-gray-300">
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Name</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Year</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700 flex items-center gap-1">
                <Clock size={16} /> Check In Time
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Check Out Time</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                  Loading...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center">
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <p className="text-red-800 font-medium">{error}</p>
                  </div>
                </td>
              </tr>
            ) : report.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                  No attendance data available
                </td>
              </tr>
            ) : (
              report.map((entry, index) => (
                <tr
                  key={entry.student_id}
                  className={`border-b ${index % 2 === 0 ? "bg-white" : "bg-gray-50"} hover:bg-blue-50 transition`}
                >
                  <td className="px-6 py-4 font-medium text-gray-800">{entry.name}</td>
                  <td className="px-6 py-4 text-gray-600">{entry.year}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
                        entry.checked_in ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                      }`}
                    >
                      {entry.checked_in ? "Checked In" : "Absent"}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{formatTime(entry.time_in)}</td>
                  <td className="px-6 py-4 text-gray-600">{formatTime(entry.time_out)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
