"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth-context"
import StudentManagement from "@/components/student-management"
import AttendanceTracking from "@/components/attendance-tracking"
import AttendanceReport from "@/components/attendance-report"
import { LogOut } from "lucide-react"

export default function Dashboard() {
  const router = useRouter()
  const { user, logout } = useAuth()
  const [activeTab, setActiveTab] = useState<"students" | "attendance" | "report">("students")

  const handleLogout = () => {
    logout()
    router.push("/login")
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold text-gray-800">Face Recognition Attendance System</h1>
            <p className="text-gray-600">Welcome, {user?.username}</p>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
          >
            <LogOut size={20} />
            Logout
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex justify-center gap-4 mb-8">
          {["students", "attendance", "report"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`px-6 py-3 rounded-lg font-semibold transition-all ${
                activeTab === tab
                  ? "bg-indigo-600 text-white shadow-lg"
                  : "bg-white text-gray-700 hover:bg-gray-50 border border-gray-200"
              }`}
            >
              {tab === "students" && "Student Management"}
              {tab === "attendance" && "Mark Attendance"}
              {tab === "report" && "View Report"}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="bg-white rounded-lg shadow-xl p-8">
          {activeTab === "students" && <StudentManagement />}
          {activeTab === "attendance" && <AttendanceTracking />}
          {activeTab === "report" && <AttendanceReport />}
        </div>
      </div>
    </main>
  )
}
