"use client"

import { useState, useRef, useEffect } from "react"
import axios from "axios"
import { Camera, Video, RotateCcw, CheckCircle, AlertCircle, Clock } from 'lucide-react'
import { useAuth } from "@/lib/auth-context"

const API_BASE_URL = "http://localhost:8000/api"

export default function AttendanceTracking() {
  const { token } = useAuth()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [attendanceData, setAttendanceData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [operationType, setOperationType] = useState<"check-in" | "check-out" | null>(null)
  const [currentTime, setCurrentTime] = useState(new Date())
  const streamRef = useRef<MediaStream | null>(null)

  // Auto-start camera when component loads
  useEffect(() => {
    // Small delay to ensure component is fully mounted
    const timer = setTimeout(() => {
      console.log("Auto-starting camera...")
      startCamera().catch(err => {
        console.error("Auto-start camera failed:", err)
        // Error is already handled in startCamera function
      })
    }, 500) // Increased delay to ensure component is ready
    
    // Cleanup: stop camera when component unmounts
    return () => {
      clearTimeout(timer)
      // Ensure all camera streams are stopped
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => {
          track.stop()
          track.enabled = false
        })
        streamRef.current = null
      }
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream
        stream.getTracks().forEach(track => {
          track.stop()
          track.enabled = false
        })
        videoRef.current.srcObject = null
      }
      setCameraActive(false)
      setCameraLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ensure video plays when camera is active
  useEffect(() => {
    if (cameraActive && videoRef.current && videoRef.current.srcObject) {
      videoRef.current.play().catch(err => {
        console.error("Video play error:", err)
      })
    }
  }, [cameraActive])

  // Real-time clock update
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000) // Update every second

    return () => clearInterval(timer)
  }, [])

  const startCamera = async () => {
    // Prevent multiple simultaneous starts
    if (cameraLoading || cameraActive) {
      console.log("Camera already starting or active")
      return
    }
    
    // First, ensure any existing stream is properly stopped
    if (streamRef.current) {
      console.log("Stopping existing stream before starting new one")
      streamRef.current.getTracks().forEach(track => {
        track.stop()
        track.enabled = false
      })
      streamRef.current = null
    }
    
    if (videoRef.current?.srcObject) {
      const oldStream = videoRef.current.srcObject as MediaStream
      oldStream.getTracks().forEach(track => {
        track.stop()
        track.enabled = false
      })
      videoRef.current.srcObject = null
    }
    
    // Small delay to ensure previous stream is fully released
    await new Promise(resolve => setTimeout(resolve, 100))
    
    setCameraLoading(true)
    setMessage("Requesting camera access...")
    console.log("Starting camera...")
    
    try {
      // Check if getUserMedia is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera API not supported in this browser")
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: "user"
        },
      })
      
      console.log("Camera stream obtained:", stream)
      
      // Store stream reference for cleanup
      streamRef.current = stream
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        
        // Wait for video to be ready
        const playPromise = videoRef.current.play()
        
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              console.log("Video playing successfully")
              setCameraActive(true)
              setCameraLoading(false)
              setMessage("Camera started - You should see your face now. Position yourself in front of the camera")
            })
            .catch(err => {
              console.error("Play error:", err)
              setCameraLoading(false)
              setMessage("Camera started but video playback failed. Please try again.")
            })
        }
        
        videoRef.current.onloadedmetadata = () => {
          console.log("Video metadata loaded")
          if (videoRef.current) {
            videoRef.current.play().catch(err => console.error("Play error on metadata:", err))
          }
        }
      } else {
        setCameraLoading(false)
        setMessage("Video element not found")
      }
    } catch (error: any) {
      console.error("Camera error:", error)
      setCameraLoading(false)
      setCameraActive(false)
      
      let errorMessage = "Camera access denied"
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        errorMessage = "Camera permission denied. Please click 'Start Camera' button to grant permission."
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        errorMessage = "No camera found. Please connect a camera and try again."
      } else if (error.name === "NotReadableError" || error.name === "TrackStartError") {
        errorMessage = "Camera is being used by another application or browser tab. Please close other applications using the camera, refresh the page, and try again."
        // Try to clean up any existing streams
        stopCamera()
      } else if (error.name === "OverconstrainedError") {
        errorMessage = "Camera constraints not supported. Please try clicking 'Start Camera'."
      } else if (error.name === "NotSupportedError") {
        errorMessage = "Camera API not supported in this browser. Please use a modern browser."
      } else {
        errorMessage = error.message || "Camera failed to start. Please click 'Start Camera' button to try again."
      }
      
      setMessage(errorMessage)
      console.log("Camera error details:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      })
    }
  }

  const stopCamera = () => {
    // Stop stream from ref
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop()
        track.enabled = false
      })
      streamRef.current = null
    }
    
    // Stop stream from video element
    const stream = videoRef.current?.srcObject as MediaStream
    if (stream) {
      stream.getTracks().forEach((track) => {
        track.stop()
        track.enabled = false
      })
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null
      videoRef.current.pause()
    }
    
    setCameraActive(false)
    setCameraLoading(false)
  }

  const captureFrame = async () => {
    if (!videoRef.current || !canvasRef.current) return

    const context = canvasRef.current.getContext("2d")
    if (!context) return

    canvasRef.current.width = videoRef.current.videoWidth
    canvasRef.current.height = videoRef.current.videoHeight
    
    // Flip the image back to normal orientation (unmirror)
    context.translate(canvasRef.current.width, 0)
    context.scale(-1, 1)
    context.drawImage(videoRef.current, 0, 0)

    return new Promise<Blob | null>((resolve) => {
      canvasRef.current?.toBlob((blob) => {
        resolve(blob)
      }, "image/jpeg")
    })
  }

  const handleCheckIn = async () => {
    setOperationType("check-in")
    setLoading(true)
    setMessage("Processing check-in...")
    try {
      const imageBlob = await captureFrame()
      if (!imageBlob) {
        setMessage("Failed to capture frame")
        setLoading(false)
        return
      }

      const formData = new FormData()
      formData.append("image", imageBlob)

      const response = await axios.post(`${API_BASE_URL}/attendance/check-in`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      })

      setAttendanceData(response.data)
      setMessage(`Check-in successful! Welcome, ${response.data.student_name}`)
      stopCamera()
    } catch (error: any) {
      setMessage(error.response?.data?.detail || "Check-in failed")
    } finally {
      setLoading(false)
    }
  }

  const handleCheckOut = async () => {
    setOperationType("check-out")
    setLoading(true)
    setMessage("Processing check-out...")
    try {
      const imageBlob = await captureFrame()
      if (!imageBlob) {
        setMessage("Failed to capture frame")
        setLoading(false)
        return
      }

      const formData = new FormData()
      formData.append("image", imageBlob)

      const response = await axios.post(`${API_BASE_URL}/attendance/check-out`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      })

      setAttendanceData(response.data)
      setMessage(`Check-out successful! Goodbye, ${response.data.student_name}`)
      stopCamera()
    } catch (error: any) {
      setMessage(error.response?.data?.detail || "Check-out failed")
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setAttendanceData(null)
    setMessage("")
    setOperationType(null)
  }

  const formatDateTime = (timeStr: string | null) => {
    if (!timeStr) return ""
    // Ensure UTC time is properly converted to local time
    const utcTimeStr = timeStr.endsWith('Z') ? timeStr : timeStr + 'Z'
    return new Date(utcTimeStr).toLocaleTimeString()
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
        <Video size={28} className="text-indigo-600" />
        Mark Attendance
      </h2>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Camera Section - Main Focus */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-gradient-to-b from-gray-900 to-black rounded-lg overflow-hidden shadow-lg relative border-2 border-gray-300">
            {/* Video element - always present for ref attachment */}
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              muted
              className={`w-full h-full object-cover bg-black ${cameraActive ? '' : 'hidden'}`}
              style={{ 
                transform: 'scaleX(-1)', 
                minHeight: '400px',
                width: '100%',
                height: 'auto',
                display: cameraActive ? 'block' : 'none',
                visibility: cameraActive ? 'visible' : 'hidden',
                opacity: cameraActive ? 1 : 0
              }}
              onLoadedMetadata={() => {
                console.log("Video metadata loaded")
                if (videoRef.current) {
                  videoRef.current.play().catch(console.error)
                }
              }}
              onPlay={() => {
                console.log("Video is playing")
                setCameraActive(true)
              }}
            />
            
            {/* Loading overlay */}
            {cameraLoading && (
              <div className="absolute inset-0 w-full aspect-video bg-gray-800 flex items-center justify-center min-h-[400px] z-20">
                <div className="flex flex-col items-center gap-3">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
                  <p className="text-white text-sm">Starting camera...</p>
                </div>
              </div>
            )}
            
            {/* Active camera overlay */}
            {cameraActive && !cameraLoading && (
              <div className="absolute top-2 right-2 bg-green-500 text-white px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 z-10">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                LIVE
              </div>
            )}
            
            {/* Inactive camera placeholder */}
            {!cameraActive && !cameraLoading && (
              <div className="absolute inset-0 w-full aspect-video bg-gray-300 flex flex-col items-center justify-center gap-3 min-h-[400px]">
                <Camera size={64} className="text-gray-500" />
                <p className="text-gray-600 font-medium">Camera not active</p>
                <p className="text-sm text-gray-500">Camera is starting automatically...</p>
              </div>
            )}
          </div>
          <canvas ref={canvasRef} className="hidden" />

          {/* Camera Controls */}
          {cameraLoading && (
            <div className="flex gap-3">
              <div className="flex-1 bg-blue-100 text-blue-700 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-2 shadow-md">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-700"></div>
                Starting Camera...
              </div>
            </div>
          )}
          {!cameraActive && !cameraLoading && (
            <div className="flex gap-3">
              <button
                onClick={startCamera}
                className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition flex items-center justify-center gap-2 shadow-md"
              >
                <Camera size={20} />
                Start Camera
              </button>
            </div>
          )}
          {cameraActive && !cameraLoading && (
            <div className="flex gap-3">
              <button
                onClick={stopCamera}
                className="flex-1 bg-gray-600 text-white py-3 rounded-lg font-semibold hover:bg-gray-700 transition flex items-center justify-center gap-2 shadow-md"
              >
                <RotateCcw size={20} />
                Stop Camera
              </button>
            </div>
          )}
        </div>

        {/* Actions Section - Sidebar */}
        <div className="space-y-4">
          {/* Real-time Clock */}
          <div className="bg-gradient-to-br from-purple-50 to-pink-50 border-2 border-purple-200 rounded-lg p-4 shadow-md">
            <div className="flex items-center gap-2 mb-2">
              <Clock size={20} className="text-purple-600" />
              <h3 className="text-sm font-semibold text-gray-700">Current Time</h3>
            </div>
            <p className="text-2xl font-bold text-purple-900 font-mono">
              {currentTime.toLocaleTimeString()}
            </p>
            <p className="text-xs text-gray-600 mt-1">
              {currentTime.toLocaleDateString()}
            </p>
          </div>

          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-lg p-6 shadow-md">
            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Video size={20} className="text-indigo-600" />
              Attendance Actions
            </h3>

            <div className="space-y-3">
              <button
                onClick={handleCheckIn}
                disabled={!cameraActive || loading}
                className="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-md flex flex-col items-center justify-center gap-1"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle size={20} />
                  <span>{loading && operationType === "check-in" ? "Processing..." : "Check In"}</span>
                </div>
                {!loading && (
                  <span className="text-xs font-mono opacity-90">
                    {currentTime.toLocaleTimeString()}
                  </span>
                )}
              </button>

              <button
                onClick={handleCheckOut}
                disabled={!cameraActive || loading}
                className="w-full bg-red-600 text-white py-3 rounded-lg font-bold hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-md flex flex-col items-center justify-center gap-1"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle size={20} />
                  <span>{loading && operationType === "check-out" ? "Processing..." : "Check Out"}</span>
                </div>
                {!loading && (
                  <span className="text-xs font-mono opacity-90">
                    {currentTime.toLocaleTimeString()}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Result Section */}
          {attendanceData && (
            <div className="bg-green-50 border-2 border-green-300 rounded-lg p-4 shadow-md">
              <div className="flex items-start gap-2 mb-3">
                <CheckCircle size={24} className="text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-green-900 text-lg">{attendanceData.student_name}</h4>
                  <p className="text-sm text-green-700">Year: {attendanceData.year}</p>
                </div>
              </div>

              <div className="space-y-2 text-sm bg-white rounded p-3">
                {attendanceData.time_in && (
                  <p className="text-gray-700">
                    <span className="font-semibold">Check In:</span>{" "}
                    <span className="font-mono text-base font-bold">
                      {formatDateTime(attendanceData.time_in)}
                    </span>
                  </p>
                )}
                {attendanceData.time_out && (
                  <p className="text-gray-700">
                    <span className="font-semibold">Check Out:</span>{" "}
                    <span className="font-mono text-base font-bold">
                      {formatDateTime(attendanceData.time_out)}
                    </span>
                  </p>
                )}
                <div className="pt-2 border-t border-gray-200 mt-2">
                  <p className="text-gray-600 text-xs mb-1">
                    <span className="font-semibold">Current Time:</span>
                  </p>
                  <p className="text-gray-800 font-mono text-sm font-bold">
                    {currentTime.toLocaleTimeString()}
                  </p>
                </div>
                <p className="text-gray-600 text-xs pt-2 border-t border-gray-200">
                  <span className="font-semibold">Confidence:</span> {(attendanceData.confidence * 100).toFixed(1)}%
                </p>
              </div>

              <button
                onClick={resetForm}
                className="w-full mt-3 bg-indigo-600 text-white py-2 rounded-lg font-semibold hover:bg-indigo-700 transition text-sm"
              >
                Continue
              </button>
            </div>
          )}

          {/* Message Section */}
          {message && !attendanceData && (
            <div
              className={`rounded-lg p-4 flex items-start gap-3 shadow-md ${
                message.includes("failed") || message.includes("Error") || message.includes("Processing")
                  ? "bg-yellow-50 border-2 border-yellow-300"
                  : "bg-green-50 border-2 border-green-300"
              }`}
            >
              <AlertCircle
                size={20}
                className={`flex-shrink-0 mt-0.5 ${
                  message.includes("failed") || message.includes("Error") || message.includes("Processing")
                    ? "text-yellow-600"
                    : "text-green-600"
                }`}
              />
              <p
                className={`text-sm font-medium ${
                  typeof message === "string" && (message.includes("failed") || message.includes("Error") || message.includes("Processing"))
                    ? "text-yellow-800"
                    : "text-green-800"
                }`}
              >
                {typeof message === "string" ? message : String(message)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
